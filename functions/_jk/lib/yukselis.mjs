// KNOCK SHOT — YÜKSELİŞ (ks-hirs-1, 18.12.2026, Onur). Kazanma penceresindeki "sıralamada yükselme" için TEK istek.
//   POST /api/yukselis { id, anahtar, bolum, yildiz, eskiBolum, eskiYildiz, eskiZaman? }
// İsteğe bağlı gun (oyuncunun yerel günü, sunucu gününe ±1): yanıta pay = ülkesinin o gün kazandığı bölüm sayısı eklenir (yalnız veri paylaşanlar: alt sınır). Bütün ülkeler tek sorgu, 10 dk paylaşılır.
//   → { ok, pay?, ulke: { kod, once, sonra, toplam, ust[], alt[] } | null, dunya: {…}, arkadas: {…} }
// Sıra kuralı /api/siralama ile AYNI: bölüm ↓, yıldız ↓, o bölüme erken ulaşan ↑. Yalnız GERÇEK oyuncular (skor tablosu; dolgu yok).
// Oyuncunun yeni skoru istekten gelir: /api/skor ile aynı anda gönderilebilsin, hangisinin önce işlendiği sonucu değiştirmesin. HİÇBİR ŞEY YAZILMAZ;
// yalan skor gönderen yalnız kendi ekranını yanıltır (sıralama tablosu /api/skor'dan beslenir).
// 'once' (kazanmadan önceki yer): aynı anda, aynı listeyle hesaplanır → fark yalnız bu kazanıştan gelir.
// Komşular: ust = hemen üstteki ≤ 3 (yakından uzağa değil, sıralı), alt = hemen alttaki ≤ 3. Satırda kimlik YOK (ad, avatar, bolum, yildiz, sira).
import { kimlikDogrula, hazir } from "./siralama.mjs";
import { ulkeKodu, ulkeHazir, ulkeTek } from "./ulke.mjs";
import { adUygunsuz } from "./adfiltre.mjs";
export const YUKSELIS_YOLLARI = ["/api/yukselis"];
export const YUKSELIS = { komsu: 3, kovaTara: 3000 };
const hata = (durum, kod, mesaj) => ({ durum, govde: { ok: false, hata: kod, mesaj } });
const tam = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
const adGoster = (ad) => (adUygunsuz(ad) ? "Player" : ad);      // filtre sıkılaşmadan önce kaydolmuş uygunsuz ad ekrana çıkmaz
const avatarCoz = (s) => { if (!s) return null; try { return JSON.parse(s); } catch { return null; } };
const ileri = (a, b) => a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]);      // [bolum, yildiz] a, b'den ileride mi
const ayni = (a, b) => a[0] === b[0] && a[1] === b[1];

// özet: { z: üretildiği an, l: [[bolum, yildiz, sayi] …] } — sıralı (en ileri önce). bellek(anahtar, uret) varsa paylaşılır.
const ozetAl = (db, kod, simdi, bellek) => (bellek || ((a, u) => u()))("yuk-" + (kod || "dunya"), async () => {
  const r = kod ? await db.prepare("SELECT s.bolum AS b, s.yildiz AS y, COUNT(*) AS n FROM oyuncu_ulke u JOIN skor s ON s.id = u.id WHERE u.ulke = ? GROUP BY s.bolum, s.yildiz").bind(kod).all()
    : await db.prepare("SELECT bolum AS b, yildiz AS y, sayi AS n FROM skor_ozet WHERE sayi > 0").all();
  return { z: simdi, l: r.results.map((x) => [x.b, x.y, x.n]).sort((p, q) => q[0] - p[0] || q[1] - p[1]) };
});

async function alan(db, kod, ben, g, simdi, A, bellek) {
  const yeni = [g.bolum, g.yildiz], eski = [g.eskiBolum, g.eskiYildiz], o = await ozetAl(db, kod, simdi, bellek);
  // Özette kendi YENİ satırım varsa (özet skor yazıldıktan sonra üretildiyse) bir eksilt. Eski satırım sonucu etkilemez: 'sonra' yalnız yeni skora eşit ya da ilerideki kovaları,
  // 'once' ilerideki kovaları sayar; eşit kovayı aşağıda kimliğim hariç ayrıca sayarız.
  const l = o.l.map((x) => (ben && ayni(x, [ben.bolum, ben.yildiz]) && ayni(x, yeni) && ben.bz <= o.z ? [x[0], x[1], x[2] - 1] : x)).filter((x) => x[2] > 0);
  let sonra = 1, onceIleri = 0, toplam;
  for (const x of l) { if (ileri(x, yeni) || ayni(x, yeni)) sonra += x[2]; if (ileri(x, eski)) onceIleri += x[2]; }
  toplam = o.l.reduce((a, x) => a + x[2], 0) + (ben ? 0 : 1);      // kendim dahil (tabloda henüz yoksam eklenirim)
  // önceki kovamda benden ÖNCE gelmiş olanlar (zaman bilinmiyorsa kendi satırım hâlâ eskiyse onun zamanı; o da yoksa hepsi arkamda sayılır → yükseliş olduğundan BÜYÜK gösterilmez)
  const z = g.eskiZaman || (ben && ayni([ben.bolum, ben.yildiz], eski) ? ben.bz : 0);
  const kat = kod ? " JOIN oyuncu_ulke u ON u.id = s.id AND u.ulke = ?5" : "", ek = kod ? [kod] : [];
  const es = z ? (await db.prepare("SELECT COUNT(*) AS n FROM (SELECT 1 FROM skor s" + kat + " WHERE s.nb = ?1 AND s.ny = ?2 AND s.bz < ?3 AND s.id <> ?4 LIMIT " + A.kovaTara + ")").bind(-eski[0], -eski[1], z, g.id, ...ek).first()).n : 0;
  let once = onceIleri + es + 1; if (once < sonra) once = sonra;
  // komşular: taranacak aralık özetten daraltılır (seyrek ülkede bütün dizin okunmasın)
  const uc = (liste) => { let n = 0; for (const x of liste) { n += x[2]; if (n > A.komsu) return x; } return null; };      // bir fazla: aradaki satırlardan biri kendi eski satırım olabilir
  const ustSinir = uc(l.filter((x) => ileri(x, yeni) || ayni(x, yeni)).reverse()), altSinir = uc(l.filter((x) => ileri(yeni, x)));
  const SEC = "SELECT s.ad AS ad, s.avatar AS avatar, s.bolum AS bolum, s.yildiz AS yildiz FROM skor s" + (kod ? " JOIN oyuncu_ulke u ON u.id = s.id AND u.ulke = ?6" : "") + " WHERE s.id <> ?5 AND s.id NOT IN (SELECT kimi FROM engel WHERE kim = ?5)";
  const [u, a] = await db.batch([
    db.prepare(SEC + " AND (s.nb, s.ny) <= (?1, ?2) AND (s.nb, s.ny) >= (?3, ?4) ORDER BY s.nb DESC, s.ny DESC, s.bz DESC, s.rs DESC LIMIT " + A.komsu).bind(-yeni[0], -yeni[1], ustSinir ? -ustSinir[0] : -99999, ustSinir ? -ustSinir[1] : -999999, g.id, ...ek),
    db.prepare(SEC + " AND (s.nb, s.ny) > (?1, ?2) AND (s.nb, s.ny) <= (?3, ?4) ORDER BY s.nb, s.ny, s.bz, s.rs LIMIT " + A.komsu).bind(-yeni[0], -yeni[1], altSinir ? -altSinir[0] : 0, altSinir ? -altSinir[1] : 0, g.id, ...ek)]);
  const yap = (r, sira) => ({ sira, ad: adGoster(r.ad), avatar: avatarCoz(r.avatar), bolum: r.bolum, yildiz: r.yildiz });
  return { once, sonra, toplam: Math.max(toplam, once, sonra), ust: u.results.slice(0, sonra - 1).map((r, i) => yap(r, sonra - 1 - i)).reverse(), alt: a.results.map((r, i) => yap(r, sonra + 1 + i)) };
}

async function arkadaslar(db, g, ben, A) {      // engellediğim / beni engelleyen görünmez (siralama.mjs ile aynı)
  const r = (await db.prepare("SELECT s.ad AS ad, s.avatar AS avatar, s.bolum AS bolum, s.yildiz AS yildiz, s.bz AS bz FROM arkadas a JOIN skor s ON s.id = a.kimi WHERE a.kim = ?1 AND a.kimi <> ?1 AND a.kimi NOT IN (SELECT kimi FROM engel WHERE kim = ?1) AND a.kimi NOT IN (SELECT kim FROM engel WHERE kimi = ?1) ORDER BY s.nb, s.ny, s.bz, s.rs LIMIT 200").bind(g.id).all()).results;
  const yeni = [g.bolum, g.yildiz], eski = [g.eskiBolum, g.eskiYildiz], z = g.eskiZaman || (ben && ayni([ben.bolum, ben.yildiz], eski) ? ben.bz : 0);
  const us = r.filter((x) => !ileri(yeni, [x.bolum, x.yildiz])), sonra = us.length + 1;
  const once = Math.max(sonra, 1 + r.filter((x) => { const k = [x.bolum, x.yildiz]; return ileri(k, eski) || (ayni(k, eski) && z && x.bz < z); }).length);
  const yap = (x, sira) => ({ sira, ad: adGoster(x.ad), avatar: avatarCoz(x.avatar), bolum: x.bolum, yildiz: x.yildiz });
  return { once, sonra, toplam: r.length + 1, ust: us.slice(-A.komsu).map((x, i, d) => yap(x, sonra - d.length + i)), alt: r.slice(us.length, us.length + A.komsu).map((x, i) => yap(x, sonra + 1 + i)) };
}

export const PAY_SQL = "SELECT u.ulke AS k, COUNT(*) AS n FROM oynama_paket p CROSS JOIN json_each(p.veri) j JOIN oyuncu_ulke u ON u.id = p.id WHERE p.gun >= ?1 AND p.gun <= ?2 AND json_extract(j.value, '$[1]') = ?3 AND json_extract(j.value, '$[4]') = 'kazandi' GROUP BY u.ulke";
const gunEkle = (g, n) => new Date(Date.parse(g + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
async function payAl(db, kod, gun, simdi, bellek) {
  const bugun = new Date(simdi).toISOString().slice(0, 10); if (!kod || typeof gun !== "string" || ![gunEkle(bugun, -1), bugun, gunEkle(bugun, 1)].includes(gun)) return 0;
  try { const o = await (bellek || ((a, u) => u()))("pay-" + gun, async () => Object.fromEntries((await db.prepare(PAY_SQL).bind(gunEkle(gun, -1), gunEkle(gun, 1), gun).all()).results.map((x) => [x.k, x.n]))); return Number(o[kod]) || 0; } catch { return 0; }
}

// istek: { yontem, govde, ulke (Cloudflare ülke kodu; yoksa tablodaki) }
export async function yukselisIsle(istek, db, depo, ayar = {}, simdi = Date.now(), A = YUKSELIS, bellek, payBellek) {
  const y = String(istek.yontem).toUpperCase(); if (y === "OPTIONS") return { durum: 204, govde: null };
  if (y !== "POST") return hata(405, "yontem", "Yalnız POST.");
  if (!db) return hata(503, "depo", "Bu uç için D1 (VERITABANI) gerekli.");
  const p = istek.govde || {}, enCok = (Number(ayar.bolumSayisi) || 100) + 1;
  const g = { id: String(p.id || ""), bolum: p.bolum, yildiz: p.yildiz, eskiBolum: p.eskiBolum, eskiYildiz: p.eskiYildiz, eskiZaman: tam(p.eskiZaman, 1, 9e15) ? p.eskiZaman : 0 };
  if (!tam(g.bolum, 1, enCok) || !tam(g.eskiBolum, 1, enCok) || !tam(g.yildiz, 0, enCok * 3) || !tam(g.eskiYildiz, 0, enCok * 3)) return hata(400, "skor", "Bölüm ya da yıldız geçersiz.");
  if (ileri([g.eskiBolum, g.eskiYildiz], [g.bolum, g.yildiz])) return hata(400, "skor", "Eski skor yeniden ileride olamaz.");
  await hazir(db); await ulkeHazir(db);
  const d = await kimlikDogrula(depo, p); if (d.hata) return d.hata;
  const ben = await db.prepare("SELECT bolum, yildiz, bz FROM skor WHERE id = ?").bind(g.id).first();
  const kod = ulkeKodu(istek.ulke) || (await ulkeTek(db, g.id));
  const [ulke, dunya, arkadas, pay] = await Promise.all([kod ? alan(db, kod, ben, g, simdi, A, bellek) : null, alan(db, null, ben, g, simdi, A, bellek), arkadaslar(db, g, ben, A), payAl(db, kod, p.gun, simdi, payBellek || bellek)]);
  return { durum: 200, govde: { ok: true, ...(pay ? { pay } : {}), ulke: ulke ? { kod, ...ulke } : null, dunya, arkadas } };
}
