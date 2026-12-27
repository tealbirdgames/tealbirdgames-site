import { kaydir, toplam } from './gelir_ortak.mjs';
export const ILK_GUN = '2026-11-20';
export function gecerliGun(g) { return typeof g === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(g) && Number.isFinite(Date.parse(g + 'T12:00:00Z')) && kaydir(g, 0) === g; }
export function aralikCoz(value, today) {
  let lo, hi = today;
  if (!value || value === '30') lo = kaydir(today, -29);
  else if (value === '1' || value === '7' || value === '90') lo = kaydir(today, 1 - Number(value));
  else if (value === 'tumu') lo = ILK_GUN;
  else {
    const parts = String(value).split('..'); if (parts.length !== 2) throw new Error('aralik');
    [lo, hi] = parts;
    if (!gecerliGun(lo) || !gecerliGun(hi) || lo < ILK_GUN || hi > today || lo > hi) throw new Error('aralik');
  }
  lo = lo < ILK_GUN ? ILK_GUN : lo;
  if (!gecerliGun(today) || lo > hi) throw new Error('aralik');
  return { baslangic: lo, bitis: hi, gunSayisi: Math.round((Date.parse(hi) - Date.parse(lo)) / 86400000) + 1 };
}
export function tarihler(lo, hi) { const out = []; for (let d = lo; d <= hi; d = kaydir(d, 1)) out.push(d); return out; }
export function aralikGrupla(days, maxDays = 31) {
  const groups = [];
  for (const day of [...new Set(days)].sort()) {
    const last = groups.at(-1);
    if (last && last.length < maxDays && kaydir(last.at(-1), 1) === day) last.push(day); else groups.push([day]);
  }
  return groups;
}
// Only SQL aggregate rows cross this boundary, never the provider's raw rows.
export async function aralikOzet(db, source, scope, range) {
  const { baslangic: lo, bitis: hi } = range;
  const base = `FROM pano_gelir_gun g JOIN pano_gelir_takvim t ON t.kaynak=g.kaynak AND t.gun=g.gun AND t.kapsam=? AND t.durum='hazir' WHERE g.kaynak=? AND g.gun>=? AND g.gun<=?`;
  const fields = `g.para,COALESCE(json_extract(g.veri,'$.pay_para'),'') AS pay_para,
    SUM(g.gosterim) AS gosterim,SUM(g.adet) AS adet,SUM(g.tutar) AS tutar,
    SUM(COALESCE(json_extract(g.veri,'$.tiklama'),0)) AS tiklama,
    SUM(COALESCE(json_extract(g.veri,'$.eslesen'),0)) AS eslesen,
    SUM(COALESCE(json_extract(g.veri,'$.indirme'),0)) AS indirme,
    SUM(COALESCE(json_extract(g.veri,'$.pay'),0)) AS pay`;
  const read = async expr => (await db.prepare(`SELECT ${expr} AS ad,${fields} ${base} GROUP BY ad,g.para,pay_para ORDER BY ad`).bind(scope,source,lo,hi).all()).results;
  const merge = rows => Object.entries(Object.groupBy(rows,r=>r.ad)).map(([ad, values])=>({ad,...toplam(values)}));
  const totals = await read("'toplam'");
  const ulkeler = merge(await read('g.ulke')), birimler = merge(await read('g.birim'));
  const daily = merge(await read('g.gun'));
  const coverage = (await db.prepare('SELECT gun,durum FROM pano_gelir_takvim WHERE kaynak=? AND kapsam=? AND gun>=? AND gun<=? ORDER BY gun').bind(source,scope,lo,hi).all()).results;
  const ready = new Set(coverage.filter(r=>r.durum==='hazir').map(r=>r.gun)), dayMap = new Map(daily.map(r=>[r.ad,r]));
  const empty = () => ({...toplam([]),...(source==='admob'?{tutar:{TRY:0},ecpm:{TRY:null}}:{})});
  const gunluk = tarihler(lo,hi).map(d=>({ ...(dayMap.get(d)||{ad:d,...empty()}), durum:ready.has(d)?'hazir':'yok' }));
  let haftalik=[];
  if(range.gunSayisi>30){
    const weeks=new Map(merge(await read("date(g.gun, '-' || ((CAST(strftime('%w',g.gun) AS INTEGER)+6)%7) || ' days')")).map(r=>[r.ad,r]));
    const monday=d=>kaydir(d,-((new Date(d+'T12:00:00Z').getUTCDay()+6)%7));
    haftalik=Object.entries(Object.groupBy(gunluk,r=>monday(r.ad))).map(([ad,days])=>({...weeks.get(ad)||{ad,...empty()},durum:days.every(d=>d.durum==='yok')?'yok':'hazir',eksikGun:days.filter(d=>d.durum==='yok').length}));
  }
  return { aralik:range, toplam:totals.length?toplam(totals):empty(), ulkeler,birimler,gunluk,haftalik,eksikGunler:gunluk.filter(d=>d.durum==='yok').map(d=>d.ad) };
}
// JETFOLD: oyunun gösterim başına gelir ölçümü (ad_gelir) her yeni oyuncuda bu günden beri var
export const OLCUM_ILK = "2026-12-28";
