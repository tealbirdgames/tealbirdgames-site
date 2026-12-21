// 1.3.1 MAĞAZA DOĞRULAMA — iki uç (kabuk paket.js, derleme 1300+; 1.3.1'de görünür abonelik ürünü YOK, uçlar altyapı):
//   POST /api/abonelik/dogrula  { id, anahtar, platform: "ios"|"android", urun, tur: "yenilenen"|"sureli", jws?, yenilemeJws?, token?, sureGun? }
//     → { ok:true, aktif, bitis (ISO|null), durum, otomatikYenileme (bool|null), test, urun, platform }
//   POST /api/satin/dogrula     { id, anahtar, platform: "ios"|"android", urun, jws?, token? }      (tek seferlik: tüketilen + tüketilmeyen)
//     → { ok:true, gecerli, test, durum: "satin"|"iptal"|"iade"|"beklemede", tur ("test"|"promo"|"odullu"|null), tuketildi, onaylandi, urun, platform }
//   Hata: { ok:false, hata, mesaj } — 400 girdi, 403/404 kimlik (kimlikDogrula), 405 yöntem, 422 doğrulanamadı, 429 sınır, 503 mağaza / yapılandırma yok (istemci sonra yeniden dener).
// iOS: JWS yerelde doğrulanır (lib/magaza_imza.mjs; Apple anahtarı gerekmez). Android: Google Play Developer API (ortam GOOGLE_PLAY_HESAP_JSON, gizli).
// Saklanan: yalnız işlem kimliğinin / satın alma jetonunun SHA-256 karması + ürün + durum + bitiş + test bayrağı. Ham JWS, jeton, fiyat, makbuz SAKLANMAZ.
// Tablo yoksa / yazılamazsa doğrulama sonucu yine döner. "Verilerimi sil": lib/silme.mjs > ADIMLAR "magaza" → magazaSil.
import { kimlikDogrula } from "./siralama.mjs";
import { appleJwsDogrula, hesapCoz, playGetir, sha256Hex } from "./magaza_imza.mjs";

export const ABONELIK_YOLLARI = ["/api/abonelik/dogrula"];
export const SATIN_DOGRULA_YOLLARI = ["/api/satin/dogrula"];
export const MAGAZA_YOLLARI = [...ABONELIK_YOLLARI, ...SATIN_DOGRULA_YOLLARI];
export const MAGAZA = { jwsEnCok: 16384, tokenEnCok: 1024, sinirAdet: 40, sinirPencereMs: 10 * 60000 };
const VARSAYILAN_PAKET = "com.tealbirdgames.knockshot";
const GUN_MS = 86400000;

export const SEMA_MAGAZA = [
  "CREATE TABLE IF NOT EXISTS abonelik (platform TEXT NOT NULL, islem TEXT NOT NULL, id TEXT NOT NULL, urun TEXT NOT NULL, tur TEXT NOT NULL, bitis TEXT, durum TEXT NOT NULL, test INTEGER NOT NULL DEFAULT 0, otomatik INTEGER, guncelleme TEXT NOT NULL, PRIMARY KEY (platform, islem)) WITHOUT ROWID",
  "CREATE INDEX IF NOT EXISTS abonelik_id ON abonelik (id)",
  "CREATE TABLE IF NOT EXISTS satin_dogrulama (platform TEXT NOT NULL, islem TEXT NOT NULL, id TEXT NOT NULL, urun TEXT NOT NULL, test INTEGER NOT NULL DEFAULT 0, durum TEXT NOT NULL, gun TEXT NOT NULL, guncelleme TEXT NOT NULL, PRIMARY KEY (platform, islem)) WITHOUT ROWID",
  "CREATE INDEX IF NOT EXISTS satin_dogrulama_id ON satin_dogrulama (id)",
  "CREATE INDEX IF NOT EXISTS satin_dogrulama_gun ON satin_dogrulama (gun)",
];
const kurulu = new WeakSet();
export async function magazaHazir(db) { if (kurulu.has(db)) return; await db.batch(SEMA_MAGAZA.map((s) => db.prepare(s))); kurulu.add(db); }

const hata = (durum, kod, mesaj) => ({ durum, govde: { ok: false, hata: kod, mesaj } });
const URUN_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,149}$/;
const TOKEN_RE = /^[A-Za-z0-9._:-]+$/;
const iso = (ms) => (Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : null);
const sayiMs = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const YAPILANDIRMA = "Mağaza doğrulaması bu sunucuda kurulu değil.", MAGAZA_YOK = "Mağaza şu an yanıt vermiyor. Sonra yeniden dene.";

// oyuncu başına basit sınır (çalışma örneği belleğinde; Google API kotasını ve döngüye giren istemciyi korur)
const sinirBellek = new Map();
export function sinirSifirla() { sinirBellek.clear(); }
function sinirAsildi(id, simdi, a) {
  if (sinirBellek.size > 5000) sinirBellek.clear();
  const s = sinirBellek.get(id);
  if (!s || simdi - s.bas >= a.sinirPencereMs) { sinirBellek.set(id, { bas: simdi, n: 1 }); return false; }
  s.n++; return s.n > a.sinirAdet;
}

// --- iOS ---
const IOS_TEST = ["Sandbox", "Xcode"];
async function iosJws(jws, ortam, secenek) {
  try { return { yuk: (await appleJwsDogrula(jws, secenek)).yuk }; }
  catch (e) { return { hata: hata(422, "dogrulama", "İmza doğrulanamadı.") }; }
}
function iosOrtak(y, g, ortam) {
  const paket = String(ortam.IOS_PAKET_KIMLIGI || VARSAYILAN_PAKET);
  if (y.bundleId !== paket) return hata(422, "paket", "Uygulama kimliği uyuşmuyor.");
  if (y.productId !== g.urun) return hata(422, "urun", "Ürün uyuşmuyor.");
  return null;
}
async function iosAbonelik(g, ortam, simdi, secenek) {
  const j = await iosJws(g.jws, ortam, secenek); if (j.hata) return j;
  const y = j.yuk, h = iosOrtak(y, g, ortam); if (h) return { hata: h };
  const tip = g.tur === "yenilenen" ? "Auto-Renewable Subscription" : "Non-Renewing Subscription";
  if (y.type !== tip) return { hata: hata(422, "tur", "Ürün türü uyuşmuyor.") };
  const test = IOS_TEST.includes(y.environment), islemHam = String(y.originalTransactionId || y.transactionId || "");
  if (!islemHam) return { hata: hata(422, "dogrulama", "İşlem kimliği yok.") };
  const s = { test, islemHam, otomatikYenileme: null };
  if (g.tur === "sureli") {
    const alim = sayiMs(y.purchaseDate); if (!alim) return { hata: hata(422, "dogrulama", "Alım tarihi yok.") };
    s.bitisMs = alim + g.sureGun * GUN_MS; s.otomatikYenileme = false;
  } else {
    s.bitisMs = sayiMs(y.expiresDate); if (!s.bitisMs) return { hata: hata(422, "dogrulama", "Bitiş tarihi yok.") };
  }
  if (sayiMs(y.revocationDate)) return { sonuc: { ...s, aktif: false, durum: "iade" } };
  // isteğe bağlı yenileme bilgisi (RenewalInfo JWS): aynı zincir denetimi, aynı asıl işlem
  let yen = null;
  if (g.tur === "yenilenen" && g.yenilemeJws) {
    const r = await iosJws(g.yenilemeJws, ortam, secenek); if (r.hata) return r;
    if (String(r.yuk.originalTransactionId || "") !== islemHam) return { hata: hata(422, "yenileme", "Yenileme bilgisi bu işleme ait değil.") };
    yen = r.yuk; s.otomatikYenileme = Number(yen.autoRenewStatus) === 1;
  }
  if (simdi < s.bitisMs) return { sonuc: { ...s, aktif: true, durum: yen && Number(yen.autoRenewStatus) === 0 ? "iptal-edildi" : "aktif" } };
  if (yen) {
    const ek = sayiMs(yen.gracePeriodExpiresDate);
    if (ek && simdi < ek) return { sonuc: { ...s, bitisMs: ek, aktif: true, durum: "ek-sure" } };
    if (yen.isInBillingRetryPeriod === true) return { sonuc: { ...s, aktif: false, durum: "ek-sure" } };
  }
  return { sonuc: { ...s, aktif: false, durum: "suresi-doldu" } };
}
async function iosSatin(g, ortam, simdi, secenek) {
  const j = await iosJws(g.jws, ortam, secenek); if (j.hata) return j;
  const y = j.yuk, h = iosOrtak(y, g, ortam); if (h) return { hata: h };
  if (!["Consumable", "Non-Consumable"].includes(y.type)) return { hata: hata(422, "tur", "Ürün türü uyuşmuyor.") };
  const islemHam = String(y.transactionId || ""); if (!islemHam) return { hata: hata(422, "dogrulama", "İşlem kimliği yok.") };
  const iade = !!sayiMs(y.revocationDate);
  return { sonuc: { test: IOS_TEST.includes(y.environment), islemHam, gecerli: !iade, durum: iade ? "iade" : "satin", tur: null, tuketildi: null, onaylandi: null } };
}

// --- Android ---
function androidHesap(ortam) { return ortam.GOOGLE_PLAY_HESAP_JSON ? hesapCoz(ortam.GOOGLE_PLAY_HESAP_JSON) : null; }
const androidPaket = (ortam) => String(ortam.ANDROID_PAKET_ADI || VARSAYILAN_PAKET);
async function androidSor(hesap, yol, getir, simdi) {
  let r; try { r = await playGetir(hesap, yol, getir, simdi); }
  catch (e) { return { hata: e && e.kod === "yapilandirma" ? hata(503, "yapilandirma", YAPILANDIRMA) : hata(503, "magaza", MAGAZA_YOK) }; }
  if (r.durum === 200 && r.govde && typeof r.govde === "object") return { govde: r.govde };
  if ([400, 404, 410].includes(r.durum)) return { hata: hata(422, "gecersiz", "Satın alma bulunamadı.") };
  if (r.durum === 401 || r.durum === 403) return { hata: hata(503, "yapilandirma", YAPILANDIRMA) };      // hizmet hesabının yetkisi yok
  return { hata: hata(503, "magaza", MAGAZA_YOK) };
}
async function androidAbonelik(g, ortam, simdi, getir) {
  const hesap = androidHesap(ortam); if (!hesap) return { hata: hata(503, "yapilandirma", YAPILANDIRMA) };
  const r = await androidSor(hesap, encodeURIComponent(androidPaket(ortam)) + "/purchases/subscriptionsv2/tokens/" + encodeURIComponent(g.token), getir, simdi);
  if (r.hata) return r;
  const a = r.govde, kalem = (Array.isArray(a.lineItems) ? a.lineItems : []).find((k) => k && k.productId === g.urun);
  if (!kalem) return { hata: hata(422, "urun", "Ürün uyuşmuyor.") };
  if (g.tur === "yenilenen" ? !kalem.autoRenewingPlan : !kalem.prepaidPlan) return { hata: hata(422, "tur", "Ürün türü uyuşmuyor.") };
  const bitisMs = Date.parse(kalem.expiryTime || "") || null;
  const otomatikYenileme = kalem.autoRenewingPlan ? kalem.autoRenewingPlan.autoRenewEnabled === true : false;
  const ileri = bitisMs != null && simdi < bitisMs;
  let aktif = false, durum = "bilinmiyor";
  switch (a.subscriptionState) {
    case "SUBSCRIPTION_STATE_ACTIVE": aktif = true; durum = "aktif"; break;
    case "SUBSCRIPTION_STATE_IN_GRACE_PERIOD": aktif = true; durum = "ek-sure"; break;
    case "SUBSCRIPTION_STATE_ON_HOLD": durum = "ek-sure"; break;
    case "SUBSCRIPTION_STATE_CANCELED": aktif = ileri; durum = ileri ? "iptal-edildi" : "suresi-doldu"; break;
    case "SUBSCRIPTION_STATE_EXPIRED": durum = "suresi-doldu"; break;
    case "SUBSCRIPTION_STATE_PENDING": durum = "beklemede"; break;
    case "SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED": durum = "suresi-doldu"; break;
    case "SUBSCRIPTION_STATE_PAUSED": durum = "duraklatildi"; break;
  }
  return { sonuc: { test: a.testPurchase != null, islemHam: g.token, bitisMs, otomatikYenileme, aktif, durum } };
}
const PLAY_TUR = { 0: "test", 1: "promo", 2: "odullu" }, PLAY_DURUM = { 0: "satin", 1: "iptal", 2: "beklemede" };
async function androidSatin(g, ortam, simdi, getir) {
  const hesap = androidHesap(ortam); if (!hesap) return { hata: hata(503, "yapilandirma", YAPILANDIRMA) };
  const r = await androidSor(hesap, encodeURIComponent(androidPaket(ortam)) + "/purchases/products/" + encodeURIComponent(g.urun) + "/tokens/" + encodeURIComponent(g.token), getir, simdi);
  if (r.hata) return r;
  const a = r.govde;
  if (a.productId != null && a.productId !== g.urun) return { hata: hata(422, "urun", "Ürün uyuşmuyor.") };
  const tur = PLAY_TUR[a.purchaseType] || null, durum = PLAY_DURUM[a.purchaseState] || "bilinmiyor";
  const bit = (v) => (v === 0 || v === 1 ? v === 1 : null);
  return { sonuc: { test: a.purchaseType === 0, islemHam: g.token, gecerli: a.purchaseState === 0, durum, tur, tuketildi: bit(a.consumptionState), onaylandi: bit(a.acknowledgementState) } };
}

// --- saklama (hata yutulur: yanıt değişmez; gizli değer günlüğe yazılmaz) ---
async function yaz(db, sql, degerler) {
  if (!db) return false;
  try { await magazaHazir(db); await db.prepare(sql).bind(...degerler).run(); return true; } catch (e) { return false; }
}
export async function magazaSil(db, id) {
  if (!db) return { abonelik: 0, satin: 0 };
  await magazaHazir(db);
  const n = await db.prepare("SELECT (SELECT COUNT(*) FROM abonelik WHERE id = ?) AS a, (SELECT COUNT(*) FROM satin_dogrulama WHERE id = ?) AS s").bind(id, id).first();
  await db.batch([db.prepare("DELETE FROM abonelik WHERE id = ?").bind(id), db.prepare("DELETE FROM satin_dogrulama WHERE id = ?").bind(id)]);
  return { abonelik: (n && Number(n.a)) || 0, satin: (n && Number(n.s)) || 0 };
}

// istek: { yontem, yol, govde }. ortam: { IOS_PAKET_KIMLIGI, ANDROID_PAKET_ADI, GOOGLE_PLAY_HESAP_JSON }. secenek.kokParmak: YALNIZ test (üretimde verilmez).
export async function magazaIsle(istek, db, depo, ortam = {}, simdi = Date.now(), getir = fetch, secenek = {}, ayar = MAGAZA) {
  const y = String(istek.yontem).toUpperCase();
  if (y === "OPTIONS") return { durum: 204, govde: null };
  if (y !== "POST") return hata(405, "yontem", "Yalnız POST.");
  const yol = String(istek.yol || "").replace(/\/+$/, ""), abone = ABONELIK_YOLLARI.includes(yol);
  if (!abone && !SATIN_DOGRULA_YOLLARI.includes(yol)) return hata(404, "yol", "Uç yok.");
  const g0 = istek.govde && typeof istek.govde === "object" && !Array.isArray(istek.govde) ? istek.govde : {};
  const platform = String(g0.platform || ""), urun = typeof g0.urun === "string" ? g0.urun : "";
  if (!["ios", "android"].includes(platform)) return hata(400, "platform", "platform: ios | android");
  if (!URUN_RE.test(urun)) return hata(400, "urun", "urun geçersiz.");
  const g = { urun, tur: abone ? String(g0.tur || "") : null };
  if (abone && !["yenilenen", "sureli"].includes(g.tur)) return hata(400, "tur", "tur: yenilenen | sureli");
  if (platform === "ios") {
    if (typeof g0.jws !== "string" || !g0.jws || g0.jws.length > ayar.jwsEnCok) return hata(400, "jws", "jws gerekli (en çok 16 KB).");
    g.jws = g0.jws;
    if (abone && g0.yenilemeJws != null && g0.yenilemeJws !== "") {
      if (typeof g0.yenilemeJws !== "string" || g0.yenilemeJws.length > ayar.jwsEnCok) return hata(400, "jws", "yenilemeJws en çok 16 KB.");
      g.yenilemeJws = g0.yenilemeJws;
    }
    if (abone && g.tur === "sureli") {
      const s = Number(g0.sureGun); if (!Number.isInteger(s) || s < 1 || s > 400) return hata(400, "sure", "sureGun: 1..400 gün.");
      g.sureGun = s;
    }
  } else {
    if (typeof g0.token !== "string" || !g0.token || g0.token.length > ayar.tokenEnCok || !TOKEN_RE.test(g0.token)) return hata(400, "token", "token gerekli (en çok 1 KB).");
    g.token = g0.token;
  }
  const d = await kimlikDogrula(depo, g0); if (d.hata) return d.hata;
  const id = d.o.id || String(g0.id);
  if (sinirAsildi(id, simdi, ayar)) return hata(429, "sinir", "Çok sık istek. Biraz sonra yeniden dene.");

  const sec = { ...secenek, simdi };
  const r = abone
    ? (platform === "ios" ? await iosAbonelik(g, ortam, simdi, sec) : await androidAbonelik(g, ortam, simdi, getir))
    : (platform === "ios" ? await iosSatin(g, ortam, simdi, sec) : await androidSatin(g, ortam, simdi, getir));
  if (r.hata) return r.hata;
  const s = r.sonuc, islem = await sha256Hex(platform + ":" + s.islemHam), simdiIso = new Date(simdi).toISOString();
  if (abone) {
    const bitis = iso(s.bitisMs);
    await yaz(db, "INSERT INTO abonelik (platform, islem, id, urun, tur, bitis, durum, test, otomatik, guncelleme) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(platform, islem) DO UPDATE SET id = excluded.id, urun = excluded.urun, tur = excluded.tur, bitis = excluded.bitis, durum = excluded.durum, test = excluded.test, otomatik = excluded.otomatik, guncelleme = excluded.guncelleme",
      [platform, islem, id, urun, g.tur, bitis, s.durum, s.test ? 1 : 0, s.otomatikYenileme == null ? null : s.otomatikYenileme ? 1 : 0, simdiIso]);
    return { durum: 200, govde: { ok: true, aktif: !!s.aktif, bitis, durum: s.durum, otomatikYenileme: s.otomatikYenileme, test: !!s.test, urun, platform } };
  }
  await yaz(db, "INSERT INTO satin_dogrulama (platform, islem, id, urun, test, durum, gun, guncelleme) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(platform, islem) DO UPDATE SET id = excluded.id, urun = excluded.urun, test = excluded.test, durum = excluded.durum, guncelleme = excluded.guncelleme",
    [platform, islem, id, urun, s.test ? 1 : 0, s.durum, simdiIso.slice(0, 10), simdiIso]);
  return { durum: 200, govde: { ok: true, gecerli: !!s.gecerli, test: !!s.test, durum: s.durum, tur: s.tur, tuketildi: s.tuketildi, onaylandi: s.onaylandi, urun, platform } };
}
