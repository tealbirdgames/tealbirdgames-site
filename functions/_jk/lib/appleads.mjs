// KNOCK SHOT — APPLE ADS GÜNLÜK ÖZETİ (PANO GELENLER 1). Apple Ads PLATFORM API v1 (https://api.ads.apple.com/v1).
// NEDEN Platform API: Campaign Management API (api.searchads.apple.com/api/v5) Apple belgesinde "deprecated", 26 Ocak 2027'de kapanıyor (kaynak: NOT.txt).
//
// GİZLİ DEĞERLER YALNIZ ORTAM DEĞİŞKENİ (Cloudflare Pages > Settings > Variables and Secrets). Kodda, depoda, yanıtta değer YOK:
//   APPLE_ADS_CLIENT_ID    (SEARCHADS.… ; gizli değil ama panelde "Secret" yapılabilir)
//   APPLE_ADS_TEAM_ID      (SEARCHADS.…)
//   APPLE_ADS_KEY_ID       (uuid)
//   APPLE_ADS_PRIVATE_KEY  (GİZLİ: EC P-256 özel anahtar PEM'i; "BEGIN EC PRIVATE KEY" ya da "BEGIN PRIVATE KEY")
//   APPLE_ADS_ORG_ID       (isteğe bağlı, gizli değil: 25896340 — birden çok hesap görünürse bu kurumun hesabı seçilir)
//   APPLE_ADS_AD_ACCOUNT_ID(isteğe bağlı: verilmezse GET /v1/acls'ten bulunur)
// İlk dördü yoksa: pano "bağlı değil" der, çekim hiç denenmez, hiçbir şey bozulmaz.
//
// AKIŞ (Apple belgesi, NOT.txt'de bağlantılar): ES256 imzalı JWT (iss=teamId, sub=clientId, aud=https://appleid.apple.com, kid=keyId, en çok 180 gün)
//   → POST https://appleid.apple.com/auth/oauth2/token (client_credentials, scope=searchadsorg) → 1 saatlik erişim belirteci
//   → GET /v1/acls (hesap) → POST /v1/reports/apps/campaigns/query ve /v1/reports/apps/keywords/query (DAILY, ORTZ, sayfalı).
// YAZMA: yalnız reklam_* tabloları (bu dosyanın SEMA'sı). Pano okuma ucu (reklamOku) yalnız SELECT yapar.
// ÇEKİM: (1) POST /api/yonetici-reklam-cek (x-yonetici-anahtar) — isteğe bağlı; (2) kendiliğinden: oyun trafiğinde (örnek başına 10 dk'da bir bakılır),
//   son başarılı çekimden 3 saat sonra; (3) PANO REKLAM BAĞLANTI 2: panoda "Yenile" (pano anahtarı) — son başarılı çekim 1 saatten eskiyse hemen.
//   Eşzamanlı çift çekim D1'de kilitle önlenir (reklam_durum.deneme koşullu UPDATE). Hata olursa eski satırlar silinmez (eski veri görünmeye devam eder).
// ROL "API Read Only" yeter: çağrılar yalnız belirteç, GET /v1/acls ve POST /v1/reports/... (rapor sorgusu; okuma). Yazma çağrısı YOK.
//   Her çekim son 7 günü yeniden yazar (Apple geç gelen indirmeleri sonradan ekler). Kampanya metni Apple'dan gelir; oyuncu verisi Apple'a GİTMEZ.

export const REKLAM = {
  taban: "https://api.ads.apple.com/v1",
  belirtecUrl: "https://appleid.apple.com/auth/oauth2/token",
  aud: "https://appleid.apple.com",
  kapsam: "searchadsorg",
  jwtSn: 3600,                 // istemci sırrı 1 saat (Apple: en çok 180 gün)
  cekimGun: 7,                 // her çekimde son 7 gün
  sayfa: 200,                  // rapor sayfası (pageSize; Apple'ın üst sınırı belgede yok → küçük tutuldu)
  sayfaEnCok: 50,              // sonsuz döngü koruması
  araSaat: 3,                  // kendiliğinden çekim: son başarılıdan bu kadar saat sonra (PANO REKLAM BAĞLANTI 2: 20 → 3; Apple verisi ~saatlik gecikmeli)
  denemeAraDk: 30,             // başarısız denemeden sonra bu kadar dakika bekle (kendiliğinden çekim)
  tazeDk: 60,                  // panoda "Yenile": son başarılı çekim bundan eskiyse hemen çek
  kilitSn: 180,                // "Yenile" kilidi: süren bir çekim bu kadar saniye içinde başladıysa yenisi başlamaz
  kelimeEnCok: 100             // panoda en çok bu kadar anahtar kelime
};
export const REKLAM_PANO_YOLU = "/api/pano-reklam";
export const REKLAM_CEK_YOLU = "/api/yonetici-reklam-cek";
export const REKLAM_ORTAM = ["APPLE_ADS_CLIENT_ID", "APPLE_ADS_TEAM_ID", "APPLE_ADS_KEY_ID", "APPLE_ADS_PRIVATE_KEY"];

export const SEMA = [
  "CREATE TABLE IF NOT EXISTS appleads_gun (gun TEXT NOT NULL, kampanya TEXT NOT NULL, ad TEXT NOT NULL DEFAULT '', harcama REAL NOT NULL DEFAULT 0, para TEXT NOT NULL DEFAULT '', gosterim INTEGER NOT NULL DEFAULT 0, dokunma INTEGER NOT NULL DEFAULT 0, indirme_dokunma INTEGER NOT NULL DEFAULT 0, indirme_toplam INTEGER NOT NULL DEFAULT 0, zaman INTEGER NOT NULL, PRIMARY KEY (gun, kampanya)) WITHOUT ROWID",
  "CREATE TABLE IF NOT EXISTS reklam_kelime (gun TEXT NOT NULL, kelime TEXT NOT NULL, kampanya TEXT NOT NULL DEFAULT '', metin TEXT NOT NULL DEFAULT '', eslesme TEXT NOT NULL DEFAULT '', harcama REAL NOT NULL DEFAULT 0, para TEXT NOT NULL DEFAULT '', gosterim INTEGER NOT NULL DEFAULT 0, dokunma INTEGER NOT NULL DEFAULT 0, indirme_dokunma INTEGER NOT NULL DEFAULT 0, indirme_toplam INTEGER NOT NULL DEFAULT 0, zaman INTEGER NOT NULL, PRIMARY KEY (gun, kelime)) WITHOUT ROWID",
  "CREATE TABLE IF NOT EXISTS reklam_durum (ad TEXT PRIMARY KEY, deneme INTEGER NOT NULL DEFAULT 0, basari INTEGER NOT NULL DEFAULT 0, sonuc TEXT NOT NULL DEFAULT '', satir INTEGER NOT NULL DEFAULT 0)",
  // PANO REKLAM KARNESİ 1: kampanyanın ülkeleri ve açık/durdu durumu (karne ülke tablosu; rapor satırının metadata'sından)
  "CREATE TABLE IF NOT EXISTS reklam_kampanya (kampanya TEXT PRIMARY KEY, ad TEXT NOT NULL DEFAULT '', ulkeler TEXT NOT NULL DEFAULT '', durum TEXT NOT NULL DEFAULT '', zaman INTEGER NOT NULL) WITHOUT ROWID"
];

/* ───────── ayar ───────── */
export function reklamAyar(env) {
  const e = env || {}, eksik = REKLAM_ORTAM.filter((a) => !String(e[a] || "").trim());
  return { bagli: eksik.length === 0, eksik, clientId: String(e.APPLE_ADS_CLIENT_ID || "").trim(), teamId: String(e.APPLE_ADS_TEAM_ID || "").trim(), keyId: String(e.APPLE_ADS_KEY_ID || "").trim(),
    ozel: String(e.APPLE_ADS_PRIVATE_KEY || ""), orgId: String(e.APPLE_ADS_ORG_ID || "").trim(), hesap: String(e.APPLE_ADS_AD_ACCOUNT_ID || "").trim() };
}

/* ───────── ES256 JWT (WebCrypto; Workers ve Node'da aynı) ───────── */
const b64u = (u) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64uMetin = (s) => b64u(new TextEncoder().encode(s));
function derUzunluk(n) { if (n < 128) return [n]; const b = []; while (n) { b.unshift(n & 255); n >>= 8; } return [0x80 | b.length, ...b]; }
const der = (etiket, icerik) => Uint8Array.from([etiket, ...derUzunluk(icerik.length), ...icerik]);
// openssl ecparam'ın verdiği SEC1 ("EC PRIVATE KEY") → PKCS#8 (WebCrypto yalnız PKCS#8 alır). OID'ler: id-ecPublicKey, prime256v1.
function sec1Pkcs8(sec1) {
  const alg = der(0x30, [...der(0x06, [0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01]), ...der(0x06, [0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07])]);
  return der(0x30, [...der(0x02, [0]), ...alg, ...der(0x04, [...sec1])]);
}
export async function ozelAnahtarAl(pem) {
  const m = String(pem).replace(/\\n/g, "\n").match(/-----BEGIN (EC )?PRIVATE KEY-----([\s\S]+?)-----END (EC )?PRIVATE KEY-----/);
  if (!m) throw new Error("ozel-anahtar-bicim");
  const ham = Uint8Array.from(atob(m[2].replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey("pkcs8", m[1] ? sec1Pkcs8(ham) : ham, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
}
export async function istemciSirri(a, simdi) {
  const iat = Math.floor(simdi / 1000), bas = b64uMetin(JSON.stringify({ alg: "ES256", kid: a.keyId, typ: "JWT" })),
    yuk = b64uMetin(JSON.stringify({ iss: a.teamId, sub: a.clientId, aud: REKLAM.aud, iat, exp: iat + REKLAM.jwtSn }));
  const imza = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await ozelAnahtarAl(a.ozel), new TextEncoder().encode(bas + "." + yuk)));
  return bas + "." + yuk + "." + b64u(imza);      // WebCrypto imzası zaten r||s (JWS'nin istediği biçim)
}

/* ───────── Apple çağrıları (getir: fetch; testte sahte) ───────── */
class ReklamHata extends Error { constructor(kod, durum) { super(kod); this.kod = kod; this.durum = durum; } }
async function jsonAl(r, kod) { if (!r.ok) throw new ReklamHata(kod + "-" + r.status, r.status); try { return await r.json(); } catch (e) { throw new ReklamHata(kod + "-json", r.status); } }
async function belirtecAl(a, getir, simdi) {
  const govde = new URLSearchParams({ grant_type: "client_credentials", client_id: a.clientId, client_secret: await istemciSirri(a, simdi), scope: REKLAM.kapsam });
  const j = await jsonAl(await getir(REKLAM.belirtecUrl, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: govde.toString() }), "belirtec");
  if (!j.access_token) throw new ReklamHata("belirtec-yok", 200); return j.access_token;
}
async function hesapBul(a, belirtec, getir) {
  if (a.hesap) return a.hesap;
  const j = await jsonAl(await getir(REKLAM.taban + "/acls", { headers: { authorization: "Bearer " + belirtec } }), "acls");
  const l = (j.result && j.result.acls) || [], s = l.find((x) => x.adAccount && (!a.orgId || String(x.adAccount.orgId) === a.orgId));
  if (!s) throw new ReklamHata("hesap-yok", 200); return String(s.adAccount.id);
}
async function rapor(tur, a, belirtec, hesap, bas, son, getir) {      // → satırlar (sayfalar birleştirilir)
  const satir = [];
  for (let s = 0, ofset = 0; s < REKLAM.sayfaEnCok; s++) {
    const j = await jsonAl(await getir(REKLAM.taban + "/reports/apps/" + tur + "/query", { method: "POST",
      headers: { authorization: "Bearer " + belirtec, "x-ap-context": "adAccountId=" + hesap, "content-type": "application/json" },
      body: JSON.stringify({ timeRange: { start: bas, end: son, timeZone: "ORTZ", granularity: "DAILY" }, pagination: { offset: ofset, pageSize: REKLAM.sayfa } }) }), "rapor-" + tur);
    const rows = (j.result && j.result.rows) || []; satir.push(...rows);
    const top = j.pagination && Number(j.pagination.totalCount); ofset += rows.length;
    if (!rows.length || !(top > ofset)) break;
  }
  return satir;
}
const sayi = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const tutar = (v) => (v && typeof v === "object" ? sayi(v.amount) : sayi(v));
const para = (v) => (v && typeof v === "object" && typeof v.currency === "string" ? v.currency.slice(0, 8) : "");
function gunSatirlari(rows, anahtar) {      // rapor satırı × gün → düz kayıtlar
  const l = [];
  for (const r of rows) {
    const m = r.metadata || {}, k = anahtar(m); if (!k) continue;
    for (const g of r.granularMetrics || []) if (/^\d{4}-\d{2}-\d{2}$/.test(String(g.date)))
      l.push({ gun: g.date, k, m, harcama: tutar(g.localSpend), para: para(g.localSpend), gosterim: sayi(g.impressions), dokunma: sayi(g.taps), indD: sayi(g.tapInstalls), indT: sayi(g.totalInstalls) });
  }
  return l;
}

/* PANO REKLAM KARNESİ 1: kampanyanın ülkeleri + durumu. Apple kampanyası ülke listesiyle kurulur (countriesOrRegions); alan yoksa
   kampanya adındaki iki büyük harfli bölge kodu (ör. "KS IN Search" → IN; "EU"/"AB" = Avrupa grubu) kullanılır. Bilinmiyorsa boş kalır, karne "ülke bilinmiyor" der. */
const BOLGE = (() => { try { return new Intl.DisplayNames(["en"], { type: "region", fallback: "none" }); } catch (e) { return null; } })();
const bolgeMi = (k) => k === "EU" || (!!BOLGE && !!BOLGE.of(k));
const kodDuz = (x) => { const k = String(x).trim().toUpperCase(); return k === "UK" ? "GB" : k === "AB" ? "EU" : k; };
export function kampanyaUlkeleri(m) {
  const ham = m.countriesOrRegions ?? m.countryOrRegion ?? m.countries ?? null;
  let l = (Array.isArray(ham) ? ham : typeof ham === "string" ? ham.split(/[\s,;+]+/) : []).map(kodDuz).filter((x) => /^[A-Z]{2}$/.test(x));
  if (!l.length) l = (String(m.name ?? m.campaignName ?? "").match(/(?<![A-Za-z])[A-Z]{2}(?![A-Za-z])/g) || []).map(kodDuz).filter(bolgeMi);
  return [...new Set(l)].slice(0, 60).join(",");
}
export function kampanyaDurumu(m) {
  const s = String(m.displayStatus ?? m.status ?? m.campaignStatus ?? m.servingStatus ?? "").toUpperCase();
  if (/NOT_RUNNING|PAUSE|ON_HOLD|DELETE|REMOVE|ENDED|STOP|INVALID/.test(s)) return "durdu";
  if (/RUNNING|ENABLED|ACTIVE/.test(s)) return "acik";
  return "";
}

/* çekim: son 7 gün. → { ok, kampanyaSatir, kelimeSatir } | { ok:false, hata } */
export async function reklamCek(db, env, simdi = Date.now(), getir = (u, o) => fetch(u, o), A = REKLAM) {
  const a = reklamAyar(env); if (!a.bagli) return { ok: false, hata: "bagli-degil", eksik: a.eksik };
  for (const q of SEMA) await db.prepare(q).run();
  await db.prepare("INSERT OR IGNORE INTO reklam_durum (ad) VALUES ('cek')").run();
  await db.prepare("UPDATE reklam_durum SET deneme = ? WHERE ad = 'cek'").bind(simdi).run();
  const son = new Date(simdi).toISOString().slice(0, 10), bas = new Date(simdi - (A.cekimGun - 1) * 86400000).toISOString().slice(0, 10);
  try {
    const belirtec = await belirtecAl(a, getir, simdi), hesap = await hesapBul(a, belirtec, getir);
    const kamp = gunSatirlari(await rapor("campaigns", a, belirtec, hesap, bas, son, getir), (m) => (m.id ?? m.campaignId) != null ? String(m.id ?? m.campaignId) : null);
    let kel = [];      // anahtar kelime raporu isteğe bağlı: 400 (ör. yalnız Search Match) kampanya rakamlarını düşürmesin
    try { kel = gunSatirlari(await rapor("keywords", a, belirtec, hesap, bas, son, getir), (m) => (m.id ?? m.keywordId) != null ? String(m.id ?? m.keywordId) : null); } catch (e) { kel = []; }
    const is = [db.prepare("DELETE FROM appleads_gun WHERE gun >= ? AND gun <= ?").bind(bas, son), db.prepare("DELETE FROM reklam_kelime WHERE gun >= ? AND gun <= ?").bind(bas, son)];
    for (const x of kamp) is.push(db.prepare("INSERT OR REPLACE INTO appleads_gun (gun, kampanya, ad, harcama, para, gosterim, dokunma, indirme_dokunma, indirme_toplam, zaman) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(x.gun, x.k, String(x.m.name ?? x.m.campaignName ?? "").slice(0, 120), x.harcama, x.para, x.gosterim, x.dokunma, x.indD, x.indT, simdi));
    for (const x of kel) is.push(db.prepare("INSERT OR REPLACE INTO reklam_kelime (gun, kelime, kampanya, metin, eslesme, harcama, para, gosterim, dokunma, indirme_dokunma, indirme_toplam, zaman) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(x.gun, x.k, String(x.m.campaignId ?? ""), String(x.m.text ?? x.m.keyword ?? "").slice(0, 120), String(x.m.matchType ?? "").slice(0, 16), x.harcama, x.para, x.gosterim, x.dokunma, x.indD, x.indT, simdi));
    const kMeta = new Map(); for (const x of kamp) if (!kMeta.has(x.k)) kMeta.set(x.k, x.m);
    for (const [k, m] of kMeta) is.push(db.prepare("INSERT INTO reklam_kampanya (kampanya, ad, ulkeler, durum, zaman) VALUES (?, ?, ?, ?, ?) ON CONFLICT(kampanya) DO UPDATE SET ad = excluded.ad, ulkeler = CASE WHEN excluded.ulkeler <> '' THEN excluded.ulkeler ELSE reklam_kampanya.ulkeler END, durum = CASE WHEN excluded.durum <> '' THEN excluded.durum ELSE reklam_kampanya.durum END, zaman = excluded.zaman")
      .bind(k, String(m.name ?? m.campaignName ?? "").slice(0, 120), kampanyaUlkeleri(m), kampanyaDurumu(m), simdi));
    for (let i = 0; i < is.length; i += 90) await db.batch(is.slice(i, i + 90));
    await db.prepare("UPDATE reklam_durum SET basari = ?, sonuc = 'tamam', satir = ? WHERE ad = 'cek'").bind(simdi, kamp.length + kel.length).run();
    return { ok: true, gunden: bas, gune: son, kampanyaSatir: kamp.length, kelimeSatir: kel.length };
  } catch (e) {
    const kod = e instanceof ReklamHata ? e.kod : e && e.message === "ozel-anahtar-bicim" ? "ozel-anahtar-bicim" : "beklenmeyen";      // ayrıntı / gizli değer yanıta yazılmaz
    await db.prepare("UPDATE reklam_durum SET sonuc = ? WHERE ad = 'cek'").bind(kod.slice(0, 60)).run();
    return { ok: false, hata: kod };
  }
}
/* kilit: deneme zamanı eşikten eskiyse (koşullu UPDATE, tek istek kazanır) şimdiye çekilir → true. D1'de UPDATE tek ifade: iki istek aynı anda kazanamaz. */
async function kilitAl(db, simdi, esikMs) {
  for (const q of SEMA) await db.prepare(q).run();
  await db.prepare("INSERT OR IGNORE INTO reklam_durum (ad) VALUES ('cek')").run();
  const r = await db.prepare("UPDATE reklam_durum SET deneme = ? WHERE ad = 'cek' AND deneme <= ?").bind(simdi, simdi - esikMs).run();
  return !!(r && r.meta && r.meta.changes === 1);
}
/* kendiliğinden: bağlıysa ve son başarılıdan araSaat geçtiyse çek (hata yutulur; durum satırına yazılır) */
export async function reklamBakim(db, env, simdi = Date.now(), getir, A = REKLAM) {
  if (!db || !reklamAyar(env).bagli) return null;
  let d = null; try { d = await db.prepare("SELECT deneme, basari FROM reklam_durum WHERE ad = 'cek'").first(); } catch (e) {}
  if (d && simdi - d.basari < A.araSaat * 3600000) return null;
  if (!(await kilitAl(db, simdi, A.denemeAraDk * 60000))) return null;
  return reklamCek(db, env, simdi, getir, A);
}
/* PANO REKLAM BAĞLANTI 2: panoda "Yenile" (çağıran pano anahtarını doğrular). Son başarılı çekim tazeDk'dan eskiyse ve kilit boşsa çeker.
   → { yapildi:false, neden:'bagli-degil'|'taze'|'suruyor', sonCekim } | { yapildi:true, ok, hata? } */
export async function reklamTazele(db, env, simdi = Date.now(), getir, A = REKLAM) {
  if (!db || !reklamAyar(env).bagli) return { yapildi: false, neden: "bagli-degil" };
  let d = null; try { d = await db.prepare("SELECT basari FROM reklam_durum WHERE ad = 'cek'").first(); } catch (e) {}
  if (d && d.basari && simdi - d.basari < A.tazeDk * 60000) return { yapildi: false, neden: "taze", sonCekim: new Date(d.basari).toISOString() };
  if (!(await kilitAl(db, simdi, A.kilitSn * 1000))) return { yapildi: false, neden: "suruyor" };
  const r = await reklamCek(db, env, simdi, getir, A);
  return { yapildi: true, ok: r.ok, hata: r.ok ? undefined : r.hata };
}
/* yönetici ucu: POST /api/yonetici-reklam-cek */
export async function reklamCekUcu(istek, db, env, simdi, getir) {
  const yon = String(env.YONETICI_ANAHTAR || ""), ver = String((istek.baslik && istek.baslik["x-yonetici-anahtar"]) || "");
  if (String(istek.yontem).toUpperCase() !== "POST") return { durum: 405, govde: { ok: false, hata: "yontem", mesaj: "Yalnız POST." } };
  if (yon.length < 24) return { durum: 503, govde: { ok: false, hata: "kapali", mesaj: "Yönetici ucu kapalı." } };
  let f = ver.length === yon.length ? 0 : 1; for (let i = 0; i < Math.min(ver.length, yon.length); i++) f |= ver.charCodeAt(i) ^ yon.charCodeAt(i);
  if (f) return { durum: 403, govde: { ok: false, hata: "yetki", mesaj: "Yetkisiz." } };
  if (!db) return { durum: 503, govde: { ok: false, hata: "depo", mesaj: "D1 bağlaması gerekir." } };
  const r = await reklamCek(db, env, simdi, getir);
  return { durum: r.ok ? 200 : r.hata === "bagli-degil" ? 503 : 502, govde: r };
}

/* ───────── pano (YALNIZ SELECT) ───────── */
const yoksa = async (db, sql, ...d) => { try { return (await db.prepare(sql).bind(...d).all()).results; } catch (e) { if (/no such table/i.test(String(e && e.message))) return null; throw e; } };
const yuv = (x) => Math.round(x * 100) / 100;
const cpi = (h, i) => (i > 0 ? yuv(h / i) : null);
export async function reklamOku(db, s, ayar, simdi) {
  const r = ayar.reklam || { bagli: false, eksik: REKLAM_ORTAM };
  const aralik = s.aralik === undefined || s.aralik === "" ? 7 : Number(s.aralik);
  if (aralik !== 7 && aralik !== 30) return { durum: 400, govde: { ok: false, hata: "aralik", mesaj: "aralik: 7 | 30" } };
  // PANO REKLAM KIRILIM 1: kartın kendi tarihi (gunden / gune, YYYY-AA-GG, en çok 92 gün); verilirse aralik yerine
  const gunMu = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || "") && !isNaN(Date.parse(v + "T00:00:00Z"));
  const ozel = s.gunden !== undefined || s.gune !== undefined;
  if (ozel && !(gunMu(s.gunden) && gunMu(s.gune) && s.gunden <= s.gune && Date.parse(s.gune) - Date.parse(s.gunden) <= 91 * 86400000)) return { durum: 400, govde: { ok: false, hata: "aralik", mesaj: "gunden / gune: YYYY-AA-GG" } };
  if (!r.bagli) return { durum: 200, govde: { ok: true, bagli: false, eksik: r.eksik, mesaj: "Apple Ads bağlı değil." } };
  if (!db) return { durum: 200, govde: { ok: true, bagli: true, veri: false, mesaj: "D1 bağlaması yok." } };
  const durum = await yoksa(db, "SELECT deneme, basari, sonuc, satir FROM reklam_durum WHERE ad = 'cek'");
  if (durum === null) return { durum: 200, govde: { ok: true, bagli: true, veri: false, mesaj: "Henüz çekim yapılmadı." } };
  const d = durum[0] || null, son = ozel ? s.gune : new Date(simdi).toISOString().slice(0, 10), bas = ozel ? s.gunden : new Date(simdi - (aralik - 1) * 86400000).toISOString().slice(0, 10);
  const gun = await db.prepare("SELECT gun, SUM(harcama) AS h, MAX(para) AS p, SUM(gosterim) AS g, SUM(dokunma) AS t, SUM(indirme_dokunma) AS id, SUM(indirme_toplam) AS it FROM appleads_gun WHERE gun >= ? AND gun <= ? GROUP BY gun ORDER BY gun DESC").bind(bas, son).all();
  const kamp = await db.prepare("SELECT kampanya, MAX(ad) AS ad, SUM(harcama) AS h, MAX(para) AS p, SUM(gosterim) AS g, SUM(dokunma) AS t, SUM(indirme_dokunma) AS id, SUM(indirme_toplam) AS it FROM appleads_gun WHERE gun >= ? AND gun <= ? GROUP BY kampanya ORDER BY h DESC").bind(bas, son).all();
  const kel = await db.prepare("SELECT kelime, MAX(metin) AS metin, MAX(eslesme) AS es, MAX(kampanya) AS kampanya, SUM(harcama) AS h, MAX(para) AS p, SUM(gosterim) AS g, SUM(dokunma) AS t, SUM(indirme_dokunma) AS id, SUM(indirme_toplam) AS it FROM reklam_kelime WHERE gun >= ? AND gun <= ? GROUP BY kelime ORDER BY h DESC, g DESC LIMIT ?").bind(bas, son, REKLAM.kelimeEnCok).all();
  const kAd = new Map(kamp.results.map((x) => [x.kampanya, x.ad]));
  const olc = (x) => ({ harcama: yuv(x.h || 0), para: x.p || "", gosterim: x.g || 0, dokunma: x.t || 0, indirme: x.it || 0, indirmeDokunma: x.id || 0, indirmeBasi: cpi(x.h || 0, x.it || 0), dokunmaOran: x.g ? yuv((100 * (x.t || 0)) / x.g) : null });
  const top = gun.results.reduce((t, x) => ({ h: t.h + (x.h || 0), p: t.p || x.p, g: t.g + (x.g || 0), t: t.t + (x.t || 0), id: t.id + (x.id || 0), it: t.it + (x.it || 0) }), { h: 0, p: "", g: 0, t: 0, id: 0, it: 0 });
  return { durum: 200, govde: { ok: true, bagli: true, veri: !!(d && d.basari), aralik, gunden: bas, gune: son, saatDilimi: "Apple Ads hesap saat dilimi (ORTZ)",
    sonCekim: d && d.basari ? new Date(d.basari).toISOString() : null, sonDeneme: d && d.deneme ? new Date(d.deneme).toISOString() : null, sonSonuc: d ? d.sonuc : "",
    toplam: olc(top), gunler: gun.results.map((x) => ({ gun: x.gun, ...olc(x) })), kampanyalar: kamp.results.map((x) => ({ kampanya: x.kampanya, ad: x.ad, ...olc(x) })),
    kelimeler: kel.results.map((x) => ({ metin: x.metin, eslesme: x.es, kampanya: kAd.get(x.kampanya) || x.kampanya, kampanyaId: x.kampanya, ...olc(x) })),
    anlam: { indirme: "totalInstalls (dokunma + görüntüleme sonrası)", indirmeDokunma: "tapInstalls", indirmeBasi: "harcama / indirme" } } };
}
