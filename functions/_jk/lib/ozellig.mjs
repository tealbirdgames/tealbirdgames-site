// ÖZEL LİG / DÜELLO 1 — davetle kurulan küçük, süreli ligler (Turnuva içinde). Yalnız D1. Tek uç: POST /api/ozel-lig { id, anahtar, is, … }
//   is: liste | bak | kur | katil | lig | basla | cikar | cik | davet | red | puan
// MOD: "yildiz" (lig süresince her bölümde ulaşılan en iyi yıldız, ≤3, toplanır) · "bolum" (yalnız kurucunun seçtiği 3–10 bölüm).
// AKIŞ: kur → bekleme odası (en çok 24 saat; kurucu "basla" der, demezse 24 saatte kendiliğinden başlar; o an tek kişiyse lig kapanır)
//       → sürüyor (1/3/7 gün; ilk ¼'ünde hâlâ katılınabilir) → bitti (7 gün geçmişte görünür, sonra silinir).
// GİZLİLİK: yanıtlarda oyuncu kimliği YOK. Üyeler birbirinin adını ve avatarını görür; üye "no" ile anılır (kurucunun "çıkar" işlemi).
// HİLE ÖNLEMİ (puan istemciden gelir): yıldız 0–3, bölüm ≤ oyuncunun sunucudaki bölümü + 1, mod "bolum"da yalnız seçili bölümler, yalnız lig sürerken,
//   bölüm başına yalnız ARTAR, iki iyileşme arası ≥ 8 sn, günde ≤ 400 puan olayı. Kimlik + anahtar her istekte.
import { adDogrula } from "./cekirdek.mjs";
import { kimlikDogrula, hedefBul, hazir as siralamaHazir } from "./siralama.mjs";
import { dizinKimlikler } from "./dizin.mjs";

const GUN = 86400000;
export const OZEL_LIG = {
  bekleMs: GUN,                 // bekleme odası en çok 24 saat
  sayacSilOlasilik: 0.1,        // PANO D1 1: bakımların ~%10'unda eski sayaç satırları silinir
  gunler: [1, 3, 7],
  kisiEnAz: 2, kisiEnCok: 20,
  bolumEnAz: 3, bolumEnCok: 10,
  acikEnCok: 3,                 // aynı anda açık (bekleyen + süren) lig
  gunlukKur: 5,
  gunlukIstek: 1500,
  gunlukPuan: 400,
  puanAraMs: 8000,              // iki puan iyileşmesi arası en az
  gecmisMs: 7 * GUN,            // biten lig bu kadar görünür
  gecKatilimOran: 0.25,         // başladıktan sonra sürenin bu kadarında hâlâ katılınabilir
  davetEnCok: 40,               // lig başına bekleyen davet
  bolumSayisi: 225,
};
export const OZEL_LIG_YOLLARI = ["/api/ozel-lig"];
export const SEMA_OZEL_LIG = [
  "CREATE TABLE IF NOT EXISTS ozellig (kod TEXT PRIMARY KEY, ad TEXT NOT NULL, mod TEXT NOT NULL, bolumler TEXT NOT NULL DEFAULT '', gun INTEGER NOT NULL, en_cok INTEGER NOT NULL, kurucu TEXT NOT NULL, olusma INTEGER NOT NULL, bas INTEGER, bit INTEGER, son_no INTEGER NOT NULL DEFAULT 1, odul INTEGER NOT NULL DEFAULT 0)",
  "CREATE INDEX IF NOT EXISTS ozellig_bas ON ozellig (bas, olusma)",
  "CREATE INDEX IF NOT EXISTS ozellig_bit ON ozellig (bit)",
  "CREATE TABLE IF NOT EXISTS ozellig_uye (kod TEXT NOT NULL, id TEXT NOT NULL, no INTEGER NOT NULL, katilma INTEGER NOT NULL, puan INTEGER NOT NULL DEFAULT 0, zaman INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (kod, id))",
  "CREATE INDEX IF NOT EXISTS ozellig_uye_id ON ozellig_uye (id)",
  "CREATE TABLE IF NOT EXISTS ozellig_b (kod TEXT NOT NULL, id TEXT NOT NULL, bolum INTEGER NOT NULL, yildiz INTEGER NOT NULL, PRIMARY KEY (kod, id, bolum))",
  "CREATE TABLE IF NOT EXISTS ozellig_davet (kod TEXT NOT NULL, id TEXT NOT NULL, kimden TEXT NOT NULL, zaman INTEGER NOT NULL, PRIMARY KEY (kod, id))",
  "CREATE INDEX IF NOT EXISTS ozellig_davet_id ON ozellig_davet (id)",
  "CREATE INDEX IF NOT EXISTS ozellig_davet_kimden ON ozellig_davet (kimden)",
  // KÜRSÜ / KUPA (Onur kararı): altın-eşya ödülü YOK; kalıcı ama yalnız gösterişlik sayaç. Lig bitince SUNUCUDA hesaplanır (istemci bildirimiyle artmaz), bir lig bir kez sayılır (ozellig.odul).
  "CREATE TABLE IF NOT EXISTS ozellig_kupa (id TEXT PRIMARY KEY, altin INTEGER NOT NULL DEFAULT 0, gumus INTEGER NOT NULL DEFAULT 0, bronz INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS ozellig_sayac (id TEXT NOT NULL, gun TEXT NOT NULL, kur INTEGER NOT NULL DEFAULT 0, istek INTEGER NOT NULL DEFAULT 0, puan INTEGER NOT NULL DEFAULT 0, son INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (id, gun))",
];
const kurulu = new WeakSet();
export async function ozelligHazir(db) { if (kurulu.has(db)) return; await siralamaHazir(db); await db.batch(SEMA_OZEL_LIG.map((s) => db.prepare(s))); kurulu.add(db); }

const cevap = (durum, govde) => ({ durum, govde });
const hata = (durum, kod, mesaj, ek) => cevap(durum, { ok: false, hata: kod, mesaj, ...(ek || {}) });
const gunUtc = (ms) => new Date(ms).toISOString().slice(0, 10);
export const KOD_HARF = "ACDEFGHJKMNPQRTUVWXY3479";             // karıştırılmaz: 0/O, 1/I/L, 2/Z, 5/S, 8/B, 6/G… yok
export const LIG_KOD_RE = new RegExp("^[" + KOD_HARF + "]{6}$");
export const ligKodNormal = (k) => String(k || "").toUpperCase().replace(/[\s-]/g, "").slice(0, 12);
function kodUret() { const b = new Uint8Array(6); crypto.getRandomValues(b); let s = ""; for (const x of b) s += KOD_HARF[x % KOD_HARF.length]; return s; }   // 256 % 24 = 16 → küçük bir eğilim, kod tahminini anlamlı kolaylaştırmaz

// ---- yaşam döngüsü ----
export function durumBul(l, simdi, A = OZEL_LIG) {
  if (l.bas == null) return simdi < l.olusma + A.bekleMs ? "bekliyor" : "oto";
  return simdi < l.bit ? "suruyor" : "bitti";
}
async function ligSilTam(db, kod) {
  await db.batch(["DELETE FROM ozellig_b WHERE kod = ?", "DELETE FROM ozellig_uye WHERE kod = ?", "DELETE FROM ozellig_davet WHERE kod = ?", "DELETE FROM ozellig WHERE kod = ?"].map((s) => db.prepare(s).bind(kod)));
}
const uyeSay = async (db, kod) => (await db.prepare("SELECT COUNT(*) AS n FROM ozellig_uye WHERE kod = ?").bind(kod).first()).n;
// Sıralama kuralı (tek yer): puan çok olan önde; eşitlikte o puana önce ulaşan; sonra katılma sırası.
const siraKarsilastir = (a, b) => b.puan - a.puan || (a.puan > 0 ? a.zaman - b.zaman : 0) || a.no - b.no;
// Kürsü: 3+ kişide 1. altın (kupa), 2. gümüş, 3. bronz madalya; düelloda (2 kişi) yalnız kazanana kupa. Puanı 0 olan kürsüye çıkmaz.
export function odulTuru(sira, puan, kisi) {
  if (!(puan > 0) || kisi < 2) return null;      // tek kişi kalan ligde kürsü yok (tek başına kupa toplanamaz)
  if (kisi === 2) return sira === 1 ? "altin" : null;
  return sira === 1 ? "altin" : sira === 2 ? "gumus" : sira === 3 ? "bronz" : null;
}
async function odulDagit(db, l) {      // bir kez: odul 0→1 geçişini yapan istek dağıtır (aynı anda iki istek gelse de tek sayım)
  const r = await db.prepare("UPDATE ozellig SET odul = 1 WHERE kod = ? AND odul = 0").bind(l.kod).run();
  if (!r.meta || r.meta.changes !== 1) return 0;
  const u = (await db.prepare("SELECT id, no, puan, zaman FROM ozellig_uye WHERE kod = ?").bind(l.kod).all()).results.sort(siraKarsilastir);
  const yaz = [];
  u.forEach((x, i) => { const t = odulTuru(i + 1, x.puan, u.length); if (t) yaz.push(db.prepare("INSERT INTO ozellig_kupa (id, " + t + ") VALUES (?, 1) ON CONFLICT(id) DO UPDATE SET " + t + " = " + t + " + 1").bind(x.id)); });
  if (yaz.length) await db.batch(yaz);
  return yaz.length;
}
export async function kupaAl(db, id) { const r = await db.prepare("SELECT altin, gumus, bronz FROM ozellig_kupa WHERE id = ?").bind(id).first(); return { altin: r ? r.altin : 0, gumus: r ? r.gumus : 0, bronz: r ? r.bronz : 0 }; }
// Tembel çözüm: bekleme süresi dolmuşsa başlat ya da kapat; bittiyse kürsü sayacını bir kez işle; geçmiş süresi dolmuşsa sil. → güncel satır | null (silindi)
export async function cozumle(db, l, simdi, A = OZEL_LIG) {
  if (!l) return null;
  if (l.bas == null && simdi >= l.olusma + A.bekleMs) {
    if ((await uyeSay(db, l.kod)) >= A.kisiEnAz) { const bas = l.olusma + A.bekleMs, bit = bas + l.gun * GUN; await db.prepare("UPDATE ozellig SET bas = ?, bit = ? WHERE kod = ? AND bas IS NULL").bind(bas, bit, l.kod).run(); l = { ...l, bas, bit }; }
    else { await ligSilTam(db, l.kod); return null; }
  }
  if (l.bit != null && simdi >= l.bit && !l.odul) { await odulDagit(db, l); l = { ...l, odul: 1 }; }
  if (l.bit != null && simdi >= l.bit + A.gecmisMs) { await ligSilTam(db, l.kod); return null; }
  return l;
}
const ligAl = async (db, kod) => await db.prepare("SELECT * FROM ozellig WHERE kod = ?").bind(kod).first();
const bolumListe = (l) => (l.bolumler ? l.bolumler.split(",").map(Number) : []);
const katilimSon = (l, A) => (l.bas == null ? l.olusma + A.bekleMs : l.bas + Math.floor(l.gun * GUN * A.gecKatilimOran));
async function acikSay(db, id, simdi, A) {      // aynı anda açık (bekleyen ya da süren) lig sayısı; süresi dolanlar tembel çözülür
  const l = (await db.prepare("SELECT o.* FROM ozellig_uye u JOIN ozellig o ON o.kod = u.kod WHERE u.id = ?").bind(id).all()).results;
  let n = 0; for (const x of l) { const c = await cozumle(db, x, simdi, A); if (c && durumBul(c, simdi, A) !== "bitti") n++; } return n;
}
async function engelVar(db, id, digerleri) {
  if (!digerleri.length) return false;
  const soru = digerleri.map(() => "?").join(",");
  return !!(await db.prepare("SELECT 1 AS x FROM engel WHERE (kim = ? AND kimi IN (" + soru + ")) OR (kimi = ? AND kim IN (" + soru + ")) LIMIT 1").bind(id, ...digerleri, id, ...digerleri).first());
}
async function karsilikliMi(db, a, b) {
  return !!(await db.prepare("SELECT 1 AS x FROM arkadas a JOIN arkadas b ON b.kim = a.kimi AND b.kimi = a.kim WHERE a.kim = ? AND a.kimi = ?").bind(a, b).first());
}
async function sayacArt(db, id, gun, alan, sinir) {
  const r = await db.prepare("SELECT " + alan + " AS n FROM ozellig_sayac WHERE id = ? AND gun = ?").bind(id, gun).first();
  if (r && r.n >= sinir) return false;
  await db.prepare("INSERT INTO ozellig_sayac (id, gun, " + alan + ") VALUES (?, ?, 1) ON CONFLICT(id, gun) DO UPDATE SET " + alan + " = " + alan + " + 1").bind(id, gun).run();
  return true;
}
// üye satırları (ad + avatar dizinden; kimlik yanıta girmez)
async function uyeler(db, depo, l, benId, A) {
  const u = (await db.prepare("SELECT id, no, puan, zaman, katilma FROM ozellig_uye WHERE kod = ?").bind(l.kod).all()).results
    .sort(siraKarsilastir);
  const prof = new Map((await dizinKimlikler(db, "genel", null, u.map((x) => x.id))).map((s) => [s.id, s]));
  const secili = bolumListe(l), enBuyuk = secili.length ? Math.max(...secili) : 0;
  const out = [], bitti = l.bit != null && l.odul;
  for (let i = 0; i < u.length; i++) {
    const x = u[i]; let s = prof.get(x.id);
    if (!s) { const o = await depo.al("oyuncu:" + x.id); s = o ? { ad: o.ad, avatar: o.avatar && o.avatar.tur === "hazir" ? o.avatar : null, bolum: o.bolum } : { ad: "?", avatar: null, bolum: 1 }; }
    const satir = { no: x.no, ad: s.ad, avatar: s.avatar || null, puan: x.puan, sira: i + 1 };      // eşitlikte o puana önce ulaşan önde (sonra katılma sırası)
    if (x.id === benId) satir.ben = true;
    if (x.id === l.kurucu) satir.kurucu = true;
    if (bitti) { const t = odulTuru(i + 1, x.puan, u.length); if (t) satir.odul = t; }      // kürsü (sunucu hesabı; sayaçla aynı kural)
    if (secili.length && (s.bolum || 1) < enBuyuk) satir.kilitli = secili.filter((b) => b > (s.bolum || 1)).length;
    out.push(satir);
  }
  return out;
}
function ozet(l, simdi, A, ek) {
  const durum = durumBul(l, simdi, A);
  return { lig: l.kod, ad: l.ad, mod: l.mod, gun: l.gun, enCok: l.en_cok, bolumler: bolumListe(l), durum,
    otoBaslaMs: l.bas == null ? Math.max(0, l.olusma + A.bekleMs - simdi) : null,
    kalanMs: durum === "suruyor" ? l.bit - simdi : null, bitisMs: durum === "bitti" ? simdi - l.bit : null,
    katilimAcik: durum !== "bitti" && simdi < katilimSon(l, A), ...(ek || {}) };
}
async function detay(db, depo, l, benId, simdi, A) {
  const u = await uyeler(db, depo, l, benId, A), ben = u.find((x) => x.ben) || null;
  return ozet(l, simdi, A, { kisi: u.length, benKurucu: l.kurucu === benId, benNo: ben ? ben.no : null, uyeler: u, ...(l.odul ? { kupalarim: await kupaAl(db, benId) } : {}) });
}
async function uyeMi(db, kod, id) { return await db.prepare("SELECT no FROM ozellig_uye WHERE kod = ? AND id = ?").bind(kod, id).first(); }
async function uyeCikar(db, kod, id) { await db.batch([db.prepare("DELETE FROM ozellig_b WHERE kod = ? AND id = ?").bind(kod, id), db.prepare("DELETE FROM ozellig_uye WHERE kod = ? AND id = ?").bind(kod, id)]); }
// "ligden çık" (ve silme): bekleyen ligde kurucu çıkarsa kuruculuk en eski üyeye geçer; kimse kalmazsa lig silinir. Süren/biten ligde yalnız kendi satırı silinir.
async function ayril(db, l, id) {
  await uyeCikar(db, l.kod, id);
  const kalan = await db.prepare("SELECT id FROM ozellig_uye WHERE kod = ? ORDER BY no LIMIT 1").bind(l.kod).first();
  if (!kalan) { await ligSilTam(db, l.kod); return "silindi"; }
  if (l.kurucu === id) { await db.prepare("UPDATE ozellig SET kurucu = ? WHERE kod = ?").bind(kalan.id, l.kod).run(); return "devredildi"; }
  return "cikti";
}

/* "Verilerimi sil" / yönetici silmesi adımı → { lig, davet } (sayılar) */
export async function ozelligSil(db, id) {
  await ozelligHazir(db);
  const l = (await db.prepare("SELECT o.* FROM ozellig_uye u JOIN ozellig o ON o.kod = u.kod WHERE u.id = ?").bind(id).all()).results;
  for (const x of l) await ayril(db, x, id);
  const d = await db.prepare("SELECT COUNT(*) AS n FROM ozellig_davet WHERE id = ? OR kimden = ?").bind(id, id).first();
  // kurucusu olduğu ama üyesi olmadığı lig kalmamalı (ayril devreder); emniyet: kalan varsa en eski üyeye devret
  const kalan = (await db.prepare("SELECT kod FROM ozellig WHERE kurucu = ?").bind(id).all()).results;
  for (const k of kalan) { const u = await db.prepare("SELECT id FROM ozellig_uye WHERE kod = ? ORDER BY no LIMIT 1").bind(k.kod).first(); if (u) await db.prepare("UPDATE ozellig SET kurucu = ? WHERE kod = ?").bind(u.id, k.kod).run(); else await ligSilTam(db, k.kod); }
  const k = await db.prepare("SELECT 1 AS x FROM ozellig_kupa WHERE id = ?").bind(id).first();
  await db.batch([db.prepare("DELETE FROM ozellig_davet WHERE id = ? OR kimden = ?").bind(id, id), db.prepare("DELETE FROM ozellig_sayac WHERE id = ?").bind(id), db.prepare("DELETE FROM ozellig_kupa WHERE id = ?").bind(id)]);
  return { lig: l.length, davet: (d && d.n) || 0, kupa: k ? 1 : 0 };
}

/* Bakım: bekleme süresi dolanları başlat/kapat, geçmişi dolanları sil. → { cozulen, silinen } */
export async function ozelligBakim(db, simdi = Date.now(), A = OZEL_LIG, enCok = 50) {
  await ozelligHazir(db);
  const l = (await db.prepare("SELECT * FROM ozellig WHERE (bas IS NULL AND olusma <= ?) OR (bit IS NOT NULL AND bit <= ?) OR (bit IS NOT NULL AND bit <= ? AND odul = 0) LIMIT ?").bind(simdi - A.bekleMs, simdi - A.gecmisMs, simdi, enCok).all()).results;
  let silinen = 0; for (const x of l) if (!(await cozumle(db, x, simdi, A))) silinen++;
  // PANO D1 1: eski günlük sayaç satırlarının silinmesi SEYREK (her bakımda değil; bakım çalışma örneği başına günde bir koşar → günde yüzlerce kez tarıyordu).
  //   Sayaç okumaları hep (id, bugün) ile yapılır: eski satırlar davranışı değiştirmez, yalnız yer kaplar. sema/pano_d1.sql'deki gun dizini kurulunca silme yalnız eski satırları okur.
  if (Math.random() < (A.sayacSilOlasilik === undefined ? 1 : A.sayacSilOlasilik)) await db.prepare("DELETE FROM ozellig_sayac WHERE gun < ?").bind(gunUtc(simdi - 3 * GUN)).run();
  return { cozulen: l.length, silinen };
}

export async function ozelligIsle(istek, db, depo, ayar = {}, simdi = Date.now(), A = OZEL_LIG) {
  const y = String(istek.yontem).toUpperCase();
  if (y === "OPTIONS") return cevap(204, null);
  if (y !== "POST") return hata(405, "yontem", "Yalnız POST.");
  if (!db) return hata(503, "depo", "Bu uç için D1 (VERITABANI) gerekli.");
  await ozelligHazir(db);
  const g = istek.govde && typeof istek.govde === "object" && !Array.isArray(istek.govde) ? istek.govde : null;
  if (!g) return hata(400, "govde", "Gövde JSON nesnesi olmalı.");
  const d = await kimlikDogrula(depo, g); if (d.hata) return d.hata; const ben = d.o;
  const gun = gunUtc(simdi), bolumSayisi = Number(ayar.bolumSayisi) || A.bolumSayisi;
  if (!(await sayacArt(db, ben.id, gun, "istek", A.gunlukIstek))) return hata(429, "gunluk", "Bugünlük istek sınırı doldu.");
  if (Math.random() < 0.01) { try { await ozelligBakim(db, simdi, A, 10); } catch (e) {} }
  const is = String(g.is || "");

  if (is === "liste") {
    const l = (await db.prepare("SELECT o.* FROM ozellig_uye u JOIN ozellig o ON o.kod = u.kod WHERE u.id = ?").bind(ben.id).all()).results;
    const ligler = [];
    for (const x of l) { const c = await cozumle(db, x, simdi, A); if (!c) continue;
      const u = await uyeler(db, depo, c, ben.id, A), b = u.find((z) => z.ben), bir = u[0];
      ligler.push(ozet(c, simdi, A, { kisi: u.length, benKurucu: c.kurucu === ben.id, sira: b ? b.sira : null, puan: b ? b.puan : 0, birinci: bir && bir.puan > 0 ? { ad: bir.ad, puan: bir.puan } : null })); }
    const sira = { bekliyor: 0, oto: 0, suruyor: 1, bitti: 2 };
    ligler.sort((a, b) => sira[a.durum] - sira[b.durum] || (a.kalanMs ?? a.otoBaslaMs ?? -a.bitisMs) - (b.kalanMs ?? b.otoBaslaMs ?? -b.bitisMs));
    const dv = (await db.prepare("SELECT d.kod, d.kimden, o.* FROM ozellig_davet d JOIN ozellig o ON o.kod = d.kod WHERE d.id = ? ORDER BY d.zaman DESC LIMIT 20").bind(ben.id).all()).results;
    const kimler = new Map((await dizinKimlikler(db, "genel", null, [...new Set(dv.map((x) => x.kimden))])).map((s) => [s.id, s]));
    const davetler = [];
    for (const x of dv) { const c = await cozumle(db, x, simdi, A); if (!c || !(simdi < katilimSon(c, A)) || durumBul(c, simdi, A) === "bitti") { await db.prepare("DELETE FROM ozellig_davet WHERE kod = ? AND id = ?").bind(x.kod, ben.id).run(); continue; }
      const k = kimler.get(x.kimden); davetler.push(ozet(c, simdi, A, { kisi: await uyeSay(db, c.kod), kimden: k ? { ad: k.ad, avatar: k.avatar } : null })); }
    const acik = ligler.filter((x) => x.durum !== "bitti");
    const sayac = await db.prepare("SELECT kur FROM ozellig_sayac WHERE id = ? AND gun = ?").bind(ben.id, gun).first();
    const sonMs = acik.reduce((m, x) => Math.max(m, x.kalanMs != null ? simdi + x.kalanMs : simdi + (x.otoBaslaMs || 0) + x.gun * GUN), 0);
    return cevap(200, { ok: true, ligler, davetler, sinir: { acikEnCok: A.acikEnCok, acik: acik.length, gunlukKur: A.gunlukKur, kurulan: sayac ? sayac.kur : 0, kisiEnCok: A.kisiEnCok, bolumEnAz: A.bolumEnAz, bolumEnCok: A.bolumEnCok, gunler: A.gunler }, kupalarim: await kupaAl(db, ben.id),
      puanSonMs: sonMs ? sonMs - simdi : 0 });   // istemci: bu kadar ms boyunca yıldız olaylarını gönderir (açık ligi yoksa hiç göndermez)
  }

  if (is === "kur") {
    const ad = adDogrula(g.ad); if (!ad.ok) return hata(400, "ad", ad.neden);
    const mod = g.mod === "bolum" ? "bolum" : g.mod === "yildiz" ? "yildiz" : null; if (!mod) return hata(400, "mod", "Mod yildiz ya da bolum olmalı.");
    const gn = Number(g.gun); if (!A.gunler.includes(gn)) return hata(400, "gun", "Süre 1, 3 ya da 7 gün olmalı.");
    const enCok = Number(g.enCok); if (!Number.isInteger(enCok) || enCok < A.kisiEnAz || enCok > A.kisiEnCok) return hata(400, "kisi", "Kişi sınırı " + A.kisiEnAz + "–" + A.kisiEnCok + ".");
    let bolumler = "";
    if (mod === "bolum") {
      const l = Array.isArray(g.bolumler) ? [...new Set(g.bolumler.map(Number))] : [];
      if (l.length < A.bolumEnAz || l.length > A.bolumEnCok || !l.every((b) => Number.isInteger(b) && b >= 1 && b <= bolumSayisi)) return hata(400, "bolumler", A.bolumEnAz + "–" + A.bolumEnCok + " bölüm seç.");
      if (l.some((b) => b > (ben.bolum || 1))) return hata(400, "kilitli", "Yalnız açtığın bölümleri seçebilirsin.");
      bolumler = l.sort((a, b) => a - b).join(",");
    }
    if ((await acikSay(db, ben.id, simdi, A)) >= A.acikEnCok) return hata(409, "sinir", "Aynı anda en çok " + A.acikEnCok + " özel ligde olabilirsin.");
    if (!(await sayacArt(db, ben.id, gun, "kur", A.gunlukKur))) return hata(429, "kur-sinir", "Bugün en çok " + A.gunlukKur + " lig kurabilirsin.");
    let kod = null;
    for (let i = 0; i < 6 && !kod; i++) { const k = kodUret(); const r = await db.prepare("INSERT OR IGNORE INTO ozellig (kod, ad, mod, bolumler, gun, en_cok, kurucu, olusma) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(k, ad.ad, mod, bolumler, gn, enCok, ben.id, simdi).run(); if (r.meta.changes) kod = k; }
    if (!kod) return hata(503, "kod", "Kod üretilemedi, yeniden dene.");
    await db.prepare("INSERT INTO ozellig_uye (kod, id, no, katilma) VALUES (?, ?, 1, ?)").bind(kod, ben.id, simdi).run();
    return cevap(200, { ok: true, ...(await detay(db, depo, await ligAl(db, kod), ben.id, simdi, A)) });
  }

  if (is === "puan") {
    const n = Number(g.bolum), yz = Number(g.yildiz);
    if (!Number.isInteger(n) || n < 1 || n > bolumSayisi || !Number.isInteger(yz) || yz < 0 || yz > 3) return hata(422, "puan", "bolum 1–" + bolumSayisi + ", yildiz 0–3 tam sayı.");
    if (n > (ben.bolum || 1) + 1) return hata(422, "kilitli", "Bu bölüm henüz açık değil.");
    for (const x of (await db.prepare("SELECT o.* FROM ozellig_uye u JOIN ozellig o ON o.kod = u.kod WHERE u.id = ? AND o.bas IS NULL AND o.olusma <= ?").bind(ben.id, simdi - A.bekleMs).all()).results) await cozumle(db, x, simdi, A);      // 24 saatte kendiliğinden başlayanlar
    const l = (await db.prepare("SELECT o.* FROM ozellig_uye u JOIN ozellig o ON o.kod = u.kod WHERE u.id = ? AND o.bas IS NOT NULL AND o.bas <= ? AND o.bit > ?").bind(ben.id, simdi, simdi).all()).results
      .filter((x) => x.mod === "yildiz" || bolumListe(x).includes(n));
    if (!l.length || yz === 0) return cevap(200, { ok: true, guncellenen: 0 });
    const eski = new Map((await db.prepare("SELECT kod, yildiz FROM ozellig_b WHERE id = ? AND bolum = ?").bind(ben.id, n).all()).results.map((x) => [x.kod, x.yildiz]));
    const iyi = l.filter((x) => yz > (eski.get(x.kod) || 0));
    if (!iyi.length) return cevap(200, { ok: true, guncellenen: 0 });
    const sy = await db.prepare("SELECT puan, son FROM ozellig_sayac WHERE id = ? AND gun = ?").bind(ben.id, gun).first();
    if (sy && sy.son && simdi - sy.son < A.puanAraMs) return hata(429, "hizli", "Çok hızlı. Biraz sonra yeniden gönder.", { bekleMs: A.puanAraMs - (simdi - sy.son) });
    if (sy && sy.puan >= A.gunlukPuan) return hata(429, "gunluk", "Bugünlük puan sınırı doldu.");
    const is_ = [];
    for (const x of iyi) {
      const fark = yz - (eski.get(x.kod) || 0);
      is_.push(db.prepare("INSERT INTO ozellig_b (kod, id, bolum, yildiz) VALUES (?, ?, ?, ?) ON CONFLICT(kod, id, bolum) DO UPDATE SET yildiz = excluded.yildiz WHERE excluded.yildiz > ozellig_b.yildiz").bind(x.kod, ben.id, n, yz));
      is_.push(db.prepare("UPDATE ozellig_uye SET puan = puan + ?, zaman = ? WHERE kod = ? AND id = ?").bind(fark, simdi, x.kod, ben.id));
    }
    is_.push(db.prepare("INSERT INTO ozellig_sayac (id, gun, puan, son) VALUES (?, ?, 1, ?) ON CONFLICT(id, gun) DO UPDATE SET puan = puan + 1, son = excluded.son").bind(ben.id, gun, simdi));
    await db.batch(is_);
    return cevap(200, { ok: true, guncellenen: iyi.length });
  }

  // ---- lig koduyla yapılanlar ----
  const kod = ligKodNormal(g.lig);
  if (!LIG_KOD_RE.test(kod)) return hata(400, "lig", "Lig kodu 6 karakter olmalı.");
  const l = await cozumle(db, await ligAl(db, kod), simdi, A);
  if (!l) return hata(404, "lig-yok", "Bu kodla bir lig yok ya da süresi doldu.");
  const durum = durumBul(l, simdi, A), ben_u = await uyeMi(db, kod, ben.id);

  if (is === "bak") {      // katılmadan önce: yalnız lig adı, mod, süre, kişi sayısı, kurucunun adı (üye listesi YOK)
    const k = (await dizinKimlikler(db, "genel", null, [l.kurucu]))[0];
    return cevap(200, { ok: true, ...ozet(l, simdi, A, { kisi: await uyeSay(db, kod), uye: !!ben_u, kurucuAd: k ? k.ad : null }) });
  }
  if (is === "katil") {
    if (ben_u) return cevap(200, { ok: true, zaten: true, ...(await detay(db, depo, l, ben.id, simdi, A)) });
    if (durum === "bitti") return hata(409, "bitti", "Bu lig bitti.");
    if (!(simdi < katilimSon(l, A))) return hata(409, "gec", "Bu lige katılma süresi geçti.");
    const uyeIdler = (await db.prepare("SELECT id FROM ozellig_uye WHERE kod = ?").bind(kod).all()).results.map((x) => x.id);
    if (uyeIdler.length >= l.en_cok) return hata(409, "dolu", "Lig dolu.");
    if (await engelVar(db, ben.id, uyeIdler)) return hata(403, "engel", "Bu lige katılamazsın.");
    if ((await acikSay(db, ben.id, simdi, A)) >= A.acikEnCok) return hata(409, "sinir", "Aynı anda en çok " + A.acikEnCok + " özel ligde olabilirsin.");
    const r = await db.prepare("UPDATE ozellig SET son_no = son_no + 1 WHERE kod = ? AND (SELECT COUNT(*) FROM ozellig_uye WHERE kod = ?) < en_cok RETURNING son_no").bind(kod, kod).first();
    if (!r) return hata(409, "dolu", "Lig dolu.");
    await db.batch([db.prepare("INSERT OR IGNORE INTO ozellig_uye (kod, id, no, katilma) VALUES (?, ?, ?, ?)").bind(kod, ben.id, r.son_no, simdi), db.prepare("DELETE FROM ozellig_davet WHERE kod = ? AND id = ?").bind(kod, ben.id)]);
    if ((await uyeSay(db, kod)) > l.en_cok) { await uyeCikar(db, kod, ben.id); return hata(409, "dolu", "Lig dolu."); }      // aynı anda iki katılım: fazlası geri alınır
    return cevap(200, { ok: true, ...(await detay(db, depo, l, ben.id, simdi, A)) });
  }
  if (is === "red") { await db.prepare("DELETE FROM ozellig_davet WHERE kod = ? AND id = ?").bind(kod, ben.id).run(); return cevap(200, { ok: true }); }
  if (!ben_u) return hata(403, "uye-degil", "Bu ligin üyesi değilsin.");

  if (is === "lig") return cevap(200, { ok: true, ...(await detay(db, depo, l, ben.id, simdi, A)) });
  if (is === "basla") {
    if (l.kurucu !== ben.id) return hata(403, "kurucu", "Yalnız kurucu başlatabilir.");
    if (durum !== "bekliyor") return hata(409, "durum", "Lig zaten başladı.");
    if ((await uyeSay(db, kod)) < A.kisiEnAz) return hata(409, "az", "Başlamak için en az " + A.kisiEnAz + " kişi gerekli.");
    await db.prepare("UPDATE ozellig SET bas = ?, bit = ? WHERE kod = ? AND bas IS NULL").bind(simdi, simdi + l.gun * GUN, kod).run();
    return cevap(200, { ok: true, ...(await detay(db, depo, await ligAl(db, kod), ben.id, simdi, A)) });
  }
  if (is === "cikar") {
    if (l.kurucu !== ben.id) return hata(403, "kurucu", "Yalnız kurucu çıkarabilir.");
    if (durum !== "bekliyor") return hata(409, "durum", "Lig başladıktan sonra kimse çıkarılamaz.");
    const no = Number(g.no); const h = Number.isInteger(no) ? await db.prepare("SELECT id FROM ozellig_uye WHERE kod = ? AND no = ?").bind(kod, no).first() : null;
    if (!h) return hata(404, "uye-yok", "Bu üye yok.");
    if (h.id === ben.id) return hata(400, "kendin", "Kendini çıkaramazsın; ligden çık.");
    await uyeCikar(db, kod, h.id);
    return cevap(200, { ok: true, ...(await detay(db, depo, l, ben.id, simdi, A)) });
  }
  if (is === "cik") { const s = await ayril(db, l, ben.id); return cevap(200, { ok: true, sonuc: s }); }
  if (is === "davet") {
    if (durum === "bitti" || !(simdi < katilimSon(l, A))) return hata(409, "gec", "Bu lige artık davet gönderilemez.");
    const hedef = await hedefBul(db, g); if (hedef === undefined) return hata(400, "hedef", "Ad ve 4 haneli kod gerekli.");
    // arkadaş değil / yok / engelli → aynı genel yanıt (kim kimi engelledi sızmaz)
    if (!hedef || hedef === ben.id || !(await karsilikliMi(db, ben.id, hedef)) || (await engelVar(db, hedef, [ben.id]))) return hata(404, "davet-yok", "Bu oyuncu davet edilemez. Yalnız karşılıklı arkadaşlarını davet edebilirsin.");
    if (await uyeMi(db, kod, hedef)) return cevap(200, { ok: true, zaten: true });
    const n = (await db.prepare("SELECT COUNT(*) AS n FROM ozellig_davet WHERE kod = ?").bind(kod).first()).n;
    if (n >= A.davetEnCok) return hata(409, "davet-sinir", "Bu lig için çok fazla bekleyen davet var.");
    await db.prepare("INSERT OR IGNORE INTO ozellig_davet (kod, id, kimden, zaman) VALUES (?, ?, ?, ?)").bind(kod, hedef, ben.id, simdi).run();
    return cevap(200, { ok: true, gonderildi: true });
  }
  return hata(400, "is", "Bilinmeyen iş.");
}
