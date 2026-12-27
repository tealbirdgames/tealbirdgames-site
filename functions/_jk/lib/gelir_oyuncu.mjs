import { opakYap, opakCoz } from './pano.mjs'; import { eksikGosterim } from './reklam_say.mjs';
import { gun, kaydir } from './gelir_ortak.mjs';
import { kapsamHash } from './gelir_cache.mjs';
import { ADMOB_GEREKLI } from './gelir_admob.mjs';
import { jsonCache } from './gelir_jsoncache.mjs';
import { ILK_GUN, aralikCoz, gecerliGun } from './gelir_aralik.mjs';
const all = async (db, sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;
export function formatBul(olay) { return olay === 'gecis_gosterildi' ? 'interstitial' : olay === 'odullu_basladi' ? 'rewarded' : olay === 'banner_gosterim' ? 'banner' : null; }      // PANO REKLAM GETİRİ 1: banner geliri de gösterim payıyla oyuncuya
export function gelirDagit(reports, counters) {
  const groups = new Map(), totals = new Map(), result = new Map(); let unallocated = 0;
  for (const r of reports) {
    // PANO KAPANIS 1: "ödüllü geçiş" oyunun sayacında ödüllü sayılır; AdMob'da ayrı tür adıyla gelir (eskiden hiç dağıtılmıyordu)
    const ham = String(r.tur || '').toLowerCase(), format = ham === 'rewarded_interstitial' ? 'rewarded' : ham;
    if (!['interstitial', 'rewarded', 'banner'].includes(format) || r.para !== 'TRY') continue;
    const k = [r.gun, r.ulke, format].join('|'); totals.set(k, (totals.get(k) || 0) + Math.round(r.tutar * 1e6));
  }
  for (const r of counters) {
    const format = formatBul(r.olay); if (!format || !(r.say > 0) || !r.ulke) continue;
    const k = [r.gun, r.ulke, format].join('|'); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r);
  }
  for (const [k, micro] of totals) {
    const list = (groups.get(k) || []).sort((a, b) => a.id.localeCompare(b.id));
    const count = list.reduce((s, r) => s + r.say, 0); if (!count) { unallocated += micro; continue; }
    let assigned = 0;
    list.forEach((r, i) => {
      const amount = i === list.length - 1 ? micro - assigned : Math.trunc(micro * r.say / count); assigned += amount;
      const key = r.gun + '|' + r.id, prev = result.get(key);
      if (prev) prev.tutar_micro += amount; else result.set(key, { gun: r.gun, id: r.id, tutar_micro: amount, para: 'TRY', kesinlik: 'tahmin' });
    });
  }
  return { rows: [...result.values()], dagitilmayanMicro: unallocated };
}
export async function oyuncuHazirla(db, env, now = Date.now(), force = false) {
  const today = gun(now), meta = await db.prepare("SELECT * FROM pano_gelir_meta WHERE kaynak='admob'").first();
  const elle = meta?.kapsam === 'elle', scope = elle ? 'elle' : await kapsamHash(ADMOB_GEREKLI.map(k => env[k]));      // JETFOLD: elle aktarım
  if ((!elle && ADMOB_GEREKLI.some(k => !env[k])) || !meta?.son_cekim || meta.kapsam !== scope) return { mevcut: false, mesaj: 'Tahmin için AdMob raporunu Gelir sekmesinden alın.' };
  const signature = `${scope}|${meta.son_cekim}|${today}|arsiv3`;
  return jsonCache(db, 'oyuncu', signature, async id => {
    const ready = await all(db, `SELECT t.gun,t.zaman FROM pano_gelir_takvim t LEFT JOIN pano_gelir_oyuncu_takvim p ON p.gun=t.gun WHERE t.kaynak='admob' AND t.kapsam=? AND t.durum='hazir' AND t.gun>=? AND t.gun<=? AND (p.gun IS NULL OR p.kapsam<>? OR t.zaman>p.kaynak_zaman OR t.gun>=?)`, scope,ILK_GUN,today,scope,kaydir(today,-2));
    let days=ready.map(r=>r.gun);
    const counters = await all(db, `SELECT r.gun,r.id,r.olay,u.ulke,SUM(r.say) AS say FROM reklam_sayac r LEFT JOIN oyuncu_ulke u ON u.id=r.id WHERE r.gun IN(SELECT value FROM json_each(?)) AND r.olay IN ('gecis_gosterildi','odullu_basladi','banner_gosterim') GROUP BY r.gun,r.id,r.olay,u.ulke`, JSON.stringify(days));
    if (days.length) {      // REKLAM SAYIM 1: oyunun sayacının kaçırdığı gösterimler de paya girer
      const gunler = new Set(days), ek = (await eksikGosterim(db, days.reduce((a, b) => (a < b ? a : b)), days.reduce((a, b) => (a > b ? a : b)))).filter(f => gunler.has(f.gun)), bul = new Map(counters.map(r => [r.gun + '|' + r.id + '|' + r.olay, r]));
      const ulke = ek.length ? new Map((await all(db, 'SELECT u.id,u.ulke FROM json_each(?) x JOIN oyuncu_ulke u ON u.id=x.value', JSON.stringify([...new Set(ek.map(f => f.id))]))).map(r => [r.id, r.ulke])) : new Map();
      for (const f of ek) { const c = bul.get(f.gun + '|' + f.id + '|' + f.olay); if (c) c.say = Number(c.say) + f.n; else counters.push({ gun: f.gun, id: f.id, olay: f.olay, ulke: ulke.get(f.id) || null, say: f.n }); }
    }
    // Retention may have removed old raw counters; do not erase an archived estimate.
    const protectedDays=await all(db,`SELECT DISTINCT p.gun FROM pano_gelir_oyuncu p JOIN pano_gelir_oyuncu_takvim t ON t.gun=p.gun AND t.kapsam=? WHERE p.gun<? AND p.gun IN(SELECT value FROM json_each(?))`,scope,kaydir(today,-2),JSON.stringify(days));
    const hasCounters=new Set(counters.map(r=>r.gun)), keep=new Set(protectedDays.filter(r=>!hasCounters.has(r.gun)).map(r=>r.gun));
    days=days.filter(d=>!keep.has(d));
    const reports=await all(db,`SELECT gun,ulke,LOWER(json_extract(veri,'$.tur')) AS tur,para,SUM(tutar) AS tutar FROM pano_gelir_gun WHERE kaynak='admob' AND (birim LIKE 'JF %' OR birim LIKE 'Jetfold %') AND gun IN(SELECT value FROM json_each(?)) GROUP BY gun,ulke,tur,para`,JSON.stringify(days));
    const data = gelirDagit(reports, counters);
    await db.batch([
      db.prepare("DELETE FROM pano_gelir_oyuncu WHERE gun IN(SELECT value FROM json_each(?)) AND EXISTS(SELECT 1 FROM pano_gelir_meta WHERE kaynak='oyuncu' AND kilit=?)").bind(JSON.stringify(days),id),
      db.prepare("INSERT INTO pano_gelir_oyuncu SELECT json_extract(value,'$.gun'),json_extract(value,'$.id'),json_extract(value,'$.tutar_micro'),json_extract(value,'$.para'),'tahmin' FROM json_each(?) WHERE EXISTS(SELECT 1 FROM pano_gelir_meta WHERE kaynak='oyuncu' AND kilit=?)").bind(JSON.stringify(data.rows), id),
      db.prepare("INSERT INTO pano_gelir_oyuncu_takvim SELECT j.value,?,?,t.zaman FROM json_each(?) j JOIN pano_gelir_takvim t ON t.gun=j.value AND t.kaynak='admob' AND t.kapsam=? WHERE EXISTS(SELECT 1 FROM pano_gelir_meta WHERE kaynak='oyuncu' AND kilit=?) ON CONFLICT(gun) DO UPDATE SET kapsam=excluded.kapsam,zaman=excluded.zaman,kaynak_zaman=excluded.kaynak_zaman").bind(scope,now,JSON.stringify(days),scope,id)
    ]);
    return { dagitilmayanMicro: data.dagitilmayanMicro, oyuncuGun: data.rows.length, admobSonCekim: meta.son_cekim };
  }, { force, now });
}
export async function kesinTabloVar(db) {
  const found = await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='reklam_gelir'").first();
  if (!found) return false;
  const cols = (await db.prepare('PRAGMA table_info(reklam_gelir)').all()).results.map(x => x.name);
  if (!['gun', 'id', 'yer', 'platform', 'para', 'kesinlik', 'micro_toplam', 'say'].every(c => cols.includes(c))) throw new Error('kesin-sema-uyumsuz');
  return true;
}
// Exact client event revenue wins for the entire requested player/date window.
// Do not add the estimate to it: coverage may be partial and would double-count.
export async function oyuncuGelirOku(db, env, query = {}, now = Date.now()) {
  // Player counters use client days, not AdMob's Pacific reporting date.
  const today = gun(now, 'Europe/Istanbul');
  let lo,hi;
  if(query.gun) {hi=query.gun;if(!gecerliGun(hi)||hi<ILK_GUN||hi>kaydir(today,1))throw new Error('gun');lo=query.aralik==='1'?hi:[ILK_GUN,kaydir(hi,-29)].sort().at(-1);}
  else {try {const range=aralikCoz(query.aralik,today);lo=range.baslangic;hi=range.bitis;}catch{throw new Error('gun');}}
  let keys = null;
  if (query.keys) {
    if (!Array.isArray(query.keys) || query.keys.length > 100 || query.keys.some(k => typeof k !== 'string' || k.length > 200)) throw new Error('anahtarlar');
    keys = await Promise.all(query.keys.map(async k => ({ k, id: await opakCoz(k, env.PANO_ANAHTAR) })));
    if (keys.some(k => !k.id)) throw new Error('anahtarlar');
  }
  const cache = await oyuncuHazirla(db, env, now, !!query.force);
  const exact = await kesinTabloVar(db);
  const only = keys ? ' AND id IN (SELECT value FROM json_each(?4))' : '';
  const exactSql = exact ? `SELECT id,para,SUM(micro_toplam) AS micro,SUM(say) AS say FROM reklam_gelir WHERE gun>=?1 AND gun<=?2 AND kesinlik=3${only} GROUP BY id,para` : `SELECT '' AS id,'' AS para,0 AS micro,0 AS say WHERE 0`;
  const cte = `WITH kesin AS (${exactSql}), secili AS (
    SELECT id,para,micro,say,'kesin' AS kesinlik FROM kesin
    UNION ALL SELECT p.id,p.para,SUM(p.tutar_micro),NULL,'tahmin' FROM pano_gelir_oyuncu p WHERE ?3=1 AND p.gun>=?1 AND p.gun<=?2${only} AND NOT EXISTS(SELECT 1 FROM kesin k WHERE k.id=p.id) GROUP BY p.id,p.para
  )`;
  const args = [lo, hi, cache.mevcut ? 1 : 0];
  let rows;
  if (keys) {
    rows = await all(db, cte + ` SELECT s.* FROM secili s JOIN json_each(?4) j ON j.value=s.id`, ...args, JSON.stringify(keys.map(k => k.id)));
  } else {
    const offset = Number(query.offset || 0), limit = query.top ? 20 : 50;
    if (!Number.isInteger(offset) || offset < 0 || offset > 100000) throw new Error('sayfa');
    rows = await all(db, cte + `, sirali AS (SELECT id,SUM(CASE WHEN para='TRY' THEN micro ELSE 0 END) AS tl FROM secili GROUP BY id ORDER BY tl ${query.asc ? 'ASC' : 'DESC'},id LIMIT ?4 OFFSET ?5) SELECT s.* FROM secili s JOIN sirali l ON l.id=s.id ORDER BY l.tl ${query.asc ? 'ASC' : 'DESC'},s.id,s.para`, ...args, limit + 1, offset);
  }
  const ids = [...new Set(rows.map(r => r.id))], names = ids.length ? await all(db, 'SELECT id,ad FROM skor WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(ids)) : [];
  const nameMap = new Map(names.map(r => [r.id, r.ad])), grouped = new Map();
  for (const r of rows) { if (!grouped.has(r.id)) grouped.set(r.id, []); grouped.get(r.id).push({ para: r.para, micro: r.micro, say: r.say, kesinlik: r.kesinlik }); }
  const out = await Promise.all((keys ? keys.map(x => x.id) : ids).map(async id => {
    const values = grouped.get(id) || [];
    return { k: keys?.find(k => k.id === id)?.k || await opakYap(id, env.PANO_ANAHTAR), ad: nameMap.get(id) || null, reklamGelir: values.length === 1 ? values[0] : null, reklamGelirler: values };
  }));
  const limit = query.top ? 20 : 50;
  return { ok: true, gun: hi, baslangic: lo, kesinTablo: exact, tahmin: cache, devam: !keys && out.length > limit, liste: keys ? out : out.slice(0, limit), not: 'Kesin: istemcinin reklam gelir olayı; mağaza ödemesi değildir. Kesin kayıt varsa aynı aralıktaki tahmin eklenmez. Tahmin: AdMob ülke/format geliri, kayıt paylaşan oyuncuların gösterimlerine dağıtılır; gerçek kişi geliri değildir. Gün/saat ve son ülke farkları olabilir. TL sıralaması yalnız TRY tutarlarını karşılaştırır.' };
}
