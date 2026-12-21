import { detayDis as dtDis } from "./oyuncu_detay.mjs";      // PANO OYUNCU DETAY 1
import { OYNADI_SQL } from "./huni.mjs";
// KNOCK SHOT — PANO "BUGÜN GELENLER" (PANO GELENLER 1). YALNIZ OKUYAN iki uç; lib/pano.mjs yetkiyi denetleyip buraya yollar.
//
// KAYNAK (sunucunun BUGÜN sakladığı; yeni veri toplanmaz):
//   sira_kod (id, adn, kod, zaman)  → ad#kod'un kodu ve İLK KAYIT ANI (ms). /api/kaydol → yazmaSonrasi → kodVer satırı ilk kez yazar; ad değişince
//                                     yalnız adn / kod değişir, zaman DEĞİŞMEZ. (OYUN 24 göçüyle dizine giren eski oyuncularda zaman = göç anı.)
//   skor (id, ad, bolum, yildiz)     → şimdiki ad, ulaştığı bölüm (kayıtta 1; skor yazdıkça artar), yıldız.
//   depo 'oyuncu:<id>'.olusturma     → kaydolma anı (ms; çekirdek yazar). Yalnız listedeki sayfa için birincil anahtardan okunur.
//   oynama_paket / oynama            → oyunun web sürüm etiketi (ör. "12W20") ve "o gün oynayan" (oyuncu "oynanış kaydı" iznini verdiyse).
// SAKLANMAYAN (gösterilmez, uydurulmaz): platform (iOS / Android / web), kabuk derlemesi, ülke, dil, cihaz, IP, indirme.
// GÜN: Türkiye saati (UTC+3, yaz saati yok). "o gün oynayan" ise oynama kaydının CİHAZ günüdür (sunucu saat saklamıyor).
// YÜK: yeni kayıtlar sira_kod.zaman aralığıyla okunur. sema-ek.sql'deki sira_kod_zaman dizini kurulunca aralık dizinden gelir;
//      kurulmadan da doğru çalışır (sira_kod oyuncu başına 1 küçük satır, tamamı taranır). Yazma YOK.
import { ARALIK_SQL, aralikBag, gunKaydir } from "./pano.mjs";
import { ulkeler } from "./ulke.mjs";      // PANO ÜLKE 1: listede ülke (yalnız okur)

export const GELENLER_YOLLARI = ["/api/pano-gelenler", "/api/pano-gelenler-liste"];
export const GELENLER = {
  saatFark: 3 * 3600000,          // Türkiye saati
  araliklar: [1, 2, 7, 30],       // bugün · dün+bugün · son 7 · son 30 gün
  boyut: 50, sayfaEnCok: 200,
  bellekSn: 30, bellekUzunSn: 300      // PANO 2: yeni kayıt sayısı toplam oyuncu kutusundan geride kalmasın (küçük sorgu)
};
// "adını hiç değiştirmemiş": ilk açılışta önerilen ad "<kelime> <3 hane>" (12w20 profil.js ONERI) ya da eski profil varsayılanı "Usta <4 hane>",
// eski "Usta " çevirileri ve yeni "Player" (başka işçi yapıyor). Sunucu ad geçmişi saklamaz: bu, adın ÖNERİ BİÇİMİNDE olup olmadığına bakar.
// "Player" çevirileri (Spieler, Jugador, Joueur, Jogador) oyuna eklenince doğrulanmalı (DOĞRULANACAK).
export const ONERI_ONEK = ["Usta", "Kaptan", "Şahin", "Aslan", "Bulut", "Fırtına", "Çırak", "Tuğla", "Şimşek", "Kaplan", "Yıldırım", "Kartal",
  "Master", "Meister", "Maestro", "Mestre", "Expert", "Player", "Spieler", "Jugador", "Joueur", "Jogador"];
const ONERI_RE = new RegExp("^(" + ONERI_ONEK.join("|") + ") \\d{3,4}$");
export const adOneriMi = (ad) => typeof ad === "string" && ONERI_RE.test(ad.normalize("NFC"));
// aynı kural SQL'de (D1'de REGEXP yok → GLOB); s = skor tablosu takma adı
const ONERI_SQL = "(" + ONERI_ONEK.flatMap((o) => ["s.ad GLOB '" + o + " [0-9][0-9][0-9]'", "s.ad GLOB '" + o + " [0-9][0-9][0-9][0-9]'"]).join(" OR ") + ")";

const cevap = (durum, govde) => ({ durum, govde });
const hata = (durum, kod, mesaj) => cevap(durum, { ok: false, hata: kod, mesaj });
const gunMs = (g) => { const p = g.split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]); };
export const gunTr = (ms, A = GELENLER) => new Date(ms + A.saatFark).toISOString().slice(0, 10);
const gunBas = (g, A) => gunMs(g) - A.saatFark;                       // TR gününün başı (UTC ms)
const saatTr = (ms, A) => new Date(ms + A.saatFark).toISOString().slice(11, 16);
const oku = async (db, sql, ...d) => (await db.prepare(sql).bind(...d).all()).results;
const yoksaBos = async (db, sql, ...d) => { try { return await oku(db, sql, ...d); } catch (e) { if (/no such table/i.test(String(e && e.message))) return null; throw e; } };

// gün gün yeni kayıt (+ içlerinden en az bir bölüm geçip skoru sıralamaya yazan, adı öneri biçiminde kalan)
export const KAYIT_GUN_SQL = "SELECT CAST((k.zaman + ?) / 86400000 AS INTEGER) AS g, COUNT(*) AS yeni, SUM(COALESCE(s.bolum, 1) >= 2) AS ilkSkor, SUM(" + ONERI_SQL + ") AS oneriAd"
  + " FROM sira_kod k LEFT JOIN skor s ON s.id = k.id WHERE k.zaman >= ? AND k.zaman < ? GROUP BY g";
export const LISTE_SQL = (suz) => "SELECT k.id AS id, k.zaman AS zaman, k.kod AS kod, s.ad AS ad, s.bolum AS bolum, s.yildiz AS yildiz FROM sira_kod k LEFT JOIN skor s ON s.id = k.id"
  + " WHERE " + OYNADI_SQL + " AND k.zaman >= ? AND k.zaman < ?" + (suz ? " AND " + ONERI_SQL : "") + " ORDER BY k.zaman DESC, k.id LIMIT ? OFFSET ?";
export const LISTE_SAY_SQL = (suz) => "SELECT COUNT(*) AS n FROM sira_kod k LEFT JOIN skor s ON s.id = k.id WHERE " + OYNADI_SQL + " AND k.zaman >= ? AND k.zaman < ?" + (suz ? " AND " + ONERI_SQL : "");
export const OLUSMA_SQL = "SELECT x.value AS id, json_extract(d.v, '$.olusturma') AS olusturma FROM json_each(?) x JOIN depo d ON d.k = 'oyuncu:' || x.value";
// son sürüm etiketi: en yeni paketin son kaydı (birincil anahtar (id, paket)), yoksa eski tablonun en büyük sıralı kaydı ((id, sira) dizini)
export const ILK_AD_SQL = "SELECT x.value AS id, (SELECT g.eski FROM ad_gecmis g WHERE g.id = x.value ORDER BY g.zaman LIMIT 1) AS ilk, (SELECT COUNT(*) FROM ad_gecmis g WHERE g.id = x.value) AS n FROM json_each(?) x";      // PANO 2: kayıtlı İLK ad (ad geçmişi 26.11.2026'dan beri tutulur)
export const SURUM_SQL = "SELECT x.value AS id,"
  + " (SELECT json_extract(p.veri, '$[' || (json_array_length(p.veri) - 1) || '][9]') FROM oynama_paket p WHERE p.id = x.value ORDER BY p.paket DESC LIMIT 1) AS a,"
  + " (SELECT o.surum FROM oynama o WHERE o.id = x.value ORDER BY o.sira DESC LIMIT 1) AS b FROM json_each(?) x";

async function gunlerUcu(db, s, bugun, A, ek) {
  const aralik = s.aralik === undefined || s.aralik === "" ? 7 : Number(s.aralik);
  if (!A.araliklar.includes(aralik)) return hata(400, "aralik", "aralik: " + A.araliklar.join(" | "));
  const ilk = gunKaydir(bugun, -(aralik - 1)), gunler = Array.from({ length: aralik }, (_, i) => gunKaydir(ilk, i));
  const k = await yoksaBos(db, KAYIT_GUN_SQL, A.saatFark, gunBas(ilk, A), gunBas(gunKaydir(bugun, 1), A));
  const m = new Map((k || []).map((r) => [new Date(r.g * 86400000).toISOString().slice(0, 10), r]));
  // o gün oynayan (cihaz günü; oynama tablosu yoksa null). PANO D1 1: oynama taraması pahalı → ek.oynayan verilirse sonucu D1'de saklanır (pano.mjs).
  const hesapla = async () => {
    try { return cevap(200, (await oku(db, "SELECT gun, COUNT(DISTINCT id) AS n FROM (" + ARALIK_SQL + ") GROUP BY gun", ...aralikBag(ilk, bugun))).map((r) => [r.gun, r.n])); }
    catch (e) { if (!/no such (table|index)/i.test(String(e && e.message))) throw e; return cevap(200, null); }
  };
  const oh = ek && ek.oynayan ? await ek.oynayan(ilk, bugun, hesapla) : await hesapla();
  const oyn = oh.govde ? new Map(oh.govde) : null;
  const satir = gunler.map((g) => { const r = m.get(g); return { gun: g, yeniKayit: r ? r.yeni : 0, ilkSkor: r ? r.ilkSkor || 0 : 0, oneriAd: r ? r.oneriAd || 0 : 0, oynayan: oyn ? oyn.get(g) || 0 : null }; }).reverse();
  const top = (a) => satir.reduce((t, x) => t + (x[a] || 0), 0);
  return cevap(200, { ok: true, bugun, aralik, saatDilimi: "Türkiye (UTC+3)", kayitTablosu: k !== null, ...(oh.zaman ? { oynayanHesap: { zaman: oh.zaman, kaynak: oh.kaynak, korundu: !!oh.korundu } } : {}),
    toplam: { yeniKayit: top("yeniKayit"), ilkSkor: top("ilkSkor"), oneriAd: top("oneriAd") }, gunler: satir,
    anlam: { yeniKayit: "sunucuda oyuncu kaydı açılan (ilk açılıştaki ad adımı; çevrim dışıysa bağlantı gelince)", ilkSkor: "o gün kaydolup en az 1 bölüm geçerek skorunu sıralamaya yazan (şimdiki durum)",
      oynayan: "o gün en az bir bölüm kaydı gelen (oyuncunun cihaz günü; yalnız oynanış kaydı izni verenler)", oneriAd: "adı hâlâ önerilen biçimde (ör. Usta 123, Player 1234)", indirme: "sunucuda YOK: App Store Connect / Play Console" } });
}

async function listeUcu(db, s, gun, opak, A, ek = null) {
  const sayfa = s.sayfa === undefined || s.sayfa === "" ? 1 : Number(s.sayfa), suz = String(s.suz || "hepsi");
  if (!Number.isInteger(sayfa) || sayfa < 1 || sayfa > A.sayfaEnCok) return hata(400, "sayfa", "Sayfa geçersiz.");
  if (suz !== "hepsi" && suz !== "oneri") return hata(400, "suz", "suz: hepsi | oneri");
  const lo = gunBas(gun, A), hi = lo + 86400000, oneri = suz === "oneri";
  const say = await yoksaBos(db, LISTE_SAY_SQL(oneri), lo, hi);
  if (say === null) return cevap(200, { ok: true, gun, suz, toplam: 0, sayfa, boyut: A.boyut, liste: [], kayitTablosu: false });
  const l = await oku(db, LISTE_SQL(oneri), lo, hi, A.boyut, (sayfa - 1) * A.boyut), idler = JSON.stringify(l.map((r) => r.id));
  const ol = l.length ? new Map((await yoksaBos(db, OLUSMA_SQL, idler) || []).map((r) => [r.id, r.olusturma])) : new Map();
  const su = l.length ? new Map((await yoksaBos(db, SURUM_SQL, idler) || []).map((r) => [r.id, r.a || r.b || null])) : new Map();
  const ia = l.length ? new Map((await yoksaBos(db, ILK_AD_SQL, idler) || []).map((r) => [r.id, r])) : new Map();
  const ul = l.length ? await ulkeler(db, l.map((r) => r.id)) : new Map();      // PANO ÜLKE 1
  const ch = l.length && ek && ek.cihaz ? await ek.cihaz(l.map((r) => r.id)) : new Map();      // PANO SÜRÜM 1: platform + derleme (reklam_sayac; PANO OYUNCU DETAY 1: yoksa satın alma, yoksa kayıt)
  const dt = l.length && ek && ek.detay ? await ek.detay(l.map((r) => r.id)) : new Map();      // PANO OYUNCU DETAY 1: teklif / satın alma / kayıt kaynağı
  const liste = await Promise.all(l.map(async (r) => {
    const o = Number(ol.get(r.id)) || null, an = o || r.zaman, g = ia.get(r.id);
    return { k: await opak(r.id), ad: r.ad ?? null, kod: r.kod == null ? null : String(r.kod).padStart(4, "0"), saat: saatTr(an, A), kayitGunu: gunTr(an, A),
      dizineSonra: !!(o && gunTr(o, A) !== gun),                         // eski oyuncu: kaydı daha önce, dizine bu gün girdi (OYUN 24 göçü)
      ilkAd: g && g.ilk && g.ilk !== r.ad ? g.ilk : null, adDegisim: g ? g.n || 0 : 0, platform: (ch.get(r.id) || {}).platform || null, derleme: (ch.get(r.id) || {}).derleme || null, platformKaynak: (ch.get(r.id) || {}).kaynak || null,
      surum: su.get(r.id) || null, ...(ek && ek.sur ? { sur: ek.sur(su.get(r.id) || null, ch.get(r.id) || null) } : {}), bolum: r.bolum ?? null, yildiz: r.yildiz ?? null, oneriAd: adOneriMi(r.ad), ulke: ul.get(r.id) || null,
      ...(ek && ek.detay ? (({ teklif, satin, kayit }) => ({ teklif, satinDetay: satin, kayit }))(dtDis(dt.get(r.id))) : {}) };
  }));
  return cevap(200, { ok: true, gun, suz, toplam: say[0].n, sayfa, boyut: A.boyut, saatDilimi: "Türkiye (UTC+3)", liste,
    not: { platform: "oyuncunun son reklam sayacından; yoksa satın alma sayacından; yoksa kayıt isteğinin tarayıcı bilgisinden (derleme bilinmez)", surum: "oyunun web sürüm etiketi, son oynama kaydından (kayıt izni yoksa boş)",
      kaynak: "oyun reklam kaynağını göndermiyor; uygulama kayıtlarında bilinmiyor", kabul: "Kabul penceresi tarihi yalnız cihazda tutuluyor" } });
}

/* pano.mjs çağırır (yetki ve db denetlendikten sonra). s: sorgu, simdi: ms, opak: id → opak anahtar */
export async function gelenlerIsle(yol, db, s, simdi, opak, A = GELENLER, ek = null) {
  const bugun = gunTr(simdi, A), gun = s.gun ? String(s.gun) : bugun;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(gun) || gunKaydir(gun, 0) !== gun || gun > bugun || gun < gunKaydir(bugun, -(Math.max(...A.araliklar) - 1))) return hata(400, "gun", "Gün geçersiz (son 30 gün).");
  if (yol === "/api/pano-gelenler") return gunlerUcu(db, s, bugun, A, ek);
  return listeUcu(db, s, gun, opak, A, ek);
}
