// PANO SADE 1 (17.12.2026): tek sayfalık sade özet. YALNIZ OKUR — var olan önbellek/rapor tablolarından toplar, dışarıya istek atmaz.
//   Para   : harcama (Google Ads GA4 önbelleği USD, TikTok TRY, Meta TRY, Apple Ads USD) + gelir (AdMob yalnız "KS " birimleri, App Store payı, Google Play satışı)
//   Oyuncu : mağaza kurulumu (App Store indirme + Google Play "Daily User Installs"), yeni oyuncu (sıralamaya katılan; EK 4), oran (kuranlardan oynayan), ertesi gün dönüş, ilk gün bölüm
//   Kanal  : kampanya başına harcama, tık, platformun söylediği kurulum ("ölçülmüyor" yerine tahmin YOK)
//   Reklam : oyuncu başına günlük geçiş / ödüllü / banner (oyun içi sayaç) + AdMob gösterim ve gelir
//   Uyarı  : en çok 3, yalnız gerçek ve güncel olanlar
// Döviz → TL: TCMB güncel döviz satış (lib/kur.mjs); hiç alınamadıysa SADE_USD_TL / SADE.kur.
// Gün: Türkiye günü (UTC+3). Her kaynak kendi rapor gününü kullanır (AdMob/App Store Pasifik, Play UTC, Meta/Google/TikTok hesap saati);
//      aynı tarih etiketiyle toplanır. "Bugün" her aralığa dahildir.

import { GK, donusumTuru, kurulumSay } from "./gads_kurulum.mjs";
import { tlKur } from "./kur.mjs";      // PANO KUR 1: TCMB döviz satış
import { tiktokGunleri } from "./getiri.mjs";
import { ACAN_SQL, acanSatirlari, acanYaz } from "./kuran_acan.mjs";      // PANO KURAN / AÇAN 1

export const SADE_YOLU = "/api/pano-sade";
// PANO ÖLÇÜM 1 (17.12.2026): 1.3.1 (1300) iki platformda yayında — iOS'ta TikTok SDK + Firebase, iki platformda Meta SDK var.
// Kurulum yalnız platformun kendi raporundan; gelmezse NEDENİ yazılır (tahmin yok).
export const OLCUM_NOT = {
  tiktokYok: "TikTok kurulum bildirmedi",
  tiktokIphone: "TikTok henüz bildirmedi (Apple iPhone kurulumunu gecikmeli veriyor)",
  tiklama: "tıklama kampanyası, kurulum hedeflemiyor",
  metaBaglamadi: "Meta henüz reklama bağlamadı (SDK çalışıyor)",
  gaIphone: "GA4 iPhone açılışını kampanyaya bağlamıyor",
  gadsBekle: "Google Ads verisi bekleniyor"
};
export const tiklamaKampanyasi = (ad) => /t[ıi]klama/i.test(String(ad || ""));
export const SADE = {
  kur: 51.5,                    // 1 USD kaç TL — YALNIZ yedek (TCMB hiç alınamadıysa); asıl kur lib/kur.mjs
  aralik: ["bugun", "dun", "7", "30"],
  saatFark: 3 * 3600000,
  olagandisi: { enAzTl: 10, gosterimBasiTl: 2 },     // AdMob satırı: ≥10 TL ve gösterim başına ≥2 TL → tek olağan dışı (tıklama) geliri
  uyari: { enCok: 3, oranAlt: 40, oranEnAzKurulum: 20, ertesiAlt: 20, ertesiEnAz: 20, raporGecikmeGun: 5, eskiSaat: 30 },
  reklamOlay: { gecis: "gecis_gosterildi", odullu: "odullu_basladi", banner: "banner_gosterim" },
  gadsNot: "Google Ads kurulum sayısı bekleniyor"     // betik verisi hiç gelmemişken Google satırının notu
};

const gunMs = (g) => Date.parse(g + "T00:00:00Z");
// PANO TASARIM 3: yalnız adı "Knock Shot" ya da "KS" ile BAŞLAYAN kampanyalar sayılır (bütün kanallarda; "KS2 TR Search" de sayılır). Adı bilinmeyen kampanya sayılmaz.
// PANO KAPANIS 1 (P2): Meta listesinden silinmiş Knock Shot kampanyası — Instagram "Sonsuz Kule" gönderi reklamı (28.11–04.12, 3.048,65 TL, tıklama hedefli). Adı Meta'dan artık gelmiyor.
export const META_AD = {};      // JETFOLD: Knock Shot'a özel ad kaldırıldı
export const ksAdi = (ad) => /^\s*(jetfold|jf\b)/i.test(String(ad || ""));      // JETFOLD: yalnız adı "Jetfold"/"JF" ile başlayan kampanyalar
export const gunEkle = (g, n) => new Date(gunMs(g) + n * 86400000).toISOString().slice(0, 10);
export const gunTr = (ms, A = SADE) => new Date(ms + A.saatFark).toISOString().slice(0, 10);
const yuvarla = (x, n = 2) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 10 ** n) / 10 ** n);
const topla = (l, f) => l.reduce((t, x) => t + (Number(f(x)) || 0), 0);
export const ulkeAd = (k) => { try { return new Intl.DisplayNames(["tr"], { type: "region" }).of(String(k || "").toUpperCase()) || k; } catch { return k; } };
const json = (s) => { try { return JSON.parse(s || "{}"); } catch { return {}; } };

export function sadeAralik(deger, bugun) {
  const t = String(deger || "7");
  if (!SADE.aralik.includes(t)) return null;
  const [lo, hi] = t === "bugun" ? [bugun, bugun] : t === "dun" ? [gunEkle(bugun, -1), gunEkle(bugun, -1)] : [gunEkle(bugun, 1 - Number(t)), bugun];
  const gunler = []; for (let g = lo; g <= hi; g = gunEkle(g, 1)) gunler.push(g);
  return { tur: t, baslangic: lo, bitis: hi, gunSayisi: gunler.length, gunler };
}
export function kurAl(env, A = SADE) { const k = Number(String(env && env.SADE_USD_TL || "").replace(",", ".")); return Number.isFinite(k) && k > 1 && k < 1000 ? k : A.kur; }
// para → TL (TRY olduğu gibi; ötekiler TCMB döviz satış kuruyla, lib/kur.mjs; kuru bilinmeyen para null → "çevrilmedi")
export const tlYap = (tutar, para, kur) => { const t = Number(tutar) || 0; if (!t) return 0; const k = tlKur(para, kur); return k === null ? null : t * k; };

// ---------- ham veri (yalnız SELECT) ----------
async function oku(db, sql, ...p) {
  try { return (await db.prepare(sql).bind(...p).all()).results || []; }
  catch (e) { if (/no such (table|column)/i.test(String(e && e.message))) return null; throw e; }
}
export const YENI_SQL = "SELECT CAST((k.zaman + ?) / 86400000 AS INTEGER) AS g, COALESCE(h.platform, '') AS p, COUNT(*) AS kayit,"
  + " SUM(COALESCE(s.bolum, 1) > 1 OR COALESCE(h.oynadi, 0) = 1) AS oynayan, SUM(s.id IS NOT NULL) AS sirada"
  + " FROM sira_kod k LEFT JOIN skor s ON s.id = k.id LEFT JOIN pano_huni_cihaz h ON h.id = k.id WHERE k.zaman >= ? AND k.zaman < ? GROUP BY g, p";
export const REKLAM_SQL = "SELECT gun, olay, SUM(say) AS n FROM reklam_sayac WHERE gun >= ? AND gun <= ? AND olay IN ('gecis_gosterildi', 'odullu_basladi', 'banner_gosterim') GROUP BY gun, olay";

export async function sadeHam(db, ar, A = SADE, ek = {}) {      // PANO D1 AZALT 1: ek.reklam verilirse (günlük özetten) REKLAM_SQL koşmaz
  const { baslangic: lo, bitis: hi } = ar;
  const h = {};
  h.google = await oku(db, "SELECT veri, son_cekim, hata FROM pano_googleads_onbellek");
  h.gadsMeta = await oku(db, "SELECT son_alim, para, baslangic, bitis FROM pano_googleads_kurulum_meta WHERE id = 1");
  h.gads = await oku(db, "SELECT gun, kampanya, donusum, ad, durum, kategori, para, maliyet_micro, tiklama, donusum_sayi, tum_donusum FROM pano_googleads_kurulum WHERE gun >= ? AND gun <= ?", lo, hi);
  h.meta = await oku(db, "SELECT veri, son_cekim, hata FROM pano_meta_onbellek");
  h.tiktok = await oku(db, "SELECT gun, kampanya, ad, harcama, para, tiklama, kurulum FROM tiktok_gun WHERE gun >= ? AND gun <= ?", lo, hi);
  h.tiktokSon = await oku(db, "SELECT kampanya, MAX(gun) AS son FROM tiktok_gun WHERE harcama > 0 GROUP BY kampanya");
  h.tiktokDurum = await oku(db, "SELECT basari, sonuc FROM tiktok_durum WHERE ad = 'cek'");
  h.apple = await oku(db, "SELECT gun, kampanya, ad, harcama, para, dokunma, indirme_toplam FROM appleads_gun WHERE gun >= ? AND gun <= ?", lo, hi);
  h.appleKampanya = await oku(db, "SELECT kampanya, ad, durum, zaman FROM reklam_kampanya");
  h.gelir = await oku(db, "SELECT kaynak, gun, ulke, birim, gosterim, adet, tutar, para, json_extract(veri, '$.tur') AS tur, json_extract(veri, '$.tiklama') AS tiklama,"
    + " json_extract(veri, '$.pay') AS pay, json_extract(veri, '$.pay_para') AS pay_para, json_extract(veri, '$.indirme') AS indirme FROM pano_gelir_gun WHERE kaynak IN ('admob', 'asc') AND gun >= ? AND gun <= ?", lo, hi);
  h.takvim = await oku(db, "SELECT t.kaynak, t.gun FROM pano_gelir_takvim t JOIN pano_gelir_meta m ON m.kaynak = t.kaynak AND m.kapsam = t.kapsam WHERE t.kaynak IN ('admob', 'asc') AND t.durum = 'hazir' AND t.gun >= ? AND t.gun <= ?", lo, hi);
  h.gelirMeta = await oku(db, "SELECT kaynak, son_cekim, hata, json_extract(bilgi, '$.saatDilimi') AS saat_dilimi FROM pano_gelir_meta WHERE kaynak IN ('admob', 'asc')");
  h.play = await oku(db, "SELECT kaynak, gun, urun, ulke, para, adet, micro FROM pano_play_gun WHERE kaynak IN ('installs', 'sales', 'earnings') AND gun >= ? AND gun <= ?", lo, hi);
  h.playSon = await oku(db, "SELECT 'installs' AS k, MAX(gun) AS son FROM pano_play_gun WHERE kaynak = 'installs' UNION ALL SELECT 'kaynak', MAX(gun) FROM pano_kaynak_satir WHERE platform = 'android' AND rapor = 'play-kurulum'");
  h.playKaynak = await oku(db, "SELECT gun, SUM(adet) AS n FROM pano_kaynak_satir WHERE platform = 'android' AND rapor = 'play-kurulum' AND gun >= ? AND gun <= ? GROUP BY gun", lo, hi);
  h.playMeta = await oku(db, "SELECT kaynak, son_cekim, hata FROM pano_play_meta WHERE kaynak IN ('installs', 'sales')");
  h.yeni = await oku(db, YENI_SQL, A.saatFark, gunMs(lo) - A.saatFark, gunMs(gunEkle(hi, 1)) - A.saatFark);
  h.acan = acanSatirlari(await oku(db, ACAN_SQL, A.saatFark, gunMs(lo) - A.saatFark, gunMs(gunEkle(hi, 1)) - A.saatFark), await tiktokGunleri(db));      // reklam kaynaklı kayıtlar (AÇAN)
  h.reklam = Array.isArray(ek.reklam) ? ek.reklam : await oku(db, REKLAM_SQL, lo, hi);
  return h;
}

// ---------- hesap (saf; test edilir) ----------
const kanalAd = { google: "Google", tiktok: "TikTok", meta: "Meta", apple: "Apple" };
function harcamalar(h, ar, kur, simdi, A = SADE) {
  const { baslangic: lo, bitis: hi } = ar, ici = (g) => g >= lo && g <= hi;
  const kampanyalar = [], kanallar = [];
  const kanal = (id, l, kapsam, durum) => {
    const tl = topla(l, (x) => x.tl), asil = {};
    for (const x of l) if (x.harcama) asil[x.para] = (asil[x.para] || 0) + x.harcama;
    kanallar.push({ id, ad: kanalAd[id], tl: yuvarla(tl), asil: Object.fromEntries(Object.entries(asil).map(([p, v]) => [p, yuvarla(v)])), ...kapsam, durum });
  };
  // Google Ads. Önce hesabın kendi verisi (Google Ads betiği, saatte bir; para hesap birimi TRY; kurulum = Play kurulumu / iOS first_open).
  // Betik verisi yoksa ya da GK.tazeSaat'ten eskiyse yedek: GA4 önbelleği (USD harcama), kurulum "Google Ads verisi bekleniyor".
  const ks = ksAdi, haric = [];      // haric: adı kurala uymadığı için sayılmayan kampanyalar (ekranda ayrıca yazılır)
  const gm = (h.gadsMeta || [])[0] || null, gTaze = !!(gm && gm.son_alim && (simdi - gm.son_alim <= GK.tazeSaat * 3600000 || new Date(gm.son_alim + 3 * 3600000).toISOString().slice(0, 10) >= hi) && (h.gads || []).length);      // PANO TAM 1: kapanmış günün sayısı eskimez
  const saatTr = (ms) => { const d = new Date(ms + 3 * 3600000).toISOString(); return d.slice(8, 10) + "." + d.slice(5, 7) + " " + d.slice(11, 16); };
  const gs = (h.google || [])[0], g = gs ? json(gs.veri) : null;
  const ga4Gun = new Map();                     // kampanya → Map(gün → GA4 yeni kullanıcı): AÇAN için
  for (const x of g && Array.isArray(g.gunluk) ? g.gunluk.filter((x) => ici(x.gun)) : []) { let m = ga4Gun.get(x.kampanya); if (!m) ga4Gun.set(x.kampanya, m = new Map()); m.set(x.gun, (m.get(x.gun) || 0) + (Number(x.yeniKullanici) || 0)); }
  const yk = new Map();                         // GA4 yeni kullanıcı (kampanya adına göre; bilgi olarak)
  for (const x of g && Array.isArray(g.gunluk) ? g.gunluk.filter((x) => ici(x.gun)) : []) yk.set(x.kampanya, (yk.get(x.kampanya) || 0) + (Number(x.yeniKullanici) || 0));
  if (gTaze) {
    const gk = new Map();
    for (const x of (h.gads || []).filter((x) => ks(x.ad))) {
      const k = gk.get(x.kampanya) || { kanal: "google", ad: x.ad, harcama: 0, para: x.para || gm.para, tik: 0, satin: 0, durum: "", gunler: new Map() };
      if (x.donusum === "") { k.harcama += (Number(x.maliyet_micro) || 0) / 1e6; k.tik += Number(x.tiklama) || 0; k.ad = x.ad; k.durum = x.durum || k.durum; }
      else { const t = donusumTuru(x.donusum, x.kategori); if (t === "kurulum") { if (!k.gunler.has(x.gun)) k.gunler.set(x.gun, []); k.gunler.get(x.gun).push(x); } else if (t === "satin") k.satin += Number(x.tum_donusum) || 0; }
      gk.set(x.kampanya, k);
    }
    const gkl = [...gk.values()].map(({ durum, gunler, ...k }) => ({ ...k, kurulum: yuvarla([...gunler.values()].reduce((a, l) => a + kurulumSay(l, /iphone|ios/i.test(k.ad)), 0), 1), satin: yuvarla(k.satin, 1), tl: tlYap(k.harcama, k.para, kur), kurulumNot: "", durduruldu: durum === "PAUSED" || durum === "REMOVED" || durum === "ENDED",
      ek: [k.satin ? "satın alma " + yuvarla(k.satin, 1).toLocaleString("tr-TR") : "", yk.has(k.ad) ? "GA4 yeni kullanıcı " + yk.get(k.ad) : ""].filter(Boolean).join(" · ") }));
    kampanyalar.push(...gkl);
    kanal("google", gkl, { veriBas: gm.baslangic, sonCekim: gm.son_alim, kaynak: "Google Ads", durduruldu: gkl.length > 0 && gkl.every((k) => k.durduruldu) }, gm.baslangic > lo ? "kismi" : "tamam");
  } else {
    const gl = g && Array.isArray(g.gunluk) ? g.gunluk.filter((x) => ici(x.gun)) : [];
    const gk = new Map();
    for (const x of gl) { if (!ks(x.kampanya)) { haric.push({ kanal: "google", ad: x.kampanya, harcama: Number(x.harcama) || 0, para: x.para || g.para }); continue; } const k = gk.get(x.kampanya) || { kanal: "google", ad: x.kampanya, harcama: 0, para: x.para || g.para, tik: 0, yeniKullanici: 0 }; k.harcama += Number(x.harcama) || 0; k.tik += Number(x.tiklama) || 0; k.yeniKullanici += Number(x.yeniKullanici) || 0; gk.set(x.kampanya, k); }
    // kurulum yerine GA4 "yeni kullanıcı" = oyunu açan; açan başı = harcama ÷ açan (betik verisi gelince yukarıdaki kurulum dalı devreye girer)
    // iPhone kampanyası ve GA4 kampanyaya hiç yeni kullanıcı bağlamadıysa neden: ATT'ye izin vermeyen iPhone kullanıcısı reklama bağlanamaz (Apple kuralı; SKAdNetwork gecikmeli/toplu). 1.3.1'de ATT soruluyor, rıza varsa Firebase reklam izni GRANTED (17.12 master denetimi)
    const gkl = [...gk.values()].map(({ yeniKullanici, ...k }) => { const tl = tlYap(k.harcama, k.para, kur), iphone = /iphone|ios/i.test(k.ad);
      return { ...k, tl, kurulum: null, kurulumEksik: true, kurulumNot: iphone && !yeniKullanici ? OLCUM_NOT.gaIphone : OLCUM_NOT.gadsBekle, acan: yeniKullanici, acanBasiTl: yeniKullanici && tl ? yuvarla(tl / yeniKullanici) : null,
        ek: gm && gm.son_alim ? "Google Ads kurulumu bekleniyor · son: " + saatTr(gm.son_alim) : A.gadsNot }; });
    kampanyalar.push(...gkl);
    kanal("google", gkl, { ...(g ? { veriBas: g.baslangic, veriSon: g.bitis, sonCekim: gs.son_cekim || null, hata: !!gs.hata } : {}), kaynak: "GA4", gadsSon: gm && gm.son_alim ? gm.son_alim : null }, !g ? "yok" : g.baslangic > lo ? "kismi" : "tamam");
  }
  // TikTok (yalnız Knock Shot / KS adlı kampanyalar). Kurulum TikTok raporundan (iPhone dahil, 1.3.1'de iOS SDK var); rapor kurulum vermezse null + neden.
  // TikTok rapor izni kampanya durumunu vermez → bugün de dün de harcamadıysa durmuştur (bitiş tarihi gelen kampanya da böyle yakalanır)
  const dunTr = new Date(simdi + 3 * 3600000 - 86400000).toISOString().slice(0, 10), tkSon = h.tiktokSon ? new Map(h.tiktokSon.map((x) => [String(x.kampanya), x.son])) : null;
  const tkTaze = !!((h.tiktokDurum || [])[0] && h.tiktokDurum[0].basari && simdi - h.tiktokDurum[0].basari < 86400000);
  const tk = new Map();
  for (const x of h.tiktok || []) {
    if (!ks(x.ad)) { haric.push({ kanal: "tiktok", ad: x.ad, harcama: Number(x.harcama) || 0, para: x.para || "TRY" }); continue; }
    const k = tk.get(x.kampanya) || { kanal: "tiktok", ad: x.ad, harcama: 0, para: x.para || "TRY", tik: 0, kurulum: 0, kurulumVar: false };
    k.harcama += Number(x.harcama) || 0; k.tik += Number(x.tiklama) || 0; if (x.kurulum !== null && x.kurulum !== undefined) { k.kurulum += Number(x.kurulum) || 0; k.kurulumVar = true; }
    tk.set(x.kampanya, k);
  }
  const tkl = [...tk.entries()].map(([id, { kurulumVar, ...k }]) => {
    const tiklama = tiklamaKampanyasi(k.ad);
    // iPhone'da TikTok'un 0 demesi "kurulum yok" demek değil: Apple (SKAdNetwork) kurulumu günler sonra bildirir
    const bekler = !tiklama && /iphone|ios/i.test(k.ad) && (!kurulumVar || k.kurulum === 0);
    return { ...k, tl: tlYap(k.harcama, k.para, kur), kurulum: kurulumVar && !bekler ? k.kurulum : null, tiklama, durduruldu: !!(tkSon && tkTaze && (tkSon.get(String(id)) || "") < dunTr), kurulumNot: tiklama ? OLCUM_NOT.tiklama : bekler ? OLCUM_NOT.tiktokIphone : kurulumVar ? "" : OLCUM_NOT.tiktokYok };
  });
  // 17.12 Onur: tıklama hedefli kampanyalar kapatıldı; kart olarak gösterilmez (harcaması kanal toplamında kalır).
  kampanyalar.push(...tkl.filter((k) => !/t[iı]klama/i.test(k.ad || "")));
  const td = (h.tiktokDurum || [])[0];
  kanal("tiktok", tkl, { sonCekim: td ? td.basari || null : null, hata: !!(td && td.sonuc && td.sonuc !== "tamam"), durduruldu: tkl.length > 0 && tkl.every((k) => k.durduruldu) }, h.tiktok === null ? "yok" : "tamam");
  // Meta (hesap günlük kampanya satırları). İndirme = Meta'nın reklama bağladığı uygulama kurulumu; 0 ise SDK olayları gelse de kampanyaya bağlanmamıştır.
  const ms = (h.meta || [])[0], m = ms ? json(ms.veri) : null;
  const mad = new Map([...(m && m.kampanyalar || []).map((k) => [String(k.id), k.ad]), ...Object.entries(META_AD)]);
  const mbitti = new Map([...(m && m.kampanyalar || []).map((k) => [String(k.id), !!k.bitti]), ...Object.keys(META_AD).map((id) => [id, true])]);
  const mk = new Map();
  for (const x of (m && m.gunluk || []).filter((x) => ici(x.gun))) {
    if (!ks(mad.get(x.kampanya))) { haric.push({ kanal: "meta", ad: mad.get(x.kampanya) || "adı bilinmeyen Meta kampanyası", harcama: Number(x.harcama) || 0, para: x.para || m.para }); continue; }
    const k = mk.get(x.kampanya) || { kanal: "meta", ad: mad.get(x.kampanya), harcama: 0, para: x.para || m.para, tik: 0, indirme: 0 };
    k.harcama += Number(x.harcama) || 0; k.tik += Number(x.linkTiklama ?? x.tiklama) || 0; k.indirme += Number(x.indirme) || 0; mk.set(x.kampanya, k);
  }
  const mkl = [...mk.entries()].map(([id, { indirme, ...k }]) => { const tiklama = tiklamaKampanyasi(k.ad); return { ...k, tiklama, durduruldu: !!mbitti.get(String(id)), tl: tlYap(k.harcama, k.para, kur), kurulum: indirme > 0 ? indirme : null, kurulumNot: indirme > 0 ? "" : tiklama ? OLCUM_NOT.tiklama : OLCUM_NOT.metaBaglamadi }; });
  kampanyalar.push(...mkl);
  kanal("meta", mkl, m ? { veriBas: m.since, sonCekim: ms.son_cekim || null, hata: !!ms.hata, durduruldu: mkl.length > 0 && mkl.every((k) => k.durduruldu) } : {}, m ? "tamam" : "yok");
  // Apple Ads (kampanya durumu reklam_kampanya; durdurulmuş ve harcamasız kampanya tabloya girmez)
  const ak = new Map(), adurum = new Map((h.appleKampanya || []).map((k) => [String(k.kampanya), k.durum]));
  for (const x of h.apple || []) {
    if (!ks(x.ad)) { haric.push({ kanal: "apple", ad: x.ad, harcama: Number(x.harcama) || 0, para: x.para || "USD" }); continue; }
    const k = ak.get(x.kampanya) || { kanal: "apple", ad: x.ad, harcama: 0, para: "USD", tik: 0, kurulum: 0 };
    k.harcama += Number(x.harcama) || 0; if (x.para) k.para = x.para; k.tik += Number(x.dokunma) || 0; k.kurulum += Number(x.indirme_toplam) || 0; ak.set(x.kampanya, k);
  }
  const akl = [...ak.entries()].map(([id, k]) => ({ ...k, tl: tlYap(k.harcama, k.para, kur), kurulumNot: "", durduruldu: adurum.get(String(id)) === "durdu" }));
  kampanyalar.push(...akl);
  const hepsiDurdu = akl.length > 0 && akl.every((k) => k.durduruldu);
  kanal("apple", akl, { durduruldu: hepsiDurdu }, h.apple === null ? "yok" : "tamam");
  acanYaz(kampanyalar, h.acan, ga4Gun, ar.gunler);
  const gorunen = kampanyalar.filter((k) => k.harcama > 0 || k.tik > 0)
    .map((k) => ({ ...k, harcama: yuvarla(k.harcama), tl: yuvarla(k.tl), kurulumBasiTl: k.kurulum && k.tl ? yuvarla((k.kurulumTl ?? k.tl) / k.kurulum) : null }))
    .sort((a, b) => (b.tl || 0) - (a.tl || 0));
  const hm = new Map(); for (const x of haric) { const a = x.kanal + "|" + x.ad; const v = hm.get(a) || { kanal: x.kanal, ad: x.ad, harcama: 0, para: x.para }; v.harcama += x.harcama; hm.set(a, v); }
  const haricL = [...hm.values()].filter((x) => x.harcama > 0).map((x) => ({ ...x, harcama: yuvarla(x.harcama), tl: yuvarla(tlYap(x.harcama, x.para, kur)) }));
  return { kanallar, kampanyalar: gorunen, toplamTl: yuvarla(topla(kanallar, (k) => k.tl)), cevrilmeyen: kampanyalar.filter((k) => k.tl === null).map((k) => k.ad), haric: haricL };
}

// PANO KAPANIS 1 (P5): Google Play satış raporu brüttür. Ele geçen tutar: o gün + ürün + ülkenin kazanç raporu (earnings, vergisi ve Google payı düşülmüş) varsa o,
// yoksa satış ÷ (1 + ülkenin KDV'si) × 0,85 (Google payı %15). Google'ın kendi sayılarıyla tuttu: Türkiye 42,49/59,99 = 0,708; 20.12 siparişleri Hindistan 0,72, Almanya 0,71, Brezilya 0,85. → [{ gun, urun, ulke, adet, tl, tahmini }]
// Google'ın fiyatın içinden kestiği KDV (yüzde). Listede olmayan ülkede vergi düşülmez; kazanç raporu gelince zaten gerçek tutar yazılır.
const PLAY_KDV = { TR: 20, IN: 18, GB: 20, DE: 19, FR: 20, IT: 22, ES: 21, NL: 21, BE: 21, AT: 20, PT: 23, PL: 23, RO: 21, GR: 24, SE: 25, DK: 25, FI: 25.5, IE: 23, CZ: 21, HU: 27, BG: 20, HR: 25, SK: 23, SI: 22, LT: 21, LV: 21, EE: 24, LU: 17, CY: 19, MT: 18 };
export const playPay = (ulke) => 0.85 / (1 + (PLAY_KDV[ulke] || 0) / 100);
export function playNet(rows, kur) {
  const kz = new Map(), a = (x) => [x.gun, x.urun || "", x.ulke || ""].join("|");
  for (const x of rows || []) if (x.kaynak === "earnings") { const t = tlYap((Number(x.micro) || 0) / 1e6, x.para, kur); if (t !== null) kz.set(a(x), (kz.get(a(x)) || 0) + t); }
  const o = new Map();
  for (const x of rows || []) if (x.kaynak === "sales") { const k = a(x), v = o.get(k) || { gun: x.gun, urun: x.urun || "", ulke: x.ulke || "", adet: 0, brut: 0 }; v.adet += Number(x.adet) || 0; v.brut += tlYap((Number(x.micro) || 0) / 1e6, x.para, kur) || 0; o.set(k, v); }
  return [...o.entries()].map(([k, { brut, ...v }]) => ({ ...v, tl: kz.has(k) ? kz.get(k) : brut * playPay(v.ulke), tahmini: !kz.has(k) }));
}

function gelirler(h, ar, kur, A) {
  const ici = (x) => x.gun >= ar.baslangic && x.gun <= ar.bitis;      // PANO KAPANIS 1 (P8): ham veri iki dönemliktir; yalnız seçilen günler
  const ad = (h.gelir || []).filter((x) => ici(x) && x.kaynak === "admob" && /^Jetfold /.test(String(x.birim || "")));
  const tur = (x) => String(x.tur || String(x.birim).split(" · ")[1] || "").toLowerCase();
  const admobTl = topla(ad, (x) => tlYap(x.tutar, x.para, kur));
  const olagandisi = ad.filter((x) => { const t = tlYap(x.tutar, x.para, kur) || 0; return t >= A.olagandisi.enAzTl && t / Math.max(1, Number(x.gosterim) || 0) >= A.olagandisi.gosterimBasiTl; })
    .map((x) => ({ gun: x.gun, ulke: x.ulke, ulkeAdi: ulkeAd(x.ulke), birim: String(x.birim).split(" · ")[0], tur: tur(x), gosterim: Number(x.gosterim) || 0, tiklama: Number(x.tiklama) || 0, tl: yuvarla(tlYap(x.tutar, x.para, kur)) }))
    .sort((a, b) => b.tl - a.tl);
  const gosterim = { gecis: 0, odullu: 0, banner: 0, diger: 0 };
  for (const x of ad) { const t = tur(x), n = Number(x.gosterim) || 0; if (t === "interstitial") gosterim.gecis += n; else if (t === "rewarded" || t === "rewarded_interstitial") gosterim.odullu += n; else if (t === "banner") gosterim.banner += n; else gosterim.diger += n; }
  // App Store ve Google Play: ele geçen (vergi ve mağaza payı düşülmüş) tutar.
  const asc = (h.gelir || []).filter((x) => ici(x) && x.kaynak === "asc" && x.tur !== "indirme");
  const ascTl = topla(asc, (x) => tlYap(x.pay, x.pay_para, kur));
  const playS = playNet(h.play, kur).filter(ici);
  const playTl = topla(playS, (x) => x.tl);
  const takvim = new Set((h.takvim || []).map((x) => x.kaynak + "|" + x.gun));
  const eksik = (k) => ar.gunler.filter((g) => !takvim.has(k + "|" + g));
  const olagandisiTl = yuvarla(topla(olagandisi, (x) => x.tl));
  return {
    toplamTl: yuvarla(admobTl + ascTl + playTl),
    admob: { tl: yuvarla(admobTl), olagandisi, olagandisiTl, olagandisiHaricTl: yuvarla(admobTl - olagandisiTl), gosterim, eksikGunler: eksik("admob"), birimSayisi: new Set(ad.map((x) => x.birim)).size },
    magaza: { tl: yuvarla(ascTl + playTl), appStoreTl: yuvarla(ascTl), appStoreAdet: topla(asc, (x) => x.adet), playTl: yuvarla(playTl), playAdet: topla(playS, (x) => x.adet), appStoreEksikGunler: eksik("asc") }
  };
}

// PANO KAPANIS 1 (P12): kuran → oynayan oranı bu günden başlar; daha eski günlerde yeni oyuncunun platformu ölçülmüyordu (15–16.12'de oran yanlışlıkla %10 çıkıyordu)
export const ORAN_BAS = "2026-12-17";
function oyuncular(h, ar, grafik) {
  const { baslangic: lo, bitis: hi } = ar;
  // mağaza kurulumu: App Store (indirme satırları; takvimde 'hazir' gün = rapor geldi) + Google Play (iki tablodan hangisi daha yeniyse)
  const ascGun = new Set((h.takvim || []).filter((x) => x.kaynak === "asc").map((x) => x.gun));
  const iosGun = new Map(); for (const x of (h.gelir || []).filter((x) => x.kaynak === "asc" && x.tur === "indirme")) iosGun.set(x.gun, (iosGun.get(x.gun) || 0) + (Number(x.indirme) || 0));
  const son = Object.fromEntries((h.playSon || []).map((x) => [x.k, x.son || null]));
  const playKaynak = (son.kaynak || "") > (son.installs || "");
  const andGun = new Map();
  if (playKaynak) for (const x of h.playKaynak || []) andGun.set(x.gun, Number(x.n) || 0);
  else for (const x of (h.play || []).filter((x) => x.kaynak === "installs")) andGun.set(x.gun, (andGun.get(x.gun) || 0) + (Number(x.adet) || 0));
  const playSon = (playKaynak ? son.kaynak : son.installs) || null;
  const iosGunler = ar.gunler.filter((g) => ascGun.has(g)), andGunler = ar.gunler.filter((g) => playSon && g <= playSon);
  const kurulum = { ios: iosGunler.length ? topla(iosGunler, (g) => iosGun.get(g) || 0) : null, android: andGunler.length ? topla(andGunler, (g) => andGun.get(g) || 0) : null,
    iosGunSayisi: iosGunler.length, androidGunSayisi: andGunler.length, gunSayisi: ar.gunSayisi,
    iosSon: [...ascGun].sort().pop() || null, androidSon: playSon };
  kurulum.toplam = kurulum.ios === null && kurulum.android === null ? null : (kurulum.ios || 0) + (kurulum.android || 0);
  // yeni oyuncu (PANO REKLAM GETİRİ 1 EK 4 — TEK TANIM): o gün (Türkiye) SIRALAMAYA KATILAN = sira_kod kaydı o gün VE skor satırı var
  //   (toplam kayıtlı oyuncu / /api/siralama "toplam" ile aynı tanım; şerit ve kart aynı sayıyı gösterir). Platform kayıt isteğinden.
  //   "oynayan" (kayıt + en az 1 bölüm) YALNIZ kurulum → oyun oranında kullanılır (o oran "kuranlardan oynayan"ı sorar).
  const yeniGun = new Map();
  for (const r of h.yeni || []) {
    const g = new Date(r.g * 86400000).toISOString().slice(0, 10); if (g < lo || g > hi) continue;
    const p = r.p === "ios" || r.p === "android" ? r.p : "bilinmiyor", o = yeniGun.get(g) || { ios: 0, android: 0, bilinmiyor: 0, kayit: 0, oy: { ios: 0, android: 0, bilinmiyor: 0 } };
    o[p] += Number(r.sirada ?? r.oynayan) || 0; o.oy[p] += Number(r.oynayan) || 0; o.kayit += Number(r.kayit) || 0; yeniGun.set(g, o);
  }
  const yl = [...yeniGun.values()];
  const yeni = { ios: topla(yl, (x) => x.ios), android: topla(yl, (x) => x.android), bilinmiyor: topla(yl, (x) => x.bilinmiyor), kayit: topla(yl, (x) => x.kayit),
    oynayan: { ios: topla(yl, (x) => x.oy.ios), android: topla(yl, (x) => x.oy.android), bilinmiyor: topla(yl, (x) => x.oy.bilinmiyor) } };
  yeni.toplam = yeni.ios + yeni.android + yeni.bilinmiyor;
  // oran: yalnız mağaza raporu gelmiş günler, platform platform (karşılaştırılan günler aynı)
  const oIos = iosGunler.filter((g) => g >= ORAN_BAS), oAnd = andGunler.filter((g) => g >= ORAN_BAS), kIos = topla(oIos, (g) => iosGun.get(g) || 0), kAnd = topla(oAnd, (g) => andGun.get(g) || 0);
  const yIos = topla(oIos, (g) => ((yeniGun.get(g) || {}).oy || {}).ios || 0), yAnd = topla(oAnd, (g) => ((yeniGun.get(g) || {}).oy || {}).android || 0);
  const pay = yIos + yAnd, payda = kIos + kAnd;
  const oran = { yuzde: payda ? yuvarla((100 * pay) / payda, 1) : null, yeni: pay, kurulum: payda,
    ios: kIos ? { yuzde: yuvarla((100 * yIos) / kIos, 1), yeni: yIos, kurulum: kIos } : null,
    android: kAnd ? { yuzde: yuvarla((100 * yAnd) / kAnd, 1), yeni: yAnd, kurulum: kAnd } : null,
    kapsam: { ios: oIos.length ? [oIos[0], oIos.at(-1)] : null, android: oAnd.length ? [oAnd[0], oAnd.at(-1)] : null } };
  // ertesi gün dönüş + ilk gün bölüm: oynanış kaydından (pano-gun grafiği, son 14 gün; kayıt paylaşan oyuncular)
  const gr = (grafik || []).filter((x) => x.gun >= lo && x.gun <= hi);
  const tamam = gr.filter((x) => x.ertesi !== null && x.ertesi !== undefined);
  const kohort = topla(tamam, (x) => x.yeni), donen = topla(tamam, (x) => x.ertesi);
  let ertesi = { yuzde: kohort ? yuvarla((100 * donen) / kohort, 1) : null, donen, kohort, gunler: tamam.length ? [tamam[0].gun, tamam.at(-1).gun] : null };
  if (!tamam.length) { const d = (grafik || []).filter((x) => x.ertesi !== null && x.ertesi !== undefined && x.yeni > 0).at(-1); if (d) ertesi.son = { gun: d.gun, yuzde: yuvarla((100 * d.ertesi) / d.yeni, 1), donen: d.ertesi, kohort: d.yeni }; }
  const ib = gr.filter((x) => Number.isFinite(x.ilkBolum));
  const ilkKisi = topla(ib, (x) => x.yeni), ilkBolum = topla(ib, (x) => x.ilkBolum);
  const grafikKapsam = grafik && grafik.length ? [grafik[0].gun, grafik.at(-1).gun] : null;
  return { kurulum, yeni, oran, ertesi, ilkGun: { ort: ilkKisi ? yuvarla(ilkBolum / ilkKisi, 1) : null, kisi: ilkKisi, bolum: ilkBolum, gunler: ib.length ? [ib[0].gun, ib.at(-1).gun] : null }, grafikKapsam };
}

function oyunReklam(h, ar, grafik, gelir, A) {
  const gr = (grafik || []).filter((x) => x.gun >= ar.baslangic && x.gun <= ar.bitis);
  const gunler = new Set(gr.map((x) => x.gun)), oyuncuGun = topla(gr, (x) => x.oynayan);
  const say = { gecis: 0, odullu: 0, banner: 0 };
  for (const r of h.reklam || []) { if (!gunler.has(r.gun)) continue; for (const [k, o] of Object.entries(A.reklamOlay)) if (r.olay === o) say[k] += Number(r.n) || 0; }
  const basi = (n) => (oyuncuGun ? yuvarla(n / oyuncuGun, 2) : null);
  return { oyuncuGun, gunler: gr.length ? [gr[0].gun, gr.at(-1).gun] : null, sayac: say, oyuncuBasi: { gecis: basi(say.gecis), odullu: basi(say.odullu), banner: basi(say.banner) },
    admob: { ...gelir.admob.gosterim, tl: gelir.admob.tl, olagandisiHaricTl: gelir.admob.olagandisiHaricTl } };
}

function uyarilar(s, ar, simdi, A) {
  const U = A.uyari, l = [], gun = (g) => g.slice(8, 10) + "." + g.slice(5, 7);
  const sayi = (n) => Math.round(n).toLocaleString("tr-TR"), para = (n) => n.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  // 1) rapor alınamıyor / çok eski (yalnız harcaması ya da verisi olan kaynak)
  for (const k of s.para.harcama.kanallar) {
    if (k.durum === "yok" || k.durduruldu) continue;
    if (k.hata) l.push({ renk: "kirmizi", sira: 1, yazi: k.ad + " reklam raporu alınamıyor; " + k.ad + " sayıları eksik olabilir." });
    else if (k.sonCekim && simdi - k.sonCekim > U.eskiSaat * 3600000 && k.tl > 0) l.push({ renk: "sari", sira: 2, yazi: k.ad + " reklam raporu " + Math.floor((simdi - k.sonCekim) / 3600000) + " saattir güncellenmedi." });
  }
  // 1b) Google Ads bağlantısı bir kez veri gönderdi ama artık göndermiyor
  const gk = s.para.harcama.kanallar.find((k) => k.id === "google");
  if (gk && gk.gadsSon && simdi - gk.gadsSon > GK.tazeSaat * 3600000) l.push({ renk: "sari", sira: 2, yazi: "Google Ads bağlantısı " + Math.floor((simdi - gk.gadsSon) / 3600000) + " saattir veri göndermedi; Google sayıları eksik olabilir." });
  // 2) Google Play kurulum raporu olağandan uzun süredir gelmiyor
  const as = s.oyuncu.kurulum.androidSon;
  if (as && ar.bitis > gunEkle(as, U.raporGecikmeGun)) l.push({ renk: "sari", sira: 2, yazi: "Google Play kurulum raporu " + gun(as) + " gününden sonra gelmedi." });
  // 3) AdMob'da tek olağan dışı gelir
  const o = s.para.gelir.admob.olagandisi[0];
  const kacO = s.para.gelir.admob.olagandisi.length;
  if (o) l.push({ renk: "sari", sira: 3, yazi: "AdMob gelirinin " + para(s.para.gelir.admob.olagandisiTl) + " TL'si " + (kacO > 1 ? kacO + " olağan dışı satırdan; en büyüğü: " : "tek olağan dışı satırdan: ") + gun(o.gun) + " " + ulkeAd(o.ulke) + ", " + o.gosterim + " gösterim " + para(o.tl) + " TL. Bunu düzenli gelir sayma; onsuz AdMob geliri " + para(s.para.gelir.admob.olagandisiHaricTl) + " TL." });
  // 4) kuranların azı oynuyor
  const r = s.oyuncu.oran;
  if (r.yuzde !== null && r.kurulum >= U.oranEnAzKurulum && r.yuzde < U.oranAlt) l.push({ renk: "kirmizi", sira: 3, yazi: "Mağazadan kuranlardan oyunu açıp bir bölüm oynayan yalnız %" + r.yuzde.toLocaleString("tr-TR") + " (" + sayi(r.yeni) + " / " + sayi(r.kurulum) + "; mağaza raporu gelen günler: " + [["App Store", r.kapsam.ios], ["Google Play", r.kapsam.android]].filter((x) => x[1]).map(([a, k]) => a + " " + gun(k[0]) + (k[1] !== k[0] ? "–" + gun(k[1]) : "")).join(", ") + ")." });
  // 5) ertesi gün dönüş düşük
  const e = s.oyuncu.ertesi;
  if (e.yuzde !== null && e.kohort >= U.ertesiEnAz && e.yuzde < U.ertesiAlt) l.push({ renk: "sari", sira: 4, yazi: "Yeni oyunculardan ertesi gün dönen yalnız %" + e.yuzde.toLocaleString("tr-TR") + " (" + sayi(e.donen) + " / " + sayi(e.kohort) + ")." });
  return l.sort((a, b) => a.sira - b.sira).slice(0, U.enCok).map(({ renk, yazi }) => ({ renk, yazi }));
}

export function sadeHesapla(h, ar, { kur = SADE.kur, simdi = Date.now(), grafik = null } = {}, A = SADE) {
  const harcama = harcamalar(h, ar, kur, simdi), gelir = gelirler(h, ar, kur, A), oyuncu = oyuncular(h, ar, grafik);
  const oyuncuBasiTl = oyuncu.yeni.toplam && harcama.toplamTl ? yuvarla(harcama.toplamTl / oyuncu.yeni.toplam) : null;
  const s = { ok: true, aralik: { tur: ar.tur, baslangic: ar.baslangic, bitis: ar.bitis, gunSayisi: ar.gunSayisi }, kur, saatDilimi: "Türkiye (UTC+3)",
    para: { harcama, gelir }, oyuncu, kampanyalar: harcama.kampanyalar, oyuncuBasiTl, reklam: oyunReklam(h, ar, grafik, gelir, A) };
  delete s.para.harcama.kampanyalar;
  s.uyarilar = uyarilar(s, ar, simdi, A);
  return s;
}
