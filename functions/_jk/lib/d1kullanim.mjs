// KNOCK SHOT — PANO D1 1 (27.11.2026): "Bugünkü veritabanı kullanımı" sayacı. YENİ GİZLİ ANAHTAR GEREKMEZ (Cloudflare API'sine sorulmaz).
//
// NASIL: yönlendirici (functions/api/[[yol]].js) D1 bağlamasını bir sayan sarmalayıcıdan geçirir. Her sorgunun D1 yanıtındaki
//   meta.rows_read / rows_written değeri ÇALIŞMA ÖRNEĞİNİN BELLEĞİNDE toplanır. Toplam veritabanına SEYREK yazılır:
//   son yazmadan en az yazSn saniye geçtiyse ya da bellekte yazSatir satırdan fazla birikmişse, yanıttan SONRA (waitUntil) tek bir UPSERT.
//   Böylece sayacın kendisi yük olmaz (çalışma örneği başına en çok ~2 dakikada 1 küçük yazma, okuma ~1 satır).
// YAKLAŞIK: Cloudflare'in saydığından biraz AZ çıkar: (1) çalışma örneği kapanınca bellekte kalan son birikim kaybolur,
//   (2) wrangler / panel (Cloudflare arayüzündeki sorgular) ve sayacın kendi yazması sayılmaz. Panoda "yaklaşık" yazar.
// GÜN: sayaç UTC gününe göre (00:00 UTC = 03:00 Türkiye). Sınır (ücretli plan, aylık hak ÷ 30): okuma 25 milyar → günde 833 milyon; yazma 50 milyon → günde 1,66 milyon.
// SAKLANAN: yalnız gün → sayılar. Oyuncu verisi yok. Eski günler: 40 günden eskiler seyrek silinir.

export const KULLANIM = { sinir: 833000000, yazSinir: 1660000, yazSn: 120, yazSatir: 25000, sari: 70, kirmizi: 90, saklaGun: 40 };
export const SEMA_KULLANIM = ["CREATE TABLE IF NOT EXISTS d1_kullanim (gun TEXT PRIMARY KEY, okunan INTEGER NOT NULL DEFAULT 0, yazilan INTEGER NOT NULL DEFAULT 0, istek INTEGER NOT NULL DEFAULT 0, son INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID"];
export const KULLANIM_YAZ_SQL = "INSERT INTO d1_kullanim (gun, okunan, yazilan, istek, son) VALUES (?, ?, ?, ?, ?) ON CONFLICT(gun) DO UPDATE SET okunan = okunan + excluded.okunan, yazilan = yazilan + excluded.yazilan, istek = istek + excluded.istek, son = MAX(son, excluded.son)";
export const KULLANIM_OKU_SQL = "SELECT gun, okunan, yazilan, istek, son FROM d1_kullanim WHERE gun IN (?, ?)";

const gunUtc = (ms) => new Date(ms).toISOString().slice(0, 10);
// bu çalışma örneğinde henüz yazılmamış birikim (gün → sayılar)
const birikim = new Map();
let sonYazma = 0, yaziliyor = false;
const kova = (gun) => { let b = birikim.get(gun); if (!b) birikim.set(gun, b = { okunan: 0, yazilan: 0, istek: 0 }); return b; };
export function bellektekiBirikim() { const o = {}; for (const [g, b] of birikim) o[g] = { ...b }; return o; }
export function birikimSifirla() { birikim.clear(); sonYazma = 0; yaziliyor = false; }      // yalnız test

// D1 sarmalayıcı (aynı bağlama → aynı sarmalayıcı: kütüphanelerin "kuruldu" belleği db nesnesine bağlı, kimlik korunur)
const sarmallar = new WeakMap();
export function sayanD1(db, saat = Date.now) {
  if (!db || typeof db.prepare !== "function") return db;
  let w = sarmallar.get(db); if (w) return w;
  const say = (r) => { const m = r && r.meta; if (!m) return; const o = Number(m.rows_read) || 0, y = Number(m.rows_written) || 0; if (!o && !y) return; const b = kova(gunUtc(saat())); b.okunan += o; b.yazilan += y; };
  const sar = (st) => ({ _st: st,
    bind: (...d) => sar(st.bind(...d)),
    first: async (...a) => { const r = await st.all(); say(r); const x = r.results && r.results[0]; return x === undefined ? null : a.length && a[0] !== undefined ? x[a[0]] : x; },
    all: async () => { const r = await st.all(); say(r); return r; },
    run: async () => { const r = await st.run(); say(r); return r; },
    raw: async (...a) => { const r = await st.raw(...a); return r; } });
  w = { prepare: (q) => sar(db.prepare(q)),
    batch: async (l) => { const r = await db.batch(l.map((x) => (x && x._st) || x)); for (const x of r || []) say(x); return r; },
    exec: (q) => db.exec(q), _ham: db };
  sarmallar.set(db, w); return w;
}
export function istekSay(saat = Date.now) { kova(gunUtc(saat())).istek++; }

// birikimi veritabanına yaz (seyrek). zorla: süre / eşik beklenmez. db: HAM bağlama (sarmalanmış değil). Hata atmaz.
const kurulu = new WeakSet();
export async function kullanimYaz(db, simdi = Date.now(), zorla = false, K = KULLANIM) {
  if (!db || yaziliyor) return false;
  let toplam = 0; for (const b of birikim.values()) toplam += b.okunan + b.yazilan;
  if (!toplam) return false;
  if (!zorla && simdi - sonYazma < K.yazSn * 1000 && toplam < K.yazSatir) return false;
  const l = [...birikim].filter(([, b]) => b.okunan || b.yazilan || b.istek); birikim.clear(); yaziliyor = true; sonYazma = simdi;
  try {
    const is = []; if (!kurulu.has(db)) is.push(...SEMA_KULLANIM.map((s) => db.prepare(s)));
    for (const [g, b] of l) is.push(db.prepare(KULLANIM_YAZ_SQL).bind(g, b.okunan, b.yazilan, b.istek, simdi));
    if (Math.random() < 0.02) is.push(db.prepare("DELETE FROM d1_kullanim WHERE gun < ?").bind(gunUtc(simdi - K.saklaGun * 86400000)));
    await db.batch(is); kurulu.add(db); return true;
  } catch (e) {                                                     // yazılamadı: birikim geri konur, sonra yeniden denenir
    for (const [g, b] of l) { const k = kova(g); k.okunan += b.okunan; k.yazilan += b.yazilan; k.istek += b.istek; }
    return false;
  } finally { yaziliyor = false; }
}

// pano ucu: bugün (UTC) + dün. Bu çalışma örneğinin henüz yazılmamış birikimi de eklenir.
export async function kullanimUcu(db, simdi = Date.now(), K = KULLANIM) {
  const bugun = gunUtc(simdi), dun = gunUtc(simdi - 86400000);
  let satir = [], tablo = true;
  try { satir = (await db.prepare(KULLANIM_OKU_SQL).bind(bugun, dun).all()).results || []; }
  catch (e) { if (!/no such table/i.test(String(e && e.message))) throw e; tablo = false; }
  const al = (g) => { const r = satir.find((x) => x.gun === g) || { okunan: 0, yazilan: 0, istek: 0, son: null }, b = birikim.get(g) || { okunan: 0, yazilan: 0, istek: 0 };
    const okunan = Number(r.okunan) + b.okunan, yazilan = Number(r.yazilan) + b.yazilan;
    const yuzde = Math.round((1000 * okunan) / K.sinir) / 10;
    return { gun: g, okunan, yazilan, istek: Number(r.istek) + b.istek, yuzde, yazYuzde: Math.round((1000 * yazilan) / K.yazSinir) / 10,
      renk: yuzde >= K.kirmizi ? "kirmizi" : yuzde >= K.sari ? "sari" : "yesil", sonYazma: r.son ? Number(r.son) : null }; };
  const sifir = Date.UTC(+bugun.slice(0, 4), +bugun.slice(5, 7) - 1, +bugun.slice(8, 10)) + 86400000;
  return { durum: 200, govde: { ok: true, sinir: K.sinir, yazSinir: K.yazSinir, esik: { sari: K.sari, kirmizi: K.kirmizi }, bugun: al(bugun), dun: al(dun),
    sifirlanma: sifir, sifirlanmaTr: "03:00 (Türkiye) = 00:00 UTC", yaklasik: true, tablo, hesaplandi: simdi, kaynak: "canli",
    aciklama: "Yaklaşık: sunucu kendi sorgularının okuduğu satırları sayar (çalışma örneği kapanınca son birkaç dakikalık birikim kaybolabilir; Cloudflare panelindeki sorgular sayılmaz). Kesin sayı: Cloudflare > D1 > Metrics." } };
}
