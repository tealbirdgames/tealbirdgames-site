import { HUNI_SQL, huniOzet, OYNADI_SQL } from "./huni.mjs";
// JETFOLD — PANO (PANO GERÇEK 1). Onur'un panosu için YALNIZ OKUYAN uçlar. Ayrı dosya; lib/cekirdek.mjs ve öbür modüller DEĞİŞMEZ.
//
// SALT OKUNUR: bu dosyadaki bütün sorgular SELECT'tir. Tablo kurmaz, bakım yapmaz, sayaç yazmaz (test: test/pano_birim.mjs her sorguyu kaydeder).
// YETKİ: yeni ortam değişkeni PANO_ANAHTAR (gizli, ≥ 24 karakter). Tanımsızsa uçlar KAPALIDIR (503). YONETICI_ANAHTAR de kabul edilir.
//        PANO_ANAHTAR hiçbir yazan uçta geçmez (o uçlar yalnız YONETICI_ANAHTAR'a bakar). İkisi aynı yapılırsa pano uçları kapanır.
// GİZLİLİK: yanıtlarda iç oyuncu kimliği, anahtar karması, IP, kurtarma kodu, yedek içeriği YOKTUR. Oyuncu kartı için şifreli, opak "k" verilir.
//           Dil yoktur; saat yalnız KAYIT ANIDIR (sonKayit, yeni kayıtlar, ad değişikliği). PANO ÜLKE 1: ülke = Cloudflare ülke kodu (2 harf, lib/ulke.mjs; 26.11.2026'dan beri). Ad yalnız sıralamaya ad yazarak katılanlarda vardır.
// YÜK: hiçbir sorgu bütün oynama kayıtlarını taramaz. Gün aralığı dizinden (oynama_paket_gun, oynama_gun_sira), oyuncu geçmişi birincil anahtardan okunur.
//      Tek istisna: toplam oyuncu = oynama_oyuncu satır sayısı (oyuncu başına 1 küçük satır).
//
// GÜN TANIMI: kayıttaki "gun" oyuncunun CİHAZINDAKİ takvim günüdür (istemci yazar). Bir paketin satır günü = içindeki en yeni kayıt günü;
//   sunucu kaydı en çok 14 gün geriden ve 1 gün ileriden kabul ettiği için D gününün kayıtları satır günü [D, D+15] olan paketlerdedir.
// İLK GÜN: SAKLANAN kayıtlardaki ilk gün (varsayılan saklama 180 gün). Oyuncunun en küçük sıra numaralı 3 paketi (+ eski tablo satırları) okunur:
//   sıra numarası cihazda hep artar, kuyruk sırayla gider → ilk gün bu paketlerdedir.
import { OYNAMA, MODLAR, gunUtc, saklamaGunu } from "./oynama.mjs";
import { adAnahtar, araAnahtar } from "./siralama.mjs";
import { gelenlerIsle, GELENLER, GELENLER_YOLLARI, OLUSMA_SQL, SURUM_SQL } from "./gelenler.mjs";      // PANO GELENLER 1: "Bugün gelenler" (yalnız okur)
import { adlarIsle, adGecmisOyuncu, AD_PANO_YOLU } from "./adgecmis.mjs";      // PANO 2: isim değişiklikleri (yalnız okur)
import { reklamOku, REKLAM_PANO_YOLU } from "./appleads.mjs";
import { ulkeler, ulkeTek, ulkelerUcu, ULKE_BASLANGIC } from "./ulke.mjs";      // PANO ÜLKE 1: oyuncu ülkesi (yalnız okur)
import { satinIndeks, satinSuz, satinOyuncu, satinOzet } from "./satinoyun.mjs";
import { reklamOyunUcu, reklamOyuncuOzet, reklamGelirOyuncu, REKLAM_OYUN, REKLAM_OYUN_YOLU } from "./reklamoyun.mjs";
import { sakli, sakliYaz, damgala, anahtarKarma, SAKLA } from "./pano_sakla.mjs";      // PANO D1 1: sonuçlar D1'de saklanır (30 dk; "Yenile" 2 dk korumalı)
import { kullanimUcu } from "./d1kullanim.mjs";
import { cihazlar, surumEkle, surumKolon, surumDis, dagilim, reklamPaketleri, sonPaket } from "./surum_bilgi.mjs";
import { oyuncuSadeIsle, OYUNCU_SADE_YOLU, gunlukOzet, reklamGunluk, kayitAni } from "./oyuncu_sade.mjs";      // PANO SADE 1: sade Oyuncular ekranı (yalnız okur)
import { TAKIP_YOLU, takipYaz } from "./pano_takip.mjs";      // PANO TAKİP 1
import { telefonlar } from "./telefon.mjs";      // TELEFON 1
import { oyuncuIzi, altinlar } from "./oyuncu_iz.mjs";      // OYUNCU İZİ 1
import { oyuncuDetaylari, detayDis } from "./oyuncu_detay.mjs";      // PANO OYUNCU DETAY 1: teklif / satın alma / kayıt (platform, kaynak)      // PANO SÜRÜM 1: "Sürüm" kolonu (platform + mağaza sürümü + etiket)
import { SADE, SADE_YOLU, sadeAralik, sadeHam, sadeHesapla, gunTr as sadeGunTr } from "./sade.mjs";      // PANO SADE 1
import { EKRAN_YOLU, EKRAN, ekranIsle } from "./ekran.mjs";      // PANO TASARIM 3: yeni panonun veri ucu (yalnız okur)
import { paketDurumu } from "./paket_durum.mjs";
import { oyuncuGetiriTek } from "./getiri.mjs";      // PANO REKLAM GETİRİ 1
import { eksikEkle } from "./reklam_say.mjs";      // REKLAM SAYIM 1
import { gunOzetleri, cihazOzet, ilkGunDizini, ozetBaglam, TUR_OY, TUR_RK, bolumTekSatirlari, gunModSatirlari, oyuncuGruplari, kisiOzetGrup, reklamSatirlari, korumaBilgi } from "./pano_ozet.mjs";      // PANO D1 AZALT 1: günlük özet + %80 koruma      // PANO D1 1 EK: oyuncunun canlı paketi (güncel / eski / bilinmiyor)      // PANO D1 1: bugünkü veritabanı kullanımı (yaklaşık)      // REKLAM KAYDI 1: oyundaki reklamlar (yalnız okur)      // PANO GELENLER 1: Apple Ads günlük özeti (yalnız okur; çekimi yönetici ucu / günlük bakım yapar)

export const PANO = {
  anahtarEnAz: 24,
  gunGeri: 30,            // en eski seçilebilir gün: sunucu gününden bu kadar geri
  grafikGun: 14,
  bolumGun: 30,           // bölüm / zor bölüm / sürüm tabloları: son bu kadar gün
  boyut: 50,              // liste sayfası
  sonKayit: 20,           // "Son kaydolanlar" kartı
  sayfaEnCok: 200,
  siraOfsetEnCok: 2000,   // sıralamada sayfa ile en çok bu kadar aşağı inilir (ötesi için arama)
  araEnCok: 40,           // arama yazısı (karakter)
  zorEnAz: 10, zorSayi: 8,
  takilmaEnAz: 3,         // aynı bölümü bu kadar kez geçemeyen "takıldı"
  dilim: 800,             // tek sorguda en çok kimlik (JSON parametresi)
  bellekSn: 240,          // (PANO D1 1'den beri KULLANILMIYOR: örnek belleğinin yerini D1'de saklanan sonuç aldı, lib/pano_sakla.mjs)
  bellekBolumSn: 1500     // (PANO D1 1'den beri KULLANILMIYOR)
};
export const PANO_YOLLARI = ["/api/pano-ekran", "/api/pano-gun", "/api/pano-oyuncular", "/api/pano-oyuncu", "/api/pano-bolumler", "/api/pano-siralama", "/api/pano-gelenler", "/api/pano-gelenler-liste", "/api/pano-reklam", "/api/pano-adlar", "/api/pano-canli", REKLAM_OYUN_YOLU, "/api/pano-ulkeler", "/api/pano-kullanim", SADE_YOLU, OYUNCU_SADE_YOLU, TAKIP_YOLU];

const GUN_RE = /^\d{4}-\d{2}-\d{2}$/;
const cevap = (durum, govde) => ({ durum, govde });
const hata = (durum, kod, mesaj) => cevap(durum, { ok: false, hata: kod, mesaj });
function esit(a, b) { if (a.length !== b.length) return false; let f = 0; for (let i = 0; i < a.length; i++) f |= a.charCodeAt(i) ^ b.charCodeAt(i); return f === 0; }
const gunMs = (g) => { const p = g.split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]); };
export const gunKaydir = (g, n) => new Date(gunMs(g) + n * 86400000).toISOString().slice(0, 10);
const gunGecerli = (g) => GUN_RE.test(g) && !Number.isNaN(gunMs(g)) && gunKaydir(g, 0) === g;      // 2026-02-31 gibi olmayan gün reddedilir
const dilimle = (l, n) => { const d = []; for (let i = 0; i < l.length; i += n) d.push(l.slice(i, i + n)); return d; };

/* ───────── yetki ───────── */
export function panoYetki(baslik, ayar, A = PANO) {                  // → null (izinli) | hata yanıtı
  const pano = String(ayar.panoAnahtar || ""), yon = String(ayar.yoneticiAnahtar || "");
  if (pano.length < A.anahtarEnAz) return hata(503, "kapali", "Pano kapalı: sunucuda PANO_ANAHTAR tanımlı değil (en az " + A.anahtarEnAz + " karakter).");
  if (yon && esit(pano, yon)) return hata(503, "ayni", "Pano kapalı: PANO_ANAHTAR, yönetici anahtarından farklı olmalı.");
  const g = String((baslik && baslik["x-pano-anahtar"]) || ""), y = String((baslik && baslik["x-yonetici-anahtar"]) || "");
  if (g && (esit(g, pano) || (yon.length >= A.anahtarEnAz && esit(g, yon)))) return null;
  if (y && yon.length >= A.anahtarEnAz && esit(y, yon)) return null;
  return hata(403, "yetki", "Anahtar yanlış.");
}

/* ───────── opak oyuncu anahtarı (AES-GCM; anahtar PANO_ANAHTAR'dan türetilir). Aynı oyuncu → aynı "k". Anahtar değişirse eski "k"lar geçersizleşir. ───────── */
const yazi = new TextEncoder();
const b64 = (u) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64c = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const sifreOnbellek = new Map();
async function sifreAl(gizli) {
  let s = sifreOnbellek.get(gizli); if (s) return s;
  const ozet = async (e) => crypto.subtle.digest("SHA-256", yazi.encode(e + gizli));
  s = { aes: await crypto.subtle.importKey("raw", await ozet("jetfold-pano-kimlik-1:"), "AES-GCM", false, ["encrypt", "decrypt"]),
    iv: await crypto.subtle.importKey("raw", await ozet("jetfold-pano-iv-1:"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]) };
  if (sifreOnbellek.size > 4) sifreOnbellek.clear(); sifreOnbellek.set(gizli, s); return s;
}
export async function opakYap(id, gizli) {
  const s = await sifreAl(gizli), iv = new Uint8Array(await crypto.subtle.sign("HMAC", s.iv, yazi.encode(id))).slice(0, 12);
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, s.aes, yazi.encode(id)));
  const u = new Uint8Array(12 + c.length); u.set(iv); u.set(c, 12); return b64(u);
}
export async function opakCoz(k, gizli) {                           // → id | null
  if (typeof k !== "string" || k.length < 24 || k.length > 200 || !/^[A-Za-z0-9_-]+$/.test(k)) return null;
  try { const s = await sifreAl(gizli), u = b64c(k); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: u.slice(0, 12) }, s.aes, u.slice(12))); }
  catch (e) { return null; }
}

/* ───────── okuma sorguları ───────── */
const oku = async (db, sql, ...d) => (await db.prepare(sql).bind(...d).all()).results;
// ad / sıralama tabloları henüz yoksa (hiç kimse sıralamaya katılmadıysa) boş: gerçekten kimsenin adı yoktur.
const okuAd = async (db, sql, ...d) => { try { return await oku(db, sql, ...d); } catch (e) { if (/no such table/i.test(String(e && e.message))) return []; throw e; } };

// [lo, hi] günlerinin kayıtları (iki depo biçimi birlikte). Parametreler: aralikBag(lo, hi). PANO D1 AZALT 1: lib/oynama_aralik.mjs'e taşındı (döngülü içe aktarma olmasın).
import { SUTUN, ARALIK_SQL, aralikBag } from "./oynama_aralik.mjs";
export { ARALIK_SQL, aralikBag };
// bir oyuncunun bütün saklanan kayıtları (birincil anahtar / (id, sira) dizini)
export const OYUNCU_SQL = "SELECT " + SUTUN + " FROM oynama_paket p CROSS JOIN json_each(p.veri) j WHERE p.id = ?"
  + " UNION ALL SELECT sira, gun, bolum, mod, sonuc, kalan, yildiz, surum FROM oynama WHERE id = ?";
export const ILK_SQL = "SELECT x.value AS id,"
  + " (SELECT MIN(json_extract(j.value, '$[1]')) FROM oynama_paket p CROSS JOIN json_each(p.veri) j WHERE p.id = x.value AND p.paket <= COALESCE((SELECT q.paket FROM oynama_paket q WHERE q.id = x.value ORDER BY q.paket LIMIT 1 OFFSET 2), 2147483647)) AS a,"
  + " (SELECT MIN(o.gun) FROM oynama o WHERE o.id = x.value) AS b FROM json_each(?) x";
export const AD_SQL = "SELECT x.value AS id, s.ad AS ad, s.bolum AS bolum, s.yildiz AS yildiz, k.kod AS kod FROM json_each(?) x JOIN skor s ON s.id = x.value LEFT JOIN sira_kod k ON k.id = x.value";

async function ilkGunler(db, idler, A, X) {                         // → Map id → "YYYY-AA-GG"
  const m = new Map();
  if (X) { const d = await ilkGunDizini(db, X); for (const id of idler) if (d.has(id)) m.set(id, d.get(id)); return m; }      // PANO D1 AZALT 1: ilk gün dizininden (taramasız)
  for (const d of dilimle(idler, A.dilim)) for (const r of await oku(db, ILK_SQL, JSON.stringify(d))) {
    const g = r.a && r.b ? (r.a < r.b ? r.a : r.b) : r.a || r.b; if (g) m.set(r.id, g);
  }
  return m;
}
async function adlar(db, idler, A) {                                // → Map id → { ad, bolum, yildiz, kod }
  const m = new Map();
  for (const d of dilimle(idler, A.dilim)) for (const r of await okuAd(db, AD_SQL, JSON.stringify(d))) m.set(r.id, { ad: r.ad, bolum: r.bolum, yildiz: r.yildiz, kod: r.kod == null ? null : String(r.kod).padStart(4, "0") });
  return m;
}

/* ───────── PANO SON KAYIT: "Son kaydolanlar" ───────── */
// KAYNAK: "toplam kayıtlı oyuncu" sayacının saydığı satırlar (skor tablosu; sayaç onun tetikleyicili özeti skor_bolum). Sıra: sira_kod.zaman (ad#kod'un verildiği an).
// Gün özetinin İÇİNDE döner: sayaç ile liste aynı anda okunur ve aynı bellekte durur. YÜK: sira_kod_zaman dizini varsa en yeni N satır + N birincil anahtar okuması;
// dizin yoksa da doğru çalışır (sira_kod oyuncu başına 1 küçük satır, taranır).
export const SON_KAYIT_SQL = "SELECT k.id AS id, k.zaman AS zaman, k.kod AS kod, s.ad AS ad, s.bolum AS bolum, s.yildiz AS yildiz FROM sira_kod k CROSS JOIN skor s ON s.id = k.id WHERE " + OYNADI_SQL + " ORDER BY k.zaman DESC LIMIT ?";
async function sonKayitlar(db, gizli, A) {
  const l = await okuAd(db, SON_KAYIT_SQL, A.sonKayit);
  if (!l.length) return [];
  const idler = l.map((r) => r.id), j = JSON.stringify(idler);
  const olusma = new Map((await okuAd(db, OLUSMA_SQL, j)).map((r) => [r.id, Number(r.olusturma) || null]));      // gerçek kayıt anı (oyuncu kaydı)
  const surum = new Map((await oku(db, SURUM_SQL, j)).map((r) => [r.id, r.a || r.b || null]));                 // son oynama kaydının sürümü; null = kayıt yok
  const ul = await ulkeler(db, idler), ch = await cihazlar(db, idler);      // PANO SÜRÜM 1: platform + derleme (reklam_sayac, kimlik başına 1 satır)
  const liste = await Promise.all(l.map(async (r) => {
    const o = olusma.get(r.id) || null, s = surum.get(r.id) || null;
    return { k: await opakYap(r.id, gizli), ad: r.ad, kod: r.kod == null ? null : String(r.kod).padStart(4, "0"), ulke: ul.get(r.id) || null,
      zaman: o || r.zaman, eski: !!(o && r.zaman - o > 86400000),                    // eski: kaydı daha önce, sayaca (dizine) sonradan girdi
      bolum: r.bolum, yildiz: r.yildiz, surum: s, cihaz: ch.get(r.id) || null,
      durum: s ? null : "paylasmiyor" };                  // oynama kaydı yoksa: bölüm geçmişse paylaşmıyor, geçmemişse henüz oynamadı
  }));
  return liste.sort((a, b) => b.zaman - a.zaman);
}

/* ───────── hesaplar ───────── */
// bir oyuncunun bir grup kaydından: oynanan, normal modda vardığı bölüm, o kayıtlardaki yıldız (bölüm başına en iyi), son sürüm
function kisiOzet(kayitlar, bolumSayisi) {
  let yer = null, son = null; const yildiz = new Map();
  for (const x of kayitlar) {
    if (!son || x.gun > son.gun || (x.gun === son.gun && x.sira > son.sira)) son = x;
    if (x.mod !== "normal") continue;
    const v = Math.min(x.bolum + (x.sonuc === "kazandi" ? 1 : 0), bolumSayisi + 1); if (yer === null || v > yer) yer = v;
    if (x.sonuc === "kazandi") yildiz.set(x.bolum, Math.max(yildiz.get(x.bolum) || 0, x.yildiz));
  }
  return { n: kayitlar.length, yer, yildiz: [...yildiz.values()].reduce((a, b) => a + b, 0), surum: son ? son.surum : null };
}
const grupla = (satirlar) => { const m = new Map(); for (const r of satirlar) { let l = m.get(r.id); if (!l) m.set(r.id, l = []); l.push(r); } return m; };
// bir günün oyuncuları, sıralı (çok oynayan üstte). gunSatir: ARALIK_SQL(D, D)
function gunListesi(gunSatir, ilk, gun, bolumSayisi, bas = gun) {
  const l = [];
  for (const [id, k] of grupla(gunSatir)) {
    const g = ilk.get(id);
    l.push({ id, ...kisiOzet(k, bolumSayisi), yeni: g >= bas && g <= gun });
  }
  return l.sort((a, b) => b.n - a.n || (b.yer || 0) - (a.yer || 0) || (a.id < b.id ? -1 : 1));
}
// PANO D1 AZALT 1: aynı liste, günlük özetin gruplarından (gm: id → gruplar)
function gunListesiGrup(gm, ilk, gun, bolumSayisi, bas = gun) {
  const l = [];
  for (const [id, gr] of gm) { const g = ilk.get(id); l.push({ id, ...kisiOzetGrup(gr, bolumSayisi), yeni: g >= bas && g <= gun }); }
  return l.sort((a, b) => b.n - a.n || (b.yer || 0) - (a.yer || 0) || (a.id < b.id ? -1 : 1));
}
async function listeSatirlari(l, ad, gizli, ul, ch, dt) {                       // iç kayıt → dışarı çıkan satır (kimlik YOK)
  return Promise.all(l.map(async (p) => {
    const a = ad.get(p.id);
    return { k: await opakYap(p.id, gizli), ad: a ? a.ad : null, kod: a ? a.kod : null, yeni: p.yeni, oynanan: p.n, kaldigiYer: p.yer,
      ulastigiBolum: a ? a.bolum : p.yer, yildiz: a ? a.yildiz : p.yeni ? p.yildiz : null, surum: p.surum, cihaz: (ch && ch.get(p.id)) || null, ulke: p.ulke || (ul && ul.get(p.id)) || null, satin: p.satin || 0, teklifRet: p.teklifRet || 0, teklifKabul: p.teklifKabul || 0 , ...(dt ? (({ teklif, satin: sd, kayit, adGecmis }) => ({ teklif, satinDetay: sd, kayit, adGecmis }))(detayDis(dt.get(p.id))) : {}) };
  }));
}
// arama: ad parçası (büyük/küçük ve aksan farkı gözetmez) ya da kod
function aramaSuz(l, ad, ara) {
  const kod = ara.replace(/^#/, ""), rakam = /^\d{1,4}$/.test(kod), n = araAnahtar(ara);
  return l.filter((p) => { const a = ad.get(p.id); if (!a) return false; return (rakam && a.kod && a.kod.startsWith(kod)) || (n && araAnahtar(a.ad).includes(n)); });
}

/* ───────── uçlar ───────── */
// Gün sınırları. → { gun, bugun, utc } | { hata }
function gunAl(s, simdi, A) {
  const utc = gunUtc(simdi), alt = gunKaydir(utc, -A.gunGeri), ust = gunKaydir(utc, OYNAMA.gunIleri);
  const bugun = s.bugun ? String(s.bugun) : utc, gun = s.gun ? String(s.gun) : bugun;
  for (const g of [bugun, gun]) if (!gunGecerli(g) || g < alt || g > ust) return { hata: hata(400, "gun", "Gün geçersiz (en çok " + A.gunGeri + " gün geri).") };
  if (bugun < gunKaydir(utc, -1)) return { hata: hata(400, "gun", "bugun geçersiz.") };
  if (gun > bugun) return { hata: hata(400, "gun", "Gün bugünden ileri olamaz.") };
  return { gun, bugun, utc, alt };
}
const ust = (utc) => gunKaydir(utc, OYNAMA.gunIleri);
function panoDonem(s, z, A) {
  if (s.gunden === undefined && s.gune === undefined) return null;
  const gunden = String(s.gunden ?? ""), gune = String(s.gune ?? "");
  if (!gunGecerli(gunden) || !gunGecerli(gune) || gunden < z.alt || gunden > gune ||
      gune > z.bugun || gunden < gunKaydir(gune, 1 - A.bolumGun)) return false;
  return { gunden, gune };
}

// PANO D1 1: pencere toplamları ve seçili günün kayıtları TEK taramada (önce aynı aralık iki kez taranıyordu).
//   Seçili günün kayıtları kendi grubunda (sira ile) gelir; öbür günler (id, gun, mod) toplamı olarak. Parametre: [gun, ...aralikBag(lo, hi)]
export const GUN_TEK_SQL = "SELECT id, gun, mod, CASE WHEN gun = ? THEN sira END AS s, COUNT(*) AS n, SUM(sonuc = 'kazandi') AS k,"
  + " MAX(bolum) AS bolum, MAX(sonuc) AS sonuc, MAX(kalan) AS kalan, MAX(yildiz) AS yildiz, MAX(surum) AS surum FROM (" + ARALIK_SQL + ") GROUP BY id, gun, mod, s";
// gün özetinin PAHALI kısmı (saklanır). Canlı kısım (son kaydolanlar + kayıtlı oyuncu sayısı) gunCanli'da.  → { durum, govde, liste }
async function gunHesap(db, z, ayar, A) {
  const { gun, bugun, utc } = z, grafikBas = gunKaydir(bugun, -(A.grafikGun - 1)), onceki = gunKaydir(gun, -1);
  const lo = onceki < grafikBas ? onceki : grafikBas;
  // 1) pencere: oyuncu × gün × mod toplamları (pencere sunucunun yarınına kadar uzanır: "o güne kadar toplam oyuncu" için sonradan gelenler gerekir) + seçili günün kayıtları
  const X = ayar.ox, wm = new Map(), satir = [], sonEt = new Map();      // sonEt: oyuncu → en son oynadığı günün paket etiketleri (PANO D1 1 EK; aynı taramadan, ek sorgu yok)
  let seciliGrup = null;
  if (X) {      // PANO D1 AZALT 1: pencere günlük özetten (kapanmış günler saklanan, bugün yalnız bugünün paketlerinden)
    const oy = await gunOzetleri(db, TUR_OY, lo, ust(utc), X), gm = gunModSatirlari(oy);
    for (const x of gm.satir) wm.set(x.id + "|" + x.gun + "|" + x.mod, x);
    for (const [a, etm] of gm.etiketMax) { const i = a.indexOf("\u0001"), id = a.slice(0, i), g = a.slice(i + 1); if (g > bugun) continue;
      const et = g === gun ? gm.etiket.get(a) : etm;      // eski yolla aynı: seçili günde kayıt kayıt bütün sürümler, öbür günlerde modun en büyük sürümü
      const e = sonEt.get(id); if (!e || g > e.gun) sonEt.set(id, { gun: g, et: new Set(et) }); else if (g === e.gun) for (const v of et) e.et.add(v); }
    seciliGrup = oyuncuGruplari(new Map([[gun, oy.get(gun) || []]]));
  } else {
  const ham = await oku(db, GUN_TEK_SQL, gun, ...aralikBag(lo, ust(utc)));
  for (const r of ham) {
    const a = r.id + "|" + r.gun + "|" + r.mod; let x = wm.get(a); if (!x) wm.set(a, x = { id: r.id, gun: r.gun, mod: r.mod, n: 0, k: 0 }); x.n += r.n; x.k += r.k || 0;
    if (r.gun <= bugun) { const e = sonEt.get(r.id); if (!e || r.gun > e.gun) sonEt.set(r.id, { gun: r.gun, et: new Set([r.surum || null]) }); else if (r.gun === e.gun) e.et.add(r.surum || null); }
    if (r.s !== null && r.s !== undefined) for (let i = 0; i < r.n; i++) satir.push({ id: r.id, sira: r.s, gun: r.gun, bolum: r.bolum, mod: r.mod, sonuc: r.sonuc, kalan: r.kalan, yildiz: r.yildiz, surum: r.surum });
  }
  }
  const w = [...wm.values()];
  const idler = [...new Set(w.map((r) => r.id))];
  const ilk = await ilkGunler(db, idler, A, X);                                     // 2) ilk günler
  const enAz = new Map(); for (const r of w) if (!enAz.has(r.id) || r.gun < enAz.get(r.id)) enAz.set(r.id, r.gun);
  for (const id of idler) if (!ilk.has(id) || enAz.get(id) < ilk.get(id)) ilk.set(id, enAz.get(id));
  const hepsi = (await oku(db, "SELECT COUNT(*) AS n FROM oynama_oyuncu"))[0].n;       // 3) saklanan kayıtlardaki oyuncu sayısı
  const gunler = new Map();
  for (const r of w) {
    let d = gunler.get(r.gun); if (!d) gunler.set(r.gun, d = { kisi: new Set(), bolum: 0, kazanilan: 0 });
    d.kisi.add(r.id); d.bolum += r.n; d.kazanilan += r.k;
  }
  const ozet = (g) => {
    const d = gunler.get(g), oynayan = d ? d.kisi.size : 0; let yeni = 0; if (d) for (const id of d.kisi) if (ilk.get(id) === g) yeni++;
    let sonra = 0; for (const id of idler) if (ilk.get(id) > g) sonra++;
    return { gun: g, oynayan, yeni, geriGelen: oynayan - yeni, toplamOyuncu: Math.max(0, hepsi - sonra), oynananBolum: d ? d.bolum : 0, kazanilan: d ? d.kazanilan : 0, kazanmaYuzde: d && d.bolum ? Math.round((100 * d.kazanilan) / d.bolum) : null };
  };
  // PANO YENİ TASARIM 1: ertesi gün dönen = o gün ilk kez oynayıp ERTESİ GÜN de oynayan (ertesi gün bitmediyse null; kohort = yeni)
  //   yedinci = aynı kişilerden 7 gün sonra (g+7) oynayan; o gün bitmediyse null
  // PANO SADE 1: ilk gün oynanan bölüm (o gün ilk kez oynayanların o günkü bölüm sayısı toplamı; aynı taramadan, ek sorgu yok)
  const ilkB = new Map(); for (const r of w) if (ilk.get(r.id) === r.gun) ilkB.set(r.gun, (ilkB.get(r.gun) || 0) + r.n);
  const donen = (g, k) => { const s = gunKaydir(g, k); if (s >= bugun) return null; const d = gunler.get(g), e = gunler.get(s); let n = 0; if (d && e) for (const id of d.kisi) if (ilk.get(id) === g && e.kisi.has(id)) n++; return n; };
  const grafik = Array.from({ length: A.grafikGun }, (_, i) => { const o = ozet(gunKaydir(grafikBas, i)); return { gun: o.gun, oynayan: o.oynayan, yeni: o.yeni, ertesi: donen(o.gun, 1), yedinci: donen(o.gun, 7), ilkBolum: ilkB.get(o.gun) || 0 }; });
  const modlar = MODLAR.map((m) => { const r = w.filter((x) => x.gun === gun && x.mod === m); return { mod: m, oynayan: r.length, oynananBolum: r.reduce((a, x) => a + x.n, 0) }; });
  // PANO 2: aktif oyuncu (bugün dahil son 3 / 7 günde en az bir bölüm kaydı olan; pencere satırlarından, ek sorgu yok)
  const aktifSay = (n) => { const alt = gunKaydir(bugun, -(n - 1)), k = new Set(); for (const r of w) if (r.gun >= alt && r.gun <= bugun) k.add(r.id); return k.size; };
  const genel = { aktif3: aktifSay(3), aktif7: aktifSay(7), veriPaylasan: hepsi };
  // PANO D1 1 EK: son 7 günde aktif oyuncuların son paket etiketi (etiket kümesi → oyuncu sayısı). Hangi etiketin güncel olduğu CANLI eklenir (gunCanli).
  // PANO SÜRÜM 1: gruba platform + derleme de girer (reklam_sayac; aktif oyuncu başına 1 satır okuma, gün özetiyle birlikte saklanır)
  const alt7 = gunKaydir(bugun, -6), pk = new Map(), aktifIdler = [...sonEt].filter(([, e]) => e.gun >= alt7).map(([id]) => id);
  const chId = [...new Set([...aktifIdler, ...(seciliGrup ? [...seciliGrup.keys()] : satir.map((r) => r.id))])];
  const ch = await cihazlar(db, chId, A.dilim, X ? await cihazOzet(db, chId, X) : null);
  for (const id of aktifIdler) { const e = sonEt.get(id), c = ch.get(id) || null, k = JSON.stringify([[...e.et].sort(), c ? c.platform : null, c ? c.derleme : null]); pk.set(k, (pk.get(k) || 0) + 1); }
  const paketSon = [...pk].map(([k, n]) => { const [et, p, d] = JSON.parse(k); return { etiketler: et, ...(p ? { platform: p, derleme: d } : {}), oyuncu: n }; }).sort((x, y) => y.oyuncu - x.oyuncu);
  const liste = seciliGrup ? gunListesiGrup(seciliGrup, ilk, gun, ayar.bolumSayisi) : gunListesi(satir, ilk, gun, ayar.bolumSayisi), yeniL = liste.filter((p) => p.yeni);      // 4) seçili günün oyuncuları (aynı taramadan)
  const sayfaY = yeniL.slice(0, A.boyut), sayfaO = liste.slice(0, A.boyut);
  const ad = await adlar(db, [...new Set([...sayfaY, ...sayfaO].map((p) => p.id))], A);   // 5) adlar
  const ix = await satinIndeks(db);
  for (const p of liste) { const x=ix[p.id]||[null,0,0,0]; Object.assign(p,{ulke:x[0],satin:x[1],teklifRet:x[2],teklifKabul:x[3]}); }
  const ul = new Map(liste.map(p=>[p.id,p.ulke]));    // 6) ülkeler (PANO ÜLKE 1)
  return { liste, ...cevap(200, { ok: true, gun, bugun, enEskiGun: gunKaydir(bugun, -(A.gunGeri - 1)), ilkGunAnlami: "saklanan-kayitlar", saklamaGun: ayar.saklamaGun, bolumSayisi: ayar.bolumSayisi,
    ulkeSecenekleri: [...new Set(liste.map(p=>p.ulke||'--'))].sort(), ozet: ozet(gun), onceki: ozet(onceki), genel, grafik, modlar, paketSon,
    yeni: { toplam: yeniL.length, sayfa: 1, boyut: A.boyut, liste: await listeSatirlari(sayfaY, ad, ayar.panoAnahtar, ul, ch) },
    oynayan: { toplam: liste.length, sayfa: 1, boyut: A.boyut, liste: await listeSatirlari(sayfaO, ad, ayar.panoAnahtar, ul, ch) } }) };
}
// CANLI kısım (her istekte, ucuz): kayıtlı oyuncu sayısı (≤ bölüm sayısı kadar satırlık özet) + son kaydolanlar (ad, ülke, saat, sürüm; en çok 20 oyuncu)
async function kayitCanli(db, ayar, A, simdi) {
  const hr = await oku(db,HUNI_SQL);
  const huni=huniOzet(hr[0]?.veri, simdi), kayitli=huni.gruplar.filter(x=>x.gun==="toplam").reduce((n,x)=>n+x.n,0);
  const sonKayit = await sonKayitlar(db, ayar.panoAnahtar, A);                           // 7) PANO SON KAYIT (sayaçla aynı anda okunur)
  return { kayitli, huni, sonKayit, b: await paketBilgiAl(ayar) };
}
// PANO KART YENİLE 1: "Son kaydolanlar" kartının "Yenile"si (pano-gun?parca=sonkayit): yalnız canlı kısım; gün özeti okunmaz, hesaplanmaz.
async function sonKayitUcu(db, z, ayar, A, simdi) {
  const { kayitli, huni, sonKayit, b } = await kayitCanli(db, ayar, A, simdi);
  return cevap(200, { ok: true, parca: "sonkayit", gun: z.gun, bugun: z.bugun, genel: { kayitli }, huni, sonKayit: surumEkle(sonKayit, b), hesaplandi: simdi, kaynak: "canli" });
}
async function gunCanli(db, govde, ayar, A, simdi) {
  const { kayitli, huni, sonKayit, b } = await kayitCanli(db, ayar, A, simdi);
  const l = (x) => (x && Array.isArray(x.liste) ? { ...x, liste: surumEkle(x.liste, b) } : x);      // PANO SÜRÜM 1: "sur" canlı eklenir (güncel paket değişince saklanan özet beklenmez)
  return { ...govde, huni, genel: { ...govde.genel, kayitli }, sonKayit: surumEkle(sonKayit, b), yeni: l(govde.yeni), oynayan: l(govde.oynayan), paket: paketOzet(govde.paketSon, b),
    canliAlanlar: ["genel.kayitli", "sonKayit", "paket.guncelEtiketler", "paket.dagilim", "yeni.liste.sur", "oynayan.liste.sur"] };
}
// PANO D1 1 EK: "son 7 günde aktif oyuncuların kaçı güncel pakette". Sayım saklanan gün hesabından (ek tarama yok); güncel etiket ayardan (canlı, D1 dışı).
export async function paketBilgiAl(ayar) { try { return ayar && typeof ayar.paket === "function" ? await ayar.paket() : { guncelEtiketler: [], canli: [], denetim: "yok", uyari: "GUNCEL_PAKET tanımlı değil: güncel paket bilinmiyor." }; } catch { return { guncelEtiketler: [], canli: [], denetim: "hata", uyari: "Güncel paket bilgisi okunamadı." }; } }
// PANO SÜRÜM 1: güncel / eski kararı oyuncunun platform + derlemesine göre (o derlemenin kanalındaki paket); bilinmiyorsa etikete göre.
function paketOzet(paketSon, b) {
  const g = b.guncelEtiketler, say = { guncel: 0, eski: 0, bilinmiyor: 0 }, et = new Map();
  for (const x of paketSon || []) {
    const cihaz = x.platform ? { platform: x.platform, derleme: x.derleme } : null, d0 = x.etiketler.map((e) => surumKolon(e, cihaz, b).durum);
    const d = d0.includes("guncel") ? "guncel" : d0.includes("eski") ? "eski" : "bilinmiyor";
    say[d] += x.oyuncu;
    for (const e of x.etiketler) { const v = et.get(e) || { surum: e, oyuncu: 0, durum: paketDurumu(e, g) }; v.oyuncu += x.oyuncu; et.set(e, v); }
  }
  return { aktif7: say.guncel + say.eski + say.bilinmiyor, ...say, etiketler: [...et.values()].sort((x, y) => y.oyuncu - x.oyuncu).slice(0, 12), dagilim: dagilim(paketSon, b),
    guncelEtiketler: g, canli: b.canli, uyari: b.uyari,
    not: "Etiket = oyunun son oynama kaydındaki sürüm adı (BK_SURUM). Platform ve derleme oyuncunun son reklam sayacından (reklam olayı olmayan oyuncuda yok). Yalnız veri paylaşan oyuncular sayılır; aynı gün iki paketle oynayan güncel sayılır." };
}

function sayfaAl(s, A) { const n = s.sayfa === undefined || s.sayfa === "" ? 1 : Number(s.sayfa); return Number.isInteger(n) && n >= 1 && n <= A.sayfaEnCok ? n : null; }
function araAl(s, A) { const a = String(s.ara || "").trim(); return [...a].length <= A.araEnCok ? a : null; }

// SORGU YÜKÜ 1 → PANO D1 1: günün oyuncu listesi (ham kayıtlar + ilk günler) D1'de saklanır (gün özeti hesaplanırken de yazılır).
//   Sayfa, arama ve tür süzgeci saklanan listeye uygulanır (yanıt biçimi aynı); adlar / ülkeler her istekte birincil anahtardan okunur.
export const olAnahtar = (z, ayar) => "ol|" + z.gun + "|" + z.bugun + "|" + ayar.bolumSayisi
  + (z.gunden ? "|" + z.gunden + ".." + z.gune : "");
async function gunListesiAl(db, z, ayar, A, simdi, taze) {      // → { l, zaman, kaynak, korundu }
  const o = await sakli(db, olAnahtar(z, ayar), simdi, taze, async () => {
    const bas = z.gunden || z.gun, son = z.gune || z.gun;
    if (ayar.ox) {      // PANO D1 AZALT 1: günlük özetten
      const gm = oyuncuGruplari(await gunOzetleri(db, TUR_OY, bas, son, ayar.ox)), ilk = await ilkGunler(db, [...gm.keys()], A, ayar.ox);
      for (const [id, gr] of gm) if (!ilk.has(id)) ilk.set(id, gr.reduce((m, x) => (x.gun < m ? x.gun : m), "9999-99-99"));
      return cevap(200, gunListesiGrup(gm, ilk, son, ayar.bolumSayisi, bas));
    }
    const satir = await oku(db, ARALIK_SQL, ...aralikBag(bas, son));
    const idler = [...new Set(satir.map((r) => r.id))], ilk = await ilkGunler(db, idler, A);
    return cevap(200, gunListesi(satir, ilk, son, ayar.bolumSayisi, bas));
  }, ayar.ox && ayar.ox.koruma ? { ...(A.sakla || SAKLA), koruma: true } : A.sakla || SAKLA);
  if (o.durum !== 200) return { hata: { durum: o.durum, govde: o.govde } };      // PANO D1 AZALT 1: korumada saklanan liste yok
  return { l: o.govde, zaman: o.zaman, kaynak: o.kaynak, korundu: o.korundu };
}
async function oyuncularUcu(db, s, z, ayar, A, simdi = Date.now(), taze = false) {
  const tur = String(s.tur || "oynayan"), sayfa = sayfaAl(s, A), ara = araAl(s, A);
  if (tur !== "yeni" && tur !== "oynayan") return hata(400, "tur", "tur: yeni | oynayan");
  if (sayfa === null) return hata(400, "sayfa", "Sayfa geçersiz.");
  if (ara === null) return hata(400, "ara", "Arama çok uzun.");
  const g = await gunListesiAl(db, z, ayar, A, simdi, taze); if (g.hata) return g.hata;
  const indeks = await satinIndeks(db);
  const ulkeSecenekleri = [...new Set(g.l.map(p => indeks[p.id]?.[0] || '--'))].sort();
  let l = satinSuz(g.l, s, indeks);
  if (!l) return hata(400, 'suzgec', 'Süzgeç geçersiz.');
  if (tur === "yeni") l = l.filter((p) => p.yeni);
  let ad = null; if (ara) { ad = await adlar(db, l.map((p) => p.id), A); l = aramaSuz(l, ad, ara); }
  const d = l.slice((sayfa - 1) * A.boyut, sayfa * A.boyut); if (!ad) ad = await adlar(db, d.map((p) => p.id), A);
  const dt = await oyuncuDetaylari(db, d.map((p) => p.id));      // PANO OYUNCU DETAY 1: yalnız bu sayfanın satırları
  return damgala({ durum: 200, zaman: g.zaman, kaynak: g.kaynak, korundu: g.korundu,
    govde: { ok: true, gun: z.gun, tur, ulkeSecenekleri, toplam: l.length, sayfa, boyut: A.boyut, liste: surumEkle(await listeSatirlari(d, ad, ayar.panoAnahtar, new Map(d.map(p => [p.id,p.ulke])), await cihazlar(db, d.map((p) => p.id)), dt), await paketBilgiAl(ayar)) } }, A.sakla || SAKLA);
}

// PANO TASARIM 3: oyuncunun gün gün olay akışı. Oynama kayıtları oyundaki sırasıyla (sira); saat bilgisi kayıtta yok. Son enCokGun gün, gün başına en çok enCokOlay olay (sondan).
export function akisOzet(r, enCokGun = 30, enCokOlay = 80) {
  const m = new Map();
  for (const x of r) { if (!x.gun) continue; let l = m.get(x.gun); if (!l) m.set(x.gun, l = []); l.push(x); }
  return [...m.keys()].sort().reverse().slice(0, enCokGun).map((g) => {
    const l = m.get(g).slice().sort((a, b) => a.sira - b.sira), kes = Math.max(0, l.length - enCokOlay);
    return { gun: g, toplam: l.length, kesildi: kes, olaylar: l.slice(kes).map((x) => [x.bolum, x.mod, x.sonuc, x.sonuc === "kazandi" ? Number(x.yildiz) || 0 : null]) };
  });
}
async function oyuncuUcu(db, s, z, ayar, A) {
  const id = await opakCoz(String(s.k || ""), ayar.panoAnahtar); if (!id) return hata(400, "k", "Oyuncu anahtarı geçersiz.");
  const r = await oku(db, OYUNCU_SQL, id, id); if (!r.length) return hata(404, "yok", "Bu oyuncunun kaydı yok (silinmiş olabilir).");
  const gunler = [...new Set(r.map((x) => x.gun))].sort(), o = kisiOzet(r, ayar.bolumSayisi), a = (await adlar(db, [id], A)).get(id);
  const ulasilan = a ? a.bolum : o.yer;
  let takildi = null;                                                // vardığı bölümü en az 3 kez geçemediyse
  if (o.yer !== null) { const kez = r.filter((x) => x.mod === "normal" && x.bolum === o.yer && x.sonuc !== "kazandi").length; if (kez >= A.takilmaEnAz) takildi = { bolum: o.yer, kez }; }
  const son14 = Array.from({ length: 14 }, (_, i) => { const g = gunKaydir(z.bugun, i - 13); return { gun: g, oynadi: gunler.includes(g) }; });
  const cihaz = (await cihazlar(db, [id])).get(id) || null;      // PANO SÜRÜM 1
  const sp = sonPaket(o.surum || null, o.surum ? gunler[gunler.length - 1] : null, (await reklamPaketleri(db, [id])).get(id));      // PANO PAKET ETİKET 2: reklam paketi daha yeniyse o
  return cevap(200, { ok: true, ilkGunAnlami: "saklanan-kayitlar", saklamaGun: ayar.saklamaGun, oyuncu: {
    ad: a ? a.ad : null, kod: a ? a.kod : null, surum: sp.etiket, paketGun: sp.gun, sur: surumDis(sp.etiket, cihaz, await paketBilgiAl(ayar)), ilkGun: gunler[0], sonGun: gunler[gunler.length - 1], gunSayisi: gunler.length,
    toplamDeneme: r.length, ulastigiBolum: ulasilan, yildiz: a ? a.yildiz : o.yildiz, takildi, son14, adGecmisi: await adGecmisOyuncu(db, id),
    ulke: await ulkeTek(db, id),      // PANO ÜLKE 1: son görülen ülke (yoksa null)
    satin: await satinOyuncu(db, id), ...await reklamGelirOyuncu(db,id), reklam: await reklamOyuncuOzet(db, id, z.bugun), iz: await oyuncuIzi(db, id), altin: (await altinlar(db, [id])).get(id) || null, telefon: (await telefonlar(db, [id])).get(id) || null,      // ALTIN 1
    ...(({ teklif, kayit }) => ({ teklif, kayit }))(detayDis((await oyuncuDetaylari(db, [id])).get(id))),      // PANO OYUNCU DETAY 1: reklamsız teklifi + ilk kayıt (platform, kaynak)
    gunluk: gunlukOzet(r), reklamGunluk: await reklamGunluk(db, id), kayitZaman: await kayitAni(db, id), akis: akisOzet(r), bantGunluk: await oku(db, "SELECT gun, SUM(say) AS n FROM reklam_sayac WHERE id = ? AND olay = 'banner_gosterim' GROUP BY gun ORDER BY gun DESC LIMIT 60", id),      // PANO TASARIM 3: gün gün olay akışı (oynama sırasıyla; saat tutulmaz)
         // PANO SADE 1: gün gün bölümler (kazanma / kaybetme), gün gün reklam olayları, gerçek kayıt anı (EKLEME)
    getiri: await oyuncuGetiriTek(db, id, { simdi: ayar.ox && ayar.ox.simdi ? ayar.ox.simdi : Date.parse(z.bugun + "T12:00:00Z"), kur: ayar.kur || SADE.kur, metaAnahtar: ayar.metaAnahtar || "" }, gunler,      // PANO REKLAM GETİRİ 1: yalnız bu oyuncu
      { deneme: r.length, kazanilan: r.filter((x) => x.mod === "normal" && x.sonuc === "kazandi").length, ulasilan: ulasilan ?? null }),
    kabul: { sunucuda: false } } });      // Kabul penceresi tarihi yalnız cihazda      // REKLAM KAYDI 1: bugün / son 7 gün / toplam (geçiş gösterilen, ödüllü tamamlanan)
}

export const BOLUM_TEK_SQL = "SELECT id, bolum, mod, surum, COUNT(*) AS n, SUM(sonuc = 'kazandi') AS k, MAX(sonuc = 'birakti') AS b,"
  + " SUM(CASE WHEN sonuc = 'kazandi' THEN yildiz END) AS ys, COUNT(CASE WHEN sonuc = 'kazandi' THEN yildiz END) AS yn,"
  + " SUM(CASE WHEN sonuc = 'kazandi' THEN kalan END) AS ts, COUNT(CASE WHEN sonuc = 'kazandi' THEN kalan END) AS tn FROM (" + ARALIK_SQL + ") GROUP BY id, bolum, mod, surum";
async function bolumlerUcu(db, s, z, ayar, A) {
  const aralik = s.aralik === undefined || s.aralik === "" ? A.bolumGun : Number(s.aralik);
  if (aralik !== 1 && aralik !== A.bolumGun) return hata(400, "aralik", "aralik: 1 | " + A.bolumGun);
  const lo = z.gunden || (aralik === 1 ? z.gun : gunKaydir(z.bugun, -(aralik - 1)));
  const hi = z.gune || (aralik === 1 ? z.gun : z.bugun), bag = aralikBag(lo, hi);
  // PANO D1 1: bölüm tablosu ve sürüm tablosu TEK taramadan (önce aynı 30 gün iki kez taranıyordu). Gruplar oyuncu × bölüm × mod × sürüm.
  const t = ayar.ox ? bolumTekSatirlari(await gunOzetleri(db, TUR_OY, lo, hi, ayar.ox)) : await oku(db, BOLUM_TEK_SQL, ...bag), bm = new Map(), sm = new Map();      // PANO D1 AZALT 1: günlük özetten
  for (const r of t) {
    let v = sm.get(r.surum); if (!v) sm.set(r.surum, v = { surum: r.surum, kisi: new Set(), oynananBolum: 0 }); v.kisi.add(r.id); v.oynananBolum += r.n;
    if (r.mod !== "normal") continue;
    let x = bm.get(r.bolum); if (!x) bm.set(r.bolum, x = { bolum: r.bolum, deneme: 0, kisi: new Set(), kazanilan: 0, birakan: new Set(), ys: 0, yn: 0, ts: 0, tn: 0 });
    x.deneme += r.n; x.kisi.add(r.id); x.kazanilan += r.k || 0; if (r.b) x.birakan.add(r.id); x.ys += r.ys || 0; x.yn += r.yn || 0; x.ts += r.ts || 0; x.tn += r.tn || 0;
  }
  const b = [...bm.values()].sort((a, c) => a.bolum - c.bolum).map((x) => ({ bolum: x.bolum, deneme: x.deneme, oynayan: x.kisi.size, kazanilan: x.kazanilan, birakan: x.birakan.size, yildiz: x.yn ? x.ys / x.yn : null, top: x.tn ? x.ts / x.tn : null }));
  const yuv = (x) => (x === null || x === undefined ? null : Math.round(x * 10) / 10);
  const bolumler = b.map((x) => ({ bolum: x.bolum, deneme: x.deneme, oynayan: x.oynayan, kazanmaYuzde: x.deneme ? Math.round((100 * x.kazanilan) / x.deneme) : null, birakan: x.birakan, ortYildiz: yuv(x.yildiz), ortKalanTop: yuv(x.top), _o: x.deneme ? x.kazanilan / x.deneme : 1 }));
  const zor = bolumler.filter((x) => x.deneme >= A.zorEnAz).sort((a, c) => a._o - c._o || c.deneme - a.deneme).slice(0, A.zorSayi);
  const surumler = [...sm.values()].map((v) => ({ surum: v.surum, oyuncu: v.kisi.size, oynananBolum: v.oynananBolum }))
    .sort((a, c) => c.oynananBolum - a.oynananBolum || (a.surum === c.surum ? 0 : a.surum === null ? -1 : c.surum === null ? 1 : a.surum < c.surum ? -1 : 1)).slice(0, 20);
  const sade = ({ _o, ...x }) => x;
  return cevap(200, { ok: true, aralik: z.gunden ? Math.round((gunMs(hi) - gunMs(lo)) / 86400000) + 1 : aralik, gunden: lo, gune: hi, bolumler: bolumler.map(sade), zor: zor.map(sade), surumler });
}

const SIRA_SUTUN = "SELECT s.id AS id, s.ad AS ad, s.bolum AS bolum, s.yildiz AS yildiz, k.kod AS kod FROM ";
const SIRA_DUZEN = " ORDER BY s.nb, s.ny, s.bz, s.rs";
export const SIRA_SQL = SIRA_SUTUN + "skor s LEFT JOIN sira_kod k ON k.id = s.id WHERE " + OYNADI_SQL + SIRA_DUZEN + " LIMIT ? OFFSET ?";
export const SIRA_IDLER_SQL = SIRA_SUTUN + "json_each(?) x CROSS JOIN skor s ON s.id = x.value LEFT JOIN sira_kod k ON k.id = s.id WHERE " + OYNADI_SQL + SIRA_DUZEN;

async function siralamaUcu(db, s, z, ayar, A) {
  const sayfa = sayfaAl(s, A), ara = araAl(s, A), yalnizYeni = String(s.yeni || "") === "1";
  if (sayfa === null) return hata(400, "sayfa", "Sayfa geçersiz.");
  if (ara === null) return hata(400, "ara", "Arama çok uzun.");
  const bas = (sayfa - 1) * A.boyut;
  const hr = (await oku(db,HUNI_SQL))[0]; const toplamAdli = huniOzet(hr?.veri).gruplar.filter(x=>x.gun==="toplam").reduce((n,x)=>n+x.oynadi,0);
  let satirlar, toplam, sirali = false, dahaVar = false, ilk = null;
  if (yalnizYeni) {                                                   // seçili günde ilk kez gelen ve ad yazmış olanlar
    const g = ayar.ox ? [...new Set(((await gunOzetleri(db, TUR_OY, z.gun, z.gun, ayar.ox)).get(z.gun) || []).map((x) => x[0]))].map((id) => ({ id }))
      : await oku(db, "SELECT DISTINCT id FROM (" + ARALIK_SQL + ")", ...aralikBag(z.gun, z.gun));
    ilk = await ilkGunler(db, g.map((r) => r.id), A, ayar.ox); for (const r of g) if (!ilk.has(r.id)) ilk.set(r.id, z.gun);
    const yeni = g.map((r) => r.id).filter((id) => ilk.get(id) === z.gun);
    let l = [];
    for (const d of dilimle(yeni, A.dilim)) l.push(...await okuAd(db, SIRA_IDLER_SQL, JSON.stringify(d)));
    if (yeni.length > A.dilim) l.sort((a, b) => b.bolum - a.bolum || b.yildiz - a.yildiz || (a.id < b.id ? -1 : 1));
    if (ara) { const m = new Map(l.map((r) => [r.id, { ad: r.ad, kod: r.kod == null ? null : String(r.kod).padStart(4, "0") }])); l = aramaSuz(l, m, ara); }
    toplam = l.length; satirlar = l.slice(bas, bas + A.boyut);
  } else if (ara) {                                                   // ad BAŞLANGICI ya da 4 haneli kod: dizinden
    const kod = ara.replace(/^#/, ""); let idler = [];
    if (/^[1-9]\d{3}$/.test(kod)) idler = (await okuAd(db, "SELECT id FROM sira_kod WHERE kod = ? LIMIT ?", Number(kod), A.boyut)).map((r) => r.id);
    const n = adAnahtar(ara), an = araAnahtar(ara);
    if (n) idler.push(...(await okuAd(db, "SELECT id FROM sira_kod WHERE adn >= ? AND adn < ? ORDER BY adn LIMIT ?", n, n + "\u{10FFFF}", A.boyut)).map((r) => r.id));
    if (an) idler.push(...(await okuAd(db, "SELECT id FROM sira_ara WHERE ara >= ? AND ara < ? ORDER BY ara LIMIT ?", an, an + "\u{10FFFF}", A.boyut)).map((r) => r.id));
    idler = [...new Set(idler)];
    const l = idler.length ? await okuAd(db, SIRA_IDLER_SQL, JSON.stringify(idler)) : [];
    toplam = l.length; satirlar = l.slice(bas, bas + A.boyut);
  } else {
    if (bas >= A.siraOfsetEnCok) return hata(400, "sayfa", "Sıralamada en çok ilk " + A.siraOfsetEnCok + " oyuncu gezilir; aramayı kullan.");
    satirlar = await okuAd(db, SIRA_SQL, A.boyut, bas); toplam = toplamAdli; sirali = true;
    dahaVar = bas + satirlar.length < Math.min(toplam, A.siraOfsetEnCok) && satirlar.length === A.boyut;
  }
  if (!sirali) dahaVar = bas + satirlar.length < toplam;
  const eksik = satirlar.map((r) => r.id).filter((id) => !ilk || !ilk.has(id)), ek = await ilkGunler(db, eksik, A, ayar.ox);
  const ilkAl = (id) => (ilk && ilk.get(id)) || ek.get(id) || null, ul = await ulkeler(db, satirlar.map((r) => r.id));
  const liste = await Promise.all(satirlar.map(async (r, i) => ({ k: await opakYap(r.id, ayar.panoAnahtar), sira: sirali ? bas + i + 1 : null, ad: r.ad, kod: r.kod == null ? null : String(r.kod).padStart(4, "0"),
    bolum: r.bolum, yildiz: r.yildiz, ilkGun: ilkAl(r.id), yeni: ilkAl(r.id) === z.gun, ulke: ul.get(r.id) || null })));
  return cevap(200, { ok: true, gun: z.gun, toplamAdli, toplam, sayfa, boyut: A.boyut, dahaVar, ilkGunAnlami: "saklanan-kayitlar", liste });
}

// PANO 2: "şu an oyunda". Sunucu oyuncunun çevrim içi olup olmadığını SAKLAMAZ; elde olan tek anlık iz skor.bz'dir (kaydolma ya da yeni bir bölüme geçme anı).
// Bu yüzden sayı = son 10 dakikada kaydolan ya da yeni bölüm geçenler. Eski bölümü yeniden oynayan / aynı bölümde 10 dakikadan uzun takılan / yalnız öbür modlarda oynayan görünmez.
export const CANLI = { yakinDk: 10, saatDk: 300, listeEnCok: 60, dilimDk: 15 };      // pencere: son 5 saat, 15 dakikalık dilimler
async function canliUcu(db, ayar, simdi, C = CANLI) {
  const yakin = simdi - C.yakinDk * 60000, saat = simdi - C.saatDk * 60000;
  const say = (await okuAd(db, "SELECT COALESCE(SUM(bz >= ?), 0) AS yakin, COUNT(*) AS saat FROM skor s WHERE " + OYNADI_SQL + " AND bz >= ? AND bz <= ?", yakin, saat, simdi + 60000))[0] || { yakin: 0, saat: 0 };
  const l = await okuAd(db, "SELECT s.id AS id, s.ad AS ad, s.bolum AS bolum, s.yildiz AS yildiz, s.bz AS bz, k.kod AS kod FROM skor s LEFT JOIN sira_kod k ON k.id = s.id WHERE " + OYNADI_SQL + " AND s.bz >= ? AND s.bz <= ? ORDER BY s.bz DESC LIMIT ?", saat, simdi + 60000, C.listeEnCok);
  const ul = await ulkeler(db, l.map((r) => r.id));
  const liste = await Promise.all(l.map(async (r) => ({ k: await opakYap(r.id, ayar.panoAnahtar), ulke: ul.get(r.id) || null, ad: r.ad, kod: r.kod == null ? null : String(r.kod).padStart(4, "0"), bolum: r.bolum, yildiz: r.yildiz, dakikaOnce: Math.max(0, Math.floor((simdi - r.bz) / 60000)) })));
  const dm = C.dilimDk * 60000, adet = Math.ceil(C.saatDk / C.dilimDk), dilimler = new Array(adet).fill(0);      // [en eski … şimdi]
  for (const r of await okuAd(db, "SELECT CAST((? - bz) / ? AS INTEGER) AS d, COUNT(*) AS n FROM skor s WHERE " + OYNADI_SQL + " AND bz >= ? AND bz <= ? GROUP BY d", simdi, dm, saat, simdi)) { const i = adet - 1 - r.d; if (i >= 0 && i < adet) dilimler[i] = r.n; }
  return cevap(200, { ok: true, yakinDk: C.yakinDk, saatDk: C.saatDk, dilimDk: C.dilimDk, simdiOyunda: say.yakin || 0, sonSaat: say.saat || 0, dilimler, liste });
}

// aynı çalışma örneğinde kısa süreli bellek (yalnız bellekte: kişisel veri hiçbir paylaşılan önbelleğe yazılmaz). Yetki DAHA ÖNCE denetlenir.
const bellekler = new WeakMap();
async function bellekli(db, anahtar, sn, simdi, uret) {
  if (!(sn > 0)) return uret();
  let m = bellekler.get(db); if (!m) bellekler.set(db, m = new Map());
  const v = m.get(anahtar); if (v && simdi - v.t < sn * 1000 && simdi >= v.t) return { ...v.o, bellek: true };
  const o = await uret(); if (o.durum === 200) { if (m.size >= 24) m.clear(); m.set(anahtar, { t: simdi, o }); }
  return o;
}

/* istek: { yontem, yol, sorgu, baslik }.  db: D1 bağlaması (yoksa null).  ayar: { panoAnahtar, yoneticiAnahtar, bolumSayisi, saklamaGun }.  → { durum, govde, bellek? }
   PANO D1 1: istatistik uçları sonucu D1'de saklar (lib/pano_sakla.mjs). Sorguda taze=1 ("Yenile") → yeniden hesap (aynı kart için 2 dk koruma).
   PANO KART YENİLE 1: taze=kart (kart başındaki "Yenile") → yalnız istenen sonuç yeniden hesaplanır (5 sn koruma). Parça istekleri, gerisini hesaplatmaz:
   pano-gun?parca=sonkayit (yalnız son kaydolanlar), pano-gelenler?parca=kayit (yeni kayıt sayıları canlı; "o gün oynayan" saklanandan, yaşı ne olursa olsun).
   Saklanmayanlar: pano-canli (küçük, canlı), pano-oyuncu (tek oyuncu kartı, birincil anahtar), pano-gelenler-liste (sayfalı, dizinden), pano-kullanim (1 satır),
   sıralamada arama. pano-gun'da son kaydolanlar ve kayıtlı oyuncu sayısı, pano-gelenler'de yeni kayıt sayıları her istekte canlı okunur. */
// PANO D1 AZALT 1: koruma (%80) yetki denetiminden SONRA ölçülür (ayar.koruma(): lib/pano_ozet.mjs korumaDurumu). Etkinse ağır hesap yapılmaz
//   (saklanan son sonuç döner) ve yanıta koruma bilgisi eklenir. pano-kullanim her zaman koruma durumunu da verir.
export async function panoIsle(istek, db, ayar, simdi = Date.now(), A = PANO) {
  const yol = String(istek.yol || "").replace(/\/+$/, "");
  let kor = null;
  if (PANO_YOLLARI.includes(yol) && String(istek.yontem || "").toUpperCase() === "GET" && !panoYetki(istek.baslik, ayar, A) && typeof ayar.koruma === "function")
    kor = ayar._kor !== undefined ? ayar._kor : await ayar.koruma().catch(() => null);
  const o = await panoIsle0(istek, db, { ...ayar, _kor: kor }, simdi, A);
  if (o && o.govde && typeof o.govde === "object" && !Array.isArray(o.govde)) {
    if (kor && kor.aktif) o.govde = { ...o.govde, koruma: korumaBilgi(kor, o.govde.hesaplandi || o.govde.zaman || null) };
    else if (kor && yol === "/api/pano-kullanim") o.govde = { ...o.govde, koruma: { aktif: false, okunan: kor.okunan, yuzde: kor.yuzde, esik: kor.esik, kaynak: kor.kaynak, olcum: kor.olcum } };
  }
  return o;
}
async function panoIsle0(istek, db, ayar, simdi = Date.now(), A = PANO) {
  const y = istek.yontem.toUpperCase(), yol = istek.yol.replace(/\/+$/, ""), s = istek.sorgu || {};
  if (!PANO_YOLLARI.includes(yol)) return hata(404, "yol", "Uç yok.");
  if (yol === TAKIP_YOLU) {      // PANO TAKİP 1: panonun TEK yazan ucu (yıldız). Özel başlık (x-pano-anahtar) şart: başka siteden çağrılamaz.
    if (y !== "POST") return hata(405, "yontem", "Yalnız POST."); const th = panoYetki(istek.baslik, ayar, A); if (th) return th; if (!db) return hata(503, "depo", "D1 bağlaması gerekir.");
    const id = await opakCoz(String(s.k || ""), ayar.panoAnahtar); if (!id || !/^[01]$/.test(String(s.ac))) return hata(400, "k", "Oyuncu anahtarı geçersiz.");
    return await takipYaz(db, id, s.ac === "1", simdi);
  }
  if (y !== "GET") return hata(405, "yontem", "Yöntem desteklenmiyor.");
  const yh = panoYetki(istek.baslik, ayar, A); if (yh) return yh;
  const korAktif = !!(ayar._kor && ayar._kor.aktif);
  const S = korAktif ? { ...(A.sakla || SAKLA), koruma: true } : A.sakla || SAKLA, tz = String(s.taze || ""), taze = tz === "kart" ? "kart" : tz === "1", h = await anahtarKarma(ayar.panoAnahtar);
  const ox = ozetBaglam(simdi, korAktif, taze);      // PANO D1 AZALT 1: istek başına günlük özet bağlamı
  const sakla = async (anahtar, uret, tazeSn) => damgala(await sakli(db, (anahtar.startsWith("g|") || anahtar.startsWith("ro|") ? "s1|" : "h1|") + anahtar, simdi, taze, uret, tazeSn ? { ...S, tazeSn } : S), S);
  if (yol === REKLAM_PANO_YOLU) { if (!db) return reklamOku(db, s, ayar, simdi);      // D1 yoksa da yanıt verir ("bağlı değil" / "veri yok")
    return await sakla("rk|" + String(s.aralik || "") + "|" + String(s.gunden || "") + "|" + String(s.gune || "") + "|" + (ayar.reklam && ayar.reklam.bagli ? 1 : 0), () => reklamOku(db, s, ayar, simdi)); }
  if (!db) return hata(503, "depo", "D1 bağlaması gerekir.");
  if (yol === "/api/pano-kullanim") return await kullanimUcu(db, simdi);
  if (yol === SADE_YOLU) {      // PANO SADE 1: tek sayfalık özet (yalnız okur; ertesi gün dönüş için gün özetinin saklanan grafiği)
    const bugun = sadeGunTr(simdi), ar = sadeAralik(s.aralik, bugun);
    if (!ar) return hata(400, "aralik", "aralik: bugun | dun | 7 | 30");
    const g = await panoIsle({ ...istek, yol: "/api/pano-gun", sorgu: {} }, db, ayar, simdi, A).catch(() => null);
    const grafik = g && g.durum === 200 && g.govde && Array.isArray(g.govde.grafik) ? g.govde.grafik : null;
    const rk = await eksikEkle(db, reklamSatirlari(await gunOzetleri(db, TUR_RK, ar.baslangic, ar.bitis, ox)), ar.baslangic, ar.bitis);      // PANO D1 AZALT 1: reklam sayaçları günlük özetten
    return cevap(200, { ...sadeHesapla(await sadeHam(db, ar, undefined, { reklam: rk.sadeReklam }), ar, { kur: ayar.kur || SADE.kur, simdi, grafik }), bugun, zaman: simdi, ...(g && g.govde && g.govde.hesaplandi ? { grafikHesaplandi: g.govde.hesaplandi } : {}) });
  }      // PANO D1 1: bugünkü veritabanı kullanımı (canlı, 1 satır)
  if (yol === EKRAN_YOLU) return await ekranIsle(db, s, { simdi, kur: ayar.kur || SADE.kur, kurBilgi: ayar.kurBilgi || null, magazaPuan: ayar.magazaPuan || null, magazaDurum: ayar.magazaDurum || null, coz: (k) => opakCoz(k, ayar.panoAnahtar), hedef: ayar.hedef || EKRAN.kurulumHedefTl, bolumSayisi: ayar.bolumSayisi || 135,      // PANO TASARIM 3
    bilgi: await paketBilgiAl(ayar), opak: (id) => opakYap(id, ayar.panoAnahtar), ox, koruma: korAktif,
    sakla: async (anahtar, tazeSn, uret) => damgala(await sakli(db, "h1|" + anahtar, simdi, taze, uret, tazeSn ? { ...S, tazeSn } : S), S) });
  if (yol === "/api/pano-canli") return await canliUcu(db, ayar, simdi);
  if (yol === OYUNCU_SADE_YOLU) return await sakla("os|" + String(s.liste || "") + "|" + String(s.donem || "") + "|" + String(s.ara || "") + "|" + h,      // PANO D1 AZALT 1: 2 dk saklanır (koruma için de)
    async () => oyuncuSadeIsle(db, s, { simdi, bilgi: await paketBilgiAl(ayar), opak: (id) => opakYap(id, ayar.panoAnahtar), bolumSayisi: ayar.bolumSayisi || 135, ox: A.ozetKapali ? null : ox }), 120);      // PANO SADE 1: canlı + son kayıt olanlar + arama (kart özetleri)
  if (yol === "/api/pano-ulkeler") return await sakla("u|" + gunUtc(simdi), async () => cevap(200, await ulkelerUcu(db, gunUtc(simdi), gunKaydir)));      // PANO ÜLKE 1: Genel > Ülkeler (UTC günü; son 7 gün = son görülme günü)
  if (yol === AD_PANO_YOLU) return await sakla("ad|" + String(s.sayfa || "") + "|" + h, () => adlarIsle(db, s, simdi, (id) => opakYap(id, ayar.panoAnahtar)));
  if (GELENLER_YOLLARI.includes(yol)) {      // kendi gün denetimi (Türkiye günü): gunAl'dan ÖNCE
    const G = A.gelenler || GELENLER, opak = (id) => opakYap(id, ayar.panoAnahtar), uzun = String(s.aralik) === "30";
    if (yol === "/api/pano-gelenler-liste") {      // PANO SÜRÜM 1: listeye platform + derleme ve "sur"
      const b = await paketBilgiAl(ayar);
      return await gelenlerIsle(yol, db, s, simdi, opak, G, { cihaz: (idler) => cihazlar(db, idler), sur: (e, c) => surumDis(e, c, b), detay: (idler) => oyuncuDetaylari(db, idler) });      // PANO OYUNCU DETAY 1: + detay
    }
    // yeni kayıt sayıları canlı (sira_kod, dizinden; 30 sn / 5 dk örnek belleği eskisi gibi); "o gün oynayan" (oynama taraması) saklanır
    const parcaKayit = String(s.parca || "") === "kayit", So = parcaKayit ? { ...S, tazeSn: Number.MAX_SAFE_INTEGER } : S;      // PANO KART YENİLE 1
    const ek = { oynayan: async (ilk, bugun, hesapla) => sakli(db, "glo|" + ilk + "|" + bugun, simdi, parcaKayit ? false : taze, hesapla, So) };
    const o = taze || parcaKayit ? await gelenlerIsle(yol, db, s, simdi, opak, G, ek)
      : await bellekli(db, "gl|" + String(s.aralik || "") + "|" + String(s.gun || "") + "|" + h, uzun ? G.bellekUzunSn : G.bellekSn, simdi, () => gelenlerIsle(yol, db, s, simdi, opak, G, ek));
    return o.durum === 200 && o.govde && o.govde.oynayanHesap ? { ...o, govde: { ...o.govde, hesaplandi: o.govde.oynayanHesap.zaman, kaynak: o.govde.oynayanHesap.kaynak, korundu: o.govde.oynayanHesap.korundu,
      sonrakiHesap: o.govde.oynayanHesap.zaman + S.tazeSn * 1000, korumaSn: S.korumaSn, canliAlanlar: ["yeniKayit", "ilkSkor", "oneriAd"] } } : o;
  }
  const a = { ...ayar, saklamaGun: ayar.saklamaGun || saklamaGunu(OYNAMA), bolumSayisi: ayar.bolumSayisi || 135, ox: A.ozetKapali ? null : ox };      // PANO D1 AZALT 1: A.ozetKapali yalnız testte (eski yol ile karşılaştırma)
  const z = gunAl(s, simdi, A); if (z.hata) return z.hata;
  let donemAnahtari = "";
  if (["/api/pano-oyuncular", "/api/pano-bolumler", REKLAM_OYUN_YOLU].includes(yol)) {
    const donem = panoDonem(s, z, A);
    if (donem === false) return hata(400, "aralik", "Başlangıç ve bitiş son 30 gün içinde olmalı.");
    if (donem) {
      Object.assign(z, donem, { gun: donem.gune });
      donemAnahtari = "|" + donem.gunden + ".." + donem.gune;
    }
  }
  try {
    if (yol === "/api/pano-gun") {
      if (String(s.parca || "") === "sonkayit") return await sonKayitUcu(db, z, a, A, simdi);
      const o = await sakla("g|" + z.gun + "|" + z.bugun + "|" + a.bolumSayisi + "|" + h, async () => {
        const r = await gunHesap(db, z, a, A);
        if (r.durum === 200 && r.liste) await sakliYaz(db, olAnahtar(z, a), simdi, r.liste, S);      // günün oyuncu listesi de (pano-oyuncular aynı hesabı tekrarlamasın)
        return { durum: r.durum, govde: r.govde };
      });
      return o.durum === 200 ? { durum: 200, govde: await gunCanli(db, o.govde, a, A, simdi) } : o;
    }
    if (yol === "/api/pano-oyuncular") return await sakla("oyl|" + z.gun + "|" + z.bugun + "|" + JSON.stringify(Object.entries(s).filter(([k]) => k !== "taze").sort(([x], [y]) => (x < y ? -1 : 1))) + "|" + h,      // PANO D1 AZALT 1: sayfa 2 dk saklanır
      async () => { const o = await oyuncularUcu(db, s, z, a, A, simdi, taze); return o.durum === 200 ? { durum: 200, govde: o.govde } : o; }, 120);
    if (yol === REKLAM_OYUN_YOLU) return await sakla("ro|" + z.gun + "|" + z.bugun + "|" + String(s.aralik || "") + "|" + h + donemAnahtari,
      async () => { const r = await reklamOyunUcu(db, s, z, (id) => opakYap(id, a.panoAnahtar), (idler) => adlar(db, idler, A), A.reklamOyun || REKLAM_OYUN);
        if(r.durum===200) r.govde.satin = await satinOzet(db,z.bugun); return r; });
    if (yol === "/api/pano-oyuncu") return await oyuncuUcu(db, s, z, a, A);
    if (yol === "/api/pano-bolumler") return await sakla("b|" + z.gun + "|" + z.bugun + "|" + (s.aralik === undefined || s.aralik === "" ? String(A.bolumGun) : String(s.aralik)) + "|" + a.bolumSayisi + donemAnahtari, () => bolumlerUcu(db, s, z, a, A));      // aralık yok = 30 (aynı anahtar)
    if (!araAl(s, A)) return await sakla("s|" + z.gun + "|" + z.bugun + "|" + (String(s.yeni || "") === "1" ? 1 : 0) + "|" + String(s.sayfa || "") + "|" + h, () => siralamaUcu(db, s, z, a, A));
    return await siralamaUcu(db, s, z, a, A);
  } catch (e) {
    // oynama tabloları hiç kurulmamışsa 0 göstermek yerine açıkça söylenir
    if (/no such (table|index|view): *(main\.)?oynama/i.test(String(e && e.message))) return hata(503, "veri-yok", "Oynama kaydı tablosu henüz yok.");
    throw e;
  }
}
