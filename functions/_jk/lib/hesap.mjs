// KNOCK SHOT 1.2 — S1: SUNUCU HESAP SİSTEMİ (Apple / Google ile giriş → oyuncu kimliğine bağ). Tasarım: v5-birlesik\hesap-giris-tasarim-1\TASARIM.md §1.
// AYRI DOSYA: lib\cekirdek.mjs DEĞİŞMEZ; çekirdeğin `depo`sundan yalnız "oyuncu:<kimlik>" OKUNUR (anahtar denetimi, yedek.mjs gibi) ve günlük IP tuzu kullanılır.
// Yalnız D1'de çalışır (yoksa 503 "depo"). HESAP_SIR tanımlı değilse uçlar 503 "hesap-kapali" döner (eski uçlar hiç etkilenmez).
//
// UÇLAR (hepsi POST, gövde JSON) — istemci sözleşmesi ayrıntısı: teslim NOT.txt §4
//   /api/hesap-nonce  {}                                                    → { ok, nonce, sure }
//   /api/hesap-bagla  { id, anahtar, saglayici, jeton, nonce, kod? }  ya da  { id, anahtar, bagBilet, kod? }
//                     → { ok, durum:"baglandi"|"eklendi"|"zaten", bagli, surum }  |  { ok, durum:"baska", bilet, hesapOzet, bagli }
//   /api/hesap-giris  { saglayici, jeton, nonce }  ya da  { bilet }         → { ok, hesapVar:true, bilet, ozet, bagli } | { ok, hesapVar:false, bagBilet }
//   /api/hesap-sec    { bilet, secim, id?, anahtar?, taban? }               secim: "hesap" | "birlestir" | "cihaz" | "asil"
//   /api/hesap-durum  { id, anahtar }                                       → { ok, bagli, surum?, tasindi?, eski?:[{ eskiNo, bolum, yildiz, altin, bitis }] }
//   /api/hesap-kes    { id, anahtar, saglayici }                            → { ok, kalan }
//   /api/hesap-geri   { id, anahtar, eskiNo }                               → { ok, id, anahtar, surum }
//
// SAKLANAN: hesap_id (rastgele), asıl kimlik + onun anahtarı (HESAP_SIR'den türetilen anahtarla AES-GCM şifreli) + anahtar karması,
//   bağ başına HMAC(HESAP_SIR türevi, saglayici|sub), Apple yenileme belirteci (şifreli, yalnız iptal için), eski kimlikler (30 gün, özetiyle).
// SAKLANMAYAN: e-posta, ad, resim, ham sub, IP (yalnız günlük tuzlu karma, sayaç için), belirtecin kendisi (yalnız tek kullanım karması, 15 dk).
// KURAL: bir oyuncu kimliği en çok BİR hesapta durur (ya asıl ya eski). Asıl olan kimliğin başka hesaptaki eski satırı silinir; başka hesabın asılı eski yazılmaz.
import { karma, KIMLIK_RE, ANAHTAR_RE, gunTuzu } from "./cekirdek.mjs";
import { jetonDogrula, appleKodDegis, appleIptal, appleHazirMi, b64uKodla, b64uCoz } from "./hesap_jeton.mjs";

const GUN = 86400000;
export const HESAP = {
  govdeEnCokBayt: 16384,
  nonceSureMs: 600000,       // nonce 10 dk
  biletSureMs: 600000,       // bilet / bağ bileti 10 dk
  jetonTutMs: 900000,        // kullanılmış belirteç karması 15 dk tutulur (iat zaten 10 dk'dan eski olamaz)
  eskiSureMs: 30 * GUN,      // seçilmeyen ilerleme 30 gün
  ipBasarisiz: 30,           // IP (günlük tuzlu karma) başına günde başarısız doğrulama
  toplamBasarisiz: 20000,    // dünya geneli günde başarısız doğrulama (sel koruması)
  oyuncuIslem: 20,           // oyuncu (ya da hesap) başına günde bağlama / kesme / seçim
  asilDegisim: 5,            // hesap başına günde asıl kimlik değişimi
  durumGunluk: 120,          // oyuncu başına günde hesap-durum
  nonceIp: 200,              // IP başına günde nonce
  eskiListe: 10,             // hesap-durum'da en çok kaç eski kimlik
  bakimEnCok: 25             // günlük bakımda en çok kaç süresi dolmuş eski kimlik
};
export const SAGLAYICILAR = ["apple", "google"];
export const HESAP_YOLLARI = ["/api/hesap-nonce", "/api/hesap-bagla", "/api/hesap-giris", "/api/hesap-sec", "/api/hesap-durum", "/api/hesap-kes", "/api/hesap-geri"];
export const SEMA_HESAP = [       // sema/hesap.sql ile AYNI (uç ilk çağrıda kendisi de kurar). Göç yok: yalnız CREATE IF NOT EXISTS.
  "CREATE TABLE IF NOT EXISTS hesap (hesap_id TEXT PRIMARY KEY, oyuncu_id TEXT NOT NULL, anahtar_sifreli TEXT NOT NULL, anahtar_karma TEXT NOT NULL, surum INTEGER NOT NULL DEFAULT 1, olusturma INTEGER NOT NULL, son INTEGER NOT NULL)",
  "CREATE UNIQUE INDEX IF NOT EXISTS hesap_oyuncu ON hesap (oyuncu_id)",
  "CREATE TABLE IF NOT EXISTS hesap_bag (saglayici TEXT NOT NULL, konu_karma TEXT NOT NULL, hesap_id TEXT NOT NULL, zaman INTEGER NOT NULL, apple_yenileme TEXT, PRIMARY KEY (saglayici, konu_karma))",
  "CREATE INDEX IF NOT EXISTS hesap_bag_hesap ON hesap_bag (hesap_id)",
  "CREATE TABLE IF NOT EXISTS hesap_eski (oyuncu_id TEXT PRIMARY KEY, hesap_id TEXT NOT NULL, anahtar_sifreli TEXT NOT NULL, zaman INTEGER NOT NULL, bitis INTEGER NOT NULL, bolum INTEGER NOT NULL, yildiz INTEGER NOT NULL, altin INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS hesap_eski_hesap ON hesap_eski (hesap_id)",
  "CREATE INDEX IF NOT EXISTS hesap_eski_bitis ON hesap_eski (bitis)",
  "CREATE TABLE IF NOT EXISTS hesap_sayac (k TEXT PRIMARY KEY, gun TEXT NOT NULL, say INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS hesap_jeton (karma TEXT PRIMARY KEY, bitis INTEGER NOT NULL)"
];
const kurulu = new WeakSet();
export async function hesapHazir(db) { if (kurulu.has(db)) return; await db.batch(SEMA_HESAP.map((s) => db.prepare(s))); kurulu.add(db); }

const cevap = (durum, govde) => ({ durum, govde });
const hata = (durum, kod, mesaj, ek) => ({ durum, govde: { ok: false, hata: kod, mesaj, ...(ek || {}) } });
const gunUtc = (ms) => new Date(ms).toISOString().slice(0, 10);
const esit = (a, b) => { a = String(a); b = String(b); if (a.length !== b.length) return false; let f = 0; for (let i = 0; i < a.length; i++) f |= a.charCodeAt(i) ^ b.charCodeAt(i); return f === 0; };
const te = new TextEncoder(), td = new TextDecoder();
const metin = (v, en) => (typeof v === "string" && v.length <= en ? v : "");

// ---------- sırdan türetilen anahtarlar (HMAC: nonce / bilet / konu; AES-GCM: anahtar ve Apple belirteci şifreleme) ----------
// Her amaç için ayrı anahtar: sha256("knockshot-hesap-<amaç>-1|" + HESAP_SIR). Sır değişimi: HESAP_SIR_ESKI ile hem doğrulanır hem çözülür.
const turevBellek = new Map();
async function turev(sir, amac, tur) {
  const a = amac + "|" + tur + "|" + sir; if (turevBellek.has(a)) return turevBellek.get(a);
  const ham = await crypto.subtle.digest("SHA-256", te.encode("knockshot-hesap-" + amac + "-1|" + sir));
  const k = tur === "aes" ? await crypto.subtle.importKey("raw", ham, { name: "AES-GCM" }, false, ["encrypt", "decrypt"])
    : await crypto.subtle.importKey("raw", ham, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  if (turevBellek.size > 32) turevBellek.clear(); turevBellek.set(a, k); return k;
}
async function hmac(sir, amac, m) { return b64uKodla(new Uint8Array(await crypto.subtle.sign("HMAC", await turev(sir, amac, "hmac"), te.encode(m)))); }
const sirler = (ayar) => [ayar.sir, ayar.sirEski].filter((s) => typeof s === "string" && s.length >= 32);
export const hesapAcikMi = (ayar) => !!(ayar && typeof ayar.sir === "string" && ayar.sir.length >= 32);
// şifreli metin "1.<b64u(iv|şifreli)>"; ek veri (AAD) = bağlam (ör. oyuncu kimliği): başka satıra kopyalanan şifreli anahtar açılmaz
export async function sifrele(sir, baglam, duz) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const s = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: te.encode(baglam) }, await turev(sir, "sifre", "aes"), te.encode(duz)));
  const h = new Uint8Array(12 + s.length); h.set(iv, 0); h.set(s, 12); return "1." + b64uKodla(h);
}
export async function coz(ayar, baglam, sifreli) {             // → { duz, eskiSir } | null
  if (typeof sifreli !== "string" || !sifreli.startsWith("1.")) return null;
  let h; try { h = b64uCoz(sifreli.slice(2)); } catch (e) { return null; }
  const l = sirler(ayar);
  for (let i = 0; i < l.length; i++) {
    try { const d = await crypto.subtle.decrypt({ name: "AES-GCM", iv: h.slice(0, 12), additionalData: te.encode(baglam) }, await turev(l[i], "sifre", "aes"), h.slice(12)); return { duz: td.decode(d), eskiSir: i > 0 }; } catch (e) {}
  }
  return null;
}
export const konuKarma = (sir, saglayici, sub) => hmac(sir, "konu", saglayici + "|" + sub);

// ---------- nonce (durumsuz): <zamanSn36>.<rastgele>.<hmac> ----------
export async function nonceUret(ayar, simdi) {
  const z = Math.floor(simdi / 1000).toString(36), r = b64uKodla(crypto.getRandomValues(new Uint8Array(12)));
  return z + "." + r + "." + (await hmac(ayar.sir, "nonce", z + "." + r));
}
export async function nonceDogru(ayar, n, simdi, A = HESAP) {
  const p = typeof n === "string" && n.length <= 96 ? n.split(".") : []; if (p.length !== 3 || !/^[0-9a-z]{1,10}$/.test(p[0]) || !/^[A-Za-z0-9_-]{16}$/.test(p[1])) return false;
  const z = parseInt(p[0], 36) * 1000; if (!(z > simdi - A.nonceSureMs && z <= simdi + 60000)) return false;
  for (const s of sirler(ayar)) if (esit(p[2], await hmac(s, "nonce", p[0] + "." + p[1]))) return true;
  return false;
}
// ---------- bilet (hesap için, 10 dk): h.<hesap_id>.<surum>.<bitisSn36>.<hmac> · bağ bileti (hesabı olmayan giriş → bağlama): b.<saglayici>.<konu>.<bitisSn36>.<hmac> ----------
async function imzali(ayar, govde) { return govde + "." + (await hmac(ayar.sir, "bilet", govde)); }
async function imzaCoz(ayar, b, simdi) {                     // → parçalar | null
  if (typeof b !== "string" || b.length > 200) return null;
  const i = b.lastIndexOf("."); if (i < 0) return null; const govde = b.slice(0, i), imza = b.slice(i + 1);
  let dogru = false; for (const s of sirler(ayar)) if (esit(imza, await hmac(s, "bilet", govde))) dogru = true;
  if (!dogru) return null;
  const p = govde.split("."); const bitis = parseInt(p[p.length - 1], 36) * 1000;
  if (!Number.isFinite(bitis) || bitis <= simdi) return null;
  return p;
}
const biletUret = (ayar, h, simdi, A = HESAP) => imzali(ayar, "h." + h.hesap_id + "." + h.surum + "." + Math.floor((simdi + A.biletSureMs) / 1000).toString(36));
const bagBiletUret = (ayar, saglayici, konu, simdi, A = HESAP) => imzali(ayar, "b." + saglayici + "." + konu + "." + Math.floor((simdi + A.biletSureMs) / 1000).toString(36));

// ---------- sayaçlar ----------
async function sayacOku(db, k, gun) { const r = await db.prepare("SELECT say FROM hesap_sayac WHERE k = ? AND gun = ?").bind(k, gun).first(); return r ? r.say : 0; }
const sayacArtir = (db, k, gun) => db.prepare("INSERT INTO hesap_sayac (k, gun, say) VALUES (?, ?, 1) ON CONFLICT(k) DO UPDATE SET say = CASE WHEN hesap_sayac.gun = excluded.gun THEN hesap_sayac.say + 1 ELSE 1 END, gun = excluded.gun").bind(k, gun);

// ---------- yardımcı okumalar ----------
async function yedekOzet(db, id) {                             // yedek tablosu yoksa (modül hiç kurulmamış) null
  try { const r = await db.prepare("SELECT bolum, yildiz, altin, zaman FROM yedek WHERE id = ?").bind(id).first(); return r ? { bolum: r.bolum, yildiz: r.yildiz, altin: r.altin, zaman: r.zaman } : null; } catch (e) { return null; }
}
async function yedekKarma(db, id) { try { const r = await db.prepare("SELECT anahtar_karma FROM yedek WHERE id = ?").bind(id).first(); return r ? String(r.anahtar_karma) : null; } catch (e) { return null; } }
const hesapOyuncu = (db, id) => db.prepare("SELECT hesap_id, oyuncu_id, anahtar_sifreli, anahtar_karma, surum FROM hesap WHERE oyuncu_id = ?").bind(id).first();
const hesapNo = (db, hid) => db.prepare("SELECT hesap_id, oyuncu_id, anahtar_sifreli, anahtar_karma, surum FROM hesap WHERE hesap_id = ?").bind(hid).first();
async function bagliListe(db, hid) { return (await db.prepare("SELECT saglayici FROM hesap_bag WHERE hesap_id = ? ORDER BY saglayici").bind(hid).all()).results.map((r) => r.saglayici); }
const eskiNo = async (hid, oid) => (await karma("hesap-eski|" + hid + "|" + oid)).slice(0, 16);

// oyuncu kimliği + anahtarı: çekirdek profili, yoksa yedek satırı, yoksa (hiç kaydolmamış ama bağlanmış) hesap satırındaki karma. Hiçbiri yoksa ilk gelen anahtar geçerli (yedek.mjs kuralı).
async function kimlikDogrula(db, depo, id, anahtar) {
  if (!KIMLIK_RE.test(String(id || "")) || !ANAHTAR_RE.test(String(anahtar || ""))) return { hata: hata(400, "kimlik", "Kimlik ya da anahtar geçersiz.") };
  const kar = await karma(anahtar), oy = await depo.al("oyuncu:" + id);
  let beklenen = oy ? String(oy.anahtarKarma) : null, kayitli = !!oy;
  if (beklenen === null) { const y = await yedekKarma(db, id); if (y !== null) { beklenen = y; kayitli = true; } }
  if (beklenen === null) { const h = await hesapOyuncu(db, id); if (h) beklenen = String(h.anahtar_karma); }
  if (beklenen !== null && !esit(beklenen, kar)) return { hata: hata(403, "anahtar", "Anahtar uyuşmuyor.") };
  return { id, anahtar, kar, kayitli };
}
// asıl kimliğin anahtarı; eski sırla çözüldüyse yenisiyle yeniden yazılır (sır geçişi)
async function asilAnahtar(db, ayar, h) {
  const c = await coz(ayar, h.oyuncu_id, h.anahtar_sifreli); if (!c || !ANAHTAR_RE.test(c.duz)) return null;
  if (c.eskiSir) { try { await db.prepare("UPDATE hesap SET anahtar_sifreli = ? WHERE hesap_id = ? AND anahtar_sifreli = ?").bind(await sifrele(ayar.sir, h.oyuncu_id, c.duz), h.hesap_id, h.anahtar_sifreli).run(); } catch (e) {} }
  return c.duz;
}
// bağ arama (sır geçişi: yeni sırla bulunmazsa eskisiyle aranır, bulunursa konu karması yenisine taşınır)
async function bagBul(db, ayar, saglayici, sub) {
  const konu = await konuKarma(ayar.sir, saglayici, sub);
  let bag = await db.prepare("SELECT saglayici, konu_karma, hesap_id, apple_yenileme FROM hesap_bag WHERE saglayici = ? AND konu_karma = ?").bind(saglayici, konu).first();
  if (!bag && sirler(ayar).length > 1) {
    const ek = await konuKarma(ayar.sirEski, saglayici, sub);
    bag = await db.prepare("SELECT saglayici, konu_karma, hesap_id, apple_yenileme FROM hesap_bag WHERE saglayici = ? AND konu_karma = ?").bind(saglayici, ek).first();
    if (bag) { try { await db.prepare("UPDATE hesap_bag SET konu_karma = ? WHERE saglayici = ? AND konu_karma = ?").bind(konu, saglayici, ek).run(); bag.konu_karma = konu; } catch (e) {} }
  }
  return { konu, bag: bag || null };
}
async function bagAl(db, saglayici, konu) { return await db.prepare("SELECT saglayici, konu_karma, hesap_id, apple_yenileme FROM hesap_bag WHERE saglayici = ? AND konu_karma = ?").bind(saglayici, konu).first(); }
// eski kimlik yaz (30 gün). Başka hesabın asılıysa yazılmaz (orada zaten güvende).
async function eskiYaz(db, ayar, hid, id, anahtar, simdi, A) {
  const baska = await hesapOyuncu(db, id); if (baska) return false;
  const o = (await yedekOzet(db, id)) || { bolum: 0, yildiz: 0, altin: 0 };
  await db.prepare("INSERT INTO hesap_eski (oyuncu_id, hesap_id, anahtar_sifreli, zaman, bitis, bolum, yildiz, altin) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(oyuncu_id) DO UPDATE SET hesap_id = excluded.hesap_id, anahtar_sifreli = excluded.anahtar_sifreli, zaman = excluded.zaman, bitis = excluded.bitis, bolum = excluded.bolum, yildiz = excluded.yildiz, altin = excluded.altin")
    .bind(id, hid, await sifrele(ayar.sir, id, anahtar), simdi, simdi + A.eskiSureMs, o.bolum, o.yildiz, o.altin).run();
  return true;
}
// asıl kimliği değiştir: eskisi 30 gün eski kimlik olur. → { ok, surum } | { hata }
async function asilDegistir(db, ayar, h, yeniId, yeniAnahtar, simdi, A) {
  if (yeniId === h.oyuncu_id) return { ok: true, surum: h.surum, degisti: false };
  const baska = await hesapOyuncu(db, yeniId); if (baska) return { hata: hata(409, "baska-hesap", "Bu cihaz başka bir hesaba bağlı.") };
  const eskiAnh = await asilAnahtar(db, ayar, h); if (!eskiAnh) return { hata: hata(500, "sunucu", "Hesap açılamadı.") };
  let r;
  try { r = await db.prepare("UPDATE hesap SET oyuncu_id = ?, anahtar_sifreli = ?, anahtar_karma = ?, surum = surum + 1, son = ? WHERE hesap_id = ? AND surum = ?")
    .bind(yeniId, await sifrele(ayar.sir, yeniId, yeniAnahtar), await karma(yeniAnahtar), simdi, h.hesap_id, h.surum).run(); } catch (e) { return { hata: hata(409, "yaris", "Hesap aynı anda değişti. Yeniden dene.") }; }
  if (r.meta.changes !== 1) return { hata: hata(409, "yaris", "Hesap aynı anda değişti. Yeniden dene.") };
  await db.prepare("DELETE FROM hesap_eski WHERE oyuncu_id = ?").bind(yeniId).run();
  await eskiYaz(db, ayar, h.hesap_id, h.oyuncu_id, eskiAnh, simdi, A);
  return { ok: true, surum: h.surum + 1, degisti: true };
}

/* istek: { yontem, yol, govde, govdeBayt, ip }. ayar: { sir, sirEski, appleAud, googleAud, googleAzp, appleTakim, appleAnahtarNo, appleP8, jwks?, appleAdres? }. ag: { fetch } (test). */
export async function hesapIsle(istek, db, depo, ayar = {}, simdi = Date.now(), ag = null, A = HESAP) {
  const y = String(istek.yontem).toUpperCase(), yol = String(istek.yol).replace(/\/+$/, "");
  if (y === "OPTIONS") return cevap(204, null);
  if (!db) return hata(503, "depo", "Bu uç için D1 (VERITABANI) gerekli.");
  if (!hesapAcikMi(ayar)) return hata(503, "hesap-kapali", "Hesap sistemi şu an kapalı.");
  if (y !== "POST") return hata(405, "yontem", "Yalnız POST.");
  if (!HESAP_YOLLARI.includes(yol)) return hata(404, "yol", "Uç yok.");
  if (istek.govdeBayt > A.govdeEnCokBayt) return hata(413, "buyuk", "İstek çok büyük.");
  const g = istek.govde; if (!g || typeof g !== "object" || Array.isArray(g)) return hata(400, "bicim", "Gövde JSON nesnesi olmalı.");
  await hesapHazir(db);
  const gun = gunUtc(simdi), ipKarma = (await karma((await gunTuzu(depo, gun)) + "|hesap|" + String(istek.ip || "bilinmiyor"))).slice(0, 24);

  if (yol === "/api/hesap-nonce") {
    const k = "n:" + ipKarma; if ((await sayacOku(db, k, gun)) >= A.nonceIp) return hata(429, "gunluk", "Çok fazla istek. Yarın yeniden dene.");
    await sayacArtir(db, k, gun).run();
    return cevap(200, { ok: true, nonce: await nonceUret(ayar, simdi), sure: Math.floor(A.nonceSureMs / 1000) });
  }

  // ---- başarısız doğrulama sınırı (belirteç / bilet kullanan uçlar) ----
  const ipK = "i:" + ipKarma;
  const sinirDolu = async () => (await sayacOku(db, ipK, gun)) >= A.ipBasarisiz || (await sayacOku(db, "toplam", gun)) >= A.toplamBasarisiz;
  const basarisiz = async (durum, kod, mesaj, ek) => { await db.batch([sayacArtir(db, ipK, gun), sayacArtir(db, "toplam", gun)]); return hata(durum, kod, mesaj, ek); };
  const SINIR = () => hata(429, "deneme", "Çok fazla başarısız giriş denemesi. Yarın yeniden dene.");
  // belirteç → { saglayici, konu, bag } | { hata }.  bagBiletIzin: hesap-bagla, hesap-giris'in verdiği bağ biletini de kabul eder
  async function girisCoz(bagBiletIzin) {
    if (bagBiletIzin && g.bagBilet !== undefined) {
      const p = await imzaCoz(ayar, g.bagBilet, simdi);
      if (!p || p.length !== 4 || p[0] !== "b" || !SAGLAYICILAR.includes(p[1])) return { hata: await basarisiz(401, "bilet", "Giriş süresi doldu. Yeniden giriş yap.") };
      return { saglayici: p[1], konu: p[2], bag: await bagAl(db, p[1], p[2]) };
    }
    const sag = metin(g.saglayici, 10); if (!SAGLAYICILAR.includes(sag)) return { hata: hata(400, "saglayici", "Sağlayıcı geçersiz.") };
    const j = await jetonDogrula(sag, metin(g.jeton, 8192), metin(g.nonce, 96), ayar, simdi, ag);
    if (!j.ok) {
      if (j.kod === "saglayici-kapali") return { hata: hata(503, "saglayici-kapali", "Bu giriş yolu şu an kapalı.") };
      if (j.kod === "jwks") return { hata: hata(503, "jwks", "Giriş şu an doğrulanamıyor. Biraz sonra yeniden dene.") };
      return { hata: await basarisiz(401, "jeton", "Giriş doğrulanamadı.", { neden: j.neden }) };
    }
    if (!j.nonceYok && !(await nonceDogru(ayar, g.nonce, simdi, A))) return { hata: await basarisiz(401, "jeton", "Giriş doğrulanamadı.", { neden: "nonce" }) };
    const tek = await db.prepare("INSERT OR IGNORE INTO hesap_jeton (karma, bitis) VALUES (?, ?)").bind(await karma("hesap-jeton|" + g.jeton), simdi + A.jetonTutMs).run();
    if (tek.meta.changes !== 1) return { hata: await basarisiz(401, "jeton", "Bu giriş zaten kullanıldı.", { neden: "tekrar" }) };
    const b = await bagBul(db, ayar, sag, j.sub);
    return { saglayici: sag, konu: b.konu, bag: b.bag, nonceYok: j.nonceYok };
  }
  async function biletCoz() {                                 // → { h } | { hata }
    const p = await imzaCoz(ayar, g.bilet, simdi);
    if (!p || p.length !== 4 || p[0] !== "h") return { hata: await basarisiz(401, "bilet", "Giriş süresi doldu. Yeniden giriş yap.") };
    const h = await hesapNo(db, p[1]);
    if (!h || String(h.surum) !== p[2]) return { hata: hata(410, "bilet", "Hesap bu arada değişti. Yeniden giriş yap.") };
    return { h };
  }
  const oyuncuSinir = async (k) => { if ((await sayacOku(db, "o:" + k, gun)) >= A.oyuncuIslem) return hata(429, "gunluk", "Bugünlük hesap işlemi sınırı doldu."); await sayacArtir(db, "o:" + k, gun).run(); return null; };
  async function appleSakla(hid, konu) {                     // Apple yetki kodu → yenileme belirteci (iptal için). Başarısızsa bağlama yine olur.
    if (typeof g.kod !== "string" || !g.kod || !appleHazirMi(ayar)) return "yok";
    const r = await appleKodDegis(g.kod, ayar, simdi, ag); if (!r.ok) return "yapilamadi";
    await db.prepare("UPDATE hesap_bag SET apple_yenileme = ? WHERE saglayici = 'apple' AND konu_karma = ?").bind(await sifrele(ayar.sir, "apple|" + hid, r.yenileme), konu).run();
    return "var";
  }

  if (yol === "/api/hesap-bagla") {
    if (await sinirDolu()) return SINIR();
    const d = await kimlikDogrula(db, depo, g.id, g.anahtar); if (d.hata) return d.hata;
    const gr = await girisCoz(true); if (gr.hata) return gr.hata;
    const s = await oyuncuSinir(d.id); if (s) return s;
    let bag = gr.bag, hb = bag ? await hesapNo(db, bag.hesap_id) : null;
    if (bag && !hb) { await db.prepare("DELETE FROM hesap_bag WHERE saglayici = ? AND konu_karma = ?").bind(bag.saglayici, bag.konu_karma).run(); bag = null; }      // sahipsiz bağ (olmamalı)
    if (bag) {
      if (hb.oyuncu_id === d.id) {
        const apple = gr.saglayici === "apple" && !bag.apple_yenileme ? await appleSakla(hb.hesap_id, gr.konu) : undefined;
        return cevap(200, { ok: true, durum: "zaten", bagli: await bagliListe(db, hb.hesap_id), surum: hb.surum, ...(apple ? { appleIptal: apple } : {}) });
      }
      return cevap(200, { ok: true, durum: "baska", bilet: await biletUret(ayar, hb, simdi, A), hesapOzet: await yedekOzet(db, hb.oyuncu_id), bagli: await bagliListe(db, hb.hesap_id), cihazHesapli: !!(await hesapOyuncu(db, d.id)) });
    }
    const ha = await hesapOyuncu(db, d.id);
    if (ha) {                                                   // cihaz zaten bir hesabın asılı: o hesaba ikinci sağlayıcı
      if ((await bagliListe(db, ha.hesap_id)).includes(gr.saglayici)) return hata(409, "dolu", "Bu hesaba bu sağlayıcıdan başka bir hesap zaten bağlı.");
      const r = await db.prepare("INSERT OR IGNORE INTO hesap_bag (saglayici, konu_karma, hesap_id, zaman) VALUES (?, ?, ?, ?)").bind(gr.saglayici, gr.konu, ha.hesap_id, simdi).run();
      if (r.meta.changes !== 1) return hata(409, "yaris", "Aynı anda başka bağlama yapıldı. Yeniden dene.");
      const apple = gr.saglayici === "apple" ? await appleSakla(ha.hesap_id, gr.konu) : undefined;
      return cevap(200, { ok: true, durum: "eklendi", bagli: await bagliListe(db, ha.hesap_id), surum: ha.surum, ...(apple ? { appleIptal: apple } : {}) });
    }
    const hid = b64uKodla(crypto.getRandomValues(new Uint8Array(16)));      // 22 karakter
    const r1 = await db.prepare("INSERT OR IGNORE INTO hesap (hesap_id, oyuncu_id, anahtar_sifreli, anahtar_karma, surum, olusturma, son) VALUES (?, ?, ?, ?, 1, ?, ?)").bind(hid, d.id, await sifrele(ayar.sir, d.id, d.anahtar), d.kar, simdi, simdi).run();
    if (r1.meta.changes !== 1) return hata(409, "yaris", "Aynı anda başka bağlama yapıldı. Yeniden dene.");
    const r2 = await db.prepare("INSERT OR IGNORE INTO hesap_bag (saglayici, konu_karma, hesap_id, zaman) VALUES (?, ?, ?, ?)").bind(gr.saglayici, gr.konu, hid, simdi).run();
    if (r2.meta.changes !== 1) { await db.prepare("DELETE FROM hesap WHERE hesap_id = ?").bind(hid).run(); return hata(409, "yaris", "Aynı anda başka bağlama yapıldı. Yeniden dene."); }
    await db.prepare("DELETE FROM hesap_eski WHERE oyuncu_id = ?").bind(d.id).run();     // bu kimlik artık burada asıl: başka hesaptaki eski satırı düşer
    const apple = gr.saglayici === "apple" ? await appleSakla(hid, gr.konu) : undefined;
    return cevap(200, { ok: true, durum: "baglandi", bagli: [gr.saglayici], surum: 1, ...(apple ? { appleIptal: apple } : {}) });
  }

  if (yol === "/api/hesap-giris") {
    if (await sinirDolu()) return SINIR();
    if (g.bilet !== undefined) {
      const b = await biletCoz(); if (b.hata) return b.hata;
      return cevap(200, { ok: true, hesapVar: true, bilet: g.bilet, ozet: await yedekOzet(db, b.h.oyuncu_id), bagli: await bagliListe(db, b.h.hesap_id) });
    }
    const gr = await girisCoz(false); if (gr.hata) return gr.hata;
    const h = gr.bag ? await hesapNo(db, gr.bag.hesap_id) : null;
    if (!h) return cevap(200, { ok: true, hesapVar: false, bagBilet: await bagBiletUret(ayar, gr.saglayici, gr.konu, simdi, A) });
    return cevap(200, { ok: true, hesapVar: true, bilet: await biletUret(ayar, h, simdi, A), ozet: await yedekOzet(db, h.oyuncu_id), bagli: await bagliListe(db, h.hesap_id) });
  }

  if (yol === "/api/hesap-sec") {
    if (await sinirDolu()) return SINIR();
    const secim = metin(g.secim, 12); if (!["hesap", "birlestir", "cihaz", "asil"].includes(secim)) return hata(400, "secim", "Seçim geçersiz.");
    const taban = secim === "asil" ? metin(g.taban, 8) : ""; if (secim === "asil" && taban !== "hesap" && taban !== "cihaz") return hata(400, "taban", "taban: \"hesap\" ya da \"cihaz\".");
    const b = await biletCoz(); if (b.hata) return b.hata; const h = b.h;
    let dev = null;
    if (g.id !== undefined || g.anahtar !== undefined) { dev = await kimlikDogrula(db, depo, g.id, g.anahtar); if (dev.hata) return dev.hata; }
    if (!dev && (secim === "cihaz" || secim === "asil")) return hata(400, "kimlik", "Bu seçim için cihaz kimliği gerekli.");
    const s = await oyuncuSinir(dev ? dev.id : h.hesap_id); if (s) return s;
    if (secim === "cihaz" || (secim === "asil" && taban === "cihaz")) {
      if (dev.id !== h.oyuncu_id && (await sayacOku(db, "a:" + h.hesap_id, gun)) >= A.asilDegisim) return hata(429, "gunluk", "Bugünlük hesap değişikliği sınırı doldu.");
      const r = await asilDegistir(db, ayar, h, dev.id, dev.anahtar, simdi, A); if (r.hata) return r.hata;
      if (r.degisti) await sayacArtir(db, "a:" + h.hesap_id, gun).run();
      return cevap(200, { ok: true, surum: r.surum, bagli: await bagliListe(db, h.hesap_id) });
    }
    const anh = await asilAnahtar(db, ayar, h); if (!anh) return hata(500, "sunucu", "Hesap açılamadı.");
    if (secim === "birlestir") return cevap(200, { ok: true, id: h.oyuncu_id, anahtar: anh, surum: h.surum, ozet: await yedekOzet(db, h.oyuncu_id) });      // değişiklik yok: istemci birleştirip yazdıktan sonra "asil"
    let eski = false;
    if (dev && dev.id !== h.oyuncu_id && dev.kayitli) eski = await eskiYaz(db, ayar, h.hesap_id, dev.id, dev.anahtar, simdi, A);      // hiç kaydolmamış boş kimlik saklanmaz
    if (secim === "asil") return cevap(200, { ok: true, surum: h.surum, eskiKaydi: eski, bagli: await bagliListe(db, h.hesap_id) });
    return cevap(200, { ok: true, id: h.oyuncu_id, anahtar: anh, surum: h.surum, eskiKaydi: eski, bagli: await bagliListe(db, h.hesap_id) });
  }

  const d = await kimlikDogrula(db, depo, g.id, g.anahtar); if (d.hata) return d.hata;

  if (yol === "/api/hesap-durum") {
    if ((await sayacOku(db, "d:" + d.id, gun)) >= A.durumGunluk) return hata(429, "gunluk", "Bugünlük sorgu sınırı doldu.");
    await sayacArtir(db, "d:" + d.id, gun).run();
    const h = await hesapOyuncu(db, d.id);
    if (!h) {
      const e = await db.prepare("SELECT hesap_id FROM hesap_eski WHERE oyuncu_id = ? AND bitis > ?").bind(d.id, simdi).first();
      return cevap(200, { ok: true, bagli: [], ...(e && (await hesapNo(db, e.hesap_id)) ? { tasindi: true } : {}) });
    }
    const l = (await db.prepare("SELECT oyuncu_id, bolum, yildiz, altin, bitis FROM hesap_eski WHERE hesap_id = ? AND bitis > ? ORDER BY zaman DESC LIMIT ?").bind(h.hesap_id, simdi, A.eskiListe).all()).results;
    const eski = []; for (const e of l) eski.push({ eskiNo: await eskiNo(h.hesap_id, e.oyuncu_id), bolum: e.bolum, yildiz: e.yildiz, altin: e.altin, bitis: e.bitis });
    return cevap(200, { ok: true, bagli: await bagliListe(db, h.hesap_id), surum: h.surum, eski });
  }

  if (yol === "/api/hesap-kes") {
    const sag = metin(g.saglayici, 10); if (!SAGLAYICILAR.includes(sag)) return hata(400, "saglayici", "Sağlayıcı geçersiz.");
    const h = await hesapOyuncu(db, d.id); if (!h) return hata(404, "hesap-yok", "Bu cihaz bir hesaba bağlı değil.");
    const s = await oyuncuSinir(d.id); if (s) return s;
    const bag = await db.prepare("SELECT konu_karma, apple_yenileme FROM hesap_bag WHERE hesap_id = ? AND saglayici = ?").bind(h.hesap_id, sag).first();
    if (bag) {
      if (bag.apple_yenileme && appleHazirMi(ayar)) { const t = await coz(ayar, "apple|" + h.hesap_id, bag.apple_yenileme); if (t) await appleIptal(t.duz, ayar, simdi, ag); }      // en iyi çaba
      await db.prepare("DELETE FROM hesap_bag WHERE saglayici = ? AND konu_karma = ?").bind(sag, bag.konu_karma).run();
    }
    const kalan = await bagliListe(db, h.hesap_id);
    if (!kalan.length) await db.prepare("DELETE FROM hesap WHERE hesap_id = ?").bind(h.hesap_id).run();      // eski kimlikleri bakım 30 günde temizler
    return cevap(200, { ok: true, kalan });
  }

  if (yol === "/api/hesap-geri") {
    const no = metin(g.eskiNo, 32); if (!/^[0-9a-f]{16}$/.test(no)) return hata(400, "eskiNo", "eskiNo geçersiz.");
    const h = await hesapOyuncu(db, d.id); if (!h) return hata(404, "hesap-yok", "Bu cihaz bir hesaba bağlı değil.");
    if ((await sayacOku(db, "a:" + h.hesap_id, gun)) >= A.asilDegisim) return hata(429, "gunluk", "Bugünlük hesap değişikliği sınırı doldu.");
    const l = (await db.prepare("SELECT oyuncu_id, anahtar_sifreli FROM hesap_eski WHERE hesap_id = ? AND bitis > ?").bind(h.hesap_id, simdi).all()).results;
    let e = null; for (const x of l) if ((await eskiNo(h.hesap_id, x.oyuncu_id)) === no) e = x;
    if (!e) return hata(404, "eski-yok", "Bu önceki ilerleme bulunamadı (süresi dolmuş olabilir).");
    const c = await coz(ayar, e.oyuncu_id, e.anahtar_sifreli); if (!c || !ANAHTAR_RE.test(c.duz)) return hata(500, "sunucu", "Önceki ilerleme açılamadı.");
    const r = await asilDegistir(db, ayar, h, e.oyuncu_id, c.duz, simdi, A); if (r.hata) return r.hata;
    await sayacArtir(db, "a:" + h.hesap_id, gun).run();
    return cevap(200, { ok: true, id: e.oyuncu_id, anahtar: c.duz, surum: r.surum });
  }
  return hata(404, "yol", "Uç yok.");
}

// ---------- silme ("Verilerimi sil" / yönetici) — silme.mjs > ADIMLAR "hesap" ----------
// o: { ayar, ag, simdi, digerTemizlik(id) }  digerTemizlik: eski kimliğin bütün verisi (oynama, sıralama, yarış, yedek, özel lig, çekirdek profili)
// Asıl kimlikse: eski kimlikler (verileriyle) → bağlar (Apple iptali) → hesap. Apple iptali düşerse Error (adım "eksik", bekleyen silme yeniden dener).
// Yalnız eski kimlikse: yalnız o satır. Hesabı yoksa: 0 satır.
export async function hesapSil(db, id, o = {}) {
  await hesapHazir(db);
  const n = { hesap: 0, bag: 0, eski: 0 }, ayar = o.ayar || {};
  const h = await hesapOyuncu(db, id);
  if (!h) { const r = await db.prepare("DELETE FROM hesap_eski WHERE oyuncu_id = ?").bind(id).run(); n.eski = r.meta.changes || 0; return n; }
  for (const e of (await db.prepare("SELECT oyuncu_id FROM hesap_eski WHERE hesap_id = ?").bind(h.hesap_id).all()).results) {
    if (!(await hesapOyuncu(db, e.oyuncu_id))) { if (!o.digerTemizlik) throw new Error("hesap: eski temizlik yok"); await o.digerTemizlik(e.oyuncu_id); }
    await db.prepare("DELETE FROM hesap_eski WHERE oyuncu_id = ?").bind(e.oyuncu_id).run(); n.eski++;
  }
  let iptalEksik = false;
  for (const b of (await db.prepare("SELECT saglayici, konu_karma, apple_yenileme FROM hesap_bag WHERE hesap_id = ?").bind(h.hesap_id).all()).results) {
    if (b.apple_yenileme) {
      const t = await coz(ayar, "apple|" + h.hesap_id, b.apple_yenileme);
      if (t) {                                                 // çözülemiyorsa (sır kaybı) iptal hiçbir zaman yapılamaz: satır yine silinir
        const r = appleHazirMi(ayar) ? await appleIptal(t.duz, ayar, o.simdi || Date.now(), o.ag) : { ok: false };
        if (!r.ok) { iptalEksik = true; continue; }
      }
    }
    await db.prepare("DELETE FROM hesap_bag WHERE saglayici = ? AND konu_karma = ?").bind(b.saglayici, b.konu_karma).run(); n.bag++;
  }
  if (iptalEksik) throw new Error("hesap: Apple iptali yapılamadı");
  await db.prepare("DELETE FROM hesap WHERE hesap_id = ?").bind(h.hesap_id).run(); n.hesap = 1;
  await db.prepare("DELETE FROM hesap_eski WHERE oyuncu_id = ?").bind(id).run();
  return n;
}

// ---------- günlük bakım: süresi dolan eski kimlikler (verileriyle), kullanılmış belirteçler, dünden eski sayaçlar ----------
export async function hesapBakim(db, simdi = Date.now(), o = {}, A = HESAP) {
  if (!db) return { eski: 0, kalan: 0 };
  await hesapHazir(db);
  await db.prepare("DELETE FROM hesap_jeton WHERE bitis < ?").bind(simdi).run();
  await db.prepare("DELETE FROM hesap_sayac WHERE gun < ?").bind(gunUtc(simdi - GUN)).run();
  let eski = 0, kalan = 0;
  for (const e of (await db.prepare("SELECT oyuncu_id FROM hesap_eski WHERE bitis <= ? ORDER BY bitis LIMIT ?").bind(simdi, A.bakimEnCok).all()).results) {
    try {
      if (!(await hesapOyuncu(db, e.oyuncu_id))) { if (!o.digerTemizlik) throw new Error("temizlik yok"); await o.digerTemizlik(e.oyuncu_id); }
      await db.prepare("DELETE FROM hesap_eski WHERE oyuncu_id = ? AND bitis <= ?").bind(e.oyuncu_id, simdi).run(); eski++;
    } catch (x) { kalan++; }
  }
  return { eski, kalan };
}
