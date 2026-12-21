// KNOCK SHOT — OYUNCU ÜLKESİ (PANO ÜLKE 1). Cloudflare'in isteğe eklediği ülke kodu (request.cf.country, 2 harf) oyuncu başına saklanır.
// SAKLANAN: oyuncu kimliği → son görülen ülke, ilk görülen ülke, son görüldüğü gün (UTC). SAKLANMAYAN: IP, şehir, bölge, saat dilimi, ASN.
// YAZILDIĞI YER: başarılı /api/oynama, /api/kaydol, /api/skor (kimlik doğrulandıktan sonra; ek istek yok, yanıt değişmez). Ülke değişmediyse ve
//   gün aynıysa satır güncellenmez (yazma 0). Kod yoksa / "XX" / "T1" (Tor) / biçim dışıysa hiçbir şey yazılmaz.
// SİLME: oynamaSil → ulkeSil ("Verilerimi sil", /api/oynama-sil, yönetici silmesi hepsi oynamaSil'den geçer).
// SAKLAMA: oynamaBakim ile aynı eşik (son görülme günü eşikten eskiyse satır silinir).
// AYRI DOSYA: lib\cekirdek.mjs değişmez; eski tabloların sütunları değişmez (yeni tablo).

export const ULKE_BASLANGIC = "2026-11-26";            // panoda: "ülke bu günden beri tutuluyor"
export const SEMA_ULKE = [
  "CREATE TABLE IF NOT EXISTS oyuncu_ulke (id TEXT PRIMARY KEY, ulke TEXT NOT NULL, ilk TEXT NOT NULL, gun TEXT NOT NULL) WITHOUT ROWID",
  "CREATE INDEX IF NOT EXISTS oyuncu_ulke_gun ON oyuncu_ulke (gun)"
];
const kurulu = new WeakSet();
export async function ulkeHazir(db) { if (kurulu.has(db)) return; await db.batch(SEMA_ULKE.map((s) => db.prepare(s))); kurulu.add(db); }

// Cloudflare kodu → "TR" | null. XX: bilinmiyor, T1: Tor. Yalnız iki büyük harf.
export function ulkeKodu(v) {
  const k = typeof v === "string" ? v.trim().toUpperCase() : "";
  return /^[A-Z]{2}$/.test(k) && k !== "XX" && k !== "T1" ? k : null;
}

// oyuncunun ülkesini yaz (hata atmaz). gun: "YYYY-AA-GG" (UTC). → true: yazıldı / değişmedi, false: yazılmadı
export async function ulkeYaz(db, id, kod, gun) {
  const u = ulkeKodu(kod);
  if (!db || !u || typeof id !== "string" || !id || id.length > 64) return false;
  try {
    await ulkeHazir(db);
    await db.prepare("INSERT INTO oyuncu_ulke (id, ulke, ilk, gun) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET ulke = excluded.ulke, gun = MAX(oyuncu_ulke.gun, excluded.gun)"
      + " WHERE oyuncu_ulke.ulke <> excluded.ulke OR oyuncu_ulke.gun < excluded.gun").bind(id, u, u, gun).run();
    return true;
  } catch (e) { return false; }
}

const yokTablo = (e) => /no such table/i.test(String(e && e.message));
async function oku(db, sql, ...d) { try { return (await db.prepare(sql).bind(...d).all()).results || []; } catch (e) { if (yokTablo(e)) return []; throw e; } }

export async function ulkeSil(db, id) {
  if (!db) return 0;
  try { const r = await db.prepare("DELETE FROM oyuncu_ulke WHERE id = ?").bind(id).run(); return Number((r.meta && r.meta.changes) || 0); }
  catch (e) { if (yokTablo(e)) return 0; throw e; }
}
export async function ulkeBakim(db, esik) {                         // son görülme günü eşikten eski satırlar
  try { await db.prepare("DELETE FROM oyuncu_ulke WHERE gun < ?").bind(esik).run(); } catch (e) { if (!yokTablo(e)) throw e; }
}

// pano: id listesi → Map id → "TR" (tek sorgu, en çok 100 kimlik bir seferde)
export async function ulkeler(db, idler) {
  const m = new Map(), l = [...new Set(idler)].filter(Boolean);
  for (let i = 0; i < l.length; i += 100) for (const r of await oku(db, "SELECT x.value AS id, u.ulke AS ulke FROM json_each(?) x JOIN oyuncu_ulke u ON u.id = x.value", JSON.stringify(l.slice(i, i + 100)))) m.set(r.id, r.ulke);
  return m;
}
export async function ulkeTek(db, id) { return (await ulkeler(db, [id])).get(id) || null; }

// pano "Ülkeler" kutusu: ülkeye göre oyuncu (toplam) ve son 7 günde görülen (bugün dahil). İlk N + diğer.
export async function ulkelerUcu(db, bugun, gunKaydir, ilkN = 10) {
  const alt = gunKaydir(bugun, -6);
  const l = await oku(db, "SELECT ulke, COUNT(*) AS toplam, COALESCE(SUM(gun >= ?), 0) AS aktif7 FROM oyuncu_ulke u WHERE EXISTS(SELECT 1 FROM pano_huni_cihaz ph WHERE ph.id=u.id AND ph.oynadi=1) GROUP BY ulke ORDER BY toplam DESC, aktif7 DESC, ulke", alt);
  const ilk = l.slice(0, ilkN), kalan = l.slice(ilkN);
  const diger = { ulkeSayisi: kalan.length, toplam: kalan.reduce((a, x) => a + x.toplam, 0), aktif7: kalan.reduce((a, x) => a + x.aktif7, 0) };
  return { ok: true, bugun, baslangic: ULKE_BASLANGIC, ulkeSayisi: l.length, toplam: l.reduce((a, x) => a + x.toplam, 0), aktif7: l.reduce((a, x) => a + x.aktif7, 0),
    ulkeler: ilk.map((x) => ({ ulke: x.ulke, toplam: x.toplam, aktif7: x.aktif7 })), diger };
}
