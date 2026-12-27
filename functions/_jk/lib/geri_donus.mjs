// PANO GERİ DÖNÜŞ 1 (26.12.2026, Claude — Onur: "kampanya ve gün bazlı retention, ülke bazlı; geri dönüşler tarzında bir sekme")
// Kohort: pano_huni_cihaz (kayıt günü Türkiye saatiyle, platform, edinim etiketi) + oyuncu_ulke (ülke) + depo kaynak ayrıntısı (kampanya).
// Dönüş günü: "Reklamdan gelenler" (getiri.mjs biriktir) ile AYNI tanım — o gün oynama kaydı (oy1) VEYA oyun reklam/oturum sayacı (rkk1: geçiş,
//   ödüllü ya da oturum_basla > 0). Günlük özetlerden okunur (pano_gun_ozet; geçmiş günler bir kez hesaplanır), ek tarama yok.
// Yanıtta oyuncu kimliği YOK: her oyuncu [kayıt günü sırası, platform, ülke, kanal, kampanya, dönüş maskesi] olarak gider; süzme ve kırılım
//   tarayıcıda yapılır (ülke × kanal × kampanya × platform istenildiği gibi birleşir). Maske: bit i = kayıt + GD.gunler[i]. günde oynadı (0. gün = kayıt günü, tanım gereği %100).
// ROAS (26.12, Onur: "0 1 3 7 14 21 30 60; roasta da retentionda da kırılımlarda da"): oyuncu başına kayıt gününden N. güne kadar BİRİKEN gelir ÷ o oyuncuların
//   kayıt günlerindeki reklam harcaması. Gelir getiri.mjs ile aynı: AdMob'un oyuncuya dağıtılmış payı; dağıtımı olmayan günde ağın ölçtüğü değer, o da yoksa ortalama
//   gösterim geliri; + satın almanın ele geçen tutarı (netTl). Harcama: panonun gün gün kampanya harcaması (sade.mjs), oyuncularla aynı sözlükte satır.
// Yalnız okur (önbellek satırı dışında: pano_sonuc).
import { gunOzetleri, gunEkle, gunTr, ozetBaglam, TUR_OY } from "./pano_ozet.mjs";
import { TUR_RKK, kanalBul, bolgeBul, tiktokGunleri, KANALLAR, kampanyaBul, OLCUM_SQL, olcumTl } from "./getiri.mjs";
import { eksikGosterim } from "./reklam_say.mjs";
import { OLCUM_ILK } from "./gelir_aralik.mjs";
import { netTl } from "./satis_bekleyen.mjs";
import { SADE, sadeHam, sadeHesapla } from "./sade.mjs";
import { kapsamlar } from "./ekran.mjs";
import { kampanyaAdCoz } from "./kuran_acan.mjs";

export const GD = { gunler: [0, 1, 3, 7, 14, 21, 30, 60], varsayilan: 90, enCok: 120, saklaMs: 30 * 60000, anahtar: "geridonus2j" };
export const GD_KOHORT_SQL = "SELECT h.id AS id, h.gun AS gun, h.platform AS platform, h.kaynak AS kaynak, u.ulke AS ulke,"
  + " (SELECT json_extract(d.v, '$.kaynak') FROM depo d WHERE d.k = 'oyuncu:' || h.id) AS kj,"
  + " (SELECT json_extract(d.v, '$.edinim') FROM depo d WHERE d.k = 'oyuncu:' || h.id) AS ed"
  + " FROM pano_huni_cihaz h LEFT JOIN oyuncu_ulke u ON u.id = h.id WHERE h.gun >= ? AND h.gun <= ?";
export const GD_APPLE_SQL = "SELECT kampanya, MAX(ad) AS ad FROM appleads_gun GROUP BY kampanya";

const tabloYok = (e) => /no such (table|column|index|view)/i.test(String(e && e.message));
async function oku(db, sql, ...p) { try { return (await db.prepare(sql).bind(...p).all()).results || []; } catch (e) { if (tabloYok(e)) return []; throw e; } }
const json = (s) => { try { const v = JSON.parse(s || "null"); return v && typeof v === "object" ? v : null; } catch (e) { return null; } };

// gün listesi: lo..hi dahil
function gunAraligi(lo, hi) { const l = []; for (let g = lo; g <= hi; g = gunEkle(g, 1)) l.push(g); return l; }

// oy1 + rkk1 → Map(id → Set(gün)) (yalnız kohort oyuncuları)
export function aktifGunler(idler, oy, rkk) {
  const m = new Map();
  const ekle = (id, g) => { if (!idler.has(id)) return; let s = m.get(id); if (!s) m.set(id, s = new Set()); s.add(g); };
  for (const [g, gr] of oy || []) for (const x of gr || []) ekle(x[0], g);
  for (const [g, v] of rkk || []) for (const x of (v && v.r) || []) if ((Number(x[1]) || 0) + (Number(x[2]) || 0) > 0 || (Number(x[4]) || 0) > 0) ekle(x[0], g);
  return m;
}

// dönüş maskesi: bit i = kayıt + liste[i]. gün aktif (0. gün her zaman 1)
export function maske(kayit, gunler, liste = GD.gunler) {
  let b = 0; liste.forEach((n, i) => { if (n === 0 || (gunler && gunler.has(gunEkle(kayit, n)))) b |= 1 << i; }); return b;
}

// oyuncu × gün gelir (TL): Map(id → Map(gün → TL)). ulkeler: Map(id → { ulke, platform })
export function gelirGunleri(oyuncular, rkk, olcum, kur) {
  const m = new Map(), ekle = (id, g, tl) => { if (!oyuncular.has(id) || !(tl > 0)) return; let e = m.get(id); if (!e) m.set(id, e = new Map()); e.set(g, (e.get(g) || 0) + tl); };
  let dagMicro = 0, dagGos = 0;
  for (const [, v] of rkk) if ((v.g || []).length) { for (const [, mc] of v.g) dagMicro += Number(mc) || 0; for (const x of v.r || []) dagGos += (Number(x[1]) || 0) + (Number(x[2]) || 0); }
  const gosterimTl = dagGos ? dagMicro / 1e6 / dagGos : 0;
  for (const [g, v] of rkk) {
    if ((v.g || []).length) for (const [id, mc] of v.g) ekle(id, g, (Number(mc) || 0) / 1e6);
    else { const ol = olcum.get(g) || new Map(); for (const [id, tl] of ol) ekle(id, g, tl); if (!(OLCUM_ILK && g >= OLCUM_ILK)) for (const x of v.r || []) if (!ol.has(x[0])) ekle(x[0], g, ((Number(x[1]) || 0) + (Number(x[2]) || 0)) * gosterimTl); }      // getiri.mjs biriktir ile aynı: ölçüm başladıktan sonra tahmin yok
    for (const [id, urun, n] of v.s || []) { const h = oyuncular.get(id); if (h) ekle(id, g, (Number(n) || 0) * (netTl(urun, h.ulke, kur, h.platform) || 0)); }
  }
  return m;
}
// kayıt gününden N. güne kadar biriken gelir: [her GD.gunler için…, bugüne kadar]; gelir yoksa 0
export function birikenGelir(kayit, gm, liste = GD.gunler) {
  if (!gm) return 0; const o = liste.map(() => 0); let top = 0;
  const sinir = liste.map((n) => gunEkle(kayit, n));
  for (const [g, tl] of gm) { top += tl;      // kayıt gününden ÖNCEKİ güne yazılmış gelir de sayılır (reklam sayacının günü kayıt gününden bir gün geride kalabiliyor; getiri.mjs de sayar) → 0. güne girer
    sinir.forEach((x, i) => { if (g <= x) o[i] += tl; }); }
  return top > 0 ? [...o, top].map((x) => Math.round(x * 100) / 100) : 0;
}

/* gün gün harcama: [{ gun, kanal, ad|null, tl, platform: "ios"|"android"|null, yer|null }] + raporu gelmemiş gün × kanal.
   Tek günlük sade özeti (ekran.mjs gunlukSade ile aynı yol); yalnız harcama için gerekli kaynaklar verilir. */
export async function harcamaGunleri(db, lo, hi, kur, simdi) {
  const h = await sadeHam(db, { baslangic: lo, bitis: hi }, undefined, { reklam: [] });
  h.appleSon = ((await oku(db, "SELECT MAX(gun) AS son FROM appleads_gun"))[0] || {}).son || null;
  h.tiktokIlk = await oku(db, "SELECT ilk FROM tiktok_durum WHERE ad = 'cek'"); h.bugun = hi;
  const kp = kapsamlar(h, simdi), satir = [], eksik = [], kanalVar = new Map(), G = ["gads", "tiktok", "apple"], ix = {};
  for (const a of G) { ix[a] = new Map(); for (const x of h[a] || []) { let l = ix[a].get(x.gun); if (!l) ix[a].set(x.gun, l = []); l.push(x); } }
  const bos = { acan: [], gelir: [], takvim: [], play: [], playKaynak: [], reklam: [], yeni: [] };
  for (const gun of gunAraligi(lo, hi)) {
    const hg = { ...h, ...bos }; for (const a of G) hg[a] = h[a] === null ? null : ix[a].get(gun) || [];
    const s = sadeHesapla(hg, { tur: "gun", baslangic: gun, bitis: gun, gunSayisi: 1, gunler: [gun] }, { kur, simdi, grafik: null });
    for (const c of s.para.harcama.kanallar) {
      const kl = s.kampanyalar.filter((k) => k.kanal === c.id && Number(k.tl) > 0), kalan = (Number(c.tl) || 0) - kl.reduce((t, k) => t + Number(k.tl), 0);
      for (const k of kl) { const z = kampanyaAdCoz(k.ad); satir.push({ gun, kanal: c.id, ad: k.ad, tl: Number(k.tl), platform: c.id === "apple" || z.platform === "iPhone" ? "ios" : z.platform === "Android" ? "android" : null, yer: z.yer }); }
      if (kalan > 0.05) satir.push({ gun, kanal: c.id, ad: null, tl: kalan, platform: c.id === "apple" ? "ios" : null, yer: null });
      if (Number(c.tl) > 0) { if (!kanalVar.has(c.id)) kanalVar.set(c.id, gun); }
    }
  }
  for (const gun of gunAraligi(lo, gunEkle(hi, -1))) for (const [k, ilk] of kanalVar) if (gun >= ilk && kp[k] && !kp[k](gun)) eksik.push([gun, k]);
  return { satir, eksik };
}
// adı gelmeyen reklam oyuncusunun kampanyası: aynı gün (yoksa bir gün önce) harcayan, aynı kanal + ülke bölgesindeki kampanya (kuran_acan.mjs acanYaz ile aynı kural)
export function kampanyaEsle(kanal, platform, ulke, gun, gunSatir) {
  for (const g of [gun, gunEkle(gun, -1)]) {
    const l = (gunSatir.get(g) || []).filter((x) => x.ad && x.kanal === kanal && x.platform === platform), yerli = l.filter((x) => x.yer);
    const u = (yerli.length ? yerli.filter((x) => x.yer === bolgeBul(ulke)) : l).sort((a, b) => b.tl - a.tl)[0]; if (u) return u.ad;
  }
  return null;
}
const TEK_ULKE = { "Türkiye": "TR", "ABD": "US", "Hindistan": "IN", "Birleşik Krallık": "GB", "Brezilya": "BR", "Meksika": "MX", "Filipinler": "PH", "Suudi Arabistan": "SA" };      // JETFOLD: Arabistan kampanyası
const KANAL_KISA = { google: "Google", meta: "Meta", tiktok: "TikTok", apple: "Apple Ads" };

// ana hesap → yanıt gövdesi (kimliksiz)
export async function geriDonusHesapla(db, simdi, gunSay = GD.varsayilan, kur = SADE.kur) {
  const n = Math.max(7, Math.min(GD.enCok, Math.floor(Number(gunSay) || GD.varsayilan)));
  const ox = ozetBaglam(simdi), bugun = ox.bugun || gunTr(simdi), lo = gunEkle(bugun, -(n - 1));
  const kohort = await oku(db, GD_KOHORT_SQL, lo, bugun), idler = new Set(kohort.map((h) => h.id));
  const [oy, rkk] = idler.size ? [await gunOzetleri(db, TUR_OY, lo, bugun, ox), await gunOzetleri(db, TUR_RKK, lo, bugun, ox)] : [new Map(), new Map()];
  // REKLAM SAYIM 1 (getiri.mjs ile aynı): oyunun sayacının kaçırdığı gösterimler
  if (idler.size) for (const f of await eksikGosterim(db, lo, bugun)) { if (!idler.has(f.id)) continue; const v = rkk.get(f.gun) || { r: [], s: [], g: [] }, y = { ...v, r: [...(v.r || [])] }; y.r.push([f.id, f.olay === "gecis_gosterildi" ? f.n : 0, f.olay === "odullu_basladi" ? f.n : 0, f.olay === "banner_gosterim" ? f.n : 0, 0]); rkk.set(f.gun, y); }
  const olcum = new Map(), eksikG = new Set([...rkk].filter(([, v]) => !(v.g || []).length).map(([g]) => g)), es = [...eksikG].sort();
  if (es.length) for (const r of await oku(db, OLCUM_SQL, es[0], es.at(-1))) { if (!idler.has(r.id) || !eksikG.has(r.gun)) continue; const t = olcumTl(r.para, Number(r.m) || 0, kur); if (t === null) continue; let m = olcum.get(r.gun); if (!m) olcum.set(r.gun, m = new Map()); m.set(r.id, (m.get(r.id) || 0) + t); }
  const gelir = gelirGunleri(new Map(kohort.map((h) => [h.id, h])), rkk, olcum, kur);
  const hr = await harcamaGunleri(db, lo, bugun, kur, simdi), gunSatir = new Map(); for (const x of hr.satir) { let l = gunSatir.get(x.gun); if (!l) gunSatir.set(x.gun, l = []); l.push(x); }
  const adlar = new Set(hr.satir.filter((x) => x.ad).map((x) => x.kanal + "|" + x.ad)); let esleme = 0;
  const aktif = aktifGunler(idler, oy, rkk), tkGun = await tiktokGunleri(db);
  const apple = new Map((await oku(db, GD_APPLE_SQL)).map((r) => [String(r.kampanya), r.ad || ""]));
  const soz = { platform: [], ulke: [], kanal: [], kampanya: [] }, ix = {};
  const sira = (tur, v) => { const k = tur + "|" + v; if (ix[k] === undefined) { ix[k] = soz[tur].length; soz[tur].push(v); } return ix[k]; };
  const gunler = gunAraligi(lo, bugun), gunIx = new Map(gunler.map((g, i) => [g, i]));
  const oyuncular = [];
  for (const h of kohort) {
    if (!gunIx.has(h.gun)) continue;
    const kj = json(h.kj), d = { kaynak: kj, edinim: h.ed };
    const etiket = (h.kaynak && h.kaynak !== "bilinmiyor" ? h.kaynak : null) || h.ed || "bilinmiyor";
    const kanal = kanalBul(etiket, kj && kj.utm_source, h.gun, tkGun);
    let kmp = null;
    if (KANAL_KISA[kanal]) {
      const b = kampanyaBul(d, kanal), mt = kj && kj.meta && typeof kj.meta === "object" ? kj.meta : null; let ad = b && b.ad ? b.ad : null;
      if (kanal === "meta" && mt && (mt.campaign_name || mt.campaign_id)) ad = String(mt.campaign_name || mt.campaign_id).trim().slice(0, 80);      // reklam seti adı ayrılır
      const m = ad && /^Apple Ads kampanya (.+)$/.exec(ad); if (m && apple.get(m[1])) ad = apple.get(m[1]);
      if (!ad || !adlar.has(kanal + "|" + ad)) { const e = kampanyaEsle(kanal, h.platform, h.ulke, h.gun, gunSatir); if (e) { ad = e; esleme++; } }
      kmp = ad ? KANAL_KISA[kanal] + " · " + ad : null;
    }
    oyuncular.push([gunIx.get(h.gun), sira("platform", h.platform || "bilinmiyor"), sira("ulke", h.ulke || "??"), sira("kanal", kanal), kmp ? sira("kampanya", kmp) : -1, maske(h.gun, aktif.get(h.id)), birikenGelir(h.gun, gelir.get(h.id))]);
  }
  // harcama satırı oyuncuyla aynı sırada: [gün, platform, ülke, kanal, kampanya, TL]; bilinmeyen alan -1. iPhone'daki Google / Meta / TikTok oyuncusu "App Store" kanalına düşer, harcaması da oraya yazılır.
  const harcama = hr.satir.map((x) => [gunIx.get(x.gun), x.platform ? sira("platform", x.platform) : -1, TEK_ULKE[x.yer] ? sira("ulke", TEK_ULKE[x.yer]) : -1,
    sira("kanal", x.platform === "ios" && x.kanal !== "apple" ? "appstore" : x.kanal), x.ad ? sira("kampanya", KANAL_KISA[x.kanal] + " · " + x.ad) : -1, Math.round(x.tl * 100) / 100]);
  return { ok: true, bugun, lo, hi: bugun, gunSay: n, gunler, donusGunleri: GD.gunler, soz, harcama, harcamaEksik: hr.eksik.map(([g, k]) => [gunIx.get(g), KANAL_KISA[k]]), esleme, kur,
    kanalAd: Object.fromEntries(KANALLAR.map((x) => [x.k, x.ad])), oyuncular, hesaplandi: simdi,
    not: { tanim: "Kayıttan N gün sonra oyunu açıp oynayan (oynama kaydı ya da oyunun oturum / reklam sayacı). O gün bitmediyse paydaya girmez.",
      kohort: "Kayıt günü Türkiye saatiyle, sunucuya ilk kayıt.", sinir: "Jetfold'da kayıtlar 8 Aralık'tan beri tutuluyor. Oyuncunun hangi reklamdan geldiği 27 Aralık'ta (Android 1.0.13) başladı; daha önce gelen Android oyuncuları o gün ülkelerinde çıkan reklama yazıldı (tahmin). Avrupa ve iPhone oyuncusu ancak izin verirse kaydedilir.",
      kampanya: "Google, Meta ve TikTok çoğu oyuncuda kampanya adını vermiyor; o oyuncular aynı gün aynı ülkede harcayan kampanyaya yazıldı (tahmin). iPhone'daki Google / Meta / TikTok oyuncusu kampanyaya bağlanamaz (Apple kuralı): o kampanyalarda yalnız harcama görünür.",
      roas: "ROAS = o oyuncuların N. güne kadar getirdiği para (reklam geliri tahmini + satın almadan ele geçen) ÷ kayıt oldukları günlerin reklam harcaması. %100 = harcama çıktı. Reklamsız (organik) gelen oyuncuların geliri de içindedir; yalnız reklamı görmek için \"Nereden geldi\" süzgecini seç.",
      appstore: "App Store kanalı: iPhone'daki Google / Meta / TikTok harcaması buraya yazılır, ama kanalda organik gelenler de var; gerçek reklam ROAS'ı bundan düşüktür." } };
}

// önbellekli (pano_sonuc; 30 dk). taze: yeniden hesapla.
export async function geriDonusOku(db, simdi, gunSay, taze = false, kur = SADE.kur) {
  const n = Math.max(7, Math.min(GD.enCok, Math.floor(Number(gunSay) || GD.varsayilan))), a = GD.anahtar + ":" + n + ":" + gunTr(simdi);
  if (!taze) { try { const r = await db.prepare("SELECT zaman, govde FROM pano_sonuc WHERE anahtar = ?").bind(a).first(); if (r && simdi - Number(r.zaman) < GD.saklaMs && simdi >= Number(r.zaman)) { const v = json(r.govde); if (v && v.ok) return { ...v, onbellek: true }; } } catch (e) { if (!tabloYok(e)) throw e; } }
  const v = await geriDonusHesapla(db, simdi, n, kur);
  try { await db.prepare("CREATE TABLE IF NOT EXISTS pano_sonuc (anahtar TEXT PRIMARY KEY, zaman INTEGER NOT NULL, govde TEXT NOT NULL) WITHOUT ROWID").run();
    await db.prepare("INSERT INTO pano_sonuc (anahtar, zaman, govde) VALUES (?, ?, ?) ON CONFLICT(anahtar) DO UPDATE SET zaman = excluded.zaman, govde = excluded.govde").bind(a, simdi, JSON.stringify(v)).run(); } catch (e) { /* önbellek yazılamadı: yanıt yine döner */ }
  return v;
}
