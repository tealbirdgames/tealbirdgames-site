// PANO OYUNCU DETAY 1 (15.12.2026): oyuncu başına "kimlik ve geliş" bilgisi — YALNIZ sunucuda zaten duran tablolardan okur, yeni tablo / yazma YOK.
//   teklif : reklamsız oyna teklifi (reklam_sayac olayları reklamsiz_teklif_goruldu / _kabul / _ret; saklanan gün aralığında toplam)
//   satin  : mağaza satın almaları (satin_sayac; ürün başına adet, ilk gün)
//   kayit  : sunucuya ilk kayıt (pano_huni_cihaz: kayıt günü, platform = kayıt isteğinin tarayıcı bilgisinden, kaynak = edinim etiketi)
// Kabul penceresi (şartlar) tarihi sunucuya GELMİYOR (oyun yalnız cihazda "ks.sart" tutar) → burada yok; pano bunu açıkça yazar.
// Uygulama içinden gelen kayıtta oyun reklam kaynağı (Play Install Referrer / Apple AdServices) GÖNDERMİYOR → kaynak "bilinmiyor" kalır.
// Her sorgu kimlik listesine dizinden gider (reklam_sayac_id, satin_sayac_id, pano_huni_cihaz birincil anahtarı). Tablo yoksa o parça boş döner.
export const TEKLIF_OLAYLARI = { reklamsiz_teklif_goruldu: "goruldu", reklamsiz_teklif_kabul: "kabul", reklamsiz_teklif_ret: "ret" };
export const DETAY_TEKLIF_SQL = "SELECT id, olay, SUM(say) AS n, MIN(gun) AS ilk, MAX(gun) AS son FROM reklam_sayac WHERE id IN (SELECT value FROM json_each(?))"
  + " AND olay IN ('reklamsiz_teklif_goruldu', 'reklamsiz_teklif_kabul', 'reklamsiz_teklif_ret') GROUP BY id, olay";
export const DETAY_SATIN_SQL = "SELECT id, urun, SUM(say) AS n, MIN(gun) AS ilk FROM satin_sayac WHERE id IN (SELECT value FROM json_each(?)) GROUP BY id, urun";
export const DETAY_KAYIT_SQL = "SELECT id, gun, platform, kaynak FROM pano_huni_cihaz WHERE id IN (SELECT value FROM json_each(?))";
// Oyuncular sekmesi tablosu: ad değişikliği sayısı + en son eski → yeni
export const DETAY_AD_SQL = "SELECT g.id, g.n, a.zaman, a.eski, a.yeni FROM (SELECT id, COUNT(*) AS n, MAX(zaman) AS son FROM ad_gecmis WHERE id IN (SELECT value FROM json_each(?)) GROUP BY id) g JOIN ad_gecmis a ON a.id = g.id AND a.zaman = g.son";
export const KAYNAK_AD = { "meta-tr": "Meta · Türkiye", "meta-in": "Meta · Hindistan", "meta-us": "Meta · ABD", "meta-eu": "Meta · Avrupa", "meta-reels": "Meta · Reels",
  instagram: "Instagram", website: "Web sitesi", profil: "Sosyal profil", qr: "QR kod", "apple-ads": "Apple Ads" };

const tabloYok = (e) => /no such (table|index|column)/i.test(String(e && e.message));
async function satirlar(db, sql, idler) {
  try { return (await db.prepare(sql).bind(JSON.stringify(idler)).all()).results || []; } catch (e) { if (tabloYok(e)) return null; throw e; }
}

/* kimlikler → Map(id → { teklif: { goruldu, kabul, ret, ilk, son } | null, satin: { adet, urunler: [{ urun, adet, ilk }] } | null, kayit: { gun, platform, kaynak } | null })
   dilim: tek sorguda en çok kimlik (D1 bağlama sınırı yok; json_each tek değişken). */
export async function oyuncuDetaylari(db, idler, dilim = 400) {
  const m = new Map(), l = [...new Set(idler || [])];
  if (!db || !l.length) return m;
  const al = (id) => { let x = m.get(id); if (!x) { x = { teklif: null, satin: null, kayit: null, ad: null }; m.set(id, x); } return x; };
  for (let i = 0; i < l.length; i += dilim) {
    const d = l.slice(i, i + dilim);
    for (const r of (await satirlar(db, DETAY_TEKLIF_SQL, d)) || []) {
      const t = al(r.id).teklif || (al(r.id).teklif = { goruldu: 0, kabul: 0, ret: 0, ilk: null, son: null }), a = TEKLIF_OLAYLARI[r.olay];
      if (!a) continue; t[a] += Number(r.n) || 0;
      if (r.ilk && (!t.ilk || r.ilk < t.ilk)) t.ilk = r.ilk; if (r.son && (!t.son || r.son > t.son)) t.son = r.son;
    }
    for (const r of (await satirlar(db, DETAY_SATIN_SQL, d)) || []) {
      const s = al(r.id).satin || (al(r.id).satin = { adet: 0, urunler: [] }), n = Number(r.n) || 0;
      s.adet += n; s.urunler.push({ urun: r.urun, adet: n, ilk: r.ilk || null });
    }
    for (const r of (await satirlar(db, DETAY_KAYIT_SQL, d)) || []) al(r.id).kayit = { gun: r.gun || null, platform: r.platform || "bilinmiyor", kaynak: r.kaynak || "bilinmiyor" };
    for (const r of (await satirlar(db, DETAY_AD_SQL, d)) || []) al(r.id).ad = { sayi: Number(r.n) || 0, eski: r.eski, yeni: r.yeni, zaman: Number(r.zaman) || null };
  }
  for (const x of m.values()) if (x.satin) x.satin.urunler.sort((a, b) => (a.ilk || "") < (b.ilk || "") ? -1 : (a.ilk || "") > (b.ilk || "") ? 1 : a.urun < b.urun ? -1 : 1);
  return m;
}

// yanıta giden biçim (kimlik YOK). kaynakAd: etiket biliniyorsa Türkçe adı.
export function detayDis(x) {
  if (!x) return { teklif: null, satin: null, kayit: null, adGecmis: null };
  const k = x.kayit ? { ...x.kayit, kaynakAd: KAYNAK_AD[x.kayit.kaynak] || null } : null;
  return { teklif: x.teklif, satin: x.satin, kayit: k, adGecmis: x.ad || null };
}
