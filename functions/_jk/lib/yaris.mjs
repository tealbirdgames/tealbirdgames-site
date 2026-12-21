// KNOCK SHOT — HAFTALIK YARIŞ (SIRALAMA 2): Arkadaşlar · Lig · Dünya. Puan = o hafta kazanılan yıldız. Hafta Pazartesi 00:00 (TÜRKİYE, UTC+3) başlar.
// EK DOSYA: eski uçlara (/api/siralama, /api/arkadas*, /api/liste ...) DOKUNMAZ; yalnız yeni uçlar ve ek tablolar. Çekirdek (cekirdek.mjs) değişmedi.
//
// ARKADAŞLIK (karşılıklı kabul): ayrı tablo YOK. Eski `arkadas(kim, kimi)` tablosu aynen kullanılır:
//   A→B satırı var, B→A yok  = A'nın isteği (A: "gönderildi", B: "gelen istek")
//   A→B ve B→A ikisi de var  = ARKADAŞ (karşılıklı)
//   Kabul = B de A'yı ekler. Reddet = B, A→B satırını siler. Çıkar = iki yöndeki satırlar silinir.
//   Eski istemci: eskisi gibi çalışır (tek yönlü ekler, 'karsilikli' görür). Yeni istemci tek yönlü kaydı "istek" sayar. Göç yok, veri kaybı yok.
// LİG: hafta içinde ilk yıldız bildiren oyuncu, kendi liginin (0..4) o haftaki ~30 kişilik grubuna LAZY (ilk istekte) yerleşir. Hafta bitince grup, üyelerden biri ilk geldiğinde
//   kapanır (UPDATE ... kapandi=0→1 kilidiyle tek sefer): ilk 5 yükselir + ödül, son 5 düşer. Zamanlayıcı yok.
// ARKADAŞLAR ÖDÜLÜ: hafta bittikten sonra oyuncu ilk geldiğinde, kendi (karşılıklı arkadaş) çemberinde birinci mi diye hesaplanır; bir kez.
// DOLGU: `dolgu_oyuncu` tablosu (kimlik öneki "dlg_" → gerçek kimlik biçimi [a-z0-9]{16,32} ile ASLA çakışmaz). YALNIZ Dünya listesine girer.
import { karma, haftaGunSayi, haftaAnahtarUtc } from "./cekirdek.mjs";
import { hazir, kimlikDogrula, sayac, hedefBul, kodVer, kodYazi, siralamaIsle, SIRALAMA } from "./siralama.mjs";
import { dizinKimlikler } from "./dizin.mjs";

export const YARIS = {
  puanEnCok: 700,                       // bir haftada en çok yıldız (3 yıldız × 135 bölüm + pay). Sunucu üst sınırı; istemci kendi hesaplar
  ligSayisi: 5,                         // 0 Çırak · 1 Kalfa · 2 Usta · 3 Altın Usta · 4 Elmas Usta (adlar istemcide, 6 dilde)
  grupBoyut: 30,                        // grup en çok 30 kişi
  // Yükselme / düşme grup büyüklüğüne ORANLI (ödül sıralarından AYRI): ilk "yuk" kişi (puanı > 0) üst lige çıkar, son "dus" kişi alt lige düşer. İlk eşiği (en büyük min) sağlayan satır geçerli.
  ligKurali: [{ min: 10, yuk: 3, dus: 3 }, { min: 5, yuk: 2, dus: 2 }, { min: 2, yuk: 1, dus: 0 }, { min: 0, yuk: 0, dus: 0 }],
  ligBolum: [20, 45, 70, 100],          // ilk kez katılana başlangıç ligi: bölüm ≤ 20 Çırak, ≤ 45 Kalfa, ≤ 70 Usta, ≤ 100 Altın Usta, üstü Elmas Usta
  // ÖDÜLLER — TEK YER (Onur kararı, Ek 1). Üç listeden de alınabilir; her biri haftada bir kez (yaris_odul birincil anahtarı: oyuncu + hafta + tür).
  arkadasEnAz: 2,                       // arkadaş ödülü için en az bu kadar KARŞILIKLI arkadaş + o hafta puan > 0
  odul: {
    arkadas: [{ altin: 300, guc: 1 }, { altin: 150, guc: 0 }, { altin: 75, guc: 0 }],                                        // çemberde 1., 2., 3.
    lig: [{ altin: 500, guc: 2 }, { altin: 350, guc: 1 }, { altin: 350, guc: 1 }, { altin: 250, guc: 1 }, { altin: 250, guc: 1 }],   // grup içinde 1.–5. (her ligde aynı; puan > 0)
    dunya: [{ en: 1, altin: 1000, guc: 0 }, { en: 3, altin: 600, guc: 0 }, { en: 10, altin: 400, guc: 0 }, { en: 100, altin: 150, guc: 0 }]   // "en" = bu sıraya kadar (1., 2–3., 4–10., 11–100.); dolgu oyuncu ödül almaz
  },
  dunyaSatir: 100, dunyaRozet: [100, 200, 300, 500, 750, 1000],
  dolguSayi: 1000,                      // Dünya'da gösterilecek dolgu oyuncu sayısı. 0 = hiç yok (ortam: DOLGU_SAYI). Tabloda ne kadar satır varsa o kadarı kullanılır
  dolguOnbellekMs: 5 * 60000,
  saklamaHafta: 8, odulGeri: 4         // eski haftalar silinir; ödül/lig sonucu en çok 4 hafta geriye bakılır
};
export const YARIS_YOLLARI = ["/api/yaris", "/api/yaris-puan", "/api/yaris-odul", "/api/dost", "/api/yonetici-dolgu"];
export const SEMA_YARIS = [
  "CREATE TABLE IF NOT EXISTS yaris_puan (hafta TEXT NOT NULL, id TEXT NOT NULL, puan INTEGER NOT NULL, zaman INTEGER NOT NULL, lig INTEGER NOT NULL DEFAULT 0, grup INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (hafta, id))",
  "CREATE INDEX IF NOT EXISTS yaris_puan_sira ON yaris_puan (hafta, puan DESC, zaman, id)",
  "CREATE INDEX IF NOT EXISTS yaris_puan_grup ON yaris_puan (hafta, lig, grup, puan DESC, zaman)",
  "CREATE INDEX IF NOT EXISTS yaris_puan_id ON yaris_puan (id, hafta)",
  "CREATE TABLE IF NOT EXISTS yaris_lig (id TEXT PRIMARY KEY, lig INTEGER NOT NULL, hafta TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS yaris_grup (hafta TEXT NOT NULL, lig INTEGER NOT NULL, grup INTEGER NOT NULL, sayi INTEGER NOT NULL DEFAULT 0, kapandi INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (hafta, lig, grup))",
  "CREATE TABLE IF NOT EXISTS yaris_odul (id TEXT NOT NULL, hafta TEXT NOT NULL, tur TEXT NOT NULL, sira INTEGER NOT NULL DEFAULT 0, lig INTEGER NOT NULL DEFAULT 0, sonuc TEXT NOT NULL DEFAULT '', altin INTEGER NOT NULL DEFAULT 0, guc INTEGER NOT NULL DEFAULT 0, alindi INTEGER NOT NULL DEFAULT 0, zaman INTEGER NOT NULL, PRIMARY KEY (id, hafta, tur))",
  "CREATE TABLE IF NOT EXISTS yaris_ozet (hafta TEXT NOT NULL, puan INTEGER NOT NULL, sayi INTEGER NOT NULL, PRIMARY KEY (hafta, puan))",
  "CREATE TRIGGER IF NOT EXISTS yaris_ekle AFTER INSERT ON yaris_puan BEGIN INSERT INTO yaris_ozet (hafta, puan, sayi) VALUES (NEW.hafta, NEW.puan, 1) ON CONFLICT(hafta, puan) DO UPDATE SET sayi = sayi + 1; END",
  "CREATE TRIGGER IF NOT EXISTS yaris_sil AFTER DELETE ON yaris_puan BEGIN UPDATE yaris_ozet SET sayi = sayi - 1 WHERE hafta = OLD.hafta AND puan = OLD.puan; END",
  "CREATE TRIGGER IF NOT EXISTS yaris_degis AFTER UPDATE OF puan ON yaris_puan WHEN OLD.puan <> NEW.puan BEGIN UPDATE yaris_ozet SET sayi = sayi - 1 WHERE hafta = OLD.hafta AND puan = OLD.puan; INSERT INTO yaris_ozet (hafta, puan, sayi) VALUES (NEW.hafta, NEW.puan, 1) ON CONFLICT(hafta, puan) DO UPDATE SET sayi = sayi + 1; END",
  "CREATE TABLE IF NOT EXISTS dolgu_oyuncu (id TEXT PRIMARY KEY, ad TEXT NOT NULL, kod INTEGER NOT NULL, avatar TEXT, bolum INTEGER NOT NULL, yildiz INTEGER NOT NULL, tavan INTEGER NOT NULL, dolgu INTEGER NOT NULL DEFAULT 1)"
];
const kurulu = new WeakSet();
async function yarisHazir(db) { if (kurulu.has(db)) return; await hazir(db); await db.batch(SEMA_YARIS.map((s) => db.prepare(s))); kurulu.add(db); }

const cevap = (durum, govde) => ({ durum, govde });
const hata = (durum, kod, mesaj) => ({ durum, govde: { ok: false, hata: kod, mesaj } });
const gunUtc = (ms) => new Date(ms).toISOString().slice(0, 10);
const KAYMA = 3 * 3600000, GUN = 86400000;
// ---- hafta (Türkiye saati) ----
export const yarisHafta = (ms) => haftaAnahtarUtc(ms + KAYMA);
export const haftaBaslangic = (h) => haftaGunSayi(h) * GUN - KAYMA;
export const haftaBitis = (h) => haftaBaslangic(h) + 7 * GUN;
export const haftaOnce = (h, n = 1) => new Date((haftaGunSayi(h) - 7 * n) * GUN).toISOString().slice(0, 10);
export const ilkLig = (bolum, A = YARIS) => { const e = A.ligBolum; for (let i = 0; i < e.length; i++) if (bolum <= e[i]) return i; return e.length; };
export const maskele = (ad) => { const c = [...String(ad || "")]; return c.slice(0, Math.max(1, Math.min(2, c.length - 1))).join("") + "***"; };
export const rozetBul = (sira, A = YARIS) => { if (!(sira > 0)) return null; for (const e of A.dunyaRozet) if (sira <= e) return e; return null; };
const avatarYaz = (a) => (a && typeof a === "object" ? a : null);

// ---- ÖDÜL / KURAL YARDIMCILARI (tek yerde: YARIS) ----
export const ligKural = (n, A = YARIS) => A.ligKurali.slice().sort((x, y) => y.min - x.min).find((k) => n >= k.min) || { yuk: 0, dus: 0 };      // grup büyüklüğüne göre { yuk, dus }
const sqlKural = (alan, A) => "(CASE " + A.ligKurali.slice().sort((x, y) => y.min - x.min).map((k) => "WHEN n >= " + (k.min | 0) + " THEN " + (k[alan] | 0)).join(" ") + " ELSE 0 END)";
const sqlOdul = (alan, A) => "(CASE " + A.odul.lig.map((o, i) => "WHEN r <= " + (i + 1) + " THEN " + (o[alan] | 0)).join(" ") + " ELSE 0 END)";      // grup sırası → ödül (puan > 0 koşulu çağrıda)
export const dunyaOdul = (sira, A = YARIS) => { if (!(sira > 0)) return { altin: 0, guc: 0 }; const o = A.odul.dunya.find((x) => sira <= x.en); return o ? { altin: o.altin, guc: o.guc } : { altin: 0, guc: 0 }; };
export const arkadasOdul = (sira, A = YARIS) => A.odul.arkadas[sira - 1] || { altin: 0, guc: 0 };

// ---- GRUP KAPATMA (hafta sonu: yükselme / düşme / ödül) ----
async function grupKapat(db, hafta, lig, grup, simdi, A) {
  const kilit = await db.prepare("UPDATE yaris_grup SET kapandi = 1 WHERE hafta = ? AND lig = ? AND grup = ? AND kapandi = 0").bind(hafta, lig, grup).run();
  if (kilit.meta.changes !== 1) return false;                // başkası kapattı (ya da hiç kurulmadı)
  // grup boyutundan bağımsız 2 deyim (D1 sorgu sınırı): sıra (r) ve üye sayısı (n) SQL'de pencere işleviyle. Yükselme/düşme (ligKurali, oranlı) ile ÖDÜL (grup sırası 1–5) AYRI hesaplanır.
  const yeni = Math.min(A.ligSayisi - 1, lig + 1), ustVar = lig < A.ligSayisi - 1, altVar = lig > 0;
  const kaynak = "(SELECT id, puan, ROW_NUMBER() OVER (ORDER BY puan DESC, zaman ASC, id ASC) AS r, COUNT(*) OVER () AS n FROM yaris_puan INDEXED BY yaris_puan_grup WHERE hafta = ? AND lig = ? AND grup = ?)";
  const yuk = "(r <= " + sqlKural("yuk", A) + " AND puan > 0)", dus = "(r > n - " + sqlKural("dus", A) + ")";
  const odAl = "(CASE WHEN puan > 0 THEN " + sqlOdul("altin", A) + " ELSE 0 END)", odGu = "(CASE WHEN puan > 0 THEN " + sqlOdul("guc", A) + " ELSE 0 END)";
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO yaris_odul (id, hafta, tur, sira, lig, sonuc, altin, guc, alindi, zaman) SELECT id, ?, 'lig', r, ?, " +
      "CASE WHEN " + (ustVar ? yuk : "0") + " THEN 'yukseldi' WHEN " + (altVar ? dus : "0") + " THEN 'dustu' ELSE 'kaldi' END, " + odAl + ", " + odGu + ", CASE WHEN " + odAl + " + " + odGu + " > 0 THEN 0 ELSE 1 END, ? FROM " + kaynak)
      .bind(hafta, lig, simdi, hafta, lig, grup),
    db.prepare("INSERT INTO yaris_lig (id, lig, hafta) SELECT id, CASE WHEN " + (ustVar ? yuk : "0") + " THEN ? WHEN " + (altVar ? dus : "0") + " THEN ? ELSE ? END, ? FROM " + kaynak +
      " WHERE 1 = 1 ON CONFLICT(id) DO UPDATE SET lig = excluded.lig, hafta = excluded.hafta WHERE excluded.hafta > yaris_lig.hafta")
      .bind(yeni, lig - 1, lig, hafta, hafta, lig, grup)]);
  return true;
}
// oyuncunun bitmiş haftalarda üyesi olduğu ve henüz kapanmamış gruplar kapatılır
async function benimGruplarim(db, id, hafta, simdi, A) {
  const alt = haftaOnce(hafta, A.odulGeri);
  const r = (await db.prepare("SELECT p.hafta AS hafta, p.lig AS lig, p.grup AS grup FROM yaris_puan p WHERE p.id = ? AND p.hafta < ? AND p.hafta >= ? AND NOT EXISTS (SELECT 1 FROM yaris_odul o WHERE o.id = p.id AND o.hafta = p.hafta AND o.tur = 'lig')").bind(id, hafta, alt).all()).results;
  for (const x of r.sort((a, b) => (a.hafta < b.hafta ? -1 : 1))) await grupKapat(db, x.hafta, x.lig, x.grup, simdi, A);
}
// ---- ARKADAŞLAR BİRİNCİLİĞİ (karşılıklı arkadaş çemberinde) ----
async function karsilikliArkadaslar(db, id, sinirMs) {          // → [{ id, z }] (engelli çiftler hariç). z: arkadaşlığın kurulduğu an (iki satırdan geç olan)
  const r = await db.prepare("SELECT a.kimi AS x, MAX(a.zaman, b.zaman) AS z FROM arkadas a JOIN arkadas b ON b.kim = a.kimi AND b.kimi = a.kim WHERE a.kim = ? " +
    "AND NOT EXISTS (SELECT 1 FROM engel e WHERE (e.kim = a.kim AND e.kimi = a.kimi) OR (e.kim = a.kimi AND e.kimi = a.kim))").bind(id).all();
  return r.results.filter((x) => sinirMs === undefined || x.z < sinirMs).map((x) => ({ id: x.x, z: x.z }));
}
async function arkadasKararlari(db, id, hafta, simdi, A) {
  const alt = haftaOnce(hafta, A.odulGeri);
  const bekleyen = (await db.prepare("SELECT p.hafta AS hafta, p.puan AS puan, p.zaman AS zaman FROM yaris_puan p WHERE p.id = ? AND p.hafta < ? AND p.hafta >= ? AND NOT EXISTS (SELECT 1 FROM yaris_odul o WHERE o.id = p.id AND o.hafta = p.hafta AND o.tur = 'arkadas')").bind(id, hafta, alt).all()).results;
  if (!bekleyen.length) return;
  const dost = await karsilikliArkadaslar(db, id);
  for (const w of bekleyen) {
    const bitis = haftaBitis(w.hafta), ids = dost.filter((d) => d.z < bitis).map((d) => d.id); let rakip = [];
    for (let i = 0; i < ids.length; i += 90) { const d = ids.slice(i, i + 90); rakip.push(...(await db.prepare("SELECT id, puan, zaman FROM yaris_puan INDEXED BY yaris_puan_id WHERE hafta = ? AND puan > 0 AND id IN (" + d.map(() => "?").join(",") + ")").bind(w.hafta, ...d).all()).results); }
    const onde = rakip.filter((r) => r.puan > w.puan || (r.puan === w.puan && (r.zaman < w.zaman || (r.zaman === w.zaman && r.id < id)))).length;
    const uygun = w.puan > 0 && ids.length >= A.arkadasEnAz, sira = onde + 1, sonuc = !rakip.length ? "yalniz" : sira === 1 ? "birinci" : "degil";      // ödül: en az arkadasEnAz karşılıklı arkadaş + puan > 0, çemberde ilk 3
    const o = uygun ? arkadasOdul(sira, A) : { altin: 0, guc: 0 };
    await db.prepare("INSERT OR IGNORE INTO yaris_odul (id, hafta, tur, sira, lig, sonuc, altin, guc, alindi, zaman) VALUES (?, ?, 'arkadas', ?, 0, ?, ?, ?, ?, ?)").bind(id, w.hafta, sira, sonuc, o.altin, o.guc, o.altin + o.guc > 0 ? 0 : 1, simdi).run();
  }
}
// ---- DÜNYA ÖDÜLÜ (hafta bitince oyuncu ilk geldiğinde, kendi final sırası; dolgu oyuncular sıralamada yer tutar ama ÖDÜL KAYDI OLUŞMAZ) ----
async function gercekUst(db, hafta, p, zaman, id) {                  // puanı büyük + eşitte önce ulaşan gerçek oyuncu sayısı (≤500'lük eşitlikte tam, üstünde yaklaşık)
  const ustP = (await db.prepare("SELECT COALESCE(SUM(sayi), 0) AS n FROM yaris_ozet WHERE hafta = ? AND puan > ?").bind(hafta, p).first()).n;
  const esitN = ((await db.prepare("SELECT COALESCE(sayi, 0) AS n FROM yaris_ozet WHERE hafta = ? AND puan = ?").bind(hafta, p).first()) || { n: 0 }).n;
  if (esitN <= 500) return { ust: ustP + (await db.prepare("SELECT COUNT(*) AS n FROM yaris_puan WHERE hafta = ? AND puan = ? AND (zaman < ? OR (zaman = ? AND id < ?))").bind(hafta, p, zaman, zaman, id).first()).n, yaklasik: false };
  return { ust: ustP + Math.floor((esitN - 1) / 2), yaklasik: true };
}
async function dunyaKararlari(db, id, hafta, simdi, A) {
  const alt = haftaOnce(hafta, A.odulGeri);
  const bekleyen = (await db.prepare("SELECT p.hafta AS hafta, p.puan AS puan, p.zaman AS zaman FROM yaris_puan p WHERE p.id = ? AND p.hafta < ? AND p.hafta >= ? AND p.puan > 0 AND NOT EXISTS (SELECT 1 FROM yaris_odul o WHERE o.id = p.id AND o.hafta = p.hafta AND o.tur = 'dunya')").bind(id, hafta, alt).all()).results;
  for (const w of bekleyen) {
    const dolgu = await dolguSirali(db, w.hafta, simdi, A, haftaBitis(w.hafta) - 1), u = await gercekUst(db, w.hafta, w.puan, w.zaman, id);
    const sira = u.ust + dolguUstunde(dolgu, w.puan) + 1, o = dunyaOdul(sira, A);
    await db.prepare("INSERT OR IGNORE INTO yaris_odul (id, hafta, tur, sira, lig, sonuc, altin, guc, alindi, zaman) VALUES (?, ?, 'dunya', ?, 0, ?, ?, ?, ?, ?)").bind(id, w.hafta, sira, o.altin + o.guc > 0 ? "odul" : "degil", o.altin, o.guc, o.altin + o.guc > 0 ? 0 : 1, simdi).run();
  }
}
const odulListe = async (db, id, hafta, A) => (await db.prepare("SELECT hafta, tur, sira, lig, sonuc, altin, guc, alindi FROM yaris_odul WHERE id = ? AND hafta >= ? ORDER BY hafta DESC, tur LIMIT 30").bind(id, haftaOnce(hafta, A.odulGeri)).all()).results
  .map((x) => ({ hafta: x.hafta, tur: x.tur, sira: x.sira, lig: x.lig, sonuc: x.sonuc, altin: x.altin, guc: x.guc, alindi: !!x.alindi }));

// ---- LİGE YERLEŞTİRME (oyuncu bir haftada ilk kez puan bildirince) ----
async function ligeYerles(db, id, hafta, bolum, simdi, A) {
  await benimGruplarim(db, id, hafta, simdi, A);
  const yl = await db.prepare("SELECT lig FROM yaris_lig WHERE id = ?").bind(id).first(), lig = yl ? yl.lig : ilkLig(bolum, A);
  for (let deneme = 0; deneme < 8; deneme++) {
    let g = await db.prepare("SELECT grup FROM yaris_grup WHERE hafta = ? AND lig = ? AND sayi < ? ORDER BY grup LIMIT 1").bind(hafta, lig, A.grupBoyut).first();
    if (!g) { const m = await db.prepare("SELECT COALESCE(MAX(grup), 0) AS m FROM yaris_grup WHERE hafta = ? AND lig = ?").bind(hafta, lig).first(); const yeni = m.m + 1;
      await db.prepare("INSERT OR IGNORE INTO yaris_grup (hafta, lig, grup, sayi, kapandi) VALUES (?, ?, ?, 0, 0)").bind(hafta, lig, yeni).run(); g = { grup: yeni }; }
    const r = await db.prepare("UPDATE yaris_grup SET sayi = sayi + 1 WHERE hafta = ? AND lig = ? AND grup = ? AND sayi < ?").bind(hafta, lig, g.grup, A.grupBoyut).run();
    if (r.meta.changes === 1) return { lig, grup: g.grup };
  }
  return { lig, grup: 0 };
}
// ---- DOLGU (uydurma) OYUNCULAR ----
const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; };
const hash01 = (s) => fnv(s) / 4294967296;
const TOHUM = (t) => { let a = t >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };
const ADLAR = ["Ayaz", "Elif", "Mert", "Zeynep", "Deniz", "Can", "Ece", "Burak", "Selin", "Emre", "Defne", "Kaan", "Naz", "Arda", "Ela", "Yusuf", "Melis", "Onur", "Ceren", "Berk", "Ada", "Efe", "Derya", "Tuna", "Irmak", "Barış", "Pelin", "Alp", "Sude", "Koray", "İpek", "Cem", "Buse", "Eren", "Gizem", "Hakan", "Aslı", "Kerem", "Duygu", "Umut", "Nehir", "Ozan", "Sena", "Tolga", "Yağmur", "Mete", "Cansu", "Barkın", "Nil", "Rüzgar",
  "Leo", "Mia", "Noah", "Emma", "Liam", "Lena", "Max", "Anna", "Paul", "Sofia", "Lucas", "Clara", "Jonas", "Marie", "Hugo", "Lea", "Mateo", "Lucia", "Diego", "Carla", "Pablo", "Sara", "Enzo", "Chloé", "Louis", "Jade", "Théo", "Inès", "Rafael", "Bianca", "Tiago", "Julia", "Nico", "Mila", "Finn", "Ella", "Oskar", "Nora", "Tom", "Eva"];
const EK = ["", "", "", "", "", "_x", "TR", "34", "06", "35", "61", "07", "99", "2010", "_pro", "Gaming", "Yıkıcı", "Usta", "_oyun", "Top", "Boss", "01", "77", "42", "X", "Z"];
export function dolguSatirlari(sayi, tohum = 1, A = YARIS) {                       // saf üretim: aynı (sayi, tohum) → aynı liste
  const r = TOHUM(tohum * 7919 + 13), l = [], gor = new Set();
  for (let i = 0; i < sayi; i++) {
    let ad = "", dene = 0;
    do { const a = ADLAR[Math.floor(r() * ADLAR.length)], e = EK[Math.floor(r() * EK.length)], bicim = r();
      ad = bicim < 0.55 ? a : bicim < 0.8 ? a + e : bicim < 0.9 ? a.toLowerCase() + Math.floor(r() * 99) : a + a.charAt(0) + Math.floor(r() * 9);
      ad = [...ad].slice(0, 16).join(""); dene++; } while (gor.has(ad.toLowerCase()) && dene < 30 && gor.size < ADLAR.length * 3);
    gor.add(ad.toLowerCase());
    const u = r(), bolum = Math.max(3, Math.min(135, Math.round(4 + 125 * Math.pow(r(), 1.5)))), yildiz = Math.round(3 * (bolum - 1) * (0.45 + 0.5 * r())), tavan = Math.round(6 + 300 * Math.pow(u, 3));
    l.push({ id: "dlg_" + String(i + 1).padStart(4, "0") + "_" + fnv(ad + i + tohum).toString(36).padStart(7, "0"), ad, kod: 1000 + Math.floor(r() * 9000), avatar: { tur: "hazir", id: "h" + (1 + Math.floor(r() * 12)) }, bolum, yildiz, tavan: Math.min(A.puanEnCok, tavan), dolgu: 1 });
  }
  return l;
}
export async function dolguUret(db, sayi, tohum = 1) {            // var olan dolgu satırlarını yeniden yazar (INSERT OR REPLACE yalnız dolgu_oyuncu tablosunda)
  await yarisHazir(db); const l = dolguSatirlari(sayi, tohum);
  for (let i = 0; i < l.length; i += 50) await db.batch(l.slice(i, i + 50).map((d) => db.prepare("INSERT OR REPLACE INTO dolgu_oyuncu (id, ad, kod, avatar, bolum, yildiz, tavan, dolgu) VALUES (?, ?, ?, ?, ?, ?, ?, 1)").bind(d.id, d.ad, d.kod, JSON.stringify(d.avatar), d.bolum, d.yildiz, d.tavan)));
  dolguBellek.delete(db); return l;
}
// SİLME: yalnız dolgu_oyuncu tablosu, yalnız dolgu=1 işaretli satırlar. Başka tabloya dokunan SQL YOK (test: gerçek oyuncu tablolarının özeti değişmez).
export const DOLGU_SIL_SQL = "DELETE FROM dolgu_oyuncu WHERE dolgu = 1";
export async function dolguSil(db) { await yarisHazir(db); const r = await db.prepare(DOLGU_SIL_SQL).run(); dolguBellek.delete(db); return r.meta.changes; }
const dolguBellek = new WeakMap();
async function dolguSatir(db, A, simdi) {                           // → [{ id, ad, kod, avatar, bolum, yildiz, tavan }] (A.dolguSayi kadar, kimlik sırasıyla)
  if (!(A.dolguSayi > 0)) return [];
  const b = dolguBellek.get(db); if (b && simdi - b.z < A.dolguOnbellekMs) return b.l.slice(0, A.dolguSayi);
  const l = (await db.prepare("SELECT id, ad, kod, avatar, bolum, yildiz, tavan FROM dolgu_oyuncu WHERE dolgu = 1 ORDER BY id LIMIT 5000").all()).results.map((x) => { let av = null; try { av = JSON.parse(x.avatar); } catch {} return { ...x, avatar: avatarYaz(av) }; });
  dolguBellek.set(db, { z: simdi, l }); return l.slice(0, A.dolguSayi);
}
export function dolguPuan(d, hafta, simdi, A = YARIS) {              // haftanın ilerlemesiyle büyür; kişiye özgü eğri (kimlik + hafta karması) → deterministik, tabloya yazma yok
  const p = Math.max(0, Math.min(1, (simdi - haftaBaslangic(hafta)) / (7 * GUN))), f = 1 - Math.pow(1 - p, 1.7), w = 0.55 + 0.9 * hash01(d.id + hafta);
  return Math.min(A.puanEnCok, Math.round(d.tavan * w * f));
}
async function dolguSirali(db, hafta, simdi, A, puanZamani = simdi) {   // puan > 0 olanlar, büyükten küçüğe (geçmiş hafta için puanZamani = hafta sonu)
  const l = (await dolguSatir(db, A, simdi)).map((d) => ({ ...d, puan: dolguPuan(d, hafta, puanZamani, A) })).filter((d) => d.puan > 0);
  return l.sort((a, b) => b.puan - a.puan || (a.id < b.id ? -1 : 1));
}
const dolguUstunde = (sirali, puan) => { let lo = 0, hi = sirali.length; while (lo < hi) { const m = (lo + hi) >> 1; if (sirali[m].puan > puan) lo = m + 1; else hi = m; } return lo; };   // puanı KESİN büyük olanlar (eşitte gerçek oyuncu önde)

// ---- bakım ve silme ----
export async function yarisBakim(db, simdi = Date.now(), A = YARIS) {
  await yarisHazir(db); const esik = haftaOnce(yarisHafta(simdi), A.saklamaHafta);
  const r = await db.batch([db.prepare("DELETE FROM yaris_puan WHERE hafta < ?").bind(esik), db.prepare("DELETE FROM yaris_grup WHERE hafta < ?").bind(esik), db.prepare("DELETE FROM yaris_odul WHERE hafta < ?").bind(esik)]);
  return { puan: r[0].meta.changes, grup: r[1].meta.changes, odul: r[2].meta.changes, esik };
}
export async function yarisSil(db, id) {                            // "verimi sil" / yönetici silmesi: o kimliğin yarış verisi (arkadaşlık satırlarını siralamaSil siler)
  await yarisHazir(db);
  const gr = (await db.prepare("SELECT hafta, lig, grup FROM yaris_puan WHERE id = ?").bind(id).all()).results;
  await db.batch([...gr.map((g) => db.prepare("UPDATE yaris_grup SET sayi = MAX(0, sayi - 1) WHERE hafta = ? AND lig = ? AND grup = ?").bind(g.hafta, g.lig, g.grup)),
    db.prepare("DELETE FROM yaris_puan WHERE id = ?").bind(id), db.prepare("DELETE FROM yaris_lig WHERE id = ?").bind(id), db.prepare("DELETE FROM yaris_odul WHERE id = ?").bind(id)]);
}

const SATIR_AV = (s) => ({ ad: s.ad, kod: s.kod, avatar: s.avatar });
const yonetici = (istek, ayar) => String(ayar.yoneticiAnahtar || "").length < 24 ? hata(503, "kapali", "Yönetici ucu kapalı.")
  : String(istek.baslik && istek.baslik["x-yonetici-anahtar"] || "") !== String(ayar.yoneticiAnahtar) ? hata(403, "yetki", "Yetkisiz.") : null;

/* istek: { yontem, yol, sorgu, baslik, govde }. Hepsi POST (anahtar yalnız gövdede) — yönetici ucu hariç. */
export async function yarisIsle(istek, db, depo, ayar = {}, simdi = Date.now(), A = YARIS) {
  const y = String(istek.yontem).toUpperCase(), yol = String(istek.yol).replace(/\/+$/, "");
  if (y === "OPTIONS") return cevap(204, null);
  if (!db) return hata(503, "depo", "Bu uç için D1 (VERITABANI) gerekli.");
  await yarisHazir(db);
  const gun = gunUtc(simdi), hafta = yarisHafta(simdi), g = istek.govde || {};

  if (yol === "/api/yonetici-dolgu") {                               // yönetici: { is: durum | uret | sil, sayi, tohum }
    if (y !== "POST") return hata(405, "yontem", "Yalnız POST.");
    const yh = yonetici(istek, ayar); if (yh) return yh;
    if (g.is === "uret") { const n = Math.floor(Number(g.sayi)); if (!(n >= 1 && n <= 5000)) return hata(400, "sayi", "sayi 1–5000."); const l = await dolguUret(db, n, Math.floor(Number(g.tohum)) || 1); return cevap(200, { ok: true, uretilen: l.length }); }
    if (g.is === "sil") return cevap(200, { ok: true, silinen: await dolguSil(db) });
    if (g.is === "bakim") return cevap(200, { ok: true, ...(await yarisBakim(db, simdi, A)) });
    const n = (await db.prepare("SELECT COUNT(*) AS n FROM dolgu_oyuncu WHERE dolgu = 1").first()).n; return cevap(200, { ok: true, dolgu: n, gosterilen: Math.min(n, A.dolguSayi || 0), ayarSayi: A.dolguSayi || 0 });
  }
  if (y !== "POST") return hata(405, "yontem", "Yalnız POST.");
  const d = await kimlikDogrula(depo, g); if (d.hata) return d.hata; const ben = d.o;
  if (!(await sayac(db, ben.id, gun, "istek", SIRALAMA.gunlukIstek))) return hata(429, "gunluk", "Bugünlük istek sınırı doldu.");
  if (Math.random() < 0.01) { try { await yarisBakim(db, simdi, A); } catch (e) {} }

  // ---- haftalık yıldız bildirimi ----
  if (yol === "/api/yaris-puan") {
    const p = g.puan;
    if (!Number.isInteger(p) || p < 0 || p > A.puanEnCok) return hata(422, "puan", "Puan 0–" + A.puanEnCok + " tam sayı olmalı.");
    const var_ = await db.prepare("SELECT puan, lig, grup FROM yaris_puan WHERE hafta = ? AND id = ?").bind(hafta, ben.id).first();
    if (!var_ && p === 0) return cevap(200, { ok: true, hafta, puan: 0, katildi: false });
    if (var_ && p <= var_.puan) return cevap(200, { ok: true, hafta, puan: var_.puan, lig: var_.lig, katildi: true, artmadi: true });      // puan geri gitmez; tekrar gönderim güvenli
    let lig, grup;
    if (var_) { lig = var_.lig; grup = var_.grup; await db.prepare("UPDATE yaris_puan SET puan = ?, zaman = ? WHERE hafta = ? AND id = ? AND puan < ?").bind(p, simdi, hafta, ben.id, p).run(); }
    else { ({ lig, grup } = await ligeYerles(db, ben.id, hafta, ben.bolum || 1, simdi, A));
      await db.prepare("INSERT OR IGNORE INTO yaris_puan (hafta, id, puan, zaman, lig, grup) VALUES (?, ?, ?, ?, ?, ?)").bind(hafta, ben.id, p, simdi, lig, grup).run(); }
    return cevap(200, { ok: true, hafta, puan: p, lig, katildi: true });
  }
  // ---- ödül alma ----
  if (yol === "/api/yaris-odul") {
    const w = String(g.hafta || ""), tur = String(g.tur || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(w) || !["lig", "arkadas", "dunya"].includes(tur)) return hata(400, "odul", "hafta ve tur (lig | arkadas | dunya) gerekli.");
    const r = await db.prepare("SELECT altin, guc, alindi FROM yaris_odul WHERE id = ? AND hafta = ? AND tur = ?").bind(ben.id, w, tur).first();
    if (!r || r.altin + r.guc <= 0) return hata(404, "yok", "Alınacak ödül yok.");
    const u = await db.prepare("UPDATE yaris_odul SET alindi = 1 WHERE id = ? AND hafta = ? AND tur = ? AND alindi = 0").bind(ben.id, w, tur).run();
    return cevap(200, { ok: true, zaten: u.meta.changes !== 1, odul: u.meta.changes === 1 ? { altin: r.altin, guc: r.guc } : { altin: 0, guc: 0 } });
  }
  // ---- arkadaşlık işlemleri (istek / kabul / red / iptal / çıkar) ----
  if (yol === "/api/dost") {
    const is = String(g.is || "");
    if (!["iste", "kabul", "red", "iptal", "cikar"].includes(is)) return hata(400, "is", "is: iste | kabul | red | iptal | cikar");
    if (is === "iste" || is === "kabul") {                            // eski ucun aynı kuralları (engel, sınır, günlük) — tek yönlü satır = istek; karşı taraf zaten istemişse karşılıklı olur
      if (is === "kabul") { const h = await hedefBul(db, g); if (h === undefined) return hata(400, "adkod", "Ad ya da kod geçersiz (kod 4 haneli)."); if (!h) return hata(404, "bulunamadi", "Böyle bir oyuncu bulunamadı."); const v = await db.prepare("SELECT 1 AS v FROM arkadas WHERE kim = ? AND kimi = ?").bind(h, ben.id).first(); if (!v) return hata(404, "istek", "Bu oyuncudan bir istek yok."); }
      const r = await siralamaIsle({ yontem: "POST", yol: "/api/arkadas-ekle", govde: g, sorgu: {}, baslik: {} }, db, depo, ayar, simdi, SIRALAMA);
      if (r.durum !== 200) return r;
      return cevap(200, { ok: true, durum: r.govde.arkadas && r.govde.arkadas.karsilikli ? "arkadas" : "bekliyor", zaten: !!r.govde.zaten, kisi: r.govde.arkadas ? SATIR_AV(r.govde.arkadas) : null });
    }
    const h = await hedefBul(db, g); if (h === undefined) return hata(400, "adkod", "Ad ya da kod geçersiz (kod 4 haneli).");
    if (!h || h === ben.id) return cevap(200, { ok: true, yapildi: false });
    if (is === "red") { const r = await db.prepare("DELETE FROM arkadas WHERE kim = ? AND kimi = ?").bind(h, ben.id).run(); return cevap(200, { ok: true, yapildi: r.meta.changes === 1 }); }
    if (is === "iptal") { const v = await db.prepare("SELECT 1 AS v FROM arkadas WHERE kim = ? AND kimi = ?").bind(h, ben.id).first(); if (v) return hata(409, "karsilikli", "Zaten arkadaşsınız; çıkarmak için 'cikar' kullan.");
      const r = await db.prepare("DELETE FROM arkadas WHERE kim = ? AND kimi = ?").bind(ben.id, h).run(); return cevap(200, { ok: true, yapildi: r.meta.changes === 1 }); }
    const r = await db.prepare("DELETE FROM arkadas WHERE (kim = ? AND kimi = ?) OR (kim = ? AND kimi = ?)").bind(ben.id, h, h, ben.id).run();      // cikar: iki yön
    return cevap(200, { ok: true, yapildi: r.meta.changes > 0 });
  }

  // ---- /api/yaris: üç sekmenin verisi ----
  if (yol !== "/api/yaris") return hata(404, "yol", "Uç yok.");
  const sekme = String(g.sekme || "ozet");
  if (!["ozet", "arkadas", "lig", "dunya"].includes(sekme)) return hata(400, "sekme", "sekme: ozet | arkadas | lig | dunya");
  const kod = await kodVer(db, ben.id, ben.ad, simdi);
  await benimGruplarim(db, ben.id, hafta, simdi, A); await arkadasKararlari(db, ben.id, hafta, simdi, A); await dunyaKararlari(db, ben.id, hafta, simdi, A);      // hafta dönüşü: tembel hesap
  const [sRes, odul] = [await db.batch([db.prepare("SELECT kimi AS x FROM engel WHERE kim = ?").bind(ben.id), db.prepare("SELECT kim AS x FROM engel WHERE kimi = ?").bind(ben.id)]), await odulListe(db, ben.id, hafta, A)];
  const engel = new Set(sRes[0].results.map((x) => x.x)), beniEngelleyen = new Set(sRes[1].results.map((x) => x.x));
  const mevcut = await db.prepare("SELECT puan, zaman, lig, grup FROM yaris_puan WHERE hafta = ? AND id = ?").bind(hafta, ben.id).first();
  const yl = await db.prepare("SELECT lig FROM yaris_lig WHERE id = ?").bind(ben.id).first(), ligim = mevcut ? mevcut.lig : yl ? yl.lig : ilkLig(ben.bolum || 1, A);
  const govde = { ok: true, sekme, hafta, baslangic: haftaBaslangic(hafta), bitis: haftaBitis(hafta), kalanMs: Math.max(0, haftaBitis(hafta) - simdi), puan: mevcut ? mevcut.puan : 0, lig: ligim,
    oduller: { arkadas: A.odul.arkadas, lig: A.odul.lig, dunya: A.odul.dunya, arkadasEnAz: A.arkadasEnAz }, ben: { ad: ben.ad, kod: kod == null ? null : kodYazi(kod) }, odul: odul.filter((x) => !x.alindi && x.altin + x.guc > 0), gecen: odul.filter((x) => x.hafta === haftaOnce(hafta)), zaman: simdi };
  if (sekme === "ozet") return cevap(200, govde);

  if (sekme === "arkadas") {
    const [giden, gelen] = (await db.batch([db.prepare("SELECT kimi AS x FROM arkadas WHERE kim = ? ORDER BY zaman DESC LIMIT 200").bind(ben.id), db.prepare("SELECT kim AS x FROM arkadas WHERE kimi = ? ORDER BY zaman DESC LIMIT 200").bind(ben.id)])).map((q) => q.results.map((x) => x.x));
    const gidenK = new Set(giden), gelenK = new Set(gelen), gor = (x) => !engel.has(x) && !beniEngelleyen.has(x);
    const dost = giden.filter((x) => gelenK.has(x) && gor(x)), bekleyen = giden.filter((x) => !gelenK.has(x) && gor(x)), istek = gelen.filter((x) => !gidenK.has(x) && gor(x)).slice(0, 50);
    const prof = new Map((await dizinKimlikler(db, "genel", null, [...new Set([...dost, ...bekleyen, ...istek])])).map((s) => [s.id, s]));
    const puanlar = new Map(); const kim = [ben.id, ...dost];
    for (let i = 0; i < kim.length; i += 90) { const dl = kim.slice(i, i + 90); (await db.prepare("SELECT id, puan, zaman FROM yaris_puan INDEXED BY yaris_puan_id WHERE hafta = ? AND id IN (" + dl.map(() => "?").join(",") + ")").bind(hafta, ...dl).all()).results.forEach((x) => puanlar.set(x.id, x)); }
    const satir = (id, s) => { const p = puanlar.get(id); return { ad: s.ad, kod: s.kod, avatar: s.avatar, bolum: s.bolum, puan: p ? p.puan : 0, _z: p ? p.zaman : Infinity, ...(id === ben.id ? { ben: true } : {}) }; };
    const benS = { ad: ben.ad, kod: kod == null ? null : kodYazi(kod), avatar: avatarCoz2(ben.avatar), bolum: ben.bolum };
    const liste = [satir(ben.id, benS), ...dost.filter((x) => prof.has(x)).map((x) => satir(x, prof.get(x)))].sort((a, b) => b.puan - a.puan || a._z - b._z || (a.ad < b.ad ? -1 : 1));
    liste.forEach((x, i) => { x.sira = i + 1; delete x._z; if (x.puan === 0) x.sira = x.sira; });
    Object.assign(govde, { arkadaslar: liste, giden: bekleyen.filter((x) => prof.has(x)).map((x) => SATIR_AV(prof.get(x))), gelen: istek.filter((x) => prof.has(x)).map((x) => SATIR_AV(prof.get(x))), dostSayi: dost.length,
      sinir: { arkadasEnCok: SIRALAMA.arkadasEnCok } });
    return cevap(200, govde);
  }
  if (sekme === "lig") {
    Object.assign(govde, { ligSayisi: A.ligSayisi, katildi: !!mevcut, grup: mevcut ? mevcut.grup : null, uyeler: [] });
    if (mevcut) {
      const l = (await db.prepare("SELECT id, puan, zaman FROM yaris_puan INDEXED BY yaris_puan_grup WHERE hafta = ? AND lig = ? AND grup = ?").bind(hafta, mevcut.lig, mevcut.grup).all()).results.sort((a, b) => b.puan - a.puan || a.zaman - b.zaman || (a.id < b.id ? -1 : 1));
      const prof = new Map((await dizinKimlikler(db, "genel", null, l.map((x) => x.id))).map((s) => [s.id, s])), n = l.length, kural = ligKural(n, A), kk = kural.yuk, kk2 = ligim > 0 ? kural.dus : 0;
      govde.uyeler = l.map((x, i) => ({ x, i })).filter(({ x }) => x.id === ben.id || (!engel.has(x.id) && !beniEngelleyen.has(x.id))).filter(({ x }) => prof.has(x.id) || x.id === ben.id).map(({ x, i }) => { const s = prof.get(x.id) || { ad: ben.ad, avatar: avatarCoz2(ben.avatar) };
        return { sira: i + 1, ad: s.ad, avatar: s.avatar, puan: x.puan, ...(x.id === ben.id ? { ben: true } : {}), bolge: i < kk && x.puan > 0 && mevcut.lig < A.ligSayisi - 1 ? "yuksel" : i >= n - kk2 && kk2 > 0 ? "dus" : null }; });
      govde.kisi = n; govde.yukselen = mevcut.lig < A.ligSayisi - 1 ? kk : 0; govde.dusen = kk2;
    }
    return cevap(200, govde);
  }
  // ---- dünya ----
  const [gerceklerHam, dolgu] = [(await db.prepare("SELECT id, puan, zaman FROM yaris_puan WHERE hafta = ? AND puan > 0 ORDER BY puan DESC, zaman ASC, id ASC LIMIT ?").bind(hafta, A.dunyaSatir).all()).results, await dolguSirali(db, hafta, simdi, A)];
  const dostKume = new Set((await karsilikliArkadaslar(db, ben.id)).map((x) => x.id));
  const prof = new Map((await dizinKimlikler(db, "genel", null, gerceklerHam.map((x) => x.id))).map((s) => [s.id, s]));
  const gercek = gerceklerHam.filter((x) => prof.has(x.id) || x.id === ben.id).filter((x) => x.id === ben.id || (!engel.has(x.id) && !beniEngelleyen.has(x.id)));
  const birl = []; let gi = 0, di = 0;                                  // birleştirme: puan büyük önce; eşitte gerçek oyuncu önce
  while (birl.length < A.dunyaSatir + 1 && (gi < gercekHamSay(gerceklerHam) || di < dolgu.length)) {
    const gg = gerceklerHam[gi], dd = dolgu[di];
    if (gg && (!dd || gg.puan >= dd.puan)) { birl.push({ t: "g", x: gg }); gi++; } else { birl.push({ t: "d", x: dd }); di++; }
  }
  const uyg = new Set(gercek.map((x) => x.id)), satirlar = []; let sira = 0;
  for (const b of birl) { sira++; if (sira > A.dunyaSatir) break;
    if (b.t === "d") { satirlar.push({ sira, ad: b.x.ad, avatar: b.x.avatar, puan: b.x.puan, maske: true }); continue; }      /* 26.11 Onur: adlar acik (yildiz yok); maske:true yalniz kod/menu gizler */
    if (!uyg.has(b.x.id)) continue;                                   // engelli / silinmiş: satır gösterilmez, sıra numarası kayar değil (boşluk)
    const s = b.x.id === ben.id ? { ad: ben.ad, kod: kod == null ? null : kodYazi(kod), avatar: avatarCoz2(ben.avatar) } : prof.get(b.x.id);
    const dost = dostKume.has(b.x.id), acik = true;      /* 26.11 Onur: lig Dunya listesinde adlar herkese acik. Geri: acik = b.x.id === ben.id || dost */
    satirlar.push({ sira, ad: acik ? s.ad : maskele(s.ad), ...(acik && s.kod ? { kod: s.kod } : {}), avatar: s.avatar, puan: b.x.puan, ...(acik ? {} : { maske: true }), ...(b.x.id === ben.id ? { ben: true } : dost ? { arkadas: true } : {}) });
  }
  const gercekSay = (await db.prepare("SELECT COALESCE(SUM(sayi), 0) AS n FROM yaris_ozet WHERE hafta = ? AND puan > 0").bind(hafta).first()).n;
  let benSatir = null;
  if (mevcut && mevcut.puan > 0) {
    const { ust, yaklasik } = await gercekUst(db, hafta, mevcut.puan, mevcut.zaman, ben.id);
    const bs = ust + dolguUstunde(dolgu, mevcut.puan) + 1;
    benSatir = { sira: bs, ad: ben.ad, kod: kod == null ? null : kodYazi(kod), avatar: avatarCoz2(ben.avatar), puan: mevcut.puan, ben: true, rozet: rozetBul(bs, A), ...(yaklasik ? { yaklasik: true } : {}) };
  }
  Object.assign(govde, { toplam: gercekSay + dolgu.length, oyuncular: satirlar, ben: benSatir || { ...govde.ben, sira: null, puan: 0, rozet: null }, rozetler: A.dunyaRozet });
  return cevap(200, govde);
}
const gercekHamSay = (l) => l.length;
function avatarCoz2(a) { if (a && typeof a === "object") return a; try { return a ? JSON.parse(a) : null; } catch { return null; } }
