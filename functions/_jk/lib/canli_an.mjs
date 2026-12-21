// JETFOLD — CANLI AN 1 (19.12.2026): "şu an oyunda" gerçekten anlık.
// Oyun açıkken 30 sn'de bir POST /api/an { id, b: bölüm, y: "oyun" | "menu" | "cikti" } (text/plain; yalnız veri paylaşımına izin veren, kayıtlı oyuncu). IP okunmaz.
// Oyuncu başına TEK satır (geçmiş tutulmaz). Bu işareti göndermeyen eski paketlerde tahmin: son 10 dk'da yeni bölüme geçen.
import { ulkeKodu } from "./ulke.mjs";
import { telefonYaz } from "./telefon.mjs";      // TELEFON 1
export const AN_YOLLARI = ["/api/an"];
export const AN = { tazeMs: 80000, tahminMs: 600000, enAzAraMs: 8000, enCok: 400 };
export const SEMA_AN = ["CREATE TABLE IF NOT EXISTS canli_an (id TEXT PRIMARY KEY, zaman INTEGER NOT NULL, bolum INTEGER NOT NULL DEFAULT 0, yer TEXT NOT NULL DEFAULT '') WITHOUT ROWID", "CREATE INDEX IF NOT EXISTS canli_an_z ON canli_an (zaman)"];
/* CANLI AN 2 (21.12, Onur): menüdeyken hangi ekranda (m). Bilinmeyen m sessizce yok sayılır. */
export const NEREDE = ["magaza", "gunluk", "dunya", "siralama", "turnuva", "gorunum", "cark", "kumbara", "sezon", "yildiz", "profil", "ayar", "kazandi", "sonuc", "reklam"];
const YER = ["oyun", "menu", "cikti"], kurulu = new WeakSet(), hata = (durum, kod) => ({ durum, govde: { ok: false, hata: kod } });
const oku = async (db, sql, ...d) => { try { return (await db.prepare(sql).bind(...d).all()).results || []; } catch (e) { if (/no such (table|column)/i.test(String(e && e.message))) return []; throw e; } };
export async function anIsle(istek, db, simdi = Date.now()) {
  const y = String(istek.yontem).toUpperCase(); if (y === "OPTIONS") return { durum: 204, govde: null };
  if (y !== "POST") return hata(405, "yontem"); if (!db) return hata(503, "depo");
  const p = istek.govde || {};
  if (typeof p.id !== "string" || !/^[A-Za-z0-9_-]{12,64}$/.test(p.id) || !YER.includes(p.y) || !Number.isInteger(p.b) || p.b < 0 || p.b > 99999) return hata(400, "veri");
  if (!kurulu.has(db)) { for (const s of SEMA_AN) await db.prepare(s).run(); kurulu.add(db); }
  // yalnız sıralamada kaydı olan oyuncu; çok sık işaret yazılmaz (yer / bölüm değiştiyse hemen)
  await db.prepare("INSERT INTO canli_an (id, zaman, bolum, yer) SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM skor WHERE id = ?1) ON CONFLICT(id) DO UPDATE SET zaman = excluded.zaman, bolum = excluded.bolum, yer = excluded.yer"
    + " WHERE excluded.zaman - canli_an.zaman > " + AN.enAzAraMs + " OR excluded.yer <> canli_an.yer OR excluded.bolum <> canli_an.bolum").bind(p.id, simdi, p.b, p.y !== "cikti" && NEREDE.includes(p.m) ? p.m : p.y).run();
  try { await telefonYaz(db, p.id, istek.ua, p.e, simdi); } catch { /* telefon adı yazılamazsa işaret yine geçerli */ }
  return { durum: 200, govde: { ok: true } };
}
export async function anSil(db, id) { try { await db.prepare("DELETE FROM canli_an WHERE id = ?").bind(id).run(); } catch (e) { if (!/no such table/i.test(String(e && e.message))) throw e; } }      // oyuncu verisini silerken
// Şu an oynayanlar → Map id → { an, yer, bolum, kesin }. kesin: oyunun işareti; değilse tahmin. İşaret gönderen oyuncuda tahmin kullanılmaz.
export async function simdiOynayan(db, simdi, kosul) {
  const isaret = new Map((await oku(db, "SELECT id, zaman, bolum, yer FROM canli_an WHERE zaman >= ? ORDER BY zaman DESC LIMIT " + AN.enCok, simdi - AN.tahminMs - AN.tazeMs)).map((r) => [r.id, r])), m = new Map();
  for (const r of isaret.values()) if (r.yer !== "cikti" && simdi - r.zaman <= AN.tazeMs) m.set(r.id, { an: r.zaman, yer: r.yer, bolum: r.bolum, kesin: true });
  for (const r of await oku(db, "SELECT s.id AS id, s.bz AS bz, s.bolum AS bolum FROM skor s WHERE " + kosul + " AND s.bz >= ? AND s.bz <= ? ORDER BY s.bz DESC LIMIT " + AN.enCok, simdi - AN.tahminMs, simdi + 60000))
    if (!isaret.has(r.id)) m.set(r.id, { an: r.bz, yer: "", bolum: r.bolum, kesin: false });
  return m;
}
// Hafif liste (panoda 5 sn'de bir): kart sorguları yok. → [{ id, an, yer, bolum, kesin, ad, kod, ulke }]
export async function anListe(db, simdi, kosul) {
  const m = await simdiOynayan(db, simdi, kosul), idler = JSON.stringify([...m.keys()]);
  const l = m.size ? await oku(db, "SELECT s.id AS id, s.ad AS ad, s.bolum AS ileri, k.kod AS kod FROM json_each(?) x CROSS JOIN skor s ON s.id = x.value LEFT JOIN sira_kod k ON k.id = s.id", idler) : [];
  const u = m.size ? new Map((await oku(db, "SELECT u.id AS id, u.ulke AS ulke FROM json_each(?) x CROSS JOIN oyuncu_ulke u ON u.id = x.value", idler)).map((r) => [r.id, ulkeKodu(r.ulke)])) : new Map();
  return l.map((r) => ({ ...m.get(r.id), id: r.id, ad: r.ad ?? null, kod: r.kod == null ? null : String(r.kod).padStart(4, "0"), ileri: r.ileri ?? null, ulke: u.get(r.id) || null })).sort((a, b) => b.an - a.an);
}
