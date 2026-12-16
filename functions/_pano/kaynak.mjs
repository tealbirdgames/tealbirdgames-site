// JETFOLD PANO — dış kaynaklar (16 Ara 2026; Onur'un Knock Shot panosundaki Reklam / Gelir / Nereden geldiler / Durum ekranlarından).
// Uç: GET /api/pano-jetfold-kaynak?bas=YYYY-AA-GG&son=YYYY-AA-GG[&taze=1|kart]   (x-pano-anahtar = PANO_ANAHTAR). YALNIZ OKUR.
// Anahtarlar Cloudflare Pages gizli değişkenlerinde durur (Cem ya da Onur girer; kodda ve D1'de anahtar yok). Eksik olan kaynak "Bağlı değil" döner.
//   Meta        META_ERISIM_ANAHTARI, META_REKLAM_HESABI (act_…), [META_FILTRE = kampanya adında geçen söz, varsayılan "Jetfold"]
//   TikTok      TIKTOK_ERISIM_ANAHTARI, TIKTOK_REKLAMCI_ID, [TIKTOK_FILTRE, varsayılan "Jetfold"]
//   AdMob       ADMOB_ISTEMCI_ID, ADMOB_ISTEMCI_SIRRI, ADMOB_YENILEME_ANAHTARI, ADMOB_YAYINCI_ID (pub-…), [ADMOB_UYGULAMA_ID ca-app-pub-…~…]
//   App Store   ASC_ANAHTAR_ID, ASC_YAYINCI_ID, ASC_OZEL_ANAHTAR (.p8 içeriği), ASC_SATICI_NO, [ASC_UYGULAMA_ID, varsayılan 6842094546]
//   Google Play GOOGLE_PLAY_HESAP (hizmet hesabı JSON'u), [GOOGLE_PLAY_PAKET, varsayılan com.tealbirdgames.jetfold]
// Sonuç pano_sonuc'ta 3 saat saklanır; "Yenile" 5 dakikadan eskiyse yeniden çeker. Bir kaynağın hatası ötekileri bozmaz.
import { panoYetki } from "./pano.mjs";
import { sakli, saklaAd } from "./sakla.mjs";

export const KAYNAK_YOLU = "/api/pano-jetfold-kaynak";
const KS = { sn: 3 * 3600, tazeSn: 300, kartSn: 60, silGun: 3, silOlasilik: 0.05 };
const BEKLE = 12000, ENCOK_GUN = 31, SATIS_GUN = 14, KAYNAK_GUN = 7;      // Cloudflare: istek başına en çok 50 dış çağrı → mağaza raporları son 14 / 7 günle sınırlı
const trGun = (ms) => new Date(ms + 3 * 3600000).toISOString().slice(0, 10);
const gunKay = (g, n) => new Date(Date.parse(g + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const tarihP = (g) => { const [y, m, d] = g.split("-").map(Number); return { year: y, month: m, day: d }; };
const sayi = (x) => { const n = Number(x); return isFinite(n) ? n : 0; };
const kisa = (e) => String((e && e.message) || e || "hata").slice(0, 200);

async function getir(url, o = {}) {
  const k = new AbortController(), t = setTimeout(() => k.abort(), o.bekle || BEKLE);
  try { return await fetch(url, { ...o, signal: k.signal }); } finally { clearTimeout(t); }
}
async function jsonAl(url, o) {
  const r = await getir(url, o); let j = null; const metin = await r.text();
  try { j = JSON.parse(metin); } catch (e) { /* */ }
  if (!r.ok) throw new Error("HTTP " + r.status + (j && (j.error && (j.error.message || j.error.status) || j.message || (j.errors && j.errors[0] && (j.errors[0].detail || j.errors[0].title))) ? ": " + (j.error && (j.error.message || j.error.status) || j.message || j.errors[0].detail || j.errors[0].title) : ""));
  return j;
}
const b64u = (buf) => { const b = buf instanceof ArrayBuffer ? new Uint8Array(buf) : buf; let s = ""; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const b64uMetin = (s) => b64u(new TextEncoder().encode(s));
function pemIc(pem) { const t = String(pem).replace(/\\n/g, "\n").replace(/-----[^-]+-----/g, "").replace(/\s+/g, ""); const ham = atob(t), u = new Uint8Array(ham.length); for (let i = 0; i < ham.length; i++) u[i] = ham.charCodeAt(i); return u.buffer; }
async function jwt(baslik, govde, pem, alg) {
  const algo = alg === "ES256" ? { name: "ECDSA", namedCurve: "P-256" } : { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  const key = await crypto.subtle.importKey("pkcs8", pemIc(pem), algo, false, ["sign"]);
  const girdi = b64uMetin(JSON.stringify(baslik)) + "." + b64uMetin(JSON.stringify(govde));
  const imza = await crypto.subtle.sign(alg === "ES256" ? { name: "ECDSA", hash: "SHA-256" } : { name: "RSASSA-PKCS1-v1_5" }, key, new TextEncoder().encode(girdi));
  return girdi + "." + b64u(imza);      // ECDSA imzası WebCrypto'da zaten r||s (JWT biçimi)
}
async function gunzipMetin(r) {
  const buf = await r.arrayBuffer(), u = new Uint8Array(buf);
  if (u[0] !== 0x1f || u[1] !== 0x8b) return new TextDecoder().decode(u);
  const ds = new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip")));
  return await ds.text();
}
function tablo(metin) {      // TSV ya da CSV → [{başlık: değer}]
  const sat = metin.split(/\r?\n/).filter((x) => x.trim()); if (!sat.length) return [];
  const ayr = sat[0].includes("\t") ? "\t" : ",";
  const bol = (l) => (ayr === "\t" ? l.split("\t") : l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((x) => x.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"')));
  const bas = bol(sat[0]).map((x) => x.trim());
  return sat.slice(1).map((l) => { const d = bol(l), o = {}; bas.forEach((h, i) => { o[h] = (d[i] || "").trim(); }); return o; });
}
const eksikler = (env, adlar) => adlar.filter((a) => !String(env[a] || "").trim());
const filtreUyar = (ad, f) => !f || String(ad || "").toLocaleLowerCase("tr-TR").includes(f.toLocaleLowerCase("tr-TR"));

/* ───────── Meta (Facebook / Instagram reklamları) ───────── */
async function meta(env, bas, son) {
  const eksik = eksikler(env, ["META_ERISIM_ANAHTARI", "META_REKLAM_HESABI"]); if (eksik.length) return { eksik };
  const hesap = String(env.META_REKLAM_HESABI).trim().replace(/^(?!act_)/, "act_"), f = env.META_FILTRE == null ? "Jetfold" : String(env.META_FILTRE);
  const q = new URLSearchParams({ level: "campaign", fields: "campaign_id,campaign_name,spend,impressions,clicks,inline_link_clicks,actions,account_currency", time_range: JSON.stringify({ since: bas, until: son }), limit: "200" });
  const j = await jsonAl("https://graph.facebook.com/v21.0/" + encodeURIComponent(hesap) + "/insights?" + q, { headers: { authorization: "Bearer " + env.META_ERISIM_ANAHTARI } });
  const kur = (a) => { const m = new Map((a || []).map((x) => [x.action_type, sayi(x.value)])); return m.get("omni_app_install") || m.get("mobile_app_install") || m.get("app_install") || 0; };
  const kampanya = (j.data || []).filter((x) => filtreUyar(x.campaign_name, f)).map((x) => ({ ad: x.campaign_name, harcama: sayi(x.spend), gosterim: sayi(x.impressions), tiklama: sayi(x.inline_link_clicks || x.clicks), kurulum: kur(x.actions), para: x.account_currency || "TRY" }));
  return { veri: { para: (kampanya[0] && kampanya[0].para) || "TRY", filtre: f, kampanya } };
}

/* ───────── TikTok reklamları ───────── */
async function tiktok(env, bas, son) {
  const eksik = eksikler(env, ["TIKTOK_ERISIM_ANAHTARI", "TIKTOK_REKLAMCI_ID"]); if (eksik.length) return { eksik };
  const f = env.TIKTOK_FILTRE == null ? "Jetfold" : String(env.TIKTOK_FILTRE);
  const q = new URLSearchParams({ advertiser_id: String(env.TIKTOK_REKLAMCI_ID).trim(), report_type: "BASIC", data_level: "AUCTION_CAMPAIGN", dimensions: JSON.stringify(["campaign_id"]), metrics: JSON.stringify(["campaign_name", "spend", "impressions", "clicks", "conversion"]), start_date: bas, end_date: son, page_size: "200" });
  const j = await jsonAl("https://business-api.tiktok.com/open_api/v1.3/report/integrated/get/?" + q, { headers: { "Access-Token": env.TIKTOK_ERISIM_ANAHTARI } });
  if (j && j.code !== 0) throw new Error("TikTok: " + (j.message || j.code));
  const kampanya = ((j.data && j.data.list) || []).map((x) => x.metrics || {}).filter((m) => filtreUyar(m.campaign_name, f)).map((m) => ({ ad: m.campaign_name, harcama: sayi(m.spend), gosterim: sayi(m.impressions), tiklama: sayi(m.clicks), kurulum: sayi(m.conversion) }));
  return { veri: { para: env.TIKTOK_PARA || "TRY", filtre: f, kampanya, not: "Kurulum = TikTok'un saydığı dönüşüm (kampanya 'Yükle' için optimize). iOS'ta SKAN nedeniyle gecikmeli." } };
}

/* ───────── AdMob (oyun içi reklam geliri) ───────── */
async function googleErisim(env) {
  const g = new URLSearchParams({ client_id: env.ADMOB_ISTEMCI_ID, client_secret: env.ADMOB_ISTEMCI_SIRRI, refresh_token: env.ADMOB_YENILEME_ANAHTARI, grant_type: "refresh_token" });
  const j = await jsonAl("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: g });
  return j.access_token;
}
async function admob(env, bas, son) {
  const eksik = eksikler(env, ["ADMOB_ISTEMCI_ID", "ADMOB_ISTEMCI_SIRRI", "ADMOB_YENILEME_ANAHTARI", "ADMOB_YAYINCI_ID"]); if (eksik.length) return { eksik };
  const tok = await googleErisim(env), pub = String(env.ADMOB_YAYINCI_ID).trim().replace(/^(?!pub-)/, "pub-");
  const spec = { dateRange: { startDate: tarihP(bas), endDate: tarihP(son) }, dimensions: ["APP", "DATE"], metrics: ["ESTIMATED_EARNINGS", "IMPRESSIONS"], localizationSettings: { currencyCode: env.ADMOB_PARA || "TRY" } };
  if (env.ADMOB_UYGULAMA_ID) spec.dimensionFilters = [{ dimension: "APP", matchesAny: { values: [String(env.ADMOB_UYGULAMA_ID).trim()] } }];
  const j = await jsonAl("https://admob.googleapis.com/v1/accounts/" + pub + "/networkReport:generate", { method: "POST", headers: { authorization: "Bearer " + tok, "content-type": "application/json" }, body: JSON.stringify({ reportSpec: spec }) });
  const gunler = new Map(); let toplam = 0, gosterim = 0;
  for (const x of Array.isArray(j) ? j : []) {
    const r = x.row; if (!r) continue;
    const app = r.dimensionValues && r.dimensionValues.APP, ad = (app && (app.displayLabel || app.value)) || "";
    if (!env.ADMOB_UYGULAMA_ID && !/jetfold/i.test(ad)) continue;
    const g0 = r.dimensionValues.DATE && r.dimensionValues.DATE.value, gun = g0 ? g0.slice(0, 4) + "-" + g0.slice(4, 6) + "-" + g0.slice(6, 8) : "?";
    const kaz = sayi(r.metricValues.ESTIMATED_EARNINGS && r.metricValues.ESTIMATED_EARNINGS.microsValue) / 1e6, gos = sayi(r.metricValues.IMPRESSIONS && r.metricValues.IMPRESSIONS.integerValue);
    toplam += kaz; gosterim += gos; const o = gunler.get(gun) || { gun, gelir: 0, gosterim: 0 }; o.gelir += kaz; o.gosterim += gos; gunler.set(gun, o);
  }
  return { veri: { para: env.ADMOB_PARA || "TRY", gelir: toplam, gosterim, gunler: [...gunler.values()].sort((a, b) => (a.gun < b.gun ? -1 : 1)), not: "AdMob tahmini kazanç; kesin tutar ay sonunda." } };
}

/* ───────── App Store Connect: indirme ve satış (Sales) + nereden geldiler (Analytics) ───────── */
async function ascJwt(env) {
  const simdi = Math.floor(Date.now() / 1000);
  return jwt({ alg: "ES256", kid: String(env.ASC_ANAHTAR_ID).trim(), typ: "JWT" }, { iss: String(env.ASC_YAYINCI_ID).trim(), iat: simdi, exp: simdi + 1100, aud: "appstoreconnect-v1" }, env.ASC_OZEL_ANAHTAR, "ES256");
}
async function appStore(env, bas, son, bugun) {
  const eksik = eksikler(env, ["ASC_ANAHTAR_ID", "ASC_YAYINCI_ID", "ASC_OZEL_ANAHTAR", "ASC_SATICI_NO"]); if (eksik.length) return { eksik };
  const tok = await ascJwt(env), H = { authorization: "Bearer " + tok }, app = String(env.ASC_UYGULAMA_ID || "6842094546").trim();
  // satış raporu: günlük, dün ve öncesi (Apple 1–2 gün geriden verir)
  const sonG = son >= bugun ? gunKay(bugun, -1) : son; const gunler = [];
  for (let g = sonG; g >= bas && gunler.length < SATIS_GUN; g = gunKay(g, -1)) gunler.push(g);
  const kesik = gunler.length && gunler[gunler.length - 1] > bas;
  const sonuc = { indirme: 0, guncelleme: 0, yeniden: 0, satin: 0, gelir: 0, para: null, gunler: [], eksikGun: [] };
  await Promise.all(gunler.map(async (g) => {
    const q = new URLSearchParams({ "filter[frequency]": "DAILY", "filter[reportDate]": g, "filter[reportSubType]": "SUMMARY", "filter[reportType]": "SALES", "filter[vendorNumber]": String(env.ASC_SATICI_NO).trim(), "filter[version]": "1_1" });
    const r = await getir("https://api.appstoreconnect.apple.com/v1/salesReports?" + q, { headers: H });
    if (r.status === 404) { sonuc.eksikGun.push(g); return; }
    if (!r.ok) { const t = await r.text(); throw new Error("Satış raporu HTTP " + r.status + ": " + t.slice(0, 120)); }
    const satir = tablo(await gunzipMetin(r)); const skuSet = new Set(satir.filter((x) => x["Apple Identifier"] === app).map((x) => x.SKU));
    const o = { gun: g, indirme: 0, satin: 0, gelir: 0 };
    for (const x of satir) {
      const tip = x["Product Type Identifier"] || "", n = sayi(x.Units), bizim = x["Apple Identifier"] === app, iap = skuSet.has(x["Parent Identifier"]) && x["Parent Identifier"];
      if (bizim && /^1/.test(tip)) { o.indirme += n; sonuc.indirme += n; }
      else if (bizim && /^7/.test(tip)) sonuc.guncelleme += n;
      else if (bizim && /^3/.test(tip)) sonuc.yeniden += n;
      if (iap || (bizim && /^IA/.test(tip))) { o.satin += n; sonuc.satin += n; }
      if (bizim || iap) { const p = sayi(x["Developer Proceeds"]) * n; o.gelir += p; sonuc.gelir += p; if (p) sonuc.para = x["Currency of Proceeds"] || sonuc.para; }
    }
    sonuc.gunler.push(o);
  }));
  sonuc.gunler.sort((a, b) => (a.gun < b.gun ? -1 : 1));
  // nereden geldiler: Analytics Reports "App Downloads Standard" (ilk kez indirme, kaynak türüne göre)
  let kaynak = null, kaynakNot = null;
  try {
    const iste = await jsonAl("https://api.appstoreconnect.apple.com/v1/apps/" + app + "/analyticsReportRequests?filter[accessType]=ONGOING", { headers: H });
    let rid = iste.data && iste.data[0] && iste.data[0].id;
    if (!rid) {      // ilk kez: süregelen rapor isteği aç (Apple ilk raporu 1–2 gün sonra hazırlar)
      const y = await jsonAl("https://api.appstoreconnect.apple.com/v1/analyticsReportRequests", { method: "POST", headers: { ...H, "content-type": "application/json" }, body: JSON.stringify({ data: { type: "analyticsReportRequests", attributes: { accessType: "ONGOING" }, relationships: { app: { data: { type: "apps", id: app } } } } }) });
      rid = y.data && y.data.id; kaynakNot = "Apple'dan kaynak raporu istendi; ilk rapor 1–2 gün sonra gelir.";
    }
    if (rid) {
      const rap = await jsonAl("https://api.appstoreconnect.apple.com/v1/analyticsReportRequests/" + rid + "/reports?filter[name]=" + encodeURIComponent("App Downloads Standard"), { headers: H });
      const rapId = rap.data && rap.data[0] && rap.data[0].id;
      if (rapId) {
        const ins = await jsonAl("https://api.appstoreconnect.apple.com/v1/analyticsReports/" + rapId + "/instances?filter[granularity]=DAILY&limit=60", { headers: H });
        const secili = (ins.data || []).filter((x) => x.attributes && x.attributes.processingDate >= bas && x.attributes.processingDate <= son).sort((a, b) => (a.attributes.processingDate < b.attributes.processingDate ? 1 : -1)).slice(0, KAYNAK_GUN);
        const say = new Map();
        for (const i of secili) {
          const seg = await jsonAl("https://api.appstoreconnect.apple.com/v1/analyticsReportInstances/" + i.id + "/segments", { headers: H });
          for (const s of seg.data || []) {
            const url = s.attributes && s.attributes.url; if (!url) continue;
            const r = await getir(url); if (!r.ok) continue;
            for (const x of tablo(await gunzipMetin(r))) {
              if (x["App Apple Identifier"] && x["App Apple Identifier"] !== app) continue;
              if (x["Download Type"] && !/first/i.test(x["Download Type"])) continue;
              const k = x["Source Type"] || "Bilinmiyor"; say.set(k, (say.get(k) || 0) + sayi(x.Counts));
            }
          }
        }
        kaynak = [...say].map(([ad, n]) => ({ ad, n })).sort((a, b) => b.n - a.n);
        if (!secili.length) kaynakNot = kaynakNot || "Bu dönem için Apple kaynak raporu henüz yok.";
      } else kaynakNot = kaynakNot || "Kaynak raporu hazırlanıyor (Apple 1–2 gün).";
    }
  } catch (e) { kaynakNot = "Kaynak raporu alınamadı: " + kisa(e) + " (App Store Connect anahtarı Admin değilse istek açılamaz)."; }
  return { veri: { ...sonuc, kaynak, kaynakNot, uygulama: app, not: "Mağaza raporları 1–2 gün geriden gelir; son günler eksik olabilir." + (kesik ? " Uzun aralıkta indirme son " + SATIS_GUN + " günün, kaynak son " + KAYNAK_GUN + " günün toplamıdır." : "") } };
}

/* ───────── Google Play: Android çökme ve donma (ANR) oranı ───────── */
async function googlePlay(env, bas, son) {
  const eksik = eksikler(env, ["GOOGLE_PLAY_HESAP"]); if (eksik.length) return { eksik };
  let h; try { h = JSON.parse(env.GOOGLE_PLAY_HESAP); } catch (e) { throw new Error("GOOGLE_PLAY_HESAP geçerli JSON değil"); }
  const simdi = Math.floor(Date.now() / 1000);
  const a = await jwt({ alg: "RS256", typ: "JWT" }, { iss: h.client_email, scope: "https://www.googleapis.com/auth/playdeveloperreporting", aud: "https://oauth2.googleapis.com/token", iat: simdi, exp: simdi + 3000 }, h.private_key, "RS256");
  const t = await jsonAl("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: a }) });
  const paket = env.GOOGLE_PLAY_PAKET || "com.tealbirdgames.jetfold", H = { authorization: "Bearer " + t.access_token, "content-type": "application/json" };
  const sorgu = async (set, olcu) => {
    const j = await jsonAl("https://playdeveloperreporting.googleapis.com/v1beta1/apps/" + paket + "/" + set + ":query", { method: "POST", headers: H, body: JSON.stringify({ timelineSpec: { aggregationPeriod: "DAILY", startTime: { ...tarihP(bas), timeZone: { id: "America/Los_Angeles" } }, endTime: { ...tarihP(son), timeZone: { id: "America/Los_Angeles" } } }, metrics: [olcu, "distinctUsers"] }) });
    return (j.rows || []).map((r) => { const s = r.startTime || {}, m = Object.fromEntries((r.metrics || []).map((x) => [x.metric, sayi(x.decimalValue && x.decimalValue.value)])); return { gun: s.year + "-" + String(s.month).padStart(2, "0") + "-" + String(s.day).padStart(2, "0"), oran: m[olcu], kullanici: m.distinctUsers }; });
  };
  const [cokme, anr] = await Promise.all([sorgu("crashRateMetricSet", "crashRate"), sorgu("anrRateMetricSet", "anrRate")]);
  return { veri: { paket, cokme, anr, not: "Android Vitals (Pasifik saati). Yükleme/kaldırma sayıları Play Console > İstatistikler'de." } };
}

const KAYNAKLAR = [
  { id: "meta", ad: "Meta", ne: "Facebook ve Instagram reklamları", f: meta },
  { id: "tiktok", ad: "TikTok", ne: "TikTok reklamları", f: tiktok },
  { id: "appleads", ad: "Apple Ads", ne: "App Store arama reklamları", f: null, kullanilmiyor: "Jetfold için Apple Ads kampanyası yok." },
  { id: "admob", ad: "AdMob", ne: "Oyun içi reklam geliri", f: admob },
  { id: "appstore", ad: "App Store Connect", ne: "iPhone indirme, satış ve indirme kaynakları", f: appStore },
  { id: "play", ad: "Google Play", ne: "Android çökme ve donma oranı", f: googlePlay },
];

export async function kaynakHesap(env, bas, son, simdi) {
  const bugun = trGun(simdi);
  const out = await Promise.all(KAYNAKLAR.map(async (k) => {
    const o = { id: k.id, ad: k.ad, ne: k.ne, bagli: false, eksik: [], hata: null, veri: null, t: simdi };
    if (!k.f) { o.kullanilmiyor = k.kullanilmiyor; return o; }
    try { const r = await k.f(env, bas, son, bugun); if (r.eksik) o.eksik = r.eksik; else { o.bagli = true; o.veri = r.veri; } }
    catch (e) { o.bagli = true; o.hata = kisa(e); }
    return o;
  }));
  return { durum: 200, govde: { ok: true, bas, son, kaynaklar: out } };
}

export async function kaynakPano(istek, db, ayar, env, simdi) {
  const y = panoYetki(istek.baslik, ayar); if (y) return y;
  if (istek.yontem !== "GET") return { durum: 405, govde: { ok: false, hata: "yontem", mesaj: "Yalnız GET." } };
  const bugun = trGun(simdi), q = istek.sorgu, tarih = (x) => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x);
  let son = tarih(q.son) ? (q.son > bugun ? bugun : q.son) : bugun, bas = tarih(q.bas) ? q.bas : gunKay(son, -13);
  if (bas > son) bas = son; if (bas < gunKay(son, -(ENCOK_GUN * 3 - 1))) bas = gunKay(son, -(ENCOK_GUN * 3 - 1));
  const taze = q.taze === "1" || q.taze === "kart" ? q.taze : null;
  return sakli(db, await saklaAd("jfk1|" + bas + "|" + son, ayar.panoAnahtar), simdi, taze, () => kaynakHesap(env, bas, son, simdi), KS);
}
