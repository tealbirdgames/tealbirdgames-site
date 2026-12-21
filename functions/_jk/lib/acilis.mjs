// KNOCK SHOT — İLK AÇILIŞ SAYACI (ks-hirs-1, 18.12.2026). POST /api/acilis { platform, derleme, olay: "acildi" | "kabul" } → { ok }
// Kurulum başına bir kez. KİMLİK YOK, IP okunmaz: yalnız (gün, platform, ülke, derleme, olay) başına sayı artar.
// Sınır: mağazadan inen uygulama ilk açılışta gömülü paketi çalıştırır; sayaç canlı paketle başlar. Gömülü paket de bu sürümü taşıyınca (sonraki mağaza sürümü) bütün ilk açılışlar sayılır.
import { ulkeKodu } from "./ulke.mjs";
export const ACILIS_YOLLARI = ["/api/acilis"];
export const SEMA_ACILIS = "CREATE TABLE IF NOT EXISTS acilis_sayac (gun TEXT NOT NULL, platform TEXT NOT NULL, ulke TEXT NOT NULL, derleme INTEGER NOT NULL, olay TEXT NOT NULL, say INTEGER NOT NULL, PRIMARY KEY (gun, platform, ulke, derleme, olay)) WITHOUT ROWID";
const ENCOK = 50000, kurulu = new WeakSet(), gunTr = (z) => new Date(z + 3 * 3600000).toISOString().slice(0, 10);
const hata = (durum, kod) => ({ durum, govde: { ok: false, hata: kod } });
export async function acilisIsle(istek, db, simdi = Date.now()) {
  const y = String(istek.yontem).toUpperCase(); if (y === "OPTIONS") return { durum: 204, govde: null };
  if (y !== "POST") return hata(405, "yontem"); if (!db) return hata(503, "depo");
  const p = istek.govde || {}; if (!["ios", "android"].includes(p.platform) || !["acildi", "kabul"].includes(p.olay) || !Number.isInteger(p.derleme) || p.derleme < 1 || p.derleme > 99999) return hata(400, "veri");
  if (!kurulu.has(db)) { await db.prepare(SEMA_ACILIS).run(); kurulu.add(db); }
  await db.prepare("INSERT INTO acilis_sayac VALUES (?1, ?2, ?3, ?4, ?5, 1) ON CONFLICT(gun, platform, ulke, derleme, olay) DO UPDATE SET say = MIN(say + 1, " + ENCOK + ")").bind(gunTr(simdi), p.platform, ulkeKodu(istek.ulke) || "??", p.derleme, p.olay).run();
  return { durum: 200, govde: { ok: true } };
}
// pano: aralıktaki günlerin toplamı. Tablo yoksa null.
export async function acilisOzet(db, bas, bit) {
  try { const r = (await db.prepare("SELECT platform AS p, olay AS o, SUM(say) AS n FROM acilis_sayac WHERE gun >= ? AND gun <= ? GROUP BY platform, olay").bind(bas, bit).all()).results, s = { acildi: 0, kabul: 0, ios: 0, android: 0 };
    for (const x of r) { s[x.o] += Number(x.n) || 0; if (x.o === "acildi") s[x.p] += Number(x.n) || 0; } return s; } catch { return null; }
}
