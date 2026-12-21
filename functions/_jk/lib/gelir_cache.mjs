import { ttlAl, kaydir, gun } from './gelir_ortak.mjs';
import { ILK_GUN, tarihler, aralikCoz, aralikOzet } from './gelir_aralik.mjs';
export async function kapsamHash(values) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(values)));
  return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
export function cekimPlani(coverage, today) {
  const ready = new Set(coverage.filter(r=>r.durum==='hazir').map(r=>r.gun));
  return tarihler(ILK_GUN,today).filter(d=>!ready.has(d)||d>=kaydir(today,-2));
}
export async function kaynakOku(db, source, scope, today, force, fetchReport, now=Date.now(), range=aralikCoz('30',today)) {
  const read = ()=>db.prepare('SELECT * FROM pano_gelir_meta WHERE kaynak=?').bind(source).first();
  let meta=await read(), wait=0; const TTL=ttlAl(source);
  // PANO YENİLE 1: AdMob'da saat dilimi bilgisi olmayan (saat dilimi düzeltmesinden önceki) çekim taze sayılmaz
  const fresh=meta?.kapsam===scope && meta.son_cekim>0 && now-meta.son_cekim<TTL && JSON.parse(meta.bilgi).bugun===today && JSON.parse(meta.bilgi).arsiv===2 && (source!=='admob'||!!JSON.parse(meta.bilgi).saatDilimi);
  // force: true → zorla; sayı (ms) → yalnız son çekim bundan eskiyse zorla (alt sınır)
  const zorla=force===true||(typeof force==='number'&&!(meta?.son_cekim>now-force));
  if(zorla||!fresh) {
    const id=crypto.randomUUID();
    const claim=await db.prepare(`INSERT INTO pano_gelir_meta(kaynak,son_deneme,kilit_son,kilit) VALUES(?,?,?,?) ON CONFLICT(kaynak) DO UPDATE SET son_deneme=excluded.son_deneme,kilit_son=excluded.kilit_son,kilit=excluded.kilit WHERE pano_gelir_meta.son_deneme<=? AND pano_gelir_meta.kilit_son<=? RETURNING kaynak`).bind(source,now,now+300000,id,now-60000,now).first();
    if(claim) {
      try {
        const scopeChanged=meta?.kapsam!==scope;
        const coverage=scopeChanged?[]:(await db.prepare('SELECT gun,durum FROM pano_gelir_takvim WHERE kaynak=? AND kapsam=?').bind(source,scope).all()).results;
        let days=cekimPlani(coverage,today);
        let {rows,eksikGunler=[],saatDilimi}=await fetchReport(days);
        // PANO ADMOB BUGÜN 2: rapor saat dilimi değiştiyse (ör. Pasifik → hesabın saat dilimi) bütün günler o saat diliminde yeniden çekilir
        const eskiSd=(()=>{try{return JSON.parse(meta?.bilgi||'{}').saatDilimi;}catch{return undefined;}})();
        const sdDegisti=!!saatDilimi&&saatDilimi!==(eskiSd||'America/Los_Angeles');
        if(sdDegisti){days=tarihler(ILK_GUN,gun(now,saatDilimi));({rows,eksikGunler=[]}=await fetchReport(days));}
        const gunYaz=sdDegisti?gun(now,saatDilimi):today;      // çağıran "bugün"ü zaten saklanan saat diliminde verir
        const requested=new Set(days), missing=new Set(eksikGunler);
        if(eksikGunler.some(d=>!requested.has(d))||rows.some(r=>!requested.has(r.gun)||missing.has(r.gun))) throw new Error('rapor-araligi');
        const completed=days.filter(d=>!missing.has(d));
        const guard='EXISTS(SELECT 1 FROM pano_gelir_meta WHERE kaynak=? AND kilit=?)';
        // Delete only successfully refreshed dates. Old dates and 404 reports survive.
        // Keys are allocated above the retained maximum, so legacy row ids need no migration.
        await db.batch([
          db.prepare(`DELETE FROM pano_gelir_takvim WHERE kaynak=? AND (?=1 OR kapsam<>?) AND ${guard}`).bind(source,scopeChanged?1:0,scope,source,id),
          db.prepare(`DELETE FROM pano_gelir_gun WHERE kaynak=? AND gun IN(SELECT value FROM json_each(?)) AND ${guard}`).bind(source,JSON.stringify(completed),source,id),
          db.prepare(`INSERT INTO pano_gelir_gun SELECT ?, (SELECT COALESCE(MAX(sira),-1)+1 FROM pano_gelir_gun WHERE kaynak=?)+CAST(j.key AS INTEGER),json_extract(j.value,'$.gun'),json_extract(j.value,'$.ulke'),json_extract(j.value,'$.birim'),json_extract(j.value,'$.gosterim'),json_extract(j.value,'$.adet'),json_extract(j.value,'$.tutar'),json_extract(j.value,'$.para'),j.value FROM json_each(?) j WHERE ${guard}`).bind(source,source,JSON.stringify(rows),source,id),
          db.prepare(`INSERT INTO pano_gelir_takvim SELECT ?,?,j.value,CASE WHEN j.value IN(SELECT value FROM json_each(?)) THEN 'yok' ELSE 'hazir' END,? FROM json_each(?) j WHERE ${guard} ON CONFLICT(kaynak,kapsam,gun) DO UPDATE SET durum=CASE WHEN excluded.durum='yok' AND pano_gelir_takvim.durum='hazir' THEN 'hazir' ELSE excluded.durum END,zaman=excluded.zaman`).bind(source,scope,JSON.stringify(eksikGunler),now,JSON.stringify(days),source,id),
          db.prepare("UPDATE pano_gelir_meta SET son_cekim=?,kapsam=?,bilgi=?,hata=0,hata_kodu='',kilit_son=0,kilit='' WHERE kaynak=? AND kilit=?").bind(now,scope,JSON.stringify({bugun:gunYaz,arsiv:2,eksikGunler,...(saatDilimi?{saatDilimi}:{})}),source,id)
        ]);
      } catch(e) {
        await db.prepare("UPDATE pano_gelir_meta SET hata=1,hata_kodu=?,kilit_son=0,kilit='' WHERE kaynak=? AND kilit=?").bind(hataKodu(e),source,id).run();
      }
    } else { meta=await read();wait=Math.max(1,Math.ceil((Math.max(meta.son_deneme+60000,meta.kilit_son)-now)/1000)); }
    meta=await read();
  }
  const available=meta?.kapsam===scope && meta.son_cekim>0;
  const summary=await aralikOzet(db,source,available?scope:'',range);
  return {bagli:true,mevcut:available,eski:available&&(now-meta.son_cekim>=TTL||!!meta.hata),hata:!!meta?.hata,sonCekim:available?meta.son_cekim:null,bekle:wait,bugun:today,saatDilimi:(()=>{try{return JSON.parse(meta?.bilgi||'{}').saatDilimi;}catch{return undefined;}})()||'America/Los_Angeles',...summary};
}
// Store only known short codes, never error text from a credential-bearing request.
export function hataKodu(e) {const m=String(e?.message||'');return /^(oauth|admob|asc)-\d{3}$/.test(m)||['rapor-bicimi','eksik-rapor','para-birimi','rapor-araligi','gzip-bicimi','uygulama-ayari'].includes(m)?m:'gelir-alinamadi';}
