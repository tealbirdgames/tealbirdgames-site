// PANO TAKİP 1 (19.12.2026, Onur): yıldızla oyuncu takibi. Liste sunucuda: telefonda ve bilgisayarda aynı. Yalnız pano anahtarıyla yazılır; oyuncuya hiçbir etkisi yok.
export const TAKIP_YOLU = "/api/pano-takip", TAKIP_ENCOK = 200;
const SEMA = "CREATE TABLE IF NOT EXISTS pano_takip (id TEXT PRIMARY KEY, zaman INTEGER NOT NULL) WITHOUT ROWID";
const cevap = (durum, govde) => ({ durum, govde }), yokMu = (e) => /no such table/i.test(String(e && e.message));
export async function takipler(db) { try { return ((await db.prepare("SELECT id FROM pano_takip ORDER BY zaman DESC LIMIT " + TAKIP_ENCOK).all()).results || []).map((r) => r.id); } catch (e) { if (yokMu(e)) return []; throw e; } }
export async function takipYaz(db, id, ac, simdi) {
  await db.prepare(SEMA).run();
  if (!ac) { await db.prepare("DELETE FROM pano_takip WHERE id = ?").bind(id).run(); return cevap(200, { ok: true, takip: false }); }
  const n = (await db.prepare("SELECT COUNT(*) AS n FROM pano_takip").all()).results[0].n; if (n >= TAKIP_ENCOK) return cevap(409, { ok: false, hata: "dolu", mesaj: "En çok " + TAKIP_ENCOK + " oyuncu takip edilebilir." });
  const r = await db.prepare("INSERT INTO pano_takip (id, zaman) SELECT ?1, ?2 WHERE EXISTS (SELECT 1 FROM skor WHERE id = ?1) ON CONFLICT(id) DO NOTHING").bind(id, simdi).run();
  return cevap(200, { ok: true, takip: true, yeni: !!(r && r.meta && r.meta.changes) });
}
export async function takipSil(db, id) { try { await db.prepare("DELETE FROM pano_takip WHERE id = ?").bind(id).run(); } catch (e) { if (!yokMu(e)) throw e; } }      // oyuncu verisini silerken
