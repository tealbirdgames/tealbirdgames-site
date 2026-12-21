// MAĞAZA DURUMU 1 (21.12.2026, Onur): App Store ve Google Play'de yayındaki sürüm, incelemede bekleyen sürüm. Yalnız okur; anahtarlar yanıtta ve günlükte YOK.
import { playPuanDosya } from "./gelir_play.mjs"; import { ascJwt } from "./gelir_asc.mjs"; import { hesapCoz, playGetir } from "./magaza_imza.mjs";
const PAKET = "com.ornek.jetfold", ASC = "https://api.appstoreconnect.apple.com/v1", TAZE = 10 * 60000;
export const ASC_YAZI = { READY_FOR_DISTRIBUTION: ["Yayında", "iyi"], PROCESSING_FOR_DISTRIBUTION: ["Onaylandı, yayına hazırlanıyor", "iyi"], ACCEPTED: ["Onaylandı", "iyi"], PENDING_APPLE_RELEASE: ["Onaylandı, Apple yayınlayacak", "iyi"],
  PENDING_DEVELOPER_RELEASE: ["Onaylandı, senin yayınlamanı bekliyor", "dikkat"], WAITING_FOR_REVIEW: ["İnceleme sırasında", "bekle"], IN_REVIEW: ["İnceleniyor", "bekle"], READY_FOR_REVIEW: ["Gönderilmeye hazır", "bekle"], WAITING_FOR_EXPORT_COMPLIANCE: ["Şifreleme bilgisi bekliyor", "dikkat"],
  PREPARE_FOR_SUBMISSION: ["Hazırlanıyor, gönderilmedi", "bekle"], DEVELOPER_REJECTED: ["Geri çekildi", "dikkat"], REJECTED: ["Reddedildi", "kotu"], METADATA_REJECTED: ["Mağaza yazısı reddedildi", "kotu"], INVALID_BINARY: ["Dosya geçersiz", "kotu"], REPLACED_WITH_NEW_VERSION: ["Eski sürüm", ""] };
const yeniMi = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 4; i++) { const f = (x[i] || 0) - (y[i] || 0); if (f) return f > 0; } return false; };
export function ascSec(liste) {      // Apple sürüm listesi → { yayinda, siradaki }
  const l = (liste || []).map((x) => x && x.attributes).filter((a) => a && a.versionString).map((a) => { const d = String(a.appVersionState || a.appStoreState || ""), y = ASC_YAZI[d === "READY_FOR_SALE" ? "READY_FOR_DISTRIBUTION" : d] || [d || "Bilinmiyor", ""]; return { surum: String(a.versionString), durum: d, yazi: y[0], renk: y[1], gun: String(a.createdDate || "").slice(0, 10) }; });
  const yayinda = l.find((x) => x.yazi === "Yayında") || null, siradaki = l.find((x) => x.yazi !== "Yayında" && x.renk && (!yayinda || yeniMi(x.surum, yayinda.surum))) || null;      // Apple eski sürümlere de "dağıtılabilir" der
  return { yayinda, siradaki };
}
const kisa = (x, n) => String(x || "").replace(/\s+/g, " ").trim().slice(0, n);
export function ascYorum(l) { return (l || []).filter((x) => x && x.attributes && x.attributes.rating).map((x) => { const a = x.attributes; return { no: String(x.id), yildiz: Number(a.rating), metin: kisa([a.title, a.body].filter(Boolean).join(" · "), 600), zaman: Date.parse(a.createdDate) || 0, yer: kisa(a.territory, 5), ad: kisa(a.reviewerNickname, 40) }; }); }
export function playYorum(l) { return (l || []).map((x) => { const c = ((x && x.comments) || []).find((k) => k && k.userComment), u = c && c.userComment; return u && u.starRating ? { no: String(x.reviewId), yildiz: Number(u.starRating), metin: kisa(u.text, 600), zaman: Number((u.lastModified || {}).seconds || 0) * 1000, yer: kisa(u.reviewerLanguage, 5).toUpperCase(), ad: kisa(x.authorName, 40) } : null; }).filter(Boolean); }
export function yorumBirlestir(yeni, dosya) { const m = new Map(); for (const x of [...(dosya || []), ...(yeni || [])]) m.set(x.no, x); return [...m.values()].sort((a, b) => b.zaman - a.zaman).slice(0, 60); }
async function apple(env, f, simdi) {
  if (!env.ASC_ISSUER || !env.ASC_ANAHTAR_ID || !env.ASC_P8) return { hata: "bağlı değil" };
  const j = await ascJwt(env, simdi), al = async (yol) => { const r = await f(ASC + yol, { headers: { Authorization: "Bearer " + j, Accept: "application/json" }, signal: AbortSignal.timeout(9000) }); if (!r.ok) { await r.body?.cancel(); throw new Error("asc-" + r.status); } return r.json(); };
  const a = await al("/apps?filter[bundleId]=" + PAKET + "&fields[apps]=bundleId&limit=5"), app = (a.data || []).find((x) => x.attributes && x.attributes.bundleId === PAKET) || (a.data || [])[0]; if (!app) throw new Error("asc-uygulama-yok");
  const yol = "/apps/" + encodeURIComponent(app.id), [sur, yor] = await Promise.all([
    al(yol + "/appStoreVersions?filter[platform]=IOS&fields[appStoreVersions]=versionString,appVersionState,appStoreState,createdDate&limit=6").then((j) => ascSec(j.data)),
    al(yol + "/customerReviews?sort=-createdDate&limit=60&fields[customerReviews]=rating,title,body,reviewerNickname,createdDate,territory").then((j) => ({ yorumlar: ascYorum(j.data) }), (e) => ({ yorumHata: guvenli(e) }))]);
  return { ...sur, ...yor };
}
export const PLAY_YAZI = { PUBLISHED: ["Yayında", "iyi"], IN_REVIEW: ["İnceleniyor", "bekle"], APPROVED_NOT_PUBLISHED: ["Onaylandı, senin yayınlamanı bekliyor", "dikkat"], NOT_SENT_FOR_REVIEW: ["İncelemeye gönderilmedi", "dikkat"], NOT_APPROVED: ["Reddedildi", "kotu"], DRAFT: ["Taslak", "bekle"] };
const surumAdi = (ad) => { const m = /\d+\.\d+(?:\.\d+)*/.exec(String(ad || "")); return m ? m[0] : String(ad || "").slice(0, 24); };
export function playSec(liste) {      // applications.tracks.releases → { yayinda, siradaki }
  const l = (liste || []).filter(Boolean).map((x) => { const d = String(x.releaseLifecycleState || "").replace(/^RELEASE_LIFECYCLE_STATE_/, ""), y = PLAY_YAZI[d] || [d || "Bilinmiyor", ""]; return { surum: surumAdi(x.releaseName), durum: d, yazi: y[0], renk: y[1], gun: "" }; });
  return { yayinda: l.find((x) => x.durum === "PUBLISHED") || null, siradaki: l.find((x) => x.durum !== "PUBLISHED" && x.renk) || null };
}
const playHata = (r) => { const h = (r.govde && r.govde.error) || {}, n = (Array.isArray(h.details) ? h.details : []).map((d) => d && d.reason).find(Boolean) || (Array.isArray(h.errors) && h.errors[0] && h.errors[0].reason) || ""; return "play-" + r.durum + (n ? "-" + String(n).toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 24) : ""); };
/* Puan ve yorumlar iki kaynaktan: Play Console rapor dosyaları (genel puan, ay ay yorum; 1-2 gün geriden) + canlı yorum listesi (son 7 gün; izin ister). Biri olmazsa öbürü kalır. */
async function google(env, f, simdi) {
  const h = env.PLAY_SERVIS_JSON || env.GOOGLE_PLAY_HESAP_JSON ? hesapCoz(env.PLAY_SERVIS_JSON || env.GOOGLE_PLAY_HESAP_JSON) : null; if (!h) return { hata: "bağlı değil" };
  const ff = (a, s) => f(a, { ...s, signal: AbortSignal.timeout(9000) }), gt = (yol) => playGetir(h, PAKET + yol, ff, simdi).catch(() => ({ durum: 0 }));
  const [r, y, d] = await Promise.all([gt("/tracks/production/releases"), gt("/reviews?maxResults=100"), env.PLAY_RAPOR_KOVASI ? playPuanDosya(env, simdi, ff).catch((e) => ({ puan: null, yorumlar: [], hata: guvenli(e) })) : { puan: null, yorumlar: [] }]);
  return { ...(r.durum === 200 ? playSec(r.govde && r.govde.releases) : r.durum === 204 ? playSec([]) : { hata: playHata(r) }), puan: d.puan, yorumlar: yorumBirlestir(y.durum === 200 ? playYorum(y.govde && y.govde.reviews) : [], d.yorumlar), ...(y.durum === 200 ? {} : { yorumHata: playHata(y) }), ...(d.hata ? { dosyaHata: d.hata } : {}) };
}
const guvenli = (e) => { const m = String((e && e.message) || ""); return /^(asc|play)-[a-z0-9-]{1,30}$/.test(m) || /^google-/.test(m) ? m.slice(0, 40) : "baglanti"; };
let bellek = null, suren = null, sonDeneme = 0;
export function durumSifirla() { bellek = null; suren = null; sonDeneme = 0; }      // yalnız sınama
/* Pano isteğini bekletmez: ilk seferde en çok 2,5 sn, sonra bellekten; 10 dakikadan eskiyse arkada yenilenir. Bir mağaza cevap vermezse onun son iyi durumu kalır. */
export async function durumOku(env, simdi, { fetcher = fetch, arka = null, zorla = false } = {}) {
  if ((!bellek || simdi - bellek.zaman > TAZE || zorla) && !suren && simdi - sonDeneme > (zorla ? 20000 : 60000)) {
    sonDeneme = simdi; const al = async (ad, fn) => { try { return { ...(await fn(env, fetcher, simdi)), zaman: simdi }; } catch (e) { return { ...((bellek && bellek[ad]) || {}), hata: guvenli(e) }; } };
    suren = Promise.all([al("ios", apple), al("android", google)]).then(([ios, android]) => { bellek = { ios, android, zaman: simdi }; }).finally(() => { suren = null; }); if (arka) arka(suren);
  }
  if (suren && (!bellek || zorla)) await Promise.race([suren, new Promise((r) => setTimeout(r, zorla ? 8000 : 2500))]);
  return bellek;
}
