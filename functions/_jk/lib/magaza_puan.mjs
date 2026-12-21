// PUAN 1 (21.12.2026, Onur): App Store'daki genel puan (herkese açık adres, anahtar yok). Kimin kaç yıldız verdiğini Apple ve Google bildirmez; Google Play puanı da açık adresten alınamaz.
const KIMLIK = "JETFOLD-APP-STORE-NO", ULKE = ["tr", "us", "de", "br", "mx", "ph", "in", "gb"], ADRES = (u) => "https://itunes.apple.com/lookup?bundleId=com.ornek.jetfold&country=" + u;
let bellek = null, suren = null, sonDeneme = 0, hata = "";
export function puanSifirla() { bellek = null; suren = null; sonDeneme = 0; }      // yalnız sınama
export function puanKur(l) {      // [{ ulke, ort, adet }] → toplam (oy sayısıyla ağırlıklı)
  const d = l.filter((x) => x && x.adet > 0 && x.ort >= 1 && x.ort <= 5), n = d.reduce((t, x) => t + x.adet, 0);
  return n ? { ort: d.reduce((t, x) => t + x.ort * x.adet, 0) / n, adet: n, ulkeler: d.sort((a, b) => b.adet - a.adet) } : null;
}
const TARAYICI = { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15", accept: "text/html,application/json;q=0.9,*/*;q=0.8" };
let sonNeden = "";
// Mağaza sayfası: "ratingCounts":[5★,4★,3★,2★,1★] (yazısız yıldızlar da içinde); yoksa yalnız ortalama
export function sayfaPuan(h) {
  const m = /"ratingCounts"\s*:\s*\[([\d,\s]+)\]/.exec(h), d = m ? m[1].split(",").map((x) => Number(x) || 0) : [];
  if (d.length === 5) { const n = d.reduce((a, b) => a + b, 0); if (n) return { ort: d.reduce((a, b, i) => a + b * (5 - i), 0) / n, adet: n, dagilim: d }; }
  const a = /"aggregateRating"\s*:\s*(\{[^}]*\})/.exec(h); if (!a) return null; try { const x = JSON.parse(a[1]); return { ort: Number(x.ratingValue) || 0, adet: Number(x.reviewCount || x.ratingCount) || 0 }; } catch { return null; }
}
/* 1. yol: mağaza sayfası (yıldız dağılımı da var); 2. yol: açık arama adresi (yalnız ortalama, bizim sunucuya çoğu kez kapalı) */
async function ulkeCek(f, u) {
  let d = "";
  try { const r = await f("https://apps.apple.com/" + u + "/app/id" + KIMLIK, { headers: TARAYICI, signal: AbortSignal.timeout(7000), cf: { cacheTtl: 3600, cacheEverything: true } }); if (r.ok) { const p = sayfaPuan(await r.text()); if (p) return { ulke: u.toUpperCase(), ...p }; d = "sayfabos"; } else { d = String(r.status); await r.body?.cancel(); } } catch { d = "ag"; }
  try { const r = await f(ADRES(u), { headers: TARAYICI, signal: AbortSignal.timeout(5000), cf: { cacheTtl: 3600, cacheEverything: true } }); if (r.ok) { const x = ((await r.json()).results || [])[0]; if (x) return { ulke: u.toUpperCase(), ort: Number(x.averageUserRating) || 0, adet: Number(x.userRatingCount) || 0 }; d += "-bos"; } else { d += "-" + r.status; await r.body?.cancel(); } } catch { d += "-ag"; }
  sonNeden = "apple-" + d; return null;
}
async function cek(f) { sonNeden = ""; return puanKur(await Promise.all(ULKE.map((u) => ulkeCek(f, u)))); }
/* Pano isteğini bekletmez: ilk seferde en çok 1,5 sn, sonra bellekten; eskiyse arkada yenilenir. */
export async function puanOku(simdi, { fetcher = fetch, arka = null } = {}) {
  if ((!bellek || simdi - bellek.zaman > 3600000) && !suren && simdi - sonDeneme > 300000) { sonDeneme = simdi; suren = cek(fetcher).then((v) => { if (v) bellek = { ...v, zaman: simdi }; else if (!bellek) hata = sonNeden || "puan-yok"; }, () => {}).finally(() => { suren = null; }); if (arka) arka(suren); }
  if (!bellek && suren) await Promise.race([suren, new Promise((f) => setTimeout(f, 3000))]);
  return bellek || (hata ? { hata } : null);
}
