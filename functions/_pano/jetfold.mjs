// JETFOLD — PANO (8 Ara 2026; v2 15 Ara: inceleme cihazı ayıklama, dünyalar, lig, davetler). YALNIZ OKUR: jf_ev (oyun içi anonim sayaçlar), jf_oy (oyuncunun ilk günü), jf_err (hata raporları), tiklama (hedef jf_ios).
// Yetki Vapura panosuyla aynı: x-pano-anahtar = PANO_ANAHTAR. Yanıtta oyuncu kimliği YOKTUR; yalnız sayılar.
// Gün = İstanbul günü (kayıt anında sunucu yazar: jf_ev.g). Sonuç pano_sonuc'ta saklanır (sakla.mjs): 10 dk, "Yenile" ile 1 dk.
import { panoYetki } from "./pano.mjs";
import { sakli, saklaAd, kullanimUcu } from "./sakla.mjs";

export const JF_PANO_YOLU = "/api/pano-jetfold";
export const JF = { araliklar: [7, 14, 30], varsayilan: 14, canliDk: 15, surumGun: 2, zorEnAz: 5, ulke: 12 };
const trGun = (ms) => new Date(ms + 3 * 3600000).toISOString().slice(0, 10);
const gunKay = (g, n) => new Date(Date.parse(g + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const oku = async (db, sql, ...d) => { try { return (await db.prepare(sql).bind(...d).all()).results || []; } catch (e) { if (/no such table/i.test(String(e && e.message))) return []; throw e; } };
const OLAY = ["open", "lv_start", "lv_win", "lv_fail", "lv_leave", "hint", "continue", "ad_inter", "ad_reward", "iap", "sticker", "stat_on"];

export async function jetfoldHesap(db, gunSay, simdi, guncel, inceleGoster) {
  const bugun = trGun(simdi), bas = gunKay(bugun, -(gunSay - 1)), dun = gunKay(bugun, -1);
  const gunler = Array.from({ length: gunSay }, (_, i) => gunKay(bas, i));
  // 15 Ara 2026: Apple inceleme cihazları (ABD, 1. bölümü hiç geçmeyen kurulumlar) varsayılan olarak sayılmaz; ?inceleme=1 ile dahil edilir
  const incU = (await oku(db, "SELECT u FROM jf_ev WHERE cc = 'US' GROUP BY u HAVING MAX(CASE WHEN lv < 100000 THEN lv ELSE 0 END) <= 1 AND SUM(CASE WHEN ev = 'lv_win' THEN 1 ELSE 0 END) = 0")).map((r) => r.u);
  const NX = " AND u NOT IN (SELECT value FROM json_each(?))", hx = JSON.stringify(inceleGoster ? [] : incU);

  // 1) günlük olay sayıları + oyun süresi (kazanılan/kaybedilen/yarım bırakılan bölümlerin saniyeleri)
  const olaylar = await oku(db, "SELECT g, ev, COUNT(*) AS n, COUNT(DISTINCT u) AS k, SUM(a) AS sa FROM jf_ev WHERE g >= ? AND g <= ?" + NX + " GROUP BY g, ev", bas, bugun, hx);
  // 2) oyuncu-gün çiftleri (aktif oyuncu ve dönüş için); bir gün sonrası da okunur ki son kohortun dönüşü bilinsin
  const oyGun = await oku(db, "SELECT DISTINCT u, g FROM jf_ev WHERE g >= ? AND g <= ?" + NX + "", bas, bugun, hx);
  const ilkler = await oku(db, "SELECT u, ilk FROM jf_oy WHERE ilk >= ? AND ilk <= ?" + NX + "", gunKay(bas, -7), bugun, hx);
  const toplamOy = (await oku(db, "SELECT COUNT(*) AS n FROM jf_oy WHERE 1 = 1" + NX + "", hx))[0];

  const G = new Map(gunler.map((g) => [g, { gun: g, oyuncu: 0, yeni: 0, acilis: 0, kazanilan: 0, kaybedilen: 0, yarim: 0, sn: 0, ipucu: 0, devamEvet: 0, devamHayir: 0, gecis: 0, odullu: 0, satin: 0, sticker: 0, d1: null, d1Kohort: 0 }]));
  for (const r of olaylar) {
    const x = G.get(r.g); if (!x) continue;
    if (r.ev === "open") x.acilis += r.n;
    else if (r.ev === "lv_win") { x.kazanilan += r.n; x.sn += r.sa || 0; }
    else if (r.ev === "lv_fail") { x.kaybedilen += r.n; x.sn += r.sa || 0; }
    else if (r.ev === "lv_leave") { x.yarim += r.n; x.sn += r.sa || 0; }
    else if (r.ev === "hint") x.ipucu += r.n;
    else if (r.ev === "continue") { x.devamEvet += r.sa || 0; x.devamHayir += r.n - (r.sa || 0); }
    else if (r.ev === "ad_inter") x.gecis += r.n;
    else if (r.ev === "ad_reward") x.odullu += r.n;
    else if (r.ev === "iap") x.satin += r.n;
    else if (r.ev === "sticker") x.sticker += r.n;
  }
  const gunOy = new Map(); for (const r of oyGun) { let s = gunOy.get(r.g); if (!s) gunOy.set(r.g, s = new Set()); s.add(r.u); }
  const ilkMap = new Map(ilkler.map((r) => [r.u, r.ilk]));
  for (const x of G.values()) {
    const s = gunOy.get(x.gun) || new Set(); x.oyuncu = s.size;
    let yeni = 0; for (const u of s) if (ilkMap.get(u) === x.gun) yeni++; x.yeni = yeni;
    const ert = gunKay(x.gun, 1);
    if (ert <= bugun) {      // ertesi gün bitmese de bugüne kadar dönenler sayılır (bugünün kohortunun dönüşü yarın belli olur)
      const s2 = gunOy.get(ert) || new Set(); let ko = 0, don = 0;
      for (const u of s) if (ilkMap.get(u) === x.gun) { ko++; if (s2.has(u)) don++; }
      x.d1Kohort = ko; x.d1 = ko ? don / ko : null; x.d1Kesin = ert < bugun;
    }
  }
  const liste = [...G.values()];
  const bg = G.get(bugun), dn = G.get(dun) || null;
  const butun = new Set(oyGun.map((r) => r.u));
  const top = (f) => liste.reduce((a, x) => a + (x[f] || 0), 0);
  // birleşik 1. gün dönüşü: kesinleşmiş kohortlar (ertesi günü bitmiş)
  let kK = 0, kD = 0; for (const x of liste) if (x.d1Kesin && x.d1Kohort) { kK += x.d1Kohort; kD += Math.round(x.d1 * x.d1Kohort); }

  // 3) şu an oynayanlar
  const canli = (await oku(db, "SELECT COUNT(DISTINCT u) AS k FROM jf_ev WHERE g >= ? AND t > ?" + NX + "", dun, simdi - JF.canliDk * 60000, hx))[0];

  // 4) bölümler (seçili aralık)
  const bl = await oku(db, "SELECT lv, ev, COUNT(*) AS n, COUNT(DISTINCT u) AS k, SUM(a) AS sa, SUM(c) AS sc FROM jf_ev WHERE g >= ? AND g <= ? AND ev IN ('lv_start','lv_win','lv_fail','lv_leave','hint','continue') AND lv > 0" + NX + " GROUP BY lv, ev", bas, bugun, hx);
  const B = new Map();
  const bAl = (lv) => { let b = B.get(lv); if (!b) B.set(lv, b = { lv, oyuncu: 0, deneme: 0, kazanan: 0, kazanma: 0, kaybetme: 0, yarim: 0, snKazan: 0, ipucu: 0, devamTeklif: 0, devamEvet: 0 }); return b; };
  for (const r of bl) {
    const b = bAl(r.lv);
    if (r.ev === "lv_start") { b.oyuncu = Math.max(b.oyuncu, r.k); b.deneme += r.n; }
    else if (r.ev === "lv_win") { b.kazanma += r.n; b.kazanan = r.k; b.snKazan = r.n ? (r.sa || 0) / r.n : 0; }
    else if (r.ev === "lv_fail") b.kaybetme += r.n;
    else if (r.ev === "lv_leave") b.yarim += r.n;
    else if (r.ev === "hint") b.ipucu += r.n;
    else if (r.ev === "continue") { b.devamTeklif += r.n; b.devamEvet += r.sa || 0; }
  }
  const bolumler = [...B.values()].sort((a, b) => a.lv - b.lv).map((b) => {
    const biten = b.kazanma + b.kaybetme;
    return { ...b, oyuncu: Math.max(b.oyuncu, b.kazanan), kazanmaOran: biten ? b.kazanma / biten : null, snKazan: Math.round(b.snKazan) };
  });
  const zorlar = bolumler.filter((b) => b.kazanma + b.kaybetme >= JF.zorEnAz && b.kazanmaOran != null).sort((a, b) => a.kazanmaOran - b.kazanmaOran).slice(0, 8);
  const birakilan = bolumler.filter((b) => b.yarim > 0).sort((a, b) => b.yarim - a.yarim).slice(0, 8);

  // 5) oyuncuların vardığı yer: her oyuncunun bu aralıkta kazandığı en yüksek bölüm (10'luk dilimler)
  const vardi = await oku(db, "SELECT (m - 1) / 10 AS d, COUNT(*) AS n FROM (SELECT u, MAX(lv) AS m FROM jf_ev WHERE g >= ? AND g <= ? AND ev = 'lv_win'" + NX + " GROUP BY u) GROUP BY d ORDER BY d", bas, bugun, hx);

  // 6) reklam, satın alma, sticker türleri
  const odulTur = await oku(db, "SELECT s, COUNT(*) AS n FROM jf_ev WHERE g >= ? AND g <= ? AND ev = 'ad_reward'" + NX + " GROUP BY s", bas, bugun, hx);
  const stickerTur = await oku(db, "SELECT s, COUNT(*) AS n, COUNT(DISTINCT u) AS k FROM jf_ev WHERE g >= ? AND g <= ? AND ev = 'sticker'" + NX + " GROUP BY s ORDER BY n DESC LIMIT 40", bas, bugun, hx);

  // 7) sürümler (son 2 günde oynayanların EN SON sürümü: güncellemeyi alanlar), cihaz, ülke
  const surum = await oku(db, "SELECT v, pf, COUNT(*) AS k FROM (SELECT u, v, pf, MAX(t) AS son FROM jf_ev WHERE g >= ? AND g <= ?" + NX + " GROUP BY u) GROUP BY v, pf ORDER BY k DESC", gunKay(bugun, -(JF.surumGun - 1)), bugun, hx);
  const isletim = await oku(db, "SELECT os, COUNT(DISTINCT u) AS k FROM jf_ev WHERE g >= ? AND g <= ?" + NX + " GROUP BY os ORDER BY k DESC LIMIT 12", bas, bugun, hx);
  const ulke = await oku(db, "SELECT cc, COUNT(DISTINCT u) AS k FROM jf_ev WHERE g >= ? AND g <= ?" + NX + " GROUP BY cc ORDER BY k DESC LIMIT " + JF.ulke, bas, bugun, hx);
  const statAcan = await oku(db, "SELECT COUNT(DISTINCT u) AS k FROM jf_ev WHERE g >= ? AND g <= ? AND ev = 'stat_on'" + NX + "", bas, bugun, hx);

  // 8) hata raporları (jf_err; aralığın başından beri)
  const hBas = Date.parse(bas + "T00:00:00+03:00");
  const hataSurum = await oku(db, "SELECT v, COUNT(*) AS n FROM jf_err WHERE t >= ? GROUP BY v ORDER BY n DESC", hBas);
  const hataBas = await oku(db, "SELECT msg, v, kind, COUNT(*) AS n, MAX(t) AS son FROM jf_err WHERE t >= ? GROUP BY msg, v, kind ORDER BY n DESC LIMIT 8", hBas);
  const hataGun = await oku(db, "SELECT COUNT(*) AS n FROM jf_err WHERE t >= ?", simdi - 86400000);

  // 9) siteden App Store'a (Jetfold düğmesi)
  const tk = await oku(db, "SELECT gun, kaynak, say FROM tiklama WHERE hedef = 'jf_ios' AND gun >= ? AND gun <= ?", bas, bugun);
  const tkGun = new Map(gunler.map((g) => [g, 0])), tkKay = new Map();
  for (const r of tk) { if (tkGun.has(r.gun)) tkGun.set(r.gun, tkGun.get(r.gun) + r.say); tkKay.set(r.kaynak, (tkKay.get(r.kaynak) || 0) + r.say); }

  // 10) 15 Ara 2026 (pano v2): dünyalara göre ilerleme, lig, davetler, paylaşım, etkinlik
  const ilerMax = await oku(db, "SELECT MAX(lv) AS m FROM jf_ev WHERE ev = 'lv_win' AND lv < 100000 AND u IN (SELECT DISTINCT u FROM jf_ev WHERE g >= ? AND g <= ?)" + NX + " GROUP BY u", bas, bugun, hx);
  const dunyalar = Array.from({ length: 10 }, (_, i) => ({ d: i, girdi: ilerMax.filter((r) => r.m >= i * 30 || (i === 0 && r.m >= 1)).length, bitirdi: ilerMax.filter((r) => r.m >= (i + 1) * 30).length }));
  const ozelEv = await oku(db, "SELECT ev, COUNT(*) AS n, COUNT(DISTINCT u) AS k, AVG(a) AS aa FROM jf_ev WHERE g >= ? AND g <= ? AND ev IN ('tour_start','tour_done','tour_ad','tour_award','tour_inv','tour_inv_go','daily_inv','daily_inv_go','share','share_ps','evt_open')" + NX + " GROUP BY ev", bas, bugun, hx);
  const ozel = {}; for (const r of ozelEv) ozel[r.ev] = { n: r.n, k: r.k, ort: r.aa == null ? null : Math.round(r.aa) };
  const gunSayfa = await oku(db, "SELECT ev, COUNT(*) AS n, COUNT(DISTINCT u) AS k FROM jf_ev WHERE g >= ? AND g <= ? AND ev IN ('lv_start','lv_win') AND lv >= 100000 AND lv < 200000" + NX + " GROUP BY ev", bas, bugun, hx);
  const ligSonuc = await oku(db, "SELECT b, c, COUNT(*) AS n FROM jf_ev WHERE g >= ? AND g <= ? AND ev = 'tour_award'" + NX + " GROUP BY b, c", bas, bugun, hx);
  const ligSon = await oku(db, "SELECT ev, b, c FROM (SELECT u, MAX(t) AS son, ev, b, c FROM jf_ev WHERE ev IN ('tour_start','tour_award')" + NX + " GROUP BY u)", hx);
  const rutbe = [0, 0, 0, 0, 0]; for (const r of ligSon) { const k = r.ev === "tour_award" ? r.c : r.b; if (k >= 0 && k <= 4) rutbe[k]++; }
  const ligSure = await oku(db, "SELECT c AS tier, COUNT(*) AS n, AVG(a) AS ort, MIN(a) AS en FROM jf_ev WHERE g >= ? AND g <= ? AND ev = 'tour_done'" + NX + " GROUP BY c", bas, bugun, hx);
  const gs = Object.fromEntries(gunSayfa.map((r) => [r.ev, { n: r.n, k: r.k }]));

  const kullanim = (await kullanimUcu(db, simdi)).govde;
  return { durum: 200, govde: {
    ok: true, bugunGun: bugun, aralik: gunSay, guncel,
    ozet: {
      canli: (canli && canli.k) || 0,
      bugun: bg, dun: dn,
      araOyuncu: butun.size, toplamOyuncu: (toplamOy && toplamOy.n) || 0,
      d1: kK ? kD / kK : null, d1Kohort: kK,
      kazanilan: top("kazanilan"), kaybedilen: top("kaybedilen"), yarim: top("yarim"), sn: top("sn"), ipucu: top("ipucu"),
      gecis: top("gecis"), odullu: top("odullu"), satin: top("satin"), sticker: top("sticker"),
      devamEvet: top("devamEvet"), devamHayir: top("devamHayir"), statAcan: (statAcan[0] && statAcan[0].k) || 0,
    },
    gunler: liste, bolumler, zorlar, birakilan,
    vardi: vardi.map((r) => ({ dilim: r.d, n: r.n })),
    odulTur, stickerTur, surum, isletim, ulke,
    hata: { surum: hataSurum, bas: hataBas.map((r) => ({ ...r, msg: String(r.msg || "").slice(0, 160) })), son24: (hataGun[0] && hataGun[0].n) || 0 },
    tiklama: { gunler: gunler.map((g) => ({ gun: g, ios: tkGun.get(g) })), kaynaklar: [...tkKay].map(([kaynak, n]) => ({ kaynak, n })).sort((a, b) => b.n - a.n) },
    kullanim,
    dunyalar, ozel,
    gunSayfa: { basla: gs.lv_start || { n: 0, k: 0 }, bitir: gs.lv_win || { n: 0, k: 0 } },
    lig: { rutbe, sonuc: ligSonuc.map((r) => ({ eski: r.b, yeni: r.c, n: r.n })), sure: ligSure.map((r) => ({ tier: r.tier, n: r.n, ort: Math.round(r.ort || 0), en: r.en })) },
    inceleme: { gizli: !inceleGoster, n: incU.length },
  } };
}

// → { durum, govde }
export async function jetfoldPano(istek, db, ayar, simdi) {
  const y = panoYetki(istek.baslik, ayar); if (y) return y;
  if (istek.yontem !== "GET") return { durum: 405, govde: { ok: false, hata: "yontem", mesaj: "Yalnız GET." } };
  const n = Number(istek.sorgu.gun); const gunSay = JF.araliklar.includes(n) ? n : JF.varsayilan;
  const taze = istek.sorgu.taze === "1" || istek.sorgu.taze === "kart" ? istek.sorgu.taze : null;
  const inc = istek.sorgu.inceleme === "1";
  return sakli(db, await saklaAd("jf2|" + gunSay + (inc ? "|i" : ""), ayar.panoAnahtar), simdi, taze, () => jetfoldHesap(db, gunSay, simdi, ayar.guncel, inc));
}
export { OLAY };
