// PANO KUR 1 (21.12.2026, Onur: "KURUDA GÜNCEL TCMB DÖVİZ SATIŞLARDAN BAZ ALSIN PANO"): panonun döviz kurları.
//   USD, EUR, GBP …  : TCMB today.xml "Döviz Satış" (ForexSelling / Unit).
//   INR, BRL, MXN, PHP: TCMB bu paraları yayımlamıyor → TCMB dolar satışı ÷ Avrupa Merkez Bankası'nın aynı günkü çapraz kuru (1 USD kaç X). Ekranda böyle yazılır.
// En son bülten kullanılır (hafta sonu / tatilde son iş gününün bülteni). Alınamazsa D1'deki son iyi kur, o da yoksa yedek sabitler (yedek: true → ekran söyler).
export const KUR = {
  tcmb: "https://www.tcmb.gov.tr/kurlar/today.xml",
  ecb: "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml",
  tazeMs: 3 * 3600000,          // D1'deki kur bundan eskiyse yeniden sorulur
  bellekMs: 10 * 60000,
  denemeMs: 5 * 60000,          // alınamadıysa en sık bu aralıkla yeniden denenir
  bekleMs: 15000,               // TCMB sitesi bazen 5–10 sn'de yanıt veriyor
  goster: ["USD", "EUR", "GBP", "INR", "BRL", "MXN", "PHP", "CAD", "AUD"],
  ad: { USD: "ABD doları", EUR: "Euro", GBP: "İngiliz sterlini", INR: "Hindistan rupisi", BRL: "Brezilya reali", MXN: "Meksika pesosu", PHP: "Filipinler pesosu", CAD: "Kanada doları", AUD: "Avustralya doları" },
  // 1 USD kaç birim (yedek; 18.12.2026 ECB). Yalnız hiçbir kur alınamadıysa.
  yedekCapraz: { EUR: 0.9342, GBP: 0.8, INR: 92.31, BRL: 5.676, MXN: 19.99, PHP: 64.14 }
};
const gecerli = (x) => Number.isFinite(x) && x > 0;

/* TCMB XML → { gun: "2026-12-18", tl: { USD: 51.32, … } } (1 birimin TL karşılığı). Biçim tanınmazsa hata. */
export function tcmbOku(xml) {
  const t = /<Tarih_Date\b[^>]*\bTarih="(\d{2})\.(\d{2})\.(\d{4})"/.exec(String(xml || "")); if (!t) throw new Error("tcmb-tarih");
  const tl = {};
  for (const m of String(xml).matchAll(/<Currency\b[^>]*\bKod="([A-Z]{3})"[^>]*>([\s\S]*?)<\/Currency>/g)) {
    const al = (e) => Number(((new RegExp("<" + e + ">\\s*([\\d.]+)\\s*</" + e + ">").exec(m[2]) || [])[1]));
    const birim = al("Unit"), satis = al("ForexSelling"); if (gecerli(birim) && gecerli(satis)) tl[m[1]] = satis / birim;
  }
  if (!(tl.USD > 1 && tl.USD < 10000) || !gecerli(tl.EUR)) throw new Error("tcmb-dolar");
  return { gun: t[3] + "-" + t[2] + "-" + t[1], tl };
}
/* ECB XML → { gun, eur: { USD: 1.07, INR: 98.8, … } } (1 EUR kaç birim) */
export function ecbOku(xml) {
  const g = /<Cube\s+time=['"](\d{4}-\d{2}-\d{2})['"]/.exec(String(xml || "")); if (!g) throw new Error("ecb-tarih");
  const eur = {}; for (const m of String(xml).matchAll(/<Cube\s+currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) { const v = Number(m[2]); if (gecerli(v)) eur[m[1]] = v; }
  if (!gecerli(eur.USD)) throw new Error("ecb-dolar");
  return { gun: g[1], eur };
}
/* İki kaynak → satırlar [{ gun, para, tl, kaynak }]: TCMB'de olan para TCMB'den, olmayan çaprazdan. */
export function kurSatirlari(tcmb, ecb) {
  const l = Object.entries(tcmb.tl).map(([para, tl]) => ({ gun: tcmb.gun, para, tl, kaynak: "tcmb" }));
  if (ecb) for (const [para, v] of Object.entries(ecb.eur)) if (para !== "TRY" && !tcmb.tl[para]) l.push({ gun: tcmb.gun, para, tl: tcmb.tl.USD / (v / ecb.eur.USD), kaynak: "capraz" });
  return l;
}

let TABLO = null;                                             // para → 1 birimin TL karşılığı ÷ dolar kuru (dolar cinsinden değeri); tlKur okur
const yedekTablo = () => { const o = { USD: 1 }; for (const [p, v] of Object.entries(KUR.yedekCapraz)) o[p] = 1 / v; return o; };
/* 1 birim `para` kaç TL (kur = o anki dolar satış). Bilinmeyen para → null ("çevrilmedi"); asla tahmin edilmez. */
export function tlKur(para, kur) {
  const p = String(para || "").toUpperCase(); if (p === "TRY") return 1; if (p === "USD") return kur;
  const d = (TABLO || yedekTablo())[p] ?? null; return d === null ? null : d * kur;
}
const tabloKur = (l) => { const u = l.find((x) => x.para === "USD"); if (!u) return; const o = {}; for (const x of l) o[x.para] = x.tl / u.tl; TABLO = o; };

let bellek = null, sonDeneme = 0;
export function kurSifirla() { bellek = null; sonDeneme = 0; TABLO = null; }      // yalnız sınama
const SEMA = "CREATE TABLE IF NOT EXISTS pano_kur (gun TEXT NOT NULL, para TEXT NOT NULL, tl REAL NOT NULL, kaynak TEXT NOT NULL, zaman INTEGER NOT NULL, PRIMARY KEY (gun, para))";
async function d1Oku(db) {
  try { return (await db.prepare("SELECT gun, para, tl, kaynak, zaman FROM pano_kur WHERE gun = (SELECT MAX(gun) FROM pano_kur)").all()).results || []; }
  catch (e) { if (/no such table/i.test(String(e && e.message))) return []; throw e; }
}
/* Yeni bülteni al ve D1'e yaz. Hata atar; çağıran son iyi kurla sürer. */
export async function kurCek(db, simdi, fetcher = fetch) {
  const al = async (u) => { const r = await fetcher(u, { signal: AbortSignal.timeout(KUR.bekleMs), headers: { Accept: "application/xml,text/xml" } }); if (!r.ok) throw new Error("kur-http-" + r.status); return r.text(); };
  const [t, e] = await Promise.all([al(KUR.tcmb).then(tcmbOku), al(KUR.ecb).then(ecbOku).catch(() => null)]);
  const l = kurSatirlari(t, e), zaman = simdi;
  await db.prepare(SEMA).run();
  await db.prepare("INSERT INTO pano_kur (gun, para, tl, kaynak, zaman) SELECT ?1, json_extract(value,'$.para'), json_extract(value,'$.tl'), json_extract(value,'$.kaynak'), ?2 FROM json_each(?3) WHERE true"
    + " ON CONFLICT (gun, para) DO UPDATE SET tl = excluded.tl, kaynak = excluded.kaynak, zaman = excluded.zaman").bind(t.gun, zaman, JSON.stringify(l)).run();
  const y = await d1Oku(db); return y.length ? y : l.map((x) => ({ ...x, zaman }));
}
function bilgi(l, yedekUsd) {
  const m = new Map(l.map((x) => [x.para, x])), usd = m.has("USD") ? m.get("USD").tl : yedekUsd, yedek = !m.has("USD");
  if (!yedek) tabloKur(l);
  const y = yedekTablo(), yuv = (x) => Math.round(x * 10000) / 10000;
  return { usd: yuv(usd), gun: yedek ? null : l[0].gun, zaman: yedek ? null : Math.max(...l.map((x) => Number(x.zaman) || 0)), yedek,
    liste: KUR.goster.map((p) => { const x = m.get(p), tl = x ? x.tl : yedek && y[p] ? y[p] * usd : null; return tl === null ? null : { para: p, ad: KUR.ad[p], tl: yuv(tl), kaynak: x ? x.kaynak : "yedek" }; }).filter(Boolean) };
}
/* Panonun kullandığı kur: { usd, gun, zaman, yedek, liste }. Bellek → D1 → (eskiyse) TCMB. Hiçbir hata panoyu durdurmaz. */
export async function kurOku(db, simdi, { yedekUsd = 51.5, fetcher = fetch, arka = null } = {}) {
  if (bellek && simdi - bellek.an < KUR.bellekMs && simdi >= bellek.an) return bellek.b;
  let l = []; try { if (db) l = await d1Oku(db); } catch { l = []; }
  const son = l.length ? Math.max(...l.map((x) => Number(x.zaman) || 0)) : 0;
  if (db && simdi - son >= KUR.tazeMs && simdi - sonDeneme >= KUR.denemeMs) {
    sonDeneme = simdi; const cek = kurCek(db, simdi, fetcher);
    if (l.length && arka) arka(cek.then((y) => { bellek = { an: simdi, b: bilgi(y, yedekUsd) }; }, () => {}));      // elde kur varken sayfa TCMB'yi beklemez; yeni bülten arkada alınır
    else try { l = await cek; } catch { /* son iyi kurla sür */ }
  }
  const b = bilgi(l, yedekUsd); if (!(bellek && bellek.an === simdi && !bellek.b.yedek)) bellek = { an: b.yedek ? simdi - KUR.bellekMs + 60000 : simdi, b }; return b;
}
