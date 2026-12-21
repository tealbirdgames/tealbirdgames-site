// KNOCK SHOT — AD#KOD, ARKADAŞLAR, İKİ SIRALAMA (OYUN 22) · OYUN 24: bütün okumalar DİZİNDEN (lib/dizin.mjs); hiçbir istek bütün oyuncuları okumaz.
// Oyuncu kayıtlarının asıl yeri çekirdeğin deposu ("oyuncu:<kimlik>"); bu dosya oradan yalnız isteği yapanın kendi kaydını okur (anahtar denetimi).
// Kimlik (rastgele 24 karakter) yeni uçların YANITLARINDA YER ALMAZ; oyuncular birbirini ad + 4 haneli kod ile tanır (Ayaz#4821).
//
// KOD: kimliğin SHA-256 özetinden türetilir (1000–9999). 13 bitlik bir parça olduğu için koddan kimliğe dönülemez.
//   Aynı (ad, kod) çifti başka oyuncudaysa sunucu özetin sonraki parçasını dener. Kod bir kez verilir ve saklanır; ad değişince kod AYNI kalır,
//   yalnız yeni adla çakışırsa (çok seyrek) sıradaki boş koda geçer. Kod, oyuncu KAYDOLURKEN atanır (okuma yolunda atama yok: D1'de istek başına 50 sorgu sınırı).
// ARKADAŞLIK: tek yönlü ("listeme ekle"), onay istemez, karşı tarafa bildirim gitmez → istek yağmuru diye bir şey yoktur.
import { karma, KIMLIK_RE, ANAHTAR_RE, adNormal, HAFTA_RE, haftaGunSayi, haftaAnahtarUtc } from "./cekirdek.mjs";
import { maskele } from "./maske.mjs";
import { dizinHazir, dizinToplam, dizinOku, dizinKimlikler, dizinSira, dizinYaz, dizinSil, dizinKur, dizinOzetOnar, dizinHaftaBakim, dizinDurum, dizinOtoKur, dizinOtoHafta, dizinOtoSifirla, DIZIN } from "./dizin.mjs";

export const SIRALAMA = {
  sayfaBoyut: 50, sayfaEnCok: 100, sayfaEnAz: 5,   // sayfa başına satır
  cevre: 3, cevreEnCok: 25,                        // oyuncunun üstünde ve altında kaç satır ("çevresi")
  arkadasEnCok: 100, engelEnCok: 200,
  gunlukEkle: 30,                                  // günde en çok kaç ekleme (UTC)
  gunlukBulunamadi: 40,                            // günde en çok kaç ARAMA: "bulunamadı" + kodla arama + ADLA ARAMA (ORTAK sayaç "yok"; ad toplama taramasını keser).
                                                   //   ARKADAŞ AD 1: 20 → 40. Yazarken arama (400 ms bekleme) bir ad için 2–3 istek yapar; 20 ile günde ~7 ad aranabiliyordu.
                                                   //   40 aramada en çok 400 ad görülür (aday sınırı 10) ve yeni kimlik IP başına saatte 10 ile sınırlı → toplu ad toplama yine pahalı.
  kodListeEnCok: 10,
  adAramaEnAz: 3,                                  // ARKADAŞ AD 1: adla aramada en az kaç harf
  adAramaAraMs: 1000,                              // ARKADAŞ AD 1: aynı oyuncunun iki adla araması arasında en az bu kadar ms (yoksa 429 "hizli" + bekleMs)                               // ARKADAŞ KOD 1: yalnız koda göre aramada, birden çok eşleşmede istemciye en çok kaç aday (kimlik dönmez)
  gunlukIstek: 600,                                // arkadaş/engel uçlarına günde en çok kaç istek
  listeSinir: 100,                                 // eski /api/liste: en çok kaç satır
  onbellekSn: 60,                                  // OYUN 26: herkese aynı olan yanıtlar (eski liste, kimliksiz sıralama sayfaları) uçta kaç saniye önbellekte kalır. 0 = kapalı (ortam: ONBELLEK_SN)
  listeSayOran: 20,                                // eski biçimli /api/liste isteklerinin sayacı: kaçta bir yazılsın (yaklaşık sayım)
  listeKimlik: "acik"                              // eski /api/liste yanıtında 'id': acik | takma | kapali  (ortam: LISTE_KIMLIK) — geçiş planı SUNUCU-OLCEK.md §4
};
export const SIRALAMA_YOLLARI = ["/api/siralama", "/api/siralama-ara", "/api/arkadas", "/api/arkadas-ekle", "/api/arkadas-kod", "/api/arkadas-ad", "/api/arkadas-cikar", "/api/engelle", "/api/yonetici-kod", "/api/yonetici-dizin"];
import { SEMA_AD, AD_SIL_SQL, adGecmisYaz } from "./adgecmis.mjs";      // PANO 2: ad geçmişi
export const SEMA_SIRALAMA = [
  "CREATE TABLE IF NOT EXISTS sira_kod (id TEXT PRIMARY KEY, adn TEXT NOT NULL, kod INTEGER NOT NULL, zaman INTEGER NOT NULL, UNIQUE (adn, kod))",
  "CREATE TABLE IF NOT EXISTS arkadas (kim TEXT NOT NULL, kimi TEXT NOT NULL, zaman INTEGER NOT NULL, PRIMARY KEY (kim, kimi))",
  "CREATE INDEX IF NOT EXISTS sira_kod_kod ON sira_kod (kod)",      // ARKADAŞ KOD 1: yalnız koda göre arama (UNIQUE(adn, kod) kodu ikinci sütunda tutar → tarama olmasın)
  "CREATE INDEX IF NOT EXISTS arkadas_kimi ON arkadas (kimi)",
  "CREATE TABLE IF NOT EXISTS engel (kim TEXT NOT NULL, kimi TEXT NOT NULL, zaman INTEGER NOT NULL, PRIMARY KEY (kim, kimi))",
  "CREATE INDEX IF NOT EXISTS engel_kimi ON engel (kimi)",
  "CREATE TABLE IF NOT EXISTS ark_sayac (id TEXT NOT NULL, gun TEXT NOT NULL, ekle INTEGER NOT NULL DEFAULT 0, yok INTEGER NOT NULL DEFAULT 0, istek INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (id, gun))",
  // ARKADAŞ AD 1: adla arama. sira_kod.adn önekine UNIQUE(adn, kod) dizini zaten uyar (adn ilk sütun). Aksanlı adlar (José, Zoë…) için aksansız biçim ayrı tabloda
  // (yalnız aksanı olan adlar; çoğu satır buraya girmez) + öneki için dizin. ark_arama: iki arama arası kısa bekleme. sira_meta: eski adları dolduran imleç.
  "CREATE TABLE IF NOT EXISTS sira_ara (id TEXT PRIMARY KEY, ara TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS sira_ara_ara ON sira_ara (ara)",
  "CREATE TABLE IF NOT EXISTS ark_arama (id TEXT PRIMARY KEY, son INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS sira_meta (ad TEXT PRIMARY KEY, deger TEXT NOT NULL)",
  ...SEMA_AD      // PANO 2: ad geçmişi (eski → yeni); lib/adgecmis.mjs
];
const kurulu = new WeakSet();
export async function hazir(db) { if (kurulu.has(db)) return; await db.batch(SEMA_SIRALAMA.map((s) => db.prepare(s))); await dizinHazir(db); kurulu.add(db); }

const cevap = (durum, govde) => ({ durum, govde });
const hata = (durum, kod, mesaj) => ({ durum, govde: { ok: false, hata: kod, mesaj } });
const gunUtc = (ms) => new Date(ms).toISOString().slice(0, 10);
const esit = (a, b) => { if (a.length !== b.length) return false; let f = 0; for (let i = 0; i < a.length; i++) f |= a.charCodeAt(i) ^ b.charCodeAt(i); return f === 0; };
export const adAnahtar = (ad) => adNormal(String(ad).normalize("NFC")).replace(/\s+/g, " ").trim();   // benzersizlik için: büyük/küçük, Türkçe harf, 0→o gibi benzerler aynı sayılır
export const kodYazi = (k) => String(k).padStart(4, "0");
// ARKADAŞ AD 1: arama anahtarı = adAnahtar (Türkçe harf, büyük/küçük, 0→o…) + aksansız (é→e, ñ→n, ß→ss). adn'yi DEĞİŞTİRMEZ (benzersizlik kuralı aynı kalır).
const AKSAN_EK = { "ß": "ss", "æ": "ae", "œ": "oe", "ø": "o", "đ": "d", "ð": "d", "ł": "l", "þ": "th" };
export const araAnahtar = (ad) => adAnahtar(ad).normalize("NFD").replace(/\p{M}+/gu, "").replace(/[ßæœøđðłþ]/g, (c) => AKSAN_EK[c]).normalize("NFC");
const UST = "\u{10FFFF}";                                  // önek aralığı: [q, q + U+10FFFF) — dizinle aranır (LIKE/GLOB'a gerek yok)
// ARKADAŞ AD 1 sorguları (testte EXPLAIN QUERY PLAN ile aynısı denetlenir). Hariç: kendin, dizinde olmayan (silinmiş; dolgu zaten sira_kod'da yok), engel iki yön.
const HARIC = " AND k.id != ? AND EXISTS (SELECT 1 FROM skor s WHERE s.id = k.id) AND NOT EXISTS (SELECT 1 FROM engel e WHERE (e.kim = ? AND e.kimi = k.id) OR (e.kim = k.id AND e.kimi = ?))";
export const AD_ARA_SQL = {
  // ÖNEK: iki dal da DİZİN SIRASINDA okur ve n satırda durur (UNIQUE(adn, kod) dizini · sira_ara_ara) → "ali" gibi yaygın önekte de en çok 2n satır
  onek: "SELECT id FROM (SELECT * FROM (SELECT k.id AS id, k.adn AS a, k.kod AS o FROM sira_kod k WHERE k.adn >= ? AND k.adn < ?" + HARIC + " ORDER BY k.adn, k.kod LIMIT ?)" +
    " UNION SELECT * FROM (SELECT k.id, r.ara, k.kod FROM sira_ara r JOIN sira_kod k ON k.id = r.id WHERE r.ara >= ? AND r.ara < ?" + HARIC + " ORDER BY r.ara LIMIT ?)) ORDER BY a, o, id LIMIT ?",
  // İÇEREN: dizin kullanamaz (tarama); yalnız önek yetmezse koşar ve dizin sırasında n eşleşmede durur
  icerik: "SELECT k.id AS id FROM sira_kod k LEFT JOIN sira_ara r ON r.id = k.id WHERE (instr(k.adn, ?) > 1 OR instr(r.ara, ?) > 1)" + HARIC + " ORDER BY k.adn, k.kod LIMIT ?"
};
export async function araYaz(db, id, adn) {                // aksanlı adın aksansız biçimi (aksansızsa satır silinir)
  const f = araAnahtar(adn);
  if (f === adn) await db.prepare("DELETE FROM sira_ara WHERE id = ?").bind(id).run();
  else await db.prepare("INSERT INTO sira_ara (id, ara) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET ara = excluded.ara").bind(id, f).run();
}
export async function araDoldur(db, adet = 400) {          // eski oyuncuların aksanlı adlarını sira_ara'ya parça parça doldurur (bitince tek okuma)
  const m = await db.prepare("SELECT deger FROM sira_meta WHERE ad = 'ara_imlec'").first(); if (m && m.deger === "bitti") return true;
  const r = (await db.prepare("SELECT id, adn FROM sira_kod WHERE id > ? ORDER BY id LIMIT ?").bind(m ? m.deger : "", adet).all()).results;
  const is = r.filter((x) => araAnahtar(x.adn) !== x.adn).map((x) => db.prepare("INSERT OR IGNORE INTO sira_ara (id, ara) VALUES (?, ?)").bind(x.id, araAnahtar(x.adn)));
  is.push(db.prepare("INSERT INTO sira_meta (ad, deger) VALUES ('ara_imlec', ?) ON CONFLICT(ad) DO UPDATE SET deger = excluded.deger").bind(r.length < adet ? "bitti" : r[r.length - 1].id));
  await db.batch(is); return r.length < adet;
}
const KOD_RE = /^[1-9][0-9]{3}$/;

// kimlikten kod adayları (belirlenimli sıra): özetin 8'er haneli parçaları, bitince özetin özeti (5 tur = 40 aday)
export async function kodAdaylari(id, tur = 5) {
  const l = []; let h = await karma("knockshot-kod-1:" + id);
  for (let t = 0; t < tur; t++) { for (let i = 0; i < 8; i++) { const k = 1000 + (parseInt(h.slice(i * 8, i * 8 + 8), 16) % 9000); if (!l.includes(k)) l.push(k); } h = await karma(h); }
  return l;
}
// oyuncunun kodunu verir; yoksa atar; adı değişmişse (adn) günceller. → kod (sayı) | null (o adın 9000 kodu da dolu)
// YARIŞ: aynı anda gelen iki istek aynı (ad, kod) çiftini isterse UNIQUE(adn, kod) birini reddeder (INSERT OR IGNORE → 0 satır); reddedilen sıradaki adaya geçer.
export async function kodVer(db, id, ad, simdi = Date.now(), derinlik = 0) {
  await hazir(db); const adn = adAnahtar(ad);
  const var_ = await db.prepare("SELECT adn, kod FROM sira_kod WHERE id = ?").bind(id).first();
  if (var_ && var_.adn === adn) return var_.kod;
  await araYaz(db, id, adn);                                 // ARKADAŞ AD 1: ad değişti / yeni kayıt → aksansız arama biçimi
  const adaylar = await kodAdaylari(id);
  if (var_) {                                                // ad değişti: önce eski kodla dene (kod değişmesin)
    for (const k of [var_.kod, ...adaylar.filter((x) => x !== var_.kod)]) {
      const r = await db.prepare("UPDATE OR IGNORE sira_kod SET adn = ?, kod = ? WHERE id = ?").bind(adn, k, id).run();
      if (r.meta.changes === 1) return k;
    }
  } else {
    for (const k of adaylar) {
      const r = await db.prepare("INSERT OR IGNORE INTO sira_kod (id, adn, kod, zaman) VALUES (?, ?, ?, ?)").bind(id, adn, k, simdi).run();
      if (r.meta.changes === 1) return k;
      const yaris = await db.prepare("SELECT adn, kod FROM sira_kod WHERE id = ?").bind(id).first();   // aynı kimlik için başka istek atamış olabilir
      if (yaris) return yaris.adn === adn ? yaris.kod : derinlik < 2 ? kodVer(db, id, ad, simdi, derinlik + 1) : yaris.kod;
    }
  }
  // 40 aday da dolu (aynı adı binlerce kişi almış): o adın ilk boş kodu
  const dolu = new Set((await db.prepare("SELECT kod FROM sira_kod WHERE adn = ?").bind(adn).all()).results.map((x) => x.kod));
  for (let i = 0, deneme = 0; i < 9000 && deneme < 20; i++) { const k = 1000 + ((adaylar[0] - 1000 + i) % 9000); if (dolu.has(k)) continue; deneme++;
    const r = var_ ? await db.prepare("UPDATE OR IGNORE sira_kod SET adn = ?, kod = ? WHERE id = ?").bind(adn, k, id).run()
      : await db.prepare("INSERT OR IGNORE INTO sira_kod (id, adn, kod, zaman) VALUES (?, ?, ?, ?)").bind(id, adn, k, simdi).run();
    if (r.meta.changes === 1) return k; }
  return null;
}

export async function kimlikDogrula(depo, g) {                       // → { o } | { hata }
  if (!g || !KIMLIK_RE.test(String(g.id || "")) || !ANAHTAR_RE.test(String(g.anahtar || ""))) return { hata: hata(400, "kimlik", "Kimlik ya da anahtar geçersiz.") };
  const o = await depo.al("oyuncu:" + g.id); if (!o) return { hata: hata(404, "yok", "Oyuncu kayıtlı değil. Önce sıralamaya ad ile katıl.") };
  if (!esit(String(o.anahtarKarma), await karma(g.anahtar))) return { hata: hata(403, "anahtar", "Anahtar uyuşmuyor.") };
  return { o };
}
export async function sayac(db, id, gun, alan, sinir) {              // günlük sayaç: sınır aşıldıysa false (artırmaz)
  const r = await db.prepare("SELECT ekle, yok, istek FROM ark_sayac WHERE id = ? AND gun = ?").bind(id, gun).first();
  if (r && r[alan] >= sinir) return false;
  await db.prepare("INSERT INTO ark_sayac (id, gun, " + alan + ") VALUES (?, ?, 1) ON CONFLICT(id, gun) DO UPDATE SET " + alan + " = " + alan + " + 1").bind(id, gun).run();
  return true;
}
export async function hedefBul(db, g) {                              // ad#kod → kimlik | null | undefined (biçim hatası)
  const ad = typeof g.ad === "string" ? g.ad : "", kod = String(g.kod ?? "");
  if (!ad || [...ad].length > 16 || !KOD_RE.test(kod)) return undefined;
  const r = await db.prepare("SELECT id FROM sira_kod WHERE adn = ? AND kod = ?").bind(adAnahtar(ad), Number(kod)).first();
  return r ? r.id : null;
}
const idKumesi = async (db, sql, id) => new Set((await db.prepare(sql).bind(id).all()).results.map((x) => x.x));
const yonetici = (istek, ayar) => String(ayar.yoneticiAnahtar || "").length < 24 ? hata(503, "kapali", "Yönetici ucu kapalı.")
  : !esit(String(istek.baslik && istek.baslik["x-yonetici-anahtar"] || ""), String(ayar.yoneticiAnahtar)) ? hata(403, "yetki", "Yetkisiz.") : null;
// sayfa imleci: son satırın sıra anahtarı + sıra numarası. Kimlik İÇERMEZ (anahtar: bölüm, yıldız, zaman, rastgele eşitlik bozucu).
const imlecYap = (x) => btoa(JSON.stringify([...x.r._a, x.sira])).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function imlecCoz(s) { try { const l = JSON.parse(atob(String(s).replace(/-/g, "+").replace(/_/g, "/"))); return Array.isArray(l) && l.length === 5 && l.every((v) => Number.isSafeInteger(v)) && l[4] >= 0 ? l : null; } catch { return null; } }
const haftaDogrula = (h, simdi) => HAFTA_RE.test(h) && Math.abs(haftaGunSayi(h) - haftaGunSayi(haftaAnahtarUtc(simdi))) <= 8;

/* istek: { yontem, yol, sorgu, baslik, govde }. db: D1. depo: çekirdeğin deposu. ayar: { yoneticiAnahtar }. */
export async function siralamaIsle(istek, db, depo, ayar = {}, simdi = Date.now(), A = SIRALAMA) {
  const y = String(istek.yontem).toUpperCase(); let yol = String(istek.yol).replace(/\/+$/, "");
  if (y === "OPTIONS") return cevap(204, null);
  if (!db) return hata(503, "depo", "Bu uç için D1 (VERITABANI) gerekli.");
  await hazir(db);
  const gun = gunUtc(simdi);

  if (yol === "/api/yonetici-kod") {                          // yönetici: bildirilen ad#kod → kimlik (yonetici-sil için)
    if (y !== "GET") return hata(405, "yontem", "Yalnız GET.");
    const yh = yonetici(istek, ayar); if (yh) return yh;
    const id = await hedefBul(db, istek.sorgu || {}); if (id === undefined) return hata(400, "adkod", "Ad ya da kod geçersiz.");
    if (!id) return hata(404, "bulunamadi", "Böyle bir oyuncu yok.");
    return cevap(200, { ok: true, id });
  }
  if (yol === "/api/yonetici-dizin") {                        // yönetici: dizini depodan kurar / onarır (yayından önce bir kez; dilim dilim)
    if (y !== "POST") return hata(405, "yontem", "Yalnız POST.");
    const yh = yonetici(istek, ayar); if (yh) return yh;
    const g = istek.govde || {};
    if (g.is === "durum") return cevap(200, { ok: true, kurulum: await dizinDurum(db), toplam: await dizinToplam(db, "genel") });
    if (g.is === "bastan") { await dizinOtoSifirla(db); return cevap(200, { ok: true, kurulum: await dizinDurum(db) }); }
    if (g.is === "ozet") { await dizinOzetOnar(db); return cevap(200, { ok: true, onarildi: true }); }
    if (g.is === "hafta") { const esik = haftaAnahtarUtc(simdi - 21 * 86400000); return cevap(200, { ok: true, silinen: await dizinHaftaBakim(db, esik), esik }); }
    const r = await dizinKur(db, typeof g.sonra === "string" ? g.sonra : null, kodVer, simdi);
    return cevap(200, { ok: true, ...r, toplam: await dizinToplam(db, "genel") });
  }

  if (yol === "/api/siralama") {
    if (y !== "GET" && y !== "POST") return hata(405, "yontem", "GET ya da POST.");
    const p = y === "GET" ? (istek.sorgu || {}) : (istek.govde || {});
    const tur = String(p.tur || "dunya"), olcut = String(p.olcut || "genel");
    if (tur !== "dunya" && tur !== "arkadas") return hata(400, "tur", "tur: dunya | arkadas");
    if (!["genel", "hafta", "kule"].includes(olcut)) return hata(400, "olcut", "olcut: genel | hafta | kule");
    let hafta = null;
    if (olcut !== "genel") { hafta = String(p.hafta || haftaAnahtarUtc(simdi)); if (!haftaDogrula(hafta, simdi)) return hata(400, "hafta", "Hafta geçersiz."); }
    const sayiAl = (v, vars) => (v === undefined || v === "" ? vars : Number(v));
    const boyut = sayiAl(p.boyut, A.sayfaBoyut), sayfa = sayiAl(p.sayfa, 1), cevreN = sayiAl(p.cevre, A.cevre);
    if (!Number.isInteger(boyut) || boyut < A.sayfaEnAz || boyut > A.sayfaEnCok) return hata(400, "boyut", "boyut " + A.sayfaEnAz + "–" + A.sayfaEnCok + " olmalı.");
    if (!Number.isInteger(cevreN) || cevreN < 0 || cevreN > A.cevreEnCok) return hata(400, "cevre", "cevre 0–" + A.cevreEnCok + " olmalı.");
    const imlec = p.sonra !== undefined && p.sonra !== "" ? imlecCoz(p.sonra) : null;
    if (p.sonra !== undefined && p.sonra !== "" && !imlec) return hata(400, "sonra", "İmleç geçersiz.");
    if (!Number.isInteger(sayfa) || sayfa < 1) return hata(400, "sayfa", "sayfa geçersiz.");
    if (!imlec && (sayfa - 1) * boyut > DIZIN.ofsetEnCok) return hata(400, "sayfa", "Bu kadar ilerisi sayfa numarasıyla okunmaz; yanıttaki 'sonraki' imlecini 'sonra' olarak gönder.");
    // kimlik: arkadaş görünümünde ZORUNLU ve anahtarlı; dünya görünümünde isteğe bağlı (anahtar verilirse arkadaş işareti ve engel süzgeci de çalışır)
    let benId = null, dogrulandi = false;
    if (tur === "arkadas" || (p.id && p.anahtar)) {
      if (y !== "POST") return hata(400, "yontem", "Anahtar yalnız POST gövdesinde gönderilir.");
      const d = await kimlikDogrula(depo, p); if (d.hata) return d.hata; benId = d.o.id; dogrulandi = true;
    } else if (p.id !== undefined && p.id !== "") { if (!KIMLIK_RE.test(String(p.id))) return hata(400, "kimlik", "Kimlik geçersiz."); benId = String(p.id); }
    const maske = false && String(p.maske || "") === "1";      /* 26.11 Onur: Dunya listesinde adlar ACIK (yildizli maske kapali). Geri acmak: "false && " sil. */ //            // yeni istemci: kalıcı Dünya listesinde arkadaş olmayanların adı/kodu GELMEZ (opak tutamaç gelir)
    let arkadaslar = new Set(), engel = new Set(), beniEngelleyen = new Set(), dostKume = new Set(), bekleyenKume = new Set(), gelenKume = new Set();
    if (dogrulandi) {
      const r = await db.batch([db.prepare("SELECT kimi AS x FROM arkadas WHERE kim = ?").bind(benId), db.prepare("SELECT kimi AS x FROM engel WHERE kim = ?").bind(benId), db.prepare("SELECT kim AS x FROM engel WHERE kimi = ?").bind(benId)]);
      [arkadaslar, engel, beniEngelleyen] = r.map((q) => new Set(q.results.map((x) => x.x)));
      if (maske) {                                           // SIRALAMA-TURNUVA 1: yalnız KARŞILIKLI arkadaşlık adı açar; tek yönlü satır = bekleyen / gelen istek
        const gelenler = new Set((await db.prepare("SELECT kim AS x FROM arkadas WHERE kimi = ?").bind(benId).all()).results.map((x) => x.x));
        dostKume = new Set([...arkadaslar].filter((x) => gelenler.has(x) && !engel.has(x) && !beniEngelleyen.has(x)));
        bekleyenKume = new Set([...arkadaslar].filter((x) => !gelenler.has(x))); gelenKume = new Set([...gelenler].filter((x) => !arkadaslar.has(x))); arkadaslar = dostKume;
      }
    }
    const yap = (x) => { const o = x.r, s = { sira: x.sira, ad: o.ad, kod: o.kod, bolum: o.bolum, yildiz: o.yildiz, avatar: o.avatar }; if (maske) s._o = o;
      if (olcut === "hafta") s.haftaPuan = o.puan; if (olcut === "kule") s.kat = o.puan;
      if (o.id === benId) s.ben = true; else if (arkadaslar.has(o.id)) s.arkadas = true;
      return s; };
    const gorunur = (x) => !engel.has(x.r.id);                // engellediğim oyuncu bana gösterilmez (sıra numaraları değişmez)
    // OYUN 26 — parca=ben: yalnız kişiye özel parça (ben + cevre + toplam). Sayfa satırları OKUNMAZ; onları istemci kimliksiz (önbellekten gelen) istekle alır.
    const yalnizBen = String(p.parca || "") === "ben";
    if (p.parca !== undefined && p.parca !== "" && !yalnizBen) return hata(400, "parca", "parca: ben");
    if (yalnizBen && (tur !== "dunya" || !benId)) return hata(400, "parca", "parca=ben yalnız dünya görünümünde ve id ile kullanılır.");
    const govde = { ok: true, tur, olcut };
    if (tur === "arkadas") {                                  // en çok 101 satır: kimliklerle doğrudan okunur, bellekte sıralanır
      const idler = [benId, ...[...arkadaslar].filter((x) => !engel.has(x) && !beniEngelleyen.has(x))];
      const l = (await dizinKimlikler(db, olcut, hafta, idler)).map((r, i) => ({ r, sira: i + 1 }));
      const bas = imlec ? imlec[4] : (sayfa - 1) * boyut, benX = l.find((x) => x.r.id === benId) || null;
      const ds = benX ? await dizinSira(db, olcut, hafta, benId, DIZIN, A.bellek) : null;
      Object.assign(govde, { toplam: l.length, sayfa: imlec ? null : sayfa, boyut, sayfaSayisi: Math.max(1, Math.ceil(l.length / boyut)), oyuncular: l.slice(bas, bas + boyut).map(yap),
        ben: benX ? { ...yap(benX), dunyaSira: ds ? ds.sira : null } : null, cevre: benX ? l.slice(Math.max(0, benX.sira - 1 - cevreN), benX.sira + cevreN).map(yap) : [],
        sonraki: bas + boyut < l.length ? imlecYap(l[bas + boyut - 1]) : null, dunyaToplam: await dizinToplam(db, olcut, hafta, A.bellek) });
    } else {
      const toplam = await dizinToplam(db, olcut, hafta, A.bellek), bas = imlec ? imlec[4] : (sayfa - 1) * boyut;
      const satirlar = yalnizBen ? [] : (await dizinOku(db, olcut, hafta, imlec ? { adet: boyut, sonra: imlec.slice(0, 4) } : { adet: boyut, ofset: bas })).map((r, i) => ({ r, sira: bas + i + 1 }));
      let ben = null, cevre = [], yaklasik = false;
      if (benId) { const s = await dizinSira(db, olcut, hafta, benId, DIZIN, A.bellek);
        if (s) { yaklasik = s.yaklasik; const bx = { r: s.satir, sira: s.sira }; ben = yap(bx);
          if (cevreN > 0) { const [on, ar] = [await dizinOku(db, olcut, hafta, { adet: cevreN, once: s.satir._a }), await dizinOku(db, olcut, hafta, { adet: cevreN, sonra: s.satir._a })];
            cevre = [...on.map((r, i) => ({ r, sira: s.sira - 1 - i })).reverse(), bx, ...ar.map((r, i) => ({ r, sira: s.sira + 1 + i }))].filter(gorunur).map(yap); } else cevre = [ben]; } }
      if (yalnizBen) Object.assign(govde, { parca: "ben", toplam, ben, cevre });
      else Object.assign(govde, { toplam, sayfa: imlec ? null : sayfa, boyut, sayfaSayisi: Math.max(1, Math.ceil(toplam / boyut)), oyuncular: satirlar.filter(gorunur).map(yap), ben, cevre,
        sonraki: satirlar.length === boyut && bas + boyut < toplam ? imlecYap(satirlar[satirlar.length - 1]) : null });
      if (yaklasik) govde.siraYaklasik = true;
    }
    if (!maske && String(p.maske || "") === "1") govde.maske = true;      /* 26.11: adlar acik ama isaret gider; yoksa oyun "eski sunucu" sanip adlari kendi yildizliyor */
    if (maske) { await maskele(govde, db, { benId: dogrulandi ? benId : null, dost: dostKume, bekleyen: bekleyenKume, gelen: gelenKume, simdi }); govde.maske = true; }
    if (hafta) govde.hafta = hafta; govde.zaman = simdi;
    return cevap(200, govde);
  }

  // ---- arkadaş ve engel uçları: hepsi POST + kimlik + anahtar ----
  if (y !== "POST") return hata(405, "yontem", "Yalnız POST.");
  const g = istek.govde || {}, d = await kimlikDogrula(depo, g); if (d.hata) return d.hata; const ben = d.o;
  if (!(await sayac(db, ben.id, gun, "istek", A.gunlukIstek))) return hata(429, "gunluk", "Bugünlük istek sınırı doldu.");
  if (yol === "/api/siralama-ara") {                          // HIRS 1 (Onur 18.12): sıralamada isim ara. { ad } ya da "ad#1234"; önce o harflerle başlayanlar, sonra içinde geçenler (en çok 12)
    const ham = String(g.ad || "").slice(0, 24), mk = /^(.*?)#(\d{4})$/.exec(ham.trim()), q = adAnahtar(mk ? mk[1] : ham);
    if ([...q].length < 2) return hata(400, "kisa", "En az 2 harf yaz.");
    const kac = q.replace(/[\\%_]/g, (c) => "\\" + c), N = 12;
    const bul = mk ? [await db.prepare("SELECT id FROM sira_kod WHERE adn = ? AND kod = ?").bind(q, Number(mk[2])).all()]
      : [await db.prepare("SELECT id FROM sira_kod WHERE adn >= ? AND adn < ? ORDER BY adn LIMIT ?").bind(q, q + "\uffff", 40).all()];
    if (!mk && bul[0].results.length < N && [...q].length >= 3) bul.push(await db.prepare("SELECT id FROM sira_kod WHERE adn LIKE ? ESCAPE '\\' LIMIT 40").bind("%" + kac + "%").all());
    const iliski = await db.batch([db.prepare("SELECT kimi AS x FROM arkadas WHERE kim = ?").bind(ben.id), db.prepare("SELECT kimi AS x FROM engel WHERE kim = ? UNION SELECT kim AS x FROM engel WHERE kimi = ?").bind(ben.id, ben.id)]);
    const ark = new Set(iliski[0].results.map((x) => x.x)), gizli = new Set(iliski[1].results.map((x) => x.x));
    const idler = [...new Set(bul.flatMap((b) => b.results.map((x) => x.id)))].filter((x) => !gizli.has(x));
    const l = (idler.length ? await dizinKimlikler(db, "genel", null, idler) : []).slice(0, N), oyuncular = [];
    for (const o of l) { const s = await dizinSira(db, "genel", null, o.id, DIZIN, A.bellek);
      oyuncular.push({ sira: s ? s.sira : null, ad: o.ad, kod: o.kod, bolum: o.bolum, yildiz: o.yildiz, avatar: o.avatar, ...(o.id === ben.id ? { ben: true } : ark.has(o.id) ? { arkadas: true } : {}) }); }
    return cevap(200, { ok: true, oyuncular, zaman: simdi });
  }
  const benKod = await kodVer(db, ben.id, ben.ad, simdi);

  if (yol === "/api/arkadas") {
    const r = await db.batch([db.prepare("SELECT kimi AS x FROM arkadas WHERE kim = ? ORDER BY zaman").bind(ben.id), db.prepare("SELECT kim AS x FROM arkadas WHERE kimi = ?").bind(ben.id),
      db.prepare("SELECT kimi AS x FROM engel WHERE kim = ? ORDER BY zaman").bind(ben.id), db.prepare("SELECT kim AS x FROM engel WHERE kimi = ?").bind(ben.id), db.prepare("SELECT ekle FROM ark_sayac WHERE id = ? AND gun = ?").bind(ben.id, gun)]);
    const benim = r[0].results.map((x) => x.x), ekleyen = new Set(r[1].results.map((x) => x.x)), engel = r[2].results.map((x) => x.x), beniEngelleyen = new Set(r[3].results.map((x) => x.x)), sy = r[4].results[0];
    const gor = benim.filter((x) => !beniEngelleyen.has(x));
    const satirlar = new Map((await dizinKimlikler(db, "genel", null, [...gor, ...engel])).map((s) => [s.id, s]));      // hesabını silen oyuncu dizinde yoktur → listede görünmez
    return cevap(200, { ok: true, ben: { ad: ben.ad, kod: benKod == null ? null : kodYazi(benKod) },
      arkadaslar: gor.filter((x) => satirlar.has(x)).map((x) => { const s = satirlar.get(x); return { ad: s.ad, kod: s.kod, bolum: s.bolum, yildiz: s.yildiz, avatar: s.avatar, karsilikli: ekleyen.has(x) }; }),
      engelliler: engel.filter((x) => satirlar.has(x)).map((x) => ({ ad: satirlar.get(x).ad, kod: satirlar.get(x).kod })),
      ekleyenSayisi: [...ekleyen].filter((x) => !beniEngelleyen.has(x)).length,
      sinir: { arkadasEnCok: A.arkadasEnCok, engelEnCok: A.engelEnCok, gunlukEkle: A.gunlukEkle, bugunKalanEkle: Math.max(0, A.gunlukEkle - (sy ? sy.ekle : 0)) }, zaman: simdi });
  }
  if (!["/api/arkadas-ekle", "/api/arkadas-kod", "/api/arkadas-ad", "/api/arkadas-cikar", "/api/engelle"].includes(yol)) return hata(404, "yol", "Uç yok.");
  const bulunamadi = async () => (await sayac(db, ben.id, gun, "yok", A.gunlukBulunamadi)) ? hata(404, "bulunamadi", "Böyle bir oyuncu bulunamadı. Adı ve kodu kontrol et.") : hata(429, "gunluk", "Bugün çok fazla yanlış deneme yapıldı.");
  // ARKADAŞ KOD 1 — YALNIZ KODLA ARAMA  { id, anahtar, kod:"3108" | "#3108" }  (ad yazılmaz; kod yalnız aynı ad içinde benzersizdir → aynı kodlu birkaç oyuncu olabilir)
  //   HER ZAMAN LİSTE (1 ya da daha çok eşleşme; tek eşleşmede de istek GİTMEZ, oyuncu onaylar): { ok, liste:true, adaylar:[{ad, kod, avatar, zaten}] } (en çok kodListeEnCok; KİMLİK YOK; seçim "ad#kod" ile mevcut /api/arkadas-ekle'ye gider)
  //   hiç yok → "bulunamadı". Kendin, engellediğin / seni engelleyen, hesabını silen ve dolgu oyuncular aday olmaz. Kimlik doğrulaması ve günlük istek sayacı yukarıda; liste/bulunamadı yanıtları ayrıca "yok" sayacına (ad toplama taramasını keser) yazılır.
  // ARKADAŞ AD 1 — ADLA ARAMA  { id, anahtar, ad:"kars" }  → { ok, liste:true, fazla, adaylar:[{ad, kod, avatar, zaten}] }  (KİMLİK YOK; seçim "ad#kod" ile /api/arkadas-ekle'ye gider)
  //   En az 3 harf. Eşleşme: arama anahtarı (Türkçe harf / büyük-küçük / aksan duyarsız) önce ÖNEK, sonra İÇEREN; en çok kodListeEnCok aday + fazla:true.
  //   Hariç: kendin, engellediğin, seni engelleyen, hesabını silen (dizinde yok) ve dolgu (sira_kod'da yok). 0 eşleşme → 200 + boş liste.
  //   Hız: kimlik + günlük istek (yukarıda) + kodla aramayla ORTAK günlük arama sayacı ("yok") + iki arama arası adAramaAraMs.
  if (yol === "/api/arkadas-ad") {
    const ham = typeof g.ad === "string" ? g.ad.normalize("NFC").replace(/\s+/g, " ").trim() : "";
    if ([...ham].length > 16 || !/^[\p{L}\p{M}\p{N} _.\-]*$/u.test(ham)) return hata(400, "adkod", "Ad geçersiz.");      // İLK AÇILIŞ DÜZELT 1: \p{M} (Devanagari vb. birleşen işaretler)
    const q = araAnahtar(ham);
    if ([...q.replace(/[ _.\-]/g, "")].length < A.adAramaEnAz) return hata(400, "kisa", "En az " + A.adAramaEnAz + " harf yaz.");
    const hiz = await db.prepare("INSERT INTO ark_arama (id, son) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET son = excluded.son WHERE ark_arama.son <= ?").bind(ben.id, simdi, simdi - A.adAramaAraMs).run();
    if (hiz.meta.changes !== 1) { const s0 = await db.prepare("SELECT son FROM ark_arama WHERE id = ?").bind(ben.id).first();
      return { durum: 429, govde: { ok: false, hata: "hizli", mesaj: "Biraz bekle.", bekleMs: Math.max(100, (s0 ? s0.son : simdi) + A.adAramaAraMs - simdi) } }; }
    if (!(await sayac(db, ben.id, gun, "yok", A.gunlukBulunamadi))) return hata(429, "gunluk", "Bugün çok fazla arama yaptın.");
    await araDoldur(db);
    const n = A.kodListeEnCok + 1, ust = q + UST;
    const onek = (await db.prepare(AD_ARA_SQL.onek)
      .bind(q, ust, ben.id, ben.id, ben.id, n, q, ust, ben.id, ben.id, ben.id, n, n).all()).results.map((x) => x.id);
    let ids = onek;
    if (ids.length < n) {                                  // İÇEREN (önekte bulunmayanlar): dizin kullanamaz → yalnız önek yetmezse, LIMIT ile
      const ic = (await db.prepare(AD_ARA_SQL.icerik)
        .bind(q, q, ben.id, ben.id, ben.id, n + onek.length).all()).results.map((x) => x.id);
      const gor = new Set(ids); ids = [...ids, ...ic.filter((x) => !gor.has(x) && gor.add(x))].slice(0, n);
    }
    const dost = await idKumesi(db, "SELECT kimi AS x FROM arkadas WHERE kim = ?", ben.id);
    const sat = new Map((await dizinKimlikler(db, "genel", null, ids.slice(0, A.kodListeEnCok))).map((s) => [s.id, s]));
    const adaylar = ids.slice(0, A.kodListeEnCok).filter((x) => sat.has(x)).map((x) => { const s = sat.get(x); return { ad: s.ad, kod: s.kod, avatar: s.avatar, zaten: dost.has(x) }; });
    return cevap(200, { ok: true, liste: true, fazla: ids.length > A.kodListeEnCok, adaylar });
  }
  let hedef;
  if (yol === "/api/arkadas-kod") {
    const kod = String(g.kod ?? "").trim().replace(/^#/, "");
    if (!KOD_RE.test(kod)) return hata(400, "adkod", "Kod 4 haneli olmalı.");
    const ids = (await db.prepare("SELECT k.id AS id FROM sira_kod k JOIN skor s ON s.id = k.id WHERE k.kod = ? AND k.id != ? AND NOT EXISTS (SELECT 1 FROM engel e WHERE (e.kim = ? AND e.kimi = k.id) OR (e.kim = k.id AND e.kimi = ?)) ORDER BY k.zaman, k.id LIMIT ?")
      .bind(Number(kod), ben.id, ben.id, ben.id, A.kodListeEnCok + 1).all()).results.map((x) => x.id);
    if (!ids.length) return bulunamadi();
    if (!(await sayac(db, ben.id, gun, "yok", A.gunlukBulunamadi))) return hata(429, "gunluk", "Bugün çok fazla kod araması yaptın.");      // liste de tarama sayılır
    const dost = await idKumesi(db, "SELECT kimi AS x FROM arkadas WHERE kim = ?", ben.id);
    const satir = (await dizinKimlikler(db, "genel", null, ids.slice(0, A.kodListeEnCok))).map((s) => ({ ad: s.ad, kod: s.kod, avatar: s.avatar, zaten: dost.has(s.id) }));
    return cevap(200, { ok: true, liste: true, fazla: ids.length > A.kodListeEnCok, adaylar: satir });
  } else {
    hedef = await hedefBul(db, g);
    if (hedef === undefined) return hata(400, "adkod", "Ad ya da kod geçersiz (kod 4 haneli).");
  }
  if (hedef === ben.id) return hata(400, "kendin", "Kendini ekleyemezsin.");
  const hs = hedef ? (await dizinKimlikler(db, "genel", null, [hedef]))[0] : null;
  const hSatir = hs ? { ad: hs.ad, kod: hs.kod, bolum: hs.bolum, yildiz: hs.yildiz, avatar: hs.avatar } : null;

  if (yol === "/api/arkadas-ekle") {
    if (!hs) return bulunamadi();
    const r = await db.batch([db.prepare("SELECT 1 AS v FROM engel WHERE kim = ? AND kimi = ?").bind(hedef, ben.id), db.prepare("SELECT 1 AS v FROM engel WHERE kim = ? AND kimi = ?").bind(ben.id, hedef),
      db.prepare("SELECT 1 AS v FROM arkadas WHERE kim = ? AND kimi = ?").bind(ben.id, hedef), db.prepare("SELECT COUNT(*) AS n FROM arkadas WHERE kim = ?").bind(ben.id), db.prepare("SELECT 1 AS v FROM arkadas WHERE kim = ? AND kimi = ?").bind(hedef, ben.id)]);
    if (r[0].results.length) return bulunamadi();             // beni engelleyen oyuncu: "bulunamadı" ile AYNI yanıt (engellendiğini anlayamaz)
    if (r[1].results.length) return hata(409, "engelli", "Bu oyuncuyu engelledin. Önce engeli kaldır.");
    if (r[2].results.length) return cevap(200, { ok: true, zaten: true, arkadas: hSatir });
    const n = r[3].results[0].n;
    if (n >= A.arkadasEnCok) return hata(409, "dolu", "Arkadaş listen dolu (en çok " + A.arkadasEnCok + ").");
    if (!(await sayac(db, ben.id, gun, "ekle", A.gunlukEkle))) return hata(429, "gunluk", "Bugün en çok " + A.gunlukEkle + " arkadaş ekleyebilirsin.");
    await db.prepare("INSERT OR IGNORE INTO arkadas (kim, kimi, zaman) VALUES (?, ?, ?)").bind(ben.id, hedef, simdi).run();
    return cevap(200, { ok: true, arkadas: { ...hSatir, karsilikli: r[4].results.length > 0 }, sayi: n + 1 });
  }
  if (yol === "/api/arkadas-cikar") {                         // listede yoksa da 200 (tekrar güvenli)
    const r = hedef ? await db.prepare("DELETE FROM arkadas WHERE kim = ? AND kimi = ?").bind(ben.id, hedef).run() : { meta: { changes: 0 } };
    return cevap(200, { ok: true, cikarildi: r.meta.changes === 1 });
  }
  // /api/engelle  { ad, kod, kaldir? }
  if (g.kaldir) { const r = hedef ? await db.prepare("DELETE FROM engel WHERE kim = ? AND kimi = ?").bind(ben.id, hedef).run() : { meta: { changes: 0 } }; return cevap(200, { ok: true, kaldirildi: r.meta.changes === 1 }); }
  if (!hs) return bulunamadi();
  const en = (await db.prepare("SELECT COUNT(*) AS n FROM engel WHERE kim = ?").bind(ben.id).first()).n;
  if (en >= A.engelEnCok) return hata(409, "dolu", "Engel listen dolu.");
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO engel (kim, kimi, zaman) VALUES (?, ?, ?)").bind(ben.id, hedef, simdi),
    db.prepare("DELETE FROM arkadas WHERE (kim = ? AND kimi = ?) OR (kim = ? AND kimi = ?)").bind(ben.id, hedef, hedef, ben.id)   // iki yöndeki arkadaşlık da biter
  ]);
  return cevap(200, { ok: true, engellendi: true });
}

export async function listeEskiSay(db, simdi = Date.now(), A = SIRALAMA) {      // örneklenmiş sayaç: 20'de bir, 20 artırır
  if (Math.random() * A.listeSayOran < 1) { try { await hazir(db); await db.prepare("INSERT INTO ark_sayac (id, gun, istek) VALUES ('liste_eski', ?, ?) ON CONFLICT(id, gun) DO UPDATE SET istek = istek + excluded.istek").bind(gunUtc(simdi), A.listeSayOran).run(); } catch (e) {} }
}
// OYUN 27 — anahtarsız, kendiliğinden kurulum ve bakım (functions/api/[[yol]].js her istekte çağırır)
export const kurulumDurum = (db, no) => dizinDurum(db, no);
export const otoKur = (db, simdi = Date.now()) => dizinOtoKur(db, { kodAdaylari, adAnahtar, kodVer }, simdi);
// OYUN 29: IP sayaç satırlarının ve günlük tuzların temizliği (anahtarsız günlük bakımın parçası). Bugün ve dün kalır; daha eskisi silinir.
// Eski sürümden kalan TUZSUZ "ip:" satırlarının hepsi ilk bakımda silinir. Oyuncu kayıtlarına dokunmaz.
export async function ipBakim(db, simdi = Date.now()) {
  const dun = gunUtc(simdi - 86400000);
  try {
    const r = await db.batch([db.prepare("DELETE FROM depo WHERE k >= 'ip:' AND k < 'ip;'"),
      db.prepare("DELETE FROM depo WHERE k >= 'ipg:' AND k < ?").bind("ipg:" + dun), db.prepare("DELETE FROM depo WHERE k >= 'tuz:' AND k < ?").bind("tuz:" + dun)]);
    return { eski: r[0].meta.changes, ip: r[1].meta.changes, tuz: r[2].meta.changes };
  } catch (e) { return null; }                                  // depo tablosu henüz yoksa (hiç oyuncu yok)
}
export const otoHafta = async (db, simdi = Date.now()) => { const r = await dizinOtoHafta(db, gunUtc(simdi), haftaAnahtarUtc(simdi - 21 * 86400000)); if (r !== null) await ipBakim(db, simdi); return r; };
// ESKİ UÇ: GET /api/liste (ve ?hafta= / ?kule=). D1 varken çekirdeğe gitmez, DİZİNDEN okunur (ilk 100). Yanıt biçimi çekirdekle aynı + 'kod'.
//   'id' alanı: A.listeKimlik = acik → gerçek kimlik (bugünkü davranış) · takma → kimlikten türetilmiş, geri çözülemeyen takma ad · kapali → alan yok.
//   İstemci ?s=2 gönderirse (yeni sürüm) ayara bakılmaz, 'id' HİÇ gönderilmez. Eski istemci sayısı 'liste_eski' sayacından izlenir.
export async function listeIsle(istek, db, simdi = Date.now(), A = SIRALAMA) {
  await hazir(db);
  const q = istek.sorgu || {}, yeni = String(q.s || "") === "2";
  let olcut = "genel", hafta = null;
  if (q.kule !== undefined && q.kule !== "") { olcut = "kule"; hafta = String(q.kule); } else if (q.hafta !== undefined && q.hafta !== "") { olcut = "hafta"; hafta = String(q.hafta); }
  if (hafta && !haftaDogrula(hafta, simdi)) return hata(400, "hafta", "Hafta geçersiz.");
  const l = await dizinOku(db, olcut, hafta, { adet: A.listeSinir }), mod = yeni ? "kapali" : A.listeKimlik;
  const oyuncular = [];
  for (const o of l) { const s = { ...(mod === "acik" ? { id: o.id } : mod === "takma" ? { id: "x" + (await karma("knockshot-takma-1:" + o.id)).slice(0, 23) } : {}), ad: o.ad, bolum: o.bolum, yildiz: o.yildiz, avatar: o.avatar, kod: o.kod };
    if (olcut === "hafta") s.haftaPuan = o.puan; if (olcut === "kule") s.kat = o.puan; oyuncular.push(s); }
  // eski biçimli istek sayacı ÖRNEKLENİR (her isteğe bir yazma, günlük 100.000 satırlık yazma kotasını yerdi): 20'de bir, 20 artırılır
  if (!yeni) await listeEskiSay(db, simdi, A);
  const govde = { ok: true, toplam: await dizinToplam(db, olcut, hafta), oyuncular, zaman: simdi }; if (hafta) govde.hafta = hafta;
  return cevap(200, govde);
}

// yazma kancası: çekirdek bir oyuncuyu kaydedip güncelledikten sonra (kaydol / skor / avatar) → kod atanır, dizin güncellenir, yanıta 'kod' eklenir
export async function yazmaSonrasi(db, depo, id, govde, simdi = Date.now()) {
  const o = await depo.al("oyuncu:" + id); if (!o) return govde;
  const cikti = {}, k = await kodVer(db, o.id, o.ad, simdi); await dizinYaz(db, o, cikti);
  if (cikti.eskiAd != null && cikti.eskiAd !== o.ad) { try { await adGecmisYaz(db, o.id, cikti.eskiAd, o.ad, simdi); } catch (e) { /* geçmiş yazılamasa da asıl iş sürer */ } }      // PANO 2
  if (govde && govde.oyuncu) govde.oyuncu.kod = k == null ? null : kodYazi(k);
  return govde;
}
// "verimi sil" / yönetici silmesi: o kimliğin kodu, dizin satırları, arkadaşlıkları (iki yön), engelleri ve sayaçları
export async function siralamaSil(db, id) {
  await hazir(db);
  await db.batch([db.prepare("DELETE FROM sira_kod WHERE id = ?").bind(id), db.prepare("DELETE FROM arkadas WHERE kim = ? OR kimi = ?").bind(id, id),
    db.prepare("DELETE FROM engel WHERE kim = ? OR kimi = ?").bind(id, id), db.prepare("DELETE FROM ark_sayac WHERE id = ?").bind(id),
    db.prepare("DELETE FROM sira_ara WHERE id = ?").bind(id), db.prepare("DELETE FROM ark_arama WHERE id = ?").bind(id), db.prepare(AD_SIL_SQL).bind(id)]);      // ARKADAŞ AD 1: aksansız arama biçimi + son arama zamanı
  await dizinSil(db, id);
}
