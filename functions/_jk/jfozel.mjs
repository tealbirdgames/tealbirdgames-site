// 21 Dec 2026 (Cem: "panoya da düzenlemeleri ekler misin"): Jetfold-only numbers that Knock Shot's pano has no card for.
// OTA 1.0.46 sends three events: mk_sekme (Pul Marketi tab, s = one/kap/pul), fxq (graphics quality picked in Settings,
// s = auto/high/mid/low, a = level now 2/1/0) and fxq_oto (Automatic stepped down by itself, a = new level, b = measured fps).
// Read-only, straight from jf_ev (D1 ferrytales-challenge). Days are Turkey days (UTC+3).
const GUN = /^\d{4}-\d{2}-\d{2}$/;
const trBas = (g) => Date.UTC(+g.slice(0, 4), +g.slice(5, 7) - 1, +g.slice(8, 10)) - 3 * 3600e3;
const surumNo = (v) => String(v || '').split('.').map(Number).reduce((s, x) => s * 1000 + (x || 0), 0);
export async function jfOzel(db, sorgu, simdi = Date.now()) {
  const bugun = new Date(simdi + 3 * 3600e3).toISOString().slice(0, 10);
  let bas = String(sorgu.bas || ''), bit = String(sorgu.bit || '');
  if (!GUN.test(bas) || !GUN.test(bit) || bas > bit) { bit = bugun; bas = new Date(trBas(bugun) + 3 * 3600e3 - 6 * 86400e3).toISOString().slice(0, 10); }
  const t0 = trBas(bas), t1 = trBas(bit) + 86400e3;
  const q = (sql, ...p) => db.prepare(sql).bind(...p).all().then((r) => r.results || []);
  const [sekme, secim, oto, surum] = await Promise.all([
    q("SELECT s, COUNT(*) n, COUNT(DISTINCT u) k FROM jf_ev WHERE ev='mk_sekme' AND t>=? AND t<? GROUP BY s", t0, t1),
    // each player's latest pick up to the end of the range
    q("SELECT s, pf, COUNT(*) k FROM (SELECT u, s, pf, MAX(t) t FROM jf_ev WHERE ev='fxq' AND t<? GROUP BY u) GROUP BY s, pf", t1),
    q("SELECT a, pf, COUNT(DISTINCT u) k, ROUND(AVG(b)) fps FROM jf_ev WHERE ev='fxq_oto' AND t<? GROUP BY a, pf", t1),
    q("SELECT v, COUNT(DISTINCT u) k FROM jf_ev WHERE t>=? AND t<? GROUP BY v", t0, t1)
  ]);
  const yeni = surum.filter((r) => surumNo(r.v) >= surumNo('1.0.46')).reduce((s, r) => s + r.k, 0);
  const hepsi = surum.reduce((s, r) => s + r.k, 0);
  return { ok: true, bas, bit, olcumBas: '2026-12-21', surum: { yeni, hepsi }, sekme, secim, oto };
}
