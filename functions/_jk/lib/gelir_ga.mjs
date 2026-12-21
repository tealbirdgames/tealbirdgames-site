import { googleJeton } from './gelir_admob.mjs';
import { getir, gun, kaydir, sayi } from './gelir_ortak.mjs';
import { kapsamHash, cekimPlani } from './gelir_cache.mjs';
import { jsonCache } from './gelir_jsoncache.mjs';
import { ILK_GUN,tarihler,aralikCoz } from './gelir_aralik.mjs';
export const GA_GEREKLI = ['ADMOB_ISTEMCI_ID', 'ADMOB_ISTEMCI_SIR', 'ADMOB_YENILEME_JETONU', 'GA_PROPERTY'];
export function gaSatirlar(report) {
  if (!report || report.error || Number(report.rowCount || 0) > (report.rows || []).length) throw new Error('ga-eksik');
  const dims = (report.dimensionHeaders || []).map(x => x.name), metrics = (report.metricHeaders || []).map(x => x.name);
  return (report.rows || []).map(r => Object.fromEntries([...dims.map((k, i) => [k, r.dimensionValues[i].value]), ...metrics.map((k, i) => [k, sayi(r.metricValues[i].value)])]));
}
export function gaCoz(reports, cohortDays) {
  if (!Array.isArray(reports) || reports.length !== 4) throw new Error('ga-bicim');
  const expected = [['date','sessions','averageSessionDuration'],['date','eventCount'],['deviceCategory','operatingSystem','operatingSystemVersion','sessions'],['cohort','cohortNthDay','cohortActiveUsers','cohortTotalUsers']];
  reports.forEach((r,i) => { const names = [...(r?.dimensionHeaders || []),...(r?.metricHeaders || [])].map(x=>x.name); if (expected[i].some(n=>!names.includes(n))) throw new Error('ga-bicim'); });
  const [sessions, opens, devices, retention] = reports.map(gaSatirlar);
  const retentionAt = n => { const rows = retention.filter(r => Number(r.cohortNthDay) === n), active = rows.reduce((s, r) => s + r.cohortActiveUsers, 0), total = rows.reduce((s, r) => s + r.cohortTotalUsers, 0); return { aktif: active, toplam: total, oran: total ? active / total : null }; };
  const count = sessions.reduce((s, r) => s + r.sessions, 0);
  return { oturum: count, ortalamaSure: count ? sessions.reduce((s, r) => s + r.sessions * r.averageSessionDuration, 0) / count : null, firstOpen: opens.reduce((s, r) => s + r.eventCount, 0), gunler: sessions, firstOpenGunler: opens, cihazlar: devices, d1: retentionAt(1), d7: retentionAt(7), cohortDays, saatDilimi: reports[0].metadata?.timeZone || null, kisitli: reports.some(r => r.metadata?.subjectToThresholding || r.metadata?.dataLossFromOtherRow || r.metadata?.samplingMetadatas?.length) };
}
export async function gaCek(env, now = Date.now(), fetcher = fetch, days) {
  if (!/^\d+$/.test(env.GA_PROPERTY)) throw new Error('ga-property');
  const token = await googleJeton(env, fetcher), property = 'properties/' + env.GA_PROPERTY;
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  const filter = env.GA_STREAM_IDS ? { filter: { fieldName: 'streamId', inListFilter: { values: env.GA_STREAM_IDS.split(',').map(s => s.trim()) } } } : null;
  const dateFilter=days?{filter:{fieldName:'date',inListFilter:{values:days.map(d=>d.replaceAll('-',''))}}}:null;
  const combined=filter&&dateFilter?{andGroup:{expressions:[filter,dateFilter]}}:filter||dateFilter;
  const base = { property, dateRanges: [{ startDate: days?.[0]||ILK_GUN, endDate: 'today' }], limit: '10000', ...(combined ? { dimensionFilter: combined } : {}) };
  // First response supplies the property's real time zone for mature cohort dates.
  const first = await getir(fetcher, `https://analyticsdata.googleapis.com/v1beta/${property}:runReport`, { method: 'POST', headers, body: JSON.stringify({ ...base, dimensions: [{ name: 'date' }], metrics: [{ name: 'sessions' }, { name: 'averageSessionDuration' }] }) });
  if (!first.ok) throw new Error('ga-' + first.status);
  const sessionReport = await first.json(); gaSatirlar(sessionReport);
  const today = gun(now, sessionReport.metadata?.timeZone || 'America/Los_Angeles');
  const cohorts = Array.from({ length: 7 }, (_, i) => ({ name: 'gun' + i, dimension: 'firstSessionDate', dateRange: { startDate: kaydir(today, -14 + i), endDate: kaydir(today, -14 + i) } }));
  const event = { filter: { fieldName: 'eventName', stringFilter: { value: 'first_open', matchType: 'EXACT' } } };
  const reqs = [
    { ...base, dimensions: [{ name: 'date' }], metrics: [{ name: 'eventCount' }], dimensionFilter: combined ? { andGroup: { expressions: [combined, event] } } : event },
    { ...base, dimensions: [{ name: 'date' },{ name: 'deviceCategory' }, { name: 'operatingSystem' }, { name: 'operatingSystemVersion' }], metrics: [{ name: 'sessions' }] },
    { property, dimensions: [{ name: 'cohort' }, { name: 'cohortNthDay' }], metrics: [{ name: 'cohortActiveUsers' }, { name: 'cohortTotalUsers' }], cohortSpec: { cohorts, cohortsRange: { granularity: 'DAILY', startOffset: 0, endOffset: 7 } }, limit: '10000', ...(filter ? { dimensionFilter: filter } : {}) }
  ];
  const response = await getir(fetcher, `https://analyticsdata.googleapis.com/v1beta/${property}:batchRunReports`, { method: 'POST', headers, body: JSON.stringify({ requests: reqs }) });
  if (!response.ok) throw new Error('ga-' + response.status);
  const { reports } = await response.json();
  return { ...gaCoz([sessionReport, ...(reports || [])], cohorts.map(c => c.dateRange.startDate)), baslangic: days?.[0]||ILK_GUN, bitis: today,cekilenGunler:days?.filter(d=>d<=today)||tarihler(ILK_GUN,today) };
}
export async function gaOku(db, env, force = false, now = Date.now(), requestedRange, fetcher=fetch) {
  const eksik = GA_GEREKLI.filter(k => !env[k]); if (eksik.length) return { bagli: false, eksik };
  const scope = await kapsamHash([...GA_GEREKLI.map(k => env[k]), env.GA_STREAM_IDS || '']);
  const cached = await jsonCache(db, 'ga4', scope+'|arsiv2', async id => {
    const old=await db.prepare("SELECT bilgi FROM pano_gelir_meta WHERE kaynak='ga4'").first();
    const today=gun(now,JSON.parse(old?.bilgi||'{}').saatDilimi||'Europe/Istanbul');
    const coverage=(await db.prepare("SELECT gun,durum FROM pano_gelir_takvim WHERE kaynak='ga4' AND kapsam=?").bind(scope).all()).results;
    const days=cekimPlani(coverage,today), data=await gaCek(env,now,fetcher,days);
    const entries=data.cekilenGunler.map(d=>{const date=d.replaceAll('-',''),s=data.gunler.find(r=>r.date===date);return {gun:d,sessions:s?.sessions||0,sure:(s?.sessions||0)*(s?.averageSessionDuration||0),firstOpen:data.firstOpenGunler.find(r=>r.date===date)?.eventCount||0,devices:data.cihazlar.filter(r=>r.date===date)};});
    await db.batch([
      db.prepare("INSERT INTO pano_gelir_ga_gun SELECT ?,json_extract(value,'$.gun'),value,? FROM json_each(?) WHERE EXISTS(SELECT 1 FROM pano_gelir_meta WHERE kaynak='ga4' AND kilit=?) ON CONFLICT(kapsam,gun) DO UPDATE SET veri=excluded.veri,zaman=excluded.zaman").bind(scope,now,JSON.stringify(entries),id),
      db.prepare("INSERT INTO pano_gelir_takvim SELECT 'ga4',?,value,'hazir',? FROM json_each(?) WHERE EXISTS(SELECT 1 FROM pano_gelir_meta WHERE kaynak='ga4' AND kilit=?) ON CONFLICT(kaynak,kapsam,gun) DO UPDATE SET durum='hazir',zaman=excluded.zaman").bind(scope,now,JSON.stringify(data.cekilenGunler),id)
    ]);
    return {saatDilimi:data.saatDilimi,cohortDays:data.cohortDays,d1:data.d1,d7:data.d7,kisitli:data.kisitli};
  }, { force, now });
  if(!cached.mevcut)return {bagli:true,...cached,yerelKayit:null};
  const today=gun(now,cached.veri.saatDilimi||'Europe/Istanbul'),range=requestedRange?aralikCoz(requestedRange,today):aralikCoz('30',kaydir(today,-1)),args=[scope,range.baslangic,range.bitis];
  const sum=await db.prepare("SELECT SUM(json_extract(veri,'$.sessions')) AS oturum,SUM(json_extract(veri,'$.sure')) AS sure,SUM(json_extract(veri,'$.firstOpen')) AS firstOpen FROM pano_gelir_ga_gun WHERE kapsam=? AND gun>=? AND gun<=?").bind(...args).first();
  const devices=(await db.prepare("SELECT json_extract(d.value,'$.deviceCategory') AS deviceCategory,json_extract(d.value,'$.operatingSystem') AS operatingSystem,json_extract(d.value,'$.operatingSystemVersion') AS operatingSystemVersion,SUM(json_extract(d.value,'$.sessions')) AS sessions FROM pano_gelir_ga_gun g,json_each(g.veri,'$.devices') d WHERE g.kapsam=? AND g.gun>=? AND g.gun<=? GROUP BY deviceCategory,operatingSystem,operatingSystemVersion").bind(...args).all()).results;
  const local=await db.prepare('SELECT COUNT(*) AS n FROM pano_huni_cihaz WHERE gun>=? AND gun<=?').bind(range.baslangic,range.bitis).first();
  return {bagli:true,...cached,yerelKayit:local.n,veri:{...cached.veri,baslangic:range.baslangic,bitis:range.bitis,oturum:sum.oturum||0,ortalamaSure:sum.oturum?sum.sure/sum.oturum:null,firstOpen:sum.firstOpen||0,cihazlar:devices}};
}
