// JETFOLD PANO (19 Ara 2026): Onur'un Knock Shot panosu (functions/_jk/lib, DEĞİŞTİRİLMEDEN kopyalandı) Jetfold verisiyle.
// Ön yüz /pano/jetfold/ (uyarla.py ile Onur'un genel.js'inden), uçlar /api/jfp/pano-*  →  Onur'un panoIsle'si, AYRI D1 (bağlama JFPANO).
// Her istekte (en sık dakikada bir) kopru.mjs oyunun ham kaydından (DB > jf_ev) yeni satırları JFPANO'ya çevirir. Yetki: x-pano-anahtar = PANO_ANAHTAR.
// Dış kaynaklar (AdMob, App Store, Google Play, Meta, Google Ads, Apple Ads, TikTok) henüz bağlanmadı: o uçlar "bağlı değil" döner, kartlar "rapor yok" yazar.
import { jfOzel, jfYol } from "./jfozel.mjs";
import { panoIsle as onurPano, PANO_YOLLARI } from "./lib/pano.mjs";
import { jkTazele, KOPRU } from "./kopru.mjs";
import { siraPanoYaz } from "./sira.mjs";
import { anIsle } from "./lib/canli_an.mjs";
import { acilisIsle, acilisOzet } from "./lib/acilis.mjs";
import { MAGAZA } from "./lib/surum_bilgi.mjs";
// Jetfold mağaza paketleri (Knock Shot'ın derleme tablosu yerine): Android kod N → 1.0.(N−2); iPhone 16 = 1.0.4, 19 = 1.0.5
MAGAZA.android = [[2, 5, "kapalı test"], ...Array.from({ length: 10 }, (_, i) => [i + 6, i + 6, "1.0." + (i + 4)])];
MAGAZA.ios = [[1, 15, "1.0.3 ve öncesi"], [16, 16, "1.0.4"], [17, 18, "TestFlight"], [19, 19, "1.0.5"]];
import { SEMA_ONUR } from "./sema_onur.mjs";
import { EKRAN } from "./lib/ekran.mjs";
// Jetfold'un reklam sayaçları: geçiş ve ödüllü ilk günden (8 Ara) beri; bant gösterimi ve yükleme denemesi OTA 1.0.73'ten beri
EKRAN.olcumBas = { gecis: "2026-12-08", odullu: "2026-12-08", bant: "2026-12-27", yukleme: "2026-12-27" };      // 1.0.73 ile başladı

export const JFP_ON = "/api/jfp/";
export const JFP = { semaSurum: 4, bolumSayisi: 2000, kurulumHedefTl: 80 };
import * as disGelir from "./dis/pano-gelir.mjs";
import * as disPlay from "./dis/pano-play.mjs";
import * as disMeta from "./dis/pano-meta.mjs";
import * as disGads from "./dis/pano-googleads.mjs";
import * as disGadsKur from "./dis/pano-googleads-kurulum.mjs";
import * as disTiktok from "./dis/pano-tiktok.mjs";
import * as disKaynak from "./dis/pano-kaynak.mjs";
import * as disKarne from "./dis/pano-karne.mjs";
import * as disGeri from "./dis/pano-geri-donus.mjs";      // 27 Ara 2026: Onur'un "Geri dönüşler + ROAS" ekranı
import { GK } from "./lib/gads_kurulum.mjs";
// Google Ads harcaması Jetfold'da elle aktarılıyor (hesap betiği bağlanana kadar): veri "bayat" sayılıp düşmesin, kapsam aktarımın son gününe kadar
GK.tazeSaat = 24 * 365;
// Onur'un dış kaynak uçları (functions/_jk/dis, uyarla.py ile kopyalanır). Kendi yetki denetimleri var; veritabanı = JFPANO.
const DIS = { "/api/pano-gelir": disGelir, "/api/pano-play": disPlay, "/api/pano-meta": disMeta, "/api/pano-googleads": disGads, "/api/pano-googleads-kurulum": disGadsKur,
  "/api/pano-tiktok": disTiktok, "/api/pano-kaynak": disKaynak, "/api/pano-karne": disKarne, "/api/pano-geri-donus": disGeri };
// Jetfold'un GİZLİ OLMAYAN kaynak ayarları (Cloudflare'de aynı adla değişken girilirse o geçerli). Gizli anahtarlar yalnız Cloudflare'de durur.
export const JF_DIS_AYAR = {
  ADMOB_YAYINCI: "pub-7883300633623925",      // Onur'un AdMob hesabı (Jetfold orada)
  ADMOB_UYGULAMALAR: "ca-app-pub-7883300633623925~8548343231,ca-app-pub-7883300633623925~4688989273",      // Jetfold iOS, Jetfold Android
  ASC_UYGULAMA_SKU: "jetfold-ios",
  ASC_SATICI: "95205607",      // Tealbird ekibinin satıcı numarası (Knock Shot panosuyla aynı ekip)
  PLAY_PAKET: "com.tealbirdgames.jetfold"
};
const esit = (a, b) => { a = String(a || ""); b = String(b || ""); if (a.length !== b.length || !a.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; };
const yanit = (durum, govde) => ({ durum, govde });

let semaHazir = 0;
async function semaKur(hedef) {
  if (semaHazir === JFP.semaSurum) return;
  await hedef.prepare("CREATE TABLE IF NOT EXISTS jk_durum (ad TEXT PRIMARY KEY, deger INTEGER NOT NULL) WITHOUT ROWID").run();
  const r = await hedef.prepare("SELECT deger FROM jk_durum WHERE ad = 'sema'").first();
  if (!r || r.deger !== JFP.semaSurum) {
    for (let i = 0; i < SEMA_ONUR.length; i += 40) await hedef.batch(SEMA_ONUR.slice(i, i + 40).map((s) => hedef.prepare(s)));
    // 21 Ara 2026 (şema 3): köprü aynı anda gelen isteklerde satırları 2-3 kez işlemişti (reklam, satın alma, oyun günü sayaçları şişti).
    // Toplanan sayaçlar silinir, köprü baştan (jf_ev rowid 0) sırayla yeniden işler; saklanan ekran sonuçları ve gün özetleri yeniden hesaplanır.
    if (r && r.deger < 4) await hedef.batch([      // şema 4 (26 Ara 2026): yeni olaylar da köprüden geçiyor, sayaçlar bir kez baştan kurulur
      "DELETE FROM reklam_gelir", "DELETE FROM reklam_sayac", "DELETE FROM satin_sayac", "DELETE FROM oynama_oyuncu", "DELETE FROM skor", "DELETE FROM skor_bolum",
      "DELETE FROM pano_sonuc", "DELETE FROM pano_gun_ozet", "UPDATE jk_durum SET deger = 0 WHERE ad IN ('son', 'zaman')"].map((s) => hedef.prepare(s + (s.startsWith("UPDATE") ? " AND" : " WHERE") + " EXISTS (SELECT 1 FROM jk_durum WHERE ad = 'sema' AND deger < 4)")).concat(hedef.prepare("UPDATE jk_durum SET deger = 4 WHERE ad = 'sema' AND deger < 4")));      // tek işlem: aynı anda iki istek gelirse ikincisi boşa düşer
    await hedef.prepare("INSERT INTO jk_durum (ad, deger) VALUES ('sema', ?) ON CONFLICT(ad) DO UPDATE SET deger = excluded.deger").bind(JFP.semaSurum).run();
  }
  semaHazir = JFP.semaSurum;
}

// 26 Ara 2026: köprü yalnız pano açılınca çalışıyordu (21-26 Ara arası kimse açmayınca 23.848 satır bekledi). Artık oyundan ölçüm geldikçe arkada da yürür: en sık dakikada bir, küçük parça.
// Mağaza ve AdMob raporları da yalnız pano açılınca çekiliyordu (son çekim 21 Ara): altı saatte bir, her seferinde tek kaynak, köprüden ayrı istekte (istek başına dış çağrı sınırı).
// Kaynağın durumu jk_durum'da kalır: dis_<ad> = son deneme (ms), diseksik_<ad> = eksik ayar sayısı (0 = anahtarlar girili). Ayar adı ya da değeri yazılmaz.
// 27 Ara 2026 15:13 (Cem: "Onur başlıyor durdurabilirsin"): gelir ve reklam harcaması raporlarını artık YALNIZ Onur'un panosu çeker ve aynı veritabanına (jetfold-pano) yazar.
// true iken bu site hiçbir dış rapor çekmez (ne arkada, ne pano açılınca); uçlar yalnız veritabanındakini okur, çünkü anahtarlar uçlara verilmez. Geri almak: false.
export const RAPOR_ONURDA = true;
const DIS_SIRA = [["gelir", "/api/pano-gelir", ""], ["playgelir", "/api/pano-play", "?bolum=gelir"], ["playsistem", "/api/pano-play", "?bolum=sistem"], ["kaynak", "/api/pano-kaynak", ""]], DIS_ARA = 6 * 3600e3;
export async function jkDis(hedef, env, simdi = Date.now()) {
  if (RAPOR_ONURDA) return null;
  const pano = String((env && env.PANO_ANAHTAR) || ""); if (!hedef || pano.length < 24) return null;
  const son = new Map(((await hedef.prepare("SELECT ad, deger FROM jk_durum WHERE ad LIKE 'dis_%'").all()).results || []).map((r) => [r.ad, r.deger]));
  const d = DIS_SIRA.find(([ad]) => simdi - (son.get("dis_" + ad) || 0) >= DIS_ARA); if (!d) return null;
  const [ad, yol, ek] = d, eski = son.get("dis_" + ad);
  const kap = eski === undefined ? await hedef.prepare("INSERT OR IGNORE INTO jk_durum (ad, deger) VALUES (?, ?)").bind("dis_" + ad, simdi).run() : await hedef.prepare("UPDATE jk_durum SET deger = ? WHERE ad = ? AND deger = ?").bind(simdi, "dis_" + ad, eski).run();
  if (!kap.meta || !kap.meta.changes) return null;      // başka bir istek aldı
  await kaynakTahmin(hedef);
  const ortam = { ...JF_DIS_AYAR, ...env, VERITABANI: hedef, PANO_ANAHTAR: pano, YONETICI_ANAHTAR: "" };
  for (const k of Object.keys(JF_DIS_AYAR)) if (!String(env[k] || "").trim()) ortam[k] = JF_DIS_AYAR[k];
  const y = await DIS[yol].onRequest({ request: new Request("https://tealbirdgames.com" + yol + ek, { headers: { "x-pano-anahtar": pano } }), env: ortam });
  const g = await y.json().catch(() => ({})), yaz = (a, n) => hedef.prepare("INSERT INTO jk_durum (ad, deger) VALUES (?, ?) ON CONFLICT(ad) DO UPDATE SET deger = excluded.deger").bind(a, n).run();
  if (ad === "gelir") for (const k of ["admob", "asc"]) if (g[k]) await yaz("diseksik_" + k, g[k].bagli === false ? (g[k].eksik || [1]).length : 0);
  return { ad, durum: y.status };
}

// 27 Ara 2026 (Cem: "retention / ROAS doğru veri çekmiyor"): kaynağını bildirmeyen Android oyuncusu, kayıt günü (ya da bir gün önce) ülkesinde Jetfold reklamı harcama yaptıysa
//   'google-tahmin' olur. Kaynak ölçümü 27 Aralık'ta başladı; o gün kaynağı bilinen 67 oyuncunun 65'i Google Ads'ti. Gerçek kaynak gelirse kopru.mjs üstüne yazar.
export const TAHMIN_SQL = "UPDATE pano_huni_cihaz SET kaynak = 'google-tahmin' WHERE kaynak = 'bilinmiyor' AND platform = 'android' AND gun >= '2026-12-22' AND EXISTS (SELECT 1 FROM oyuncu_ulke u"
  + " JOIN json_each('{\"TR\":\"Türkiye\",\"US\":\"ABD\",\"IN\":\"Hindistan\",\"MX\":\"Meksika\",\"PH\":\"Filipinler\",\"SA\":\"Arabistan\"}') m ON m.key = u.ulke"
  + " JOIN pano_googleads_kurulum g ON g.donusum = '' AND g.maliyet_micro > 0 AND instr(g.ad, m.value) > 0 AND g.gun IN (pano_huni_cihaz.gun, date(pano_huni_cihaz.gun, '-1 day')) WHERE u.id = pano_huni_cihaz.id)";
export async function kaynakTahmin(hedef) { try { return await hedef.prepare(TAHMIN_SQL).run(); } catch (e) { return null; } }

// Kaynak tahmini eskiden rapor çekimiyle birlikte çalışıyordu; çekim durunca saatte bir kendi başına
async function tahminSaatlik(hedef, simdi) {
  const d = await hedef.prepare("SELECT deger FROM jk_durum WHERE ad = 'tahmin'").first(); if (d && simdi - d.deger < 3600e3) return;
  await hedef.prepare("INSERT INTO jk_durum (ad, deger) VALUES ('tahmin', ?) ON CONFLICT(ad) DO UPDATE SET deger = excluded.deger").bind(simdi).run(); await kaynakTahmin(hedef);
}

let arkaSon = 0;
export async function jkArka(kaynak, hedef, env, simdi = Date.now()) {
  if (!kaynak || !hedef || simdi - arkaSon < 10000) return null; arkaSon = simdi;
  await semaKur(hedef);
  const dis = await jkDis(hedef, env, simdi).catch(() => null); if (dis) return { dis };
  const r = await jkTazele(kaynak, hedef, simdi, { ...KOPRU, parti: 1000, enCokParti: 1 });
  if (r && !r.atlandi) await siraPanoYaz(kaynak, hedef).catch(() => 0);      // 27 Ara 2026: oyuncunun yazdığı pilot adı
  if (RAPOR_ONURDA) await tahminSaatlik(hedef, simdi).catch(() => 0);
  return r;
}

// 26 Ara 2026 (Cem: "Knock Shot'ta ne çekiliyorsa bizde de aynısı"): Onur'un "şu an oyunda" işareti + telefon adı (/api/an) ve kimliksiz ilk açılış sayacı (/api/acilis), Jetfold adresleriyle.
export async function jfAn(govde, ua, hedef, simdi = Date.now()) { if (!hedef) return { durum: 503 }; await semaKur(hedef); return anIsle({ yontem: "POST", govde, ua }, hedef, simdi); }
export async function jfAcilis(govde, ulke, hedef, simdi = Date.now()) { if (!hedef) return { durum: 503 }; await semaKur(hedef); return acilisIsle({ yontem: "POST", govde, ulke }, hedef, simdi); }
// oyuncu istatistiği kapatınca pano kopyası da silinir (26 Ara'ya kadar yalnız oyun veritabanından siliniyordu)
const SIL_ID = ["skor", "sira_kod", "oyuncu_ulke", "pano_huni_cihaz", "reklam_paket", "oyuncu_telefon", "oynama_oyuncu", "oynama", "reklam_sayac", "reklam_gelir", "satin_sayac", "canli_an", "jk_ad", "ad_gecmis", "yedek", "jk_satin_tutar", "satin_dogrulama"];
export async function jfSil(u, hedef) { if (!hedef) return; await semaKur(hedef); for (const t of SIL_ID) try { await hedef.prepare("DELETE FROM " + t + " WHERE id = ?").bind(u).run(); } catch (e) { if (!/no such table/i.test(String(e && e.message))) throw e; } }

// istek: { yontem, yol: "/api/jfp/pano-ekran", sorgu, baslik }  ·  kaynak: oyunun D1'i  ·  hedef: JFPANO  ·  ayar: { panoAnahtar, guncel }
export async function jfpIsle(istek, kaynak, hedef, ayar, simdi = Date.now()) {
  const ic = "/api/" + String(istek.yol || "").slice(JFP_ON.length).replace(/\/+$/, "");
  const pano = String(ayar.panoAnahtar || "");
  if (pano.length < 24) return yanit(503, { ok: false, hata: "kapali", mesaj: "Pano kapalı: PANO_ANAHTAR tanımlı değil." });
  if (!esit((istek.baslik || {})["x-pano-anahtar"], pano)) return yanit(401, { ok: false, hata: "yetki", mesaj: "Anahtar geçersiz." });
  if (ic === "/api/jf-ozel") {      // 21 Ara 2026: Pul Marketi sekmeleri + grafik kalitesi (yalnız okur, jf_ev'den)
    if (!kaynak) return yanit(503, { ok: false, hata: "depo", mesaj: "Oyun veritabanı bağlı değil." });
    try { const s = istek.sorgu || {}; if (s.b !== "yol") return yanit(200, await jfOzel(kaynak, s, simdi));
      const y = await jfYol(kaynak, s, simdi); let islenen = null; try { const r = hedef && (await hedef.prepare("SELECT deger FROM jk_durum WHERE ad = 'son'").first()); islenen = r ? r.deger : null; } catch { /* köprü henüz kurulmadı */ }
      const acilis = hedef ? await acilisOzet(hedef, y.bas, y.bit) : null;      // kimliksiz ilk açılış sayacı (Avrupa hariç)
      return yanit(200, { ...y, islenen, acilis }); } catch (e) { return yanit(500, { ok: false, hata: "sorgu", mesaj: String((e && e.message) || e).slice(0, 160) }); }
  }
  if (DIS[ic]) {      // dış kaynak: Onur'un ucu, kendi Response'unu döndürür
    if (!hedef || !ayar.istek || !ayar.env) return yanit(503, { ok: false, hata: "depo", mesaj: "Pano veritabanı (JFPANO) bağlı değil." });
    await semaKur(hedef);
    const ortam = { ...JF_DIS_AYAR, ...(RAPOR_ONURDA ? {} : ayar.env), VERITABANI: hedef, PANO_ANAHTAR: pano, YONETICI_ANAHTAR: "" };
    if (!RAPOR_ONURDA) for (const k of Object.keys(JF_DIS_AYAR)) if (!String(ayar.env[k] || "").trim()) ortam[k] = JF_DIS_AYAR[k];
    return { yanit: await DIS[ic].onRequest({ request: ayar.istek, env: ortam }) };
  }
  if (!PANO_YOLLARI.includes(ic)) return yanit(404, { ok: false, hata: "yol", mesaj: "Uç yok." });
  if (!hedef) return yanit(503, { ok: false, hata: "depo", mesaj: "Pano veritabanı (JFPANO) bağlı değil." });
  await semaKur(hedef);
  let tazele = null;
  try { tazele = await jkTazele(kaynak, hedef, simdi); if (!tazele.atlandi) await siraPanoYaz(kaynak, hedef).catch(() => 0); } catch (e) { tazele = { hata: String((e && e.message) || e).slice(0, 120) }; }
  const g = ayar.guncel ? [String(ayar.guncel)] : [];
  const o = await onurPano({ yontem: istek.yontem, yol: ic, sorgu: istek.sorgu || {}, baslik: istek.baslik || {} }, hedef,
    { panoAnahtar: pano, yoneticiAnahtar: "", bolumSayisi: JFP.bolumSayisi, hedef: JFP.kurulumHedefTl, saklamaGun: 180,
      paket: async () => ({ guncelEtiketler: g, canli: g, denetim: g.length ? "tamam" : "yok", uyari: g.length ? "" : "Canlı içerik sürümü okunamadı." }) }, simdi);
  if (o && o.govde && typeof o.govde === "object" && !Array.isArray(o.govde) && tazele && (tazele.hata || (istek.sorgu || {}).kopru === "1")) o.govde = { ...o.govde, kopru: tazele };
  return o;
}
