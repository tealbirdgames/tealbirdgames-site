// JETFOLD — PANO (8 Ara 2026). YALNIZ OKUR: jf_ev (oyun içi anonim sayaçlar), jf_oy (oyuncunun ilk günü), jf_err (hata raporları), tiklama (hedef jf_ios).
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

export async function jetfoldHesap(db, gunSay, simdi, guncel) {
  const bugun = trGun(simdi), bas = gunKay(bugun, -(gunSay - 1)), dun = gunKay(bugun, -1);
  const gunler = Array.from({ length: gunSay }, (_, i) => gunKay(bas, i));

  // 1) günlük olay sayıları + oyun süresi (kazanılan/kaybedilen/yarım bırakılan bölümlerin saniyeleri)
  const olaylar = await oku(db, "SELECT g, ev, COUNT(*) AS n, COUNT(DISTINCT u) AS k, SUM(a) AS sa FROM jf_ev WHERE g >= ? AND g <= ? GROUP BY g, ev", bas, bugun);
  // 2) oyuncu-gün çiftleri (aktif oyuncu ve dönüş için); bir gün sonrası da okunur ki son kohortun dönüşü bilinsin
  const oyGun = await oku(db, "SELECT DISTINCT u, g FROM jf_ev WHERE g >= ? AND g <= ?", bas, bugun);
  const ilkler = await oku(db, "SELECT u, ilk FROM jf_oy WHERE ilk >= ? AND ilk <= ?", gunKay(bas, -7), bugun);
  const toplamOy = (await oku(db, "SELECT COUNT(*) AS n FROM jf_oy"))[0];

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
  const canli = (await oku(db, "SELECT COUNT(DISTINCT u) AS k FROM jf_ev WHERE g >= ? AND t > ?", dun, simdi - JF.canliDk * 60000))[0];

  // 4) bölümler (seçili aralık)
  const bl = await oku(db, "SELECT lv, ev, COUNT(*) AS n, COUNT(DISTINCT u) AS k, SUM(a) AS sa, SUM(c) AS sc FROM jf_ev WHERE g >= ? AND g <= ? AND ev IN ('lv_start','lv_win','lv_fail','lv_leave','hint','continue') AND lv > 0 GROUP BY lv, ev", bas, bugun);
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
  const vardi = await oku(db, "SELECT (m - 1) / 10 AS d, COUNT(*) AS n FROM (SELECT u, MAX(lv) AS m FROM jf_ev WHERE g >= ? AND g <= ? AND ev = 'lv_win' GROUP BY u) GROUP BY d ORDER BY d", bas, bugun);

  // 6) reklam, satın alma, sticker türleri
  const odulTur = await oku(db, "SELECT s, COUNT(*) AS n FROM jf_ev WHERE g >= ? AND g <= ? AND ev = 'ad_reward' GROUP BY s", bas, bugun);
  const stickerTur = await oku(db, "SELECT s, COUNT(*) AS n, COUNT(DISTINCT u) AS k FROM jf_ev WHERE g >= ? AND g <= ? AND ev = 'sticker' GROUP BY s ORDER BY n DESC LIMIT 40", bas, bugun);

  // 7) sürümler (son 2 günde oynayanların EN SON sürümü: güncellemeyi alanlar), cihaz, ülke
  const surum = await oku(db, "SELECT v, pf, COUNT(*) AS k FROM (SELECT u, v, pf, MAX(t) AS son FROM jf_ev WHERE g >= ? AND g <= ? GROUP BY u) GROUP BY v, pf ORDER BY k DESC", gunKay(bugun, -(JF.surumGun - 1)), bugun);
  const isletim = await oku(db, "SELECT os, COUNT(DISTINCT u) AS k FROM jf_ev WHERE g >= ? AND g <= ? GROUP BY os ORDER BY k DESC LIMIT 12", bas, bugun);
  const ulke = await oku(db, "SELECT cc, COUNT(DISTINCT u) AS k FROM jf_ev WHERE g >= ? AND g <= ? GROUP BY cc ORDER BY k DESC LIMIT " + JF.ulke, bas, bugun);
  const statAcan = await oku(db, "SELECT COUNT(DISTINCT u) AS k FROM jf_ev WHERE g >= ? AND g <= ? AND ev = 'stat_on'", bas, bugun);

  // 8) hata raporları (jf_err; aralığın başından beri)
  const hBas = Date.parse(bas + "T00:00:00+03:00");
  const hataSurum = await oku(db, "SELECT v, COUNT(*) AS n FROM jf_err WHERE t >= ? GROUP BY v ORDER BY n DESC", hBas);
  const hataBas = await oku(db, "SELECT msg, v, kind, COUNT(*) AS n, MAX(t) AS son FROM jf_err WHERE t >= ? GROUP BY msg, v, kind ORDER BY n DESC LIMIT 8", hBas);
  const hataGun = await oku(db, "SELECT COUNT(*) AS n FROM jf_err WHERE t >= ?", simdi - 86400000);

  // 9) siteden App Store'a (Jetfold düğmesi)
  const tk = await oku(db, "SELECT gun, kaynak, say FROM tiklama WHERE hedef = 'jf_ios' AND gun >= ? AND gun <= ?", bas, bugun);
  const tkGun = new Map(gunler.map((g) => [g, 0])), tkKay = new Map();
  for (const r of tk) { if (tkGun.has(r.gun)) tkGun.set(r.gun, tkGun.get(r.gun) + r.say); tkKay.set(r.kaynak, (tkKay.get(r.kaynak) || 0) + r.say); }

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
  } };
}

// → { durum, govde }
export async function jetfoldPano(istek, db, ayar, simdi) {
  const y = panoYetki(istek.baslik, ayar); if (y) return y;
  if (istek.yontem !== "GET") return { durum: 405, govde: { ok: false, hata: "yontem", mesaj: "Yalnız GET." } };
  const n = Number(istek.sorgu.gun); const gunSay = JF.araliklar.includes(n) ? n : JF.varsayilan;
  const taze = istek.sorgu.taze === "1" || istek.sorgu.taze === "kart" ? istek.sorgu.taze : null;
  return sakli(db, await saklaAd("jf|" + gunSay, ayar.panoAnahtar), simdi, taze, () => jetfoldHesap(db, gunSay, simdi, ayar.guncel));
}
export { OLAY };
