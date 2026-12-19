// KNOCK SHOT — PANO REKLAM GETİRİ 1 (17.12.2026): "Reklamdan gelenler" — kanal başına gelen oyuncu, maliyet, tutma, oyun, reklam ve satın alma getirisi.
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
import { LISTE, netTl } from "./satis_bekleyen.mjs";
import { gunOzetleri, gunEkle, gunTr, ozetBaglam, TUR_OY } from "./pano_ozet.mjs";
import { metaCoz } from "./kurulum_kaynak.mjs";      // anahtardan önce şifreli kaydedilmiş Meta kampanyaları okunurken çözülür

export const GETIRI = { saklaSn: 600, playPay: 0.85, donus: [1, 3, 7], fiyatGun: 120 };
export const KANALLAR = [
  { k: "google", ad: "Google Ads", reklam: "google" }, { k: "meta", ad: "Meta", reklam: "meta" }, { k: "tiktok", ad: "TikTok", reklam: "tiktok" },
  { k: "apple", ad: "Apple Ads", reklam: "apple" }, { k: "organik", ad: "Organik (Google Play, site)" }, { k: "appstore", ad: "App Store (iPhone, ayrılamıyor)" },
  { k: "playdiger", ad: "Google Play · diğer yönlendiren" }, { k: "bilinmeyen", ad: "Bilinmeyen (1300 öncesi sürüm)" }];
const KANAL_AD = Object.fromEntries(KANALLAR.map((x) => [x.k, x.ad]));
// yon: Google Play yönlendireninin utm_source değeri (yalnız play-diger için okunur). "(not set)" → TikTok EŞLEMESİ (aşağıda NEDEN.tiktokEsleme).
export function kanalBul(etiket, yon) {
  const e = String(etiket || "bilinmiyor");
  if (e === "play-diger" && yon === TIKTOK_YON) return "tiktok";
  if (e === "google-ads") return "google";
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
  tiktok: "Kampanya düzeyinde TikTok panelinde ölçülüyor; oyuncu bazında bağlanmıyor (TikTok, Google Play yönlendirenine kampanya bilgisi yazmıyor; 1.3.1'deki TikTok SDK kurulumu TikTok'a bildirir ama kampanya bilgisini oyuna geri vermez).",
  tiktokEsleme: "Oyuncu bazında EŞLEME: Google Play yönlendireni \"(not set)\" gelen Android oyuncuları TikTok sayıldı (16–17.12: TikTok paneli 19 / 39 kurulum ↔ 20 / 45 oyuncu; ülkeler TR, GB, CA, AU aynı). Kesin bağ değil; kampanya ayrımı yok.",
  iosReklam: "iPhone'da Google, Meta ve TikTok kampanya düzeyinde reklam panelinde ölçülüyor; oyuncu bazında bağlanmıyor (Apple kuralı: oyuncuya yalnız Apple Ads bağlanır). Bu oyuncular App Store satırında.",
  iphonePanel: "iPhone kampanyası: kampanya düzeyinde reklam panelinde ölçülüyor; oyuncu bazında bağlanmıyor (Apple kuralı).",
  bilinmeyen: "Oyuncu 1300 öncesi sürümle kayıt oldu; o sürüm nereden geldiğini göndermiyordu.",
  oturum: "Oyun oturum sayısını henüz göndermiyor (sunucu hazır; sonraki canlı pakette gelir).",
  harcamaYok: "Bu kanalda dönemde harcama yok.",
  oyuncuYok: "Bu kanaldan gelen oyuncu tanınmadı (kanal etiketi 1300+ sürümde; öncekiler Bilinmeyen satırında)."
};
const BOLGE = { TR: "Türkiye", US: "ABD", IN: "Hindistan", GB: "Birleşik Krallık", BR: "Brezilya", MX: "Meksika", PH: "Filipinler" };
const AB = new Set(["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE"]);
export const bolgeBul = (ulke) => (!ulke ? "Bilinmiyor" : BOLGE[ulke] || (AB.has(ulke) ? "Avrupa" : "Diğer"));

const tabloYok = (e) => /no such (table|column|index|view)/i.test(String(e && e.message));
async function oku(db, sql, ...p) { try { return (await db.prepare(sql).bind(...p).all()).results || []; } catch (e) { if (tabloYok(e)) return []; throw e; } }
const yuv = (x, b = 2) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 10 ** b) / 10 ** b);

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

/* ───────── ürün fiyatları (mağaza raporlarından, TL, mağaza payı düşülmüş) ───────── */
const URUN_ON = "com.tealbirdgames.knockshot.";
export const FIYAT_ASC_SQL = "SELECT birim, para, SUM(adet) AS adet, SUM(json_extract(veri, '$.pay') * adet) AS net, MAX(json_extract(veri, '$.pay_para')) AS pp FROM pano_gelir_gun"
  + " WHERE kaynak = 'asc' AND gun >= ? AND json_extract(veri, '$.tur') = 'iap' GROUP BY birim, para";
export const FIYAT_PLAY_SQL = "SELECT urun, para, SUM(adet) AS adet, SUM(micro) AS micro FROM pano_play_gun WHERE kaynak = 'sales' AND gun >= ? GROUP BY urun, para";
export async function urunFiyatlari(db, bugun, kur, G = GETIRI) {
  const lo = gunEkle(bugun, -G.fiyatGun), t = new Map();
  const ekle = (urun, adet, tl) => { if (!urun || !(adet > 0) || !(tl >= 0)) return; const e = t.get(urun) || { adet: 0, tl: 0 }; e.adet += adet; e.tl += tl; t.set(urun, e); };
  const tlYap = (v, para) => (para === "TRY" ? v : para === "USD" && kur ? v * kur : null);
  for (const r of await oku(db, FIYAT_ASC_SQL, lo)) { const tl = tlYap(Number(r.net) || 0, r.pp || r.para); if (tl !== null) ekle(String(r.birim).replace(URUN_ON, ""), Number(r.adet) || 0, tl); }
  for (const r of await oku(db, FIYAT_PLAY_SQL, lo)) { const tl = tlYap(((Number(r.micro) || 0) / 1e6) * G.playPay, r.para); if (tl !== null) ekle(String(r.urun).replace(URUN_ON, ""), Number(r.adet) || 0, tl); }
  const f = {}; for (const u of Object.keys(LISTE)) f[u] = yuv(netTl(u, "TR", kur));      // PANO SATIŞ ANINDA 1: raporda hiç satılmamış ürün → liste fiyatının neti (yaklaşık)
  for (const [u, e] of t) f[u] = yuv(e.tl / e.adet); return f;
}

/* ───────── bugün: oyunun kendi ölçtüğü reklam geliri ─────────
   AdMob raporu oyunculara ertesi gün(ler) dağıtılır (pano_gelir_oyuncu). Dağıtım gelmemiş BUGÜN için oyunun reklam ağından aldığı
   gelir değeri (reklam_gelir, kesinlik 3 = ağın bildirdiği kesin değer) kullanılır; para birimi çoğunlukla USD → TL (sade kur).
   Geçmiş günler değişmez: dağıtılmışsa pano_gelir_oyuncu, değilse ortalama gösterim geliriyle tahmin. */
export const BUGUN_OLCUM_SQL = "SELECT id, para, SUM(micro_toplam) AS m FROM reklam_gelir WHERE gun = ? AND kesinlik = 3 GROUP BY id, para";
export const OY_BUGUN_OLCUM_SQL = "SELECT para, SUM(micro_toplam) AS m FROM reklam_gelir WHERE gun = ? AND id = ? AND kesinlik = 3 GROUP BY para";
export const olcumTl = (para, micro, kur) => (para === "TRY" ? micro / 1e6 : para === "USD" && kur > 0 ? (micro / 1e6) * kur : null);
export const BUGUN_NOT = "Bugün: oyunun ölçtüğü reklam geliri (reklam ağının bildirdiği değer, USD → TL); AdMob dağıtımı gelince onunla değişir.";

/* ───────── oyuncu birikimi ───────── */
// oy1 + rkk1 günlerinden kohort oyuncuları için: gün kümesi, deneme, kazanılan, reklam, gelir, satın alma
// bugunOlcum: Map(id → TL), yalnız bugün (dağıtım yoksa); o oyuncunun bugünkü gösterimi tahmine girmez
function biriktir(idler, oy, rkk, bugun = null, bugunOlcum = new Map()) {
  const m = new Map(); for (const id of idler) m.set(id, { gunler: new Set(), deneme: 0, kazanilan: 0, gecis: 0, odullu: 0, banner: 0, oturum: 0, oturumVar: false, gelirMicro: 0, tahminGosterim: 0, olcumTl: 0, satin: new Map() });
  for (const [g, gr] of oy) for (const x of gr) { const e = m.get(x[0]); if (!e) continue; e.gunler.add(g); e.deneme += x[4]; if (x[2] === "normal") e.kazanilan += x[5]; }
  // AdMob dağıtımı olan günler: o gün en az bir oyuncuya gelir dağıtılmış. Olmayan günlerin gösterimi ortalama gelirle tahmin edilir.
  let dagMicro = 0, dagGos = 0;
  for (const [g, v] of rkk) {
    const dagitildi = (v.g || []).length > 0, gm = new Map((v.g || []).map(([id, mc]) => [id, mc]));
    if (dagitildi) { for (const [, mc] of v.g) dagMicro += mc; for (const x of v.r || []) dagGos += x[1] + x[2]; }
    for (const [id, gc, od, bn, ot] of v.r || []) { const e = m.get(id); if (!e) continue; e.gecis += gc; e.odullu += od; e.banner += bn; e.oturum += ot; if (ot > 0) e.oturumVar = true; if (gc + od > 0 || ot > 0) e.gunler.add(g);
      if (!dagitildi && !(g === bugun && bugunOlcum.has(id))) e.tahminGosterim += gc + od; }
    if (g === bugun && !dagitildi) for (const [id, t] of bugunOlcum) { const e = m.get(id); if (e) e.olcumTl += t; }
    for (const [id, mc] of gm) { const e = m.get(id); if (e) e.gelirMicro += mc; }
    for (const [id, urun, n] of v.s || []) { const e = m.get(id); if (e) e.satin.set(urun, (e.satin.get(urun) || 0) + n); }
  }
  return { m, gosterimGeliri: dagGos ? dagMicro / 1e6 / dagGos : null };
}
// tek oyuncunun getirisi (TL)
function oyuncuGetiri(e, fiyat, gosterimGeliri) {
  const reklamTl = e.gelirMicro / 1e6 + (e.olcumTl || 0) + (gosterimGeliri !== null ? e.tahminGosterim * gosterimGeliri : 0);
  let satinTl = 0, satinAdet = 0, fiyatsiz = 0; const urunler = [];
  for (const [u, n] of e.satin) { satinAdet += n; const f = fiyat[u]; if (f === undefined || f === null) { fiyatsiz += n; urunler.push({ urun: u, adet: n, tl: null }); } else { satinTl += n * f; urunler.push({ urun: u, adet: n, tl: yuv(n * f) }); } }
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
  const [oy, rkk, fiyat] = idler.size
    ? [await gunOzetleri(db, TUR_OY, ar.bas, bugun, ox), await gunOzetleri(db, TUR_RKK, ar.bas, bugun, ox), await urunFiyatlari(db, bugun, X.kur, G)]
    : [new Map(), new Map(), {}];
  // bugün: kohort oyuncularının oyun ölçümü (gün birincil anahtarın başı: yalnız bugünün satırları okunur)
  const bugunOlcum = new Map();
  if (idler.size) for (const r of await oku(db, BUGUN_OLCUM_SQL, bugun)) { if (!idler.has(r.id)) continue; const t = olcumTl(r.para, Number(r.m) || 0, X.kur); if (t !== null) bugunOlcum.set(r.id, (bugunOlcum.get(r.id) || 0) + t); }
  const { m, gosterimGeliri } = biriktir(idler, oy, rkk, bugun, bugunOlcum);
  const satirlar = new Map(KANALLAR.map((x) => [x.k, bosSatir(x.k)])), bolge = new Map(), toplam = bosSatir("toplam");
  for (const h of kohort) {
    const k = kanalBul(h.kaynak, h.yon), e = m.get(h.id), gt = oyuncuGetiri(e, fiyat, gosterimGeliri);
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
  return { ok: true, bas: ar.bas, bit: ar.bit, bugun, kanallar, bolgeler, toplam: t, fiyat, gosterimGeliri: yuv(gosterimGeliri, 4),
    oturumOlculuyor: toplam.oturumOlcen > 0, satinOlculuyor: Object.keys(fiyat).length > 0,
    bugunOlcumTl: yuv([...bugunOlcum.values()].reduce((a, b) => a + b, 0), 2), bugunOlcumOyuncu: bugunOlcum.size,
    not: { reklamGeliri: "AdMob gelirinin oyunculara dağıtılmış payı (ülke × biçim × gösterim; banner bu sürümden sonra hesaplanan günlerde dahil); rapor gelmemiş günler ortalama gösterim geliriyle tahmini. " + BUGUN_NOT,
      satin: "Mağaza raporundaki ortalama net fiyat × oyunun bildirdiği satın alma adedi.", donus: "Kayıttan 1/3/7 gün sonra oynayan; o gün henüz bitmediyse paydaya girmez." } };
}

/* ───────── tek oyuncu (oyuncu ayrıntısı; yalnız tıklanan oyuncu okunur) ───────── */
export const OY_KAYIT_SQL = "SELECT h.gun AS gun, h.platform AS platform, h.kaynak AS kaynak, (SELECT v FROM depo WHERE k = ?) AS depo FROM pano_huni_cihaz h WHERE h.id = ?";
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
// ürün fiyatları: çalışma örneği başına 10 dk bellekte (oyuncu ayrıntısı her tıkta mağaza raporunu taramasın)
const fiyatBellek = new WeakMap();
export async function fiyatlarSakli(db, bugun, kur) {
  const b = fiyatBellek.get(db), t = Date.now(); if (b && b.gun === bugun && b.kur === kur && t - b.t < 600000) return b.f;
  const f = await urunFiyatlari(db, bugun, kur); fiyatBellek.set(db, { f, gun: bugun, kur, t }); return f;
}
// oynananGunler: oyuncunun oynadığı günler (oyuncu ayrıntısı zaten okudu), bolum: { deneme, kazanilan, ulasilan }
// AdMob raporu gelmemiş günlerin gösterimi: oyuncunun KENDİ dağıtılmış gelir / gösterim oranıyla (yoksa tahmin edilmez)
export async function oyuncuGetiriTek(db, id, X, oynananGunler, bolum) {
  const bugun = gunTr(X.simdi), dun = gunEkle(bugun, -1);
  const kr = (await oku(db, OY_KAYIT_SQL, "oyuncu:" + id, id))[0] || null, d = kr ? kaynakDetay(kr.depo) : null;
  const etiket = (kr && kr.kaynak && kr.kaynak !== "bilinmiyor" ? kr.kaynak : null) || (d && d.edinim) || "bilinmiyor", k = kanalBul(etiket, d && d.kaynak && d.kaynak.utm_source);
  const kayit = kr ? kr.gun : null, ilkAcilis = d && Number(d.olusturma) ? Number(d.olusturma) : null;
  let dagGos = 0;
  const rk = await oku(db, OY_REKLAM_SQL, id), gl = await oku(db, OY_GELIR_SQL, id), sn = await oku(db, OY_SATIN_SQL, id), sd = (await oku(db, SON_DAGITIM_SQL))[0];
  const fiyat = await fiyatlarSakli(db, bugun, X.kur);
  const sonDag = sd && sd.g ? sd.g : null, e = { gunler: new Set(oynananGunler || []), gecis: 0, odullu: 0, banner: 0, oturum: 0, oturumVar: false, gelirMicro: 0, tahminGosterim: 0, olcumTl: 0, satin: new Map(), deneme: 0, kazanilan: 0 };
  // bugün dağıtılmadıysa oyunun ölçümü (yalnız bu oyuncunun bugünkü satırları)
  let bugunTl = null;
  if (!gl.some((r) => r.gun === bugun)) for (const r of await oku(db, OY_BUGUN_OLCUM_SQL, bugun, id)) { const t = olcumTl(r.para, Number(r.m) || 0, X.kur); if (t !== null) bugunTl = (bugunTl || 0) + t; }
  if (bugunTl !== null) e.olcumTl = bugunTl;
  for (const r of rk) { e.gecis += Number(r.g) || 0; e.odullu += Number(r.o) || 0; e.banner += Number(r.b) || 0; const t = Number(r.t) || 0; e.oturum += t; if (t > 0) e.oturumVar = true;
    if (r.gun === bugun && bugunTl !== null) continue;
    if (!sonDag || r.gun > sonDag) e.tahminGosterim += (Number(r.g) || 0) + (Number(r.o) || 0); else dagGos += (Number(r.g) || 0) + (Number(r.o) || 0); }
  for (const r of gl) e.gelirMicro += Number(r.m) || 0;
  for (const r of sn) e.satin.set(r.urun, Number(r.n) || 0);
  const gt = oyuncuGetiri(e, fiyat || {}, dagGos && e.gelirMicro ? e.gelirMicro / 1e6 / dagGos : null);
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
