// PANO NEREDEN GELDİ 1 — Gelir sekmesindeki "Nereden geldiler?" kartının sunucu tarafı.
// Soru: insanlar oyunu nereden bulup indirdi? Oyuna SDK eklenmez; yalnız mağazaların kendi verisi kullanılır.
//
// iPHONE — App Store Connect Analytics Reports API (belgeler: developer.apple.com/documentation/appstoreconnectapi/downloading-analytics-reports,
//   /documentation/analytics-reports/app-download, /data-completeness-corrections, /privacy):
//   GET /v1/apps/{id}/analyticsReportRequests?filter[accessType]=ONGOING → yoksa POST /v1/analyticsReportRequests (ONGOING)
//   → GET /v1/analyticsReportRequests/{id}/reports?filter[category]=COMMERCE ("App Downloads Standard" + "App Downloads Detailed")
//   → GET /v1/analyticsReports/{id}/instances?filter[granularity]=DAILY → GET /v1/analyticsReportInstances/{id}/segments → gzip TSV.
//   ROL: istek açmak (POST) yalnız ADMIN anahtarıyla olur; "Sales and Reports" anahtarı yalnız okur (Apple belgesindeki rol tablosu).
//     Panodaki ASC anahtarı Sales and Reports ise POST 403 verir → kart "Apple izni bekleniyor" der; istek bir kez Admin anahtarla açılınca
//     (araclar/asc_analitik_istek.mjs) okuma bu anahtarla sürer.
//   Standard rapor: kaynak türü (arama / gezinme / uygulama / web / bilinmiyor), bütün kullanıcılar. Detailed rapor: hangi uygulama/site
//   (Source Info) ve kampanya (Campaign = bağlantıdaki ct); 5'ten az kişili satırlar yok, sayılar ±2 oynar. Detailed'da görünmeyen kısım
//   "Başka bir uygulama" / "Web" satırında kalır. Yalnız "First-time Download" sayılır (yeniden indirme ve güncelleme sayılmaz).
//   Aynı gün için en yeni processingDate'in satırları geçerlidir (eskilerle toplanmaz; Apple kuralı).
// ANDROID — Play Console toplu raporu (GCS kovası, servis hesabı lib/gelir_play.mjs ile aynı):
//   stats/store_performance/store_performance_<paket>_<yyyyMM>_traffic_source.csv  (Traffic source, UTM source, UTM campaign, Store listing acquisitions)
//   stats/installs/installs_<paket>_<yyyyMM>_country.csv                            (günlük toplam kurulum; kırılımda görünmeyen kısım "Bilinmiyor")
//   Play Developer Reporting API'de edinme kaynağı yok (yalnız vitals).
// YAZMA yalnız pano_kaynak_* tabloları (bu dosyanın SEMA'sı); okuma ucu yalnız SELECT. Gizli değer yanıta yazılmaz.
import { ascJwt } from "./gelir_asc.mjs";
import { playOptions, playToken, playInstalls, playKayitlar } from "./gelir_play.mjs";
import { kaydir } from "./gelir_ortak.mjs";
import { ILK_GUN } from "./gelir_aralik.mjs";

export const KAYNAK = {
  ascTaban: "https://api.appstoreconnect.apple.com/v1",
  gcsTaban: "https://storage.googleapis.com/storage/v1/b",
  uygulama: "JETFOLD-APP-STORE-NO",      // App Store uygulama numarası (functions/git yönlendirmesindeki idJETFOLD-APP-STORE-NO); env.ASC_UYGULAMA_ID ile değişir
  iosAraSaat: 3,               // son başarılı çekimden bu kadar saat sonra yeniden sor
  androidAraSaat: 12,
  denemeAraDk: 20,             // başarısız denemeden sonra bekle
  zorlaAraSn: 120,             // "Yenile" düğmesi en sık
  ornekEnCok: 8,               // bir çekimde en çok bu kadar Apple rapor örneği (alt istek bütçesi)
  dosyaEnCok: 6,               // bir çekimde en çok bu kadar Play dosyası
  gecmisGun: 120,              // daha eski örnek/ay alınmaz
  segmentEnCok: 32 * 1024 * 1024,
  satirEnCok: 50000
};
export const KAYNAK_ASC_ORTAM = ["ASC_ISSUER", "ASC_ANAHTAR_ID", "ASC_P8"];
export const KAYNAK_PLAY_ORTAM = ["PLAY_SERVIS_JSON", "PLAY_RAPOR_KOVASI", "PLAY_PAKET"];
export const SEMA = [
  // bir satır = bir rapor parçasının (Apple örneği / Play ay dosyası) bir gün + kaynak + kampanya + ülke toplamı
  "CREATE TABLE IF NOT EXISTS pano_kaynak_satir (platform TEXT NOT NULL, rapor TEXT NOT NULL, kimlik TEXT NOT NULL, islem TEXT NOT NULL, gun TEXT NOT NULL, tur TEXT NOT NULL DEFAULT '', bilgi TEXT NOT NULL DEFAULT '', kampanya TEXT NOT NULL DEFAULT '', ulke TEXT NOT NULL DEFAULT '', adet INTEGER NOT NULL DEFAULT 0)",
  "CREATE INDEX IF NOT EXISTS pano_kaynak_satir_gun ON pano_kaynak_satir (platform, rapor, gun, islem)",
  "CREATE INDEX IF NOT EXISTS pano_kaynak_satir_kimlik ON pano_kaynak_satir (kimlik)",
  "CREATE TABLE IF NOT EXISTS pano_kaynak_islenen (kimlik TEXT PRIMARY KEY, platform TEXT NOT NULL, rapor TEXT NOT NULL, islem TEXT NOT NULL, satir INTEGER NOT NULL DEFAULT 0, zaman INTEGER NOT NULL) WITHOUT ROWID",
  "CREATE TABLE IF NOT EXISTS pano_kaynak_durum (ad TEXT PRIMARY KEY, deneme INTEGER NOT NULL DEFAULT 0, basari INTEGER NOT NULL DEFAULT 0, durum TEXT NOT NULL DEFAULT '', sonuc TEXT NOT NULL DEFAULT '', bilgi TEXT NOT NULL DEFAULT '{}') WITHOUT ROWID"
];

/* ───────── kartın satırları (sıra = ekrandaki sıra) ───────── */
export const SATIRLAR = [
  ["meta", "Instagram / Facebook", "Instagram ya da Facebook’tan gelip indirenler: reklam da olabilir, paylaşım da."],
  ["tiktok", "TikTok", "TikTok’tan gelip indirenler: reklam da olabilir, video da."],
  ["google", "Google reklamı / YouTube", "Google reklamından ya da YouTube’daki bir bağlantıdan gelip indirenler."],
  ["apple", "Apple Ads", "App Store’daki Apple reklamına dokunup indirenler. Mağaza bunları ayrı saymaz, “Mağazada arama” satırının içindedir."],
  ["arama", "Mağazada arama", "App Store ya da Google Play’de arayıp bulanlar (Apple Ads’ten gelenler dahil)."],
  ["gezinme", "Mağazada gezinirken", "Mağazanın ana sayfasında, listelerde ya da önerilerde görüp indirenler."],
  ["web", "Web sitesi / bağlantı", "Bir web sitesindeki ya da tarayıcıda açılan bir bağlantıdan gelenler."],
  ["uygulama", "Başka bir uygulama", "Başka bir uygulamadaki bağlantıdan gelenler. Az kişi geldiyse Apple hangi uygulama olduğunu göstermez."],
  ["bilinmiyor", "Bilinmiyor", "Mağaza kaynağını vermiyor (hediye kartı, kurum, başka cihazdan kurulum, kısa süreli kayıt)."]
];

/* ───────── sınıflandırma (mağaza metni → satır) ───────── */
const TARAYICI = /chrome|crios|firefox|fxios|\bedge\b|edgios|opera|duckduckgo|brave|samsung ?internet|safari|webkit|ecosia|yandex browser|vivaldi/i;
const META = /instagram|facebook|messenger|threads|whatsapp|burbn|\bfb\b|\bfbclid\b|^fb[_-]|^ig[_-]?|^ig$|^meta([_-]|$)|meta ?ads/i;
const TIKTOK = /tik ?tok|musical\.?ly|zhiliaoapp|ss\.iphone\.ugc|bytedance|^tt([_-]|$)/i;
const GOOGLE = /youtube|youtu\.be|google|gmail|admob|doubleclick|googleads|googleadservices|googlesyndication|^gads?([_-]|$)|^yt([_-]|$)/i;
/* uygulama ya da site adı / paket kimliği / alan adı / utm_source → meta | tiktok | google | web | null(bilinmiyor) */
export function bilgiSinif(x, varsayilan) {
  const s = String(x || "").trim();
  if (!s) return varsayilan;
  if (TIKTOK.test(s)) return "tiktok";
  if (META.test(s)) return "meta";
  if (TARAYICI.test(s)) return "web";      // Chrome vb.: Apple tarayıcıdan gelen tıklamayı "uygulama" sayar → web
  if (GOOGLE.test(s)) return "google";
  return varsayilan;
}
const ka = (s) => String(s || "").trim().toLowerCase();
/* Apple Source Type → { satir } ya da bölünecek grup ("uygulama" / "web") */
export function iosTur(t) {
  const s = ka(t);
  if (s === "app store search") return "arama";
  if (s === "app store browse" || s === "notification") return "gezinme";
  if (s === "app referrer" || s === "app clip") return "uygulama";
  if (s === "web referrer") return "web";
  return "bilinmiyor";      // Unavailable, Institutional purchase, boş
}
/* Play Traffic source → satır (Third-party referrals: UTM source'a göre) */
export function androidTur(t, utm) {
  const s = ka(t);
  if (s === "google play search") return "arama";
  if (s === "google play explore") return "gezinme";
  if (s === "third-party referrals") return bilgiSinif(utm, "web");
  return "bilinmiyor";      // "Other" (eşik altı) ve bilinmeyen
}

/* toplanmış kayıtlar → kartın satırları. Girdi: { iosStd:[{tur,adet}], iosDet:[{tur,bilgi,kampanya,adet}], android:[{tur,bilgi,kampanya,adet}], androidToplam:number|null } */
export function siniflandir({ iosStd = [], iosDet = [], android = [], androidToplam = null } = {}) {
  const ios = {}, and = {}, ek = (o, k, n) => { o[k] = (o[k] || 0) + n; };
  // iPhone: Standard → tür toplamları; Detailed → "uygulama" ve "web" gruplarını uygulama/site adına göre böl
  const grup = { uygulama: 0, web: 0 };
  for (const r of iosStd) { const k = iosTur(r.tur); if (k in grup) grup[k] += r.adet; else ek(ios, k, r.adet); }
  const bolunen = { uygulama: 0, web: 0 };
  for (const r of iosDet) {
    const g = iosTur(r.tur); if (!(g in grup)) continue;
    const k = bilgiSinif(r.bilgi, g);
    if (k === g) continue;      // tanınmayan uygulama/site: grubun kalanında kalır
    ek(ios, k, r.adet); bolunen[g] += r.adet;
  }
  let ayrilmaFazla = false;
  for (const g of Object.keys(grup)) {
    const kalan = grup[g] - bolunen[g];
    if (kalan < 0) ayrilmaFazla = true;      // Detailed gürültüsü (±2) Standard'ı aşabilir: kalan 0 sayılır
    if (kalan > 0) ek(ios, g, kalan);
  }
  // Android: kaynak dosyası; kurulum toplamından kalan "Bilinmiyor"
  let andKaynak = 0;
  for (const r of android) { ek(and, androidTur(r.tur, r.bilgi), r.adet); andKaynak += r.adet; }
  let androidKalan = 0;
  if (Number.isFinite(androidToplam) && androidToplam > andKaynak) { androidKalan = androidToplam - andKaynak; ek(and, "bilinmiyor", androidKalan); }

  const iosVar = iosStd.length > 0, andVar = android.length > 0 || Number.isFinite(androidToplam);
  const satirlar = SATIRLAR.map(([id, ad, aciklama]) => {
    const i = id === "apple" ? null : iosVar ? ios[id] || 0 : null, a = id === "apple" ? null : andVar ? and[id] || 0 : null;
    return { id, ad, aciklama, ios: i, android: a, toplam: i === null && a === null ? null : (i || 0) + (a || 0) };
  });
  const genel = satirlar.reduce((t, s) => t + (s.toplam || 0), 0);
  for (const s of satirlar) s.pay = genel > 0 && s.toplam !== null ? s.toplam / genel : null;

  // kampanya alt kırılımı: iPhone ct (Detailed Campaign) + Android utm_campaign, aynı adlar birleşir
  const km = new Map(), kek = (ad, alan, n) => { const k = String(ad).trim(); if (!k) return; const v = km.get(k.toLowerCase()) || { ad: k, ios: 0, android: 0 }; v[alan] += n; km.set(k.toLowerCase(), v); };
  for (const r of iosDet) if (r.kampanya) kek(r.kampanya, "ios", r.adet);
  for (const r of android) if (r.kampanya && ka(r.kampanya) !== "other") kek(r.kampanya, "android", r.adet);
  const kampanyalar = [...km.values()].map((k) => ({ ...k, toplam: k.ios + k.android })).sort((a, b) => b.toplam - a.toplam || a.ad.localeCompare(b.ad)).slice(0, 100);
  return { satirlar, genel, kampanyalar, ayrilmaFazla, androidKalan };
}

/* ───────── yardımcılar ───────── */
class KaynakHata extends Error { constructor(kod) { super(kod); this.kod = kod; } }
const tabloYok = (e) => /no such table/i.test(String(e && e.message));
async function hepsi(db, sql, ...d) { try { return (await db.prepare(sql).bind(...d).all()).results; } catch (e) { if (tabloYok(e)) return null; throw e; } }
const gunMu = (g) => typeof g === "string" && /^\d{4}-\d{2}-\d{2}$/.test(g) && Number.isFinite(Date.parse(g + "T12:00:00Z")) && kaydir(g, 0) === g;
const utcGun = (ms) => new Date(ms).toISOString().slice(0, 10);
export const ascAyar = (env) => { const e = env || {}, eksik = KAYNAK_ASC_ORTAM.filter((a) => !String(e[a] || "").trim()); return { bagli: !eksik.length, eksik, uygulama: /^\d{5,15}$/.test(String(e.ASC_UYGULAMA_ID || "")) ? String(e.ASC_UYGULAMA_ID) : KAYNAK.uygulama }; };
export const playAyar = (env) => { const e = env || {}, eksik = KAYNAK_PLAY_ORTAM.filter((a) => !String(e[a] || "").trim()); return { bagli: !eksik.length, eksik }; };

async function govdeOku(r, enCok) {
  const uz = Number(r.headers.get("content-length") || 0);
  if (uz > enCok) { await r.body?.cancel(); throw new KaynakHata("dosya-buyuk"); }
  const b = new Uint8Array(await r.arrayBuffer());
  if (b.length > enCok) throw new KaynakHata("dosya-buyuk");
  return b;
}
async function gzipAc(b) {
  if (b[0] !== 31 || b[1] !== 139) return b;
  const s = new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"));
  const r = new Uint8Array(await new Response(s).arrayBuffer());
  if (r.length > KAYNAK.segmentEnCok * 4) throw new KaynakHata("dosya-buyuk");
  return r;
}
const temizHucre = (h) => { const t = String(h ?? "").trim(); return t.length > 1 && t[0] === '"' && t[t.length - 1] === '"' ? t.slice(1, -1).replace(/""/g, '"') : t; };

/* Apple TSV (App Downloads Standard/Detailed) → toplanmış satırlar [{gun,tur,bilgi,kampanya,ulke,adet}] */
export function ascIndirmeTsv(metin, uygulama) {
  const satirlar = metin.replace(/^﻿/, "").split(/\r?\n/).filter((x) => x.trim());
  if (!satirlar.length) return [];
  const bas = satirlar.shift().split("\t").map((x) => temizHucre(x).toLowerCase());
  const i = (ad) => bas.indexOf(ad), iGun = i("date"), iTip = i("download type"), iTur = i("source type"), iBilgi = i("source info"), iKamp = i("campaign"), iUlke = i("territory"), iSay = i("counts"), iApp = i("app apple identifier");
  if (iGun < 0 || iTip < 0 || iTur < 0 || iSay < 0) throw new KaynakHata("rapor-bicimi");
  const m = new Map();
  for (const l of satirlar) {
    const c = l.split("\t").map(temizHucre);
    if (c.length < bas.length - 1) throw new KaynakHata("rapor-satir");
    if (iApp >= 0 && c[iApp] && uygulama && c[iApp] !== String(uygulama)) continue;
    if (!/^first[- ]time/i.test(c[iTip] || "")) continue;      // yalnız ilk indirme
    const gun = c[iGun], n = Number(String(c[iSay]).replace(/,/g, ""));
    if (!gunMu(gun) || !Number.isFinite(n) || !Number.isInteger(n)) throw new KaynakHata("rapor-deger");
    const s = { gun, tur: (c[iTur] || "").slice(0, 60), bilgi: iBilgi >= 0 ? (c[iBilgi] || "").slice(0, 120) : "", kampanya: iKamp >= 0 ? (c[iKamp] || "").slice(0, 120) : "", ulke: iUlke >= 0 ? (c[iUlke] || "").slice(0, 60) : "" };
    if (/^(null|none|n\/a|-)$/i.test(s.bilgi)) s.bilgi = "";
    if (/^(null|none|n\/a|-)$/i.test(s.kampanya)) s.kampanya = "";
    const k = JSON.stringify([s.gun, s.tur, s.bilgi, s.kampanya, s.ulke]), v = m.get(k);
    if (v) v.adet += n; else { if (m.size >= KAYNAK.satirEnCok) throw new KaynakHata("satir-siniri"); m.set(k, { ...s, adet: n }); }
  }
  return [...m.values()];
}

/* Play traffic_source CSV → [{gun,tur,bilgi,kampanya,ulke:'',adet}] */
export function playKaynakCsv(bytes, paket) {
  const m = new Map();
  for (const [gun, app, tur, utm, kamp, edinme] of playKayitlar(bytes, ["Date", "Package name", "Traffic source", "UTM source", "UTM campaign", "Store listing acquisitions"])) {
    if (app !== paket) continue;
    const n = Number(String(edinme).replace(/,/g, ""));
    if (!gunMu(gun) || !Number.isInteger(n) || n < 0) throw new KaynakHata("play-kaynak-csv");
    const s = { gun, tur: tur.slice(0, 60), bilgi: utm.slice(0, 120), kampanya: kamp.slice(0, 120), ulke: "" };
    const k = JSON.stringify([s.gun, s.tur, s.bilgi, s.kampanya]), v = m.get(k);
    if (v) v.adet += n; else m.set(k, { ...s, adet: n });
  }
  return [...m.values()];
}

/* ───────── D1 yazma ───────── */
async function parcaYaz(db, { platform, rapor, kimlik, islem }, satirlar, simdi) {
  const yaz = [db.prepare("DELETE FROM pano_kaynak_satir WHERE kimlik = ?").bind(kimlik)];
  for (let i = 0; i < satirlar.length; i += 500) {
    yaz.push(db.prepare("INSERT INTO pano_kaynak_satir (platform, rapor, kimlik, islem, gun, tur, bilgi, kampanya, ulke, adet) SELECT ?, ?, ?, ?, json_extract(value,'$.gun'), json_extract(value,'$.tur'), json_extract(value,'$.bilgi'), json_extract(value,'$.kampanya'), json_extract(value,'$.ulke'), json_extract(value,'$.adet') FROM json_each(?)")
      .bind(platform, rapor, kimlik, islem, JSON.stringify(satirlar.slice(i, i + 500))));
  }
  yaz.push(db.prepare("INSERT INTO pano_kaynak_islenen (kimlik, platform, rapor, islem, satir, zaman) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(kimlik) DO UPDATE SET islem = excluded.islem, satir = excluded.satir, zaman = excluded.zaman")
    .bind(kimlik, platform, rapor, islem, satirlar.length, simdi));
  await db.batch(yaz);
}
async function durumOku(db, ad) { const r = await hepsi(db, "SELECT * FROM pano_kaynak_durum WHERE ad = ?", ad); return r && r[0] ? { ...r[0], bilgi: JSON.parse(r[0].bilgi || "{}") } : null; }
/* sırayı al: ara süresi dolmadıysa null (başka istek çekiyor ya da yakında çekildi) */
async function sira(db, ad, araMs, simdi, zorla) {
  const kosul = zorla ? "pano_kaynak_durum.deneme <= ?" : "pano_kaynak_durum.deneme <= ? AND pano_kaynak_durum.basari <= ?";
  const bag = zorla ? [simdi - KAYNAK.zorlaAraSn * 1000] : [simdi - KAYNAK.denemeAraDk * 60000, simdi - araMs];
  const r = await db.prepare("INSERT INTO pano_kaynak_durum (ad, deneme) VALUES (?, ?) ON CONFLICT(ad) DO UPDATE SET deneme = excluded.deneme WHERE " + kosul + " RETURNING ad").bind(ad, simdi, ...bag).first();
  return !!r;
}
async function durumYaz(db, ad, { durum, sonuc = "", bilgi = {}, basari = false }, simdi) {
  await db.prepare("INSERT INTO pano_kaynak_durum (ad, deneme, basari, durum, sonuc, bilgi) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(ad) DO UPDATE SET durum = excluded.durum, sonuc = excluded.sonuc, bilgi = excluded.bilgi" + (basari ? ", basari = excluded.basari" : ""))
    .bind(ad, simdi, basari ? simdi : 0, durum, String(sonuc).slice(0, 80), JSON.stringify(bilgi)).run();
}
const hataKodu = (e) => { const m = String((e && e.kod) || (e && e.message) || "hata"); return /^[a-z0-9-]{1,60}$/.test(m) ? m : "hata"; };

/* ───────── iPhone çekimi ───────── */
async function asc(getir, jwt, yol, init = {}) {
  return getir(KAYNAK.ascTaban + yol, { ...init, redirect: "manual", signal: AbortSignal.timeout(25000),
    headers: { Authorization: "Bearer " + jwt, Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}) } });
}
async function ascJson(r, kod) { if (!r.ok) { await r.body?.cancel(); throw new KaynakHata(kod + "-" + r.status); } try { return await r.json(); } catch { throw new KaynakHata(kod + "-json"); } }
const sonrakiYol = (j) => { const n = j && j.links && j.links.next; if (!n) return null; const u = new URL(n); return u.origin === new URL(KAYNAK.ascTaban).origin ? u.pathname.replace(/^\/v1/, "") + u.search : null; };

/* ONGOING isteği bul ya da aç → { id } | { izinYok:true } */
async function iosIstek(getir, jwt, app) {
  for (let deneme = 0; deneme < 2; deneme++) {
    const r = await asc(getir, jwt, "/apps/" + app + "/analyticsReportRequests?filter[accessType]=ONGOING&fields[analyticsReportRequests]=accessType,stoppedDueToInactivity&limit=50");
    if (r.status === 401 || r.status === 403) { await r.body?.cancel(); return { okumaIzniYok: true }; }
    const j = await ascJson(r, "asc-istek-liste");
    const canli = (j.data || []).find((x) => x && x.attributes && x.attributes.accessType === "ONGOING" && !x.attributes.stoppedDueToInactivity);
    if (canli) return { id: String(canli.id), durduVar: false };
    const durdu = (j.data || []).some((x) => x && x.attributes && x.attributes.stoppedDueToInactivity);
    const p = await asc(getir, jwt, "/analyticsReportRequests", { method: "POST", body: JSON.stringify({ data: { type: "analyticsReportRequests", attributes: { accessType: "ONGOING" }, relationships: { app: { data: { type: "apps", id: app } } } } }) });
    if (p.status === 401 || p.status === 403) { await p.body?.cancel(); return { izinYok: true, durduVar: durdu }; }
    if (p.status === 409) { await p.body?.cancel(); continue; }      // aynı anda başka istek açtı: yeniden listele
    const pj = await ascJson(p, "asc-istek-ac");
    return { id: String(pj.data && pj.data.id), yeni: true };
  }
  throw new KaynakHata("asc-istek-cakisma");
}

async function iosRaporlar(getir, jwt, istek) {
  const j = await ascJson(await asc(getir, jwt, "/analyticsReportRequests/" + encodeURIComponent(istek) + "/reports?filter[category]=COMMERCE&fields[analyticsReports]=name,category&limit=200"), "asc-rapor");
  const o = {};
  for (const x of j.data || []) {
    const ad = String((x.attributes && x.attributes.name) || "");
    if (!/download/i.test(ad) || /pre-?order|install/i.test(ad)) continue;      // "App Downloads Standard/Detailed" (ön sipariş / kurulum raporu değil)
    if (/standard$/i.test(ad)) o.std = String(x.id); else if (/detailed$/i.test(ad)) o.det = String(x.id);
  }
  return o;
}
async function iosOrnekler(getir, jwt, rapor) {
  const o = []; let yol = "/analyticsReports/" + encodeURIComponent(rapor) + "/instances?filter[granularity]=DAILY&fields[analyticsReportInstances]=granularity,processingDate&limit=200";
  for (let s = 0; yol && s < 3; s++) {
    const j = await ascJson(await asc(getir, jwt, yol), "asc-ornek");
    for (const x of j.data || []) { const g = x.attributes && x.attributes.processingDate; if (gunMu(g)) o.push({ id: String(x.id), islem: g }); }
    yol = sonrakiYol(j);
  }
  return o;
}
async function iosOrnekOku(getir, jwt, ornek, app) {
  const j = await ascJson(await asc(getir, jwt, "/analyticsReportInstances/" + encodeURIComponent(ornek) + "/segments?fields[analyticsReportSegments]=checksum,sizeInBytes,url&limit=50"), "asc-parca");
  const m = new Map();
  for (const x of j.data || []) {
    const a = x.attributes || {}, url = String(a.url || "");
    if (!/^https:\/\//.test(url)) throw new KaynakHata("asc-parca-url");
    const r = await getir(url, { redirect: "follow", signal: AbortSignal.timeout(25000) });      // imzalı adres: yetki başlığı gönderilmez
    if (!r.ok) { await r.body?.cancel(); throw new KaynakHata("asc-indir-" + r.status); }
    const ham = await govdeOku(r, KAYNAK.segmentEnCok);
    if (Number.isFinite(Number(a.sizeInBytes)) && Number(a.sizeInBytes) > 0 && Number(a.sizeInBytes) !== ham.length) throw new KaynakHata("asc-parca-boyut");
    for (const s of ascIndirmeTsv(new TextDecoder().decode(await gzipAc(ham)), app)) {
      const k = JSON.stringify([s.gun, s.tur, s.bilgi, s.kampanya, s.ulke]), v = m.get(k);
      if (v) v.adet += s.adet; else m.set(k, s);
    }
  }
  return [...m.values()];
}

export async function iosCek(db, env, { simdi = Date.now(), getir = fetch } = {}) {
  const ay = ascAyar(env), onceki = (await durumOku(db, "ios")) || { bilgi: {} }, bilgi = { ...onceki.bilgi };
  if (!ay.bagli) { await durumYaz(db, "ios", { durum: "bagli-degil", bilgi }, simdi); return; }
  const jwt = await ascJwt(env, simdi);
  const istek = await iosIstek(getir, jwt, ay.uygulama);
  if (istek.okumaIzniYok) { await durumYaz(db, "ios", { durum: "okuma-izni-yok", bilgi, basari: true }, simdi); return; }      // kesin yanıt: 3 saatte bir yeniden sorulur
  if (istek.izinYok) { await durumYaz(db, "ios", { durum: "izin-yok", sonuc: istek.durduVar ? "istek-durdu" : "", bilgi, basari: true }, simdi); return; }
  if (bilgi.istek !== istek.id) { bilgi.istek = istek.id; bilgi.istekGunu = utcGun(simdi); }
  const rap = await iosRaporlar(getir, jwt, istek.id);
  bilgi.raporlar = { std: !!rap.std, det: !!rap.det };
  if (!rap.std && !rap.det) { await durumYaz(db, "ios", { durum: "bekleniyor", bilgi, basari: true }, simdi); return; }
  const sinir = kaydir(utcGun(simdi), -KAYNAK.gecmisGun);
  const islenen = new Set(((await hepsi(db, "SELECT kimlik FROM pano_kaynak_islenen WHERE platform = 'ios'")) || []).map((x) => x.kimlik));
  const is = [];
  for (const tur of ["std", "det"]) if (rap[tur]) for (const o of await iosOrnekler(getir, jwt, rap[tur])) if (o.islem >= sinir && !islenen.has("ios:" + o.id)) is.push({ ...o, rapor: tur });
  is.sort((a, b) => (a.islem < b.islem ? 1 : a.islem > b.islem ? -1 : a.rapor.localeCompare(b.rapor)));      // en yeni önce: güncel gün hemen gelsin
  const bu = is.slice(0, KAYNAK.ornekEnCok);
  for (const o of bu) await parcaYaz(db, { platform: "ios", rapor: o.rapor, kimlik: "ios:" + o.id, islem: o.islem }, await iosOrnekOku(getir, jwt, o.id, ay.uygulama), simdi);
  bilgi.kalan = is.length - bu.length;
  const veri = await hepsi(db, "SELECT COUNT(*) AS n FROM pano_kaynak_islenen WHERE platform = 'ios'");
  await durumYaz(db, "ios", { durum: veri && veri[0] && veri[0].n ? "hazir" : "bekleniyor", bilgi, basari: true }, simdi);
}

/* ───────── Android çekimi ───────── */
async function gcsDosya(getir, token, kova, ad) {
  const r = await getir(KAYNAK.gcsTaban + "/" + encodeURIComponent(kova) + "/o/" + encodeURIComponent(ad) + "?alt=media", { headers: { Authorization: "Bearer " + token }, redirect: "manual", signal: AbortSignal.timeout(25000) });
  if (r.status === 404) { await r.body?.cancel(); return null; }
  if (!r.ok) { await r.body?.cancel(); throw new KaynakHata("play-gcs-" + r.status); }
  return govdeOku(r, KAYNAK.segmentEnCok);
}
const ayKodu = (g) => g.slice(0, 7).replace("-", "");
export async function androidCek(db, env, { simdi = Date.now(), getir = fetch } = {}) {
  const ay = playAyar(env), onceki = (await durumOku(db, "android")) || { bilgi: {} }, bilgi = { ...onceki.bilgi };
  if (!ay.bagli) { await durumYaz(db, "android", { durum: "bagli-degil", bilgi }, simdi); return; }
  const { bucket, packageName } = playOptions(env), bugun = utcGun(simdi);
  const aylar = []; const ilk = [kaydir(bugun, -KAYNAK.gecmisGun), ILK_GUN].sort()[1];      // oyunun ilk gününden önceki aylar istenmez
  for (let g = bugun; g >= ilk.slice(0, 8) + "01"; g = kaydir(g.slice(0, 8) + "01", -1)) aylar.push(ayKodu(g));
  const islenen = new Map(((await hepsi(db, "SELECT kimlik, zaman FROM pano_kaynak_islenen WHERE platform = 'android'")) || []).map((x) => [x.kimlik, x.zaman]));
  const guncelAy = new Set([ayKodu(bugun), ayKodu(kaydir(bugun.slice(0, 8) + "01", -1))]);      // bu ay + geçen ay her çekimde yenilenir (Google sonradan ekler)
  let token = null, indirilen = 0, kaynakVar = false, eksikAy = [];
  for (const ym of aylar) for (const [tur, dosya] of [["play-kaynak", `stats/store_performance/store_performance_${packageName}_${ym}_traffic_source.csv`], ["play-kurulum", `stats/installs/installs_${packageName}_${ym}_country.csv`]]) {
    const kimlik = "and:" + tur + ":" + ym;
    if (islenen.has(kimlik) && !guncelAy.has(ym)) { if (tur === "play-kaynak") kaynakVar = true; continue; }
    if (indirilen >= KAYNAK.dosyaEnCok) continue;
    token = token || await playToken(env.PLAY_SERVIS_JSON, getir, simdi);
    const b = await gcsDosya(getir, token, bucket, dosya); indirilen++;
    if (!b) { if (tur === "play-kaynak") eksikAy.push(ym); continue; }
    const satirlar = tur === "play-kaynak" ? playKaynakCsv(b, packageName) : playInstalls(b, packageName).map(([gun, , , , adet]) => ({ gun, tur: "toplam", bilgi: "", kampanya: "", ulke: "", adet }));
    await parcaYaz(db, { platform: "android", rapor: tur, kimlik, islem: ym }, satirlar, simdi);
    if (tur === "play-kaynak") kaynakVar = true;
  }
  bilgi.eksikAy = eksikAy;
  await durumYaz(db, "android", { durum: kaynakVar ? "hazir" : "dosya-yok", bilgi, basari: true }, simdi);
}

/* ───────── güncelle (okuma ucundan; ara süresi dolduysa) ───────── */
export async function kaynakGuncelle(db, env, { simdi = Date.now(), getir = fetch, zorla = false } = {}) {
  for (const q of SEMA) await db.prepare(q).run();
  for (const [ad, cek, saat, ayar] of [["ios", iosCek, KAYNAK.iosAraSaat, ascAyar], ["android", androidCek, KAYNAK.androidAraSaat, playAyar]]) {
    if (!ayar(env).bagli) { await db.prepare("INSERT INTO pano_kaynak_durum (ad, durum) VALUES (?, 'bagli-degil') ON CONFLICT(ad) DO UPDATE SET durum = 'bagli-degil'").bind(ad).run(); continue; }
    if (!(await sira(db, ad, saat * 3600000, simdi, zorla))) continue;
    try { await cek(db, env, { simdi, getir }); }
    catch (e) { const d = await durumOku(db, ad); await durumYaz(db, ad, { durum: "hata", sonuc: hataKodu(e), bilgi: (d && d.bilgi) || {} }, simdi); }
  }
}

/* ───────── okuma: seçili aralığın toplamları ───────── */
export async function kaynakOku(db, env, aralik) {
  const lo = aralik.baslangic, hi = aralik.bitis;
  const enSon = (rapor) => "WITH s AS (SELECT gun, MAX(islem) AS m FROM pano_kaynak_satir WHERE platform = 'ios' AND rapor = '" + rapor + "' AND gun >= ? AND gun <= ? GROUP BY gun) "
    + "SELECT t.tur AS tur, t.bilgi AS bilgi, t.kampanya AS kampanya, SUM(t.adet) AS adet FROM pano_kaynak_satir t JOIN s ON t.gun = s.gun AND t.islem = s.m WHERE t.platform = 'ios' AND t.rapor = '" + rapor + "' GROUP BY t.tur, t.bilgi, t.kampanya";
  const iosStd = (await hepsi(db, enSon("std"), lo, hi)) || [];
  const iosDet = (await hepsi(db, enSon("det"), lo, hi)) || [];
  const android = (await hepsi(db, "SELECT tur, bilgi, kampanya, SUM(adet) AS adet FROM pano_kaynak_satir WHERE platform = 'android' AND rapor = 'play-kaynak' AND gun >= ? AND gun <= ? GROUP BY tur, bilgi, kampanya", lo, hi)) || [];
  const kur = (await hepsi(db, "SELECT SUM(adet) AS n, COUNT(DISTINCT gun) AS g FROM pano_kaynak_satir WHERE platform = 'android' AND rapor = 'play-kurulum' AND gun >= ? AND gun <= ?", lo, hi)) || [];
  const kapsam = async (platform, rapor) => { const r = await hepsi(db, "SELECT MIN(gun) AS ilk, MAX(gun) AS son, COUNT(DISTINCT gun) AS gunSayisi FROM pano_kaynak_satir WHERE platform = ? AND rapor = ? AND gun >= ? AND gun <= ?", platform, rapor, lo, hi); return r && r[0] && r[0].son ? r[0] : null; };
  const genelSon = async (platform, rapor) => { const r = await hepsi(db, "SELECT MAX(gun) AS son FROM pano_kaynak_satir WHERE platform = ? AND rapor = ?", platform, rapor); return (r && r[0] && r[0].son) || null; };
  const sayi = (rows) => rows.map((r) => ({ ...r, adet: Number(r.adet) || 0 }));
  const androidToplam = kur[0] && kur[0].g ? Number(kur[0].n) || 0 : null;
  const s = siniflandir({ iosStd: sayi(iosStd), iosDet: sayi(iosDet), android: sayi(android), androidToplam });
  const durum = async (ad, ayar) => { const d = await durumOku(db, ad); const a = ayar(env); return { durum: !a.bagli ? "bagli-degil" : (d && d.durum) || "bekleniyor", sonuc: (d && d.sonuc) || "", sonDeneme: d && d.deneme ? new Date(d.deneme).toISOString() : null, sonBasari: d && d.basari ? new Date(d.basari).toISOString() : null, bilgi: d ? { istekGunu: d.bilgi.istekGunu || null, kalan: d.bilgi.kalan || 0, raporlar: d.bilgi.raporlar || null, eksikAy: d.bilgi.eksikAy || [] } : {} }; };
  return {
    ios: { ...(await durum("ios", ascAyar)), kapsam: await kapsam("ios", "std"), sonVeriGunu: await genelSon("ios", "std"), detayVar: iosDet.length > 0 },
    android: { ...(await durum("android", playAyar)), kapsam: await kapsam("android", "play-kaynak"), kurulumKapsam: await kapsam("android", "play-kurulum"), sonVeriGunu: await genelSon("android", "play-kaynak") },
    ...s
  };
}
