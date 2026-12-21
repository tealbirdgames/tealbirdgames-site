// PANO SATIN 1. Makbuz, islem numarasi, fiyat, para birimi tutulmaz.
// Sema once uygulanir. INSERT + tetikleyici tek atomik islem: tekrar ve eszamanli paketler sayilmaz.
export const SATIN_URUNLER = ["reklamsiz", "baslangic", "mini", "buyuk", "usta", "dev", "setaltin", "setusta", "sethepsi", "cephanekucuk", "zorbolum", "cephanebuyuk", "bombakasasi", "uclukasasi", "can24", "haftasonu", "altin1000", "altin5000", "altin10000", "altin25000", "altin50000", "altin100000", "kumbara", "sezonyilbasi26", "devamilk", "devam", "reklamsizdestek", "destekkucuk", "destekorta", "destekbuyuk"];
const gun = ms => new Date(ms).toISOString().slice(0,10);
const tam = (v,a,b) => Number.isInteger(v)&&v>=a&&v<=b;
export function satinDogrula(r,simdi=Date.now()) {
  if(!r || !tam(r.paket,1,2147483647) || !Array.isArray(r.satirlar) || !r.satirlar.length || r.satirlar.length>20) return {ok:false,neden:'paket'};
  const lo=gun(simdi-14*86400000),hi=gun(simdi+86400000);
  for(const a of r.satirlar) {
    if(!Array.isArray(a)||a.length!==6) return {ok:false,neden:'satir'};
    const [g,u,p,d,s,n]=a;
    if(typeof g!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(g)||!Number.isFinite(Date.parse(g))||gun(Date.parse(g))!==g||g<lo||g>hi) return {ok:false,neden:'gun'};
    if(!SATIN_URUNLER.includes(u)||!['ios','android','web'].includes(p)||!tam(d,0,99999999)||typeof s!=='string'||!/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,23}$/.test(s)||!tam(n,1,20)) return {ok:false,neden:'deger'};
  }
  return {ok:true};
}
export async function satinKabul(db,id,r,simdi=Date.now()) {
  const v=satinDogrula(r,simdi); if(!v.ok) return {...v,paket:r?.paket};
  try {
    const x=await db.prepare('INSERT OR IGNORE INTO satin_paket(id,paket,gun,veri) VALUES(?,?,?,?)').bind(id,r.paket,gun(simdi),JSON.stringify(r.satirlar)).run();
    return {ok:true,paket:r.paket,yinelenen:!(x.meta?.changes>0)};
  } catch { return {ok:false,hata:true,paket:r.paket}; }
}
export async function satinSil(db,id) {
  await db.batch([db.prepare('DELETE FROM satin_sayac WHERE id=?').bind(id),db.prepare('DELETE FROM satin_paket WHERE id=?').bind(id)]);
}
export async function satinBakim(db,esik,n=500) {
  await db.batch([db.prepare('DELETE FROM satin_sayac WHERE (gun,id,urun,platform,derleme) IN (SELECT gun,id,urun,platform,derleme FROM satin_sayac WHERE gun<? LIMIT ?)').bind(esik,n),db.prepare('DELETE FROM satin_paket WHERE (id,paket) IN (SELECT id,paket FROM satin_paket WHERE gun<? LIMIT ?)').bind(esik,n)]);
  const r=await db.prepare('SELECT EXISTS(SELECT 1 FROM satin_sayac WHERE gun<?) OR EXISTS(SELECT 1 FROM satin_paket WHERE gun<?) AS kalan').bind(esik,esik).first();
  return !!r.kalan;
}
export async function satinIndeks(db) {
  const r=await db.prepare('SELECT veri FROM pano_satin_indeks WHERE id=1').first();
  if(!r) throw new Error('pano_satin semasi eksik');
  return JSON.parse(r.veri);
}
export function satinSuz(l,s,indeks) {
  const ulke=String(s.ulke||'').split(',').filter(Boolean);
  if(ulke.length>250||ulke.some(x=>!/^([A-Z]{2}|--)$/ .test(x))||['satin','ret','kabul'].some(k=>s[k]&&!['0','1'].includes(String(s[k])))) return null;
  return l.map(p=>{const x=indeks[p.id]||[null,0,0,0];return {...p,ulke:x[0],satin:x[1],teklifRet:x[2],teklifKabul:x[3]};})
    .filter(p=>(!ulke.length||ulke.includes(p.ulke||'--'))&&(s.satin!=='1'||p.satin>0)&&(s.ret!=='1'||p.teklifRet>0)&&(s.kabul!=='1'||p.teklifKabul>0));
}
export async function satinOyuncu(db,id) {
  return (await db.prepare('SELECT urun,SUM(say) AS adet,MIN(gun) AS ilkGun,MAX(gun) AS sonGun FROM satin_sayac WHERE id=? GROUP BY urun ORDER BY urun').bind(id).all()).results;
}
export async function satinOzet(db,bugun) {
  const alt=gun(Date.parse(bugun)-6*86400000);
  const r=(await db.prepare("SELECT CASE WHEN gun=? THEN 1 ELSE 0 END AS b, CASE WHEN gun>=? THEN 1 ELSE 0 END AS y,id,urun,SUM(say) AS n FROM satin_sayac WHERE gun<=? GROUP BY b,y,id,urun").bind(bugun,alt,bugun).all()).results;
  const o={};
  for(const [ad,filtre] of [['bugun',x=>x.b],['son7',x=>x.y],['toplam',()=>true]]) {
    const l=r.filter(filtre), u=new Map();
    for(const x of l){const a=u.get(x.urun)||{urun:x.urun,adet:0,idler:new Set()};a.adet+=x.n;a.idler.add(x.id);u.set(x.urun,a);}
    o[ad]={adet:l.reduce((n,x)=>n+x.n,0),oyuncu:new Set(l.map(x=>x.id)).size,urunler:[...u.values()].map(x=>({urun:x.urun,adet:x.adet,oyuncu:x.idler.size}))};
  }
  return o;
}
