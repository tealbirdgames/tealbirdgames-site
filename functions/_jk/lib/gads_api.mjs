// PANO TAM 1 (18.12.2026, Onur: "manuel ekleme yapma, otomatik çeksin"): Google Ads sayıları doğrudan Google Ads API'den.
// Kimlik: Play raporlarını okuyan servis hesabı (PLAY_SERVIS_JSON; pano-play-raporlari@knock-shot…), kapsam adwords. Geliştirici jetonu gerekmez (09.2026'da kalktı).
// Gerekli tek seferlik ayar: Cloud projesinde Google Ads API açık + erişim düzeyi Explorer + servis hesabı Google Ads 281-405-6123'te "salt okunur" kullanıcı.
// Yalnız OKUR. Satırlar betikle aynı tabloya yazılır (gads_kurulum.mjs › pano_googleads_kurulum); video satırları pano_googleads_video'ya.
import { playToken } from "./gelir_play.mjs";
import { govdeDogrula, gadsKurulumYaz } from "./gads_kurulum.mjs";

export const GA_API = { taban: "https://googleads.googleapis.com/v26", kapsam: "https://www.googleapis.com/auth/adwords", hesap: "2814056123", gun: 31, araDk: 60, tazeDk: 5, denemeDk: 5 };
export const GA_SEMA = [
  "CREATE TABLE IF NOT EXISTS pano_googleads_video (gun TEXT NOT NULL, kampanya TEXT NOT NULL, video TEXT NOT NULL, kampanya_ad TEXT NOT NULL DEFAULT '', ad TEXT NOT NULL DEFAULT '', maliyet_micro INTEGER NOT NULL DEFAULT 0, tiklama INTEGER NOT NULL DEFAULT 0, gosterim INTEGER NOT NULL DEFAULT 0, donusum REAL NOT NULL DEFAULT 0, PRIMARY KEY (gun, kampanya, video)) WITHOUT ROWID",
  "CREATE TABLE IF NOT EXISTS pano_googleads_durum (id INTEGER PRIMARY KEY CHECK (id = 1), deneme INTEGER NOT NULL DEFAULT 0, basari INTEGER NOT NULL DEFAULT 0, hata TEXT NOT NULL DEFAULT '', video TEXT NOT NULL DEFAULT '')"
];
const n = (v) => { const x = Number(v); return Number.isFinite(x) && x > 0 ? x : 0; };

async function sorgu(getir, jeton, gaql, A) {
  const r = await getir(`${A.taban}/customers/${A.hesap}/googleAds:searchStream`, { method: "POST", headers: { Authorization: "Bearer " + jeton, "Content-Type": "application/json" }, body: JSON.stringify({ query: gaql }), redirect: "manual", signal: AbortSignal.timeout(25000) });
  let d = null; try { d = await r.json(); } catch (e) { /* aşağıda */ }
  if (!r.ok) {      // yalnız Google'ın hata kodu saklanır (ham yanıt yazılmaz)
    const h = (Array.isArray(d) ? d[0] : d) || {}, kod = JSON.stringify(h.error && h.error.details || "").match(/"errorCode":\{"\w+":"([A-Z_]{3,60})"/) || JSON.stringify(h.error && h.error.details || "").match(/"reason":"([A-Z_]{3,60})"/);
    throw new Error("gads-" + r.status + (kod ? "-" + kod[1] : h.error && /^[A-Z_]{3,40}$/.test(h.error.status || "") ? "-" + h.error.status : ""));
  }
  if (!Array.isArray(d)) throw new Error("gads-bicim");
  return d.flatMap((b) => (Array.isArray(b.results) ? b.results : []));
}

export async function gadsApiCek(env, { getir = (u, o) => fetch(u, o), simdi = Date.now(), A = GA_API } = {}) {
  const jeton = await playToken(env.PLAY_SERVIS_JSON, getir, simdi, A.kapsam);
  const hs = (await sorgu(getir, jeton, "SELECT customer.id, customer.currency_code, customer.time_zone FROM customer", A))[0], h = hs && hs.customer;
  if (!h || !h.currencyCode || !h.timeZone) throw new Error("gads-hesap");
  const gunAl = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: h.timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);
  const bitis = gunAl(simdi), baslangic = new Date(Date.parse(bitis + "T00:00:00Z") - (A.gun - 1) * 86400000).toISOString().slice(0, 10), w = ` WHERE segments.date BETWEEN '${baslangic}' AND '${bitis}'`;
  const [k, d] = await Promise.all([
    sorgu(getir, jeton, "SELECT campaign.id, campaign.name, campaign.status, campaign.serving_status, segments.date, metrics.cost_micros, metrics.clicks, metrics.impressions, metrics.conversions, metrics.all_conversions FROM campaign" + w, A),
    sorgu(getir, jeton, "SELECT campaign.id, campaign.name, segments.date, segments.conversion_action_name, segments.conversion_action_category, metrics.conversions, metrics.all_conversions FROM campaign" + w + " AND metrics.all_conversions > 0", A)]);
  const govde = { para: h.currencyCode, hesap: String(h.id || A.hesap), saatDilimi: h.timeZone, baslangic, bitis,
    kampanyalar: k.map((x) => ({ gun: x.segments.date, kampanyaId: String(x.campaign.id), kampanya: x.campaign.name, durum: x.campaign.servingStatus === "ENDED" ? "ENDED" : x.campaign.status || "", maliyetMicro: n(x.metrics?.costMicros), tiklama: n(x.metrics?.clicks), gosterim: n(x.metrics?.impressions), donusum: n(x.metrics?.conversions), tumDonusum: n(x.metrics?.allConversions) })),
    donusumler: d.map((x) => ({ gun: x.segments.date, kampanyaId: String(x.campaign.id), kampanya: x.campaign.name, ad: x.segments.conversionActionName, kategori: x.segments.conversionActionCategory || "", donusum: n(x.metrics?.conversions), tumDonusum: n(x.metrics?.allConversions) })) };
  // video düzeyi isteğe bağlı: alınamazsa kampanya sayıları yine yazılır
  let videolar = null, videoHata = "";
  try { videolar = (await sorgu(getir, jeton, "SELECT campaign.id, campaign.name, segments.date, asset.id, asset.name, asset.youtube_video_asset.youtube_video_title, ad_group_ad_asset_view.field_type, metrics.cost_micros, metrics.clicks, metrics.impressions, metrics.conversions FROM ad_group_ad_asset_view" + w + " AND ad_group_ad_asset_view.field_type = 'YOUTUBE_VIDEO' AND metrics.impressions > 0", A))
    .map((x) => ({ gun: x.segments.date, kampanya: String(x.campaign.id), video: String(x.asset.id), kampanya_ad: x.campaign.name, ad: String(x.asset.youtubeVideoAsset?.youtubeVideoTitle || x.asset.name || "Video " + x.asset.id).slice(0, 160), maliyet_micro: n(x.metrics?.costMicros), tiklama: n(x.metrics?.clicks), gosterim: n(x.metrics?.impressions), donusum: n(x.metrics?.conversions) })); }
  catch (e) { videoHata = String(e && e.message || "video").slice(0, 80); }
  return { govde, videolar, videoHata };
}

const VS = ["gun", "kampanya", "video", "kampanya_ad", "ad", "maliyet_micro", "tiklama", "gosterim", "donusum"];
async function videoYaz(db, l, bas, bit) {
  const m = new Map();      // aynı video birden çok reklamda olabilir → gün × kampanya × video toplamı
  for (const r of l) { const a = r.gun + "|" + r.kampanya + "|" + r.video, o = m.get(a); if (!o) m.set(a, { ...r }); else for (const s of ["maliyet_micro", "tiklama", "gosterim", "donusum"]) o[s] += r[s]; }
  const s = [...m.values()], st = [db.prepare("DELETE FROM pano_googleads_video WHERE gun >= ? AND gun <= ?").bind(bas, bit)];
  for (let i = 0; i < s.length; i += 250) st.push(db.prepare("INSERT INTO pano_googleads_video (" + VS.join(", ") + ") SELECT " + VS.map((c) => "json_extract(value, '$." + c + "')").join(", ") + " FROM json_each(?)").bind(JSON.stringify(s.slice(i, i + 250))));
  await db.batch(st);
}

// enAzDk: son başarılı çekim bundan eskiyse çeker. Başarısız denemeden sonra denemeDk beklenir. → { ok, cekildi, hata, basari }
let semaVar = new WeakSet();
export async function gadsApiTazele(db, env, { simdi = Date.now(), getir, enAzDk, A = GA_API } = {}) {
  if (!db || !String(env.PLAY_SERVIS_JSON || "").trim()) return { ok: false, cekildi: false, hata: "gads-ayar" };
  if (!semaVar.has(db)) { await db.batch(GA_SEMA.map((q) => db.prepare(q))); await db.prepare("INSERT OR IGNORE INTO pano_googleads_durum (id) VALUES (1)").run(); semaVar.add(db); }
  const oku = () => db.prepare("SELECT deneme, basari, hata FROM pano_googleads_durum WHERE id = 1").first();
  let d = await oku();
  if (simdi - d.basari < (enAzDk ?? A.araDk) * 60000) return { ok: !d.hata, cekildi: false, hata: d.hata, basari: d.basari };
  const kilit = await db.prepare("UPDATE pano_googleads_durum SET deneme = ? WHERE id = 1 AND deneme <= ? RETURNING id").bind(simdi, simdi - A.denemeDk * 60000).first();
  if (!kilit) return { ok: !d.hata, cekildi: false, hata: d.hata, basari: d.basari };
  try {
    const c = await gadsApiCek(env, { getir, simdi, A }), v = govdeDogrula(c.govde);
    if (!v.ok) throw new Error("gads-govde");
    await gadsKurulumYaz(db, v.veri, simdi);
    if (c.videolar) await videoYaz(db, c.videolar, c.govde.baslangic, c.govde.bitis);
    await db.prepare("UPDATE pano_googleads_durum SET basari = ?, hata = '', video = ? WHERE id = 1").bind(simdi, c.videoHata).run();
    return { ok: true, cekildi: true, hata: "", basari: simdi, satir: c.govde.kampanyalar.length, video: c.videoHata || "tamam" };
  } catch (e) {
    const kod = /^(gads|play)-[\w-]+$/.test(String(e && e.message)) ? e.message.slice(0, 100) : "gads-beklenmeyen";
    await db.prepare("UPDATE pano_googleads_durum SET hata = ? WHERE id = 1").bind(kod).run();
    return { ok: false, cekildi: false, hata: kod, basari: d.basari };
  }
}
