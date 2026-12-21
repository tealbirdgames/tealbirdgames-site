// KNOCK SHOT — PANO D1 AZALT 1 (17.12.2026): panonun D1 okumasını kısar. İki parça:
//
// 1) GÜNLÜK ÖZET (pano_gun_ozet): tamamlanmış günlerin (Türkiye günü, dünden geriye) pano sayıları BİR KEZ hesaplanıp saklanır, bir daha taranmaz.
//    - Saklanan gün yoksa bir kez doldurulur (eksik günler bitişik parçalar hâlinde, tek tarama ile).
//    - Dün ilk kez "geçici" (kesin=0) yazılır; gün iki gün geride kalınca BİR KEZ daha hesaplanıp "kesin" olur (geç gelen paketler için).
//      Kesinleştikten sonra gelen çok geç kayıtlar (en çok 14 gün geriden kabul edilir) özete girmez: küçük ve bilinen fark.
//    - BUGÜN her açılışta yalnız bugünün satırlarından hesaplanır (oynama_paket.gun >= bugün, dizinden); sonuç pano_sonuc'ta canliSn saniye paylaşılır.
//    - Türler: "oy1" = oyuncu × bölüm × mod × sürüm grupları (oynama kayıtları), "rk1" = reklam / satın alma sayaçları,
//              "ilk1" = o gün İLK KEZ görünen oyuncular (ilk gün dizini; ILK_SQL'in yerine).
// 2) KORUMA %80: hesap geneli günlük okuma korumaSinir'e (4.000.000 = %80) ulaşınca pano ağır hesapları DURUR: saklanan son sonuç döner
//    (yaşı ne olursa olsun), yeni tarama yapılmaz, yanıtta koruma bilgisi olur ("Veritabanı günlük sınıra yakın, sayılar HH:MM itibarıyla").
//    Ölçüm: Cloudflare GraphQL d1AnalyticsAdaptiveGroups (hesap geneli, bütün veritabanları) — ortamda CF_ANALITIK_JETON (gizli, yalnız
//    "Account Analytics: Read") ve CF_HESAP_KIMLIK varsa. Yoksa sunucunun kendi sayacı (d1_kullanim; yalnız bu veritabanı, yaklaşık) daha
//    düşük bir sınırla (sayacSinir) kullanılır. Ölçüm 5 dk saklanır. Oyunun uçlarına (sıralama, hesap, satın alma, sayaçlar) DOKUNMAZ.
// TOPLAM KAYITLI OYUNCU: oyundaki sıralamayla aynı tanım (skor_bolum toplamı + bugün sira_kod dizininden) — PANO DÜZELT 2.
import { sakli, SAKLA, SAKLA_OKU_SQL, SAKLA_YAZ_SQL, SEMA_SAKLA } from "./pano_sakla.mjs";
import { KULLANIM_OKU_SQL, bellektekiBirikim } from "./d1kullanim.mjs";
import { HUNI_SQL } from "./huni.mjs";
import * as PANO from "./oynama_aralik.mjs";      // ARALIK_SQL / aralikBag (pano.mjs ile aynı)

export const OZET = { canliSn: 120, yazDilim: 40, geriPay: 14 };
import { paketle, coz, SIKISTIR } from "./sikistir.mjs";      // PANO KAPANIS 1
export const KORUMA = { sinir: 5000000, ucretliSinir: 833000000, korumaSinir: 4000000, sayacSinir: 3000000, olcumSn: 300, bellekSn: 60, zamanAsimiMs: 3000 };
export const KORUMA_MESAJ = "Pano bugün alışılmadık kadar çok okuma yaptı: yeni hesap yapılmıyor, en son saklanan sayılar gösteriliyor (03:00'te sıfırlanır).";
export const SEMA_OZET = ["CREATE TABLE IF NOT EXISTS pano_gun_ozet (anahtar TEXT NOT NULL, gun TEXT NOT NULL, deger_json TEXT NOT NULL, zaman INTEGER NOT NULL, kesin INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (anahtar, gun)) WITHOUT ROWID"];
// PANO DÜZELT 2: GEÇ GELEN SATIR. Oyun 14 güne kadar geriden kayıt kabul eder (çevrim dışı kuyruk: oynama, reklam, satın alma gunGeri 14).
//   Kesinleşmiş (kesin=1) bir güne sonradan satır gelirse o gün(ler) "geçici"ye döner → pano bir sonraki açılışta YALNIZ o günleri yeniden hesaplar.
//   Yalnız geç satırda (dünden eski) ve yalnız kesin=1 özet satırlarına dokunur; bugünkü normal yazmalara ek okuma yok.
//   oy1: paketteki en eski günden paketin gününe kadar; ilk1: en eski günden sonrası hepsi (ilk gün öne kayabilir).
//   Tablo kurulumundan AYRI, tek tek kurulur (sayaç tablosu olmayan ortamda özet yine çalışır).
export const SEMA_OZET_TETIK = [
  "CREATE TRIGGER IF NOT EXISTS pgo_oynama_gec AFTER INSERT ON oynama_paket WHEN json_valid(NEW.veri) AND (SELECT MIN(json_extract(value, '$[1]')) FROM json_each(NEW.veri)) <= date('now', '+3 hours', '-1 day') BEGIN"
    + " UPDATE pano_gun_ozet SET kesin = 0 WHERE anahtar = 'oy1' AND kesin = 1 AND gun >= (SELECT MIN(json_extract(value, '$[1]')) FROM json_each(NEW.veri)) AND gun <= NEW.gun;"
    + " UPDATE pano_gun_ozet SET kesin = 0 WHERE anahtar = 'ilk1' AND kesin = 1 AND gun >= (SELECT MIN(json_extract(value, '$[1]')) FROM json_each(NEW.veri)); END",
  ...["reklam_sayac", "satin_sayac"].flatMap((t) => ["INSERT", "UPDATE"].map((o) => "CREATE TRIGGER IF NOT EXISTS pgo_" + t + "_gec_" + o.toLowerCase() + " AFTER " + o + " ON " + t
    + " WHEN NEW.gun <= date('now', '+3 hours', '-1 day') BEGIN UPDATE pano_gun_ozet SET kesin = 0 WHERE anahtar = 'rk1' AND gun = NEW.gun AND kesin = 1; END")),
  // PANO REKLAM GETİRİ 1: oyuncu başına reklam / satın alma / dağıtılmış AdMob geliri özeti (rkk1). AdMob dağıtımı (pano_gelir_oyuncu) günler sonra yazılır.
  ...[["reklam_sayac", "INSERT"], ["reklam_sayac", "UPDATE"], ["satin_sayac", "INSERT"], ["satin_sayac", "UPDATE"], ["pano_gelir_oyuncu", "INSERT"]].map(([t, o]) => "CREATE TRIGGER IF NOT EXISTS pgo_rkk_" + t + "_" + o.toLowerCase()
    + " AFTER " + o + " ON " + t + " WHEN NEW.gun <= date('now', '+3 hours', '-1 day') BEGIN UPDATE pano_gun_ozet SET kesin = 0 WHERE anahtar = 'rkk1' AND gun = NEW.gun AND kesin = 1; END")];
export const OZET_OKU_SQL = "SELECT gun, deger_json, kesin FROM pano_gun_ozet WHERE anahtar = ? AND gun >= ? AND gun <= ?";
export const OZET_YAZ_SQL = "INSERT INTO pano_gun_ozet (anahtar, gun, deger_json, zaman, kesin) VALUES (?, ?, ?, ?, ?) ON CONFLICT(anahtar, gun) DO UPDATE SET deger_json = excluded.deger_json, zaman = excluded.zaman, kesin = excluded.kesin";

const gunMs = (g) => Date.UTC(+g.slice(0, 4), +g.slice(5, 7) - 1, +g.slice(8, 10));
export const gunEkle = (g, n) => new Date(gunMs(g) + n * 86400000).toISOString().slice(0, 10);
export const gunTr = (ms) => new Date(ms + 3 * 3600000).toISOString().slice(0, 10);
const gunler = (lo, hi) => { const l = []; for (let g = lo; g <= hi; g = gunEkle(g, 1)) l.push(g); return l; };
const tabloYok = (e) => /no such (table|column|index|view)/i.test(String(e && e.message));
async function oku(db, sql, ...p) { try { return (await db.prepare(sql).bind(...p).all()).results || []; } catch (e) { if (tabloYok(e)) return []; throw e; } }

const kurulu = new WeakSet(), kurulamadi = new WeakSet();
async function hazir(db) {
  if (kurulu.has(db)) return true; if (kurulamadi.has(db)) return false;
  try { await db.batch([...SEMA_OZET, ...SEMA_SAKLA].map((s) => db.prepare(s))); kurulu.add(db); } catch (e) { kurulamadi.add(db); return false; }
  for (const t of SEMA_OZET_TETIK) { try { await db.prepare(t).run(); } catch (e) { /* tablo yok: o tetikleyici kurulmaz */ } }
  return true;
}

/* ───────── türler ───────── */
// oy1: bir günün oynama kayıtları, oyuncu × bölüm × mod × sürüm grupları. Satır: [id, bolum, mod, surum, n, k, b, ys, yn, ts, tn, ym, sm]
//   n deneme, k kazanılan, b bıraktı (0/1), ys/yn yıldız toplamı/sayısı (kazanılanlarda), ts/tn kalan top toplamı/sayısı, ym en çok yıldız (kazanılanda), sm en büyük sıra
export const GRUP_SQL = () => "SELECT gun, id, bolum, mod, surum, COUNT(*) AS n, SUM(sonuc = 'kazandi') AS k, MAX(sonuc = 'birakti') AS b,"
  + " SUM(CASE WHEN sonuc = 'kazandi' THEN yildiz END) AS ys, COUNT(CASE WHEN sonuc = 'kazandi' THEN yildiz END) AS yn,"
  + " SUM(CASE WHEN sonuc = 'kazandi' THEN kalan END) AS ts, COUNT(CASE WHEN sonuc = 'kazandi' THEN kalan END) AS tn,"
  + " MAX(CASE WHEN sonuc = 'kazandi' THEN yildiz END) AS ym, MAX(sira) AS sm FROM (" + PANO.ARALIK_SQL + ") GROUP BY gun, id, bolum, mod, surum";
const grupSatir = (r) => [r.id, r.bolum, r.mod, r.surum ?? null, Number(r.n) || 0, Number(r.k) || 0, Number(r.b) || 0, Number(r.ys) || 0, Number(r.yn) || 0, Number(r.ts) || 0, Number(r.tn) || 0, r.ym ?? null, Number(r.sm) || 0];
async function oyHesap(db, lo, hi) {
  const m = new Map();
  for (const r of await oku(db, GRUP_SQL(), ...PANO.aralikBag(lo, hi))) { let l = m.get(r.gun); if (!l) m.set(r.gun, l = []); l.push(grupSatir(r)); }
  return m;
}
export const TUR_OY = { ad: "oy1", bos: () => [], hesapla: oyHesap,
  ilkGun: async (db) => { const r = (await oku(db, "SELECT MIN(gun) AS g FROM oynama_paket"))[0], e = (await oku(db, "SELECT MIN(gun) AS g FROM oynama"))[0];
    const g = [r && r.g, e && e.g].filter(Boolean).sort()[0]; return g ? gunEkle(g, -OZET.geriPay) : null; } };

// rk1: bir günün reklam / satın alma sayaçları. { g: [[olay, yer, n]], k: [[id, platform, derleme]], s: [[urun, platform, n]] }
export const RK_GUN_SQL = "SELECT gun, olay, yer, SUM(say) AS n FROM reklam_sayac WHERE gun >= ? AND gun <= ? GROUP BY gun, olay, yer";
export const RK_KISI_SQL = "SELECT gun, id, platform, MAX(derleme) AS derleme FROM reklam_sayac WHERE gun >= ? AND gun <= ? GROUP BY gun, id, platform";
export const RK_SATIN_SQL = "SELECT gun, urun, platform, SUM(say) AS n FROM satin_sayac WHERE gun >= ? AND gun <= ? GROUP BY gun, urun, platform";
async function rkHesap(db, lo, hi) {
  const m = new Map(), al = (g) => { let x = m.get(g); if (!x) m.set(g, x = { g: [], k: [], s: [] }); return x; };
  for (const r of await oku(db, RK_GUN_SQL, lo, hi)) al(r.gun).g.push([r.olay, r.yer, Number(r.n) || 0]);
  for (const r of await oku(db, RK_KISI_SQL, lo, hi)) al(r.gun).k.push([r.id, r.platform, Number(r.derleme) || 0]);
  for (const r of await oku(db, RK_SATIN_SQL, lo, hi)) al(r.gun).s.push([r.urun, r.platform, Number(r.n) || 0]);
  return m;
}
export const TUR_RK = { ad: "rk1", bos: () => ({ g: [], k: [], s: [] }), hesapla: rkHesap,
  ilkGun: async (db) => { const a = (await oku(db, "SELECT MIN(gun) AS g FROM reklam_sayac"))[0], b = (await oku(db, "SELECT MIN(gun) AS g FROM satin_sayac"))[0];
    return [a && a.g, b && b.g].filter(Boolean).sort()[0] || null; } };

/* ───────── motor ───────── */
// X: { simdi, bugun (Türkiye günü), koruma (bool), taze, bellek (istek başına Map) }
export function ozetBaglam(simdi, koruma = false, taze = false) { return { simdi, bugun: gunTr(simdi), koruma: !!koruma, taze, bellek: new Map(), eksik: new Set() }; }
const ilkGunBellek = new WeakMap();      // db → { tur.ad → { g, t } } (10 dk)
async function ilkGunAl(db, tur, simdi) {
  let m = ilkGunBellek.get(db); if (!m) ilkGunBellek.set(db, m = {});
  const v = m[tur.ad]; if (v && simdi - v.t < 600000 && simdi >= v.t) return v.g;
  const g = await tur.ilkGun(db); m[tur.ad] = { g, t: simdi }; return g;
}
// lo..hi günlerinin değerleri (Map gun → değer). Bugün ve sonrası canlı; öncesi saklanan özetten (eksikse bir kez hesaplanır).
export async function gunOzetleri(db, tur, lo, hi, X, O = OZET) {
  const sonuc = new Map(), bellek = X.bellek || new Map(), mb = bellek.get(tur.ad) || new Map(); bellek.set(tur.ad, mb);
  const kapanan = gunEkle(X.bugun, -1), kesinSinir = gunEkle(X.bugun, -2);
  // 1) kapanmış günler
  if (lo <= kapanan) {
    const ust = hi < kapanan ? hi : kapanan, istenen = gunler(lo, ust).filter((g) => !mb.has(g));
    if (istenen.length) {
      const ilk = await ilkGunAl(db, tur, X.simdi);
      const veriGun = istenen.filter((g) => ilk && g >= ilk);
      for (const g of istenen) if (!ilk || g < ilk) mb.set(g, tur.bos());      // veriden önceki günler: boş (yazılmaz)
      if (veriGun.length) {
        const ok = await hazir(db), kayit = new Map();
        if (ok) for (const r of await oku(db, OZET_OKU_SQL, tur.ad, veriGun[0], veriGun[veriGun.length - 1])) kayit.set(r.gun, r);
        const gerek = [];
        for (const g of veriGun) {
          const r = kayit.get(g); let v = null;
          if (r) { try { v = await coz(r.deger_json); } catch (e) { v = null; } }
          if (v !== null && (Number(r.kesin) === 1 || g > kesinSinir)) mb.set(g, v);
          else { gerek.push(g); if (v !== null) mb.set(g, v); }      // geçici değer (kesinleşmesi gerekiyor): koruma varsa bu kullanılır
        }
        if (gerek.length && !X.koruma) {
          for (const p of parcalar(gerek)) {
            const m = await tur.hesapla(db, p[0], p[p.length - 1]), yaz = [];
            for (const g of p) { const v = m.get(g) || tur.bos(); mb.set(g, v); yaz.push([g, v]); }
            if (ok) await ozetYaz(db, tur.ad, yaz, X.simdi, kesinSinir, O);
          }
        } else for (const g of gerek) if (!mb.has(g)) { X.eksik && X.eksik.add(tur.ad + ":" + g); }
      }
    }
    for (const g of gunler(lo, ust)) if (mb.has(g)) sonuc.set(g, mb.get(g));
  }
  // 2) bugün ve sonrası (canlı; pano_sonuc'ta canliSn saniye paylaşılır)
  if (hi >= X.bugun) {
    let c = bellek.get(tur.ad + "|canli");
    if (!c) {
      const yarin = gunEkle(X.bugun, 1);
      const o = await sakli(db, "oc|" + tur.ad + "|" + X.bugun, X.simdi, X.taze ? true : false,
        async () => ({ durum: 200, govde: Object.fromEntries(await tur.hesapla(db, X.bugun, yarin)) }), { ...SAKLA, tazeSn: O.canliSn, koruma: X.koruma });
      c = o.durum === 200 && o.govde ? new Map(Object.entries(o.govde)) : null;
      if (!c) { X.eksik && X.eksik.add(tur.ad + ":" + X.bugun); c = new Map(); }
      c.zaman = o.zaman; bellek.set(tur.ad + "|canli", c);
    }
    for (const g of gunler(lo > X.bugun ? lo : X.bugun, hi)) sonuc.set(g, c.get(g) || tur.bos());
  }
  return sonuc;
}
function parcalar(l) { const p = []; let s = null; for (const g of l) { if (s && gunEkle(s[s.length - 1], 1) === g) s.push(g); else p.push(s = [g]); } return p; }
async function ozetYaz(db, ad, l, simdi, kesinSinir, O) {
  try {
    const h = []; for (const [g, v] of l) { const m = await paketle(JSON.stringify(v)); if (m.length <= SIKISTIR.enCok) h.push([g, m]); else console.error("pano_gun_ozet sinir", ad, g, m.length); }
    for (let i = 0; i < h.length; i += O.yazDilim)
      await db.batch(h.slice(i, i + O.yazDilim).map(([g, m]) => db.prepare(OZET_YAZ_SQL).bind(ad, g, m, simdi, g <= kesinSinir ? 1 : 0)));
  } catch (e) { /* yazılamadı: sonuç yine döner, sonraki istek yeniden dener */ }
}

/* ───────── ilk gün dizini (ilk1) ───────── */
// oyuncu → saklanan kayıtlarındaki ilk gün. Gün D satırı: D'de ilk kez görünen oyuncular. Bütün satırlar okunur (gün başına 1 satır, toplam boyut ~ oyuncu sayısı).
// Bugün ilk kez görünenler dizinde yoktur: çağıran, eldeki satırların en küçük gününü kullanır (eskisi gibi).
export async function ilkGunDizini(db, X, O = OZET) {
  const b = X.bellek && X.bellek.get("ilk1|dizin"); if (b) return b;
  const dizin = new Map(), kapanan = gunEkle(X.bugun, -1), kesinSinir = gunEkle(X.bugun, -2);
  const ilk = await ilkGunAl(db, TUR_OY, X.simdi);
  if (ilk && ilk <= kapanan) {
    const ok = await hazir(db), kayit = new Map();
    if (ok) for (const r of await oku(db, OZET_OKU_SQL, "ilk1", ilk, kapanan)) { try { kayit.set(r.gun, { v: await coz(r.deger_json), kesin: Number(r.kesin) === 1 }); } catch (e) { /* bozuk: yeniden */ } }
    const tum = gunler(ilk, kapanan), gerek = tum.filter((g) => { const r = kayit.get(g); return !r || (!r.kesin && g <= kesinSinir); });
    if (gerek.length && !X.koruma) {
      const oy = await gunOzetleri(db, TUR_OY, gerek[0], gerek[gerek.length - 1], X, O), yaz = [];
      const bilinen = new Set();
      for (const g of tum) {
        const r = kayit.get(g), yeniden = gerek.includes(g);
        let l;
        if (!yeniden) l = r.v;
        else { l = []; const s = new Set(); for (const x of oy.get(g) || []) if (!bilinen.has(x[0]) && !s.has(x[0])) { s.add(x[0]); l.push(x[0]); } yaz.push([g, l]); }
        for (const id of l) { bilinen.add(id); if (!dizin.has(id)) dizin.set(id, g); }
      }
      if (ok && yaz.length) await ozetYaz(db, "ilk1", yaz, X.simdi, kesinSinir, O);
    } else {
      for (const g of tum) { const r = kayit.get(g); if (r) for (const id of r.v) if (!dizin.has(id)) dizin.set(id, g); }
      if (gerek.length) X.eksik && X.eksik.add("ilk1");
    }
  }
  X.bellek && X.bellek.set("ilk1|dizin", dizin);
  return dizin;
}

/* ───────── türetilen satırlar (eski sorguların biçiminde) ───────── */
// oy1 günlerinden: aktif oyuncu × gün (aktifSql biçimi: { id, gun, n })
export function aktifSatirlari(oy) { const l = []; for (const [g, gr] of oy) { const m = new Map(); for (const x of gr) m.set(x[0], (m.get(x[0]) || 0) + x[4]); for (const [id, n] of m) l.push({ id, gun: g, n }); } return l; }
// kohort oyuncuları × gün: { id, g, n, k (o gün normal modda geçtiği FARKLI bölüm) } (KOHORT_GUN_SQL biçimi)
export function kohortGunSatirlari(oy, idler) {
  const l = []; for (const [g, gr] of oy) { const m = new Map(); for (const x of gr) { if (!idler.has(x[0])) continue; const e = m.get(x[0]) || { n: 0, k: 0 }; e.n += x[4]; if (x[2] === "normal" && x[5] > 0 && !(e.b || (e.b = new Set())).has(x[1])) { e.b.add(x[1]); e.k++; } m.set(x[0], e); } for (const [id, e] of m) l.push({ id, g, n: e.n, k: e.k }); }
  return l;
}
// kohort oyuncuları × bölüm (normal mod): { id, b, n, k } (KOHORT_BOLUM_SQL biçimi)
export function kohortBolumSatirlari(oy, idler) {
  const m = new Map(); for (const gr of oy.values()) for (const x of gr) { if (x[2] !== "normal" || !idler.has(x[0])) continue; const a = x[0] + "|" + x[1]; const e = m.get(a) || { id: x[0], b: x[1], n: 0, k: 0 }; e.n += x[4]; e.k += x[5]; m.set(a, e); }
  return [...m.values()];
}
// BOLUM_TEK_SQL biçimi: { id, bolum, mod, surum, n, k, b, ys, yn, ts, tn } (günler boyunca toplanır)
export function bolumTekSatirlari(oy) {
  const m = new Map();
  for (const gr of oy.values()) for (const x of gr) {
    const a = x[0] + "\u0001" + x[1] + "\u0001" + x[2] + "\u0001" + x[3]; let e = m.get(a);
    if (!e) m.set(a, e = { id: x[0], bolum: x[1], mod: x[2], surum: x[3], n: 0, k: 0, b: 0, ys: 0, yn: 0, ts: 0, tn: 0 });
    e.n += x[4]; e.k += x[5]; e.b = Math.max(e.b, x[6]); e.ys += x[7]; e.yn += x[8]; e.ts += x[9]; e.tn += x[10];
  }
  return [...m.values()];
}
// rk1 günlerinden: REKLAM_GUN / REKLAM_KISI / SATIN_GUN / TEKLIF / sade REKLAM satırları
export function reklamSatirlari(rk) {
  const g = [], k = [], s = [], t = new Map(), sr = new Map();
  const TEKLIF = new Set(["reklamsiz_teklif_goruldu", "reklamsiz_teklif_kabul", "reklamsiz_teklif_ret"]), SADE_OLAY = new Set(["gecis_gosterildi", "odullu_basladi", "banner_gosterim"]);
  for (const [gun, v] of rk) {
    for (const [olay, yer, n] of v.g || []) {
      g.push({ gun, olay, yer, n });
      if (TEKLIF.has(olay)) t.set(gun + "|" + olay, (t.get(gun + "|" + olay) || 0) + n);
      if (SADE_OLAY.has(olay)) sr.set(gun + "|" + olay, (sr.get(gun + "|" + olay) || 0) + n);
    }
    for (const [id, platform, derleme] of v.k || []) k.push({ gun, id, platform, derleme });
    for (const [urun, platform, n] of v.s || []) s.push({ gun, urun, platform, n });
  }
  const ac = (m) => [...m].map(([a, n]) => { const i = a.indexOf("|"); return { gun: a.slice(0, i), olay: a.slice(i + 1), n }; });
  return { reklamGun: g, reklamKisi: k, satin: s, teklif: ac(t), sadeReklam: ac(sr) };
}
// gün özeti (pano-gun) için: oyuncu × gün × mod { id, gun, mod, n, k } ve oyuncunun o günkü sürüm etiketleri (anahtar: id + "\u0001" + gün)
//   etiket: oyuncu+gün → o günün bütün sürüm etiketleri; etiketMax: oyuncu+gün → her modun EN BÜYÜK sürümü (eski GUN_TEK_SQL "MAX(surum) ... GROUP BY id, gun, mod" ile aynı)
export function gunModSatirlari(oy) {
  const l = [], et = new Map(), etm = new Map();
  for (const [g, gr] of oy) {
    const m = new Map();
    for (const x of gr) { const a = x[0] + "|" + x[2]; const e = m.get(a) || { id: x[0], gun: g, mod: x[2], n: 0, k: 0, sm: null }; e.n += x[4]; e.k += x[5];
      if (x[3] != null && (e.sm === null || x[3] > e.sm)) e.sm = x[3]; m.set(a, e);
      const b = x[0] + "\u0001" + g; let s = et.get(b); if (!s) et.set(b, s = new Set()); s.add(x[3] || null); }
    for (const e of m.values()) { const b = e.id + "\u0001" + g; let s = etm.get(b); if (!s) etm.set(b, s = new Set()); s.add(e.sm || null); delete e.sm; l.push(e); }
  }
  return { satir: l, etiket: et, etiketMax: etm };
}
// bir grup listesinden oyuncu özeti (pano.mjs kisiOzet'in grup karşılığı): oynanan, normal modda vardığı bölüm, yıldız (bölüm başına en iyi), son sürüm
export function kisiOzetGrup(gr, bolumSayisi) {
  let n = 0, yer = null, son = null; const yildiz = new Map();
  for (const x of gr) {
    n += x[4];
    if (!son || x.gun > son.gun || (x.gun === son.gun && x[12] > son[12])) son = x;
    if (x[2] !== "normal") continue;
    const v = Math.min(x[1] + (x[5] > 0 ? 1 : 0), bolumSayisi + 1); if (yer === null || v > yer) yer = v;
    if (x[5] > 0) yildiz.set(x[1], Math.max(yildiz.get(x[1]) || 0, Number(x[11]) || 0));
  }
  return { n, yer, yildiz: [...yildiz.values()].reduce((a, b) => a + b, 0), surum: son ? son[3] : null };
}
// günler boyunca oyuncu → grup listesi (her grup satırına gün iliştirilir)
export function oyuncuGruplari(oy) { const m = new Map(); for (const [g, gr] of oy) for (const x of gr) { const y = x.slice(); y.gun = g; let l = m.get(x[0]); if (!l) m.set(x[0], l = []); l.push(y); } return m; }

// oyuncu kartları için: verilen oyuncuların bütün saklanan günleri (oy1, en çok enCokGun gün) → Map id → Map gun → { n, k (her modda kazanılan), kn (normal modda kazanılan) }
//   Eskiden her kart listesinde S_ETKINLIK_SQL / KART_GUN_SQL bu oyuncuların BÜTÜN paketlerini tarıyordu.
export async function oyuncuGunleri(db, idler, X, enCokGun = 180) {
  const m = new Map(); if (!idler.length) return m;
  const ilk = await ilkGunAl(db, TUR_OY, X.simdi), alt = gunEkle(X.bugun, -enCokGun), lo = ilk && ilk > alt ? ilk : alt;
  const k = new Set(idler), oy = await gunOzetleri(db, TUR_OY, lo, gunEkle(X.bugun, 1), X);
  const gecilen = new Set();      // PANO TAM 2: aynı bölümü tekrar kazanmak yeni bölüm geçmek değil → bölüm yalnız İLK kazanıldığı gün sayılır
  for (const [g, gr] of [...oy].sort((x, y) => (x[0] < y[0] ? -1 : 1))) for (const x of gr) {
    if (!k.has(x[0])) continue; let a = m.get(x[0]); if (!a) m.set(x[0], a = new Map());
    const e = a.get(g) || { n: 0, k: 0, kn: 0 }, b = x[0] + "|" + x[1]; e.n += x[4]; e.k += x[5]; if (x[2] === "normal" && x[5] > 0 && !gecilen.has(b)) { gecilen.add(b); e.kn++; } a.set(g, e);
  }
  return m;
}

// oyuncunun cihazı (platform + derleme) reklam günlük özetinden (rk1 "k"): en son reklam gününde en büyük derleme.
//   surum_bilgi.mjs CIHAZ_SQL ile aynı kural; eskiden kimlik başına o oyuncunun bütün reklam_sayac satırları okunuyordu.
//   → Map id → { platform, derleme, kaynak: "reklam" }  (bulunamayanlar için cihazlar() satın alma / kayıt yedeğine bakar)
export async function cihazOzet(db, idler, X) {
  const m = new Map(), k = new Set(idler || []); if (!k.size || !X) return m;
  const ilk = await ilkGunAl(db, TUR_RK, X.simdi); if (!ilk) return m;
  const rk = await gunOzetleri(db, TUR_RK, ilk, gunEkle(X.bugun, 1), X), son = new Map();
  for (const g of [...rk.keys()].sort()) for (const [id, platform, derleme] of rk.get(g).k || []) {
    if (!k.has(id)) continue; const e = son.get(id), d = Number(derleme) || 0;
    if (!e || g > e.gun || (g === e.gun && d > e.derleme)) son.set(id, { gun: g, platform, derleme: d });
  }
  for (const [id, e] of son) m.set(id, { platform: e.platform, derleme: e.derleme > 0 ? e.derleme : 0, kaynak: "reklam" });
  return m;
}

/* ───────── toplam kayıtlı oyuncu ───────── */
// PANO DÜZELT 2 (17.12): tanım = OYUNDAKİ SIRALAMA ile aynı: /api/siralama "toplam" (genel) = SUM(skor_bolum.sayi) (dizin.mjs dizinToplam, tetikleyicili özet;
//   bölüm başına 1 satır, ~800 satır okuma). "bugün +N" = sıralamadaki oyunculardan sıralamaya bugün (Türkiye günü) katılanlar:
//   sira_kod.zaman (yalnız ilk kayıtta yazılır, dizinli) bugün olan VE skor satırı olan → yalnız bugünün satırları okunur.
//   Sonuç pano_sonuc'ta EKRAN.toplamSn saklanır (ekran.mjs 'tk'); korumada saklanan döner.
export const TOPLAM_SIRA_SQL = "SELECT COALESCE(SUM(sayi), 0) AS n FROM skor_bolum";
export const BUGUN_SIRA_SQL = "SELECT COUNT(*) AS n FROM sira_kod k JOIN skor s ON s.id = k.id WHERE k.zaman >= ? AND k.zaman < ?";
const trBasMs = (g) => gunMs(g) - 3 * 3600000;
export async function toplamKayitli(db, simdi) {
  const bugun = gunTr(simdi);
  let t, b;
  try { t = await db.prepare(TOPLAM_SIRA_SQL).first(); b = await db.prepare(BUGUN_SIRA_SQL).bind(trBasMs(bugun), trBasMs(gunEkle(bugun, 1))).first(); }
  catch (e) { if (tabloYok(e)) return { toplam: null, bugun: 0, gun: bugun, tablo: false }; throw e; }
  return { toplam: Number(t && t.n) || 0, bugun: Number(b && b.n) || 0, gun: bugun, tablo: true };
}
/* ───────── koruma ───────── */
let korBellek = null;      // { t, d } (çalışma örneği belleği, bellekSn)
export function korumaBellekSifirla() { korBellek = null; }
async function graphqlOku(env, simdi, fetchFn, K) {
  const gun = new Date(simdi).toISOString().slice(0, 10), son = new Date(gunMs(gun) + 86400000).toISOString();
  const q = "query($a:String!,$s:Time!,$e:Time!){viewer{accounts(filter:{accountTag:$a}){d1AnalyticsAdaptiveGroups(limit:50,filter:{datetimeHour_geq:$s,datetimeHour_lt:$e}){sum{rowsRead}}}}}";
  const ac = typeof AbortController !== "undefined" ? new AbortController() : null, zam = ac ? setTimeout(() => ac.abort(), K.zamanAsimiMs) : null;
  try {
    const y = await fetchFn("https://api.cloudflare.com/client/v4/graphql", { method: "POST", signal: ac ? ac.signal : undefined,
      headers: { authorization: "Bearer " + env.CF_ANALITIK_JETON, "content-type": "application/json" },
      body: JSON.stringify({ query: q, variables: { a: String(env.CF_HESAP_KIMLIK), s: gun + "T00:00:00Z", e: son } }) });
    if (!y.ok) return null;
    const j = await y.json(), a = j && j.data && j.data.viewer && j.data.viewer.accounts && j.data.viewer.accounts[0];
    if (!a || !Array.isArray(a.d1AnalyticsAdaptiveGroups)) return null;
    return a.d1AnalyticsAdaptiveGroups.reduce((t, x) => t + (Number(x.sum && x.sum.rowsRead) || 0), 0);
  } catch (e) { return null; } finally { if (zam) clearTimeout(zam); }
}
async function sayacOku(db, simdi) {
  const gun = new Date(simdi).toISOString().slice(0, 10), r = (await oku(db, KULLANIM_OKU_SQL, gun, gun)).find((x) => x.gun === gun);
  const b = bellektekiBirikim()[gun]; return (r ? Number(r.okunan) || 0 : 0) + (b ? b.okunan : 0);
}
// → { aktif, okunan, sinir, esik, kaynak: "graphql" | "sayac", olcum (ms), yuzde }
export async function korumaDurumu(db, env = {}, simdi = Date.now(), fetchFn = typeof fetch === "function" ? fetch : null, K = KORUMA) {
  if (korBellek && simdi - korBellek.t < K.bellekSn * 1000 && simdi >= korBellek.t && korBellek.d.gun === new Date(simdi).toISOString().slice(0, 10)) return korBellek.d;
  const gun = new Date(simdi).toISOString().slice(0, 10), anahtar = "kor|" + gun;
  let d = null;
  if (db && (await hazir(db))) { try { const v = await db.prepare(SAKLA_OKU_SQL).bind(anahtar).first(); if (v && simdi - Number(v.zaman) < K.olcumSn * 1000 && simdi >= Number(v.zaman)) d = JSON.parse(v.govde); } catch (e) { d = null; } }
  if (!d) {
    const jetonVar = env && typeof env.CF_ANALITIK_JETON === "string" && env.CF_ANALITIK_JETON.length > 20 && env.CF_HESAP_KIMLIK;
    const g = jetonVar && fetchFn ? await graphqlOku(env, simdi, fetchFn, K) : null;
    const elle = Number(env && env.PANO_KORUMA_SINIR);
    if (g !== null) d = { gun, okunan: g, esik: elle > 0 ? elle : K.korumaSinir, kaynak: "graphql", olcum: simdi };
    else d = { gun, okunan: db ? await sayacOku(db, simdi).catch(() => 0) : 0, esik: elle > 0 ? elle : K.sayacSinir, kaynak: "sayac", olcum: simdi };
    d.sinir = elle > K.sinir ? K.ucretliSinir : K.sinir; d.aktif = d.okunan >= d.esik; d.yuzde = Math.round((1000 * d.okunan) / d.sinir) / 10;      // 21.12: Workers Paid (ayda 25 milyar satır ≈ günde 833 milyon) → yüzde ücretli paya göre
    if (db && kurulu.has(db)) { try { await db.prepare(SAKLA_YAZ_SQL).bind(anahtar, simdi, JSON.stringify(d)).run(); } catch (e) { /* yine döner */ } }
  }
  korBellek = { t: simdi, d }; return d;
}
// koruma etkinken yanıta eklenen bilgi (zaman = gösterilen sayıların hesaplandığı an)
export function korumaBilgi(d, zaman) {
  return { aktif: true, okunan: d.okunan, yuzde: d.yuzde, esik: d.esik, kaynak: d.kaynak, olcum: d.olcum, zaman: zaman || null,
    saat: zaman ? new Date(zaman + 3 * 3600000).toISOString().slice(11, 16) : null, mesaj: KORUMA_MESAJ };
}
