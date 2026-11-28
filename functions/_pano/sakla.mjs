// VAPURA PANO — sonuçları D1'de saklama + veritabanı kullanım sayacı (Onur'un "pano-d1-1" ve "pano-kart-yenile-1" çalışmasından uyarlandı, 28.11.2026).
//
// SAKLAMA: her kartın son hesabı pano_sonuc tablosunda durur. Bellekte tutmak canlıda işe yaramıyordu (her istek başka çalışma örneğine düşebilir).
//   olağan istek   → saklanan sonuç SAKLA.sn'den gençse o döner (1 satır okuma)
//   taze=1         → üst "Yenile": saklanan SAKLA.tazeSn'den eskiyse yeniden hesap
//   taze=kart      → kartın kendi "Yenile" düğmesi: SAKLA.kartSn'den eskiyse yeniden hesap
//   Yanıta "hesap" (ms) eklenir: kart "HH:MM'de hesaplandı" yazar.
// KULLANIM: yönlendirici her D1 sorgusunun meta.rows_read / rows_written değerini toplar; yanıttan sonra (waitUntil) d1_kullanim'a ekler.
//   Yaklaşıktır: yalnız bu kodun sorgularını sayar; çalışma örneği kapanırsa son birikim yazılmayabilir. Cloudflare paneli her zaman doğrudur.
export const SAKLA = { sn: 600, tazeSn: 60, kartSn: 5, silGun: 2, silOlasilik: 0.05 };
export const KULLANIM = { yazmaMs: 120000, yazmaSatir: 25000, okumaSinir: 5000000, yazmaSinir: 100000, silGun: 40 };

const kisaKarma = async (s) => { const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("vapura-pano-sakla-1:" + s))); return [...d.slice(0, 6)].map((x) => x.toString(16).padStart(2, "0")).join(""); };
// anahtar adı: karta özgü ad + pano anahtarının kısa karması (anahtar değişirse eski şifreli "k"ler kullanılmaz; anahtarın kendisi yazılmaz)
export async function saklaAd(ad, panoAnahtar) { return ad + "|" + (await kisaKarma(panoAnahtar || "")); }

export async function sakli(db, anahtar, simdi, taze, uret, S = SAKLA) {
  let satir = null;
  try { satir = await db.prepare("SELECT t, govde FROM pano_sonuc WHERE anahtar = ?").bind(anahtar).first(); } catch (e) { satir = null; }
  const sinir = taze === "kart" ? S.kartSn : taze === "1" ? S.tazeSn : S.sn, yas = satir ? simdi - satir.t : Infinity;
  if (satir && yas >= 0 && yas < sinir * 1000) {
    try { return { durum: 200, govde: { ...JSON.parse(satir.govde), hesap: satir.t, korundu: !!taze } }; } catch (e) { /* bozuk satır: yeniden hesap */ }
  }
  const o = await uret();
  if (o && o.durum === 200) {
    try {
      await db.prepare("INSERT OR REPLACE INTO pano_sonuc (anahtar, t, govde) VALUES (?, ?, ?)").bind(anahtar, simdi, JSON.stringify(o.govde)).run();
      if (Math.random() < S.silOlasilik) await db.prepare("DELETE FROM pano_sonuc WHERE t < ?").bind(simdi - S.silGun * 86400000).run();
    } catch (e) { /* saklanamadıysa yine cevap döner */ }
    o.govde = { ...o.govde, hesap: simdi };
  }
  return o;
}

/* ───────── kullanım sayacı ───────── */
let birik = { okuma: 0, yazma: 0, t: 0 };
const say = (m) => { if (!m) return; birik.okuma += Number(m.rows_read) || 0; birik.yazma += Number(m.rows_written) || 0; };
function sar(st) {
  return {
    _st: st,
    bind: (...a) => sar(st.bind(...a)),
    all: async () => { const r = await st.all(); say(r && r.meta); return r; },
    run: async () => { const r = await st.run(); say(r && r.meta); return r; },
    first: async (sutun) => { const r = await st.all(); say(r && r.meta); const x = r && r.results ? r.results[0] : undefined; return x === undefined ? null : sutun ? x[sutun] ?? null : x; },
    raw: async (o) => { const r = await st.raw(o); return r; },
  };
}
// D1 bağlamasını saran nesne: prepare / batch aynı, sayaç ekli
export function sayacli(db) {
  if (!db) return db;
  return {
    prepare: (q) => sar(db.prepare(q)),
    batch: async (l) => { const r = await db.batch(l.map((x) => (x && x._st) || x)); for (const x of r || []) say(x && x.meta); return r; },
    exec: (q) => db.exec(q),
  };
}
const trGun = (ms) => new Date(ms + 3 * 3600000).toISOString().slice(0, 10);      // Cloudflare günü UTC'de döner (03:00 TR); gün adı UTC
const utcGun = (ms) => new Date(ms).toISOString().slice(0, 10);
// yanıttan sonra çağrılır (waitUntil). Ham D1 ile yazar (kendi yazması sayılmaz).
export async function kullanimYaz(db, simdi, K = KULLANIM) {
  if (!db || (!birik.okuma && !birik.yazma)) return;
  if (birik.t && simdi - birik.t < K.yazmaMs && birik.okuma + birik.yazma < K.yazmaSatir) return;
  const o = birik.okuma, y = birik.yazma; birik = { okuma: 0, yazma: 0, t: simdi };
  try {
    await db.prepare("INSERT INTO d1_kullanim (gun, okuma, yazma) VALUES (?, ?, ?) ON CONFLICT(gun) DO UPDATE SET okuma = okuma + excluded.okuma, yazma = yazma + excluded.yazma").bind(utcGun(simdi), o, y).run();
    if (Math.random() < 0.02) await db.prepare("DELETE FROM d1_kullanim WHERE gun < ?").bind(utcGun(simdi - K.silGun * 86400000)).run();
  } catch (e) { birik.okuma += o; birik.yazma += y; }
}
export async function kullanimUcu(db, simdi, K = KULLANIM) {
  const bugun = utcGun(simdi), dun = utcGun(simdi - 86400000);
  let r = [];
  try { r = (await db.prepare("SELECT gun, okuma, yazma FROM d1_kullanim WHERE gun IN (?, ?)").bind(bugun, dun).all()).results || []; } catch (e) { r = []; }
  const bul = (g) => r.find((x) => x.gun === g) || { gun: g, okuma: 0, yazma: 0 };
  const b = bul(bugun), d = bul(dun);
  // sıfırlanma: bir sonraki UTC gece yarısı = 03:00 Türkiye
  const sifir = Date.parse(bugun + "T00:00:00Z") + 86400000;
  return { durum: 200, govde: { ok: true, bugun: { ...b, okuma: b.okuma + birik.okuma, yazma: b.yazma + birik.yazma }, dun: d, okumaSinir: K.okumaSinir, yazmaSinir: K.yazmaSinir, sifirlanma: sifir, yaklasik: true } };
}
export { trGun };
