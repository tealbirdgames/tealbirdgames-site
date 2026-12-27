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
  const [sekme, secim, oto, surum, tutar, teklif] = await Promise.all([
    q("SELECT s, COUNT(*) n, COUNT(DISTINCT u) k FROM jf_ev WHERE ev='mk_sekme' AND t>=? AND t<? GROUP BY s", t0, t1),
    // each player's latest pick up to the end of the range
    q("SELECT s, pf, COUNT(*) k FROM (SELECT u, s, pf, MAX(t) t FROM jf_ev WHERE ev='fxq' AND t<? GROUP BY u) GROUP BY s, pf", t1),
    q("SELECT a, pf, COUNT(DISTINCT u) k, ROUND(AVG(b)) fps FROM jf_ev WHERE ev='fxq_oto' AND t<? GROUP BY a, pf", t1),
    q("SELECT v, COUNT(DISTINCT u) k FROM jf_ev WHERE t>=? AND t<? GROUP BY v", t0, t1),
    // 1.0.77+: b = liste fiyatı (kuruş), s = "urun|PARA"
    q("SELECT s, pf, COUNT(*) n, COUNT(DISTINCT u) k, SUM(b) kurus FROM jf_ev WHERE ev='iap_tutar' AND b>0 AND s GLOB '?*|[A-Z][A-Z][A-Z]' AND t>=? AND t<? GROUP BY s, pf ORDER BY kurus DESC", t0, t1),
    // teklifler, uçuş hakkı, reklam engelleyici: olay + ayrıntı başına kez ve kişi
    q("SELECT ev, CASE WHEN ev='adb_retry' THEN a ELSE s END s, COUNT(*) n, COUNT(DISTINCT u) k FROM jf_ev WHERE g>=? AND g<=? AND ev IN ('offer','offer_red','iap_bas','iap','can','can_bitti','can_al','pul_eksik','adb_on','adb_wall','adb_retry','adb_off') GROUP BY 1, 2", bas, bit)
  ]);
  const yeni = surum.filter((r) => surumNo(r.v) >= surumNo('1.0.46')).reduce((s, r) => s + r.k, 0);
  const hepsi = surum.reduce((s, r) => s + r.k, 0);
  return { ok: true, bas, bit, olcumBas: '2026-12-21', surum: { yeni, hepsi }, sekme, secim, oto, tutar, teklif };
}

// 26 Ara 2026 (Cem: "insanların analizlerini net alamıyoruz"): yeni oyuncunun ilk 20 bölümdeki yolu. Knock Shot panosunda karşılığı yok; jf_ev + jf_oy'dan yalnız okur.
// Kişi = aralıkta İLK KEZ gelen kurulum. Mağaza denetim cihazı (ABD, iPhone ya da Android 11, hiç bölüm geçmemiş) sayılmaz; kaç tane olduğu `denetim` alanında. Okuma (g, ev) dizininden, sonuç 5 dakika bellekte.
const gunEk = (g, n) => new Date(Date.parse(g + 'T00:00:00Z') + n * 86400e3).toISOString().slice(0, 10);
const YOL_EV = ['lv_start', 'lv_win', 'lv_fail', 'yanlis', 'hint', 'lv_leave'];
let yolBellek = { k: '', t: 0, v: null };
export async function jfYol(db, sorgu, simdi = Date.now()) {
  const bugun = new Date(simdi + 3 * 3600e3).toISOString().slice(0, 10);
  let bas = String(sorgu.bas || ''), bit = String(sorgu.bit || '');
  if (!GUN.test(bas) || !GUN.test(bit) || bas > bit) { bit = bugun; bas = gunEk(bugun, -6); }
  if (bit > bugun) bit = bugun;
  const k = bas + '|' + bit; if (yolBellek.k === k && simdi - yolBellek.t < 300000 && sorgu.taze !== '1') return yolBellek.v;
  const q = (sql, ...p) => db.prepare(sql).bind(...p).all().then((r) => r.results || []);
  const [oy, bol, son, bugunOlay] = await Promise.all([
    // oyuncu başına: ülke, platform, sürüm, geçtiği en ileri bölüm, başladığı en ileri bölüm, geldiği günler, ilk gün sayfalarda geçen saniye (bir sayfa en çok 15 dk sayılır)
    q("SELECT e.u u, o.ilk ilk, MAX(e.cc) cc, MAX(e.pf) pf, MAX(e.os) os, MAX(e.ev = 'kaynak' AND (e.s LIKE 'google-ads|%' OR e.s LIKE 'meta|%' OR e.s LIKE 'tiktok|%')) reklamdan, MIN(CASE WHEN e.g = o.ilk THEN e.v END) v, MAX(CASE WHEN e.ev = 'lv_win' AND e.lv < 50000 THEN e.lv END) gecti, MAX(CASE WHEN e.ev = 'lv_start' AND e.lv < 50000 THEN e.lv END) girdi,"
      + " MAX(e.g = date(o.ilk, '+1 day')) ertesi, MAX(e.g > o.ilk) sonra, SUM(CASE WHEN e.ev IN ('lv_win', 'lv_leave') AND e.g = o.ilk THEN MIN(MAX(COALESCE(e.a, 0), 0), 900) END) sure, SUM(CASE WHEN e.ev IN ('ad_inter', 'ad_reward') THEN 1 ELSE 0 END) reklam"
      + " FROM jf_ev e JOIN jf_oy o ON o.u = e.u WHERE e.g >= ? AND o.ilk >= ? AND o.ilk <= ? GROUP BY e.u", bas, bas, bit),
    q("SELECT e.u u, e.lv lv, e.ev ev, COUNT(*) n, MIN(CASE WHEN e.ev = 'lv_win' THEN e.a END) sn FROM jf_ev e JOIN jf_oy o ON o.u = e.u WHERE e.g >= ? AND e.ev IN (" + YOL_EV.map(() => '?').join(', ') + ") AND e.lv BETWEEN 1 AND 20 AND o.ilk >= ? AND o.ilk <= ? GROUP BY e.u, e.lv, e.ev", bas, ...YOL_EV, bas, bit),
    q("SELECT t, rowid r FROM jf_ev ORDER BY rowid DESC LIMIT 1"),
    q("SELECT COUNT(*) n FROM jf_ev WHERE g = ?", bugun)
  ]);
  const denetim = (r) => r.cc === 'US' && !r.gecti && !r.reklamdan && (r.pf !== 'android' || !r.os || r.os === 'Android 11');      // kopru.mjs ile aynı kural
  const kisi = new Map(oy.filter((r) => !denetim(r)).map((r) => [r.u, r])), P = [...kisi.values()];
  const orta = (l) => { if (!l.length) return null; l.sort((a, b) => a - b); const m = l.length >> 1; return l.length % 2 ? l[m] : (l[m - 1] + l[m]) / 2; };
  const B = Array.from({ length: 20 }, (_, i) => ({ lv: i + 1, girdi: 0, gecti: 0, kaldi: 0, kaybetti: 0, yanlisKisi: 0, yanlis: 0, ipucu: 0, sn: [] }));
  for (const r of bol) { if (!kisi.has(r.u)) continue; const b = B[r.lv - 1];
    if (r.ev === 'lv_start') b.girdi++; else if (r.ev === 'lv_win') { b.gecti++; if (r.sn != null) b.sn.push(Math.min(r.sn, 1800)); } else if (r.ev === 'lv_fail') b.kaybetti++; else if (r.ev === 'yanlis') { b.yanlisKisi++; b.yanlis += r.n; } else if (r.ev === 'hint') b.ipucu++; }
  for (const r of P) if (r.girdi >= 1 && r.girdi <= 20 && !(r.gecti >= r.girdi)) B[r.girdi - 1].kaldi++;
  const ozet = (l) => { const d = l.filter((r) => r.ilk < bugun), s = l.filter((r) => r.sure > 0); return { n: l.length, b3: l.filter((r) => r.gecti >= 3).length, b6: l.filter((r) => r.gecti >= 6).length, b10: l.filter((r) => r.gecti >= 10).length, b20: l.filter((r) => r.gecti >= 20).length,
    ertesiN: d.length, ertesi: d.filter((r) => r.ertesi).length, sure: orta(s.map((r) => r.sure)), sureN: s.length, reklam: l.filter((r) => r.reklam > 0).length }; };
  const grup = (f) => { const m = new Map(); for (const r of P) { const a = f(r) || '?'; if (!m.has(a)) m.set(a, []); m.get(a).push(r); } return [...m.entries()].map(([ad, l]) => ({ ad, ...ozet(l) })).sort((a, b) => b.n - a.n).slice(0, 12); };
  const gunler = grup((r) => r.ilk).sort((a, b) => (a.ad < b.ad ? 1 : -1));
  const v = { ok: true, bas, bit, toplam: ozet(P), oynamadi: P.filter((r) => !r.girdi).length, denetim: oy.length - P.length, bolum: B.map((b) => ({ ...b, sn: orta(b.sn) })), ulke: grup((r) => r.cc), platform: grup((r) => r.pf), surum: grup((r) => r.v), gunler, bugunOlay: (bugunOlay[0] || {}).n || 0, gunSinir: 60000, sonKayit: (son[0] || {}).t || null, sonSatir: (son[0] || {}).r || 0 };
  yolBellek = { k, t: simdi, v }; return v;
}
