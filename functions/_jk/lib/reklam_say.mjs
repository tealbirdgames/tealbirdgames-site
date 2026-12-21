// REKLAM SAYIM 1 (21.12.2026, Onur: "reklam izlemiyor diyoruz ama AdMob para yazıyor"): oyunun kendi reklam sayacı (reklam_sayac) reklam KAPANINCA yazılır; oyuncu
// reklam açıkken oyundan çıkarsa satır hiç gelmez. Reklam ağının gösterim anındaki gelir bildirimi (reklam_gelir) ise gelir ve AdMob ile tutar (20.12: 909 / 869).
// Kural: gün × oyuncu × reklam türü için ikisinin BÜYÜĞÜ sayılır (toplanmaz: aynı reklam iki kez sayılmaz). Yalnız okur; saklanan günlük özetler değişmez.
const TUR = "CASE g.yer WHEN 'gecis' THEN 'gecis_gosterildi' WHEN 'banner' THEN 'banner_gosterim' ELSE 'odullu_basladi' END";
// aralıkta sayacın EKSİK kaldığı gösterimler (reklam_sayac birincil anahtarı gun, id, olay ile başlar: satır başına birkaç okuma)
export const FARK_SQL = "SELECT y.gun AS gun, y.id AS id, y.olay AS olay, y.n - y.s AS n FROM (SELECT g.gun AS gun, g.id AS id, " + TUR + " AS olay, SUM(g.say) AS n,"
  + " COALESCE((SELECT SUM(s.say) FROM reklam_sayac s WHERE s.gun = g.gun AND s.id = g.id AND s.olay = " + TUR + "), 0) AS s FROM reklam_gelir g WHERE g.gun >= ? AND g.gun <= ? GROUP BY g.gun, g.id, " + TUR + ") y WHERE y.n > y.s";
export const GOSTERIM_SQL = "SELECT g.id AS id, g.gun AS gun, " + TUR + " AS olay, SUM(g.say) AS n FROM json_each(?) x CROSS JOIN reklam_gelir g ON g.id = x.value GROUP BY g.id, g.gun, " + TUR;
const oku = async (db, sql, ...p) => { try { return (await db.prepare(sql).bind(...p).all()).results || []; } catch (e) { if (/no such (table|column)/i.test(String(e && e.message))) return []; throw e; } };
export const eksikGosterim = async (db, lo, hi) => (await oku(db, FARK_SQL, lo, hi)).map((r) => ({ gun: r.gun, id: r.id, olay: r.olay, n: Number(r.n) || 0 }));
/* → Map id → Map gün → { gecis_gosterildi, odullu_basladi, banner_gosterim } (ağın bildirdiği gerçek gösterim) */
export async function gosterimler(db, idler) {
  const m = new Map(); if (!idler.length) return m;
  for (const r of await oku(db, GOSTERIM_SQL, JSON.stringify(idler))) { let a = m.get(r.id); if (!a) m.set(r.id, a = new Map()); let e = a.get(r.gun); if (!e) a.set(r.gun, e = {}); e[r.olay] = Number(r.n) || 0; }
  return m;
}
/* günlük özet satırlarına (reklamGun, sadeReklam) eksik gösterimleri ekler */
export async function eksikEkle(db, rk, lo, hi) {
  const t = new Map(); for (const r of await eksikGosterim(db, lo, hi)) { const a = r.gun + "|" + r.olay; t.set(a, (t.get(a) || 0) + r.n); }
  for (const [a, n] of t) { const i = a.indexOf("|"), gun = a.slice(0, i), olay = a.slice(i + 1); rk.reklamGun.push({ gun, olay, yer: "gelir", n }); const s = rk.sadeReklam.find((x) => x.gun === gun && x.olay === olay); if (s) s.n += n; else rk.sadeReklam.push({ gun, olay, n }); }
  return rk;
}
