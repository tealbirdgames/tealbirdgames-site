// D1 (SQLite) → çekirdeğin depo arayüzü { al, yaz, sil, listele }. İSTEĞE BAĞLI: wrangler.toml'da VERITABANI bağlaması varsa kullanılır.
// D1 tek birincil kopyaya yazar ve okur: yazılan değer hemen görünür (KV'deki "sonunda tutarlılık" sorunu yok). Tablo ilk kullanımda kurulur.
let kuruldu = false;
export function d1Deposu(db) {
  const onb = new Map();                                    // k → JSON metni | null (yok)
  const hazir = async () => { if (kuruldu) return; await db.prepare("CREATE TABLE IF NOT EXISTS depo (k TEXT PRIMARY KEY, v TEXT NOT NULL)").run(); kuruldu = true; };
  const coz = (s) => { try { return JSON.parse(s); } catch { return null; } };
  return {
    al: async (k) => { if (onb.has(k)) { const s = onb.get(k); return s === null ? null : coz(s); } await hazir(); const r = await db.prepare("SELECT v FROM depo WHERE k = ?").bind(k).first(); onb.set(k, r ? r.v : null); return r ? coz(r.v) : null; },
    yaz: async (k, v) => { await hazir(); const s = JSON.stringify(v); await db.prepare("INSERT INTO depo (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(k, s).run(); onb.set(k, s); },
    sil: async (k) => { await hazir(); await db.prepare("DELETE FROM depo WHERE k = ?").bind(k).run(); onb.set(k, null); },
    listele: async (onek) => { await hazir(); const r = await db.prepare("SELECT k, v FROM depo WHERE k >= ? AND k < ? ORDER BY k").bind(onek, onek + "￿").all(); for (const x of r.results) if (!onb.has(x.k)) onb.set(x.k, x.v); return r.results.map((x) => x.k); }
  };
}
