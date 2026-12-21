// KNOCK SHOT — İLERLEME YEDEĞİ + KURTARMA KODU ("sonnet yedek 1").
// NEDEN: kayıt yalnız cihazdaydı; uygulamayı silip kuran oyuncunun ilerlemesi gidiyordu.
// AYRI DOSYA: lib\cekirdek.mjs (956887fb…) DEĞİŞMEZ; çekirdeğin `depo` tablosundan yalnız "oyuncu:<kimlik>" OKUNUR (anahtar denetimi) ve günlük IP tuzu kullanılır.
// Yalnız D1'de çalışır (KV'de uçlar 503 "depo" döner).
//
// UÇLAR (hepsi POST, gövde JSON):
//   /api/yedek-yaz   { id, anahtar, onceki, damga, sema, veri, kod?, askida?, zorla?, gorulen? } → { ok, sira, zaman, ozet, kod }   | 409 "eski" { sunucu: { sira, zaman, ozet } }
//   /api/yedek-oku   { id, anahtar, ozetYalniz? }                                        → { ok, var, sira, zaman, sema, ozet, veri? }
//   /api/yedek-sil   { id, anahtar }                                                     → { ok, silindi }   ("Verilerimi sil": sıralamaya katılmamış oyuncunun yedeği de silinebilsin)
//   /api/yedek-geri  { kod }                                                             → { ok, id, anahtar, sira, zaman, sema, ozet, veri }   (kimlik GEREKMEZ: yeni kurulan cihaz)
//
// SAKLANAN: oyuncunun buzkirici.* kayıt anahtarları (tek paket, JSON), sıra numarası, özet (bölüm, yıldız, altın), zaman.
// SAKLANMAYAN: gizli anahtarın kendisi (yalnız karması + kurtarma koduyla şifrelenmiş hâli), kurtarma kodunun kendisi (yalnız karması), IP (yalnız günlük tuzlu karma, yanlış kod sayacı için).
//   Sunucu, içinde `profil.anahtar` ya da `yedek.kod` bulunan bir paketi REDDEDER ("gizli"): istemci bunları göndermeden önce çıkarır.
// SIRA NUMARASI: her kabul edilen yazma sira'yı 1 artırır. İstemci "onceki" = bildiği son sıra ile yazar; sunucudaki sıra başkaysa (başka cihaz daha yeni yazmış) 409 "eski".
//   Yanıtı kaybolan yazma yinelenirse aynı "damga" ile gelir → yeniden yazılmaz, 200 döner (tekrar güvenli).
//   Yanıtını alamadığı yazmaların damgalarını istemci "askida" dizisinde yollar: sunucudaki son yazma onlardan biriyse o yazma BU cihazındır, sıra uyuşmasa da çakışma sayılmaz.
//   Oyuncu iki özeti görüp "bu cihaz kalsın" derse istemci zorla:true + gorulen:<gördüğü sunucu sırası> yollar.
import { karma, KIMLIK_RE, ANAHTAR_RE, gunTuzu } from "./cekirdek.mjs";

export const YEDEK = {
  govdeEnCokBayt: 262144,      // POST gövdesi (işlev bu uçlarda 32 KB yerine bunu uygular)
  veriEnCokBayt: 200000,       // paketin (veri) JSON boyu
  anahtarEnCok: 8,             // pakette en çok kaç kayıt anahtarı
  semaEnAz: 1, semaEnCok: 1,   // paket şeması (istemci YEDEK şema numarası). Aralık dışı → 400 "sema"
  kayitSurumEnCok: 50,         // buzkirici.arayuz.kayit içindeki "surum" üst sınırı (bugün 3)
  gunlukYazma: 120,            // oyuncu başına sunucu günü (UTC) başına en çok yazma
  gunlukOkuma: 60,             // oyuncu başına gün başına en çok okuma
  gunlukKodDegisim: 5,         // oyuncu başına gün başına en çok kurtarma kodu değişimi
  kodDenemeIp: 10,             // bir IP'den gün başına en çok YANLIŞ kod
  kodDenemeToplam: 5000        // bütün dünyadan gün başına en çok YANLIŞ kod (sel koruması)
};
export const YEDEK_YOLLARI = ["/api/yedek-yaz", "/api/yedek-oku", "/api/yedek-geri", "/api/yedek-sil"];
export const ANA_ANAHTAR = "buzkirici.arayuz.kayit";
export const SEMA_YEDEK = [
  "CREATE TABLE IF NOT EXISTS yedek (id TEXT PRIMARY KEY, anahtar_karma TEXT NOT NULL, sira INTEGER NOT NULL, damga TEXT NOT NULL, sema INTEGER NOT NULL, zaman INTEGER NOT NULL, bayt INTEGER NOT NULL, bolum INTEGER NOT NULL, yildiz INTEGER NOT NULL, altin INTEGER NOT NULL, veri TEXT NOT NULL, kod_karma TEXT, kod_sifreli TEXT, kod_zaman INTEGER, gun TEXT NOT NULL, yaz_say INTEGER NOT NULL DEFAULT 0, oku_say INTEGER NOT NULL DEFAULT 0, kod_say INTEGER NOT NULL DEFAULT 0)",
  "CREATE UNIQUE INDEX IF NOT EXISTS yedek_kod ON yedek (kod_karma)",
  "CREATE TABLE IF NOT EXISTS yedek_deneme (k TEXT PRIMARY KEY, gun TEXT NOT NULL, say INTEGER NOT NULL)"
];
const kurulu = new WeakSet();
async function hazir(db) { if (kurulu.has(db)) return; await db.batch(SEMA_YEDEK.map((s) => db.prepare(s))); kurulu.add(db); }

const cevap = (durum, govde) => ({ durum, govde });
const hata = (durum, kod, mesaj, ek) => ({ durum, govde: { ok: false, hata: kod, mesaj, ...(ek || {}) } });
export const gunUtc = (ms) => new Date(ms).toISOString().slice(0, 10);
function esit(a, b) { if (a.length !== b.length) return false; let f = 0; for (let i = 0; i < a.length; i++) f |= a.charCodeAt(i) ^ b.charCodeAt(i); return f === 0; }
const tam = (v, en_az, en_cok) => Number.isInteger(v) && v >= en_az && v <= en_cok;
const baytSay = (s) => new TextEncoder().encode(s).length;

// ---------- kurtarma kodu ----------
// 16 karakter, 31 harflik alfabe (karışan I L O 0 1 yok) ≈ 79 bit. Gösterim: XXXX-XXXX-XXXX-XXXX. Girişte küçük harf, boşluk ve tire hoş görülür.
export const KOD_ALFABE = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const KOD_RE = /^[A-HJKMNP-Z2-9]{16}$/;
export function kodNormal(s) { const k = String(s == null ? "" : s).toUpperCase().replace(/[\s\-_.]/g, ""); return KOD_RE.test(k) ? k : null; }
export const kodKarma = (kod) => karma("knockshot-kurtarma-1|" + kod);
const b64 = (u8) => { let s = ""; for (const x of u8) s += String.fromCharCode(x); return btoa(s); };
const b64Coz = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function sifreAnahtari(kod, id) {
  const ham = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("knockshot-kurtarma-sifre-1|" + kod + "|" + id));
  return crypto.subtle.importKey("raw", ham, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}
// oyuncunun gizli anahtarı, kurtarma kodundan türetilen anahtarla (AES-GCM) şifrelenir: sunucuda kod da anahtar da düz durmaz; kod gelince çözülür
export async function anahtarSifrele(kod, id, anahtar) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), s = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await sifreAnahtari(kod, id), new TextEncoder().encode(anahtar)));
  const hepsi = new Uint8Array(12 + s.length); hepsi.set(iv, 0); hepsi.set(s, 12); return b64(hepsi);
}
export async function anahtarCoz(kod, id, sifreli) {
  try { const h = b64Coz(sifreli); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: h.slice(0, 12) }, await sifreAnahtari(kod, id), h.slice(12))); } catch (e) { return null; }
}

// ---------- paket doğrulama (SAF işlev) ----------
const ANAHTAR_AD_RE = /^buzkirici[._][A-Za-z0-9._-]{1,48}$/;
const DAMGA_RE = /^[A-Za-z0-9_-]{8,40}$/;
/* → { ok:true, metin, bayt, ozet:{bolum,yildiz,altin} } | { ok:false, kod, neden } */
export function yedekDogrula(g, A = YEDEK) {
  if (!tam(g.sema, 1, 1000000)) return { ok: false, kod: "bicim", neden: "sema sayı değil" };
  if (g.sema < A.semaEnAz || g.sema > A.semaEnCok) return { ok: false, kod: "sema", neden: "Bu yedek şeması desteklenmiyor (" + g.sema + ")." };
  if (!tam(g.onceki, 0, 2147483647)) return { ok: false, kod: "bicim", neden: "onceki" };
  if (!DAMGA_RE.test(String(g.damga || ""))) return { ok: false, kod: "bicim", neden: "damga" };
  if (g.askida !== undefined && !(Array.isArray(g.askida) && g.askida.length <= 8 && g.askida.every((x) => typeof x === "string" && DAMGA_RE.test(x)))) return { ok: false, kod: "bicim", neden: "askida" };
  const v = g.veri;
  if (!v || typeof v !== "object" || Array.isArray(v)) return { ok: false, kod: "bicim", neden: "veri nesne değil" };
  const adlar = Object.keys(v);
  if (adlar.length < 1 || adlar.length > A.anahtarEnCok) return { ok: false, kod: "bicim", neden: "anahtar sayısı" };
  for (const a of adlar) { if (!ANAHTAR_AD_RE.test(a)) return { ok: false, kod: "bicim", neden: "anahtar adı: " + a.slice(0, 40) }; if (typeof v[a] !== "string") return { ok: false, kod: "bicim", neden: "değer metin değil: " + a }; }
  if (typeof v[ANA_ANAHTAR] !== "string") return { ok: false, kod: "bicim", neden: "ana kayıt yok" };
  let k = null; try { k = JSON.parse(v[ANA_ANAHTAR]); } catch (e) { k = null; }
  if (!k || typeof k !== "object" || Array.isArray(k)) return { ok: false, kod: "bicim", neden: "ana kayıt JSON değil" };
  if (!tam(k.surum, 1, A.kayitSurumEnCok)) return { ok: false, kod: "sema", neden: "Kayıt sürümü desteklenmiyor." };
  if (!k.profil || typeof k.profil !== "object" || k.profil.id !== g.id) return { ok: false, kod: "bicim", neden: "kayıt bu kimliğe ait değil" };
  if (k.profil.anahtar !== undefined) return { ok: false, kod: "gizli", neden: "Paket gizli anahtar içeremez." };
  if (k.yedek && typeof k.yedek === "object" && k.yedek.kod) return { ok: false, kod: "gizli", neden: "Paket kurtarma kodu içeremez." };
  if (!tam(k.bolum, 1, 100000) || typeof k.altin !== "number" || !Number.isFinite(k.altin)) return { ok: false, kod: "bicim", neden: "bolum / altin" };
  let yildiz = 0; if (k.yildiz && typeof k.yildiz === "object") for (const b in k.yildiz) { const y = k.yildiz[b]; if (tam(y, 1, 3)) yildiz += y; }
  const metin = JSON.stringify(v), bayt = baytSay(metin);
  if (bayt > A.veriEnCokBayt) return { ok: false, kod: "buyuk", neden: "Yedek çok büyük." };
  return { ok: true, metin, bayt, ozet: { bolum: k.bolum, yildiz, altin: Math.max(0, Math.min(2147483647, Math.floor(k.altin))) } };
}

async function kimlikDogrula(db, depo, g) {                    // → { satir, kar } | { hata }.  Sıralamaya katılmamış oyuncu da yedekleyebilir: ilk yazmadaki anahtar karması geçerlidir (oynama kaydındaki kural)
  if (!g || !KIMLIK_RE.test(String(g.id || "")) || !ANAHTAR_RE.test(String(g.anahtar || ""))) return { hata: hata(400, "kimlik", "Kimlik ya da anahtar geçersiz.") };
  const kar = await karma(g.anahtar), oyuncu = await depo.al("oyuncu:" + g.id);
  const satir = await db.prepare("SELECT id, anahtar_karma, sira, damga, sema, zaman, bolum, yildiz, altin, kod_karma, gun, yaz_say, oku_say, kod_say FROM yedek WHERE id = ?").bind(g.id).first();
  const beklenen = oyuncu ? String(oyuncu.anahtarKarma) : satir ? String(satir.anahtar_karma) : null;
  if (beklenen !== null && !esit(beklenen, kar)) return { hata: hata(403, "anahtar", "Anahtar uyuşmuyor.") };
  return { satir: satir || null, kar };
}
const ozetAl = (s) => ({ bolum: s.bolum, yildiz: s.yildiz, altin: s.altin });
async function denemeOku(db, k, gun) { const r = await db.prepare("SELECT say FROM yedek_deneme WHERE k = ? AND gun = ?").bind(k, gun).first(); return r ? r.say : 0; }
const denemeArtir = (db, k, gun) => db.prepare("INSERT INTO yedek_deneme (k, gun, say) VALUES (?, ?, 1) ON CONFLICT(k) DO UPDATE SET say = CASE WHEN yedek_deneme.gun = excluded.gun THEN yedek_deneme.say + 1 ELSE 1 END, gun = excluded.gun").bind(k, gun);

/* istek: { yontem, yol, govde, govdeBayt, ip }. db: D1. depo: çekirdeğin deposu. */
export async function yedekIsle(istek, db, depo, ayar = {}, simdi = Date.now(), A = YEDEK) {
  const y = String(istek.yontem).toUpperCase(), yol = String(istek.yol).replace(/\/+$/, "");
  if (y === "OPTIONS") return cevap(204, null);
  if (!db) return hata(503, "depo", "Bu uç için D1 (VERITABANI) gerekli.");
  if (y !== "POST") return hata(405, "yontem", "Yalnız POST.");
  if (istek.govdeBayt > A.govdeEnCokBayt) return hata(413, "buyuk", "İstek çok büyük.");
  const g = istek.govde; if (!g || typeof g !== "object" || Array.isArray(g)) return hata(400, "bicim", "Gövde JSON nesnesi olmalı.");
  await hazir(db);
  const gun = gunUtc(simdi);

  if (yol === "/api/yedek-geri") {                            // kurtarma koduyla geri yükleme: kimlik istemez; yanlış denemeler IP başına ve toplamda sınırlı
    const ipK = "ip:" + (await karma((await gunTuzu(depo, gun)) + "|yedek|" + String(istek.ip || "bilinmiyor"))).slice(0, 24);
    if ((await denemeOku(db, ipK, gun)) >= A.kodDenemeIp || (await denemeOku(db, "toplam", gun)) >= A.kodDenemeToplam) return hata(429, "deneme", "Çok fazla yanlış deneme yapıldı. Yarın yeniden dene.");
    const yanlis = async (durum, kod, mesaj) => { await db.batch([denemeArtir(db, ipK, gun), denemeArtir(db, "toplam", gun), db.prepare("DELETE FROM yedek_deneme WHERE gun < ?").bind(gunUtc(simdi - 86400000))]); return hata(durum, kod, mesaj); };
    const kod = kodNormal(g.kod); if (!kod) return yanlis(400, "kod", "Kod biçimi geçersiz (16 karakter).");
    const s = await db.prepare("SELECT id, sira, sema, zaman, bolum, yildiz, altin, veri, kod_sifreli FROM yedek WHERE kod_karma = ?").bind(await kodKarma(kod)).first();
    if (!s) return yanlis(404, "bulunamadi", "Bu kodla bir yedek bulunamadı.");
    const anahtar = s.kod_sifreli ? await anahtarCoz(kod, s.id, s.kod_sifreli) : null;
    if (!anahtar || !ANAHTAR_RE.test(anahtar)) return hata(500, "sunucu", "Yedek açılamadı.");
    let veri = null; try { veri = JSON.parse(s.veri); } catch (e) {}
    if (!veri) return hata(500, "sunucu", "Yedek bozuk.");
    return cevap(200, { ok: true, id: s.id, anahtar, sira: s.sira, sema: s.sema, zaman: s.zaman, ozet: ozetAl(s), veri });
  }

  const d = await kimlikDogrula(db, depo, g); if (d.hata) return d.hata; const s = d.satir, bugun = s && s.gun === gun;

  if (yol === "/api/yedek-oku") {
    if (!s) return cevap(200, { ok: true, var: false });
    if (bugun && s.oku_say >= A.gunlukOkuma) return hata(429, "gunluk", "Bugünlük okuma sınırı doldu.");
    await db.prepare("UPDATE yedek SET gun = ?, oku_say = ?, yaz_say = ?, kod_say = ? WHERE id = ?").bind(gun, bugun ? s.oku_say + 1 : 1, bugun ? s.yaz_say : 0, bugun ? s.kod_say : 0, g.id).run();
    const govde = { ok: true, var: true, sira: s.sira, sema: s.sema, zaman: s.zaman, ozet: ozetAl(s), kod: !!s.kod_karma };
    if (!g.ozetYalniz) { const r = await db.prepare("SELECT veri FROM yedek WHERE id = ?").bind(g.id).first(); try { govde.veri = JSON.parse(r.veri); } catch (e) { return hata(500, "sunucu", "Yedek bozuk."); } }
    return cevap(200, govde);
  }

  if (yol === "/api/yedek-sil") { if (!s) return cevap(200, { ok: true, silindi: false }); await db.prepare("DELETE FROM yedek WHERE id = ?").bind(g.id).run(); return cevap(200, { ok: true, silindi: true }); }
  if (yol !== "/api/yedek-yaz") return hata(404, "yol", "Uç yok.");
  const v = yedekDogrula(g, A);
  if (!v.ok) return hata(v.kod === "buyuk" ? 413 : 400, v.kod, v.neden);
  let yazSay = bugun ? s.yaz_say : 0, kodSay = bugun ? s.kod_say : 0; const okuSay = bugun ? s.oku_say : 0;
  let sira, tekrar = false;
  if (s && s.damga === g.damga) { sira = s.sira; tekrar = true; }               // yanıtı kaybolmuş yazmanın yinelenmesi: yeniden yazılmaz
  else {
    if (yazSay >= A.gunlukYazma) return hata(429, "gunluk", "Bugünlük yedek sınırı doldu.");
    const zorla = g.zorla === true && s && g.gorulen === s.sira;                // oyuncu iki özeti görüp "bu cihaz" dedi
    const benim = s && Array.isArray(g.askida) && g.askida.includes(s.damga);   // sunucudaki son yazma bu cihazın yanıtı kaybolmuş yazması
    if (s && g.onceki !== s.sira && !zorla && !benim) return hata(409, "eski", "Sunucudaki yedek daha yeni.", { sunucu: { sira: s.sira, zaman: s.zaman, ozet: ozetAl(s) } });
    sira = s ? s.sira + 1 : Math.max(0, g.onceki) + 1; yazSay++;
    if (s) {
      const r = await db.prepare("UPDATE yedek SET sira = ?, damga = ?, sema = ?, zaman = ?, bayt = ?, bolum = ?, yildiz = ?, altin = ?, veri = ?, gun = ?, yaz_say = ?, oku_say = ?, kod_say = ? WHERE id = ? AND sira = ?")
        .bind(sira, g.damga, g.sema, simdi, v.bayt, v.ozet.bolum, v.ozet.yildiz, v.ozet.altin, v.metin, gun, yazSay, okuSay, kodSay, g.id, s.sira).run();
      if (r.meta.changes !== 1) { const yeni = await db.prepare("SELECT sira, zaman, bolum, yildiz, altin FROM yedek WHERE id = ?").bind(g.id).first();      // yarış: aynı anda başka yazma kazandı
        return hata(409, "eski", "Sunucudaki yedek daha yeni.", { sunucu: yeni ? { sira: yeni.sira, zaman: yeni.zaman, ozet: ozetAl(yeni) } : null }); }
    } else {
      const r = await db.prepare("INSERT OR IGNORE INTO yedek (id, anahtar_karma, sira, damga, sema, zaman, bayt, bolum, yildiz, altin, veri, gun, yaz_say) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)")
        .bind(g.id, d.kar, sira, g.damga, g.sema, simdi, v.bayt, v.ozet.bolum, v.ozet.yildiz, v.ozet.altin, v.metin, gun).run();
      if (r.meta.changes !== 1) return hata(409, "eski", "Sunucudaki yedek daha yeni.", { sunucu: null });
    }
  }
  // kurtarma kodu: istemci her yazmada yollar; karması değiştiyse (ilk kez ya da yeni kod) kaydedilir. Kodun kendisi saklanmaz.
  let kodDurum = s && s.kod_karma ? "var" : "yok";
  if (g.kod !== undefined && g.kod !== null && g.kod !== "") {
    const kod = kodNormal(g.kod);
    if (!kod) kodDurum = "gecersiz";
    else { const kk = await kodKarma(kod);
      if (s && s.kod_karma === kk) kodDurum = "var";
      else if (kodSay >= A.gunlukKodDegisim) kodDurum = "sinir";
      else { const baska = await db.prepare("SELECT id FROM yedek WHERE kod_karma = ?").bind(kk).first();
        if (baska && baska.id !== g.id) kodDurum = "cakisma";                    // 79 bitte beklenmez; istemci yeni kod üretir
        else { await db.prepare("UPDATE yedek SET kod_karma = ?, kod_sifreli = ?, kod_zaman = ?, kod_say = ? WHERE id = ?").bind(kk, await anahtarSifrele(kod, g.id, g.anahtar), simdi, kodSay + 1, g.id).run(); kodDurum = "var"; } } }
  }
  const son = tekrar ? { zaman: s.zaman, ozet: ozetAl(s) } : { zaman: simdi, ozet: v.ozet };
  return cevap(200, { ok: true, sira, zaman: son.zaman, ozet: son.ozet, kod: kodDurum, ...(tekrar ? { tekrar: true } : {}) });
}

// "verimi sil" / yönetici silmesi: o kimliğin yedeği de silinir
export async function yedekSil(db, id) { await hazir(db); await db.prepare("DELETE FROM yedek WHERE id = ?").bind(id).run(); }
