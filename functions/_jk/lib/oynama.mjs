// KNOCK SHOT — OYNAMA KAYDI (OYUN 20). Her bölüm denemesi bir satır: zorluk gerçek oyuncu verisiyle ayarlansın diye.
// AYRI DOSYA, çünkü lib\cekirdek.mjs hazirla.mjs ile v5-birlesik\yayin\lib'den birebir kopyalanır (üstüne yazılır); bu dosyaya dokunulmaz.
// Çekirdekteki mevcut uçlar ve `depo` tablosu DEĞİŞMEZ. Yalnız D1'de çalışır (KV'de uç 503 "depo" döner).
//
// SAKLANAN: rastgele oyuncu kimliği, bölüm, mod, sonuç, kalan top, yıldız, verilen top, satın alınan ek top, sürüm adı, gün (YYYY-AA-GG).
// SAKLANMAYAN: ad, e-posta, cihaz kimliği, konum, IP (karması da değil), saat. Hız sınırı IP'ye değil kimliğe ve güne göredir.
// Sözleşme: Drive > Knock Shot\gorevler\OYNAMA-KAYDI-SOZLESME.md
import { satinKabul, satinSil, satinBakim } from "./satinoyun.mjs";
import { karma, KIMLIK_RE, ANAHTAR_RE } from "./cekirdek.mjs";
import { reklamKabul, reklamSil, reklamBakimOyun, REKLAM_OYUN } from "./reklamoyun.mjs";
import { ulkeSil, ulkeBakim } from "./ulke.mjs";      // PANO ÜLKE 1: oyuncu ülkesi (ayrı tablo) aynı silme / saklama yolunda      // REKLAM KAYDI 1: pakette isteğe bağlı "reklam" alanı (yoksa hiçbir şey değişmez)

export const OYNAMA = {
  govdeEnCokBayt: 8192,        // POST gövdesi (20 kayıt ≈ 3 KB)
  istekEnCokKayit: 20,         // bir istekte (pakette) en çok kayıt
  oyuncuGunluk: 300,           // oyuncu başına sunucu günü (UTC) başına en çok kayıt
  toplamGunluk: 100000,        // bütün oyuncular, gün başına (sel koruması)
  gunGeri: 14, gunIleri: 1,    // kaydın günü sunucu gününden en çok bu kadar geride / ileride olabilir (çevrim dışı kuyruk)
  kuleEnCokKat: 300, enCokTop: 150, enCokEkTop: 100,
  saklamaGun: 180,             // OYUN 21: bundan eski günlerin satırları silinir (ortam: OYNAMA_SAKLAMA_GUN, en az 15)
  bakimDilim: 200,             // istek sırasında kendiliğinden bakım: bir seferde en çok bu kadar satır (oyuncunun günün ilk kaydında)
  bakimEnCok: 5000,            // yönetici bakım ucunda bir istekte en çok
  ozetGunlukSinir: 30          // yönetici özeti: oyuncu başına gün başına en çok bu kadar deneme SAYILIR (tek kimlik ortalamayı bozmasın)
};
export const MODLAR = ["normal", "usta", "turnuva", "kule", "gunluk"];
export const SONUCLAR = ["kazandi", "kaybetti", "birakti"];
const GUN_RE = /^\d{4}-\d{2}-\d{2}$/, SURUM_RE = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,23}$/;
const tam = (v, en_az, en_cok) => Number.isInteger(v) && v >= en_az && v <= en_cok;
const gunSayi = (a) => { const p = a.split("-"); return Math.floor(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000); };
export const gunUtc = (ms) => new Date(ms).toISOString().slice(0, 10);
function esit(a, b) { if (a.length !== b.length) return false; let f = 0; for (let i = 0; i < a.length; i++) f |= a.charCodeAt(i) ^ b.charCodeAt(i); return f === 0; }
const cevap = (durum, govde) => ({ durum, govde });
const hata = (durum, kod, mesaj, ek) => ({ durum, govde: { ok: false, hata: kod, mesaj, ...(ek || {}) } });

/* Tek kaydı doğrular. → { ok:true, kayit } | { ok:false, neden }.  SAF işlev (depo yok). */
export function oynamaDogrula(k, bolumSayisi, bugun, A = OYNAMA) {
  if (!k || typeof k !== "object" || Array.isArray(k)) return { ok: false, neden: "kayıt nesne değil" };
  if (!tam(k.sira, 1, 2147483647)) return { ok: false, neden: "sira" };
  if (!MODLAR.includes(k.mod)) return { ok: false, neden: "mod" };
  if (!SONUCLAR.includes(k.sonuc)) return { ok: false, neden: "sonuc" };
  if (!tam(k.bolum, 1, k.mod === "kule" ? A.kuleEnCokKat : bolumSayisi)) return { ok: false, neden: "bolum" };
  if (!tam(k.kalanTop, 0, A.enCokTop)) return { ok: false, neden: "kalanTop" };
  if (!tam(k.yildiz, 0, 3)) return { ok: false, neden: "yildiz" };
  if (k.sonuc !== "kazandi" && k.yildiz !== 0) return { ok: false, neden: "yildiz (kazanılmayan denemede 0 olmalı)" };
  if (k.top !== undefined && k.top !== null && !tam(k.top, 1, A.enCokTop)) return { ok: false, neden: "top" };
  if (k.ekTop !== undefined && k.ekTop !== null && !tam(k.ekTop, 0, A.enCokEkTop)) return { ok: false, neden: "ekTop" };
  if (typeof k.surum !== "string" || !SURUM_RE.test(k.surum)) return { ok: false, neden: "surum" };
  if (typeof k.gun !== "string" || !GUN_RE.test(k.gun) || Number.isNaN(gunSayi(k.gun))) return { ok: false, neden: "gun" };
  const f = gunSayi(k.gun) - gunSayi(bugun);
  if (f < -A.gunGeri || f > A.gunIleri) return { ok: false, neden: "gun (çok eski ya da ileride)" };
  return { ok: true, kayit: { sira: k.sira, gun: k.gun, bolum: k.bolum, mod: k.mod, sonuc: k.sonuc, kalan: k.kalanTop, yildiz: k.yildiz, top: k.top ?? null, ekTop: k.ekTop ?? null, surum: k.surum } };
}

// ---------- D1 şeması (yalnız YENİ tablolar; `depo` tablosuna dokunulmaz). Aynısı: sema\oynama.sql ----------
export const SEMA = [
  "CREATE TABLE IF NOT EXISTS oynama (no INTEGER PRIMARY KEY, id TEXT NOT NULL, sira INTEGER NOT NULL, gun TEXT NOT NULL, bolum INTEGER NOT NULL, mod TEXT NOT NULL, sonuc TEXT NOT NULL, kalan INTEGER NOT NULL, yildiz INTEGER NOT NULL, top INTEGER, ek_top INTEGER, surum TEXT NOT NULL)",
  "CREATE UNIQUE INDEX IF NOT EXISTS oynama_tekil ON oynama (id, sira)",
  "CREATE INDEX IF NOT EXISTS oynama_bolum ON oynama (mod, bolum)",
  "CREATE INDEX IF NOT EXISTS oynama_gun_sira ON oynama (gun)",
  "CREATE TABLE IF NOT EXISTS oynama_oyuncu (id TEXT PRIMARY KEY, anahtar_karma TEXT NOT NULL, gun TEXT NOT NULL, say INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS oynama_oyuncu_gun ON oynama_oyuncu (gun)",      // SORGU YÜKÜ 1: saklama bakımı (gun < eşik) her oyuncunun günün ilk paketinde koşar → tablo taranmasın
  "CREATE TABLE IF NOT EXISTS oynama_gun (gun TEXT PRIMARY KEY, say INTEGER NOT NULL)",
  // OYUN 25: YENİ kayıtlar paket olarak saklanır: bir istek = bir satır (eskiden kayıt başına bir satır + 3 dizin satırı yazılıyordu).
  //   veri = JSON dizi; her kayıt [sira, gun, bolum, mod, sonuc, kalan, yildiz, top, ekTop, surum].  gun = paketteki EN YENİ kaydın günü (saklama süresi buna göre).
  //   (id, paket) birincil anahtar → aynı paket iki kez gelirse ikincisi yazılmaz (çift sayım yok).
  //   Eski `oynama` tablosu DURUR (canlıdaki satırlar okunmaya devam eder), artık ona yazılmaz. Okuma: `oynama_tum` görünümü ikisini birleştirir.
  "CREATE TABLE IF NOT EXISTS oynama_paket (id TEXT NOT NULL, paket INTEGER NOT NULL, gun TEXT NOT NULL, adet INTEGER NOT NULL, veri TEXT NOT NULL, PRIMARY KEY (id, paket)) WITHOUT ROWID",
  "CREATE INDEX IF NOT EXISTS oynama_paket_gun ON oynama_paket (gun)",
  "CREATE VIEW IF NOT EXISTS oynama_tum AS SELECT id, sira, gun, bolum, mod, sonuc, kalan, yildiz, top, ek_top, surum FROM oynama UNION ALL "
    + "SELECT p.id, json_extract(j.value, '$[0]'), json_extract(j.value, '$[1]'), json_extract(j.value, '$[2]'), json_extract(j.value, '$[3]'), json_extract(j.value, '$[4]'), json_extract(j.value, '$[5]'), json_extract(j.value, '$[6]'), json_extract(j.value, '$[7]'), json_extract(j.value, '$[8]'), json_extract(j.value, '$[9]') FROM oynama_paket p, json_each(p.veri) j"
];
let kuruldu = false;
const temizEsik = new WeakMap();            // SORGU YÜKÜ 1: db → saklama bakımının "silinecek bir şey kalmadı" dediği son eşik günü (yalnız kendiliğinden bakım için)
const REKLAM_OYUN_DILIM = REKLAM_OYUN.bakimDilim;
async function hazir(db) { if (kuruldu) return; await db.batch(SEMA.map((s) => db.prepare(s))); kuruldu = true; }

/* Kimliği doğrular. Sıralamaya kayıtlı oyuncuysa onun anahtarı; değilse bu kimliğin İLK oynama kaydındaki anahtar geçerlidir. */
async function kimlik(g, db, depo) {
  if (!KIMLIK_RE.test(String(g.id || "")) || !ANAHTAR_RE.test(String(g.anahtar || ""))) return { hata: hata(400, "kimlik", "Kimlik ya da anahtar geçersiz.") };
  const kar = await karma(g.anahtar), oyuncu = await depo.al("oyuncu:" + g.id);
  const satir = await db.prepare("SELECT anahtar_karma, gun, say FROM oynama_oyuncu WHERE id = ?").bind(g.id).first();
  const beklenen = oyuncu ? oyuncu.anahtarKarma : satir ? satir.anahtar_karma : null;
  if (beklenen && !esit(String(beklenen), kar)) return { hata: hata(403, "anahtar", "Anahtar uyuşmuyor.") };
  return { kar, satir };
}
function yonetici(istek, ayar) {
  if (String(ayar.yoneticiAnahtar || "").length < 24) return hata(503, "kapali", "Yönetici ucu kapalı (YONETICI_ANAHTAR tanımlı değil).");
  if (!esit(String(istek.baslik && istek.baslik["x-yonetici-anahtar"] || ""), String(ayar.yoneticiAnahtar))) return hata(403, "yetki", "Yetkisiz.");
  return null;
}
const oran = (a, b) => (b ? Math.round((a / b) * 1000) / 1000 : null), yuvarla = (x) => (x === null || x === undefined ? null : Math.round(x * 100) / 100);

export const OYNAMA_YOLLARI = ["/api/oynama", "/api/oynama-sil", "/api/yonetici-oynama", "/api/yonetici-oynama-bakim"];
const gunCikar = (gun, n) => new Date((gunSayi(gun) - n) * 86400000).toISOString().slice(0, 10);
export const saklamaGunu = (A) => Math.max(15, A.saklamaGun);          // gün penceresinden (14) kısa olamaz
/* SAKLAMA SÜRESİ: `saklamaGun` günden eski satırları siler, en çok `enCok` satır. → { silinen, kalan, esik }.
   Oyuncu sayaç satırları (son kaydı eşikten eski, oynama satırı kalmamış) ve günlük toplam satırları da temizlenir. */
export async function oynamaBakim(db, simdi = Date.now(), A = OYNAMA, enCok = A.bakimDilim) {
  if (!db) return { silinen: 0, kalan: 0, esik: null };
  await hazir(db);
  const esik = gunCikar(gunUtc(simdi), saklamaGunu(A));      // gun < esik olanlar silinir
  const r = await db.batch([
    db.prepare("DELETE FROM oynama WHERE no IN (SELECT no FROM oynama WHERE gun < ? ORDER BY gun LIMIT ?)").bind(esik, enCok),
    db.prepare("DELETE FROM oynama_paket WHERE (id, paket) IN (SELECT id, paket FROM oynama_paket WHERE gun < ? ORDER BY gun LIMIT ?)").bind(esik, enCok),
    db.prepare("DELETE FROM oynama_oyuncu WHERE gun < ? AND id NOT IN (SELECT DISTINCT id FROM oynama) AND id NOT IN (SELECT DISTINCT id FROM oynama_paket)").bind(esik),
    db.prepare("DELETE FROM oynama_gun WHERE gun < ?").bind(esik)
  ]);
  let rk = 0; try { rk = await reklamBakimOyun(db, esik); } catch (e) { rk = Infinity; }
  try { if (await satinBakim(db, esik, enCok)) rk = Infinity; } catch (e) { rk = Infinity; }
  try { await ulkeBakim(db, esik); } catch (e) {}      // PANO ÜLKE 1: son görülme günü eşikten eski ülke satırları      // REKLAM KAYDI 1: reklam sayaçları aynı saklama süresiyle (yanıttaki sayılara girmez)
  const ch = (x) => (x && x.meta && x.meta.changes) || 0, silinen = ch(r[0]) + ch(r[1]);                         // eski satır + paket (paket = bir istek)
  // SORGU YÜKÜ 1: bu eşikte silinecek satır kalmadıysa (hiçbir dilim dolmadı) aynı çalışma örneği aynı eşikle kendiliğinden bakımı tekrar koşmaz
  if (ch(r[0]) < enCok && ch(r[1]) < enCok && rk < REKLAM_OYUN_DILIM) temizEsik.set(db, esik); else temizEsik.delete(db);
  const k = ch(r[0]) >= enCok || ch(r[1]) >= enCok ? await db.prepare("SELECT (SELECT COUNT(*) FROM oynama WHERE gun < ?) + (SELECT COUNT(*) FROM oynama_paket WHERE gun < ?) AS n").bind(esik, esik).first() : { n: 0 };
  return { silinen, kalan: k ? k.n : 0, esik };
}
/* istek: { yontem, yol, sorgu, baslik, govde, govdeBayt }.  db: D1 bağlaması (yoksa null).  depo: çekirdeğin deposu (yalnız OKUNUR: "oyuncu:<id>").
   ayar: { bolumSayisi, yoneticiAnahtar }.  → { durum, govde } */
export async function oynamaIsle(istek, db, depo, ayar, simdi = Date.now(), A = OYNAMA) {
  const y = istek.yontem.toUpperCase(), yol = istek.yol.replace(/\/+$/, ""), g = istek.govde, bugun = gunUtc(simdi);
  if (y === "OPTIONS") return cevap(204, null);
  if (!db) return hata(503, "depo", "Oynama kaydı için D1 bağlaması gerekir.");

  if (yol === "/api/yonetici-oynama") {                     // GET ?mod=normal&surum=&gunden=&gune=   (x-yonetici-anahtar başlığı)
    if (y !== "GET") return hata(405, "yontem", "Yöntem desteklenmiyor.");
    const yh = yonetici(istek, ayar); if (yh) return yh;
    const s = istek.sorgu || {}, mod = s.mod === undefined || s.mod === "" ? "normal" : String(s.mod);
    if (!MODLAR.includes(mod)) return hata(400, "mod", "Mod geçersiz.");
    const kosul = ["mod = ?"], deger = [mod];
    if (s.surum) { if (!SURUM_RE.test(String(s.surum))) return hata(400, "surum", "Sürüm geçersiz."); kosul.push("surum = ?"); deger.push(String(s.surum)); }
    for (const [ad, isl] of [["gunden", ">="], ["gune", "<="]]) if (s[ad]) { if (!GUN_RE.test(String(s[ad]))) return hata(400, "gun", "Gün geçersiz (YYYY-AA-GG)."); kosul.push("gun " + isl + " ?"); deger.push(String(s[ad])); }
    let N_gun = A.ozetGunlukSinir;
    if (s.gunluk !== undefined && s.gunluk !== "") { N_gun = Number(s.gunluk); if (!Number.isInteger(N_gun) || N_gun < 1 || N_gun > A.oyuncuGunluk) return hata(400, "gunluk", "gunluk 1-" + A.oyuncuGunluk + " arası tam sayı olmalı."); }
    await hazir(db);
    const N = "WHERE " + kosul.join(" AND ");
    // s: süzülmüş satırlar + oyuncunun o gündeki kaçıncı denemesi (rn).  g: EN AZ 2 FARKLI GÜNDE görülen kimlikler ("güvenilir": tek seferlik sahte kimlikler dışarıda).
    const CTE = "WITH s AS (SELECT o.*, ROW_NUMBER() OVER (PARTITION BY id, gun ORDER BY sira) AS rn FROM oynama_tum o " + N + "), g AS (SELECT id FROM oynama_tum GROUP BY id HAVING COUNT(DISTINCT gun) >= 2) ";
    const r = await db.prepare(CTE + "SELECT s.bolum AS bolum, COUNT(*) AS deneme, SUM(sonuc = 'kazandi') AS kazanma, SUM(sonuc = 'kaybetti') AS kaybetme, SUM(sonuc = 'birakti') AS birakma, AVG(CASE WHEN sonuc = 'kazandi' THEN kalan END) AS ort_kalan, AVG(CASE WHEN sonuc = 'kazandi' THEN yildiz END) AS ort_yildiz, AVG(top) AS ort_top, SUM(ek_top > 0) AS ek_top_alan, COUNT(DISTINCT s.id) AS oyuncu, "
      + "SUM(g.id IS NOT NULL) AS g_deneme, SUM(g.id IS NOT NULL AND sonuc = 'kazandi') AS g_kazanma, SUM(g.id IS NOT NULL AND sonuc = 'birakti') AS g_birakma, AVG(CASE WHEN g.id IS NOT NULL AND sonuc = 'kazandi' THEN kalan END) AS g_ort_kalan, COUNT(DISTINCT g.id) AS g_oyuncu "
      + "FROM s LEFT JOIN g ON g.id = s.id WHERE s.rn <= ? GROUP BY s.bolum ORDER BY s.bolum").bind(...deger, N_gun).all();
    const t = await db.prepare(CTE + "SELECT COUNT(*) AS ham, SUM(s.rn <= ?) AS deneme, COUNT(DISTINCT s.id) AS oyuncu, COUNT(DISTINCT g.id) AS g_oyuncu, MIN(gun) AS ilk, MAX(gun) AS son FROM s LEFT JOIN g ON g.id = s.id").bind(...deger, N_gun).first();
    const sv = await db.prepare("SELECT surum, COUNT(*) AS deneme FROM oynama_tum WHERE mod = ? GROUP BY surum ORDER BY deneme DESC LIMIT 20").bind(mod).all();
    const ham = t ? t.ham || 0 : 0, sayilan = t ? t.deneme || 0 : 0;
    return cevap(200, { ok: true, mod, surum: s.surum ? String(s.surum) : null, gunden: s.gunden || null, gune: s.gune || null, gunlukSinir: N_gun, saklamaGun: saklamaGunu(A),
      toplam: { deneme: sayilan, hamDeneme: ham, kirpilan: ham - sayilan, oyuncu: t ? t.oyuncu : 0, guvenilirOyuncu: t ? t.g_oyuncu : 0, ilkGun: t ? t.ilk : null, sonGun: t ? t.son : null },
      bolumler: r.results.map((x) => ({ bolum: x.bolum, deneme: x.deneme, oyuncu: x.oyuncu, kazanma: x.kazanma, kaybetme: x.kaybetme, birakma: x.birakma,
        kazanmaOrani: oran(x.kazanma, x.deneme), birakmaOrani: oran(x.birakma, x.deneme), ortKalanTop: yuvarla(x.ort_kalan), ortYildiz: yuvarla(x.ort_yildiz), ortVerilenTop: yuvarla(x.ort_top), ekTopAlanDeneme: x.ek_top_alan || 0,
        guvenilir: { oyuncu: x.g_oyuncu || 0, deneme: x.g_deneme || 0, kazanmaOrani: oran(x.g_kazanma || 0, x.g_deneme || 0), birakmaOrani: oran(x.g_birakma || 0, x.g_deneme || 0), ortKalanTop: yuvarla(x.g_ort_kalan) } })),
      surumler: sv.results, zaman: simdi });
  }
  if (yol === "/api/yonetici-oynama-bakim") {               // POST (x-yonetici-anahtar): saklama süresini aşan satırları siler; "kalan" > 0 ise yeniden çağrılır
    if (y !== "POST") return hata(405, "yontem", "Yöntem desteklenmiyor.");
    const yh = yonetici(istek, ayar); if (yh) return yh;
    const b = await oynamaBakim(db, simdi, A, A.bakimEnCok);
    return cevap(200, { ok: true, silinen: b.silinen, kalan: b.kalan, esik: b.esik, saklamaGun: saklamaGunu(A) });
  }

  if (y !== "POST") return hata(405, "yontem", "Yöntem desteklenmiyor.");
  if (istek.govdeBayt > A.govdeEnCokBayt) return hata(413, "buyuk", "Gövde çok büyük (en çok " + A.govdeEnCokBayt + " bayt).");
  if (!g || typeof g !== "object" || Array.isArray(g)) return hata(400, "govde", "Gövde JSON nesnesi olmalı.");

  if (yol === "/api/oynama-sil") {                          // oyuncu kendi oynama kayıtlarını siler (sıralamaya kayıtlı olmasa da)
    await hazir(db); const d = await kimlik(g, db, depo); if (d.hata) return d.hata;
    const s = await oynamaSil(db, g.id); return cevap(200, { ok: true, silinen: s });
  }

  if (yol === "/api/oynama") {
    // REKLAM KAYDI 1: "reklam" alanı varsa kayitlar boş olabilir (yalnız reklam sayaçları). Alan yoksa (eski istemci) kurallar ve yanıtlar AYNEN.
    const rk = g.reklam !== undefined && g.reklam !== null, sk = g.satin !== undefined && g.satin !== null, yalnizReklam = (rk || sk) && Array.isArray(g.kayitlar) && g.kayitlar.length === 0;
    if (!yalnizReklam && (!Array.isArray(g.kayitlar) || g.kayitlar.length < 1)) return hata(400, "kayit", "kayitlar dizisi boş ya da yok.");
    if (g.kayitlar.length > A.istekEnCokKayit) return hata(400, "kayit", "Bir istekte en çok " + A.istekEnCokKayit + " kayıt.");
    await hazir(db); const d = await kimlik(g, db, depo); if (d.hata) return d.hata;
    const rs = rk ? { reklam: await reklamKabul(db, g.id, g.reklam, simdi) } : {};      // önce reklam: oynama kısmı 429 / 503 dönse de sayılır; yeniden gönderimde paket no ile çift sayılmaz
    if (sk) rs.satin = await satinKabul(db, g.id, g.satin, simdi);
    if (yalnizReklam) return cevap(200, { ok: true, kabul: 0, yinelenen: 0, sinirAsan: 0, kalanHak: Math.max(0, A.oyuncuGunluk - (d.satir && d.satir.gun === bugun ? d.satir.say : 0)), gecersiz: 0, ...rs });
    const gecerli = [], nedenler = [];
    g.kayitlar.forEach((k, i) => { const v = oynamaDogrula(k, ayar.bolumSayisi, bugun, A); if (v.ok) gecerli.push(v.kayit); else nedenler.push({ sira: k && Number.isInteger(k.sira) ? k.sira : null, dizin: i, neden: v.neden }); });
    if (!gecerli.length) return hata(400, "kayit", "Geçerli kayıt yok.", { gecersiz: nedenler.length, nedenler: nedenler.slice(0, 5), ...rs });
    const say = d.satir && d.satir.gun === bugun ? d.satir.say : 0, hak = A.oyuncuGunluk - say;
    if (hak <= 0) return hata(429, "gunluk", "Bugünlük kayıt sınırı doldu.", { kalanHak: 0, ...rs });
    const tg = await db.prepare("SELECT say FROM oynama_gun WHERE gun = ?").bind(bugun).first();
    if ((tg ? tg.say : 0) >= A.toplamGunluk) return hata(503, "dolu", "Bugünlük toplam kayıt sınırı doldu.", (rk || sk) ? rs : undefined);
    const al = gecerli.slice(0, hak), tasan = gecerli.length - al.length;
    // PAKET KİMLİĞİ: istemci 'paket' (tam sayı) gönderir; göndermezse (eski istemci) paketteki en küçük sıra numarası kullanılır.
    // Aynı (kimlik, paket) ikinci kez gelirse HİÇBİR ŞEY yazılmaz, sayaçlar artmaz; yanıt 200 ve hepsi 'yinelenen' → istemci kuyruğundan düşer.
    let paket = g.paket; if (paket === undefined || paket === null) paket = Math.min(...al.map((k) => k.sira));
    if (!tam(paket, 1, 2147483647)) return hata(400, "paket", "paket 1–2147483647 arası tam sayı olmalı.", (rk || sk) ? rs : undefined);
    const temel = { gecersiz: nedenler.length, ...(nedenler.length ? { nedenler: nedenler.slice(0, 5) } : {}), paket };
    const enYeni = al.reduce((m, k) => (k.gun > m ? k.gun : m), al[0].gun), veri = JSON.stringify(al.map((k) => [k.sira, k.gun, k.bolum, k.mod, k.sonuc, k.kalan, k.yildiz, k.top, k.ekTop, k.surum]));
    // TEK YAZMA: bütün paket tek satır. Aynı anda gelen çift istekte birincil anahtar yalnız birini kabul eder (changes = 1); sayaçlar yalnız o zaman artar.
    const ek = await db.prepare("INSERT OR IGNORE INTO oynama_paket (id, paket, gun, adet, veri) VALUES (?, ?, ?, ?, ?)").bind(g.id, paket, enYeni, al.length, veri).run();
    const yeni = ek.meta.changes === 1 ? al.length : 0;
    if (yeni) await db.batch([
      db.prepare("INSERT INTO oynama_oyuncu (id, anahtar_karma, gun, say) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET say = CASE WHEN oynama_oyuncu.gun = excluded.gun THEN oynama_oyuncu.say + excluded.say ELSE excluded.say END, gun = excluded.gun").bind(g.id, d.satir ? d.satir.anahtar_karma : d.kar, bugun, al.length),
      db.prepare("INSERT INTO oynama_gun (gun, say) VALUES (?, ?) ON CONFLICT(gun) DO UPDATE SET say = say + excluded.say").bind(bugun, al.length)
    ]);
    if (yeni && (!d.satir || d.satir.gun !== bugun) && temizEsik.get(db) !== gunCikar(bugun, saklamaGunu(A))) { try { await oynamaBakim(db, simdi, A, A.bakimDilim); } catch (e) {} }      // saklama süresi: oyuncunun günün ilk paketinde küçük dilim
    return cevap(200, { ok: true, kabul: yeni, yinelenen: al.length - yeni, sinirAsan: yeni ? tasan : 0, kalanHak: hak - yeni, ...temel, ...rs });
  }
  return hata(404, "yol", "Uç yok.");
}

/* Bir kimliğin bütün oynama kayıtlarını siler ("verimi sil" ve yönetici silmesi bunu da çağırır). → silinen satır sayısı */
export async function oynamaSil(db, id) {
  if (!db || !KIMLIK_RE.test(String(id || ""))) return 0;
  await hazir(db);
  const n = await db.prepare("SELECT (SELECT COUNT(*) FROM oynama WHERE id = ?) + COALESCE((SELECT SUM(adet) FROM oynama_paket WHERE id = ?), 0) AS n").bind(id, id).first();
  await db.batch([db.prepare("DELETE FROM oynama WHERE id = ?").bind(id), db.prepare("DELETE FROM oynama_paket WHERE id = ?").bind(id), db.prepare("DELETE FROM oynama_oyuncu WHERE id = ?").bind(id)]);
  await reklamSil(db, id);
  await satinSil(db, id);
  await ulkeSil(db, id);      // PANO ÜLKE 1: ülke satırı da gider (dönen sayı DEĞİŞMEZ)      // REKLAM KAYDI 1: reklam sayaçları da ("verimi sil", yönetici silmesi, /api/oynama-sil). Dönen sayı DEĞİŞMEZ (oynama kaydı sayısı).
  return (n && n.n) || 0;
}
