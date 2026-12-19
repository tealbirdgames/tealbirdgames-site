// KNOCK SHOT — HEDİYE KODU ("hediye kod 1", Onur kararı 25.11). Onur / master kod üretir; oyuncu Ayarlar > "Hediye kodu"na yazınca BEDAVA ödül alır.
// ÖDÜL YALNIZ: altın, Üçlü atış, Buz bombası (oyun içi, bedava). Paralı ürün (reklamsız, setler, görünüm) AÇILMAZ — Apple 3.1.1: mağaza dışı kilit açma yok.
// AYRI DOSYA: lib\cekirdek.mjs DEĞİŞMEZ; çekirdeğin `depo`sundan yalnız "oyuncu:<kimlik>" OKUNUR (anahtar denetimi, yedek.mjs gibi) ve günlük IP tuzu kullanılır.
// Yalnız D1'de çalışır (KV'de uçlar 503 "depo").
//
// UÇLAR (hepsi POST, gövde JSON):
//   YÖNETİCİ (başlık x-yonetici-anahtar = YONETICI_ANAHTAR; çekirdeğin /api/yonetici-sil denetimiyle aynı: ≥24 karakter değilse 503, yanlışsa 403):
//     /api/yonetici-hediye-uret   { odul:{altin?, ucluAtis?, buzBombasi?}, kisi?:1..100000 (1 = tek kullanımlık), gun?:1..365 | son?:"YYYY-AA-GG", adet?:1..200, kod?, not? }
//                                 → { ok, kodlar:[{ kod, yazi }], odul, kisi, son }
//     /api/yonetici-hediye-liste  { kapalilar?:true }  → { ok, kodlar:[{ kod, yazi, odul, kisi, kullanilan, son, kapali, not, olusturma }] }   (en yeni 300)
//     /api/yonetici-hediye-kapat  { kod }              → { ok, kod, kapali:true }
//   OYUNCU:
//     /api/hediye-kullan          { id, anahtar, kod } → { ok, odul, kod }  (aynı kimlik aynı kodu yeniden gönderirse: { ok, odul, kod, tekrar:true } — yanıtı kaybolan istek için;
//                                 istemci ödülü kendi listesine bakarak BİR KEZ verir)
//     Hatalar: 400 kod (biçim) · 404 yok · 410 bitti (süre doldu / kapatıldı / kişi sınırı doldu) · 403 anahtar · 429 deneme / gunluk · 503 depo
// SAKLANAN: kod, ödül, sınırlar, kullanan oyuncu kimliği + zaman (kişi başına 1 kez için). IP saklanmaz (yalnız günlük tuzlu karma, yanlış deneme sayacı).
import { karma, KIMLIK_RE, ANAHTAR_RE, gunTuzu } from "./cekirdek.mjs";

const GUN = 86400000;
export const HEDIYE = {
  govdeEnCokBayt: 8192,
  altinEnCok: 100000, gucEnCok: 50,      // tek kodun ödül üst sınırı (yanlış yazılan "5000000" altın gibi hatalara karşı)
  kisiEnCok: 100000, gunEnCok: 365, adetEnCok: 200,
  yanlisIp: 10,            // IP başına günde YANLIŞ kod
  yanlisOyuncu: 10,        // oyuncu başına günde YANLIŞ kod
  yanlisToplam: 5000,      // dünya geneli günde YANLIŞ kod (sel koruması)
  kullanOyuncu: 10,        // oyuncu başına günde kullanılan (doğru) kod
  kullanIp: 30,            // IP başına günde kullanılan (doğru) kod (çok kimlik açıp çok kullanımlık kodu sömürmeye karşı)
  saklaGun: 90,            // süresi dolan kod 90 gün sonra kullananlarıyla silinir
  listeEnCok: 300
};
export const HEDIYE_YOLLARI = ["/api/hediye-kullan", "/api/yonetici-hediye-uret", "/api/yonetici-hediye-liste", "/api/yonetici-hediye-kapat"];
export const SEMA_HEDIYE = [       // sema/hediye.sql ile AYNI (uç ilk çağrıda kendisi de kurar). Göç yok: yalnız CREATE IF NOT EXISTS.
  "CREATE TABLE IF NOT EXISTS hediye (kod TEXT PRIMARY KEY, altin INTEGER NOT NULL DEFAULT 0, uclu INTEGER NOT NULL DEFAULT 0, bomba INTEGER NOT NULL DEFAULT 0, kisi INTEGER NOT NULL, kullanilan INTEGER NOT NULL DEFAULT 0, son INTEGER NOT NULL, kapali INTEGER NOT NULL DEFAULT 0, olusturma INTEGER NOT NULL, notu TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE IF NOT EXISTS hediye_kul (kod TEXT NOT NULL, id TEXT NOT NULL, zaman INTEGER NOT NULL, PRIMARY KEY (kod, id))",
  "CREATE INDEX IF NOT EXISTS hediye_kul_id ON hediye_kul (id)",
  "CREATE TABLE IF NOT EXISTS hediye_sayac (k TEXT PRIMARY KEY, gun TEXT NOT NULL, say INTEGER NOT NULL)"
];
const kurulu = new WeakSet();
export async function hediyeHazir(db) { if (kurulu.has(db)) return; await db.batch(SEMA_HEDIYE.map((s) => db.prepare(s))); kurulu.add(db); }

const cevap = (durum, govde) => ({ durum, govde });
const hata = (durum, kod, mesaj, ek) => ({ durum, govde: { ok: false, hata: kod, mesaj, ...(ek || {}) } });
const gunUtc = (ms) => new Date(ms).toISOString().slice(0, 10);
const esit = (a, b) => { a = String(a); b = String(b); if (a.length !== b.length) return false; let f = 0; for (let i = 0; i < a.length; i++) f |= a.charCodeAt(i) ^ b.charCodeAt(i); return f === 0; };
const tam = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;

// ---------- kod biçimi: okunaklı (karışan I L O 0 1 yok), üretilen 12 karakter ≈ 59 bit; gösterim XXXX-XXXX-XXXX. Girişte küçük harf / boşluk / tire hoş görülür. ----------
export const ALFABE = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const KOD_RE = /^[A-HJKMNP-Z2-9]{6,16}$/;      // elle verilen kod (ör. kampanya kodu) en az 6 harf
export function kodNormal(s) { const k = String(s == null ? "" : s).toUpperCase().replace(/[\s\-_.]/g, ""); return KOD_RE.test(k) ? k : null; }
export const kodYazi = (k) => (k.length === 12 ? k.replace(/(.{4})(?=.)/g, "$1-") : k);
export function kodUret(n = 12) { const b = crypto.getRandomValues(new Uint8Array(n * 2)); let o = ""; for (let i = 0; o.length < n && i < b.length; i++) if (b[i] < 248) o += ALFABE[b[i] % 31]; return o.length === n ? o : kodUret(n); }   // 248 = 8×31: eşit dağılım

async function sayacOku(db, k, gun) { const r = await db.prepare("SELECT say FROM hediye_sayac WHERE k = ? AND gun = ?").bind(k, gun).first(); return r ? r.say : 0; }
const sayacArtir = (db, k, gun) => db.prepare("INSERT INTO hediye_sayac (k, gun, say) VALUES (?, ?, 1) ON CONFLICT(k) DO UPDATE SET say = CASE WHEN hediye_sayac.gun = excluded.gun THEN hediye_sayac.say + 1 ELSE 1 END, gun = excluded.gun").bind(k, gun);
const odulAl = (s) => { const o = {}; if (s.altin) o.altin = s.altin; if (s.uclu) o.ucluAtis = s.uclu; if (s.bomba) o.buzBombasi = s.bomba; return o; };

async function kimlikDogrula(db, depo, g) {                    // yedek.mjs ile aynı kural: çekirdek profili, yoksa yedek satırı; hiçbiri yoksa (kaydolmamış oyuncu) biçim yeterli
  if (!KIMLIK_RE.test(String(g.id || "")) || !ANAHTAR_RE.test(String(g.anahtar || ""))) return hata(400, "kimlik", "Kimlik ya da anahtar geçersiz.");
  const kar = await karma(g.anahtar), oy = await depo.al("oyuncu:" + g.id);
  let beklenen = oy ? String(oy.anahtarKarma) : null;
  if (beklenen === null) { try { const y = await db.prepare("SELECT anahtar_karma FROM yedek WHERE id = ?").bind(g.id).first(); if (y) beklenen = String(y.anahtar_karma); } catch (e) {} }
  if (beklenen !== null && !esit(beklenen, kar)) return hata(403, "anahtar", "Anahtar uyuşmuyor.");
  return null;
}
function yoneticiDenetle(istek, ayar) {
  if (String(ayar.yoneticiAnahtar || "").length < 24) return hata(503, "kapali", "Yönetici ucu kapalı (YONETICI_ANAHTAR tanımlı değil).");
  const ver = String((istek.baslik && istek.baslik["x-yonetici-anahtar"]) || "");
  if (!esit(ver, String(ayar.yoneticiAnahtar))) return hata(403, "yetki", "Yetkisiz.");
  return null;
}
function odulDogrula(o, A) {                                   // → { altin, uclu, bomba } | null
  if (!o || typeof o !== "object" || Array.isArray(o)) return null;
  for (const k of Object.keys(o)) if (!["altin", "ucluAtis", "buzBombasi"].includes(k)) return null;      // bilinmeyen ödül (ör. "reklamsiz", "set") REDDEDİLİR
  const altin = o.altin === undefined ? 0 : o.altin, uclu = o.ucluAtis === undefined ? 0 : o.ucluAtis, bomba = o.buzBombasi === undefined ? 0 : o.buzBombasi;
  if (!tam(altin, 0, A.altinEnCok) || !tam(uclu, 0, A.gucEnCok) || !tam(bomba, 0, A.gucEnCok) || altin + uclu + bomba === 0) return null;
  return { altin, uclu, bomba };
}

/* istek: { yontem, yol, govde, govdeBayt, baslik, ip }. ayar: { yoneticiAnahtar }. */
export async function hediyeIsle(istek, db, depo, ayar = {}, simdi = Date.now(), A = HEDIYE) {
  const y = String(istek.yontem).toUpperCase(), yol = String(istek.yol).replace(/\/+$/, "");
  if (y === "OPTIONS") return cevap(204, null);
  if (!db) return hata(503, "depo", "Bu uç için D1 (VERITABANI) gerekli.");
  if (y !== "POST") return hata(405, "yontem", "Yalnız POST.");
  if (!HEDIYE_YOLLARI.includes(yol)) return hata(404, "yol", "Uç yok.");
  if (istek.govdeBayt > A.govdeEnCokBayt) return hata(413, "buyuk", "İstek çok büyük.");
  const g = istek.govde; if (!g || typeof g !== "object" || Array.isArray(g)) return hata(400, "bicim", "Gövde JSON nesnesi olmalı.");

  if (yol.startsWith("/api/yonetici-")) {
    const yt = yoneticiDenetle(istek, ayar); if (yt) return yt;
    await hediyeHazir(db);
    if (yol === "/api/yonetici-hediye-uret") {
      const od = odulDogrula(g.odul, A); if (!od) return hata(400, "odul", "Ödül geçersiz: altin (0-" + A.altinEnCok + "), ucluAtis / buzBombasi (0-" + A.gucEnCok + "); en az biri > 0. Başka ödül yok.");
      const kisi = g.kisi === undefined ? 1 : g.kisi; if (!tam(kisi, 1, A.kisiEnCok)) return hata(400, "kisi", "kisi 1-" + A.kisiEnCok + " olmalı (1 = tek kullanımlık).");
      let son;
      if (g.son !== undefined) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(g.son)); son = m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) + GUN - 1 : NaN;      // o günün sonuna kadar (UTC)
        if (!Number.isFinite(son) || son <= simdi || son > simdi + A.gunEnCok * GUN) return hata(400, "son", "son: YYYY-AA-GG, bugünden sonra, en çok " + A.gunEnCok + " gün."); }
      else { const gn = g.gun === undefined ? 30 : g.gun; if (!tam(gn, 1, A.gunEnCok)) return hata(400, "gun", "gun 1-" + A.gunEnCok + " olmalı."); son = simdi + gn * GUN; }
      const adet = g.adet === undefined ? 1 : g.adet; if (!tam(adet, 1, A.adetEnCok)) return hata(400, "adet", "adet 1-" + A.adetEnCok + " olmalı.");
      const notu = typeof g.not === "string" ? g.not.slice(0, 80) : "";
      let elle = null; if (g.kod !== undefined) { elle = kodNormal(g.kod); if (!elle || adet !== 1) return hata(400, "kod", "Elle kod: 6-16 harf/rakam (I, L, O, 0, 1 yok), adet 1."); }
      const kodlar = [];
      for (let i = 0; i < adet; i++) {
        let eklendi = false;
        for (let dn = 0; dn < 5 && !eklendi; dn++) {
          const kod = elle || kodUret();
          const r = await db.prepare("INSERT OR IGNORE INTO hediye (kod, altin, uclu, bomba, kisi, son, olusturma, notu) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(kod, od.altin, od.uclu, od.bomba, kisi, son, simdi, notu).run();
          if (r.meta.changes === 1) { kodlar.push({ kod, yazi: kodYazi(kod) }); eklendi = true; } else if (elle) return hata(409, "var", "Bu kod zaten var.");
        }
        if (!eklendi) return hata(500, "sunucu", "Kod üretilemedi.");
      }
      return cevap(200, { ok: true, kodlar, odul: odulAl(od), kisi, son });
    }
    if (yol === "/api/yonetici-hediye-liste") {
      const l = (await db.prepare("SELECT kod, altin, uclu, bomba, kisi, kullanilan, son, kapali, olusturma, notu FROM hediye" + (g.kapalilar ? "" : " WHERE kapali = 0") + " ORDER BY olusturma DESC, kod LIMIT ?").bind(A.listeEnCok).all()).results;
      return cevap(200, { ok: true, kodlar: l.map((s) => ({ kod: s.kod, yazi: kodYazi(s.kod), odul: odulAl(s), kisi: s.kisi, kullanilan: s.kullanilan, son: s.son, kapali: !!s.kapali, bitti: s.son <= simdi || s.kullanilan >= s.kisi, not: s.notu, olusturma: s.olusturma })) });
    }
    if (yol === "/api/yonetici-hediye-kapat") {
      const kod = kodNormal(g.kod); if (!kod) return hata(400, "kod", "Kod biçimi geçersiz.");
      const r = await db.prepare("UPDATE hediye SET kapali = 1 WHERE kod = ?").bind(kod).run();
      if (r.meta.changes !== 1) return hata(404, "yok", "Böyle bir kod yok.");
      return cevap(200, { ok: true, kod, kapali: true });
    }
  }

  // ---------- oyuncu: /api/hediye-kullan ----------
  const kh = await kimlikDogrula(db, depo, g); if (kh) return kh;
  await hediyeHazir(db);
  const gun = gunUtc(simdi), ipK = "i:" + (await karma((await gunTuzu(depo, gun)) + "|hediye|" + String(istek.ip || "bilinmiyor"))).slice(0, 24), oK = "o:" + g.id;
  if ((await sayacOku(db, "y" + ipK, gun)) >= A.yanlisIp || (await sayacOku(db, "y" + oK, gun)) >= A.yanlisOyuncu || (await sayacOku(db, "ytoplam", gun)) >= A.yanlisToplam)
    return hata(429, "deneme", "Çok fazla yanlış deneme. Yarın yeniden dene.");
  const yanlis = async (durum, kod, mesaj) => { await db.batch([sayacArtir(db, "y" + ipK, gun), sayacArtir(db, "y" + oK, gun), sayacArtir(db, "ytoplam", gun)]); return hata(durum, kod, mesaj); };
  const kod = kodNormal(g.kod); if (!kod) return yanlis(400, "kod", "Kod geçersiz.");
  const s = await db.prepare("SELECT kod, altin, uclu, bomba, kisi, kullanilan, son, kapali FROM hediye WHERE kod = ?").bind(kod).first();
  if (!s) return yanlis(404, "yok", "Bu kod geçersiz.");
  const once = await db.prepare("SELECT zaman FROM hediye_kul WHERE kod = ? AND id = ?").bind(kod, g.id).first();
  if (once) return cevap(200, { ok: true, odul: odulAl(s), kod, tekrar: true });      // aynı kimlik: ödül yeniden VERİLMEZ (istemci kendi listesine bakar); yanıtı kaybolan istek içindir
  if (s.kapali || s.son <= simdi) return hata(410, "bitti", "Bu kodun süresi doldu.");
  if (s.kullanilan >= s.kisi) return hata(410, "bitti", "Bu kod tükendi.");
  if ((await sayacOku(db, "k" + oK, gun)) >= A.kullanOyuncu || (await sayacOku(db, "k" + ipK, gun)) >= A.kullanIp) return hata(429, "gunluk", "Bugünlük hediye kodu sınırı doldu. Yarın yeniden dene.");
  const ek = await db.prepare("INSERT OR IGNORE INTO hediye_kul (kod, id, zaman) VALUES (?, ?, ?)").bind(kod, g.id, simdi).run();
  if (ek.meta.changes !== 1) return cevap(200, { ok: true, odul: odulAl(s), kod, tekrar: true });      // aynı anda iki istek
  const r = await db.prepare("UPDATE hediye SET kullanilan = kullanilan + 1 WHERE kod = ? AND kapali = 0 AND son > ? AND kullanilan < kisi").bind(kod, simdi).run();
  if (r.meta.changes !== 1) { await db.prepare("DELETE FROM hediye_kul WHERE kod = ? AND id = ?").bind(kod, g.id).run(); return hata(410, "bitti", "Bu kod tükendi."); }      // son kişiyi başkası kaptı
  await db.batch([sayacArtir(db, "k" + oK, gun), sayacArtir(db, "k" + ipK, gun)]);
  return cevap(200, { ok: true, odul: odulAl(s), kod });
}

// "Verilerimi sil" / yönetici silmesi (silme.mjs > ADIMLAR "hediye"): oyuncunun kullanım satırları. Kodun sayacı düşmez (kullanılmış hak geri gelmez).
export async function hediyeSil(db, id) { await hediyeHazir(db); const r = await db.prepare("DELETE FROM hediye_kul WHERE id = ?").bind(id).run(); return { kullanim: r.meta.changes || 0 }; }
// Günlük bakım: dünden eski sayaçlar; süresi 90 günden önce dolmuş kodlar kullananlarıyla birlikte.
export async function hediyeBakim(db, simdi = Date.now(), A = HEDIYE) {
  if (!db) return { kod: 0 };
  await hediyeHazir(db);
  await db.prepare("DELETE FROM hediye_sayac WHERE gun < ?").bind(gunUtc(simdi - GUN)).run();
  const sinir = simdi - A.saklaGun * GUN;
  await db.prepare("DELETE FROM hediye_kul WHERE kod IN (SELECT kod FROM hediye WHERE son < ?)").bind(sinir).run();
  const r = await db.prepare("DELETE FROM hediye WHERE son < ?").bind(sinir).run();
  return { kod: r.meta.changes || 0 };
}
