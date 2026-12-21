// PANO SATIŞ ANINDA 1 (19.12, Onur: "oyuncuda 1 satış yazıyor ama panoda mağaza geliri 0"): App Store / Google Play satış raporu ertesi gün gelir.
// Raporu henüz gelmemiş günlerde mağazanın anında doğruladığı gerçek satışlar (satin_dogrulama: test = 0, durum = satin) sayılır; tutar YAKLAŞIK
// (liste fiyatı, vergi ve mağaza payı düşülmüş). O günün raporu gelince yalnız rapor kullanılır: aynı satış iki kez sayılmaz.
import { tlKur } from "./kur.mjs";      // PANO KUR 1
const ON = "com.tealbirdgames.knockshot.";
// 19.12.2026 mağaza liste fiyatları [TRY, USD] (yılbaşı indirimli; 02.01.2027'de eski fiyatlar dönünce güncellenir)
export const LISTE = { kumbara: [9.99, 0.49], sezonyilbasi26: [44.99, 1.49], reklamsiz: [45.99, 0.69], haftasonu: [154.99, 2.49], can24: [91.99, 1.49], uclukasasi: [23.99, 0.39], bombakasasi: [29.99, 0.49], cephanebuyuk: [75.99, 1.19],
  zorbolum: [29.99, 0.49], cephanekucuk: [14.99, 0.19], sethepsi: [244.99, 3.99], setusta: [119.99, 1.99], setaltin: [91.99, 1.49], altin100000: [1379.99, 21.99], altin50000: [769.99, 11.99], altin25000: [459.99, 7.49],
  altin10000: [214.99, 3.49], altin5000: [119.99, 1.99], altin1000: [29.99, 0.49], dev: [459.99, 7.49], usta: [214.99, 3.49], buyuk: [119.99, 1.99], mini: [60.99, 0.99], baslangic: [29.99, 0.49] };
/* Listeden ele geçen pay (vergi + mağaza payı düşülmüş), mağazaların kendi raporlarından:
   App Store 19.12.2026: Türkiye 5,54/9,99 = 16,62/29,99 = 0,555 (Kasım'da 0,673'tü: Apple payı %15'ten %30'a çıkmış görünüyor), öteki ülkeler 0,70.
   Google Play Kasım kazanç raporu: Türkiye 42,49/59,99 = 0,708; öteki ülkeler 0,85.
   20.12.2026 Play sipariş sayfasıyla karşılaştırıldı: Hindistan'da %18 vergi fiyatın içinde (39 rupi → 15,63 TL = 0,72); Brezilya 0,85 ve Almanya tutuyor. */
export const PAY = { ios: { TR: 0.555, diger: 0.7 }, android: { TR: 0.708, IN: 0.72, diger: 0.85 } };
const payi = (platform, ulke) => { const p = PAY[platform === "android" ? "android" : "ios"]; return p[ulke] || p.diger; };
/* 19.12: Google Play'de ucuzlatılan dört ülke, kendi parasıyla. App Store fiyatı değişmedi. */
const ULKE4 = { IN: [0, "INR"], BR: [1, "BRL"], MX: [2, "MXN"], PH: [3, "PHP"] };
export const LISTE4 = { kumbara: [9, 0.99, 5, 9], altin1000: [19, 1.49, 7, 19], reklamsiz: [39, 2.49, 9, 29], altin5000: [69, 5.49, 25, 69], cephanekucuk: [9, 0.79, 3, 9], baslangic: [19, 1.49, 7, 19], altin10000: [119, 9.9, 45, 119], bombakasasi: [19, 1.49, 7, 19], uclukasasi: [15, 1.29, 6, 15], mini: [35, 2.99, 12, 35], zorbolum: [19, 1.49, 7, 19], cephanebuyuk: [45, 3.49, 15, 45], can24: [49, 3.99, 17, 49], buyuk: [69, 5.49, 25, 69], setaltin: [49, 3.99, 17, 49], setusta: [69, 5.49, 25, 69], usta: [119, 9.9, 45, 119], haftasonu: [89, 6.9, 29, 89], sethepsi: [139, 10.9, 49, 139], altin25000: [249, 19.9, 89, 249], altin50000: [399, 32.9, 139, 399], dev: [249, 19.9, 89, 249], altin100000: [699, 59.9, 249, 699], sezonyilbasi26: [49, 3.99, 17, 49] };
export const urunKisa = (u) => String(u || "").replace(ON, "");
export const netTl = (urun, ulke, kur, platform) => {
  const ad = urunKisa(urun), f = LISTE[ad], pay = payi(platform, ulke), d = platform === "android" && ULKE4[ulke], y = d && LISTE4[ad];
  if (y) { const k = tlKur(d[1], kur); return k > 0 ? y[d[0]] * k * pay : null; }
  return !f ? null : ulke === "TR" ? f[0] * pay : kur > 0 ? f[1] * kur * pay : null;
};
/* PANO KAPANIS 1 (P4): satışın günü, o mağazanın RAPORUNUN günüyle aynı hesaplanır; yoksa aynı satış bir gün anlık kayıttan, ertesi gün rapordan ikinci kez sayılıyordu.
   App Store: alıcının mağaza bölgesinin günü (Amerika kıtası Pasifik, Japonya, Avustralya/Yeni Zelanda kendi saati, kalan Orta Avrupa). Google Play: UTC günü.
   gun = ilk doğrulamanın UTC günü; guncelleme sonradan yeniden doğrulamada değiştiği için yalnız aynı günse kullanılır. */
const AMERIKA = "'US','CA','MX','BR','AR','CL','CO','PE','EC','VE','BO','PY','UY','CR','PA','GT','HN','SV','NI','DO','JM','TT','BS','BB','BZ','GY','SR'";
const RAPOR_GUN = "CASE WHEN s.platform = 'ios' AND date(s.guncelleme) = s.gun THEN date(s.guncelleme, CASE WHEN u.ulke IN (" + AMERIKA + ") THEN '-8 hours' WHEN u.ulke = 'JP' THEN '+9 hours' WHEN u.ulke IN ('AU','NZ') THEN '+10 hours' ELSE '+1 hours' END) ELSE s.gun END";
export const BEKLEYEN_SQL = "SELECT s.platform AS platform, s.urun AS urun, " + RAPOR_GUN + " AS gun, u.ulke AS ulke, COUNT(*) AS n FROM satin_dogrulama s LEFT JOIN oyuncu_ulke u ON u.id = s.id WHERE s.test = 0 AND s.durum = 'satin' AND s.gun >= date(?, '-1 day') AND s.gun <= date(?, '+1 day') GROUP BY 1, 2, 3, 4";
/* 21.12: Android'de mağaza doğrulaması kaydı yoksa oyunun kendi satış sayacı (satin_sayac) sayılır; aynı oyuncu + ürün için doğrulama satırı varsa (gerçek ya da test) sayaç ATLANIR: iki kez sayılmaz, test alımı girmez. */
export const SAYAC_SQL = "SELECT s.platform AS platform, s.urun AS urun, s.gun AS gun, u.ulke AS ulke, SUM(s.say) AS n FROM satin_sayac s LEFT JOIN oyuncu_ulke u ON u.id = s.id WHERE s.platform = 'android' AND s.gun >= ? AND s.gun <= ? AND s.gun >= '2026-12-20' AND NOT EXISTS (SELECT 1 FROM satin_dogrulama d WHERE d.id = s.id AND d.platform = 'android' AND d.urun = '" + ON + "' || s.urun AND d.gun BETWEEN date(s.gun, '-1 day') AND date(s.gun, '+1 day')) GROUP BY 1, 2, 3, 4";
export async function bekleyenOku(db, lo, hi) {      // tablo yoksa boş
  const oku = async (sql) => { try { return ((await db.prepare(sql).bind(lo, hi).all()).results || []).filter((r) => r.gun >= lo && r.gun <= hi); } catch { return []; } };
  const [a, b] = await Promise.all([oku(BEKLEYEN_SQL), oku(SAYAC_SQL)]); return a.concat(b);
}
/* rows → { ios: Map(gün → { adet, tl, urunler }), android: … } */
export function bekleyenGun(rows, kur) {
  const o = { ios: new Map(), android: new Map() };
  for (const r of rows || []) { const m = o[r.platform]; if (!m) continue; const n = Number(r.n) || 0, x = m.get(r.gun) || { adet: 0, tl: 0, urunler: [] }, t = netTl(r.urun, r.ulke, kur, r.platform); x.adet += n; x.tl += n * (t || 0); x.urunler.push({ urun: urunKisa(r.urun), adet: n, tl: n * (t || 0) }); m.set(r.gun, x); }
  return o;
}
