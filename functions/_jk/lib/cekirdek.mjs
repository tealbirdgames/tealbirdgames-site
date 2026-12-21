import { adUygunsuz } from "./adfiltre.mjs";
// BUZ KIRICI — KAPALI BETA SIRALAMA SUNUCUSU (çekirdek). SAF İŞLEVLER: ağ yok, Netlify yok; depo dışarıdan verilir.
// Netlify Functions bunu çağırır (netlify/functions/api.mjs); birim test `node test/birim.mjs` ile yerelde koşar.
//
// BİLİNEN ZAYIFLIK (açık yazıldı): istemci skoru KENDİSİ bildiriyor. Sunucu yalnız makul sınırları denetler (bölüm sayısından büyük skor,
// bölüm başına en çok 3 yıldız, skor geri gitmez, kimlik başına hız sınırı). Kararlı biri yine de "makul ama uydurma" skor yollayabilir.
// Arkadaş betası için yeterli; mağazada Play Games / Game Center sıralamasına geçilecek.

export const VARSAYILAN = {
  bolumSayisi: 135,            // oyundaki bölüm sayısı (ekonomi.js > bolumSayisi ile AYNI tutulur). Skor: bolum ≤ bolumSayisi + 1
  enCokOyuncu: 0,             // OYUN 24: beta tavanı KALDIRILDI (0 = sınırsız). > 0 verilirse eski davranış: o sayıdan sonra kayıt alınmaz (bütün kayıtları sayar; yalnız küçük kapalı denemeler için)
  gunlukKayitSinir: 20000,    // OYUN 24: bütün dünyadan bir günde (UTC) en çok kaç YENİ oyuncu. Sel koruması; 0 = sınırsız
  gunlukYazmaSinir: 1500,     // OYUN 24: bir kimlik bir günde (UTC) en çok kaç yazma isteği yapabilir (dakikalık sınıra ek). 0 = sınırsız
  listeSinir: 100,            // sıralamada en çok kaç satır
  avatarEnCokBayt: 20480,     // 20 KB
  avatarEnCokKenar: 256,      // JPEG'in kenarı bundan büyük olamaz (istemci 128 yollar)
  yazmaSinir: { pencereMs: 60000, adet: 30 },     // kimlik başına dakikada en çok 30 yazma
  kayitSinir: { pencereMs: 3600000, adet: 10 },   // IP başına saatte en çok 10 yeni kayıt
  yoneticiAnahtar: "",        // ortam değişkeni YONETICI_ANAHTAR; ≥24 karakter değilse yönetici ucu KAPALI
  izinliKoken: "*"            // CORS; çerez/kimlik bilgisi kullanılmaz
};

// ---------- ad doğrulama ve süzgeç ----------
const TR = { "ı": "i", "İ": "i", "ş": "s", "Ş": "s", "ç": "c", "Ç": "c", "ğ": "g", "Ğ": "g", "ö": "o", "Ö": "o", "ü": "u", "Ü": "u" };
const LEET = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i" };
// Kısa (≤3) kelimeler yalnız TAM KELİME olarak; uzunlar içinde geçse de yakalanır. Basit bir süzgeçtir, tam koruma değildir.
export function adNormal(ad) {
  let s = String(ad).replace(/[İıŞşÇçĞğÖöÜü]/g, (c) => TR[c]).toLowerCase();
  s = s.replace(/[0134578@$!]/g, (c) => LEET[c] || c);
  return s;
}
export function adSuzgec(ad) { return adUygunsuz(ad); }      // HIRS 1: bütün diller (lib/adfiltre.mjs; oyundaki profil.js ile aynı gövde)
export function adDogrula(ham) {                          // → { ok, ad } | { ok:false, neden }
  if (typeof ham !== "string") return { ok: false, neden: "Ad yazılmamış." };
  const ad = ham.normalize("NFC").replace(/\s+/g, " ").trim();
  if (!ad) return { ok: false, neden: "Ad boş olamaz." };
  const harf = (ad.match(/\p{L}/gu) || []).length, uz = [...ad].length;
  if (uz < 2) return { ok: false, neden: "Ad en az 2 karakter olmalı." };
  if (uz > 16) return { ok: false, neden: "Ad en çok 16 karakter olabilir." };
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} _.\-]*$/u.test(ad)) return { ok: false, neden: "Yalnız harf, rakam, boşluk, _ . - kullan." };
  if (harf < 2) return { ok: false, neden: "Adda en az 2 harf olmalı." };
  if (adSuzgec(ad)) return { ok: false, neden: "Bu ad uygun değil." };
  return { ok: true, ad };
}

// ---------- kimlik, anahtar, karma ----------
export const KIMLIK_RE = /^[a-z0-9]{16,32}$/;
export const ANAHTAR_RE = /^[A-Za-z0-9_-]{32,64}$/;
export async function karma(metin) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(metin));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
// OYUN 29: IP sayacı için GÜNLÜK (UTC) rastgele tuz. Depoda "tuz:<gün>" satırında durur; ilk gereken istek üretir. Bakım, dünden eski tuzları siler:
// tuz silinince o günün karmaları hiçbir yolla IP'ye geri çevrilemez.
export async function gunTuzu(depo, gun) {
  const a = "tuz:" + gun, v = await depo.al(a);
  if (v && typeof v.t === "string" && v.t.length >= 32) return v.t;
  const b = new Uint8Array(32); crypto.getRandomValues(b);
  const kendi = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  await depo.yaz(a, { t: kendi });
  const son = await depo.al(a);                                // aynı anda iki istek üretirse: depoda kalan geçerlidir
  return son && typeof son.t === "string" && son.t.length >= 32 ? son.t : kendi;
}
function esitZamanli(a, b) { if (a.length !== b.length) return false; let f = 0; for (let i = 0; i < a.length; i++) f |= a.charCodeAt(i) ^ b.charCodeAt(i); return f === 0; }

// ---------- JPEG denetimi (yalnız JPEG, boyut sınırı, EXIF yok) ----------
export function jpegDogrula(bayt, sinir = VARSAYILAN) {          // bayt: Uint8Array → { ok, neden?, en?, boy? }
  if (!(bayt instanceof Uint8Array) || bayt.length < 125) return { ok: false, neden: "Resim geçersiz." };
  if (bayt.length > sinir.avatarEnCokBayt) return { ok: false, neden: "Resim en çok " + Math.round(sinir.avatarEnCokBayt / 1024) + " KB olabilir." };
  if (bayt[0] !== 0xff || bayt[1] !== 0xd8 || bayt[2] !== 0xff) return { ok: false, neden: "Yalnız JPEG." };
  let i = 2, en = 0, boy = 0;
  while (i + 4 < bayt.length) {
    if (bayt[i] !== 0xff) return { ok: false, neden: "Resim bozuk." };
    const m = bayt[i + 1]; if (m === 0xd9 || m === 0xda) break;
    const uz = (bayt[i + 2] << 8) | bayt[i + 3]; if (uz < 2) return { ok: false, neden: "Resim bozuk." };
    if (m === 0xe1 && String.fromCharCode(bayt[i + 4], bayt[i + 5], bayt[i + 6], bayt[i + 7]) === "Exif") return { ok: false, neden: "Resimde konum/EXIF bilgisi var." };
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { boy = (bayt[i + 5] << 8) | bayt[i + 6]; en = (bayt[i + 7] << 8) | bayt[i + 8]; }
    i += 2 + uz;
  }
  if (!en || !boy) return { ok: false, neden: "Resim boyutu okunamadı." };
  if (en > sinir.avatarEnCokKenar || boy > sinir.avatarEnCokKenar) return { ok: false, neden: "Resim çok büyük (en çok " + sinir.avatarEnCokKenar + " px)." };
  return { ok: true, en, boy };
}
export function base64Coz(s) { const bin = atob(s); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; }

// ---------- sıralama: önce bölüm, sonra yıldız, sonra erken ulaşan ----------
export function sirala(liste) {
  return liste.slice().sort((a, b) => b.bolum - a.bolum || b.yildiz - a.yildiz || a.bolumZamani - b.bolumZamani || (a.id < b.id ? -1 : 1));
}
// haftalık sıralama: hafta = haftanın PAZARTESİ günü (YYYY-AA-GG). Puan = haftalık turnuvada 5 bölümün en iyi kalan top toplamı (istemci bildirir; en çok 400; hafta içinde geri gitmez).
export const HAFTA_RE = /^\d{4}-\d{2}-\d{2}$/;
export function haftaGunSayi(a) { const p = a.split("-"); return Math.floor(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000); }
export function haftaAnahtarUtc(ms) { const d = new Date(ms), g = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - g); return d.toISOString().slice(0, 10); }
export function haftaSirala(liste, hafta) {
  return liste.filter((o) => o.hafta && o.hafta.id === hafta && o.hafta.puan > 0).sort((a, b) => b.hafta.puan - a.hafta.puan || b.bolum - a.bolum || (a.hafta.zaman || 0) - (b.hafta.zaman || 0) || (a.id < b.id ? -1 : 1));
}
// SONSUZ KULE sıralaması (ARA 10): kule = { id: hafta, kat, zaman }; kat en çok 300, hafta içinde geri gitmez. Eski kayıtlar/istemciler etkilenmez (alan isteğe bağlı).
export function kuleSirala(liste, hafta) {
  return liste.filter((o) => o.kule && o.kule.id === hafta && o.kule.kat > 0).sort((a, b) => b.kule.kat - a.kule.kat || (a.kule.zaman || 0) - (b.kule.zaman || 0) || (a.id < b.id ? -1 : 1));
}
const genel = (o) => ({ id: o.id, ad: o.ad, bolum: o.bolum, yildiz: o.yildiz, avatar: o.avatar ? (o.avatar.tur === "resim" ? { tur: "hazir", id: VARSAYILAN_AVATAR } : o.avatar) : null });      // ARA 13: fotoğraf avatarlar gösterilmez; eski "resim" kayıtları hazır varsayılana düşer
const VARSAYILAN_AVATAR = "h1";

// ---------- hız sınırı ----------
export function hizSinir(kayit, simdi, sinir) {            // kayit: {pencere, say} → { izin, yeni }
  let p = kayit && kayit.pencere || 0, s = kayit && kayit.say || 0;
  if (simdi - p >= sinir.pencereMs) { p = simdi; s = 0; }
  if (s >= sinir.adet) return { izin: false, yeni: { pencere: p, say: s } };
  return { izin: true, yeni: { pencere: p, say: s + 1 } };
}

const HAZIR_RE = /^h([1-9]|1[0-2])$/;
const cevap = (durum, govde) => ({ durum, govde });
const hata = (durum, kod, mesaj) => ({ durum, govde: { ok: false, hata: kod, mesaj } });

/* istek: { yontem, yol, sorgu:{}, baslik:{küçük harf}, govde, ip }.  depo: { al(k), yaz(k,v), sil(k), listele(onek) } (değerler JSON).  */
export async function isle(istek, depo, ayarKismi = {}, simdi = Date.now()) {
  const A = { ...VARSAYILAN, ...ayarKismi }, y = istek.yontem.toUpperCase(), yol = istek.yol.replace(/\/+$/, "") || "/", g = istek.govde || {};
  if (y === "OPTIONS") return cevap(204, null);
  async function kimlikDogrula() {                           // → { kayit } | { hata }
    if (!KIMLIK_RE.test(String(g.id || "")) || !ANAHTAR_RE.test(String(g.anahtar || ""))) return { hata: hata(400, "kimlik", "Kimlik ya da anahtar geçersiz.") };
    const kayit = await depo.al("oyuncu:" + g.id); if (!kayit) return { hata: hata(404, "yok", "Oyuncu kayıtlı değil.") };
    if (!esitZamanli(kayit.anahtarKarma, await karma(g.anahtar))) return { hata: hata(403, "anahtar", "Anahtar uyuşmuyor.") };
    const h = hizSinir(kayit.hiz, simdi, A.yazmaSinir); if (!h.izin) return { hata: hata(429, "hiz", "Çok sık istek. Biraz bekle.") };
    kayit.hiz = h.yeni;
    if (A.gunlukYazmaSinir > 0) {                              // OYUN 24: kimlik başına günlük tavan (sayaç oyuncunun kendi kaydında; ek okuma/yazma yok)
      const gun = new Date(simdi).toISOString().slice(0, 10), gs = kayit.gunSay && kayit.gunSay.gun === gun ? kayit.gunSay.say : 0;
      if (gs >= A.gunlukYazmaSinir) return { hata: hata(429, "gunluk", "Bugünlük istek sınırı doldu.") };
      kayit.gunSay = { gun, say: gs + 1 };
    }
    return { kayit };
  }

  if (y === "GET" && yol === "/api/liste") {
    const anahtarlar = await depo.listele("oyuncu:"), hepsi = [];
    for (const k of anahtarlar) { const o = await depo.al(k); if (o) hepsi.push(o); }
    const kh = istek.sorgu && istek.sorgu.kule;
    if (kh !== undefined && kh !== "") {                    // GET /api/liste?kule=YYYY-AA-GG : o haftanın en yüksek katı
      if (!HAFTA_RE.test(String(kh)) || Math.abs(haftaGunSayi(String(kh)) - haftaGunSayi(haftaAnahtarUtc(simdi))) > 8) return hata(400, "hafta", "Hafta geçersiz.");
      const ks = kuleSirala(hepsi, String(kh));
      return cevap(200, { ok: true, hafta: String(kh), toplam: ks.length, oyuncular: ks.slice(0, A.listeSinir).map((o) => ({ ...genel(o), kat: o.kule.kat })), zaman: simdi });
    }
    const hf = istek.sorgu && istek.sorgu.hafta;
    if (hf !== undefined && hf !== "") {                    // GET /api/liste?hafta=YYYY-AA-GG : yalnız o haftanın puanı olanlar
      if (!HAFTA_RE.test(String(hf)) || Math.abs(haftaGunSayi(String(hf)) - haftaGunSayi(haftaAnahtarUtc(simdi))) > 8) return hata(400, "hafta", "Hafta geçersiz.");
      const hs = haftaSirala(hepsi, String(hf));
      return cevap(200, { ok: true, hafta: String(hf), toplam: hs.length, oyuncular: hs.slice(0, A.listeSinir).map((o) => ({ ...genel(o), haftaPuan: o.hafta.puan })), zaman: simdi });
    }
    const s = sirala(hepsi);
    return cevap(200, { ok: true, toplam: s.length, oyuncular: s.slice(0, A.listeSinir).map(genel), zaman: simdi });
  }
  if (y === "GET" && yol === "/api/avatar") {
    const id = String(istek.sorgu && istek.sorgu.id || ""); if (!KIMLIK_RE.test(id)) return hata(400, "kimlik", "Kimlik geçersiz.");
    const v = await depo.al("avatar:" + id); if (!v) return hata(404, "yok", "Resim yok.");
    return { durum: 200, ikili: { tur: "image/jpeg", base64: v.base64 } };
  }
  if (y !== "POST") return hata(y === "GET" ? 404 : 405, y === "GET" ? "yol" : "yontem", "Uç yok ya da yöntem desteklenmiyor.");

  if (yol === "/api/kaydol") {
    if (!KIMLIK_RE.test(String(g.id || "")) || !ANAHTAR_RE.test(String(g.anahtar || ""))) return hata(400, "kimlik", "Kimlik ya da anahtar geçersiz.");
    const ad = adDogrula(g.ad); if (!ad.ok) return hata(400, "ad", ad.neden);
    const var_ = await depo.al("oyuncu:" + g.id), kar = await karma(g.anahtar);
    if (var_) {                                              // aynı kimlik: yalnız anahtar uyuşursa ad değişir
      if (!esitZamanli(var_.anahtarKarma, kar)) return hata(403, "anahtar", "Anahtar uyuşmuyor.");
      const h = hizSinir(var_.hiz, simdi, A.yazmaSinir); if (!h.izin) return hata(429, "hiz", "Çok sık istek. Biraz bekle.");
      var_.hiz = h.yeni; var_.ad = ad.ad; await depo.yaz("oyuncu:" + g.id, var_); return cevap(200, { ok: true, oyuncu: genel(var_) });
    }
    // OYUN 29: IP düz karmayla saklanmaz (IPv4 için kaba kuvvetle geri çözülebiliyordu). karma = SHA-256(günün tuzu | ip); satır adı "ipg:<gün>:<karma>".
    // Gün (UTC) dönünce yeni tuz, yeni satır: sayaç sıfırlanır. Eski günlerin satırları ve tuzları günlük bakımda silinir (siralama.mjs ipBakim).
    const ipGun = new Date(simdi).toISOString().slice(0, 10);
    const ipAnahtar = "ipg:" + ipGun + ":" + (await karma((await gunTuzu(depo, ipGun)) + "|" + String(istek.ip || "bilinmiyor"))).slice(0, 24), ipH = hizSinir(await depo.al(ipAnahtar), simdi, A.kayitSinir);
    if (!ipH.izin) return hata(429, "hiz", "Bu bağlantıdan çok sayıda kayıt yapıldı.");
    if (A.enCokOyuncu > 0 && (await depo.listele("oyuncu:")).length >= A.enCokOyuncu) return hata(507, "dolu", "Beta listesi dolu.");
    if (A.gunlukKayitSinir > 0) {                              // OYUN 24: günlük toplam yeni kayıt tavanı (tek sayaç satırı; bütün kayıtlar okunmaz)
      const ga = "sayac:kayit:" + new Date(simdi).toISOString().slice(0, 10), gk = (await depo.al(ga)) || { say: 0 };
      if (gk.say >= A.gunlukKayitSinir) return hata(429, "gunluk-kayit", "Bugün çok fazla yeni oyuncu katıldı. Yarın yeniden dene.");
      await depo.yaz(ga, { say: gk.say + 1 });
    }
    await depo.yaz(ipAnahtar, ipH.yeni);
    const o = { id: g.id, anahtarKarma: kar, ad: ad.ad, bolum: 1, yildiz: 0, bolumZamani: simdi, avatar: null, olusturma: simdi, hiz: { pencere: simdi, say: 1 } };
    await depo.yaz("oyuncu:" + g.id, o); return cevap(200, { ok: true, oyuncu: genel(o) });
  }
  if (yol === "/api/skor") {
    const d = await kimlikDogrula(); if (d.hata) return d.hata; const o = d.kayit;
    const b = g.bolum, s = g.yildiz;
    if (!Number.isInteger(b) || !Number.isInteger(s) || b < 1 || s < 0) return hata(400, "skor", "Skor geçersiz.");
    if (b > A.bolumSayisi + 1) return hata(422, "skor", "Bölüm sayısından büyük skor.");
    if (s > 3 * (b - 1)) return hata(422, "skor", "Yıldız sayısı bölümle uyuşmuyor.");
    if (b > o.bolum) { o.bolum = b; o.bolumZamani = simdi; }
    if (s > o.yildiz) o.yildiz = s;
    if (s > 3 * (o.bolum - 1)) o.yildiz = 3 * (o.bolum - 1);
    if (g.hafta !== undefined) {                              // haftalık puan (isteğe bağlı alan; eski istemci yollamazsa dokunulmaz)
      const hy = g.haftaPuan;
      if (!HAFTA_RE.test(String(g.hafta)) || !Number.isInteger(hy) || hy < 0) return hata(400, "hafta", "Hafta puanı geçersiz.");
      if (Math.abs(haftaGunSayi(String(g.hafta)) - haftaGunSayi(haftaAnahtarUtc(simdi))) > 8) return hata(422, "hafta", "Hafta bu zamana uymuyor.");
      if (hy > 400) return hata(422, "hafta", "Hafta puanı çok büyük (en çok 400).");
      if (!o.hafta || o.hafta.id !== g.hafta) o.hafta = { id: String(g.hafta), puan: hy, zaman: simdi };
      else if (hy > o.hafta.puan) { o.hafta.puan = hy; o.hafta.zaman = simdi; }        // puan geri gitmez
    }
    if (g.kule !== undefined) {                               // Sonsuz Kule: haftanın en yüksek katı (isteğe bağlı alan)
      const kk = g.kuleKat;
      if (!HAFTA_RE.test(String(g.kule)) || !Number.isInteger(kk) || kk < 0) return hata(400, "kule", "Kule katı geçersiz.");
      if (Math.abs(haftaGunSayi(String(g.kule)) - haftaGunSayi(haftaAnahtarUtc(simdi))) > 8) return hata(422, "kule", "Hafta bu zamana uymuyor.");
      if (kk > 300) return hata(422, "kule", "Kule katı çok büyük (en çok 300).");
      if (!o.kule || o.kule.id !== g.kule) o.kule = { id: String(g.kule), kat: kk, zaman: simdi };
      else if (kk > o.kule.kat) { o.kule.kat = kk; o.kule.zaman = simdi; }
    }
    await depo.yaz("oyuncu:" + o.id, o); return cevap(200, { ok: true, oyuncu: genel(o) });
  }
  if (yol === "/api/avatar") {
    const d = await kimlikDogrula(); if (d.hata) return d.hata; const o = d.kayit;
    if (g.jpegBase64 !== undefined && g.jpegBase64 !== null && g.jpegBase64 !== "") {
      return hata(410, "resim-kapali", "Resim yükleme kapatıldı. Hazır avatarlardan birini seç.");      // ARA 13 (Onur): yeni yükleme kabul edilmez; kayıt değişmez
    } else if (g.hazir) {
      if (!HAZIR_RE.test(String(g.hazir))) return hata(400, "avatar", "Hazır avatar geçersiz.");
      await depo.sil("avatar:" + o.id); o.avatar = { tur: "hazir", id: g.hazir };
    } else { await depo.sil("avatar:" + o.id); o.avatar = null; }      // resmi kaldır
    await depo.yaz("oyuncu:" + o.id, o); return cevap(200, { ok: true, oyuncu: genel(o) });
  }
  if (yol === "/api/sil") {                                  // "verimi sil": kendi kaydını ve resmini siler
    const d = await kimlikDogrula(); if (d.hata) return d.hata;
    await depo.sil("oyuncu:" + d.kayit.id); await depo.sil("avatar:" + d.kayit.id); return cevap(200, { ok: true });
  }
  if (yol === "/api/yonetici-sil") {                         // gizli anahtarlı uç: uygunsuz oyuncuyu siler
    if (String(A.yoneticiAnahtar).length < 24) return hata(503, "kapali", "Yönetici ucu kapalı (YONETICI_ANAHTAR tanımlı değil).");
    const ver = String(istek.baslik && istek.baslik["x-yonetici-anahtar"] || "");
    if (!esitZamanli(ver, String(A.yoneticiAnahtar))) return hata(403, "yetki", "Yetkisiz.");
    if (!KIMLIK_RE.test(String(g.id || ""))) return hata(400, "kimlik", "Kimlik geçersiz.");
    await depo.sil("oyuncu:" + g.id); await depo.sil("avatar:" + g.id); return cevap(200, { ok: true });
  }
  return hata(404, "yol", "Uç yok.");
}

// bellek deposu (test ve yerel deneme)
export function bellekDeposu() {
  const m = new Map();
  return { al: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), yaz: async (k, v) => { m.set(k, JSON.stringify(v)); }, sil: async (k) => { m.delete(k); },
    listele: async (onek) => [...m.keys()].filter((k) => k.startsWith(onek)), _m: m };
}
