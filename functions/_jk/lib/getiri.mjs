// JETFOLD — PANO REKLAM GETİRİ 1 (17.12.2026): "Reklamdan gelenler" — kanal başına gelen oyuncu, maliyet, tutma, oyun, reklam ve satın alma getirisi.
//
// KOHORT: seçili tarih aralığında GELEN oyuncular = pano_huni_cihaz.gun aralıkta (sıralamaya katılan; "yeni oyuncu" tanımıyla aynı, EK 4).
// KANAL: oyuncunun edinim etiketi (pano_huni_cihaz.kaynak; /api/kaynak yazar, oyun derlemesi 1300+):
//   google-ads → Google Ads · meta / meta-* / instagram → Meta · tiktok → TikTok · apple-ads → Apple Ads
//   play-organik / website / qr / profil → Organik · app-store → App Store (iPhone: organik + Google/Meta iPhone reklamı AYRILAMAZ)
//   play-diger → Play (diğer yönlendiren) · bilinmiyor → 1300 öncesi derleme (etiket yok).
//   Etiketi olmayan, uydurulmaz: o oyuncular "bilinmeyen" satırında kalır.
// SAYILAR (oyuncu başına, kohort oyuncularının BUGÜNE kadarki hepsi):
//   dönüş: kayıt gününden 1 / 3 / 7 gün sonra oynadı mı (yalnız o gün TAMAMLANMIŞ oyuncular paydada) — oy1 günlük özetinden
//   bölüm: oynanan bölüm (deneme) ve kazanılan; "ilk bölümde kalan" = hiç bölüm kazanmamış (sıradaki bölüm 1)
//   oturum: reklam_sayac olay "oturum_basla" (oyun henüz göndermiyor → "ölçülemiyor"; sunucu artık kabul ediyor)
//   reklam: geçiş gösterilen + ödüllü başlayan + banner gösterim (reklam_sayac)
//   reklam geliri (TL, tahmini): AdMob raporunun oyunculara dağıtılmış payı (pano_gelir_oyuncu; ülke × biçim × gösterim oranı).
//     AdMob raporu henüz gelmemiş günlerde: o günün geçiş + ödüllü gösterimi × dönemin ortalama gösterim geliri. Banner geliri GETİRİ 1'den sonra yazılan dağıtımlarda dahil.
//   satın alma (TL, mağaza payı düşülmüş): satin_sayac adedi × ürünün mağaza raporundaki ortalama net fiyatı
//     (App Store "pay", Google Play brüt × 0,85). Fiyatı raporda hiç görünmemiş ürün: "fiyat bilinmiyor" (tutar sayılmaz, adedi yazılır).
//   maliyet: dönemin kampanya harcaması (ekran kampanya listesi) kanal × platform; kurulum başı = harcama ÷ o kanalın gelen oyuncusu.
//     Harcamanın oyuncuya bağlanamayan kısmı (ör. Google/Meta iPhone kampanyası) ayrı yazılır, bölmeye girmez.
//   geri dönüş % = oyuncu başı toplam getiri ÷ kurulum başı maliyet × 100.
// OKUMA: oyun ve reklam/satın alma sayıları GÜNLÜK ÖZETTEN (oy1 + yeni tür rkk1; pano-d1-azalt-1 düzeni), kohort tek küçük sorgu, sonuç pano_sonuc'ta saklanır.
import { eksikGosterim, gosterimler } from "./reklam_say.mjs";      // REKLAM SAYIM 1
import { netTl } from "./satis_bekleyen.mjs";
import { tlKur } from "./kur.mjs";      // PANO KUR 1
import { gunOzetleri, gunEkle, gunTr, ozetBaglam, TUR_OY } from "./pano_ozet.mjs";
import { metaCoz } from "./kurulum_kaynak.mjs";      // anahtardan önce şifreli kaydedilmiş Meta kampanyaları okunurken çözülür

export const GETIRI = { saklaSn: 600, donus: [1, 3, 7] };
export const KANALLAR = [
  { k: "google", ad: "Google Ads", reklam: "google" }, { k: "meta", ad: "Meta", reklam: "meta" }, { k: "tiktok", ad: "TikTok", reklam: "tiktok" },
  { k: "apple", ad: "Apple Ads", reklam: "apple" }, { k: "organik", ad: "Organik (Google Play, site)" }, { k: "appstore", ad: "App Store (iPhone, ayrılamıyor)" },
  { k: "playdiger", ad: "Google Play · kaynağı belirsiz" }, { k: "bilinmeyen", ad: "Kaynak bilgisi gelmedi" }];
const KANAL_AD = Object.fromEntries(KANALLAR.map((x) => [x.k, x.ad]));
// yon: Google Play yönlendireninin utm_source değeri (yalnız play-diger için okunur). "(not set)" → TikTok EŞLEMESİ (aşağıda NEDEN.tiktokEsleme).
// PANO KAPANIS 1: eşleme yalnız TikTok'un Android reklamı o gün ya da bir gün önce harcama yaptıysa geçerli (tk = tiktokGunleri; verilmezse eski davranış).
//   TikTok 18.12'de durdu; sonraki "(not set)" oyuncular TikTok'a yazılmaz.
export function kanalBul(etiket, yon, gun = null, tk = null) {
  const e = String(etiket || "bilinmiyor");
  if (e === "play-diger" && yon === TIKTOK_YON && (!tk || !gun || tk.has(gun) || tk.has(gunEkle(gun, -1)))) return "tiktok";
  if (e === "google-ads" || e === "google-tahmin") return "google";      // JETFOLD: tahmin = kaynak ölçümünden önce, reklam çıkan ülkeden gelen Android oyuncusu
  if (e === "meta" || e.startsWith("meta-") || e === "instagram") return "meta";
  if (e === "tiktok") return "tiktok";
  if (e === "apple-ads") return "apple";
  if (e === "play-organik" || e === "website" || e === "qr" || e === "profil") return "organik";
  if (e === "app-store") return "appstore";
  if (e === "play-diger") return "playdiger";
  return "bilinmeyen";
}
// Neden oyuncuya bağlanmıyor (pano ve rapor aynı metni kullanır). 1.3.1'de Firebase, Meta SDK, TikTok SDK, ATT ve SKAdNetwork VAR:
//   bu kanallar kampanya düzeyinde reklam panelinde ölçülür; oyuncu bazında bağ yalnız platform oyuncuya ait bilgiyi verdiğinde kurulur.
// 17.12 doğrulama (canlı salt okunur): "play-diger" kayıtlarının HEPSİ utm_source "(not set)"; günü ve ülkesi TikTok Android kurulumlarıyla aynı
//   (16.12 TikTok 19 kurulum ↔ 20 oyuncu, 17.12 39 ↔ 45; ülkeler TR, GB, CA, AU; Google'ın Hindistan'ı yok) → eşleme.
export const TIKTOK_YON = "(not set)";
export const NEDEN = {
  tiktok: "Kurulum sayısı TikTok'un kendi raporunda; TikTok hangi oyuncunun reklamdan geldiğini bildirmiyor.",
  tiktokEsleme: "Eşleme (kesin değil): TikTok Android reklamı harcama yaparken Google Play'den \"kaynak yazmıyor\" diye gelen oyuncular TikTok sayıldı. 16–17.12'de TikTok'un sayısıyla uyuştu (19 / 39 kurulum, 20 / 45 oyuncu).",
  iosReklam: "iPhone'da hangi oyuncunun hangi reklamdan geldiği bilinmez (Apple kuralı; yalnız Apple Ads bağlanır). Google, Meta ve TikTok'un iPhone oyuncuları bu satırda.",
  iphonePanel: "iPhone kampanyası: kurulum sayısı reklam panelinden gelir; oyuncu bazında bağlanmaz (Apple kuralı).",
  bilinmeyen: "Oyun nereden geldiğini bildiremeden kapanmış: çoğu ilk ekranda çıkan Android oyuncusu. Yalnız 15–16 Aralık'ta kaydolanlarda neden eski sürüm (o sürüm kaynağı göndermiyordu).",
  oturum: "Bu dönemdeki oyunculardan oyunu açma sayısı gelmemiş (sayaç 18 Aralık'ta başladı).",
  harcamaYok: "Bu kanalda dönemde harcama yok.",
  oyuncuYok: "Bu kanaldan gelen oyuncu tanınmadı."
};
const BOLGE = { TR: "Türkiye", US: "ABD", IN: "Hindistan", GB: "Birleşik Krallık", BR: "Brezilya", MX: "Meksika", PH: "Filipinler", SA: "Suudi Arabistan" };      // JETFOLD: Arabistan
const AB = new Set(["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE"]);
export const bolgeBul = (ulke) => (!ulke ? "Bilinmiyor" : BOLGE[ulke] || (AB.has(ulke) ? "Avrupa" : "Diğer"));

const tabloYok = (e) => /no such (table|column|index|view)/i.test(String(e && e.message));
async function oku(db, sql, ...p) { try { return (await db.prepare(sql).bind(...p).all()).results || []; } catch (e) { if (tabloYok(e)) return []; throw e; } }
const yuv = (x, b = 2) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 10 ** b) / 10 ** b);

// TikTok Android reklamının (Jetfold) harcama yaptığı günler; 10 dk bellekte
const tkBellek = new WeakMap();
export async function tiktokGunleri(db) {
  const b = tkBellek.get(db), t = Date.now(); if (b && t - b.t < 600000) return b.s;
  const s = new Set((await oku(db, "SELECT DISTINCT gun, ad FROM tiktok_gun WHERE harcama > 0")).filter((x) => /^\s*(jetfold|jf)/i.test(x.ad || "") && !/iphone|ios/i.test(x.ad || "")).map((x) => x.gun));
  tkBellek.set(db, { t, s }); return s;
}

/* ───────── yeni günlük özet türü: rkk1 (oyuncu başına reklam / satın alma / dağıtılmış AdMob geliri) ───────── */
// Gün değeri: { r: [[id, gecis, odullu, banner, oturum]], s: [[id, urun, n]], g: [[id, tlMicro]] }
export const RKK_REKLAM_SQL = "SELECT gun, id, SUM(CASE WHEN olay = 'gecis_gosterildi' THEN say ELSE 0 END) AS g, SUM(CASE WHEN olay = 'odullu_basladi' THEN say ELSE 0 END) AS o,"
  + " SUM(CASE WHEN olay = 'banner_gosterim' THEN say ELSE 0 END) AS b, SUM(CASE WHEN olay = 'oturum_basla' THEN say ELSE 0 END) AS t"
  + " FROM reklam_sayac WHERE gun >= ? AND gun <= ? AND olay IN ('gecis_gosterildi', 'odullu_basladi', 'banner_gosterim', 'oturum_basla') GROUP BY gun, id";
export const RKK_SATIN_SQL = "SELECT gun, id, urun, SUM(say) AS n FROM satin_sayac WHERE gun >= ? AND gun <= ? GROUP BY gun, id, urun";
export const RKK_GELIR_SQL = "SELECT gun, id, SUM(tutar_micro) AS m FROM pano_gelir_oyuncu WHERE gun >= ? AND gun <= ? AND para = 'TRY' GROUP BY gun, id";
async function rkkHesap(db, lo, hi) {
  const m = new Map(), al = (g) => { let x = m.get(g); if (!x) m.set(g, x = { r: [], s: [], g: [] }); return x; };
  for (const r of await oku(db, RKK_REKLAM_SQL, lo, hi)) al(r.gun).r.push([r.id, Number(r.g) || 0, Number(r.o) || 0, Number(r.b) || 0, Number(r.t) || 0]);
  for (const r of await oku(db, RKK_SATIN_SQL, lo, hi)) al(r.gun).s.push([r.id, r.urun, Number(r.n) || 0]);
  for (const r of await oku(db, RKK_GELIR_SQL, lo, hi)) al(r.gun).g.push([r.id, Number(r.m) || 0]);
  return m;
}
export const TUR_RKK = { ad: "rkk1", bos: () => ({ r: [], s: [], g: [] }), hesapla: rkkHesap,
  ilkGun: async (db) => { const l = [];
    for (const t of ["reklam_sayac", "satin_sayac", "pano_gelir_oyuncu"]) { const r = (await oku(db, "SELECT MIN(gun) AS g FROM " + t))[0]; if (r && r.g) l.push(r.g); }
    return l.sort()[0] || null; } };

/* ───────── oyunun kendi ölçtüğü reklam geliri ─────────
   AdMob raporu oyunculara gün gün dağıtılır (pano_gelir_oyuncu; AdMob her yenilendiğinde). Dağıtımı henüz olmayan günlerde oyunun reklam ağından aldığı
   gelir değeri (reklam_gelir, kesinlik 3 = ağın bildirdiği değer; TCMB kuruyla TL) kullanılır; o da yoksa ortalama gösterim geliriyle tahmin. */
export const OLCUM_SQL = "SELECT gun, id, para, SUM(micro_toplam) AS m FROM reklam_gelir WHERE gun >= ? AND gun <= ? AND kesinlik = 3 GROUP BY gun, id, para";
export const OY_OLCUM_SQL = "SELECT gun, para, SUM(micro_toplam) AS m FROM reklam_gelir WHERE id = ? AND kesinlik = 3 GROUP BY gun, para";
export const olcumTl = (para, micro, kur) => { const k = tlKur(para, kur); return k > 0 ? (micro / 1e6) * k : null; };
export const BUGUN_NOT = "AdMob dağıtımı gelmemiş gün: oyunun ölçtüğü reklam geliri (reklam ağının bildirdiği değer, TL'ye çevrilmiş); dağıtım gelince onunla değişir.";

/* ───────── oyuncu birikimi ───────── */
// oy1 + rkk1 günlerinden kohort oyuncuları için: gün kümesi, deneme, kazanılan, reklam, gelir, satın alma
// olcum: Map(gün → Map(id → TL)), dağıtımı olmayan günler için; ölçümü olan oyuncunun o günkü gösterimi tahmine girmez
function biriktir(idler, oy, rkk, olcum = new Map()) {
  const m = new Map(); for (const id of idler) m.set(id, { gunler: new Set(), deneme: 0, kazanilan: 0, gecis: 0, odullu: 0, banner: 0, oturum: 0, oturumVar: false, gelirMicro: 0, tahminGosterim: 0, olcumTl: 0, satin: new Map() });
  for (const [g, gr] of oy) for (const x of gr) { const e = m.get(x[0]); if (!e) continue; e.gunler.add(g); e.deneme += x[4]; if (x[2] === "normal") e.kazanilan += x[5]; }
  // AdMob dağıtımı olan günler: o gün en az bir oyuncuya gelir dağıtılmış. Olmayan günlerin gösterimi ortalama gelirle tahmin edilir.
  let dagMicro = 0, dagGos = 0;
  for (const [g, v] of rkk) {
    const dagitildi = (v.g || []).length > 0, ol = (!dagitildi && olcum.get(g)) || new Map(), gm = new Map((v.g || []).map(([id, mc]) => [id, mc]));
    if (dagitildi) { for (const [, mc] of v.g) dagMicro += mc; for (const x of v.r || []) dagGos += x[1] + x[2]; }
    for (const [id, gc, od, bn, ot] of v.r || []) { const e = m.get(id); if (!e) continue; e.gecis += gc; e.odullu += od; e.banner += bn; e.oturum += ot; if (ot > 0) e.oturumVar = true; if (gc + od > 0 || ot > 0) e.gunler.add(g);
      if (!dagitildi && !ol.has(id)) e.tahminGosterim += gc + od; }
    for (const [id, t] of ol) { const e = m.get(id); if (e) e.olcumTl += t; }
    for (const [id, mc] of gm) { const e = m.get(id); if (e) e.gelirMicro += mc; }
    for (const [id, urun, n] of v.s || []) { const e = m.get(id); if (e) e.satin.set(urun, (e.satin.get(urun) || 0) + n); }
  }
  return { m, gosterimGeliri: dagGos ? dagMicro / 1e6 / dagGos : null };
}
// tek oyuncunun getirisi (TL)
// fiyat(urun) → o oyuncunun ülkesi ve mağazasındaki ele geçen tutar (P7: eskiden herkese Türkiye / ortalama fiyat yazılıyordu)
function oyuncuGetiri(e, fiyat, gosterimGeliri) {
  const reklamTl = e.gelirMicro / 1e6 + (e.olcumTl || 0) + (gosterimGeliri !== null ? e.tahminGosterim * gosterimGeliri : 0);
  let satinTl = 0, satinAdet = 0, fiyatsiz = 0; const urunler = [];
  for (const [u, n] of e.satin) { satinAdet += n; const f = fiyat(u); if (f === undefined || f === null) { fiyatsiz += n; urunler.push({ urun: u, adet: n, tl: null }); } else { satinTl += n * f; urunler.push({ urun: u, adet: n, tl: yuv(n * f) }); } }
  return { reklamTl, satinTl, satinAdet, fiyatsiz, urunler, toplamTl: reklamTl + satinTl };
}
const donusMu = (e, kayit, k, dun) => { const g = gunEkle(kayit, k); return g > dun ? null : e.gunler.has(g); };

/* ───────── kanal tablosu ───────── */
// yon: yalnız play-diger satırlarında, depodaki oyuncu kaydından (birincil anahtarla tek satır) yönlendiren utm_source
export const KOHORT_SQL = "SELECT h.id AS id, h.gun AS gun, h.platform AS platform, h.kaynak AS kaynak, u.ulke AS ulke, s.bolum AS bolum,"
  + " CASE WHEN h.kaynak = 'play-diger' THEN (SELECT json_extract(d.v, '$.kaynak.utm_source') FROM depo d WHERE d.k = 'oyuncu:' || h.id) END AS yon"
  + " FROM pano_huni_cihaz h LEFT JOIN oyuncu_ulke u ON u.id = h.id LEFT JOIN skor s ON s.id = h.id WHERE h.gun >= ? AND h.gun <= ?";
function bosSatir(k) { return { k, oyuncu: 0, ios: 0, android: 0, d: { 1: [0, 0], 3: [0, 0], 7: [0, 0] }, deneme: 0, kazanilan: 0, ilkBolumde: 0, gecis: 0, odullu: 0, banner: 0,
  oturum: 0, oturumOlcen: 0, reklamTl: 0, satinTl: 0, satinAdet: 0, fiyatsiz: 0, satinAlan: 0, harcamaTl: 0, bagsizTl: 0, bagsizNot: [], kurulumRapor: null, panel: {} }; }
function satirEkle(s, h, e, gt, dun) {
  s.oyuncu++; if (h.platform === "ios") s.ios++; else if (h.platform === "android") s.android++;
  for (const k of GETIRI.donus) { const d = donusMu(e, h.gun, k, dun); if (d !== null) { s.d[k][1]++; if (d) s.d[k][0]++; } }
  s.deneme += e.deneme; s.kazanilan += e.kazanilan; if ((Number(h.bolum) || 1) <= 1 && e.kazanilan === 0) s.ilkBolumde++;
  s.gecis += e.gecis; s.odullu += e.odullu; s.banner += e.banner; if (e.oturumVar) { s.oturum += e.oturum; s.oturumOlcen++; }
  s.reklamTl += gt.reklamTl; s.satinTl += gt.satinTl; s.satinAdet += gt.satinAdet; s.fiyatsiz += gt.fiyatsiz; if (gt.satinAdet > 0) s.satinAlan++;
}
function satirDis(s) {
  const n = s.oyuncu, bol = (a) => (n ? yuv(a / n, 1) : null), yz = (a, b) => (b ? yuv((100 * a) / b, 1) : null);
  const kb = s.harcamaTl > 0 && n ? yuv(s.harcamaTl / n) : null, ob = n ? yuv((s.reklamTl + s.satinTl) / n) : null;
  const neden = [];
  if (s.k === "tiktok") neden.push(n ? NEDEN.tiktokEsleme : NEDEN.tiktok);
  if (s.k === "appstore") neden.push(NEDEN.iosReklam);
  if (s.k === "bilinmeyen") neden.push(NEDEN.bilinmeyen);
  return { kanal: s.k, ad: s.k === "tiktok" && n ? "TikTok (eşleme)" : KANAL_AD[s.k] || s.k, oyuncu: n, ios: s.ios, android: s.android,
    harcamaTl: yuv(s.harcamaTl), bagsizTl: yuv(s.bagsizTl), bagsizNot: s.bagsizNot, kurulumRapor: s.kurulumRapor,
    panel: Object.entries(s.panel || {}).map(([p, v]) => ({ platform: p, tl: yuv(v.tl), kurulum: v.kurulum, kurulumBasiTl: v.kurulum > 0 ? yuv(v.tl / v.kurulum) : null, bagli: v.bagli })),
    kurulumBasiTl: kb, donus: Object.fromEntries(GETIRI.donus.map((k) => [k, { yuzde: yz(s.d[k][0], s.d[k][1]), donen: s.d[k][0], kisi: s.d[k][1] }])),
    bolum: bol(s.deneme), kazanilan: bol(s.kazanilan), ilkBolumdeYuzde: yz(s.ilkBolumde, n), ilkBolumde: s.ilkBolumde,
    oturum: s.oturumOlcen ? yuv(s.oturum / s.oturumOlcen, 1) : null, oturumOlcen: s.oturumOlcen,
    gecis: bol(s.gecis), odullu: bol(s.odullu), banner: bol(s.banner), reklamTl: yuv(s.reklamTl), oyuncuBasiReklamTl: n ? yuv(s.reklamTl / n) : null,
    satinAlan: s.satinAlan, satinAlanYuzde: yz(s.satinAlan, n), satinAdet: s.satinAdet, satinTl: yuv(s.satinTl), fiyatsizAdet: s.fiyatsiz,
    toplamTl: yuv(s.reklamTl + s.satinTl), oyuncuBasiTl: ob, geriDonus: kb && ob !== null ? yuv((100 * ob) / kb, 0) : null, neden };
}

/* kampanya listesi (ekran yanıtındaki para.kampanya.liste) → kanal başına bağlanabilen / bağlanamayan harcama */
export function harcamaDagit(liste, satirlar) {
  for (const c of liste || []) {
    const tl = Number(c.tl) || 0; if (!(tl > 0)) continue;
    const k = c.kanal === "google" ? "google" : c.kanal === "meta" ? "meta" : c.kanal === "tiktok" ? "tiktok" : c.kanal === "apple" ? "apple" : null; if (!k) continue;
    const s = satirlar.get(k), iphone = c.platform === "iPhone", p = c.platform || "Platform belirsiz", bagli = !(iphone && k !== "apple");
    // PANEL: kampanya düzeyindeki harcama + kurulum (reklam platformunun kendi raporu), platform platform — bağlanamayan iPhone dahil
    const pv = (s.panel[p] = s.panel[p] || { tl: 0, kurulum: null, bagli }); pv.tl += tl; if (c.kurulum !== null && c.kurulum !== undefined) pv.kurulum = (pv.kurulum || 0) + Number(c.kurulum);
    if (!bagli) {      // iPhone'daki Google / Meta / TikTok kurulumları "App Store"a düşer: harcama bu kanalın oyuncusuna bölünmez
      s.bagsizTl += tl; s.bagsizNot.push((c.yer || c.ad) + " (iPhone) " + Math.round(tl) + " TL"); continue;
    }
    s.harcamaTl += tl;
    if (c.kurulum !== null && c.kurulum !== undefined) s.kurulumRapor = (s.kurulumRapor || 0) + Number(c.kurulum);
  }
}

// ana hesap: ar = { bas, bit }, X = { simdi, kur, ox? }, kampanyaListe: ekran yanıtından
export async function getiriHesapla(db, ar, X, kampanyaListe, G = GETIRI) {
  const ox = X.ox || ozetBaglam(X.simdi), bugun = ox.bugun || gunTr(X.simdi), dun = gunEkle(bugun, -1);
  const kohort = await oku(db, KOHORT_SQL, ar.bas, ar.bit), idler = new Set(kohort.map((h) => h.id));
  const [oy, rkk] = idler.size ? [await gunOzetleri(db, TUR_OY, ar.bas, bugun, ox), await gunOzetleri(db, TUR_RKK, ar.bas, bugun, ox)] : [new Map(), new Map()], tkGun = await tiktokGunleri(db);
  // REKLAM SAYIM 1: oyunun sayacının kaçırdığı gösterimler (saklanan özet değişmez: satırlar kopyalanır)
  if (idler.size) for (const f of await eksikGosterim(db, ar.bas, bugun)) { if (!idler.has(f.id)) continue; const v = rkk.get(f.gun) || { r: [], s: [], g: [] }, y = { ...v, r: [...v.r] }; y.r.push([f.id, f.olay === "gecis_gosterildi" ? f.n : 0, f.olay === "odullu_basladi" ? f.n : 0, f.olay === "banner_gosterim" ? f.n : 0, 0]); rkk.set(f.gun, y); }
  // dağıtımı olmayan günler: kohort oyuncularının oyun ölçümü (gün birincil anahtarın başı)
  const olcum = new Map(), eksikG = [...rkk].filter(([, v]) => !(v.g || []).length).map(([g]) => g).sort(), olcenler = new Set(); let olcumT = 0;
  if (idler.size && eksikG.length) for (const r of await oku(db, OLCUM_SQL, eksikG[0], eksikG.at(-1))) { if (!idler.has(r.id) || !eksikG.includes(r.gun)) continue; const t = olcumTl(r.para, Number(r.m) || 0, X.kur); if (t === null) continue;
    let m = olcum.get(r.gun); if (!m) olcum.set(r.gun, m = new Map()); m.set(r.id, (m.get(r.id) || 0) + t); olcenler.add(r.id); olcumT += t; }
  const { m, gosterimGeliri } = biriktir(idler, oy, rkk, olcum);
  const satirlar = new Map(KANALLAR.map((x) => [x.k, bosSatir(x.k)])), bolge = new Map(), toplam = bosSatir("toplam");
  for (const h of kohort) {
    const k = kanalBul(h.kaynak, h.yon, h.gun, tkGun), e = m.get(h.id), gt = oyuncuGetiri(e, (u) => netTl(u, h.ulke, X.kur, h.platform), gosterimGeliri);
    satirEkle(satirlar.get(k), h, e, gt, dun); satirEkle(toplam, h, e, gt, dun);
    const b = k + "|" + bolgeBul(h.ulke); let bs = bolge.get(b); if (!bs) bolge.set(b, bs = { ...bosSatir(k), bolge: bolgeBul(h.ulke) }); satirEkle(bs, h, e, gt, dun);
  }
  harcamaDagit(kampanyaListe, satirlar);
  // bölge harcaması: kampanya adındaki bölge (Türkiye / ABD / Hindistan / Avrupa …); iPhone Google/Meta yine bağlanmaz
  for (const c of kampanyaListe || []) {
    const tl = Number(c.tl) || 0, k = ["google", "meta", "tiktok", "apple"].includes(c.kanal) ? c.kanal : null; if (!(tl > 0) || !k || !c.yer) continue;
    if (k !== "apple" && c.platform === "iPhone") continue;
    const a = k + "|" + c.yer; let bs = bolge.get(a); if (!bs) bolge.set(a, bs = { ...bosSatir(k), bolge: c.yer }); bs.harcamaTl += tl;
  }
  for (const s of satirlar.values()) toplam.harcamaTl += s.harcamaTl, toplam.bagsizTl += s.bagsizTl;
  const kanallar = KANALLAR.map((x) => satirDis(satirlar.get(x.k))).map((s) => {
    if (["google", "meta", "tiktok", "apple"].includes(s.kanal) && !s.oyuncu && s.harcamaTl) s.neden = [...new Set([...s.neden, s.kanal === "tiktok" ? NEDEN.tiktok : NEDEN.oyuncuYok])];
    return s;
  }).filter((s) => s.oyuncu || s.harcamaTl || s.bagsizTl);
  const bolgeler = [...bolge.values()].map((s) => { const d = { ...satirDis(s), bolge: s.bolge }; if (!d.oyuncu && d.harcamaTl && !d.neden.length) d.neden = [s.k === "tiktok" ? NEDEN.tiktok : NEDEN.oyuncuYok]; return d; }).filter((s) => s.oyuncu || s.harcamaTl)
    .sort((a, b) => KANALLAR.findIndex((x) => x.k === a.kanal) - KANALLAR.findIndex((x) => x.k === b.kanal) || b.oyuncu - a.oyuncu);
  const t = satirDis(toplam);
  return { ok: true, bas: ar.bas, bit: ar.bit, bugun, kanallar, bolgeler, toplam: t, gosterimGeliri: yuv(gosterimGeliri, 4),
    oturumOlculuyor: toplam.oturumOlcen > 0, satinOlculuyor: true, olcumGunleri: [...olcum.keys()].sort(),
    bugunOlcumTl: yuv(olcumT, 2), bugunOlcumOyuncu: olcenler.size,
    not: { reklamGeliri: "AdMob gelirinin oyunculara dağıtılmış payı (ülke, reklam türü ve gösterim sayısına göre). " + BUGUN_NOT,
      satin: "Oyunun bildirdiği satın alma × oyuncunun ülkesindeki ele geçen tutar (vergi ve mağaza payı düşülmüş).", donus: "Kayıttan 1/3/7 gün sonra oynayan; o gün henüz bitmediyse paydaya girmez." } };
}

/* ───────── tek oyuncu (oyuncu ayrıntısı; yalnız tıklanan oyuncu okunur) ───────── */
export const OY_KAYIT_SQL = "SELECT h.gun AS gun, h.platform AS platform, h.kaynak AS kaynak, (SELECT v FROM depo WHERE k = ?) AS depo, (SELECT ulke FROM oyuncu_ulke u WHERE u.id = h.id) AS ulke FROM pano_huni_cihaz h WHERE h.id = ?";
export const OY_REKLAM_SQL = "SELECT gun, SUM(CASE WHEN olay = 'gecis_gosterildi' THEN say ELSE 0 END) AS g, SUM(CASE WHEN olay = 'odullu_basladi' THEN say ELSE 0 END) AS o,"
  + " SUM(CASE WHEN olay = 'banner_gosterim' THEN say ELSE 0 END) AS b, SUM(CASE WHEN olay = 'oturum_basla' THEN say ELSE 0 END) AS t FROM reklam_sayac WHERE id = ?"
  + " AND olay IN ('gecis_gosterildi', 'odullu_basladi', 'banner_gosterim', 'oturum_basla') GROUP BY gun";
export const OY_GELIR_SQL = "SELECT gun, SUM(tutar_micro) AS m FROM pano_gelir_oyuncu WHERE id = ? AND para = 'TRY' GROUP BY gun";
export const OY_SATIN_SQL = "SELECT urun, SUM(say) AS n FROM satin_sayac WHERE id = ? GROUP BY urun";
// AdMob dağıtımının yapıldığı en son gün (sonrasındaki gösterimler tahminle)
export const SON_DAGITIM_SQL = "SELECT MAX(gun) AS g FROM pano_gelir_oyuncu";
const kaynakDetay = (depo) => { try { const v = JSON.parse(depo || "null"); return v && typeof v === "object" ? v : null; } catch (e) { return null; } };
// kaynak ayrıntısı (kurulum_kaynak.mjs yazar): utm_*, gclid, meta { campaign_name, adgroup_name … } | metaSifreli, apple { campaignId … }
export function kampanyaBul(d, kanal) {
  const k = d && d.kaynak && typeof d.kaynak === "object" ? d.kaynak : null, s = (v) => (typeof v === "string" || typeof v === "number") && String(v).trim() ? String(v).trim().slice(0, 80) : null;
  if (k && k.meta && typeof k.meta === "object") { const a = s(k.meta.campaign_name) || s(k.meta.campaign_id), b = s(k.meta.adgroup_name); if (a) return { ad: a + (b ? " · " + b : ""), neden: null }; }
  if (k && k.apple && typeof k.apple === "object" && s(k.apple.campaignId)) return { ad: "Apple Ads kampanya " + s(k.apple.campaignId), neden: null };
  // Meta yönlendireninde utm_campaign "fb4a" / "ig4a" (Facebook / Instagram uygulaması) — kampanya adı DEĞİL (17.12 canlıda doğrulandı)
  const metaYer = k && /instagram/i.test(String(k.utm_source || "")) || (k && k.utm_campaign === "ig4a") ? "Instagram" : k && (/facebook/i.test(String(k.utm_source || "")) || k.utm_campaign === "fb4a") ? "Facebook" : null;
  if (kanal !== "meta" && k && s(k.utm_campaign) && k.utm_campaign !== "(not set)") return { ad: s(k.utm_campaign), neden: null };
  if (kanal === "meta" && k && s(k.utm_campaign) && !["fb4a", "ig4a"].includes(k.utm_campaign)) return { ad: s(k.utm_campaign), neden: null };
  const neden = kanal === "google" ? "Google Play bilgisinde kampanya adı yok, yalnız tıklama kimliği (gclid) var (17.12 canlıda bütün Google kayıtları böyle); kampanya düzeyi Google Ads panelinde ölçülüyor."
    : kanal === "meta" ? (metaYer ? metaYer + " reklamı. " : "") + (k && k.metaCozulemedi ? "Kampanya adı sunucudaki META_YONLENDIREN_ANAHTAR ile çözülemedi (anahtar yanlış olabilir)." : k && k.metaSifreli ? "Kampanya adı şifreli geldi; sunucuya META_YONLENDIREN_ANAHTAR eklenince çözülür (kampanya düzeyi Meta panelinde ölçülüyor)." : "Kampanya bilgisi gelmedi (kampanya düzeyi Meta panelinde ölçülüyor).")
    : kanal === "tiktok" ? "Kampanya ayrımı yok: TikTok kampanya bilgisini oyuncuya vermiyor (kampanya düzeyi TikTok panelinde ölçülüyor)."
    : kanal === "organik" ? null : kanal === "playdiger" ? "Yönlendiren bilinen bir reklam ağı değil" + (k && s(k.utm_source) ? " (" + s(k.utm_source) + ")" : "") + "."
    : kanal === "apple" ? "Apple kampanya kimliği gelmedi." : null;
  return { ad: null, neden };
}
// oynananGunler: oyuncunun oynadığı günler (oyuncu ayrıntısı zaten okudu), bolum: { deneme, kazanilan, ulasilan }
// AdMob raporu gelmemiş günlerin gösterimi: oyuncunun KENDİ dağıtılmış gelir / gösterim oranıyla (yoksa tahmin edilmez)
export async function oyuncuGetiriTek(db, id, X, oynananGunler, bolum) {
  const bugun = gunTr(X.simdi), dun = gunEkle(bugun, -1);
  const kr = (await oku(db, OY_KAYIT_SQL, "oyuncu:" + id, id))[0] || null, d = kr ? kaynakDetay(kr.depo) : null;
  const etiket = (kr && kr.kaynak && kr.kaynak !== "bilinmiyor" ? kr.kaynak : null) || (d && d.edinim) || "bilinmiyor", k = kanalBul(etiket, d && d.kaynak && d.kaynak.utm_source, kr && kr.gun, await tiktokGunleri(db));
  const kayit = kr ? kr.gun : null, ilkAcilis = d && Number(d.olusturma) ? Number(d.olusturma) : null;
  let dagGos = 0;
  const rk = await oku(db, OY_REKLAM_SQL, id), gl = await oku(db, OY_GELIR_SQL, id), sn = await oku(db, OY_SATIN_SQL, id), sd = (await oku(db, SON_DAGITIM_SQL))[0];
  for (const [g, x] of (await gosterimler(db, [id])).get(id) || []) { let r = rk.find((y) => y.gun === g); if (!r) rk.push(r = { gun: g, g: 0, o: 0, b: 0, t: 0 }); r.g = Math.max(Number(r.g) || 0, x.gecis_gosterildi || 0); r.o = Math.max(Number(r.o) || 0, x.odullu_basladi || 0); r.b = Math.max(Number(r.b) || 0, x.banner_gosterim || 0); }      // REKLAM SAYIM 1
  const sonDag = sd && sd.g ? sd.g : null, e = { gunler: new Set(oynananGunler || []), gecis: 0, odullu: 0, banner: 0, oturum: 0, oturumVar: false, gelirMicro: 0, tahminGosterim: 0, olcumTl: 0, satin: new Map(), deneme: 0, kazanilan: 0 };
  // dağıtımı olmayan günler: oyunun ölçümü (yalnız bu oyuncunun satırları)
  const olc = new Map(), dagVar = new Set(gl.map((r) => r.gun));
  for (const r of await oku(db, OY_OLCUM_SQL, id)) { if (r.gun !== bugun && (dagVar.has(r.gun) || (sonDag && r.gun <= sonDag))) continue; const t = olcumTl(r.para, Number(r.m) || 0, X.kur); if (t !== null) olc.set(r.gun, (olc.get(r.gun) || 0) + t); }
  if (olc.has(bugun)) { const y = gl.filter((r) => r.gun === bugun), pay = y.reduce((a, r) => a + (Number(r.m) || 0), 0) / 1e6; if (pay >= olc.get(bugun)) olc.delete(bugun); else for (const r of y) r.m = 0; }      // BUGÜN GELİR 1: dağıtımdan sonra görülen reklam: büyük olan
  const bugunTl = olc.size ? [...olc.values()].reduce((a, b) => a + b, 0) : null; if (bugunTl !== null) e.olcumTl = bugunTl;
  for (const r of rk) { e.gecis += Number(r.g) || 0; e.odullu += Number(r.o) || 0; e.banner += Number(r.b) || 0; const t = Number(r.t) || 0; e.oturum += t; if (t > 0) e.oturumVar = true;
    if (olc.has(r.gun)) continue;
    if (!sonDag || r.gun > sonDag) e.tahminGosterim += (Number(r.g) || 0) + (Number(r.o) || 0); else dagGos += (Number(r.g) || 0) + (Number(r.o) || 0); }
  for (const r of gl) e.gelirMicro += Number(r.m) || 0;
  for (const r of sn) e.satin.set(r.urun, Number(r.n) || 0);
  const gt = oyuncuGetiri(e, (u) => netTl(u, kr && kr.ulke, X.kur, kr && kr.platform), dagGos && e.gelirMicro ? e.gelirMicro / 1e6 / dagGos : null);
  const neden = k === "tiktok" ? NEDEN.tiktokEsleme : k === "appstore" ? NEDEN.iosReklam : k === "bilinmeyen" ? NEDEN.bilinmeyen : k === "playdiger" ? "Google Play yönlendiren bilgisi bilinen bir reklam ağına ait değil." : null;
  // kayıt değiştirilmez: şifreli Meta bilgisi yalnız yanıtta çözülür
  if (X.metaAnahtar && d && d.kaynak && d.kaynak.metaSifreli && !d.kaynak.meta && d.kaynak.utm_content) {
    let j = null; try { j = JSON.parse(d.kaynak.utm_content); } catch (e) { /* bozuk */ }
    const m = await metaCoz(j, X.metaAnahtar); if (m) d.kaynak.meta = m; else d.kaynak.metaCozulemedi = true;
  }
  const kmp = kampanyaBul(d, k);
  return { kanal: k, kanalAd: KANAL_AD[k], etiket, kampanya: kmp.ad, kampanyaNeden: kmp.neden, kanalNeden: neden, yonlendiren: d && d.kaynak && typeof d.kaynak.utm_source === "string" ? d.kaynak.utm_source.slice(0, 60) : null, kayitGun: kayit, ilkAcilis,
    donus: Object.fromEntries(G_DONUS.map((n) => [n, kayit ? donusMu(e, kayit, n, dun) : null])),
    bolum, oturum: e.oturumVar ? e.oturum : null, oturumNeden: e.oturumVar ? null : NEDEN.oturum,
    reklam: { gecis: e.gecis, odullu: e.odullu, banner: e.banner, tl: yuv(gt.reklamTl), tahminiGosterim: e.tahminGosterim, bugunOlcumTl: bugunTl === null ? null : yuv(bugunTl, 4), bugunNot: bugunTl === null ? null : BUGUN_NOT },
    satin: { adet: gt.satinAdet, tl: yuv(gt.satinTl), fiyatsiz: gt.fiyatsiz, urunler: gt.urunler }, toplamTl: yuv(gt.toplamTl) };
}
const G_DONUS = GETIRI.donus;
