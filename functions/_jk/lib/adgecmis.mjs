import { OYNADI_SQL } from "./huni.mjs";
// KNOCK SHOT — AD GEÇMİŞİ (PANO 2). Oyuncu adını değiştirince "eski → yeni" satırı tutulur; pano "İsim değişiklikleri" bölümünde okur.
//
// YAZMA: yalnız lib/siralama.mjs > yazmaSonrasi (kaydol / skor / avatar sonrası), ad GERÇEKTEN değiştiyse 1 küçük satır. Ek okuma YOK
//        (eski ad, dizinYaz'ın zaten okuduğu skor satırından gelir). Oyuncu başına en çok AD.oyuncuEnCok satır tutulur (eskisi silinir).
// SİLME: "verimi sil" / yönetici silmesi → siralamaSil bu tablodaki satırları da siler.
// OKUMA: /api/pano-adlar (lib/pano.mjs yetkiyi denetleyip buraya yollar). Yanıtta iç kimlik YOK (opak "k").
// BAŞLANGIÇ: kayıt bu sürümün yayınlandığı andan başlar; daha eski değişiklikler sunucuda hiç saklanmadı (uydurulmaz).
export const AD = { oyuncuEnCok: 20, boyut: 50, sayfaEnCok: 200, saatFark: 3 * 3600000, grafikGun: 30, kartEnCok: 20 };
export const AD_PANO_YOLU = "/api/pano-adlar";
export const SEMA_AD = [
  "CREATE TABLE IF NOT EXISTS ad_gecmis (id TEXT NOT NULL, zaman INTEGER NOT NULL, eski TEXT NOT NULL, yeni TEXT NOT NULL, PRIMARY KEY (id, zaman))",
  "CREATE INDEX IF NOT EXISTS ad_gecmis_zaman ON ad_gecmis (zaman)"
];

// tablo lib/siralama.mjs > hazir ile kurulur (SEMA_SIRALAMA'ya eklenir)
export async function adGecmisYaz(db, id, eski, yeni, simdi = Date.now(), A = AD) {
  if (typeof eski !== "string" || typeof yeni !== "string" || !eski || !yeni || eski === yeni) return 0;
  await db.batch([
    db.prepare("INSERT OR REPLACE INTO ad_gecmis (id, zaman, eski, yeni) VALUES (?, ?, ?, ?)").bind(id, simdi, eski, yeni),
    db.prepare("DELETE FROM ad_gecmis WHERE id = ? AND zaman NOT IN (SELECT zaman FROM ad_gecmis WHERE id = ? ORDER BY zaman DESC LIMIT ?)").bind(id, id, A.oyuncuEnCok)
  ]);
  return 1;
}
export const AD_SIL_SQL = "DELETE FROM ad_gecmis WHERE id = ?";

/* ───────── okuma (pano) ───────── */
const cevap = (durum, govde) => ({ durum, govde });
const hata = (durum, kod, mesaj) => cevap(durum, { ok: false, hata: kod, mesaj });
const oku = async (db, sql, ...d) => (await db.prepare(sql).bind(...d).all()).results;
const yoksaBos = async (db, sql, ...d) => { try { return await oku(db, sql, ...d); } catch (e) { if (/no such table/i.test(String(e && e.message))) return null; throw e; } };
const gunTr = (ms, A) => new Date(ms + A.saatFark).toISOString().slice(0, 10);
const saatTr = (ms, A) => new Date(ms + A.saatFark).toISOString().slice(11, 16);
const gunBas = (g, A) => Date.parse(g + "T00:00:00Z") - A.saatFark;
const kaydir = (g, n) => new Date(Date.parse(g + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);

export const AD_LISTE_SQL = "SELECT g.id AS id, g.zaman AS zaman, g.eski AS eski, g.yeni AS yeni, s.ad AS ad, s.bolum AS bolum, s.yildiz AS yildiz, k.kod AS kod"
  + " FROM ad_gecmis g LEFT JOIN skor s ON s.id = g.id LEFT JOIN sira_kod k ON k.id = g.id WHERE " + OYNADI_SQL + " ORDER BY g.zaman DESC, g.id LIMIT ? OFFSET ?";
export const AD_SAY_SQL = "SELECT COUNT(*) AS n, COUNT(DISTINCT g.id) AS kisi, MIN(zaman) AS ilk FROM ad_gecmis g JOIN skor s ON s.id=g.id WHERE " + OYNADI_SQL;
export const AD_GUN_SQL = "SELECT CAST((zaman + ?) / 86400000 AS INTEGER) AS g, COUNT(*) AS n, COUNT(DISTINCT a.id) AS kisi FROM ad_gecmis a JOIN skor s ON s.id=a.id WHERE " + OYNADI_SQL + " AND zaman >= ? GROUP BY g";
export const AD_OYUNCU_SQL = "SELECT zaman, eski, yeni FROM ad_gecmis WHERE id = ? ORDER BY zaman DESC LIMIT ?";

// bir oyuncunun ad geçmişi (oyuncu kartı). Tablo yoksa boş.
export async function adGecmisOyuncu(db, id, A = AD) {
  const r = await yoksaBos(db, AD_OYUNCU_SQL, id, A.kartEnCok);
  return (r || []).map((x) => ({ eski: x.eski, yeni: x.yeni, gun: gunTr(x.zaman, A), saat: saatTr(x.zaman, A) }));
}

/* pano.mjs çağırır (yetki ve db denetlendikten sonra). s: sorgu, simdi: ms, opak: id → opak anahtar */
export async function adlarIsle(db, s, simdi, opak, A = AD) {
  const sayfa = s.sayfa === undefined || s.sayfa === "" ? 1 : Number(s.sayfa);
  if (!Number.isInteger(sayfa) || sayfa < 1 || sayfa > A.sayfaEnCok) return hata(400, "sayfa", "Sayfa geçersiz.");
  const bugun = gunTr(simdi, A), ilkGun = kaydir(bugun, -(A.grafikGun - 1));
  const say = await yoksaBos(db, AD_SAY_SQL);
  const bos = { degisiklik: 0, kisi: 0 };
  if (say === null) return cevap(200, { ok: true, bugun, saatDilimi: "Türkiye (UTC+3)", kayitVar: false, ilkKayit: null, toplam: 0, kisi: 0, sayfa, boyut: A.boyut,
    ozet: { bugun: bos, dun: bos, yedi: bos, otuz: bos }, gunler: [], liste: [] });
  const g = await oku(db, AD_GUN_SQL, A.saatFark, gunBas(ilkGun, A)), m = new Map(g.map((r) => [new Date(r.g * 86400000).toISOString().slice(0, 10), r]));
  const gunler = Array.from({ length: A.grafikGun }, (_, i) => { const d = kaydir(ilkGun, i), r = m.get(d); return { gun: d, degisiklik: r ? r.n : 0, kisi: r ? r.kisi : 0 }; });
  const top = (n) => gunler.slice(-n).reduce((t, x) => ({ degisiklik: t.degisiklik + x.degisiklik, kisi: t.kisi + x.kisi }), { degisiklik: 0, kisi: 0 });
  const dun = gunler[gunler.length - 2] || { degisiklik: 0, kisi: 0 };
  const l = await oku(db, AD_LISTE_SQL, A.boyut, (sayfa - 1) * A.boyut);
  const liste = await Promise.all(l.map(async (r) => ({ k: await opak(r.id), eski: r.eski, yeni: r.yeni, simdikiAd: r.ad ?? null, kod: r.kod == null ? null : String(r.kod).padStart(4, "0"),
    gun: gunTr(r.zaman, A), saat: saatTr(r.zaman, A), bolum: r.bolum ?? null, yildiz: r.yildiz ?? null })));
  return cevap(200, { ok: true, bugun, saatDilimi: "Türkiye (UTC+3)", kayitVar: true, ilkKayit: say[0].ilk ? gunTr(say[0].ilk, A) : null, toplam: say[0].n, kisi: say[0].kisi, sayfa, boyut: A.boyut,
    ozet: { bugun: top(1), dun: { degisiklik: dun.degisiklik, kisi: dun.kisi }, yedi: top(7), otuz: top(30) }, gunler, liste });
}
