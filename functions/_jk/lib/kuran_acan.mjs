// PANO KURAN / AÇAN 1 (18.12.2026, Onur): her kampanyada iki sayı yan yana.
//   KURAN = oyunu telefonuna yükleyen. Reklam platformunun kendi sayısı (Google: Play yüklemesi; iPhone'da Google yalnız ilk açılışı sayar).
//   AÇAN  = oyunu açıp "Kabul"e basan. Bizim oyuncu kaydımız (kaynak etiketi × ülke → kampanya). Etiket 1300 ile geldi: 16.12.2026 öncesi bilinmez.
//           Google Android'de gün gün bizim kayıt ile GA4 "yeni kullanıcı"dan BÜYÜK olan (ikisi de eksik sayar, fazla saymaz).
// Google kurulumu otomatik gelir (gads_api.mjs); elle sayı YOK.
import { kanalBul, bolgeBul } from "./getiri.mjs";

export const ACAN_ILK = "2026-12-16";      // kaynak etiketinin (1300) ilk günü

// kampanya adından kısa başlık: "Jetfold - Android - Yükleme - Hindistan" → { platform: "Android", yer: "Hindistan" }
const YER = { tr: "Türkiye", "türkiye": "Türkiye", turkiye: "Türkiye", in: "Hindistan", hindistan: "Hindistan", us: "ABD", abd: "ABD", eu: "Avrupa", avrupa: "Avrupa", en: "İngilizce", uk: "Birleşik Krallık", gb: "Birleşik Krallık",
  brezilya: "Brezilya", meksika: "Meksika", filipinler: "Filipinler", arabistan: "Suudi Arabistan" };      // JETFOLD: Arabistan
export function kampanyaAdCoz(ad) {
  const p = String(ad || "").split(/\s+-\s+|\s+/).map((x) => x.trim()).filter(Boolean);
  const platform = p.some((x) => /^(iphone|ios)$/i.test(x)) ? "iPhone" : p.some((x) => /^android$/i.test(x)) ? "Android" : null;
  let yer = null; for (const x of p) { const y = YER[x.toLocaleLowerCase("tr")] || YER[x.toLowerCase()]; if (y) yer = y; }      // "IN" Türkçe küçültmede "ın" olur
  return { platform, yer };
}

// g: TR günü (1970'ten gün sayısı). Yalnız reklam kaynaklı kayıtlar.
export const ACAN_SQL = "SELECT g, p, kaynak, ulke, yon, COUNT(*) AS n FROM (SELECT CAST((k.zaman + ?) / 86400000 AS INTEGER) AS g, h.platform AS p, h.kaynak AS kaynak, u.ulke AS ulke,"
  + " CASE WHEN h.kaynak = 'play-diger' THEN (SELECT json_extract(d.v, '$.kaynak.utm_source') FROM depo d WHERE d.k = 'oyuncu:' || h.id) END AS yon"
  + " FROM sira_kod k JOIN pano_huni_cihaz h ON h.id = k.id LEFT JOIN oyuncu_ulke u ON u.id = k.id WHERE k.zaman >= ? AND k.zaman < ?"
  + " AND (h.kaynak IN ('google-ads', 'google-tahmin', 'play-diger', 'apple-ads', 'tiktok', 'instagram') OR h.kaynak LIKE 'meta%')) GROUP BY g, p, kaynak, ulke, yon";
export const acanSatirlari = (l, tkGun = null) => (l || []).map((r) => ({ gun: new Date(r.g * 86400000).toISOString().slice(0, 10), platform: r.p === "ios" ? "iPhone" : "Android", kanal: kanalBul(r.kaynak, r.yon, new Date(r.g * 86400000).toISOString().slice(0, 10), tkGun), yer: bolgeBul(r.ulke), n: Number(r.n) || 0 }));

// AÇAN: kampanyalara yazar (yerinde). ga4: Map(kampanya adı → Map(gün → yeni kullanıcı)).
export function acanYaz(kampanyalar, satirlar, ga4, gunler) {
  const tut = new Map();      // kampanya → Map(gün → kendi kaydımız)
  for (const r of satirlar || []) {
    if (!gunler.includes(r.gun)) continue;
    const l = kampanyalar.filter((k) => k.kanal === r.kanal && !k.tiklama && (k.kanal === "apple" || (r.platform === "Android" && kampanyaAdCoz(k.ad).platform === "Android")));
    const yerli = l.filter((k) => kampanyaAdCoz(k.ad).yer), h = (yerli.length ? yerli.filter((k) => kampanyaAdCoz(k.ad).yer === r.yer) : l).sort((a, b) => (b.tl || 0) - (a.tl || 0))[0];
    if (!h) continue;
    let m = tut.get(h); if (!m) tut.set(h, m = new Map()); m.set(r.gun, (m.get(r.gun) || 0) + r.n);
  }
  const olculen = gunler.filter((g) => g >= ACAN_ILK);
  for (const k of kampanyalar) {
    const biz = tut.get(k) || new Map(), ga = (k.kanal === "google" && ga4 && ga4.get(k.ad)) || null, iphone = k.kanal !== "apple" && kampanyaAdCoz(k.ad).platform === "iPhone";
    if (iphone) {      // Apple kuralı: oyuncu kampanyaya bağlanamaz; yalnız Google kendi "ilk açılış" sayısını verir
      if (k.kanal !== "google") continue;
      const g = ga ? [...ga.values()].reduce((a, b) => a + b, 0) : null;
      k.acan = k.kurulum === null || k.kurulum === undefined ? g : Math.max(Number(k.kurulum), g || 0);
    } else if (k.kanal === "google") {
      if (!ga && !olculen.length) continue;
      k.acan = gunler.reduce((a, g) => a + Math.max(biz.get(g) || 0, (ga && ga.get(g)) || 0), 0);
    } else if (!k.tiklama && olculen.length) k.acan = olculen.reduce((a, g) => a + (biz.get(g) || 0), 0);
  }
}
