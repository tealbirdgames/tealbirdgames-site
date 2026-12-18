// JETFOLD — PANO (8 Ara 2026; v2 15 Ara: inceleme cihazı ayıklama, dünyalar, lig, davetler). YALNIZ OKUR: jf_ev (oyun içi anonim sayaçlar), jf_oy (oyuncunun ilk günü), jf_err (hata raporları), tiklama (hedef jf_ios).
// Yetki Vapura panosuyla aynı: x-pano-anahtar = PANO_ANAHTAR. Yanıtta yalnız sayılar ve oyuncu tablosu için rastgele kurulum numarasının 6 harfi (ad, e-posta, reklam kimliği yok).
// v3 (16 Ara 2026, Onur'un Knock Shot panosundan): tarih aralığı (bugün/dün/7/14/30/özel), önceki dönemle karşılaştırma, 7. gün dönüşü, oyuncu tablosu, güncel içerik.
// Gün = İstanbul günü (kayıt anında sunucu yazar: jf_ev.g). Sonuç pano_sonuc'ta saklanır (sakla.mjs): 10 dk, "Yenile" ile 1 dk.
import { panoYetki } from "./pano.mjs";
import { sakli, saklaAd, kullanimUcu, SAKLA } from "./sakla.mjs";

export const JF_PANO_YOLU = "/api/pano-jetfold";
export const JF = { araliklar: [1, 7, 14, 30], varsayilan: 14, veriBas: "2026-12-08", enUzun: 92, canliDk: 15, surumGun: 2, zorEnAz: 5, ulke: 12 };
const trGun = (ms) => new Date(ms + 3 * 3600000).toISOString().slice(0, 10);
const gunKay = (g, n) => new Date(Date.parse(g + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const oku = async (db, sql, ...d) => { try { return (await db.prepare(sql).bind(...d).all()).results || []; } catch (e) { if (/no such table/i.test(String(e && e.message))) return []; throw e; } };
const OLAY = ["open", "lv_start", "lv_win", "lv_fail", "lv_leave", "hint", "continue", "ad_inter", "ad_reward", "iap", "sticker", "stat_on"];

const gunFark = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
const enKucuk = (a, b) => (a < b ? a : b);
export async function jetfoldHesap(db, R, simdi, guncel, inceleGoster) {
  const bugun = trGun(simdi), { bas, son } = R, gunSay = gunFark(bas, son) + 1, dun = gunKay(son, -1);
  const pbas = gunKay(bas, -gunSay), pson = gunKay(bas, -1), ust = enKucuk(gunKay(son, 1), bugun);
  const gunler = Array.from({ length: gunSay }, (_, i) => gunKay(bas, i));
  const tumGun = Array.from({ length: gunSay * 2 }, (_, i) => gunKay(pbas, i));
  // 15 Ara 2026: Apple inceleme cihazları (ABD, 1. bölümü hiç geçmeyen kurulumlar) varsayılan olarak sayılmaz; ?inceleme=1 ile dahil edilir
  const incU = (await oku(db, "SELECT u FROM jf_ev WHERE cc = 'US' GROUP BY u HAVING MAX(CASE WHEN lv < 100000 THEN lv ELSE 0 END) <= 1 AND SUM(CASE WHEN ev = 'lv_win' THEN 1 ELSE 0 END) = 0")).map((r) => r.u);
  const NX = " AND u NOT IN (SELECT value FROM json_each(?))", hx = JSON.stringify(inceleGoster ? [] : incU);

  // 1) günlük olay sayıları + oyun süresi (kazanılan/kaybedilen/yarım bırakılan bölümlerin saniyeleri)
  const olaylar = await oku(db, "SELECT g, ev, COUNT(*) AS n, COUNT(DISTINCT u) AS k, SUM(a) AS sa FROM jf_ev WHERE g >= ? AND g <= ?" + NX + " GROUP BY g, ev", pbas, son, hx);
  // 2) oyuncu-gün çiftleri (aktif oyuncu ve dönüş için); bir gün sonrası da okunur ki son kohortun dönüşü bilinsin
  const oyGun = await oku(db, "SELECT DISTINCT u, g FROM jf_ev WHERE g >= ? AND g <= ?" + NX + "", pbas, ust, hx);
  const ilkler = await oku(db, "SELECT u, ilk FROM jf_oy WHERE ilk >= ? AND ilk <= ?" + NX + "", gunKay(pbas, -7), son, hx);
  const toplamOy = (await oku(db, "SELECT COUNT(*) AS n FROM jf_oy WHERE 1 = 1" + NX + "", hx))[0];

  const G = new Map(tumGun.map((g) => [g, { gun: g, oyuncu: 0, yeni: 0, acilis: 0, kazanilan: 0, kaybedilen: 0, yarim: 0, sn: 0, ipucu: 0, devamEvet: 0, devamHayir: 0, gecis: 0, odullu: 0, satin: 0, sticker: 0, d1: null, d1Kohort: 0 }]));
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
    if (ert <= ust) {      // ertesi gün bitmese de bugüne kadar dönenler sayılır (bugünün kohortunun dönüşü yarın belli olur)
      const s2 = gunOy.get(ert) || new Set(); let ko = 0, don = 0;
      for (const u of s) if (ilkMap.get(u) === x.gun) { ko++; if (s2.has(u)) don++; }
      x.d1Kohort = ko; x.d1 = ko ? don / ko : null; x.d1Kesin = ert < bugun;
    }
  }
  const liste = gunler.map((g) => G.get(g)), onceki = tumGun.slice(0, gunSay).map((g) => G.get(g));
  const bg = G.get(son), dn = G.get(dun) || null;
  const butun = new Set(oyGun.filter((r) => r.g >= bas && r.g <= son).map((r) => r.u));
  const pButun = new Set(oyGun.filter((r) => r.g >= pbas && r.g <= pson).map((r) => r.u));
  const topP = (f) => onceki.reduce((a, x) => a + (x[f] || 0), 0);
  const karsi = { bas: pbas, son: pson, eksik: pbas < JF.veriBas, oyuncu: pButun.size, yeni: topP("yeni"), kazanilan: topP("kazanilan"), reklam: topP("gecis") + topP("odullu"), sn: topP("sn") };
  const top = (f) => liste.reduce((a, x) => a + (x[f] || 0), 0);
  // birleşik 1. gün dönüşü: kesinleşmiş kohortlar (ertesi günü bitmiş)
  let kK = 0, kD = 0; for (const x of liste) if (x.d1Kesin && x.d1Kohort) { kK += x.d1Kohort; kD += Math.round(x.d1 * x.d1Kohort); }

  // 3) şu an oynayanlar
  const canli = (await oku(db, "SELECT COUNT(DISTINCT u) AS k FROM jf_ev WHERE g >= ? AND t > ?" + NX + "", dun, simdi - JF.canliDk * 60000, hx))[0];

  // 4) bölümler (seçili aralık)
  const bl = await oku(db, "SELECT lv, ev, COUNT(*) AS n, COUNT(DISTINCT u) AS k, SUM(a) AS sa, SUM(c) AS sc FROM jf_ev WHERE g >= ? AND g <= ? AND ev IN ('lv_start','lv_win','lv_fail','lv_leave','hint','continue') AND lv > 0" + NX + " GROUP BY lv, ev", bas, son, hx);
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
  const vardi = await oku(db, "SELECT (m - 1) / 10 AS d, COUNT(*) AS n FROM (SELECT u, MAX(lv) AS m FROM jf_ev WHERE g >= ? AND g <= ? AND ev = 'lv_win'" + NX + " GROUP BY u) GROUP BY d ORDER BY d", bas, son, hx);

  // 6) reklam, satın alma, sticker türleri
  const odulTur = await oku(db, "SELECT s, COUNT(*) AS n FROM jf_ev WHERE g >= ? AND g <= ? AND ev = 'ad_reward'" + NX + " GROUP BY s", bas, son, hx);
  const stickerTur = await oku(db, "SELECT s, COUNT(*) AS n, COUNT(DISTINCT u) AS k FROM jf_ev WHERE g >= ? AND g <= ? AND ev = 'sticker'" + NX + " GROUP BY s ORDER BY n DESC LIMIT 40", bas, son, hx);

  // 7) sürümler (son 2 günde oynayanların EN SON sürümü: güncellemeyi alanlar), cihaz, ülke
  const surum = await oku(db, "SELECT v, pf, COUNT(*) AS k FROM (SELECT u, v, pf, MAX(t) AS son FROM jf_ev WHERE g >= ? AND g <= ?" + NX + " GROUP BY u) GROUP BY v, pf ORDER BY k DESC", gunKay(bugun, -(JF.surumGun - 1)), bugun, hx);
  const isletim = await oku(db, "SELECT os, COUNT(DISTINCT u) AS k FROM jf_ev WHERE g >= ? AND g <= ?" + NX + " GROUP BY os ORDER BY k DESC LIMIT 12", bas, son, hx);
  const ulke = await oku(db, "SELECT cc, COUNT(DISTINCT u) AS k FROM jf_ev WHERE g >= ? AND g <= ?" + NX + " GROUP BY cc ORDER BY k DESC LIMIT " + JF.ulke, bas, son, hx);
  const statAcan = await oku(db, "SELECT COUNT(DISTINCT u) AS k FROM jf_ev WHERE g >= ? AND g <= ? AND ev = 'stat_on'" + NX + "", bas, son, hx);

  // 8) hata raporları (jf_err; aralığın başından beri)
  const hBas = Date.parse(bas + "T00:00:00+03:00");
  const hataSurum = await oku(db, "SELECT v, COUNT(*) AS n FROM jf_err WHERE t >= ? GROUP BY v ORDER BY n DESC", hBas);
  const hataBas = await oku(db, "SELECT msg, v, kind, COUNT(*) AS n, MAX(t) AS son FROM jf_err WHERE t >= ? GROUP BY msg, v, kind ORDER BY n DESC LIMIT 8", hBas);
  const hataGun = await oku(db, "SELECT COUNT(*) AS n FROM jf_err WHERE t >= ?", simdi - 86400000);

  // 9) siteden App Store'a (Jetfold düğmesi)
  const tk = await oku(db, "SELECT gun, kaynak, say FROM tiklama WHERE hedef = 'jf_ios' AND gun >= ? AND gun <= ?", bas, son);
  const tkGun = new Map(gunler.map((g) => [g, 0])), tkKay = new Map();
  for (const r of tk) { if (tkGun.has(r.gun)) tkGun.set(r.gun, tkGun.get(r.gun) + r.say); tkKay.set(r.kaynak, (tkKay.get(r.kaynak) || 0) + r.say); }

  // 10) 15 Ara 2026 (pano v2): dünyalara göre ilerleme, lig, davetler, paylaşım, etkinlik
  const ilerMax = await oku(db, "SELECT u, MAX(lv) AS m FROM jf_ev WHERE ev = 'lv_win' AND lv < 100000 AND u IN (SELECT DISTINCT u FROM jf_ev WHERE g >= ? AND g <= ?)" + NX + " GROUP BY u", bas, son, hx);
  const dunyalar = Array.from({ length: 10 }, (_, i) => ({ d: i, girdi: ilerMax.filter((r) => r.m >= i * 30 || (i === 0 && r.m >= 1)).length, bitirdi: ilerMax.filter((r) => r.m >= (i + 1) * 30).length }));
  const ozelEv = await oku(db, "SELECT ev, COUNT(*) AS n, COUNT(DISTINCT u) AS k, AVG(a) AS aa FROM jf_ev WHERE g >= ? AND g <= ? AND ev IN ('tour_start','tour_done','tour_ad','tour_award','tour_inv','tour_inv_go','daily_inv','daily_inv_go','share','share_ps','evt_open')" + NX + " GROUP BY ev", bas, son, hx);
  const ozel = {}; for (const r of ozelEv) ozel[r.ev] = { n: r.n, k: r.k, ort: r.aa == null ? null : Math.round(r.aa) };
  const gunSayfa = await oku(db, "SELECT ev, COUNT(*) AS n, COUNT(DISTINCT u) AS k FROM jf_ev WHERE g >= ? AND g <= ? AND ev IN ('lv_start','lv_win') AND lv >= 100000 AND lv < 200000" + NX + " GROUP BY ev", bas, son, hx);
  const ligSonuc = await oku(db, "SELECT b, c, COUNT(*) AS n FROM jf_ev WHERE g >= ? AND g <= ? AND ev = 'tour_award'" + NX + " GROUP BY b, c", bas, son, hx);
  const ligSon = await oku(db, "SELECT u, ev, b, c FROM (SELECT u, MAX(t) AS son, ev, b, c FROM jf_ev WHERE ev IN ('tour_start','tour_award')" + NX + " GROUP BY u)", hx);
  const rutbe = [0, 0, 0, 0, 0]; for (const r of ligSon) { const k = r.ev === "tour_award" ? r.c : r.b; if (k >= 0 && k <= 4) rutbe[k]++; }
  const ligSure = await oku(db, "SELECT c AS tier, COUNT(*) AS n, AVG(a) AS ort, MIN(a) AS en FROM jf_ev WHERE g >= ? AND g <= ? AND ev = 'tour_done'" + NX + " GROUP BY c", bas, son, hx);
  const gs = Object.fromEntries(gunSayfa.map((r) => [r.ev, { n: r.n, k: r.k }]));

  // 11) 16 Ara 2026: 7. gün dönüşü — son tamamlanmış 7 kohort günü (7. günü dün ya da daha önce olanlar)
  const L7 = enKucuk(son, gunKay(bugun, -8)), K0 = gunKay(L7, -6);
  const k7 = L7 >= JF.veriBas ? await oku(db, "SELECT o.u AS u, o.ilk AS ilk, (SELECT COUNT(*) FROM jf_ev e WHERE e.u = o.u AND e.g = date(o.ilk, '+7 day')) AS d7 FROM jf_oy o WHERE o.ilk >= ? AND o.ilk <= ?" + NX.replace(/ u /g, " o.u "), enKucuk(K0, L7) < JF.veriBas ? JF.veriBas : K0, L7, hx) : [];
  const d7 = { kohort: k7.length, donen: k7.filter((r) => r.d7 > 0).length, bas: K0 < JF.veriBas ? JF.veriBas : K0, son: L7 };

  // 12) oyuncu tablosu (seçili aralıkta oynayanlar; en son görülene göre, en çok 300)
  const oyT = await oku(db, "SELECT u, MAX(t) AS st, COUNT(DISTINCT g) AS gun, SUM(CASE WHEN ev = 'lv_win' THEN 1 ELSE 0 END) AS w, SUM(CASE WHEN ev = 'ad_inter' THEN 1 ELSE 0 END) AS gi, SUM(CASE WHEN ev = 'ad_reward' THEN 1 ELSE 0 END) AS od, SUM(CASE WHEN ev = 'iap' THEN 1 ELSE 0 END) AS iap, SUM(CASE WHEN ev = 'tour_start' THEN 1 ELSE 0 END) AS lt, SUM(CASE WHEN ev = 'hint' THEN 1 ELSE 0 END) AS ip FROM jf_ev WHERE g >= ? AND g <= ?" + NX + " GROUP BY u ORDER BY st DESC LIMIT 300", bas, son, hx);
  const oyU = JSON.stringify(oyT.map((r) => r.u));
  const sonK = await oku(db, "SELECT u, v, pf, os, cc FROM (SELECT u, v, pf, os, cc, ROW_NUMBER() OVER (PARTITION BY u ORDER BY t DESC) AS rn FROM jf_ev WHERE g >= ? AND g <= ? AND u IN (SELECT value FROM json_each(?))) WHERE rn = 1", bas, son, oyU);
  const ilkK = await oku(db, "SELECT u, v FROM (SELECT u, v, ROW_NUMBER() OVER (PARTITION BY u ORDER BY t) AS rn FROM jf_ev WHERE u IN (SELECT value FROM json_each(?))) WHERE rn = 1", oyU);
  const ilkG = await oku(db, "SELECT u, ilk FROM jf_oy WHERE u IN (SELECT value FROM json_each(?))", oyU);
  const g14 = await oku(db, "SELECT DISTINCT u, g FROM jf_ev WHERE g >= ? AND g <= ? AND u IN (SELECT value FROM json_each(?))", gunKay(son, -13), son, oyU);
  const mSon = new Map(sonK.map((r) => [r.u, r])), mIlk = new Map(ilkK.map((r) => [r.u, r.v])), mIlkG = new Map(ilkG.map((r) => [r.u, r.ilk])), mMax = new Map(ilerMax.map((r) => [r.u, r.m]));
  const mLig = new Map(ligSon.map((r) => [r.u, r.ev === "tour_award" ? r.c : r.b])), m14 = new Map();
  for (const r of g14) { let a = m14.get(r.u); if (!a) m14.set(r.u, a = []); a.push(gunFark(gunKay(son, -13), r.g)); }
  const oyuncular = oyT.map((r) => { const x = mSon.get(r.u) || {}; return { k: String(r.u).slice(1, 7), st: r.st, ilk: mIlkG.get(r.u) || null, gun: r.gun, mx: mMax.get(r.u) || 0, w: r.w, gi: r.gi, od: r.od, iap: r.iap, lt: r.lt, ip: r.ip, v: x.v || null, v0: mIlk.get(r.u) || null, pf: x.pf || null, os: x.os || null, cc: x.cc || null, lig: mLig.has(r.u) ? mLig.get(r.u) : null, g14: (m14.get(r.u) || []).sort((a, b) => a - b) }; });

  // 13) güncel içerik: aktif oyuncular (son 2 gün, en son sürüm) + bu aralıktaki yeni oyuncuların ilk oturumu hangi içerikle
  const yeniO = oyuncular.filter((o) => o.ilk && o.ilk >= bas && o.ilk <= son);
  const ilkSurum = {}; for (const o of yeniO) ilkSurum[o.v0 || "?"] = (ilkSurum[o.v0 || "?"] || 0) + 1;
  const aktifT = surum.reduce((a, x) => a + x.k, 0), aktifG = surum.filter((x) => x.v === guncel).reduce((a, x) => a + x.k, 0);
  const icerik = { guncel, aktif: aktifT, aktifGuncel: aktifG, yeni: yeniO.length, yeniIlkEski: guncel ? yeniO.filter((o) => o.v0 && o.v0 !== guncel).length : null, yeniSonraGuncel: guncel ? yeniO.filter((o) => o.v0 && o.v0 !== guncel && o.v === guncel).length : null, ilkSurum: Object.entries(ilkSurum).map(([v, n]) => ({ v, n })).sort((a, b) => b.n - a.n) };

  // 14) 18 Ara 2026: pul ve market (OTA 1.0.34+). pul: a = kazanılan, b = bakiye, s = kaynak · pul_use: a = harcanan, s = yer (skin_<id> = kaplama alımı) · skin: kaplama takıldı
  const pulKaz = await oku(db, "SELECT s, COUNT(*) AS n, SUM(a) AS top, COUNT(DISTINCT u) AS k FROM jf_ev WHERE g >= ? AND g <= ? AND ev = 'pul'" + NX + " GROUP BY s", bas, son, hx);
  const pulHar = await oku(db, "SELECT s, COUNT(*) AS n, SUM(a) AS top, COUNT(DISTINCT u) AS k FROM jf_ev WHERE g >= ? AND g <= ? AND ev = 'pul_use'" + NX + " GROUP BY s", bas, son, hx);
  const pulTak = await oku(db, "SELECT s, COUNT(DISTINCT u) AS k FROM jf_ev WHERE g >= ? AND g <= ? AND ev = 'skin'" + NX + " GROUP BY s", bas, son, hx);
  const pulBak = await oku(db, "SELECT COUNT(*) AS k, AVG(b) AS ort, MAX(b) AS en FROM (SELECT u, b, MAX(t) AS st FROM jf_ev WHERE g >= ? AND g <= ? AND ev IN ('pul','pul_use')" + NX + " GROUP BY u)", bas, son, hx);
  const pul = { kazanc: pulKaz.map((r) => ({ s: r.s || "?", n: r.n, top: r.top || 0, k: r.k })), harcama: pulHar.map((r) => ({ s: r.s || "?", n: r.n, top: r.top || 0, k: r.k })),
    takilan: pulTak.map((r) => ({ s: r.s || "?", k: r.k })), sahip: (pulBak[0] && pulBak[0].k) || 0, ortBakiye: pulBak[0] && pulBak[0].ort != null ? Math.round(pulBak[0].ort) : null, enBakiye: (pulBak[0] && pulBak[0].en) || 0 };

  const kullanim = (await kullanimUcu(db, simdi)).govde;
  return { durum: 200, govde: {
    ok: true, bugunGun: bugun, aralik: gunSay, bas, son, aralikAd: R.ad || null, guncel, karsi, d7, oyuncular, icerik,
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
    pul,
  } };
}

// → { durum, govde }
export async function jetfoldPano(istek, db, ayar, simdi) {
  const y = panoYetki(istek.baslik, ayar); if (y) return y;
  if (istek.yontem !== "GET") return { durum: 405, govde: { ok: false, hata: "yontem", mesaj: "Yalnız GET." } };
  const bugun = trGun(simdi), q = istek.sorgu, tarih = (x) => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) && !isNaN(Date.parse(x + "T00:00:00Z"));
  let R;
  if (tarih(q.bas) && tarih(q.son) && q.bas <= q.son) {
    const sonG = q.son > bugun ? bugun : q.son; let basG = q.bas < JF.veriBas ? JF.veriBas : q.bas; if (basG > sonG) basG = sonG;
    if (gunFark(basG, sonG) + 1 > JF.enUzun) basG = gunKay(sonG, -(JF.enUzun - 1));
    R = { bas: basG, son: sonG, ad: q.ad === "dun" ? "dun" : "ozel" };
  } else {
    const n = Number(q.gun); const gunSay = JF.araliklar.includes(n) ? n : JF.varsayilan;
    R = { bas: gunKay(bugun, -(gunSay - 1)), son: bugun, ad: String(gunSay) };
  }
  const taze = istek.sorgu.taze === "1" || istek.sorgu.taze === "kart" ? istek.sorgu.taze : null;
  const inc = istek.sorgu.inceleme === "1";
  // 18 Ara 2026 (Onur'un pano raporu, 11. bölüm): biten günler değişmez → bugünü içermeyen aralık 24 saat saklanır ("Yenile" en sık saatte bir).
  // Okuma koruması: günlük D1 okuması sınırın %80'ini geçtiyse yeni hesap yapılmaz, son saklanan sonuç gösterilir (Knock Shot'ta pano kotayı doldurup oyunun sıralamasını durdurmuştu).
  const kapali = R.son < bugun, S = kapali ? { ...SAKLA, sn: 86400, tazeSn: 3600, kartSn: 3600 } : SAKLA;
  let koru = false; try { const k = (await kullanimUcu(db, simdi)).govde; koru = k && k.okumaSinir && k.bugun.okuma >= k.okumaSinir * 0.8; } catch (e) { koru = false; }
  const S2 = koru ? { ...S, sn: 1e12, tazeSn: 1e12, kartSn: 1e12 } : S;
  const o = await sakli(db, await saklaAd("jf3|" + R.bas + "|" + R.son + (inc ? "|i" : ""), ayar.panoAnahtar), simdi, taze, () => jetfoldHesap(db, R, simdi, ayar.guncel, inc), S2);
  if (o && o.govde && koru) o.govde = { ...o.govde, okumaKorumasi: true };
  return o;
}
export { OLAY };
