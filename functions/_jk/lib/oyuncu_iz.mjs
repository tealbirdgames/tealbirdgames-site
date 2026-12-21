// OYUNCU İZİ 1 (19.12.2026, Onur): oyuncu kartında "nereye kaç kez girdi, hangi teklife / ürüne baktı, ödüllü reklamı izledi mi, neden reklam görmedi".
// YALNIZ var olan reklam_sayac tablosundan okur (gün + olay + yer + adet); yeni tablo / yazma yok. Saat tutulmaz; gün tutulur.
// Gezilen ekranlar (hirs · ek_*) oyun 13SURUM31 ile gelir; daha eski sürümdeki oyuncuda yalnız mağaza, teklif ve reklam izleri olur.
export const IZ_SQL = "SELECT gun, olay, yer, SUM(say) AS n FROM reklam_sayac WHERE id = ? AND olay IN ('oturum_basla', 'magaza_acildi', 'urun_bakildi', 'satin_basla', 'satin_iptal', 'satin_hata', 'satin_bekliyor', 'satin_bitti', 'teklif_goruldu',"
  + " 'reklamsiz_teklif_goruldu', 'reklamsiz_teklif_sonra', 'reklamsiz_teklif_vazgec', 'odullu_teklif', 'odullu_tamam', 'odullu_yarim', 'odullu_yok', 'odullu_pasif', 'hirs', 'bildirim_dokunma', 'reklam_yuklendi', 'reklam_hata') GROUP BY gun, olay, yer";
const YER = { ek_gunluk: "gunluk", ek_siralama: "siralama", ek_turnuva: "turnuva", ek_harita: "harita", ek_dunya: "harita", ek_koleksiyon: "gorunum", ek_cark: "cark", ek_profil: "profil" };
const URUN = { urun_bakildi: "bakti", satin_basla: "basladi", satin_iptal: "iptal", satin_hata: "hata", satin_bekliyor: "bekliyor", satin_bitti: "aldi", teklif_goruldu: "teklif" };
const ODUL = { odullu_teklif: "gordu", odullu_tamam: "izledi", odullu_yarim: "yarida", odullu_yok: "gelmedi", odullu_pasif: "gelmedi" };
const DIGER = { adyazdi: "adYazdi", nd_soru: "ndSoru", sek_dunya: "siraSekme", sek_ulke: "siraSekme", sek_arkadas: "siraSekme", davet: "davet", nd_pahali: "ndPahali", nd_yontem: "ndYontem", nd_bakti: "ndBakti", uc_kullandi: "ucluDenedi", uc_teklif: "ucluTeklif", kmb_yetmedi: "kumbaraHatirlat", ek_yetmedi: "altinYetmedi", vz_soru: "vazSoru", vz_al: "vazAldi", ek_puan: "puanSoruldu", ek_gn_cikti: "guncSoruldu", ek_gn_kur: "guncAldi", ek_gn_sonra: "guncSonra" };
/* satırlar → { gunler: [gün…], yerler: {ad: {gün: n}}, urunler: {kod: {adim: {gün: n}}}, oduller: {yer: {adim: {gün: n}}}, diger: {ad: {gün: n}}, reklam: { engelli, saglam, hata, yuklendi } } */
export function izKur(satirlar) {
  const o = { yerler: {}, yapti: {}, urunler: {}, oduller: {}, diger: {}, reklam: { engelli: 0, saglam: 0, hata: 0, yuklendi: 0 } }, G = new Set();
  const ek = (k, a, r) => { const x = k[a] || (k[a] = {}); x[r.gun] = (x[r.gun] || 0) + (Number(r.n) || 0); G.add(r.gun); };
  for (const r of satirlar || []) {
    const y = String(r.yer || "");
    if (r.olay === "oturum_basla") ek(o.yerler, "acilis", r);
    else if (r.olay === "magaza_acildi") ek(o.yerler, "magaza", r);
    else if (r.olay === "bildirim_dokunma") ek(o.diger, "bildirim", r);
    else if (r.olay === "reklamsiz_teklif_goruldu") ek(o.urunler.reklamsiz || (o.urunler.reklamsiz = {}), "teklif", r);
    else if (r.olay === "reklamsiz_teklif_sonra" || r.olay === "reklamsiz_teklif_vazgec") ek(o.urunler.reklamsiz || (o.urunler.reklamsiz = {}), "gecti", r);
    else if (URUN[r.olay]) {
      if (y === "kmb_pencere" || y === "szn_pencere") { ek(o.yerler, y === "kmb_pencere" ? "kumbara" : "sezon", r); continue; }      // ekranın kendisi açıldı (eski paketlerde de sayılır)
      const k = y === "kmb_tanitim" || y === "kmb_ana" || y === "kmb_magaza" ? "kumbara" : /^szn_/.test(y) ? "sezonyilbasi26" : y.replace(/^[a-z]+_/, "");
      ek(o.urunler[k] || (o.urunler[k] = {}), URUN[r.olay], r);
    }
    else if (ODUL[r.olay]) { const k = y.replace(/_[a-z0-9]+$/, ""); ek(o.oduller[k] || (o.oduller[k] = {}), ODUL[r.olay], r); }
    else if (r.olay === "hirs") { if (/^ek_(y_|g_|yp$)/.test(y)) ek(o.yapti, y.slice(3), r); else if (YER[y]) ek(o.yerler, YER[y], r); else if (DIGER[y]) ek(o.diger, DIGER[y], r); }
    else if (r.olay === "reklam_hata") o.reklam.hata += Number(r.n) || 0;
    else if (r.olay === "reklam_yuklendi") { const m = /^yol[a-z]([a-z])([a-z])\d/.exec(y); if (m) { if (m[1] === "h" && m[2] === "g") o.reklam.engelli += Number(r.n) || 0; else if (m[1] === "g") o.reklam.saglam += Number(r.n) || 0; } else if (/^(gecis|odullu|banner)$/.test(y)) o.reklam.yuklendi += Number(r.n) || 0; }
  }
  o.gunler = [...G].sort();
  return o;
}
/* ALTIN 1 (19.12, Onur): oyuncunun elindeki altın. Kaynak: oyun yedeğinin özet sütunları (altin, zaman) — yedeğin İÇERİĞİ okunmaz. → Map id → { altin, zaman } */
export async function altinlar(db, idler) {
  if (!idler.length) return new Map();
  try { return new Map(((await db.prepare("SELECT y.id AS id, y.altin AS altin, y.zaman AS zaman FROM json_each(?) x CROSS JOIN yedek y ON y.id = x.value").bind(JSON.stringify(idler)).all()).results || []).map((r) => [r.id, { altin: Number(r.altin) || 0, zaman: Number(r.zaman) || null }])); }
  catch (e) { if (/no such (table|column)/i.test(String(e && e.message))) return new Map(); throw e; }
}
export async function oyuncuIzi(db, id) {
  try { return izKur((await db.prepare(IZ_SQL).bind(id).all()).results || []); } catch (e) { if (/no such (table|column)/i.test(String(e && e.message))) return null; throw e; }
}
