// SUNUCU SİLME 1 — "Verilerimi sil" (/api/sil) ve yönetici silmesinin (/api/yonetici-sil) EK TEMİZLİĞİ, güvenilir ve yeniden denenebilir.
// Çekirdek (lib/cekirdek.mjs) DEĞİŞMEZ: o yalnız profil + resim satırını siler. Ek temizlik burada:
//   oynama   → oynamaSil   (oynama, oynama_paket, oynama_oyuncu)
//   siralama → siralamaSil (sira_kod, arkadas [ekleme/istek her iki yön], engel, ark_sayac, dizin: skor, hafta_skor)
//   yaris    → yarisSil    (yaris_puan [+ grup sayısı düşer], yaris_lig, yaris_odul)
//   yedek    → yedekSil    (yedek)
//   hediye   → hediyeSil   (hediye kodu kullanım satırları)
//   ozellig  → ozelligSil  (özel lig üyelik / davet / sayaç)
//   magaza   → magazaSil   (1.3.1: abonelik + satin_dogrulama doğrulama satırları)
//   hesap    → hesapSil    (1.2: hesap, bağlar + Apple iptali, eski kimlikler ve onların verisi; hesabı yoksa 0 satır)
//
// SORUN (gizlilik-son-1 ACIK-KALANLAR 1): eskiden ek adımların hatası catch{} ile yutuluyor ve 200 dönüyordu. Profil silindiği için ikinci
// /api/sil 404 "yok" alıyor ve ek adımlar bir daha hiç çağrılmıyordu.
// ÇÖZÜM:
//  1) /api/sil: kimlik + anahtar profil SİLİNMEDEN ÖNCE doğrulanır. "silme_bekliyor" satırına anahtarın KARMASI (profildekiyle aynı SHA-256) yazılır,
//     sonra çekirdek profili siler, sonra ek adımlar koşar.
//     Hepsi tamam → satır silinir, yanıt ESKİSİYLE AYNI: 200 { ok: true }.
//     Biri düşerse → satır kalır, yanıt 503 { ok:false, hata:"silme-eksik", eksik:[…], tekrar:true }. Eski istemciler bunu hata sayar ve
//     "Yeniden dene" gösterir (sunucu.js > verimiSil: yalnız ok:true ya da hata:"yok" başarıdır).
//  2) Yeniden deneme: profil yoksa ama bekleyen satır varsa, gelen anahtarın karması satırdaki karmayla (sabit zamanlı) karşılaştırılır.
//     Uyuşursa ek adımlar yeniden koşar; uyuşmazsa 403 "anahtar". Satır yoksa 2b.
//     Bekleyen satır YALNIZ doğru anahtarla açılır: kimlik doğrulaması zayıflamaz, başkasının verisini sildirme yolu açılmaz.
//     Yöneticinin bekleyen satırı (karmasız) oyuncu anahtarıyla açılmaz: eski davranış, çekirdek 404 "yok".
//  2b) SİLME H1: profil de bekleyen satır da yoksa ek adımlar YİNE koşar (kaydolmamış oyuncunun da verisi olabilir: hediye kodu kullanımı, yedek,
//     oynama; 1.2'de hesap bağlantısı). Sunucuda bu kimliğe ait anahtar karması varsa (KARMA_KAYNAK) gelen anahtar ona uymalı, yoksa 403.
//     Hiç karma yoksa biçim yeterli (hediye.mjs ile aynı kural). Hepsi tamam → yanıt ESKİSİYLE AYNI: 404 "yok" (istemci bunu başarı sayar);
//     biri düşerse 503 "silme-eksik" + bekleyen satırı.
//  3) Günlük bakım (bekleyenTara): istemci hiç dönmese de bekleyen silmeler sunucuda tamamlanır. Profil aynı kimlikle yeniden kurulduysa
//     (oyuncu silmeden vazgeçip yeniden kaydolmuş) satır yalnız düşürülür, yeni verisine dokunulmaz.
//  4) /api/yonetici-sil: aynı ek temizlik, yanıtta neyin silindiği (sayılar) ve eksik adımlar. Eksik varsa bekleyen satırı yazılır
//     (anahtar karması YOK: yalnız bakım ve yöneticinin kendi yeniden denemesi tamamlar).
import { takipSil } from "./pano_takip.mjs";      // PANO TAKİP 1
import { telefonSil } from "./telefon.mjs";      // TELEFON 1
import { anSil } from "./canli_an.mjs";      // CANLI AN 1
import { KIMLIK_RE, ANAHTAR_RE, karma } from "./cekirdek.mjs";
import { oynamaSil } from "./oynama.mjs";
import { siralamaSil } from "./siralama.mjs";
import { yarisSil } from "./yaris.mjs";
import { yedekSil } from "./yedek.mjs";
import { ozelligSil } from "./ozellig.mjs";      // ÖZEL LİG 1: üyelikler, davetler, sayaç (kurucuysa bekleyen lig en eski üyeye devredilir ya da silinir)
import { hediyeSil } from "./hediye.mjs";        // HEDİYE KODU 1: oyuncunun kod kullanım satırları
import { hesapSil, hesapBakim } from "./hesap.mjs";   // 1.2 HESAP (S1): hesap, bağlar (Apple iptali), eski kimlikler ve onların bütün verisi
import { magazaSil } from "./magaza_dogrula.mjs";   // 1.3.1 MAĞAZA DOĞRULAMA: abonelik / tek seferlik satın alma doğrulama satırları

export const SEMA_SILME = [
  "CREATE TABLE IF NOT EXISTS silme_bekliyor (id TEXT PRIMARY KEY, anahtar_karma TEXT, kaynak TEXT NOT NULL, zaman INTEGER NOT NULL, deneme INTEGER NOT NULL DEFAULT 0, eksik TEXT NOT NULL DEFAULT '', son INTEGER NOT NULL DEFAULT 0)",
];
const kurulu = new WeakSet();
export async function silmeHazir(db) { if (kurulu.has(db)) return; await db.batch(SEMA_SILME.map((s) => db.prepare(s))); kurulu.add(db); }

const esit = (a, b) => { a = String(a); b = String(b); if (a.length !== b.length) return false; let f = 0; for (let i = 0; i < a.length; i++) f |= a.charCodeAt(i) ^ b.charCodeAt(i); return f === 0; };
const cevap = (durum, govde) => ({ durum, govde });
const hata = (durum, kod, mesaj, ek) => cevap(durum, { ok: false, hata: kod, mesaj, ...(ek || {}) });

// silinecek satır sayıları (yanıtta "neyi sildi" için). Tablo henüz yoksa (modül hiç kurulmamış) 0.
async function say(db, sql, ...d) { try { const r = await db.prepare(sql).bind(...d).first(); return (r && Number(r.n)) || 0; } catch (e) { return 0; } }
export const ADIMLAR = [
  ["oynama", async (db, id) => { await anSil(db, id); await telefonSil(db, id); await takipSil(db, id); return { kayit: await oynamaSil(db, id) }; }],
  ["siralama", async (db, id) => { const o = { kod: await say(db, "SELECT COUNT(*) AS n FROM sira_kod WHERE id = ?", id), arkadas: await say(db, "SELECT COUNT(*) AS n FROM arkadas WHERE kim = ? OR kimi = ?", id, id),
    engel: await say(db, "SELECT COUNT(*) AS n FROM engel WHERE kim = ? OR kimi = ?", id, id), skor: await say(db, "SELECT COUNT(*) AS n FROM skor WHERE id = ?", id) }; await siralamaSil(db, id); return o; }],
  ["yaris", async (db, id) => { const o = { puan: await say(db, "SELECT COUNT(*) AS n FROM yaris_puan WHERE id = ?", id), lig: await say(db, "SELECT COUNT(*) AS n FROM yaris_lig WHERE id = ?", id),
    odul: await say(db, "SELECT COUNT(*) AS n FROM yaris_odul WHERE id = ?", id) }; await yarisSil(db, id); return o; }],
  ["yedek", async (db, id) => { const o = { yedek: await say(db, "SELECT COUNT(*) AS n FROM yedek WHERE id = ?", id) }; await yedekSil(db, id); return o; }],
  ["ozellig", async (db, id) => await ozelligSil(db, id)],
  ["hediye", async (db, id) => await hediyeSil(db, id)],
  ["magaza", async (db, id) => await magazaSil(db, id)],
  // 1.2 HESAP: SON adım. Asıl kimlikse hesabın eski kimlikleri yukarıdaki adımlarla + çekirdek profiliyle silinir. Hesabı olmayan oyuncuda 0 satır.
  ["hesap", async (db, id, o = {}) => await hesapSil(db, id, { ayar: o.hesap || {}, ag: o.ag, simdi: o.simdi, digerTemizlik: (eid) => eskiTemizle(db, eid, o) })],
];
// eski kimliğin verisi: "hesap" dışındaki bütün adımlar + çekirdek profili ve resmi (depo yoksa eksik sayılır, yeniden denenir)
async function eskiTemizle(db, eid, o) {
  if (!o.depo) throw new Error("eski kimlik: depo yok");
  for (const [ad, f] of ADIMLAR) if (ad !== "hesap") await f(db, eid, o);
  await o.depo.sil("oyuncu:" + eid); await o.depo.sil("avatar:" + eid);
}
/* Günlük bakım (1.2 HESAP): süresi dolan eski kimlikler verileriyle silinir. hesapAyar: [[yol]].js > hesapAyarAl */
export async function hesapBakimTam(db, depo, simdi = Date.now(), hesapAyar = {}) {
  const o = { depo, simdi, hesap: hesapAyar };
  return await hesapBakim(db, simdi, { ayar: hesapAyar, simdi, digerTemizlik: (eid) => eskiTemizle(db, eid, o) });
}

// Ek temizlik: her adım AYRI denenir (biri düşerse öbürleri yine koşar). → { silinen: {adım: sayılar}, eksik: [adım…] }
// test.bozuk: yalnız yerel testte, o adımları bilerek düşürür (bkz. [[yol]].js > testAyar).
// ortam: { depo, simdi, hesap (hesap ayarı: Apple iptali), ag } — yalnız "hesap" adımı kullanır
export async function ekTemizlik(db, id, test = {}, ortam = {}) {
  const silinen = {}, eksik = [];
  for (const [ad, f] of ADIMLAR) {
    try { if (test.bozuk && test.bozuk.includes(ad)) throw new Error("test: " + ad); silinen[ad] = await f(db, id, ortam); }
    catch (e) { eksik.push(ad); }
  }
  return { silinen, eksik };
}

export async function bekleyenAl(db, id) { await silmeHazir(db); return await db.prepare("SELECT id, anahtar_karma, kaynak, zaman, deneme, eksik FROM silme_bekliyor WHERE id = ?").bind(id).first(); }
async function bekleyenYaz(db, id, kar, kaynak, simdi) {
  await silmeHazir(db);
  // aynı kimliğe ikinci istek: karma ve kaynak güncellenir (oyuncunun karması yöneticininkini [null] ezebilir; tersi olmaz)
  await db.prepare("INSERT INTO silme_bekliyor (id, anahtar_karma, kaynak, zaman) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET anahtar_karma = COALESCE(excluded.anahtar_karma, silme_bekliyor.anahtar_karma), kaynak = excluded.kaynak")
    .bind(id, kar, kaynak, simdi).run();
}
async function bekleyenNot(db, id, eksik, simdi) { await db.prepare("UPDATE silme_bekliyor SET deneme = deneme + 1, eksik = ?, son = ? WHERE id = ?").bind(eksik.join(","), simdi, id).run(); }
async function bekleyenBitir(db, id) { await db.prepare("DELETE FROM silme_bekliyor WHERE id = ?").bind(id).run(); }

// SİLME H1: profilsiz kimlik için sunucuda saklanan anahtar karması. İLK bulunan geçerlidir; hesap satırı en güçlüsüdür (yalnız Apple/Google
// girişiyle yazılır). Tablo yoksa (modül kurulmamış; "hesap" 1.2 ile gelir) sıradakine geçilir; başka her hata yukarı atılır (hiçbir şey silinmez).
const KARMA_KAYNAK = [
  "SELECT anahtar_karma FROM hesap WHERE oyuncu_id = ?",
  "SELECT anahtar_karma FROM yedek WHERE id = ?",
  "SELECT anahtar_karma FROM oynama_oyuncu WHERE id = ?",
];
async function saklananKarma(db, id) {
  for (const sql of KARMA_KAYNAK) {
    try { const r = await db.prepare(sql).bind(id).first(); if (r) return String(r.anahtar_karma); }
    catch (e) { if (!/no such table/i.test(String(e && e.message) + " " + String(e && e.cause && e.cause.message))) throw e; }
  }
  return null;
}

const SILEMIYOR = "Sunucu şu an silemiyor. Biraz sonra yeniden dene.";
const EKSIK_MESAJ = "Verilerinin bir kısmı silinemedi. Biraz sonra yeniden dene.";
async function tamamla(db, id, basari, simdi, test, ortam) {
  const t = await ekTemizlik(db, id, test, ortam);
  if (!t.eksik.length) { try { await bekleyenBitir(db, id); } catch (e) {} return { ...basari, temizlik: t }; }      // satır silinemezse bakım düşürür (veri zaten silindi)
  try { await bekleyenNot(db, id, t.eksik, simdi); } catch (e) {}
  return { ...hata(503, "silme-eksik", EKSIK_MESAJ, { eksik: t.eksik, tekrar: true }), temizlik: t };
}

/* /api/sil — cekirdek(): çekirdeğin isle() çağrısı (Promise<{durum, govde}>). Dönüş: { durum, govde } (+ iç alan temizlik; yanıta yazılmaz). */
export async function oyuncuSil(govde, db, depo, cekirdek, simdi = Date.now(), test = {}, hesapAyar = {}) {
  const ortam = { depo, simdi, hesap: hesapAyar };
  const g = govde || {}, id = String(g.id || ""), anh = String(g.anahtar || "");
  if (!db || !KIMLIK_RE.test(id) || !ANAHTAR_RE.test(anh)) return cekirdek();          // D1 yok (KV) ya da biçim bozuk: eski yol aynen
  try { await silmeHazir(db); } catch (e) { return hata(503, "sunucu", "Sunucu şu an silemiyor. Biraz sonra yeniden dene."); }   // hiçbir şey silinmeden döner
  const kar = await karma(anh), kayit = await depo.al("oyuncu:" + id);
  if (kayit) {
    if (!esit(kayit.anahtarKarma, kar)) return cekirdek();                               // yanlış anahtar: çekirdek 403 verir; bekleyen satırı YAZILMAZ
    try { await bekleyenYaz(db, id, kar, "oyuncu", simdi); } catch (e) { return hata(503, "sunucu", "Sunucu şu an silemiyor. Biraz sonra yeniden dene."); }
    let r; try { r = await cekirdek(); } catch (e) { return hata(500, "sunucu", "Sunucu hatası."); }      // profil yarıda kalmış olabilir: satır kalır, yeniden deneme tamamlar
    if (r.durum !== 200) { try { if (await depo.al("oyuncu:" + id)) await bekleyenBitir(db, id); } catch (e) {} return r; }   // ör. 429: hiçbir şey silinmedi
    return tamamla(db, id, r, simdi, test, ortam);
  }
  const b = await bekleyenAl(db, id);
  if (!b) return profilsizSil(db, id, kar, cekirdek, simdi, test);                       // SİLME H1
  if (!b.anahtar_karma) return cekirdek();                                               // yönetici bekleyeni: oyuncu anahtarıyla açılmaz (404 "yok"; bakım tamamlar)
  if (!esit(b.anahtar_karma, kar)) return hata(403, "anahtar", "Anahtar uyuşmuyor.");
  return tamamla(db, id, cevap(200, { ok: true }), simdi, test, ortam);
}

/* SİLME H1: profili ve bekleyen satırı olmayan kimlik. Çekirdeğin 404 "yok" yanıtı korunur, ek temizlik yine koşar. */
async function profilsizSil(db, id, kar, cekirdek, simdi, test) {
  let saklanan; try { saklanan = await saklananKarma(db, id); } catch (e) { return hata(503, "sunucu", SILEMIYOR); }
  if (saklanan !== null && !esit(saklanan, kar)) return hata(403, "anahtar", "Anahtar uyuşmuyor.");
  const r = await cekirdek();
  if (r.durum !== 404) return r;
  const t = await ekTemizlik(db, id, test);
  if (!t.eksik.length) return { ...r, temizlik: t };
  try { await bekleyenYaz(db, id, kar, "oyuncu", simdi); await bekleyenNot(db, id, t.eksik, simdi); } catch (e) {}      // yazılamasa da yeniden istek aynı yoldan tamamlar
  return { ...hata(503, "silme-eksik", EKSIK_MESAJ, { eksik: t.eksik, tekrar: true }), temizlik: t };
}

/* /api/yonetici-sil — çekirdek yönetici anahtarını ve kimliği doğrular; 200 ise ek temizlik. Yanıt: { ok, silinen:{profil, oynama, siralama, yaris, yedek}, eksik } */
export async function yoneticiSil(govde, db, depo, cekirdek, simdi = Date.now(), test = {}, hesapAyar = {}) {
  const id = String((govde && govde.id) || "");
  let profil = false; try { profil = KIMLIK_RE.test(id) && !!(await depo.al("oyuncu:" + id)); } catch (e) {}
  const r = await cekirdek();
  if (r.durum !== 200 || !db) return r.durum === 200 ? cevap(200, { ...r.govde, silinen: { profil } }) : r;
  const t = await ekTemizlik(db, id, test, { depo, simdi, hesap: hesapAyar }), silinen = { profil, ...t.silinen };
  if (!t.eksik.length) { try { const b = await bekleyenAl(db, id); if (b) await bekleyenBitir(db, id); } catch (e) {} return cevap(200, { ok: true, silinen, eksik: [] }); }
  try { await bekleyenYaz(db, id, null, "yonetici", simdi); await bekleyenNot(db, id, t.eksik, simdi); } catch (e) {}
  return hata(503, "silme-eksik", "Ek temizlik tamamlanmadı; yeniden çağır (günlük bakım da tamamlar).", { silinen, eksik: t.eksik, tekrar: true });
}

/* Günlük bakım: bekleyen silmeleri tamamlar. → { islenen, biten, kalan, dusen } */
export async function bekleyenTara(db, depo, simdi = Date.now(), enCok = 25, hesapAyar = {}) {
  if (!db) return { islenen: 0, biten: 0, kalan: 0, dusen: 0 };
  await silmeHazir(db);
  const l = (await db.prepare("SELECT id FROM silme_bekliyor ORDER BY son, zaman LIMIT ?").bind(enCok).all()).results;
  let biten = 0, kalan = 0, dusen = 0;
  for (const { id } of l) {
    if (await depo.al("oyuncu:" + id)) { await bekleyenBitir(db, id); dusen++; continue; }       // aynı kimlikle yeniden kaydolmuş: yeni verisine dokunma
    const t = await ekTemizlik(db, id, {}, { depo, simdi, hesap: hesapAyar });
    if (!t.eksik.length) { await bekleyenBitir(db, id); biten++; } else { await bekleyenNot(db, id, t.eksik, simdi); kalan++; }
  }
  return { islenen: l.length, biten, kalan, dusen };
}
