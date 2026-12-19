// PANO SATIŞ ANINDA 1 (19.12, Onur: "oyuncuda 1 satış yazıyor ama panoda mağaza geliri 0"): App Store / Google Play satış raporu ertesi gün gelir.
// Raporu henüz gelmemiş günlerde mağazanın anında doğruladığı gerçek satışlar (satin_dogrulama: test = 0, durum = satin) sayılır; tutar YAKLAŞIK
// (liste fiyatı, vergi ve mağaza payı düşülmüş). O günün raporu gelince yalnız rapor kullanılır: aynı satış iki kez sayılmaz.
const ON = "com.tealbirdgames.knockshot.";
// 19.12.2026 mağaza liste fiyatları [TRY, USD] (yılbaşı indirimli; 02.01.2027'de eski fiyatlar dönünce güncellenir)
export const LISTE = { kumbara: [9.99, 0.49], sezonyilbasi26: [44.99, 1.49], reklamsiz: [45.99, 0.69], haftasonu: [154.99, 2.49], can24: [91.99, 1.49], uclukasasi: [23.99, 0.39], bombakasasi: [29.99, 0.49], cephanebuyuk: [75.99, 1.19],
  zorbolum: [29.99, 0.49], cephanekucuk: [14.99, 0.19], sethepsi: [244.99, 3.99], setusta: [119.99, 1.99], setaltin: [91.99, 1.49], altin100000: [1379.99, 21.99], altin50000: [769.99, 11.99], altin25000: [459.99, 7.49],
  altin10000: [214.99, 3.49], altin5000: [119.99, 1.99], altin1000: [29.99, 0.49], dev: [459.99, 7.49], usta: [214.99, 3.49], buyuk: [119.99, 1.99], mini: [60.99, 0.99], baslangic: [29.99, 0.49] };
export const PAY = { TR: 0.673, diger: 0.85 };      // App Store raporlarından: Türkiye'de vergi + mağaza payı sonrası kalan 538,33 / 799,99; ötekiler 3,39 / 3,99
/* 19.12: Google Play'de ucuzlatılan dört ülke (INR, BRL, MXN, PHP). 1 USD karşılıkları yaklaşıktır (19.12 kuru). App Store fiyatı değişmedi. */
const ULKE4 = { IN: [0, 92.5], BR: [1, 5.67], MX: [2, 20.06], PH: [3, 64.2] };
export const LISTE4 = { kumbara: [9, 0.99, 5, 9], altin1000: [19, 1.49, 7, 19], reklamsiz: [39, 2.49, 9, 29], altin5000: [69, 5.49, 25, 69], cephanekucuk: [9, 0.79, 3, 9], baslangic: [19, 1.49, 7, 19], altin10000: [119, 9.9, 45, 119], bombakasasi: [19, 1.49, 7, 19], uclukasasi: [15, 1.29, 6, 15], mini: [35, 2.99, 12, 35], zorbolum: [19, 1.49, 7, 19], cephanebuyuk: [45, 3.49, 15, 45], can24: [49, 3.99, 17, 49], buyuk: [69, 5.49, 25, 69], setaltin: [49, 3.99, 17, 49], setusta: [69, 5.49, 25, 69], usta: [119, 9.9, 45, 119], haftasonu: [89, 6.9, 29, 89], sethepsi: [139, 10.9, 49, 139], altin25000: [249, 19.9, 89, 249], altin50000: [399, 32.9, 139, 399], dev: [249, 19.9, 89, 249], altin100000: [699, 59.9, 249, 699], sezonyilbasi26: [49, 3.99, 17, 49] };
export const netTl = (urun, ulke, kur, platform) => { const ad = String(urun).replace(ON, ""), f = LISTE[ad], d = platform === "android" && kur > 0 && ULKE4[ulke], y = d && LISTE4[ad]; if (y) return y[d[0]] / d[1] * PAY.diger * kur; return !f ? null : ulke === "TR" ? f[0] * PAY.TR : kur > 0 ? f[1] * PAY.diger * kur : null; };
export const BEKLEYEN_SQL = "SELECT s.platform AS platform, s.urun AS urun, date(s.guncelleme, '+3 hours') AS gun, u.ulke AS ulke, COUNT(*) AS n FROM satin_dogrulama s LEFT JOIN oyuncu_ulke u ON u.id = s.id WHERE s.test = 0 AND s.durum = 'satin' AND s.gun >= date(?, '-1 day') AND s.gun <= ? GROUP BY 1, 2, 3, 4";
export async function bekleyenOku(db, lo, hi) { try { return ((await db.prepare(BEKLEYEN_SQL).bind(lo, hi).all()).results || []).filter((r) => r.gun >= lo && r.gun <= hi); } catch { return []; } }      // tablo yoksa boş
/* rows → { ios: Map(gün → { adet, tl, urunler }), android: … } */
export function bekleyenGun(rows, kur) {
  const o = { ios: new Map(), android: new Map() };
  for (const r of rows || []) { const m = o[r.platform]; if (!m) continue; const n = Number(r.n) || 0, x = m.get(r.gun) || { adet: 0, tl: 0, urunler: [] }, t = netTl(r.urun, r.ulke, kur, r.platform); x.adet += n; x.tl += n * (t || 0); x.urunler.push({ urun: String(r.urun).replace(ON, ""), adet: n, tl: n * (t || 0) }); m.set(r.gun, x); }
  return o;
}
