// JETFOLD — PANO TASARIM 3 (17.12.2026): yeni panonun (Genel bakış, Oyuncular, Oyuncu özeti, Gelir ve gider, Kampanyalar,
// Oyun içi reklamlar, Satın almalar, Bölümler, Ülkeler ve cihazlar) VERİ KATMANI. YALNIZ OKUR (bütün sorgular SELECT; tek yazma: pano_sonuc
// önbelleği, lib/pano_sakla.mjs üzerinden, öbür pano uçlarıyla aynı).
//
// UÇ: /api/pano-ekran (yetkiyi lib/pano.mjs denetler, buraya yollar)
//   ?aralik=bugun|dun|7|30            ya da  ?bas=YYYY-AA-GG&bit=YYYY-AA-GG   → bütün kartların sayıları (seçili dönem + ÖNCEKİ dönem)
//   ?parca=canli                       → "Şu an N kişi oynuyor" şeridi (her istekte canlı)
//   ?parca=oyuncular&liste=canli|kayit|ara[&bas&bit|&ara]  → oyuncu kartları + gün gün sayılar (kart tarihi tarayıcıda değişir)
//
// TARİH (hepsi Türkiye günü, UTC+3): "bugün" her aralığa DAHİLDİR. 7 gün = bugün ve önceki 6 gün. Önceki dönem = aynı uzunlukta, hemen önceki günler.
//   Özel aralık: bas ≤ bit ≤ bugün, en çok EKRAN.enUzunGun gün, en eski bugün − EKRAN.enEskiGun.
// RAPOR KAPSAMI: her kaynağın raporu her gün için ayrı izlenir. Raporu gelmemiş gün 0 SAYILMAZ: toplamdan dışarıda kalır ve "rapor yok" listesine girer.
//   Karşılaştırma (önceki döneme göre %) YALNIZ iki dönemde de raporu olan eş günlerden yapılır; eş gün eksikse hangi günlerin karşılaştırıldığı yazılır.
// PARA: harcama ve gelir kanal/kampanya hesapları lib/sade.mjs'ten (aynı kurallar: yalnız "Jetfold"/"JF" adlı kampanyalar, Google'da betik verisi
//   taze değilse GA4 "oyunu açan", AdMob'da yalnız "JF " birimleri ve olağan dışı tek satır; döviz → TL TCMB güncel döviz satış, lib/kur.mjs).
// SATIN ALMA SAYAÇLARI (satin_sayac) canlıda henüz boş: adım hunisi "henüz ölçülmüyor" döner, sayı uydurulmaz. Mağaza geliri mağaza raporlarından.
import { kampanyaKirilim } from "./kampanya_kirilim.mjs";      // PANO TAM 1
import { ORAN_BAS, playNet, sadeHam, sadeHesapla, gunEkle, gunTr, tlYap, ulkeAd, SADE } from "./sade.mjs";
import { ARALIK_SQL, aralikBag } from "./pano.mjs";
import { OYNADI_SQL } from "./huni.mjs";
import { cihazlar, magazaSurumu, paketDagilim, reklamPaketleri } from "./surum_bilgi.mjs";
import { ulkeKodu } from "./ulke.mjs";
import { kartlariKur, KAYIT_ADAY_SQL, CANLI_ADAY_SQL, CANLI_SAY_SQL, ARA_ADAY_SQL } from "./oyuncu_sade.mjs";
import { adAnahtar, araAnahtar } from "./siralama.mjs";
import { GK } from "./gads_kurulum.mjs";
import { bekleyenOku, bekleyenGun } from "./satis_bekleyen.mjs";      // PANO SATIŞ ANINDA 1
import { kampanyaAdCoz, ACAN_ILK } from "./kuran_acan.mjs";
import { acilisOzet } from "./acilis.mjs";
import { takipler } from "./pano_takip.mjs";      // PANO TAKİP 1
import { telefonlar } from "./telefon.mjs";      // TELEFON 1
import { altinlar } from "./oyuncu_iz.mjs";      // ALTIN 1
import { simdiOynayan, anListe } from "./canli_an.mjs";      // CANLI AN 1
export { kampanyaAdCoz };
import { getiriHesapla, GETIRI, olcumTl } from "./getiri.mjs";
import { eksikEkle, gosterimler } from "./reklam_say.mjs"; import { netTl, urunKisa } from "./satis_bekleyen.mjs";
import { gunOzetleri, oyuncuGunleri, cihazOzet, TUR_OY, TUR_RK, aktifSatirlari, kohortGunSatirlari, kohortBolumSatirlari, reklamSatirlari, toplamKayitli } from "./pano_ozet.mjs";      // PANO D1 AZALT 1

export const EKRAN_YOLU = "/api/pano-ekran";
export const EKRAN = {
  saatFark: 3 * 3600000,
  enUzunGun: 92,              // özel aralık en çok
  enEskiGun: 180,             // en eski seçilebilir gün: bugün − 180
  kurulumHedefTl: 80,         // kampanya "iyi" sınırı (kurulum ya da açan başına TL; karne eşiği TRY iyi = 80). PANO_KURULUM_HEDEF_TL ile değişir
  bolumEnAz: 30,              // bölüm kaybı yorumu için en az oyuncu (TASARIM: grup 30'dan azsa kesin yorum yok)
  donusEnAz: 20,              // dönüş yorumu için en az kişi
  kayipUyari: 30,             // %: en çok kayıp bölüm bu oranı geçerse uyarı
  harcamaYokGun: 2,           // etkin kampanyada bu kadar gündür harcama yoksa uyarı
  bolumListeEnCok: 200,       // bölüm akışında en çok bu kadar bölüm döner
  ulkeEnCok: 6,
  // oyun içi reklam sayaçlarının ölçülmeye başladığı gün (canlı veriden; bu günden önceki günler için "ölçülmüyordu" yazılır)
  olcumBas: { gecis: "2026-11-26", odullu: "2026-11-26", bant: "2026-12-16", yukleme: "2026-12-16" },
  oyunTazeSn: 300,            // bugünü içeren aralık 5 dk (PANO D1 AZALT 1: bugün ucuz, yalnız bugünün satırları), kapanmış aralık 30 dk (SAKLA.tazeSn)
  canliSn: 10,                // "Şu an N kişi oynuyor" şeridi (pano dakikada bir sorar)
  kartSn: 120,                // oyuncu kartları
  canliKartSn: 25,            // CANLI AN 1: "şu an oynayanlar" kartları
  anSn: 3,                    // CANLI AN 1: hafif canlı liste (pano açıkken 5 sn'de bir)
  tabloSn: 60, tabloEnCok: 2000,      // PANO LİSTE 1: aralıkta oynayan / kaydolan bütün oyuncular
  toplamSn: 300,              // toplam kayıtlı oyuncu (PANO DÜZELT 2: sıralama tanımı, ~800 satır + bugünün satırları; şerit dahil tek ortak saklama)
  kayitEnCok: 400
};

const yuv = (x, n = 2) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 10 ** n) / 10 ** n);
const topla = (l, f) => l.reduce((t, x) => t + (Number(f(x)) || 0), 0);
const GUN_RE = /^\d{4}-\d{2}-\d{2}$/;
const gunGecerli = (g) => typeof g === "string" && GUN_RE.test(g) && gunEkle(g, 0) === g;
export const gunListe = (lo, hi) => { const l = []; for (let g = lo; g <= hi; g = gunEkle(g, 1)) l.push(g); return l; };
const trBas = (g) => Date.parse(g + "T00:00:00Z") - EKRAN.saatFark;      // Türkiye gününün başı (UTC ms)
const cevap = (durum, govde) => ({ durum, govde });
const hata = (durum, kod, mesaj) => cevap(durum, { ok: false, hata: kod, mesaj });
const tabloYok = (e) => /no such (table|column|index|view)/i.test(String(e && e.message));
async function oku(db, sql, ...p) { try { return (await db.prepare(sql).bind(...p).all()).results || []; } catch (e) { if (tabloYok(e)) return []; throw e; } }
const parcala = (l, n) => { const d = []; for (let i = 0; i < l.length; i += n) d.push(l.slice(i, i + n)); return d; };
export const hedefAl = (env) => { const k = Number(String((env && env.PANO_KURULUM_HEDEF_TL) || "").replace(",", ".")); return Number.isFinite(k) && k > 0 && k < 100000 ? k : EKRAN.kurulumHedefTl; };

/* ───────── aralık ───────── */
// → { tur, bas, bit, gunler, n, bugunDahil, onceki: { bas, bit, gunler, n } } | { hata }
export function ekranAralik(s, bugun, A = EKRAN) {
  const tur = s.bas || s.bit ? "ozel" : String(s.aralik || "7");
  let bas, bit;
  if (tur === "ozel") {
    bas = String(s.bas || ""); bit = String(s.bit || "");
    if (!gunGecerli(bas) || !gunGecerli(bit)) return { hata: hata(400, "aralik", "Tarih YYYY-AA-GG olmalı.") };
    if (bas > bit) return { hata: hata(400, "aralik", "Başlangıç bitişten sonra olamaz.") };
    if (bit > bugun) return { hata: hata(400, "aralik", "Bitiş bugünden ileri olamaz.") };
    if (bas < gunEkle(bugun, -A.enEskiGun)) return { hata: hata(400, "aralik", "En çok " + A.enEskiGun + " gün geriye gidilir.") };
    if (gunListe(bas, bit).length > A.enUzunGun) return { hata: hata(400, "aralik", "Aralık en çok " + A.enUzunGun + " gün olabilir.") };
  } else if (tur === "bugun") { bas = bit = bugun; }
  else if (tur === "dun") { bas = bit = gunEkle(bugun, -1); }
  else if (tur === "7" || tur === "30") { bit = bugun; bas = gunEkle(bugun, 1 - Number(tur)); }
  else return { hata: hata(400, "aralik", "aralik: bugun | dun | 7 | 30 ya da bas + bit") };
  const gunler = gunListe(bas, bit), n = gunler.length, obit = gunEkle(bas, -1), obas = gunEkle(bas, -n);
  return { tur, bas, bit, gunler, n, bugunDahil: bit === bugun, onceki: { bas: obas, bit: obit, gunler: gunListe(obas, obit), n } };
}
/* PANO KAPANIS 1 (P9): bugün bitmediği için önceki dönemin TAM günüyle kıyaslanmaz. Kıyas günleri: bitmiş günler ve önceki dönemdeki eşleri.
   → { cur: [gün…], onc: [gün…], haric: bugün atlandı mı } ; seçili aralık yalnız bugünse null ("karşılaştırma gün bitince"). */
export function kiyasGunleri(ar, bugun) {
  const i = ar.gunler.map((g, j) => (g < bugun ? j : -1)).filter((j) => j >= 0);
  return i.length ? { cur: i.map((j) => ar.gunler[j]), onc: i.map((j) => ar.onceki.gunler[j]), haric: i.length < ar.gunler.length } : null;
}

/* ───────── ham veri (yalnız SELECT) ───────── */
export const KOHORT_SQL = "SELECT k.id AS id, k.zaman AS zaman, COALESCE(s.bolum, 1) AS bolum, COALESCE(h.platform, '') AS platform, u.ulke AS ulke FROM sira_kod k"
  + " LEFT JOIN skor s ON s.id = k.id LEFT JOIN pano_huni_cihaz h ON h.id = k.id LEFT JOIN oyuncu_ulke u ON u.id = k.id"
  + " WHERE k.zaman >= ? AND k.zaman < ? AND (COALESCE(s.bolum, 1) > 1 OR COALESCE(h.oynadi, 0) = 1)";
// kohort oyuncularının bütün saklanan kayıtları, oyuncu × gün (iki depo biçimi): oynanan, normal modda kazanılan
export const KOHORT_GUN_SQL = "SELECT p.id AS id, json_extract(j.value, '$[1]') AS g, COUNT(*) AS n, COUNT(DISTINCT CASE WHEN json_extract(j.value, '$[3]') = 'normal' AND json_extract(j.value, '$[4]') = 'kazandi' THEN json_extract(j.value, '$[2]') END) AS k"
  + " FROM json_each(?) x CROSS JOIN oynama_paket p ON p.id = x.value CROSS JOIN json_each(p.veri) j GROUP BY p.id, g"
  + " UNION ALL SELECT o.id, o.gun, COUNT(*), COUNT(DISTINCT CASE WHEN o.mod = 'normal' AND o.sonuc = 'kazandi' THEN o.bolum END) FROM json_each(?) x CROSS JOIN oynama o ON o.id = x.value GROUP BY o.id, o.gun";
// kohort oyuncularının normal mod bölüm denemeleri, oyuncu × bölüm
export const KOHORT_BOLUM_SQL = "SELECT p.id AS id, json_extract(j.value, '$[2]') AS b, COUNT(*) AS n, SUM(json_extract(j.value, '$[4]') = 'kazandi') AS k"
  + " FROM json_each(?) x CROSS JOIN oynama_paket p ON p.id = x.value CROSS JOIN json_each(p.veri) j WHERE json_extract(j.value, '$[3]') = 'normal' GROUP BY p.id, b"
  + " UNION ALL SELECT o.id, o.bolum, COUNT(*), SUM(o.sonuc = 'kazandi') FROM json_each(?) x CROSS JOIN oynama o ON o.id = x.value WHERE o.mod = 'normal' GROUP BY o.id, o.bolum";
// dönemde oynayanlar: oyuncu × gün (oynama kaydı gelen bütün oyuncular)
// pano.mjs ile döngülü içe aktarma: ARALIK_SQL çağrı anında okunur
export const aktifSql = () => "SELECT id, gun, COUNT(*) AS n FROM (" + ARALIK_SQL + ") GROUP BY id, gun";
export const REKLAM_GUN_SQL = "SELECT gun, olay, yer, SUM(say) AS n FROM reklam_sayac WHERE gun >= ? AND gun <= ? GROUP BY gun, olay, yer";
export const REKLAM_KISI_SQL = "SELECT gun, id, platform, MAX(derleme) AS derleme FROM reklam_sayac WHERE gun >= ? AND gun <= ? GROUP BY gun, id, platform";
export const SATIN_GUN_SQL = "SELECT gun, urun, platform, SUM(say) AS n FROM satin_sayac WHERE gun >= ? AND gun <= ? GROUP BY gun, urun, platform";
export const TEKLIF_SQL = "SELECT gun, olay, SUM(say) AS n FROM reklam_sayac WHERE gun >= ? AND gun <= ? AND olay IN ('reklamsiz_teklif_goruldu', 'reklamsiz_teklif_kabul', 'reklamsiz_teklif_ret') GROUP BY gun, olay";

async function kohortKayitlari(db, idler) {
  const gun = [], bolum = [];
  for (const d of parcala(idler, 400)) {
    const j = JSON.stringify(d);
    gun.push(...await oku(db, KOHORT_GUN_SQL, j, j));
    bolum.push(...await oku(db, KOHORT_BOLUM_SQL, j, j));
  }
  return { gun, bolum };
}

// sade (para) + oynama/oyuncu verisi. lo..hi = önceki dönemin başı .. seçili dönemin sonu
// PANO D1 AZALT 1: X (günlük özet bağlamı) verilirse oynama / reklam / satın alma satırları pano_gun_ozet'ten gelir (kapanmış günler bir kez
//   hesaplanmış, bugün yalnız bugünün satırlarından). X yoksa eski sorgular (testte karşılaştırma için).
export async function ekranHam(db, ar, bugun, X = null) {
  const lo = ar.onceki.bas, hi = ar.bit;
  if (X) return ekranHamOzet(db, ar, bugun, X);
  const h = await sadeHam(db, { baslangic: lo, bitis: hi });
  h.appleSon = ((await oku(db, "SELECT MAX(gun) AS son FROM appleads_gun"))[0] || {}).son || null;
  h.tiktokIlk = await oku(db, "SELECT ilk FROM tiktok_durum WHERE ad = 'cek'");
  // kohort 7 gün daha geriden: "7. gün dönüş" için dönüş günü aralığa düşen kayıt günleri (bas − 7 ..)
  h.kohort = await oku(db, KOHORT_SQL, trBas(gunEkle(lo, -7)), trBas(gunEkle(hi, 1)));
  const k = await kohortKayitlari(db, [...new Set(h.kohort.map((r) => r.id))]);
  h.kohortGun = k.gun; h.kohortBolum = k.bolum;
  h.aktif = await oku(db, aktifSql(), ...aralikBag(lo, hi));
  h.gecenKisi = await oku(db, "SELECT id, gun FROM (" + ARALIK_SQL + ") WHERE mod = 'normal' AND sonuc = 'kazandi' GROUP BY id, gun", ...aralikBag(lo, hi));      // PANO AKTİF OYUNCU 1 (özetsiz yol)
  h.paketKisi = await oku(db, "SELECT id, gun, surum FROM (" + ARALIK_SQL + ") WHERE surum IS NOT NULL GROUP BY id, gun, surum", ...aralikBag(lo, hi));
  h.reklamPaket = await reklamPaketKisi(db, h.aktif, hi);      // PANO PAKET ETİKET 2: oynayanın en yeni reklam paketi etiketi (kimlik başına 1 satır)
  h.reklamGun = await oku(db, REKLAM_GUN_SQL, lo, hi);
  h.reklamKisi = await oku(db, REKLAM_KISI_SQL, lo, hi);
  h.satin = await oku(db, SATIN_GUN_SQL, lo, hi);
  h.teklif = await oku(db, TEKLIF_SQL, lo, hi);
  // yedek cihaz bilgisi bütün aktif oyunculara: dönem içinde reklam sayacı olmayan oyuncu (öbür dönemde olsa bile) "bilinmiyor" sayılmasın
  const aktifIdler = [...new Set(h.aktif.map((r) => r.id))];
  h.cihaz = [...(await cihazlar(db, aktifIdler)).entries()].map(([id, c]) => ({ id, platform: c.platform, derleme: c.derleme }));
  h.bekleyen = await bekleyenOku(db, lo, hi);
  h.bugun = bugun;
  return h;
}

async function ekranHamOzet(db, ar, bugun, X) {
  const lo = ar.onceki.bas, hi = ar.bit;
  const rk = await eksikEkle(db, reklamSatirlari(await gunOzetleri(db, TUR_RK, lo, hi, X)), lo, hi);      // REKLAM SAYIM 1
  const h = await sadeHam(db, { baslangic: lo, bitis: hi }, undefined, { reklam: rk.sadeReklam });
  h.appleSon = ((await oku(db, "SELECT MAX(gun) AS son FROM appleads_gun"))[0] || {}).son || null;
  h.tiktokIlk = await oku(db, "SELECT ilk FROM tiktok_durum WHERE ad = 'cek'");
  h.kohort = await oku(db, KOHORT_SQL, trBas(gunEkle(lo, -7)), trBas(gunEkle(hi, 1)));
  // kohort oyuncularının kayıtları: kayıt gününden (lo − 7) bir gün öncesinden bugüne (eskiden bütün saklanan kayıtlar; kayıttan önceki oynama yok sayılır)
  const oy = await gunOzetleri(db, TUR_OY, gunEkle(lo, -8), bugun > hi ? bugun : hi, X), ids = new Set(h.kohort.map((r) => r.id));
  h.kohortGun = kohortGunSatirlari(oy, ids); h.kohortBolum = kohortBolumSatirlari(oy, ids);
  h.aktif = aktifSatirlari(new Map([...oy].filter(([g]) => g >= lo && g <= hi)));
  // PANO AKTİF OYUNCU 1: normal modda en az bir bölüm geçen oyuncu × gün (oy1 grubunun kazanma sayısı; ek okuma yok)
  h.gecenKisi = []; for (const [g, gr] of oy) { if (g < lo || g > hi) continue; const a = new Set(); for (const x of gr) if (x[2] === "normal" && x[5] > 0 && !a.has(x[0])) { a.add(x[0]); h.gecenKisi.push({ id: x[0], gun: g }); } }
  // PANO GETİRİ DÜZELT 3 EK: oyuncu × gün × paket etiketi (oy1 grubunun sürüm alanı = oynama kaydındaki paket etiketi; ek okuma yok)
  h.paketKisi = []; for (const [g, gr] of oy) { if (g < lo || g > hi) continue; const a = new Set(); for (const x of gr) if (x[3]) { const k = x[0] + "\u0001" + x[3]; if (!a.has(k)) { a.add(k); h.paketKisi.push({ id: x[0], gun: g, surum: x[3] }); } } }
  h.reklamPaket = await reklamPaketKisi(db, h.aktif, hi);      // PANO PAKET ETİKET 2: oynayanın en yeni reklam paketi etiketi (kimlik başına 1 satır)
  h.reklamGun = rk.reklamGun; h.reklamKisi = rk.reklamKisi; h.satin = rk.satin; h.teklif = rk.teklif;
  const aktifIdler = [...new Set(h.aktif.map((r) => r.id))];
  h.cihaz = [...(await cihazlar(db, aktifIdler, 800, await cihazOzet(db, aktifIdler, X))).entries()].map(([id, c]) => ({ id, platform: c.platform, derleme: c.derleme }));
  h.bekleyen = await bekleyenOku(db, lo, hi);
  h.bugun = bugun;
  return h;
}

/* ───────── kapsam: kaynağın o gün raporu var mı ───────── */
// Raporu gelmemiş gün "rapor yok" sayılır (0 değil). Kaynak kaynak:
//   Google: kullanılan verinin (betik taze ise Google Ads betiği, değilse GA4 önbelleği) kapsadığı günler.  Meta: önbelleğin since..gun aralığı.
//   TikTok: API'nin kapsadığı ilk gün (tiktok_durum.ilk) .. son başarılı çekimin günü.  Apple: appleads_gun'daki son gün.
//   AdMob ve App Store: gelir takviminde "hazir" günler. PANO ADMOB BUGÜN 1: AdMob'un bugünü de sayılır (gün kapanmadı: kısmi,
//   AdMob günü hesabın rapor saat diliminde (PANO ADMOB BUGÜN 2; okunamazsa Pasifik); çekim saatte bir. Bugün takvimde yoksa rapor yok.
//   Google Play satış: son çekim gününden önceki günler.  Kurulum: App Store takvimi, Google Play'de son raporlu gün.
const jsonAl = (s) => { try { return JSON.parse(s || "null"); } catch { return null; } };
export function sadeGoogleBetik(h, simdi) { const gm = (h.gadsMeta || [])[0] || null; return !!(gm && gm.son_alim && simdi - gm.son_alim <= GK.tazeSaat * 3600000); }
export function kapsamlar(h, simdi) {
  const bugun = h.bugun, utcGun = (ms) => new Date(Number(ms)).toISOString().slice(0, 10);
  const gm = (h.gadsMeta || [])[0] || null, betik = sadeGoogleBetik(h, simdi);
  const gs = (h.google || [])[0], g = gs ? jsonAl(gs.veri) : null, ms = (h.meta || [])[0], m = ms ? jsonAl(ms.veri) : null;
  const td = (h.tiktokDurum || [])[0], tIlk = (h.tiktokIlk || [])[0] && h.tiktokIlk[0].ilk, tSon = td && td.basari ? utcGun(td.basari + 3 * 3600000) : null;
  const ps = (h.playMeta || []).find((x) => x.kaynak === "sales"), psSon = ps && ps.son_cekim ? gunTr(Number(ps.son_cekim)) : null;
  const takvim = new Set((h.takvim || []).map((x) => x.kaynak + "|" + x.gun));
  const son = Object.fromEntries((h.playSon || []).map((x) => [x.k, x.son || null]));
  const playKurSon = ((son.kaynak || "") > (son.installs || "") ? son.kaynak : son.installs) || null;
  return {
    google: betik ? (d) => !!(gm.baslangic && d >= gm.baslangic && d <= (gm.bitis || bugun)) : (d) => !!(g && g.baslangic && d >= g.baslangic && d <= (g.bitis || bugun)),
    meta: (d) => !!(m && m.since && d >= m.since && d <= (m.gun || bugun)),
    tiktok: (d) => h.tiktok !== null && !!tSon && !!tIlk && d >= tIlk && d <= tSon,
    apple: (d) => h.apple !== null && !!h.appleSon && d <= h.appleSon,
    admob: (d) => takvim.has("admob|" + d),
    asc: (d) => takvim.has("asc|" + d),
    play: (d) => !!psSon && d < psSon,
    iosKurulum: (d) => takvim.has("asc|" + d),
    androidKurulum: (d) => !!playKurSon && d <= playKurSon,
    oyun: () => true
  };
}

/* ───────── gün gün para (sade.mjs, tek günlük aralıkla) ───────── */
const GUNLU = ["acan", "gads", "tiktok", "apple", "gelir", "takvim", "play", "playKaynak", "reklam"];
function gunlukSade(h, gunler, kur, simdi) {
  const idx = {};
  for (const a of GUNLU) { const m = new Map(); for (const x of h[a] || []) { let l = m.get(x.gun); if (!l) m.set(x.gun, l = []); l.push(x); } idx[a] = m; }
  const yeniM = new Map(); for (const r of h.yeni || []) { const g = new Date(r.g * 86400000).toISOString().slice(0, 10); let l = yeniM.get(g); if (!l) yeniM.set(g, l = []); l.push(r); }
  const out = new Map();
  for (const gun of gunler) {
    const hg = { ...h }; for (const a of GUNLU) hg[a] = h[a] === null ? null : idx[a].get(gun) || [];
    hg.yeni = yeniM.get(gun) || [];
    out.set(gun, sadeHesapla(hg, { tur: "gun", baslangic: gun, bitis: gun, gunSayisi: 1, gunler: [gun] }, { kur, simdi, grafik: null }));
  }
  return out;
}

/* ───────── karşılaştırma: her kaynak yalnız iki dönemde de raporu olan eş günlerinde ───────── */
// kaynaklar: [{ ad, deger(gun) → sayı, kapsam(gun) → bool }]. cur[i] ile onc[i] eş gündür (aynı sıra).
// deger/onceki: dönemin RAPORLU günlerinin toplamı (raporsuz gün 0 sayılmaz, "eksik"te yazılır).
// es: karşılaştırma toplamı — her kaynak kendi eş günlerinde (ikisinde de raporlu). Değeri iki dönemde hep 0 olan kaynak eksik sayılmaz.
export function karsilastir(cur, onc, kaynaklar, bugun = null) {      // bugun verilirse o gün (bitmedi) "es" karşılaştırmasına girmez; toplamda kalır
  const n = cur.length, durgunAtla = (k) => k.durgun && ![...cur, ...onc].some((g) => k.kapsam(g) && (Number(k.deger(g)) || 0) !== 0);
  const bak = kaynaklar.filter((k) => !durgunAtla(k));     // durgun: durdurulmuş kaynak; hiç değeri yoksa eksik yazılmaz
  const raporlu = (gl) => (gl.some((g) => kaynaklar.some((k) => k.kapsam(g))) ? yuv(topla(gl, (g) => topla(kaynaklar, (k) => (k.kapsam(g) ? k.deger(g) : 0)))) : null);
  const eksik = (gl) => bak.map((k) => ({ ad: k.ad, gunler: gl.filter((g) => !k.kapsam(g)) })).filter((x) => x.gunler.length);
  let c = 0, o = 0, esVar = false; const kismi = [], tamN = cur.filter((g) => g !== bugun).length;
  for (const k of kaynaklar) {
    const es = []; for (let i = 0; i < n; i++) if (cur[i] !== bugun && k.kapsam(cur[i]) && k.kapsam(onc[i])) es.push(i);
    if (es.length) esVar = true;
    c += topla(es, (i) => k.deger(cur[i])); o += topla(es, (i) => k.deger(onc[i]));
    if (es.length < tamN && bak.includes(k)) kismi.push({ ad: k.ad, gun: es.length, cur: es.map((i) => cur[i]), onc: es.map((i) => onc[i]) });
  }
  return { deger: raporlu(cur), onceki: raporlu(onc), eksik: eksik(cur), oncekiEksik: eksik(onc),
    es: esVar ? { tam: kismi.length === 0, cur: yuv(c), onc: yuv(o), fark: yuv(c - o), yuzde: o ? yuv((100 * (c - o)) / Math.abs(o), 1) : null, kismi } : null, bugunHaric: tamN < n };
}

/* ───────── para: gider, gelir, net, kanallar, kampanyalar ───────── */
const KANAL_AD = { google: "Google", tiktok: "TikTok", meta: "Meta", apple: "Apple" };
const KANALLAR = ["tiktok", "google", "meta", "apple"];
function admobGun(h, gun, kur) {
  const t = { odullu: 0, gecis: 0, bant: 0, diger: 0, tl: 0, android: 0, ios: 0 };
  for (const x of (h.gelir || []).filter((x) => x.kaynak === "admob" && x.gun === gun && /^(JF|Jetfold) /.test(String(x.birim || "")))) {
    const v = tlYap(x.tutar, x.para, kur) || 0, tur = String(x.tur || String(x.birim).split(" · ")[1] || "").toLowerCase();
    t.tl += v; if (/^(JF|Jetfold) iOS/i.test(x.birim)) t.ios += v; else t.android += v;      // PANO ADMOB BUGÜN 2: birim adı "JF iOS …" / "JF Android …"
    if (tur === "rewarded" || tur === "rewarded_interstitial") t.odullu += v; else if (tur === "interstitial") t.gecis += v; else if (tur === "banner") t.bant += v; else t.diger += v;
  }
  return t;
}
function paraHesap(h, ar, gs, kp, kur, hedef) {
  const tum = [...ar.onceki.gunler, ...ar.gunler];
  const kanalGun = (id, g) => { const s = gs.get(g); const k = s && s.para.harcama.kanallar.find((x) => x.id === id); return k ? Number(k.tl) || 0 : 0; };
  const asil = (id, gl) => { const o = {}; for (const g of gl) { const k = gs.get(g).para.harcama.kanallar.find((x) => x.id === id); for (const [p, v] of Object.entries((k && k.asil) || {})) o[p] = (o[p] || 0) + v; } return Object.fromEntries(Object.entries(o).map(([p, v]) => [p, yuv(v)])); };
  const durdu = (id) => { const k = gs.get(ar.bit).para.harcama.kanallar.find((x) => x.id === id); return !!(k && k.durduruldu); };
  const gider = KANALLAR.map((id) => ({ ad: KANAL_AD[id], id, deger: (g) => kanalGun(id, g), kapsam: kp[id], durgun: durdu(id) }));
  const admobM = new Map(tum.map((g) => [g, admobGun(h, g, kur)]));
  const ascTl = (g) => Number(gs.get(g).para.gelir.magaza.appStoreTl) || 0, playTl = (g) => Number(gs.get(g).para.gelir.magaza.playTl) || 0;
  const bek = bekleyenGun(h.bekleyen, kur);      // PANO SATIŞ ANINDA 1: raporu gelmemiş günün doğrulanmış satışları
  /* RAPOR YARIM 1 (21.12): mağaza raporu günü parça parça doldurur (20.12: Google 7 satıştan 2'sini yolladı, pano 2 + 7 = 9 saydı). Bir gün YA rapordan YA anlık kayıttan okunur, toplanmaz:
     raporu bitmemiş günde anlık kayıt rapordan az değilse o; Google'ın "bitti" sayılan son 3 gününde de anlık kayıt daha çoksa o. */
  const rapAdet = (p, g) => Number(gs.get(g).para.gelir.magaza[p === "ios" ? "appStoreAdet" : "playAdet"]) || 0, bitti = (p, g) => (p === "ios" ? kp.asc : kp.play)(g), yakin = h.bugun || tum[tum.length - 1];
  const anlik = (p, g) => { const x = bek[p].get(g); return !!x && (!bitti(p, g) ? x.adet >= rapAdet(p, g) : p === "android" && x.adet > rapAdet(p, g) && Date.parse(yakin) - Date.parse(g) <= 3 * 864e5); };
  const varMi = (p, g) => bitti(p, g) || anlik(p, g) || rapAdet(p, g) > 0, adetGun = (p, gl) => topla(gl, (g) => (anlik(p, g) ? bek[p].get(g).adet : rapAdet(p, g)));
  const bekliyor = (gl) => { const o = { adet: 0, tl: 0, urunler: [] }; for (const g of gl) for (const [p, ad] of [["ios", "App Store"], ["android", "Google Play"]]) { const x = anlik(p, g) && bek[p].get(g); if (!x) continue; o[p] = (o[p] || 0) + x.adet; o.adet += x.adet; o.tl += x.tl; o.urunler.push(...x.urunler.map((u) => ({ ...u, magaza: ad }))); } o.tl = yuv(o.tl); return o; };
  const bkC = bekliyor(ar.gunler);
  const gelir = [{ ad: "AdMob", id: "admob", deger: (g) => admobM.get(g).tl, kapsam: kp.admob }, { ad: "App Store", id: "asc", deger: (g) => (anlik("ios", g) ? bek.ios.get(g).tl : ascTl(g)), kapsam: (g) => varMi("ios", g) },
    { ad: "Google Play", id: "play", deger: (g) => (anlik("android", g) ? bek.android.get(g).tl : playTl(g)), kapsam: (g) => varMi("android", g) }];
  const neg = (l) => l.map((k) => ({ ...k, deger: (g) => -k.deger(g) }));
  const kars = (l) => karsilastir(ar.gunler, ar.onceki.gunler, l, h.bugun);
  const kanallar = KANALLAR.map((id, i) => {
    const kk = kars([gider[i]]), son = gs.get(ar.bit).para.harcama.kanallar.find((x) => x.id === id) || {};
    return { id, ad: KANAL_AD[id], tl: kk.deger, asil: asil(id, ar.gunler), kars: kk, durduruldu: !!son.durduruldu, kaynak: son.kaynak || null };
  });
  // adı kurala uymadığı için sayılmayanlar (dönem toplamı)
  const hm = new Map(); for (const g of ar.gunler) for (const x of gs.get(g).para.harcama.haric || []) { const a = x.kanal + "|" + x.ad; const v = hm.get(a) || { kanal: x.kanal, ad: x.ad, tl: 0 }; v.tl += Number(x.tl) || 0; hm.set(a, v); }
  const gunluk = ar.gunler.map((g) => {
    const ge = gelir.filter((k) => k.kapsam(g)), gi = gider.filter((k) => k.kapsam(g));
    return { gun: g, gelirTl: ge.length ? yuv(topla(ge, (k) => k.deger(g))) : null, giderTl: gi.length ? yuv(topla(gi, (k) => k.deger(g))) : null,
      gelirEksik: gelir.filter((k) => !k.kapsam(g)).map((k) => k.ad), giderEksik: gider.filter((k) => !k.kapsam(g) && !(k.durgun && !tum.some((x) => k.kapsam(x) && k.deger(x)))).map((k) => k.ad) };
  });
  const admob = (gl) => { const o = { odullu: 0, gecis: 0, bant: 0, diger: 0, tl: 0, android: 0, ios: 0 }; for (const g of gl) if (kp.admob(g)) for (const a in o) o[a] += admobM.get(g)[a]; for (const a in o) o[a] = yuv(o[a]); return o; };
  // olağan dışı AdMob satırı (sade kuralı): dönemdeki her günün listesi birleşir
  const od = []; for (const g of ar.gunler) if (kp.admob(g)) od.push(...gs.get(g).para.gelir.admob.olagandisi);
  const odTl = yuv(topla(od, (x) => x.tl));
  // PANO ADMOB BUGÜN 1: son çekim anı + bugünün durumu ("kismi": gün sürüyor, rapor gecikmeli/eksik; "yok": bugünün raporu henüz yok)
  const am = (h.gelirMeta || []).find((x) => x.kaynak === "admob"), bg = h.bugun;
  const admobDurum = { saatDilimi: (am && am.saat_dilimi) || "America/Los_Angeles", sonCekim: am && Number(am.son_cekim) > 0 ? Number(am.son_cekim) : null, hata: !!(am && Number(am.hata)), bugun: bg && ar.gunler.includes(bg) ? (kp.admob(bg) ? "kismi" : "yok") : null };
  return {
    gider: { ...kars(gider), kanallar, haric: [...hm.values()].map((x) => ({ ...x, kanalAd: KANAL_AD[x.kanal], tl: yuv(x.tl) })) },
    gelir: { ...kars(gelir), admob: { ...kars([gelir[0]]), tur: admob(ar.gunler), oncekiTur: admob(ar.onceki.gunler), olagandisi: od.sort((a, b) => b.tl - a.tl), olagandisiTl: odTl, ...admobDurum },
      appStore: { ...kars([gelir[1]]), adet: adetGun("ios", ar.gunler) }, play: { ...kars([gelir[2]]), adet: adetGun("android", ar.gunler) },
      magaza: { ...kars([gelir[1], gelir[2]]), adet: adetGun("ios", ar.gunler) + adetGun("android", ar.gunler), oncekiAdet: adetGun("ios", ar.onceki.gunler) + adetGun("android", ar.onceki.gunler), yaklasik: bkC.adet ? { ...bkC, gunler: { ios: ar.gunler.filter((g) => anlik("ios", g)), android: ar.gunler.filter((g) => anlik("android", g)) } } : null } },
    net: kars([...gelir, ...neg(gider)]),
    gunluk,
    kampanya: kampanyaHesap(ar, gs, kp, hedef)
  };
}

// PANO KAPANIS 1 (P20): 10'dan az kurulum/açanla "pahalı" ya da "iyi" denmez (bir iki kurulum fiyatı iki katına çıkarır)
export const YORUM_EN_AZ = 10;
const durumBul = (b, v, hedef) => ((b.tur === "kurulum" ? v.kurulum : v.acan) < YORUM_EN_AZ ? "az" : b.tl <= hedef ? "iyi" : "pahali");
// kampanya adı çözümü: kuran_acan.mjs (kampanyaAdCoz)
export function kampanyaHesap(ar, gs, kp, hedef) {
  const topl = (gl) => {
    const m = new Map();
    for (const g of gl) for (const k of gs.get(g).kampanyalar) {
      const a = k.kanal + "|" + k.ad; let v = m.get(a);
      if (!v) m.set(a, v = { kanal: k.kanal, ad: k.ad, para: k.para, harcama: 0, tl: 0, tik: 0, kurulum: null, kurulumNot: "", acan: null, tiklama: false, durduruldu: false, gunHarcama: new Map(), kurTl: 0, oran: [0, 0], kurulumSon: null });
      v.harcama += Number(k.harcama) || 0; v.tl += Number(k.tl) || 0; v.tik += Number(k.tik) || 0;
      if (k.kurulum !== null && k.kurulum !== undefined) v.kurulum = (v.kurulum || 0) + Number(k.kurulum);
      // PANO KURAN / AÇAN 1: kurulum başı fiyata yalnız kurulumu bilinen günün harcaması girer; kuran → açan oranı yalnız ikisi de bilinen tam günlerden
      if (!k.kurulumEksik) v.kurTl += Number(k.kurulumTl ?? k.tl) || 0;
      if (k.kurulumSon) v.kurulumSon = k.kurulumSon;
      if (k.kurulum > 0 && !k.kurulumYarim && k.acan !== null && k.acan !== undefined && g >= ACAN_ILK) { v.oran[0] += Number(k.acan); v.oran[1] += Number(k.kurulum); }
      if (k.kurulumNot) v.kurulumNot = k.kurulumNot;      // sade yalnız kurulumu gelmeyen ya da tıklama kampanyasında not yazar
      if (k.tiklama) v.tiklama = true;
      if (k.acan !== undefined && k.acan !== null) v.acan = (v.acan || 0) + Number(k.acan);
      v.durduruldu = !!k.durduruldu; v.gunHarcama.set(g, (v.gunHarcama.get(g) || 0) + (Number(k.tl) || 0));
    }
    // PANO KAPANIS 1 (P13): oynayan, platformun bildirdiği kurandan çoksa kuran "en az oynayan kadar"dır; fiyat da ekranda yazan sayıya bölünür (iPhone'da ikisi aynı ölçüm, dokunulmaz)
    for (const v of m.values()) if (v.kurulum !== null && v.acan > v.kurulum && v.kanal !== "apple" && kampanyaAdCoz(v.ad).platform !== "iPhone") { v.enAz = true; v.kurulumBildirilen = v.kurulum; v.kurulum = v.acan; v.kurTl = v.tl; }
    return m;
  };
  const birim = (v) => (v.kurulum > 0 ? { tl: yuv(v.kurTl / v.kurulum), tur: "kurulum" } : v.acan > 0 ? { tl: yuv(v.tl / v.acan), tur: "acan" } : { tl: null, tur: null });
  const cur = topl(ar.gunler), onc = topl(ar.onceki.gunler);
  const liste = [...cur.values()].filter((v) => v.tl > 0 || v.tik > 0).map((v) => {
    const b = birim(v), o = onc.get(v.kanal + "|" + v.ad), ob = o ? birim(o) : { tl: null, tur: null };
    // sondan geriye: raporu olan ve harcaması 0 olan ardışık gün (etkin kampanyada)
    let bos = 0; for (let i = ar.gunler.length - 1; i >= 0; i--) { const g = ar.gunler[i]; if (!kp[v.kanal](g) || (v.gunHarcama.get(g) || 0) > 0) break; bos++; }
    // durum: birim fiyat varsa iyi/pahalı; yoksa tıklama kampanyası, raporlu ama 0 kurulum ("sifir") ya da kurulumu ölçülmüyor
    const durum = b.tl !== null ? durumBul(b, v, hedef) : v.tiklama ? "tiklama" : v.kurulum === 0 ? "sifir" : "olcmez";
    const ac = kampanyaAdCoz(v.ad); if (v.kanal === "apple") ac.platform = "iPhone";      // Apple Search Ads yalnız App Store
    return { kanal: v.kanal, kanalAd: KANAL_AD[v.kanal], ad: v.ad, ...ac, para: v.para, harcama: yuv(v.harcama), tl: yuv(v.tl), tik: v.tik,
      kurulum: v.kurulum === null ? null : yuv(v.kurulum, 1), kurulumNot: v.kurulum === null || v.tiklama ? v.kurulumNot || "ölçülmüyor" : "", acan: v.acan, enAz: !!v.enAz, kurulumBildirilen: v.enAz ? yuv(v.kurulumBildirilen, 1) : null, tiklama: v.tiklama, kurTl: yuv(v.kurTl), kurulumSon: v.kurulumSon,
      acanYuzde: v.oran[1] && v.oran[0] <= v.oran[1] ? yuv((100 * v.oran[0]) / v.oran[1], 0) : null, acanBasiTl: v.acan > 0 && v.tl ? yuv(v.tl / v.acan) : null,
      birimTl: b.tl, birimTur: b.tur, durum, durduruldu: v.durduruldu, harcamaYokGun: v.durduruldu ? 0 : bos,
      onceki: o ? { tl: yuv(o.tl), birimTl: ob.tl, birimTur: ob.tur, kapsam: ar.onceki.gunler.every((g) => kp[v.kanal](g)) } : null,
      eksikGun: ar.gunler.filter((g) => !kp[v.kanal](g)) };
  }).sort((a, b) => (b.birimTl ?? -1) - (a.birimTl ?? -1) || b.tl - a.tl);
  const say = (l, d) => l.filter((x) => x.durum === d).length;
  const sayac = (l) => ({ iyi: say(l, "iyi"), pahali: say(l, "pahali"), az: say(l, "az"), tiklama: say(l, "tiklama"), sifir: say(l, "sifir"), olcmez: say(l, "olcmez") });
  const oncListe = [...onc.values()].filter((v) => v.tl > 0 || v.tik > 0).map((v) => { const b = birim(v); return { durum: b.tl !== null ? durumBul(b, v, hedef) : v.tiklama ? "tiklama" : v.kurulum === 0 ? "sifir" : "olcmez" }; });
  // kurulum başı toplamına girmeyenler (kurulum > 0 olmayan), nedenine göre: yalnız açan ölçülen (Google GA4), tıklama kampanyası, 0 kurulum, ölçülmeyen
  const disari = liste.filter((x) => !(x.kurulum > 0)), neden = (x) => (x.tiklama ? "tiklama" : x.kurulum === 0 ? "sifir" : x.acan > 0 ? "acan" : "olcmez");
  const grup = (n) => { const l = disari.filter((x) => neden(x) === n); return { sayi: l.length, tl: yuv(topla(l, (x) => x.tl)) }; };
  const olcu = (l) => { const k = l.filter((x) => x.kurulum > 0); const tl = topla(k, (x) => x.kurTl), n = topla(k, (x) => x.kurulum); return { tl: yuv(tl), kurulum: yuv(n, 1), birimTl: n ? yuv(tl / n) : null }; };
  const oncL = [...onc.values()].filter((v) => v.tl > 0).map((v) => ({ kurTl: v.kurTl, kurulum: v.kurulum }));
  return {
    hedefTl: hedef, liste, sayac: sayac(liste), oncekiSayac: sayac(oncListe),
    toplam: { tl: yuv(topla(liste, (x) => x.tl)), tik: topla(liste, (x) => x.tik), kurulum: yuv(topla(liste, (x) => x.kurulum || 0), 1), acan: liste.some((x) => x.acan !== null) ? topla(liste, (x) => x.acan || 0) : null,
      olculen: olcu(liste), disari: { sayi: disari.length, tl: yuv(topla(disari, (x) => x.tl)), acan: grup("acan"), tiklama: grup("tiklama"), sifir: grup("sifir"), olcmez: grup("olcmez") },
      olcmezSayi: grup("olcmez").sayi, olcmezTl: grup("olcmez").tl },
    onceki: { olculen: olcu(oncL) }
  };
}

/* ───────── oyuncular: yeni, kurulum, dönüş, ilk gün ───────── */
function oyuncuHesap(h, ar, gs, kp) {
  const bugun = h.bugun;
  const yeniGun = (g) => gs.get(g).oyuncu.yeni;
  // toplam = kaydolan (sıralamaya katılan); oynayan = onlardan en az bir bölüm oynayan
  const yeni = (gl) => { const o = { toplam: 0, ios: 0, android: 0, bilinmiyor: 0 }; let oynayan = 0; for (const g of gl) { const y = yeniGun(g); for (const a in o) o[a] += y[a]; oynayan += y.oynayan.ios + y.oynayan.android + y.oynayan.bilinmiyor; } return { ...o, oynayan }; };
  const yeniK = karsilastir(ar.gunler, ar.onceki.gunler, [{ ad: "Yeni oyuncu", deger: (g) => yeniGun(g).toplam, kapsam: kp.oyun }], bugun);
  // kurulum (mağaza): App Store indirme + Google Play kurulum; raporu gelmemiş gün yok sayılır
  const kur = (g, p) => { const k = gs.get(g).oyuncu.kurulum; return Number(k[p]) || 0; };
  const kurK = karsilastir(ar.gunler, ar.onceki.gunler, [{ ad: "App Store", deger: (g) => kur(g, "ios"), kapsam: kp.iosKurulum }, { ad: "Google Play", deger: (g) => kur(g, "android"), kapsam: kp.androidKurulum }], bugun);
  // kuranların oynama oranı: yalnız raporu gelmiş günler, platform platform (sade ile aynı)
  const oran = (gl) => {
    let pay = 0, payda = 0;
    for (const g of gl) { if (g < ORAN_BAS) continue; const y = yeniGun(g), oy = y.oynayan || y; if (kp.iosKurulum(g)) { pay += oy.ios; payda += kur(g, "ios"); } if (kp.androidKurulum(g)) { pay += oy.android; payda += kur(g, "android"); } }      // EK 4: oran "kuranlardan oynayan"
    return { yuzde: payda ? yuv((100 * pay) / payda, 1) : null, oynayan: pay, kurulum: payda };
  };
  // kohort: dönemde kaydolup en az bir bölüm oynayan (sade "yeni oyuncu" ile aynı tanım; kayıt günü Türkiye saatiyle)
  const kayit = new Map(); for (const r of h.kohort || []) kayit.set(r.id, gunTr(Number(r.zaman)));
  const gunler = new Map(); for (const r of h.kohortGun || []) { if (!r.g) continue; let m = gunler.get(r.id); if (!m) gunler.set(r.id, m = new Map()); const e = m.get(r.g) || { n: 0, k: 0 }; e.n += Number(r.n) || 0; e.k += Number(r.k) || 0; m.set(r.g, e); }
  // dönüş (TASARIM: "ilk oyun tarihi ertesi gün için 11–16 Aralık, 7. gün için 4–10 Aralık"): dönüş günü (kayıt + k) seçili aralığa düşen kayıt günleri.
  // Kohort: o gün kaydolup en az bir bölüm oynayan ve oynama kaydı paylaşan oyuncu. Dönen: kayıt + k gününde en az bir oynama kaydı olan.
  // PANO KAPANIS 1 (P10): dönüş günü bugünse (gün bitmedi) SAYILMAZ. Aralık yalnız bugünse son bitmiş gün gösterilir (sonTam).
  const tamG = (gl) => gl.filter((g) => g < bugun), yalnizBugun = !tamG(ar.gunler).length;
  const cG = yalnizBugun ? [gunEkle(bugun, -1)] : tamG(ar.gunler), oG = yalnizBugun ? [gunEkle(bugun, -2)] : tamG(ar.onceki.gunler);
  const donus = (gl, k) => {
    let kohort = 0, donen = 0; const dahil = new Set();
    for (const [id, g] of kayit) {
      const hedefGun = gunEkle(g, k); if (!gl.includes(hedefGun) || hedefGun >= bugun) continue;
      const m = gunler.get(id); if (!m) continue;
      kohort++; if (m.has(hedefGun)) donen++; dahil.add(g);
    }
    const d = [...dahil].sort();
    return { yuzde: kohort ? yuv((100 * donen) / kohort, 1) : null, donen, kohort, gunler: d.length ? [d[0], d.at(-1)] : null, bugunDahil: false, sonTam: yalnizBugun ? gl[0] : null, bugunHaric: ar.gunler.includes(bugun) };
  };
  const ilkGun = (gl) => {
    let kisi = 0, gecti = 0, oynadi = 0;
    for (const [id, g] of kayit) { if (!gl.includes(g)) continue; const m = gunler.get(id); if (!m) continue; const e = m.get(g) || { n: 0, k: 0 }; kisi++; gecti += e.k; oynadi += e.n; }
    return { ort: kisi ? yuv(gecti / kisi, 1) : null, denemeOrt: kisi ? yuv(oynadi / kisi, 1) : null, kisi, bugunDahil: gl.includes(bugun) };
  };
  // KURULUM EN AZ 1 (21.12, Onur): mağaza raporu günler geriden gelir. Kaydolan herkes kurmuştur → raporsuz günde en az kaydolan kadar kurulum vardır.
  const kurTahmin = (() => { let n = 0, eksik = 0, son = null; for (const [p, kap] of [["ios", kp.iosKurulum], ["android", kp.androidKurulum]]) { let r = 0, k = 0; for (const g of ar.gunler) { const kay = yeniGun(g)[p] || 0; if (kap(g)) { r += kur(g, p); k += kay; if (p === "android" && (!son || g > son)) son = g; } else { n += kay; if (kay) eksik++; } } n += Math.max(r, k); if (k > r) eksik++; } const bl = topla(ar.gunler, (g) => yeniGun(g).bilinmiyor || 0); n += bl; return { n: yuv(n), enAz: eksik + bl > 0, androidSon: son }; })();
  const paylasan = [...kayit.entries()].filter(([id, g]) => ar.gunler.includes(g) && gunler.has(id)).length;
  return {
    yeni: { ...yeni(ar.gunler), kars: yeniK, onceki: yeni(ar.onceki.gunler), gunluk: ar.gunler.map((g) => ({ gun: g, n: yeniGun(g).toplam })), paylasan },
    kurulum: { ...kurK, tahmin: kurTahmin, ios: { deger: yuv(topla(ar.gunler.filter(kp.iosKurulum), (g) => kur(g, "ios"))), raporlu: ar.gunler.filter(kp.iosKurulum).length },
      android: { deger: yuv(topla(ar.gunler.filter(kp.androidKurulum), (g) => kur(g, "android"))), raporlu: ar.gunler.filter(kp.androidKurulum).length }, gunSayisi: ar.n },
    oran: oran(ar.gunler), oncekiOran: oran(ar.onceki.gunler),
    ertesi: donus(cG, 1), oncekiErtesi: donus(oG, 1), yedinci: donus(cG, 7), oncekiYedinci: donus(oG, 7),
    ilkGun: ilkGun(yalnizBugun ? ar.gunler : cG), oncekiIlkGun: ilkGun(ar.onceki.gunler),
    _kayit: kayit, _gunler: gunler
  };
}

/* ───────── bölümler: bırakma hunisi (kohort; ilerleme = şimdiki bölüm) ─────────
   PANO KAPANIS 1 (P14): "bıraktı" = o bölümde duran VE dün de bugün de oynamayan. Dün ya da bugün oynamış olan hâlâ devam edebilir: "sürüyor" (bırakan sayılmaz,
   oranın paydasına da girmez). oran = bırakan ÷ (bırakan + bölümü geçen). */
function bolumHesap(h, ar, oy, bolumSayisi, A = EKRAN) {
  const dun = gunEkle(h.bugun, -1), son = new Map(); for (const [id, g] of oy._kayit) son.set(id, g);
  for (const [id, m] of oy._gunler) for (const g of m.keys()) if (g > (son.get(id) || "")) son.set(id, g);
  for (const r of h.reklamKisi || []) if (son.has(r.id) && r.gun > son.get(r.id)) son.set(r.id, r.gun);
  const suruyor = (id) => (son.get(id) || "") >= dun;
  const bolumOf = new Map((h.kohort || []).map((r) => [r.id, Math.min(Number(r.bolum) || 1, bolumSayisi + 1)]));
  const den = new Map(); for (const r of h.kohortBolum || []) { const k = r.id + "|" + r.b; const e = den.get(k) || { n: 0, k: 0 }; e.n += Number(r.n) || 0; e.k += Number(r.k) || 0; den.set(k, e); }
  const huni = (gl) => {
    const ids = [...oy._kayit].filter(([, g]) => gl.includes(g)).map(([id]) => id);
    const enCok = Math.min(Math.max(1, ...ids.map((id) => bolumOf.get(id) || 1)), A.bolumListeEnCok);
    const l = [];
    for (let b = 1; b <= enCok; b++) {
      let basladi = 0, birakti = 0, suren = 0, denedi = 0, oynamadi = 0, kayitYok = 0, deneme = 0, kazanilan = 0;
      for (const id of ids) {
        const v = bolumOf.get(id) || 1; if (v < b) continue; basladi++;
        const e = den.get(id + "|" + b); if (e) { deneme += e.n; kazanilan += e.k; }
        if (v !== b) continue; if (suruyor(id)) { suren++; continue; } birakti++;
        if (!oy._gunler.has(id)) kayitYok++; else if (e && e.n > 0) denedi++; else oynamadi++;
      }
      if (!basladi) break;
      const karar = basladi - suren;
      l.push({ bolum: b, basladi, birakti, suren, karar, oran: karar ? yuv((100 * birakti) / karar, 1) : 0, denediGecemedi: denedi, actiOynamadi: oynamadi, kayitYok, deneme, kazanilan });
    }
    return { kisi: ids.length, liste: l };
  };
  const cur = huni(ar.gunler), onc = huni(ar.onceki.gunler);
  // son bölüm (oyunu bitiren / en yüksek) dışarıda: "bırakan" = sonraki bölümü henüz açmayan
  const aday = cur.liste.filter((x) => x.bolum <= bolumSayisi);
  const yeter = aday.filter((x) => x.karar >= A.bolumEnAz);
  const sec = (l) => l.slice().sort((a, b) => b.oran - a.oran || b.birakti - a.birakti || a.bolum - b.bolum)[0] || null;
  const en = sec(yeter.filter((x) => x.birakti > 0)) || sec(aday.filter((x) => x.birakti > 0));
  const oncB = en ? onc.liste.find((x) => x.bolum === en.bolum) || null : null;
  return { kisi: cur.kisi, oncekiKisi: onc.kisi, liste: cur.liste, enCokKayip: en ? { ...en, erken: en.karar < A.bolumEnAz, onceki: oncB } : null, enAz: A.bolumEnAz };
}

/* ───────── oyun içi reklamlar (oyunun sayaçları) ───────── */
function reklamHesap(h, ar, A = EKRAN) {
  const aktifGun = (gl) => { const s = new Set(); for (const r of h.aktif || []) if (gl.includes(r.gun)) s.add(r.id + "|" + r.gun); return s.size; };
  const say = (gl, olay, yerFn) => topla((h.reklamGun || []).filter((r) => gl.includes(r.gun) && r.olay === olay && (!yerFn || yerFn(r.yer))), (r) => r.n);
  const tur = (gl) => ({ odullu: say(gl, "odullu_basladi"), odulluTamam: say(gl, "odullu_tamam"), gecis: say(gl, "gecis_gosterildi"), bant: say(gl, "banner_gosterim") });
  const ozet = (gl) => {
    const og = aktifGun(gl), t = tur(gl), top = t.odullu + t.gecis + t.bant;
    const bas = (k) => (og ? yuv(t[k] / og, 2) : null);
    return { oyuncuGun: og, ...t, toplam: top, kisiBasiGun: og ? yuv(top / og, 2) : null, gunde: { odullu: bas("odullu"), gecis: bas("gecis"), bant: bas("bant") } };
  };
  const doluluk = (gl) => {
    const yuk = say(gl, "reklam_yuklendi", (y) => !/^(yol|kilit)/.test(y)),      // PANO TAM 7: yol… / kilit… teşhis kaydıdır, yüklenen reklam değil
      nofill = say(gl, "reklam_hata", (y) => /_nofill$/.test(y)), hataN = say(gl, "reklam_hata", (y) => !/_nofill$/.test(y));
    const istek = yuk + nofill + hataN;
    return { kilit: { cikti: say(gl, "reklam_yuklendi", (y) => y === "kilitCikti"), acildi: say(gl, "reklam_yuklendi", (y) => y === "kilitAcildi") }, istek, yuklendi: yuk, uygunYok: nofill, hata: hataN, olmadiYuzde: istek ? yuv((100 * (nofill + hataN)) / istek, 1) : null };
  };
  const olcumDisi = (k) => ar.gunler.filter((g) => g < A.olcumBas[k]);
  const kg = kiyasGunleri(ar, h.bugun);
  return { cur: ozet(ar.gunler), onc: ozet(ar.onceki.gunler), kiyas: kg && { cur: ozet(kg.cur), onc: ozet(kg.onc), gun: kg.cur.length, haric: kg.haric }, doluluk: doluluk(ar.gunler), oncekiDoluluk: doluluk(ar.onceki.gunler),
    olcumBas: A.olcumBas, olcumDisi: { bant: olcumDisi("bant"), yukleme: olcumDisi("yukleme"), gecis: olcumDisi("gecis") },
    oncekiOlcumDisi: { bant: ar.onceki.gunler.filter((g) => g < A.olcumBas.bant), yukleme: ar.onceki.gunler.filter((g) => g < A.olcumBas.yukleme) } };
}

/* ───────── satın almalar ───────── */
// PANO TAM 5: satın alma ve adım sayaçları 17.12.2026'da canlıya çıktı; aralık o günü kapsıyorsa "0" gerçek sıfırdır
export const SATIN_SAYAC_BAS = "2026-12-08";      // JETFOLD: iap sayacı
export const JF_SATIN_ADIM = true;      // JETFOLD: adım sayaçları 26 Ara'dan beri köprüden gelir (vazgeçme ve hata 1.0.73+)
const SATIN_ADIM = { magaza_acildi: "magaza", urun_bakildi: "bakildi", satin_basla: "basladi", satin_iptal: "iptal", satin_bekliyor: "bekliyor", satin_hata: "hata", satin_bitti: "bitti" };
function satinHesap(h, ar, para) {
  const olcer = ar.bit >= SATIN_SAYAC_BAS, adim = { magaza: 0, bakildi: 0, basladi: 0, iptal: 0, bekliyor: 0, hata: 0, bitti: 0 };
  for (const r of h.reklamGun || []) if (SATIN_ADIM[r.olay] && ar.gunler.includes(r.gun)) adim[SATIN_ADIM[r.olay]] += Number(r.n) || 0;
  const s = (gl) => (h.satin || []).filter((r) => gl.includes(r.gun));
  const cur = s(ar.gunler), onc = s(ar.onceki.gunler);
  // PANO KAPANIS 1 (P17): ürün × mağaza tek satır; ad mağaza öneki olmadan. Tutar ele geçen (TL). Anlık kayıttan okunan günün raporu ikinci kez eklenmez.
  const yk = para.gelir.magaza.yaklasik || { urunler: [], gunler: { ios: [], android: [] } }, urun = new Map();
  const ekle = (u, magaza, adet, tl, yaklasik) => { const a = urunKisa(u) + "|" + magaza, v = urun.get(a) || { urun: urunKisa(u), magaza, adet: 0, tl: 0, yaklasik: false }; v.adet += Number(adet) || 0; v.tl += Number(tl) || 0; if (yaklasik) v.yaklasik = true; urun.set(a, v); };
  for (const x of h.gelir || []) if (x.kaynak === "asc" && x.tur !== "indirme" && ar.gunler.includes(x.gun) && !yk.gunler.ios.includes(x.gun)) ekle(x.birim, "App Store", x.adet, tlYap(x.pay, x.pay_para, para.kur));
  for (const x of playNet(h.play, para.kur)) if (ar.gunler.includes(x.gun) && !yk.gunler.android.includes(x.gun)) ekle(x.urun, "Google Play", x.adet, x.tl);
  for (const x of yk.urunler || []) ekle(x.urun, x.magaza, x.adet, x.tl, true);
  const teklif = (gl) => { const o = { goruldu: 0, kabul: 0, ret: 0 }; for (const r of (h.teklif || []).filter((r) => gl.includes(r.gun))) o[r.olay.replace("reklamsiz_teklif_", "")] += Number(r.n) || 0; return o; };
  return {
    sayac: { olculuyor: olcer || (h.satin || []).length > 0, adet: topla(cur, (r) => r.n), oncekiAdet: topla(onc, (r) => r.n),
      urunler: [...cur.reduce((m, r) => m.set(r.urun, (m.get(r.urun) || 0) + Number(r.n)), new Map())].map(([urun, adet]) => ({ urun, adet })).sort((a, b) => b.adet - a.adet) },
    adimlar: (olcer && JF_SATIN_ADIM) ? { olculuyor: true, bas: SATIN_SAYAC_BAS, ...adim } : { olculuyor: false, not: "henüz ölçülmüyor" },
    teklif: teklif(ar.gunler), oncekiTeklif: teklif(ar.onceki.gunler),
    urunler: [...urun.values()].map((x) => ({ ...x, tl: yuv(x.tl) })).sort((a, b) => b.tl - a.tl)
  };
}

/* ───────── ülkeler ve cihazlar ───────── */
function ulkeHesap(h, ar, oy, A = EKRAN) {
  const ulke = new Map((h.kohort || []).map((r) => [r.id, r.ulke ? ulkeKodu(r.ulke) : null]));
  const say = (gl) => { const m = new Map(); let n = 0; for (const [id, g] of oy._kayit) { if (!gl.includes(g)) continue; n++; const u = ulke.get(id) || "?"; m.set(u, (m.get(u) || 0) + 1); } return { n, m }; };
  const c = say(ar.gunler), o = say(ar.onceki.gunler);
  const sirali = [...c.m.entries()].filter(([u]) => u !== "?").sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const ust = sirali.slice(0, A.ulkeEnCok).map(([u, n]) => ({ ulke: u, ad: ulkeAd(u), n, yuzde: c.n ? yuv((100 * n) / c.n, 1) : null, onceki: o.m.get(u) || 0 }));
  const diger = topla(sirali.slice(A.ulkeEnCok), (x) => x[1]);
  // dönemde oynayanlar (oynama kaydı gelen) ve cihazları: o dönemdeki reklam sayacından en son derleme; yoksa kayıt platformu (sürüm bilinmiyor)
  const cihazDonem = (gl) => {
    const m = new Map();
    for (const r of (h.reklamKisi || []).filter((r) => gl.includes(r.gun))) { const e = m.get(r.id); if (!e || r.gun > e.gun || (r.gun === e.gun && r.derleme > e.derleme)) m.set(r.id, { gun: r.gun, platform: r.platform, derleme: Number(r.derleme) || 0 }); }
    return m;
  };
  const yedek = new Map((h.cihaz || []).map((x) => [x.id, x]));
  const platform = (gl) => {
    const ids = new Set((h.aktif || []).filter((r) => gl.includes(r.gun)).map((r) => r.id)), cd = cihazDonem(gl), p = { ios: 0, android: 0, web: 0, bilinmiyor: 0 }, s = new Map();
    // son oynadığı günün paket etiketleri (dönem içinde)
    const pk = new Map(); for (const r of (h.paketKisi || [])) { if (!gl.includes(r.gun)) continue; const e = pk.get(r.id); if (!e || r.gun > e.gun) pk.set(r.id, { gun: r.gun, et: [r.surum] }); else if (r.gun === e.gun && !e.et.includes(r.surum)) e.et.push(r.surum); }
    for (const r of (h.reklamPaket || [])) { if (!gl.includes(r.gun)) continue; const e = pk.get(r.id); if (!e || r.gun >= e.gun) pk.set(r.id, { gun: r.gun, et: [r.surum] }); }      // PANO PAKET ETİKET 2: reklam paketi daha yeni (ya da aynı gün) → o
    const ph = new Map();
    for (const id of ids) {
      const c = cd.get(id) || yedek.get(id) || null, pl = c && p[c.platform] !== undefined ? c.platform : "bilinmiyor"; p[pl]++;
      const sur = c && cd.get(id) && c.derleme > 0 ? magazaSurumu(c.platform, c.derleme) : null, ad = sur || "bilinmiyor";
      s.set(ad, (s.get(ad) || 0) + 1);
      const et = pk.has(id) ? pk.get(id).et.sort() : [], a = [ad, c ? c.platform : "", c ? c.derleme || 0 : 0, et.join("\u0001")].join("|");
      const v = ph.get(a) || { surum: ad, etiketler: et, platform: c ? c.platform : null, derleme: c ? c.derleme || 0 : 0, n: 0 }; v.n++; ph.set(a, v);
    }
    return { oynayan: ids.size, platform: p, paketHam: [...ph.values()], surum: [...s.entries()].map(([surum, n]) => ({ surum, n, yuzde: ids.size ? yuv((100 * n) / ids.size, 1) : null })).sort((a, b) => (a.surum === "bilinmiyor") - (b.surum === "bilinmiyor") || b.n - a.n) };
  };
  const pc = platform(ar.gunler), po = platform(ar.onceki.gunler);
  const surumSira = (x) => x.split(".").map((n) => Number(n) || 0).reduce((a, n) => a * 1000 + n, 0);
  const bilinen = pc.surum.filter((x) => /^\d+(\.\d+)*$/.test(x.surum));
  const guncel = bilinen.length ? bilinen.slice().sort((a, b) => surumSira(b.surum) - surumSira(a.surum))[0].surum : null;
  const guncelPay = (p) => { const b = p.surum.filter((x) => x.surum !== "bilinmiyor"), n = topla(b, (x) => x.n), g = (b.find((x) => x.surum === guncel) || { n: 0 }).n; return { yuzde: n ? yuv((100 * g) / n, 1) : null, n: g, bilinen: n }; };
  return { yeni: { toplam: c.n, ulkeler: ust, diger, bilinmiyor: c.m.get("?") || 0, oncekiToplam: o.n }, cihaz: { ...pc, onceki: { oynayan: po.oynayan, platform: po.platform } },
    surum: { guncel, pay: guncelPay(pc), oncekiPay: guncelPay(po) } };
}

/* ───────── uyarılar ───────── */
function uyarilar(s, sadeDonem, A = EKRAN) {
  const l = [], kg = (g) => g.slice(8, 10) + "." + g.slice(5, 7);
  for (const u of sadeDonem.uyarilar || []) if (!/ertesi gün/i.test(u.yazi)) l.push({ renk: u.renk, yazi: u.yazi, tur: "sistem" });
  for (const k of s.kampanya.liste) if (k.harcamaYokGun >= A.harcamaYokGun) l.push({ renk: "sari", tur: "kampanya", yazi: k.kanalAd + " · " + (k.yer || k.ad) + (k.platform ? " (" + k.platform + ")" : "") + ": " + k.harcamaYokGun + " gündür hiç harcama yok." });
  const b = s.bolum.enCokKayip;
  if (b && !b.erken && b.oran >= A.kayipUyari) l.push({ renk: "kirmizi", tur: "bolum", yazi: b.bolum + ". bölümde " + b.birakti + " oyuncu oyunu bıraktı, en az bir gündür oynamıyor (%" + String(b.oran).replace(".", ",") + ")" + (b.onceki && b.onceki.karar >= A.bolumEnAz ? "; önceki dönemde %" + String(b.onceki.oran).replace(".", ",") : "") + "." });
  const e = s.oyuncu.ertesi;
  if (e.yuzde !== null && e.kohort >= A.donusEnAz && e.yuzde < 20) l.push({ renk: "sari", tur: "donus", yazi: "Yeni oyunculardan ertesi gün dönen yalnız %" + String(e.yuzde).replace(".", ",") + " (" + e.donen + " / " + e.kohort + (e.gunler ? "; ilk oyun günü " + kg(e.gunler[0]) + (e.gunler[1] !== e.gunler[0] ? "–" + kg(e.gunler[1]) : "") : "") + "; bitmiş günler)." });
  const sira = { kirmizi: 0, sari: 1, gri: 2 };
  return l.sort((a, b) => (sira[a.renk] ?? 3) - (sira[b.renk] ?? 3));
}

/* ───────── aktif oyuncular (PANO AKTİF OYUNCU 1) ─────────
   Aralıkta TEKİL kişi (aynı kişi bir kez). Kaynaklar günlük özetteki gün başına kimlik listeleri (oy1 oynama, rk1 reklam sayacı) + kayıt; bugün canlı.
   giren  = oyunu açtığı bilinen: o gün oynama kaydı VEYA reklam sayacı olayı (ilk açılıştaki ad ekranı, reklam yükleme, oturum_basla …) VEYA kayıt.
            Oyunu açıp hiçbir olay göndermeyen (ör. reklamsız, eski paket) sayılmaz: alt sınır.
   oynayan = en az bir bölüm denemesi (bütün modlar); gecen = normal modda en az bir bölüm kazanan. */
export const AKTIF_TANIM = { giren: "Oyunu açan: o gün bölüm oynayan, reklam sayacı olayı gönderen (açılıştaki ad ekranı, reklam yükleme, oturum) ya da kayıt olan. Hiç olay göndermeden kapatan sayılmaz; alt sınır.",
  oynayan: "En az bir bölüm deneyen (bütün modlar).", gecen: "Normal modda en az bir bölüm geçen.", tekil: "Aralıkta aynı kişi bir kez sayılır." };
async function reklamPaketKisi(db, aktif, hi) {
  const ids = [...new Set((aktif || []).map((r) => r.id))];
  return ids.length ? [...(await reklamPaketleri(db, ids, hi)).entries()].map(([id, v]) => ({ id, gun: v.gun, surum: v.etiket })) : [];
}
function aktifHesap(h, ar) {
  const kayit = (h.kohort || []).map((r) => [r.id, gunTr(Number(r.zaman))]);
  const say = (gl) => {
    const G = new Set(gl), giren = new Set(), oyn = new Set(), gec = new Set();
    for (const r of h.aktif || []) if (G.has(r.gun) && Number(r.n) > 0) { oyn.add(r.id); giren.add(r.id); }
    for (const r of h.reklamKisi || []) if (G.has(r.gun)) giren.add(r.id);
    for (const [id, g] of kayit) if (G.has(g)) giren.add(id);
    for (const r of h.gecenKisi || []) if (G.has(r.gun)) { gec.add(r.id); giren.add(r.id); oyn.add(r.id); }
    return { giren: giren.size, oynayan: oyn.size, gecen: gec.size };
  };
  const kg = kiyasGunleri(ar, h.bugun);
  return { ...say(ar.gunler), onceki: say(ar.onceki.gunler), kiyas: kg && { cur: say(kg.cur), onc: say(kg.onc), gun: kg.cur.length, haric: kg.haric }, tanim: AKTIF_TANIM };
}

/* ───────── hepsi (saf; test edilir) ───────── */
export function ekranHesapla(h, ar, { kur = SADE.kur, simdi = Date.now(), hedef = EKRAN.kurulumHedefTl, bolumSayisi = 799 } = {}) {
  const kp = kapsamlar(h, simdi);
  const gs = gunlukSade(h, [...ar.onceki.gunler, ...ar.gunler], kur, simdi);
  const para = { kur, ...paraHesap(h, ar, gs, kp, kur, hedef) };
  const oyuncu = oyuncuHesap(h, ar, gs, kp);
  oyuncu.aktif = aktifHesap(h, ar);
  const s = { para, kampanya: para.kampanya, oyuncu };
  s.bolum = bolumHesap(h, ar, oyuncu, bolumSayisi);
  s.reklam = { ...reklamHesap(h, ar), admob: para.gelir.admob };
  s.satin = { ...satinHesap(h, ar, para), magaza: para.gelir.magaza, appStore: para.gelir.appStore, play: para.gelir.play };
  s.ulke = ulkeHesap(h, ar, oyuncu);
  // genel: dönemin sade özetinden yalnız uyarılar (rapor alınamıyor, Play gecikmesi, olağan dışı AdMob, oynama oranı)
  const sd = sadeHesapla(h, { tur: ar.tur, baslangic: ar.bas, bitis: ar.bit, gunSayisi: ar.n, gunler: ar.gunler }, { kur, simdi, grafik: null });
  const sdo = sadeHesapla(h, { tur: ar.tur, baslangic: ar.onceki.bas, bitis: ar.onceki.bit, gunSayisi: ar.n, gunler: ar.onceki.gunler }, { kur, simdi, grafik: null });
  s.uyarilar = uyarilar(s, sd);
  const sOnc = { kampanya: { liste: [] }, bolum: { enCokKayip: null }, oyuncu: { ertesi: oyuncu.oncekiErtesi } };
  s.oncekiUyariSayisi = uyarilar(sOnc, sdo).length;
  s.oyuncu.maliyet = { tl: oyuncu.yeni.toplam && para.gider.deger ? yuv(para.gider.deger / oyuncu.yeni.toplam) : null,
    oncekiTl: oyuncu.yeni.onceki.toplam && para.gider.onceki ? yuv(para.gider.onceki / oyuncu.yeni.onceki.toplam) : null };
  delete oyuncu._kayit; delete oyuncu._gunler; delete para.kampanya;
  return { ok: true, aralik: { tur: ar.tur, bas: ar.bas, bit: ar.bit, n: ar.n, bugunDahil: ar.bugunDahil }, onceki: { bas: ar.onceki.bas, bit: ar.onceki.bit, n: ar.onceki.n },
    bugun: h.bugun, saatDilimi: "Türkiye (UTC+3)", ...s };
}

const AN_ADAY_SQL = ARA_ADAY_SQL.replace(" WHERE " + OYNADI_SQL, "");      // 1. bölüm şartı olmadan

/* ───────── canlı şerit ───────── */
export async function canliSerit(db, simdi, bolumSayisi) {
  const yakin = simdi - 10 * 60000, saat = simdi - 300 * 60000, bugun = gunTr(simdi);
  const say = (await oku(db, CANLI_SAY_SQL, yakin, saat, simdi + 60000))[0] || { yakin: 0, saat: 0 };
  const l = await anListe(db, simdi, OYNADI_SQL);      // CANLI AN 1: oyunun 30 sn'lik işareti; göndermeyen eski pakette son 10 dk tahmini
  const c = await cihazlar(db, l.map((r) => r.id)), p = { ios: 0, android: 0, web: 0, bilinmiyor: 0 }, bolum = {};
  for (const r of l) { const x = c.get(r.id); p[x && p[x.platform] !== undefined ? x.platform : "bilinmiyor"]++; const b = Math.min(Number(r.ileri) || 1, bolumSayisi + 1); bolum[b] = (bolum[b] || 0) + 1; }
  // PANO REKLAM GETİRİ 1 EK 4: "bugün yeni oyuncu" burada OKUNMAZ; ekranIsle toplam kayıtlı oyuncuyla AYNI saklanan değerden (tk) ekler (tek tanım: sıralamaya katılan).
  return { ok: true, zaman: simdi, bugun, yakinDk: 10, simdiOyunda: l.length, sonSaat: Number(say.saat) || 0, platform: p, bolum,
    harfler: l.slice(0, 3).map((r) => String(r.ad || "?").trim().slice(0, 1).toLocaleUpperCase("tr") || "?"), 
    anlam: "Oyunu şu an açık olan oyuncu (oyun 30 saniyede bir işaret gönderir); işaret göndermeyen eski sürümde son 10 dakikada yeni bölüme geçen." };
}

/* ───────── oyuncu kartları + gün gün sayılar ───────── */
export const KART_GUN_SQL = "SELECT x.value AS id, json_extract(j.value, '$[1]') AS g, COUNT(*) AS n, COUNT(DISTINCT CASE WHEN json_extract(j.value, '$[3]') = 'normal' AND json_extract(j.value, '$[4]') = 'kazandi' THEN json_extract(j.value, '$[2]') END) AS k"
  + " FROM json_each(?) x CROSS JOIN oynama_paket p ON p.id = x.value CROSS JOIN json_each(p.veri) j GROUP BY x.value, g"
  + " UNION ALL SELECT x.value, o.gun, COUNT(*), COUNT(DISTINCT CASE WHEN o.mod = 'normal' AND o.sonuc = 'kazandi' THEN o.bolum END) FROM json_each(?) x CROSS JOIN oynama o ON o.id = x.value GROUP BY x.value, o.gun";
export const KART_REKLAM_SQL = "SELECT x.value AS id, r.gun AS g, SUM(CASE WHEN r.olay = 'gecis_gosterildi' THEN r.say ELSE 0 END) AS gc,"
  + " SUM(CASE WHEN r.olay = 'odullu_tamam' THEN r.say ELSE 0 END) AS o, SUM(CASE WHEN r.olay = 'banner_gosterim' THEN r.say ELSE 0 END) AS bt"
  + " FROM json_each(?) x CROSS JOIN reklam_sayac r ON r.id = x.value WHERE r.olay IN ('gecis_gosterildi', 'odullu_tamam', 'banner_gosterim') GROUP BY x.value, r.gun";
export const KART_SATIN_SQL = "SELECT x.value AS id, s.gun AS g, s.urun AS u, s.platform AS p, u.ulke AS ulke, SUM(s.say) AS n FROM json_each(?) x CROSS JOIN satin_sayac s ON s.id = x.value LEFT JOIN oyuncu_ulke u ON u.id = x.value GROUP BY x.value, s.gun, s.urun, s.platform";
// PANO GETİRİ DÜZELT 3 EK 2: kazanç sıralaması. Reklam TL: AdMob dağıtımı (pano_gelir_oyuncu, id dizini); dağıtımı gelmemiş günlerde oyunun ölçümü
//   (reklam_gelir kesinlik 3, id dizini; USD → TL). Satın alma TL: adet × ortalama net fiyat (getiri.mjs, 10 dk bellekte).
export const KART_GELIR_SQL = "SELECT x.value AS id, p.gun AS g, SUM(p.tutar_micro) AS m FROM json_each(?) x CROSS JOIN pano_gelir_oyuncu p ON p.id = x.value WHERE p.para = 'TRY' GROUP BY x.value, p.gun";
export const KART_OLCUM_SQL = "SELECT x.value AS id, r.gun AS g, r.para AS para, SUM(r.micro_toplam) AS m FROM json_each(?) x CROSS JOIN reklam_gelir r ON r.id = x.value WHERE r.kesinlik = 3 GROUP BY x.value, r.gun, r.para";
// gün → [oynadığı deneme, geçtiği bölüm (normal modda kazanma), gördüğü geçiş, sonuna kadar izlediği ödüllü, satın alma, gördüğü bant, reklam TL, satın alma TL]
export async function kartGunleri(db, idler, ox = null, P = null) {
  const m = new Map(), al = (id, g) => { let x = m.get(id); if (!x) m.set(id, x = {}); return x[g] || (x[g] = [0, 0, 0, 0, 0, 0, 0, 0]); };
  const sonDag = P ? (((await oku(db, "SELECT MAX(gun) AS g FROM pano_gelir_oyuncu"))[0] || {}).g || null) : null;
  if (ox) for (const [id, a] of await oyuncuGunleri(db, idler, ox)) for (const [g, e] of a) { const x = al(id, g); x[0] += e.n; x[1] += e.kn; }      // PANO D1 AZALT 1: günlük özetten
  for (const d of parcala(idler, 400)) {
    const j = JSON.stringify(d);
    if (!ox) for (const r of await oku(db, KART_GUN_SQL, j, j)) if (r.g) { const e = al(r.id, r.g); e[0] += Number(r.n) || 0; e[1] += Number(r.k) || 0; }
    for (const r of await oku(db, KART_REKLAM_SQL, j)) if (r.g) { const e = al(r.id, r.g); e[2] += Number(r.gc) || 0; e[3] += Number(r.o) || 0; e[5] += Number(r.bt) || 0; }
    for (const [id, a] of await gosterimler(db, d)) for (const [g, x] of a) { const e = al(id, g); e[2] = Math.max(e[2], x.gecis_gosterildi || 0); e[3] = Math.max(e[3], x.odullu_basladi || 0); e[5] = Math.max(e[5], x.banner_gosterim || 0); }      // REKLAM SAYIM 1
    for (const r of await oku(db, KART_SATIN_SQL, j)) if (r.g) { const e = al(r.id, r.g), n = Number(r.n) || 0; e[4] += n; const t = P ? netTl(r.u, r.ulke, P.kur, r.p) : null; if (t !== null) e[7] += n * t; }      // P7: oyuncunun kendi ülkesi ve mağazasıyla
    if (!P) continue;
    for (const r of await oku(db, KART_GELIR_SQL, j)) if (r.g) al(r.id, r.g)[6] += (Number(r.m) || 0) / 1e6;
    const son = new Map();      // BUGÜN GELİR 1: bugün oyuncu dağıtımdan SONRA reklam görmüş olabilir → dağıtım payı ile oyunun ölçümünden büyük olanı
    for (const r of await oku(db, KART_OLCUM_SQL, j)) { const bg = r.g === P.bugun; if (!r.g || (sonDag && r.g <= sonDag && !bg)) continue; const t = olcumTl(r.para, Number(r.m) || 0, P.kur); if (t === null) continue; if (bg) son.set(r.id, (son.get(r.id) || 0) + t); else al(r.id, r.g)[6] += t; }
    for (const [id, t] of son) { const e = al(id, P.bugun); e[6] = Math.max(e[6], t); }
  }
  if (P) for (const x of m.values()) for (const e of Object.values(x)) { e[6] = Math.round(e[6] * 1e4) / 1e4; e[7] = Math.round(e[7] * 100) / 100; }
  return m;
}
export const TABLO_ADAY_SQL = "SELECT s.id AS id, k.zaman AS zaman, k.kod AS kod, s.ad AS ad, s.bolum AS bolum, s.yildiz AS yildiz, s.bz AS bz FROM (SELECT id FROM skor WHERE bz >= ? AND bz < ? UNION SELECT id FROM sira_kod WHERE zaman >= ? AND zaman < ? UNION SELECT id FROM oynama_paket WHERE gun >= ? AND gun <= ?) x"
  + " JOIN skor s ON s.id = x.id LEFT JOIN sira_kod k ON k.id = s.id WHERE " + OYNADI_SQL + " ORDER BY s.bz DESC LIMIT ?";
export async function oyuncuKartlari(db, s, X) {
  const liste = String(s.liste || ""), simdi = X.simdi, bugun = gunTr(simdi);
  let adaylar = [], ek = {}, anlar = null;
  if (liste === "canli") {
    const saat = simdi - 300 * 60000, yakin = simdi - 10 * 60000;
    const say = (await oku(db, CANLI_SAY_SQL, yakin, saat, simdi + 60000))[0] || { yakin: 0, saat: 0 };
    adaylar = await oku(db, CANLI_ADAY_SQL, saat, simdi + 60000, 60);
    anlar = await simdiOynayan(db, simdi, OYNADI_SQL); const var_ = new Set(adaylar.map((r) => r.id)), eksik = [...anlar.keys()].filter((id) => !var_.has(id));
    if (eksik.length) adaylar = [...await oku(db, AN_ADAY_SQL, JSON.stringify(eksik), 400), ...adaylar];      // oyunda olan herkesin kartı (1. bölümü henüz geçmemiş olsa da): sayı = kart
    ek = { simdiOyunda: anlar.size, sonSaat: Number(say.saat) || 0, saatDk: 300, yakinDk: 10 };
  } else if (liste === "kayit") {
    const ar = ekranAralik(s.bas || s.bit ? s : { aralik: s.aralik || "7" }, bugun); if (ar.hata) return ar.hata;
    adaylar = await oku(db, KAYIT_ADAY_SQL, trBas(ar.bas), trBas(gunEkle(ar.bit, 1)), EKRAN.kayitEnCok + 1);
    const kesildi = adaylar.length > EKRAN.kayitEnCok; if (kesildi) adaylar.length = EKRAN.kayitEnCok;
    ek = { bas: ar.bas, bit: ar.bit, kesildi, sinir: EKRAN.kayitEnCok };
  } else if (liste === "tablo") {      // PANO LİSTE 1: aralıkta oynayan ya da kaydolan herkes (liste görünümü; sıralama tarayıcıda)
    const ar = ekranAralik(s.bas || s.bit ? s : { aralik: s.aralik || "bugun" }, bugun); if (ar.hata) return ar.hata;
    const lo = trBas(ar.bas), hi = trBas(gunEkle(ar.bit, 1));
    adaylar = await oku(db, TABLO_ADAY_SQL, lo, hi, lo, hi, ar.bas, ar.bit, EKRAN.tabloEnCok + 1);
    const kesildi = adaylar.length > EKRAN.tabloEnCok; if (kesildi) adaylar.length = EKRAN.tabloEnCok;
    if (ar.bugunDahil) { anlar = await simdiOynayan(db, simdi, OYNADI_SQL); const var_ = new Set(adaylar.map((r) => r.id)), eksik = [...anlar.keys()].filter((id) => !var_.has(id)); if (eksik.length) adaylar = [...await oku(db, AN_ADAY_SQL, JSON.stringify(eksik), 400), ...adaylar]; }
    ek = { bas: ar.bas, bit: ar.bit, kesildi, sinir: EKRAN.tabloEnCok };
  } else if (liste === "takip") {      // PANO TAKİP 1: yıldızlanan oyuncular (son yıldızlanan üstte; 1. bölümü geçmemiş olsa da)
    const idler = await takipler(db); adaylar = idler.length ? await oku(db, AN_ADAY_SQL, JSON.stringify(idler), 200) : [];
    anlar = await simdiOynayan(db, simdi, OYNADI_SQL);
  } else if (liste === "tek") {      // PANO KAPANIS 1 (P22): oyuncu ayrıntısı açılınca yalnız o oyuncunun kartı (eskiden 30 günün bütün listesi okunuyordu)
    const id = X.coz ? await X.coz(String(s.k || "")) : null; if (!id) return hata(400, "k", "Oyuncu anahtarı geçersiz.");
    adaylar = await oku(db, AN_ADAY_SQL, JSON.stringify([id]), 1); anlar = await simdiOynayan(db, simdi, OYNADI_SQL);
  } else if (liste === "ara") {
    const a = String(s.ara || "").trim(); if ([...a].length > 40) return hata(400, "ara", "Arama çok uzun.");
    if ([...a].length < 2 && !/^#?\d{1,4}$/.test(a)) return hata(400, "ara", "En az 2 harf yaz.");
    const kod = a.replace(/^#/, ""); let idler = [];
    if (/^[1-9]\d{3}$/.test(kod)) idler = (await oku(db, "SELECT id FROM sira_kod WHERE kod = ? LIMIT 20", Number(kod))).map((r) => r.id);
    const n = adAnahtar(a), an = araAnahtar(a);
    if (n) idler.push(...(await oku(db, "SELECT id FROM sira_kod WHERE adn >= ? AND adn < ? ORDER BY adn LIMIT 20", n, n + "\u{10FFFF}")).map((r) => r.id));
    if (an) idler.push(...(await oku(db, "SELECT id FROM sira_ara WHERE ara >= ? AND ara < ? ORDER BY ara LIMIT 20", an, an + "\u{10FFFF}")).map((r) => r.id));
    idler = [...new Set(idler)].slice(0, 20);
    adaylar = idler.length ? await oku(db, ARA_ADAY_SQL, JSON.stringify(idler), 20) : [];
    ek = { ara: a };
    /* ARAMA 2 (19.12, Onur): boş sonuçta NEDENİ söyle — kod hiç yok / oyuncu var ama 1. bölümü geçmemiş */
    if (!adaylar.length) ek.araNeden = idler.length ? "oynamadi" : /^\d{4}$/.test(kod) ? "kodYok" : "adYok";
  } else return hata(400, "liste", "liste: canli | kayit | tablo | takip | tek | ara");
  const kartlar = await kartlariKur(db, adaylar, X);
  const gunler = await kartGunleri(db, adaylar.map((r) => r.id), X.ox || null, { bugun, kur: X.kur });
  const kimlik = adaylar.map((r) => r.id);      // kartlariKur aynı sırayı korur
  const tel = await telefonlar(db, kimlik); for (let i = 0; i < kartlar.length; i++) kartlar[i].telefon = tel.has(kimlik[i]) ? tel.get(kimlik[i]).ad : null;
  const alt = await altinlar(db, kimlik); for (let i = 0; i < kartlar.length; i++) kartlar[i].altin = alt.has(kimlik[i]) ? alt.get(kimlik[i]).altin : null;
  for (let i = 0; i < kartlar.length; i++) { kartlar[i].gun = gunler.get(kimlik[i]) || {}; if (anlar) { const a = anlar.get(kimlik[i]); kartlar[i].simdi = !!a; if (a) { kartlar[i].anZaman = a.an; kartlar[i].yer = a.yer; kartlar[i].oynadigi = a.kesin ? a.bolum : null; } } }
  return cevap(200, { ok: true, liste, bugun, zaman: simdi, bolumSayisi: X.bolumSayisi, ...ek, kartlar });
}

/* ───────── uç ───────── */
// X: { simdi, kur, hedef, bolumSayisi, opak, bilgi, sakla(anahtar, tazeSn, uret) }
// PANO D1 AZALT 1: canlı şerit (45 sn) ve oyuncu kartları (2 dk) da saklanır: korumada saklanan döner. Toplam kayıtlı oyuncu her yanıta canlı eklenir
//   (1 satır; korumada 'tk' saklanan değeri).
// PANO TAM 2: saklanan sonucun anahtarına kaynakların son başarılı çekim zamanı girer → yeni veri gelince eski sonuç gösterilmez (18.12: Google verisi gelmişken "bekleniyor" yazıyordu)
const DAMGA_SQL = ["SELECT basari AS z FROM pano_googleads_durum", "SELECT MAX(son_cekim) AS z FROM pano_meta_onbellek", "SELECT MAX(basari) AS z FROM tiktok_durum", "SELECT MAX(son_cekim) AS z FROM pano_gelir_meta", "SELECT MAX(son_cekim) AS z FROM pano_googleads_onbellek", "SELECT MAX(son_cekim) AS z FROM pano_play_meta WHERE kaynak IN ('sales', 'earnings', 'installs')"];
export async function kaynakDamga(db) {
  const l = await Promise.all(DAMGA_SQL.map(async (q) => { try { const r = (await db.prepare(q).all()).results[0]; return Number(r && r.z) || 0; } catch (e) { return 0; } }));
  return Math.max(...l).toString(36);
}
// HIRS 1: ilk açılış sayacı (kimliksiz) + oturum ve bildirime dokunma (reklam_sayac; 7 günden uzun aralıkta okunmaz: okuma yükü)
// HIRS 1 (Onur 18.12): hangi ürüne bakıldı. yer = "<nereden>_<ürün>" (mg mağaza, gc kazanma penceresi, tb top bitti, cb can bitti, vz son soru …); ürün bazında toplanır
export const URUN_BAKIS_SQL = "SELECT yer, olay, SUM(say) AS n, COUNT(DISTINCT id) AS k FROM reklam_sayac WHERE gun >= ? AND gun <= ? AND olay IN ('urun_bakildi', 'satin_basla', 'satin_iptal', 'satin_bitti') GROUP BY yer, olay";
const VZ_SQL = "SELECT yer, SUM(say) AS n FROM reklam_sayac WHERE gun >= ? AND gun <= ? AND olay = 'hirs' AND yer IN ('vz_soru', 'vz_al', 'vz_cikti', 'nd_soru', 'nd_pahali', 'nd_yontem', 'nd_bakti', 'uc_verildi', 'uc_kullandi', 'uc_teklif', 'kmb_yetmedi', 'ek_puan') GROUP BY yer";
export function urunBakis(satir, vz) {
  const m = new Map(), al = (u) => { if (!m.has(u)) m.set(u, { urun: u, bakildi: 0, basladi: 0, iptal: 0, bitti: 0, kaynak: {} }); return m.get(u); };
  for (const r of satir || []) { const i = String(r.yer).indexOf("_"); if (i < 1) continue; const kay = r.yer.slice(0, i), u = r.yer.slice(i + 1), x = al(kay === "kmb" ? "kumbara" : kay === "szn" ? "sezon" : u), n = Number(r.n) || 0;
    x[{ urun_bakildi: "bakildi", satin_basla: "basladi", satin_iptal: "iptal", satin_bitti: "bitti" }[r.olay]] += n; if (r.olay === "urun_bakildi") x.kaynak[kay] = (x.kaynak[kay] || 0) + n; }
  const v = (y) => Number(((vz || []).find((r) => r.yer === y) || {}).n) || 0;
  let son = 0; for (const r of satir || []) if (r.olay === "satin_bitti" && String(r.yer).startsWith("vz_")) son += Number(r.n) || 0;
  return { liste: [...m.values()].sort((a, b) => b.bakildi - a.bakildi || b.basladi - a.basladi), soru: { soruldu: v("vz_soru"), devam: v("vz_al"), cikti: v("vz_cikti"), aldi: son },
    neden: { soruldu: v("nd_soru"), pahali: v("nd_pahali"), yontem: v("nd_yontem"), bakti: v("nd_bakti") }, uclu: { verildi: v("uc_verildi"), kullandi: v("uc_kullandi"), teklif: v("uc_teklif") }, kumbaraHatirlat: v("kmb_yetmedi"), puanSoruldu: v("ek_puan") };      // SATIŞ 5 ÖNERİ 1 (13SURUM31)
}
/* NEDEN 1 (19.12, Onur): "Neden vazgeçtin?" sorusuna kim ne dedi (oyuncu + o gün vazgeçtiği ürünler). Soru oyuncuya bir kez sorulur. */
export const NEDEN_SQL = "SELECT r.id AS id, r.gun AS gun, MAX(CASE WHEN r.yer <> 'nd_soru' THEN r.yer END) AS cevap, s.ad AS ad, s.bolum AS bolum, k.kod AS kod,"
  + " (SELECT GROUP_CONCAT(DISTINCT i.yer) FROM reklam_sayac i WHERE i.id = r.id AND i.gun = r.gun AND i.olay = 'satin_iptal') AS urunler"
  + " FROM reklam_sayac r LEFT JOIN skor s ON s.id = r.id LEFT JOIN sira_kod k ON k.id = r.id WHERE r.gun >= ? AND r.gun <= ? AND r.olay = 'hirs' AND r.yer IN ('nd_soru', 'nd_pahali', 'nd_yontem', 'nd_bakti') GROUP BY r.id, r.gun ORDER BY r.gun DESC LIMIT 300";
async function nedenKisi(db, ar, opak) {
  const o = []; for (const r of await oku(db, NEDEN_SQL, ar.bas, ar.bit)) o.push({ k: await opak(r.id), ad: r.ad ?? null, kod: r.kod == null ? null : String(r.kod).padStart(4, "0"), bolum: r.bolum ?? null, gun: r.gun, cevap: r.cevap ? r.cevap.slice(3) : null, urunler: [...new Set(String(r.urunler || "").split(",").filter(Boolean).map((x) => x.replace(/^[a-z]+_/, "")))] });
  return o;
}
/* SATIN ALAN 1 (21.12, Onur): kim, neyi aldı; kim ödemede hata aldı. Deneme alımları (mağaza doğrulaması test = 1) girmez. Tutar yaklaşık: ülkenin liste fiyatı − vergi − mağaza payı. */
const KISI_EK = " LEFT JOIN skor s ON s.id = r.id LEFT JOIN sira_kod k ON k.id = r.id LEFT JOIN oyuncu_ulke u ON u.id = r.id";
export const ALAN_SQL = "SELECT r.id AS id, r.gun AS gun, r.urun AS urun, r.platform AS platform, SUM(r.say) AS n, s.ad AS ad, s.bolum AS bolum, k.kod AS kod, u.ulke AS ulke FROM satin_sayac r" + KISI_EK
  + " WHERE r.gun >= ? AND r.gun <= ? AND NOT EXISTS (SELECT 1 FROM satin_dogrulama d WHERE d.id = r.id AND d.test = 1 AND d.urun = 'com.ornek.jetfold.' || r.urun AND d.gun BETWEEN date(r.gun, '-1 day') AND date(r.gun, '+1 day')) GROUP BY r.id, r.gun, r.urun, r.platform ORDER BY r.gun DESC, r.id LIMIT 500";
export const HATA_SQL = "SELECT r.id AS id, r.gun AS gun, r.yer AS yer, r.platform AS platform, SUM(r.say) AS n, s.ad AS ad, s.bolum AS bolum, k.kod AS kod, u.ulke AS ulke,"
  + " (SELECT GROUP_CONCAT(DISTINCT h.yer) FROM reklam_sayac h WHERE h.gun = r.gun AND h.id = r.id AND h.olay = 'hirs' AND h.yer LIKE 'sh\\_%' ESCAPE '\\') AS neden,"
  + " (SELECT COUNT(*) FROM satin_sayac a WHERE a.id = r.id AND a.gun >= r.gun AND a.urun = SUBSTR(r.yer, INSTR(r.yer, '_') + 1)) AS aldi FROM reklam_sayac r" + KISI_EK
  + " WHERE r.gun >= ? AND r.gun <= ? AND r.olay = 'satin_hata' GROUP BY r.id, r.gun, r.yer, r.platform ORDER BY r.gun DESC, r.id LIMIT 300";
async function alanlarOku(db, ar, opak, kur) {
  const kisi = async (r) => ({ k: await opak(r.id), ad: r.ad ?? null, kod: r.kod == null ? null : String(r.kod).padStart(4, "0"), bolum: r.bolum ?? null, ulke: r.ulke ? ulkeKodu(r.ulke) : null, platform: r.platform, gun: r.gun, n: Number(r.n) || 0 });
  const a = [], b = [];
  for (const r of await oku(db, ALAN_SQL, ar.bas, ar.bit)) { const t = netTl(r.urun, r.ulke, kur, r.platform); a.push({ ...(await kisi(r)), urun: r.urun, tl: t === null ? null : yuv(t * (Number(r.n) || 0)) }); }
  for (const r of await oku(db, HATA_SQL, ar.bas, ar.bit)) b.push({ ...(await kisi(r)), urun: String(r.yer).replace(/^[a-z]+_/, ""), neden: String(r.neden || "").split(",").filter(Boolean).map((x) => x.slice(3)), aldi: Number(r.aldi) > 0 });
  return { alanlar: a, hatalar: b };
}
async function urunBakisOku(db, ar) { return !JF_SATIN_ADIM || ar.bit < SATIN_SAYAC_BAS ? null : urunBakis(await oku(db, URUN_BAKIS_SQL, ar.bas, ar.bit), await oku(db, VZ_SQL, ar.bas, ar.bit)); }
// AKTİF PENCERE 1 (21.12, Onur): bugün / dün / son 7 gün → giren, birden fazla giren, bir kez giren, bölüm oynamadan çıkan. 2 dk bellekte.
// Giriş sayısı: oturum_basla (18.12 akşamından beri); kaydı olmayan eski pakette o gün oynadıysa 1 giriş sayılır (alt sınır).
export function pencereHesap(gunler, oy, rkKisi, oturum, kayit) {      // oy: [{id,gun,n}] · rkKisi: [{id,gun}] · oturum: [{id,gun,n}] · kayit: [[id,gun]]
  const G = new Set(gunler), gun = new Map(), oyn = new Set(), koy = (id, g, n) => { if (!G.has(g)) return; let m = gun.get(id); if (!m) gun.set(id, m = new Map()); m.set(g, Math.max(m.get(g) || 0, n)); };
  for (const r of oy) { koy(r.id, r.gun, 1); if (G.has(r.gun) && Number(r.n) > 0) oyn.add(r.id); } for (const r of rkKisi) koy(r.id, r.gun, 1); for (const [id, g] of kayit) koy(id, g, 1); for (const r of oturum) koy(r.id, r.gun, Number(r.n) || 1);
  let cok = 0, tek = 0, bos = 0; for (const [id, m] of gun) { let n = 0; for (const x of m.values()) n += x; if (n > 1) cok++; else tek++; if (!oyn.has(id)) bos++; }
  return { giren: gun.size, cok, tek, bos };
}
let pencereBellek = null;
async function aktifPencere(db, bugun, X, simdi) {
  if (pencereBellek && pencereBellek.gun === bugun && simdi - pencereBellek.zaman < 120000) return pencereBellek.v;
  const lo = gunEkle(bugun, -6), gl = Array.from({ length: 7 }, (_, i) => gunEkle(lo, i));
  const [oy, rk, ot, ky] = await Promise.all([gunOzetleri(db, TUR_OY, lo, bugun, X), gunOzetleri(db, TUR_RK, lo, bugun, X), oku(db, "SELECT gun, id, SUM(say) AS n FROM reklam_sayac WHERE gun >= ? AND gun <= ? AND olay = 'oturum_basla' GROUP BY gun, id", lo, bugun), oku(db, "SELECT id, zaman FROM sira_kod WHERE zaman >= ?", trBas(lo))]);
  const oyS = aktifSatirlari(oy), rkS = []; for (const [g, v] of rk) for (const x of v.k || []) rkS.push({ id: x[0], gun: g });
  const kay = ky.map((r) => [r.id, gunTr(Number(r.zaman))]), h = (gunler) => pencereHesap(gunler, oyS, rkS, ot, kay);
  const v = { bugun: h([bugun]), dun: h([gunEkle(bugun, -1)]), hafta: h(gl) }; pencereBellek = { gun: bugun, zaman: simdi, v }; return v;
}
async function acilisEk(db, ar) {
  const a = await acilisOzet(db, ar.bas, ar.bit), r = ar.n <= 7 ? await oku(db, "SELECT olay AS o, SUM(say) AS n, COUNT(DISTINCT id) AS k FROM reklam_sayac WHERE gun >= ? AND gun <= ? AND olay IN ('oturum_basla', 'bildirim_dokunma') GROUP BY olay", ar.bas, ar.bit) : [];
  const al = (o) => { const x = r.find((y) => y.o === o); return x ? { say: Number(x.n) || 0, kisi: Number(x.k) || 0 } : null; };
  return { ilk: a && (a.acildi || a.kabul) ? a : null, oturum: al("oturum_basla"), bildirim: al("bildirim_dokunma") };
}
export async function ekranIsle(db, s, X) {
  const bugun = gunTr(X.simdi), parca = String(s.parca || "");
  const tk = async () => { if (!X.sakla) return toplamKayitli(db, X.simdi);
    const o = await X.sakla("tk|v2", EKRAN.toplamSn, async () => cevap(200, await toplamKayitli(db, X.simdi))); return o.durum === 200 ? { toplam: o.govde.toplam, bugun: o.govde.gun === bugun ? o.govde.bugun : 0, zaman: o.govde.hesaplandi } : null; };
  if (parca === "canli") { const u = async () => cevap(200, await canliSerit(db, X.simdi, X.bolumSayisi));
    const o = X.sakla ? await X.sakla("ec|" + bugun + "|" + X.bolumSayisi, EKRAN.canliSn, u) : await u();
    if (o.durum !== 200) return o; const t = await tk();
    return { ...o, govde: { ...o.govde, toplamKayitli: t, bugunYeni: t && t.toplam !== null ? t.bugun : null } }; }
  if (parca === "oyuncular") { const u = async () => { const o = await oyuncuKartlari(db, s, X); return o.durum === 200 ? { ...o, govde: { ...o.govde, toplamKayitli: await tk() } } : o; };
    return X.sakla && s.liste !== "takip" ? await X.sakla("eo2|" + [s.liste, s.aralik, s.bas, s.bit, s.ara, s.k].map((x) => String(x || "")).join("|") + "|" + bugun, s.liste === "canli" ? EKRAN.canliKartSn : s.liste === "tablo" ? EKRAN.tabloSn : EKRAN.kartSn, u) : u(); }
  if (parca === "an") { const u = async () => { const l = await anListe(db, X.simdi, OYNADI_SQL), o = []; for (const { id, ...x } of l) o.push({ k: await X.opak(id), ...x }); return cevap(200, { ok: true, zaman: X.simdi, simdiOyunda: o.length, kesin: o.filter((x) => x.kesin).length, liste: o }); };      // CANLI AN 1
    return X.sakla ? await X.sakla("an|1", EKRAN.anSn, u) : u(); }
  if (parca === "getiri") {      // PANO REKLAM GETİRİ 1: "Reklamdan gelenler" (kampanya harcaması aynı aralığın saklanan ekran yanıtından)
    const ar = ekranAralik(s, bugun); if (ar.hata) return ar.hata;
    const u = async () => { const e = await ekranIsle(db, { aralik: s.aralik, bas: s.bas, bit: s.bit }, X); if (e.durum !== 200) return e;
      return cevap(200, await getiriHesapla(db, ar, { simdi: X.simdi, kur: X.kur, ox: X.ox }, (e.govde.kampanya && e.govde.kampanya.liste) || [])); };
    return X.sakla ? await X.sakla("eg6|" + await kaynakDamga(db) + "|" + ar.bas + "|" + ar.bit + "|" + bugun + "|" + X.kur, GETIRI.saklaSn, u) : u();
  }
  if (parca === "kirilim") {      // PANO TAM 1: kampanya kartının içi (ülke ülke, video video)
    const ar = ekranAralik(s, bugun); if (ar.hata) return ar.hata;
    const u = async () => cevap(200, { ok: true, bas: ar.bas, bit: ar.bit, kampanya: await kampanyaKirilim(db, ar.bas, ar.bit) });
    return X.sakla ? await X.sakla("ek2|" + await kaynakDamga(db) + "|" + ar.bas + "|" + ar.bit + "|" + bugun, EKRAN.oyunTazeSn, u) : u();
  }
  if (parca) return hata(400, "parca", "parca: canli | oyuncular | getiri | kirilim");
  const ar = ekranAralik(s, bugun); if (ar.hata) return ar.hata;
  const uret = async () => { const g = ekranHesapla(await ekranHam(db, ar, bugun, X.ox || null), ar, { kur: X.kur, simdi: X.simdi, hedef: X.hedef, bolumSayisi: X.bolumSayisi }); g.oyuncu.aktif.ek = await acilisEk(db, ar); if (X.ox) { try { g.oyuncu.aktif.pencere = await aktifPencere(db, bugun, X.ox, X.simdi); } catch (e) { g.oyuncu.aktif.pencere = null; } } g.satin.bakis = await urunBakisOku(db, ar); if (g.satin.bakis && g.satin.bakis.neden.soruldu && X.opak) g.satin.bakis.neden.kisiler = await nedenKisi(db, ar, X.opak); if (X.opak && ar.bit >= SATIN_SAYAC_BAS) Object.assign(g.satin, await alanlarOku(db, ar, X.opak, X.kur)); return cevap(200, g); };
  const o = X.sakla ? await X.sakla("e11|" + await kaynakDamga(db) + "|" + ar.bas + "|" + ar.bit + "|" + bugun + "|" + X.kur + "|" + X.hedef, ar.bugunDahil ? EKRAN.oyunTazeSn : null, uret) : await uret();
  if (o.durum !== 200) return o;
  // PANO GETİRİ DÜZELT 3 EK: canlı paket dağılımı istekte (güncel paket değişince önbellek beklenmez); ham satırlar yanıttan çıkar
  const u = o.govde.ulke, c = u && u.cihaz ? u.cihaz : null, { paketHam, ...cs } = c || {};
  const ulke = c ? { ...u, cihaz: { ...cs, paket: paketDagilim(paketHam, X.bilgi || null) } } : u;
  return { ...o, govde: { ...o.govde, ulke, zaman: X.simdi, toplamKayitli: await tk(), kurBilgi: X.kurBilgi || null, magazaPuan: X.magazaPuan || null, magazaDurum: X.magazaDurum || null } };      // PANO KUR 1: sağ üstteki kurlar istekte eklenir
}
