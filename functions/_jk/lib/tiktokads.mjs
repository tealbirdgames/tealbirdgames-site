// KNOCK SHOT — TIKTOK ADS (PANO REKLAM BAĞLANTI 2). TikTok API for Business (Marketing API) v1.3, yalnız "Reporting" izni.
//
// ORTAM (Cloudflare sırları; hiçbiri yoksa pano "bağlı değil" der, çekim hiç denenmez, hiçbir şey bozulmaz):
//   TIKTOK_APP_ID          geliştirici uygulaması ("Tealbird Pano") kimliği — gizli değil
//   TIKTOK_SECRET          GİZLİ: uygulama sırrı (jeton alma + D1'deki jetonun şifre anahtarı bundan türetilir)
//   TIKTOK_ADVERTISER_ID   reklam hesabı (Tealbird Games1209: 7717231902515625991) — verilmezse yetkide dönen tek hesap kullanılır
//   TIKTOK_ACCESS_TOKEN    GİZLİ, isteğe bağlı: elle konan erişim jetonu (arac/tiktok_jeton.mjs). Varsa D1'deki jetonun önüne geçer.
//   TIKTOK_PARA            isteğe bağlı, varsayılan TRY (reklam hesabının para birimi; rapor tutarları bu birimde)
//   TIKTOK_YONLENDIRME     isteğe bağlı, varsayılan https://knockshot.tealbirdgames.com/pano/ (uygulamada kayıtlı yönlendirme adresiyle BİREBİR aynı olmalı)
//
// YETKİ AKIŞI: panoda "TikTok'a bağla" → business-api.tiktok.com/portal/auth?app_id&state&redirect_uri → Onur "izin ver" →
//   tarayıcı /pano/?auth_code=…&code=…&state=… adresine döner → pano (site/pano/tiktok.js) kodu adres çubuğundan siler, state'i denetler,
//   POST /api/pano-tiktok?islem=yetki (YÖNETİCİ anahtarı) → sunucu POST /open_api/v1.3/oauth2/access_token/ {app_id, secret, auth_code}
//   → jeton D1'e ŞİFRELİ yazılır (tiktok_jeton; AES-GCM-256, anahtar = HKDF-SHA256(TIKTOK_SECRET)). Jeton hiçbir yanıtta / günlükte yer almaz.
//   Neden D1 (şifreli) ve sır değil: Pages sırrı ancak yeni dağıtımla etkinleşir; D1'deki kayıt hemen çalışır. D1 dökümü tek başına jetonu vermez
//   (TIKTOK_SECRET olmadan çözülemez); satır adı şifrede ek veri (AAD) olarak bağlıdır.
// JETON SÜRESİ: TikTok Marketing API reklamveren jetonu belgede "uzun süreli" (süresiz, iptal edilene kadar) diye geçer; yanıt yine de
//   refresh_token + süre alanları getirirse saklanır ve bitişe 1 saatten az kala POST /oauth2/refresh_token/ ile yenilenir (bu uç ve alan adları
//   resmi portalda doğrulanamadı → RAPOR.md "doğrulanamayanlar"). Jeton geçersizse (40100–40199 kodları) pano "yeniden yetkilendir" der.
// ÇEKİM: son 14 gün, her çekimde yeniden yazılır. (1) BASIC rapor: kampanya × gün (ad, harcama, gösterim, tık, dönüşüm, kurulum[app_install]);
//   kurulum ölçütü kabul edilmezse ölçütsüz yeniden istenir → kurulum boş ("ölçülemiyor"). (2) AUDIENCE rapor: kampanya × gün × ülke (country_code).
//   Ülke raporu alınamazsa günlük veri yine yazılır, ülke "bilinmiyor" kalır. Kendiliğinden 3 saatte bir; panoda "Yenile" 1 saatten eskiyse hemen.
//   Yalnız GET /report/integrated/get/ (okuma). Kampanya yönetimi / yazma çağrısı YOK. Oyuncu verisi TikTok'a GİTMEZ.

export const TIKTOK = {
  taban: "https://business-api.tiktok.com/open_api/v1.3",
  yetkiSayfa: "https://business-api.tiktok.com/portal/auth",
  yonlendirme: "https://knockshot.tealbirdgames.com/pano/",
  cekimGun: 14,
  sayfa: 1000,                 // page_size (TikTok üst sınırı 1000)
  sayfaEnCok: 20,              // sonsuz döngü koruması
  araSaat: 1,                  // kendiliğinden çekim: son başarılıdan bu kadar saat sonra
  denemeAraDk: 30,             // başarısız denemeden sonra bekleme (kendiliğinden)
  tazeDk: 10,                  // panoda "Yenile": son başarılı bundan eskiyse hemen
  kilitSn: 180,                // eşzamanlı çift çekim kilidi
  yenileOnceSn: 3600,          // süreli jeton: bitişe bu kadar kala yenile
  tuz: "knockshot-pano-tiktok-jeton",
  bilgi: "v1"
};
export const TIKTOK_PANO_YOLU = "/api/pano-tiktok";
export const TIKTOK_UYGULAMA = ["TIKTOK_APP_ID", "TIKTOK_SECRET"];

export const TIKTOK_SEMA = [
  "CREATE TABLE IF NOT EXISTS tiktok_gun (gun TEXT NOT NULL, kampanya TEXT NOT NULL, ad TEXT NOT NULL DEFAULT '', harcama REAL NOT NULL DEFAULT 0, para TEXT NOT NULL DEFAULT '', gosterim INTEGER NOT NULL DEFAULT 0, tiklama INTEGER NOT NULL DEFAULT 0, donusum INTEGER NOT NULL DEFAULT 0, kurulum INTEGER, zaman INTEGER NOT NULL, PRIMARY KEY (gun, kampanya)) WITHOUT ROWID",
  "CREATE TABLE IF NOT EXISTS tiktok_ulke (gun TEXT NOT NULL, kampanya TEXT NOT NULL, ulke TEXT NOT NULL, harcama REAL NOT NULL DEFAULT 0, gosterim INTEGER NOT NULL DEFAULT 0, tiklama INTEGER NOT NULL DEFAULT 0, donusum INTEGER NOT NULL DEFAULT 0, zaman INTEGER NOT NULL, PRIMARY KEY (gun, kampanya, ulke)) WITHOUT ROWID",
  "CREATE TABLE IF NOT EXISTS tiktok_durum (ad TEXT PRIMARY KEY, deneme INTEGER NOT NULL DEFAULT 0, basari INTEGER NOT NULL DEFAULT 0, sonuc TEXT NOT NULL DEFAULT '', satir INTEGER NOT NULL DEFAULT 0, ilk TEXT NOT NULL DEFAULT '')",      // ilk: başarılı çekimlerin kapsadığı en eski gün (karne kapsamı; harcamasız günler de kapsanır)
  // PANO REKLAM KIRILIM 1: reklam (video) düzeyi, reklam grubuyla; kurulum NULL = ölçülmedi
  "CREATE TABLE IF NOT EXISTS tiktok_reklam (gun TEXT NOT NULL, reklam TEXT NOT NULL, kampanya TEXT NOT NULL, grup TEXT NOT NULL DEFAULT '', grup_ad TEXT NOT NULL DEFAULT '', ad TEXT NOT NULL DEFAULT '', harcama REAL NOT NULL DEFAULT 0, gosterim INTEGER NOT NULL DEFAULT 0, tiklama INTEGER NOT NULL DEFAULT 0, donusum INTEGER NOT NULL DEFAULT 0, kurulum INTEGER, zaman INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (gun, reklam)) WITHOUT ROWID",
  // jeton ŞİFRELİ (AES-GCM); düz metin jeton hiçbir sütunda yok
  "CREATE TABLE IF NOT EXISTS tiktok_jeton (ad TEXT PRIMARY KEY, reklam_hesabi TEXT NOT NULL DEFAULT '', iv TEXT NOT NULL, sifreli TEXT NOT NULL, yenile_iv TEXT NOT NULL DEFAULT '', yenile_sifreli TEXT NOT NULL DEFAULT '', bitis INTEGER NOT NULL DEFAULT 0, yenile_bitis INTEGER NOT NULL DEFAULT 0, kapsam TEXT NOT NULL DEFAULT '', zaman INTEGER NOT NULL)"
];

export class TikTokHata extends Error { constructor(kod) { super(kod); this.kod = kod; } }

/* ───────── ayar ───────── */
const str = (v) => String(v ?? "").trim();
export function tiktokAyar(env) {
  const e = env || {};
  const appId = str(e.TIKTOK_APP_ID), sir = String(e.TIKTOK_SECRET ?? ""), envJeton = str(e.TIKTOK_ACCESS_TOKEN);
  const eksik = TIKTOK_UYGULAMA.filter((k) => !str(e[k]));
  return { uygulama: eksik.length === 0, eksik, appId, sir, envJeton, hesap: str(e.TIKTOK_ADVERTISER_ID), para: str(e.TIKTOK_PARA).toUpperCase() || "TRY",
    yonlendirme: str(e.TIKTOK_YONLENDIRME) || TIKTOK.yonlendirme, tanimli: eksik.length === 0 || !!envJeton };
}
export const maskele = (h) => (h ? "…" + String(h).slice(-4) : "");

/* ───────── şifreleme (Web Crypto: Workers + Node) ───────── */
const metin = (s) => new TextEncoder().encode(s);
const b64 = (u8) => { let s = ""; for (const b of u8) s += String.fromCharCode(b); return btoa(s); };
const b64Coz = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function sifreAnahtari(sir) {
  const ham = await crypto.subtle.importKey("raw", metin(sir), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: metin(TIKTOK.tuz), info: metin(TIKTOK.bilgi) }, ham, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function sifrele(sir, duz, ek) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: metin(ek) }, await sifreAnahtari(sir), metin(duz));
  return { iv: b64(iv), sifreli: b64(new Uint8Array(c)) };
}
export async function coz(sir, iv, sifreli, ek) {
  const d = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64Coz(iv), additionalData: metin(ek) }, await sifreAnahtari(sir), b64Coz(sifreli));
  return new TextDecoder().decode(d);
}

/* ───────── TikTok yanıtı ───────── */
async function jsonAl(r, yer) {
  if (!r || !r.ok) throw new TikTokHata(yer + "-http-" + (r ? r.status : 0));
  let j; try { j = await r.json(); } catch (e) { throw new TikTokHata(yer + "-json"); }
  const k = Number(j && j.code);
  if (k !== 0) throw new TikTokHata(k >= 40100 && k < 40200 ? "jeton-gecersiz" : "tiktok-" + (Number.isFinite(k) ? k : "?"));
  return j.data || {};
}
const post = (getir, yol, govde) => getir(TIKTOK.taban + yol, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(govde) });

/* ───────── jeton: yaz / oku / yenile ───────── */
async function semaKur(db) { for (const q of TIKTOK_SEMA) await db.prepare(q).run(); }
async function jetonYaz(db, a, d, hesap, simdi) {
  const sn = (v) => (Number(v) > 0 ? simdi + Number(v) * 1000 : 0);
  const e = await sifrele(a.sir, d.access_token, "tiktok_jeton|erisim");
  const y = typeof d.refresh_token === "string" && d.refresh_token ? await sifrele(a.sir, d.refresh_token, "tiktok_jeton|yenile") : { iv: "", sifreli: "" };
  const kapsam = Array.isArray(d.scope) ? d.scope.map(String).join(",").slice(0, 200) : "";
  await db.prepare("INSERT OR REPLACE INTO tiktok_jeton (ad, reklam_hesabi, iv, sifreli, yenile_iv, yenile_sifreli, bitis, yenile_bitis, kapsam, zaman) VALUES ('erisim', ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(hesap, e.iv, e.sifreli, y.iv, y.sifreli, sn(d.access_token_expire_in ?? d.expires_in), sn(d.refresh_token_expire_in ?? d.refresh_expires_in), kapsam, simdi).run();
}
/* → { jeton, hesap, kaynak:'ortam'|'d1' } | null. Hata: TikTokHata('jeton-cozulemedi' | 'jeton-suresi-doldu' | …) */
export async function jetonAl(db, env, simdi = Date.now(), getir = (u, o) => fetch(u, o)) {
  const a = tiktokAyar(env);
  if (a.envJeton) return a.hesap ? { jeton: a.envJeton, hesap: a.hesap, kaynak: "ortam" } : null;
  if (!a.uygulama || !db) return null;
  let r = null; try { r = await db.prepare("SELECT * FROM tiktok_jeton WHERE ad = 'erisim'").first(); } catch (e) { if (!/no such table/i.test(String(e && e.message))) throw e; }
  if (!r) return null;
  const hesap = a.hesap || r.reklam_hesabi; if (!hesap) return null;
  let jeton; try { jeton = await coz(a.sir, r.iv, r.sifreli, "tiktok_jeton|erisim"); } catch (e) { throw new TikTokHata("jeton-cozulemedi"); }
  if (r.bitis && r.bitis - simdi < TIKTOK.yenileOnceSn * 1000) {
    if (!r.yenile_sifreli || (r.yenile_bitis && r.yenile_bitis <= simdi)) { if (r.bitis <= simdi) throw new TikTokHata("jeton-suresi-doldu"); }
    else {      // DOĞRULANAMADI (resmi portal okunamadı): süreli jeton gelirse yenileme
      const yen = await coz(a.sir, r.yenile_iv, r.yenile_sifreli, "tiktok_jeton|yenile");
      const d = await jsonAl(await post(getir, "/oauth2/refresh_token/", { app_id: a.appId, secret: a.sir, refresh_token: yen, grant_type: "refresh_token" }), "yenile");
      if (typeof d.access_token !== "string" || !d.access_token) throw new TikTokHata("jeton-yok");
      await jetonYaz(db, a, { refresh_token: yen, ...d }, r.reklam_hesabi, simdi);
      jeton = d.access_token;
    }
  }
  return { jeton, hesap, kaynak: "d1" };
}
/* auth_code → erişim jetonu (yalnız yönetici ucu çağırır). → { ok, reklamHesabi (maskeli), kapsam } ; hata: TikTokHata */
export async function tiktokYetki(db, env, authCode, simdi = Date.now(), getir = (u, o) => fetch(u, o)) {
  const a = tiktokAyar(env);
  if (!a.uygulama) throw new TikTokHata("uygulama-yok");
  const kod = str(authCode);
  if (!/^[A-Za-z0-9._~\-]{8,512}$/.test(kod)) throw new TikTokHata("kod-bicim");
  const d = await jsonAl(await post(getir, "/oauth2/access_token/", { app_id: a.appId, secret: a.sir, auth_code: kod }), "yetki");
  if (typeof d.access_token !== "string" || !d.access_token) throw new TikTokHata("jeton-yok");
  const hesaplar = (Array.isArray(d.advertiser_ids) ? d.advertiser_ids : []).map(String);
  if (a.hesap && hesaplar.length && !hesaplar.includes(a.hesap)) throw new TikTokHata("reklam-hesabi-yetkisiz");
  const hesap = a.hesap || (hesaplar.length === 1 ? hesaplar[0] : "");
  if (!hesap) throw new TikTokHata(hesaplar.length ? "reklam-hesabi-sec" : "reklam-hesabi-yok");
  await semaKur(db);
  await jetonYaz(db, a, d, hesap, simdi);
  return { ok: true, reklamHesabi: maskele(hesap), hesapSayisi: hesaplar.length, kapsam: Array.isArray(d.scope) ? d.scope.length : 0 };
}
export async function tiktokBirak(db) {
  try { await db.prepare("DELETE FROM tiktok_jeton WHERE ad = 'erisim'").run(); } catch (e) { if (!/no such table/i.test(String(e && e.message))) throw e; }
  return { ok: true };
}

/* ───────── yalnız Knock Shot kampanyaları ───────── */
// Hesap ortak (Jetfold vb. başka oyunların kampanyaları da var). Panoya yalnız adı "Knock Shot"/"KS" ile başlayan
// ya da aşağıda kimliği yazılı kampanyalar girer; gerisi çekimde de okumada da atlanır.
export const KS_TIKTOK_KAMPANYA = new Set(["1884111727834257"]);      // 09.12 İngilizce ülkeler (otomatik adlı)
export const bizimMi = (ad, id) => KS_TIKTOK_KAMPANYA.has(String(id ?? "")) || (/^\s*(knock\s*shot|ks)\b/i.test(String(ad ?? "")) && !/jetfold/i.test(String(ad ?? "")));

/* ───────── rapor ───────── */
const sayi = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const gunAl = (v) => { const g = String(v ?? "").slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(g) ? g : null; };
const ulkeAl = (v) => { const k = str(v).toUpperCase(); return k === "UK" ? "GB" : /^[A-Z]{2}$/.test(k) ? k : ""; };
async function rapor(getir, j, hesap, tur, boyut, olcut, bas, son, duzey = "AUCTION_CAMPAIGN") {
  const l = [];
  for (let p = 1; p <= TIKTOK.sayfaEnCok; p++) {
    const q = new URLSearchParams({ advertiser_id: hesap, report_type: tur, data_level: duzey, dimensions: JSON.stringify(boyut), metrics: JSON.stringify(olcut),
      start_date: bas, end_date: son, page: String(p), page_size: String(TIKTOK.sayfa) });
    const d = await jsonAl(await getir(TIKTOK.taban + "/report/integrated/get/?" + q, { headers: { "Access-Token": j } }), "rapor-" + tur.toLowerCase());
    const sat = Array.isArray(d.list) ? d.list : []; l.push(...sat);
    const top = Number(d.page_info && d.page_info.total_page) || 1;
    if (!sat.length || p >= top) break;
  }
  return l;
}
export const OLCUT_TEMEL = ["campaign_name", "spend", "impressions", "clicks", "conversion"];
export const OLCUT_KURULUM = "app_install";
export const OLCUT_SKAN = "skan_conversion";      // PANO TAM 1: Apple'ın (SKAdNetwork) bildirdiği iPhone kurulumu; TikTok ekranında "Conversions (SKAN)"
const skanli = (ad) => /iphone|ios/i.test(String(ad ?? "")) && !/t[iı]klama/i.test(String(ad ?? ""));
// aynı kişi iki yoldan da bildirilebilir → toplanmaz, büyük olan alınır
const kurulumAl = (m, var_) => { const a = var_ && m[OLCUT_KURULUM] !== undefined && m[OLCUT_KURULUM] !== null && m[OLCUT_KURULUM] !== "" ? sayi(m[OLCUT_KURULUM]) : null; const s = skanli(m.campaign_name) ? sayi(m[OLCUT_SKAN]) : 0; return s > 0 ? Math.max(a || 0, s) : a; };
export const OLCUT_ULKE = ["spend", "impressions", "clicks", "conversion"];
export const OLCUT_REKLAM = ["ad_name", "adgroup_id", "adgroup_name", "campaign_id", "campaign_name", "spend", "impressions", "clicks", "conversion"];      // PANO REKLAM KIRILIM 1

/* çekim: son 14 gün (Apple iPhone kurulumunu günler sonra bildirir). → { ok, gunden, gune, gunSatir, ulkeSatir, kurulum:bool, ulke:bool } | { ok:false, hata } */
export async function tiktokCek(db, env, simdi = Date.now(), getir = (u, o) => fetch(u, o), A = TIKTOK) {
  const a = tiktokAyar(env); if (!a.tanimli) return { ok: false, hata: "bagli-degil" };
  await semaKur(db);
  await db.prepare("INSERT OR IGNORE INTO tiktok_durum (ad) VALUES ('cek')").run();
  await db.prepare("UPDATE tiktok_durum SET deneme = ? WHERE ad = 'cek'").bind(simdi).run();
  const son = new Date(simdi).toISOString().slice(0, 10), bas = new Date(simdi - (A.cekimGun - 1) * 86400000).toISOString().slice(0, 10);
  try {
    const j = await jetonAl(db, env, simdi, getir);
    if (!j) throw new TikTokHata("yetki-bekliyor");
    let temel, kurulumVar = true, skanVar = true;
    const olcutHata = (e) => e instanceof TikTokHata && /^tiktok-/.test(e.kod);
    try {
      try { temel = await rapor(getir, j.jeton, j.hesap, "BASIC", ["campaign_id", "stat_time_day"], [...OLCUT_TEMEL, OLCUT_KURULUM, OLCUT_SKAN], bas, son); }
      catch (e) { if (!olcutHata(e)) throw e; skanVar = false;      // SKAN ölçütü kabul edilmedi → onsuz
        temel = await rapor(getir, j.jeton, j.hesap, "BASIC", ["campaign_id", "stat_time_day"], [...OLCUT_TEMEL, OLCUT_KURULUM], bas, son); } }
    catch (e) { if (!(e instanceof TikTokHata) || !/^tiktok-/.test(e.kod)) throw e; kurulumVar = false;      // kurulum ölçütü kabul edilmedi → ölçütsüz
      temel = await rapor(getir, j.jeton, j.hesap, "BASIC", ["campaign_id", "stat_time_day"], OLCUT_TEMEL, bas, son); }
    let ulke = [], ulkeVar = true;
    try { ulke = await rapor(getir, j.jeton, j.hesap, "AUDIENCE", ["campaign_id", "stat_time_day", "country_code"], OLCUT_ULKE, bas, son); }
    catch (e) { if (e instanceof TikTokHata && e.kod === "jeton-gecersiz") throw e; ulkeVar = false; }
    const gunler = [], ulkeler = [], bizim = new Set();
    for (const x of temel) { const d = x.dimensions || {}, m = x.metrics || {}, g = gunAl(d.stat_time_day), k = str(d.campaign_id); if (!g || !k || !bizimMi(m.campaign_name, k)) continue;
      bizim.add(k);
      gunler.push([g, k, str(m.campaign_name).slice(0, 120), sayi(m.spend), a.para, sayi(m.impressions), sayi(m.clicks), sayi(m.conversion), kurulumAl(m, kurulumVar)]); }
    const ub = new Map();
    for (const x of ulke) { const d = x.dimensions || {}, m = x.metrics || {}, g = gunAl(d.stat_time_day), k = str(d.campaign_id); if (!g || !k || !bizim.has(k)) continue;
      const u = ulkeAl(d.country_code) || "?", an = g + "|" + k + "|" + u, o = ub.get(an) || [g, k, u, 0, 0, 0, 0];
      o[3] += sayi(m.spend); o[4] += sayi(m.impressions); o[5] += sayi(m.clicks); o[6] += sayi(m.conversion); ub.set(an, o); }
    ulkeler.push(...ub.values());
    // PANO REKLAM KIRILIM 1: reklam düzeyi (isteğe bağlı: alınamazsa kampanya / ülke satırları yine yazılır, eski reklam satırları silinmez)
    let rek = [], rekVar = true, rekKur = kurulumVar;
    try { rek = await rapor(getir, j.jeton, j.hesap, "BASIC", ["ad_id", "stat_time_day"], [...OLCUT_REKLAM, ...(kurulumVar ? [OLCUT_KURULUM] : []), ...(kurulumVar && skanVar ? [OLCUT_SKAN] : [])], bas, son, "AUCTION_AD"); }
    catch (e) { if (e instanceof TikTokHata && e.kod === "jeton-gecersiz") throw e;
      try { rek = await rapor(getir, j.jeton, j.hesap, "BASIC", ["ad_id", "stat_time_day"], OLCUT_REKLAM, bas, son, "AUCTION_AD"); rekKur = false; } catch (e2) { if (e2 instanceof TikTokHata && e2.kod === "jeton-gecersiz") throw e2; rekVar = false; } }
    const reklamlar = [];
    for (const x of rek) { const d = x.dimensions || {}, m = x.metrics || {}, g = gunAl(d.stat_time_day), r = str(d.ad_id), k = str(m.campaign_id); if (!g || !r || !k || !bizimMi(m.campaign_name, k)) continue;
      reklamlar.push([g, r, k, str(m.adgroup_id).slice(0, 40), str(m.adgroup_name).slice(0, 120), str(m.ad_name).slice(0, 160), sayi(m.spend), sayi(m.impressions), sayi(m.clicks), sayi(m.conversion),
        kurulumAl(m, rekKur)]); }
    const is = [db.prepare("DELETE FROM tiktok_gun WHERE gun >= ? AND gun <= ?").bind(bas, son)];
    if (ulkeVar) is.push(db.prepare("DELETE FROM tiktok_ulke WHERE gun >= ? AND gun <= ?").bind(bas, son));
    if (rekVar) is.push(db.prepare("DELETE FROM tiktok_reklam WHERE gun >= ? AND gun <= ?").bind(bas, son));
    for (const x of reklamlar) is.push(db.prepare("INSERT OR REPLACE INTO tiktok_reklam (gun, reklam, kampanya, grup, grup_ad, ad, harcama, gosterim, tiklama, donusum, kurulum, zaman) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(...x, simdi));
    for (const x of gunler) is.push(db.prepare("INSERT OR REPLACE INTO tiktok_gun (gun, kampanya, ad, harcama, para, gosterim, tiklama, donusum, kurulum, zaman) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(...x, simdi));
    for (const x of ulkeler) is.push(db.prepare("INSERT OR REPLACE INTO tiktok_ulke (gun, kampanya, ulke, harcama, gosterim, tiklama, donusum, zaman) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(...x, simdi));
    for (let i = 0; i < is.length; i += 90) await db.batch(is.slice(i, i + 90));
    await db.prepare("UPDATE tiktok_durum SET basari = ?, sonuc = ?, satir = ?, ilk = CASE WHEN ilk = '' OR ilk > ? THEN ? ELSE ilk END WHERE ad = 'cek'").bind(simdi, ulkeVar ? "tamam" : "tamam-ulkesiz", gunler.length + ulkeler.length, bas, bas).run();
    return { ok: true, gunden: bas, gune: son, gunSatir: gunler.length, ulkeSatir: ulkeler.length, reklamSatir: reklamlar.length, kurulum: kurulumVar, skan: skanVar, ulke: ulkeVar, reklam: rekVar };
  } catch (e) {
    const kod = e instanceof TikTokHata ? e.kod : "beklenmeyen";      // ayrıntı / jeton yanıta yazılmaz
    await db.prepare("UPDATE tiktok_durum SET sonuc = ? WHERE ad = 'cek'").bind(String(kod).slice(0, 60)).run();
    return { ok: false, hata: kod };
  }
}
async function kilitAl(db, simdi, esikMs) {
  await semaKur(db);
  await db.prepare("INSERT OR IGNORE INTO tiktok_durum (ad) VALUES ('cek')").run();
  const r = await db.prepare("UPDATE tiktok_durum SET deneme = ? WHERE ad = 'cek' AND deneme <= ?").bind(simdi, simdi - esikMs).run();
  return !!(r && r.meta && r.meta.changes === 1);
}
async function durumOku(db) { try { return await db.prepare("SELECT deneme, basari, sonuc, satir, ilk FROM tiktok_durum WHERE ad = 'cek'").first(); } catch (e) { return null; } }
async function jetonVarMi(db, env) { const a = tiktokAyar(env); if (a.envJeton) return !!a.hesap; if (!a.uygulama || !db) return false;
  try { const r = await db.prepare("SELECT reklam_hesabi FROM tiktok_jeton WHERE ad = 'erisim'").first(); return !!(r && (a.hesap || r.reklam_hesabi)); } catch (e) { return false; } }
/* kendiliğinden (oyun trafiği): bağlıysa ve son başarılıdan araSaat geçtiyse */
export async function tiktokBakim(db, env, simdi = Date.now(), getir, A = TIKTOK) {
  if (!db || !tiktokAyar(env).tanimli || !(await jetonVarMi(db, env))) return null;
  const d = await durumOku(db);
  if (d && simdi - d.basari < A.araSaat * 3600000) return null;
  if (!(await kilitAl(db, simdi, A.denemeAraDk * 60000))) return null;
  return tiktokCek(db, env, simdi, getir, A);
}
/* panoda "Yenile" (çağıran pano anahtarını doğrular) */
export async function tiktokTazele(db, env, simdi = Date.now(), getir, A = TIKTOK) {
  if (!db || !tiktokAyar(env).tanimli || !(await jetonVarMi(db, env))) return { yapildi: false, neden: "bagli-degil" };
  const d = await durumOku(db);
  if (d && d.basari && simdi - d.basari < A.tazeDk * 60000) return { yapildi: false, neden: "taze", sonCekim: new Date(d.basari).toISOString() };
  if (!(await kilitAl(db, simdi, A.kilitSn * 1000))) return { yapildi: false, neden: "suruyor" };
  const r = await tiktokCek(db, env, simdi, getir, A);
  return { yapildi: true, ok: r.ok, hata: r.ok ? undefined : r.hata };
}

/* ───────── pano okuma (YALNIZ SELECT) ───────── */
const tumu = async (db, sql, ...d) => { try { return (await db.prepare(sql).bind(...d).all()).results; } catch (e) { if (/no such table/i.test(String(e && e.message))) return null; throw e; } };
const yuv = (x) => Math.round(x * 100) / 100;
/* durum: 'bagli-degil' (uygulama bilgisi yok) | 'yetki-bekliyor' (uygulama var, jeton yok) | 'bagli' */
export async function tiktokDurum(db, env) {
  const a = tiktokAyar(env);
  if (!a.tanimli) return { durum: "bagli-degil", eksik: a.eksik };
  return { durum: (await jetonVarMi(db, env)) ? "bagli" : "yetki-bekliyor", eksik: [], kaynak: a.envJeton ? "ortam" : "d1" };
}
/* kampanya durumu: Reporting izni kampanya durumunu vermez → son 2 kapsanan günde harcama varsa "açık" */
function kampanyaDurum(gunler, sonGun) {
  const esik = new Date(Date.parse(sonGun + "T12:00:00Z") - 86400000).toISOString().slice(0, 10), m = new Map();
  for (const x of gunler) { const o = m.get(x.kampanya) || { kampanya: x.kampanya, ad: "", durum: "durdu" }; if (x.ad) o.ad = x.ad; if (x.gun >= esik && x.harcama > 0) o.durum = "acik"; m.set(x.kampanya, o); }
  return [...m.values()];
}
/* karne + kart için ham veri: aralık [lo, hi]. → { bagli, durum, veri, sonCekim, sonSonuc, kapsam, kurulumOlcum, para, kampanyalar, gunler, ulkeler } */
export async function tiktokVeri(db, env, aralik) {
  const t = await tiktokDurum(db, env), a = tiktokAyar(env);
  const temel = { bagli: t.durum === "bagli", durum: t.durum, eksik: t.eksik };
  if (t.durum !== "bagli" || !db) return { ...temel, veri: false };
  const d = await durumOku(db);
  if (!d || !d.basari) return { ...temel, veri: false, sonSonuc: d ? d.sonuc : "", sonDeneme: d && d.deneme ? new Date(d.deneme).toISOString() : null };
  const adlar = (await tumu(db, "SELECT kampanya, ad FROM tiktok_gun GROUP BY kampanya")) || [], bizim = new Set(adlar.filter((x) => bizimMi(x.ad, x.kampanya)).map((x) => x.kampanya));
  const olc = ((await tumu(db, "SELECT kampanya, SUM(kurulum) AS k FROM tiktok_gun GROUP BY kampanya")) || []).filter((x) => bizim.has(x.kampanya));
  const gunler = ((await tumu(db, "SELECT gun, kampanya, ad, harcama, para, gosterim, tiklama, donusum, kurulum FROM tiktok_gun WHERE gun >= ? AND gun <= ? ORDER BY gun", aralik.baslangic, aralik.bitis)) || []).filter((x) => bizim.has(x.kampanya));
  const ulkeler = ((await tumu(db, "SELECT gun, kampanya, ulke, harcama, gosterim, tiklama, donusum FROM tiktok_ulke WHERE gun >= ? AND gun <= ? ORDER BY gun", aralik.baslangic, aralik.bitis)) || []).filter((x) => bizim.has(x.kampanya));
  const sonGun = new Date(d.basari).toISOString().slice(0, 10);
  // PANO REKLAM KIRILIM 1: reklam başına toplam (tablo yoksa null → kart "sonraki çekimde")
  const rek = await tumu(db, "SELECT reklam, kampanya, MAX(grup) AS grup, MAX(grup_ad) AS grupAd, MAX(ad) AS ad, SUM(harcama) AS harcama, SUM(gosterim) AS gosterim, SUM(tiklama) AS tiklama, SUM(donusum) AS donusum, SUM(kurulum) AS kurulum, COUNT(kurulum) AS kurOlc FROM tiktok_reklam WHERE gun >= ? AND gun <= ? GROUP BY reklam, kampanya ORDER BY SUM(harcama) DESC", aralik.baslangic, aralik.bitis);
  const reklamlar = rek === null ? null : rek.filter((x) => bizim.has(x.kampanya)).map(({ kurOlc, ...x }) => ({ ...x, harcama: yuv(x.harcama), kurulum: kurOlc ? x.kurulum : null }));
  const tum = ((await tumu(db, "SELECT gun, kampanya, ad, harcama FROM tiktok_gun WHERE gun >= ?", new Date(d.basari - 7 * 86400000).toISOString().slice(0, 10))) || []).filter((x) => bizim.has(x.kampanya));
  return { ...temel, veri: true, sonCekim: new Date(d.basari).toISOString(), sonDeneme: d.deneme ? new Date(d.deneme).toISOString() : null, sonSonuc: d.sonuc,
    kapsam: d.ilk ? { bas: d.ilk, bit: sonGun } : null,      // API bu günleri kapsıyor (harcamasız günler dahil) → karnede elle TikTok kaydı sayılmaz
    kurulumOlcum: olc.some((x) => Number(x.k) > 0),      // hiç kurulum gelmediyse (SDK / ölçüm yok) "ölçülemiyor": 0 kişi diye yazılmaz
    para: a.para, kampanyalar: kampanyaDurum(tum, sonGun),
    gunler: gunler.map((x) => ({ ...x, harcama: yuv(x.harcama) })), ulkeler: ulkeler.map((x) => ({ ...x, harcama: yuv(x.harcama) })), reklamlar };
}
/* karne için satırlar: kampanya × gün × ülke. Ülke raporu varsa harcama/tık ülke satırından (kesin), kurulum tıklama oranıyla (≈) dağıtılır. */
export function tiktokKarneSatirlari(v) {
  if (!v || !v.veri) return [];
  const u = new Map(); for (const x of v.ulkeler) { const k = x.gun + "|" + x.kampanya; if (!u.has(k)) u.set(k, []); u.get(k).push(x); }
  const o = [];
  for (const g of v.gunler) {
    const l = u.get(g.gun + "|" + g.kampanya), kur = v.kurulumOlcum && g.kurulum !== null && g.kurulum !== undefined ? Number(g.kurulum) : null;
    if (!l || !l.length) { o.push({ gun: g.gun, kampanya: g.kampanya, ad: g.ad, ulke: "", harcama: g.harcama, para: g.para || v.para, tiklama: g.tiklama, kurulum: kur, bolundu: false }); continue; }
    const tt = l.reduce((t, x) => t + (x.tiklama || 0), 0);
    for (const x of l) o.push({ gun: g.gun, kampanya: g.kampanya, ad: g.ad, ulke: x.ulke === "?" ? "" : x.ulke, harcama: x.harcama, para: g.para || v.para, tiklama: x.tiklama,
      kurulum: kur === null ? null : tt > 0 ? (kur * (x.tiklama || 0)) / tt : kur / l.length, bolundu: kur !== null && l.length > 1 });
  }
  return o;
}
