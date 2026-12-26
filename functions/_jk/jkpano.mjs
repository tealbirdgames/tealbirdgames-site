// JETFOLD PANO (19 Ara 2026): Onur'un Knock Shot panosu (functions/_jk/lib, DEĞİŞTİRİLMEDEN kopyalandı) Jetfold verisiyle.
// Ön yüz /pano/jetfold/ (uyarla.py ile Onur'un genel.js'inden), uçlar /api/jfp/pano-*  →  Onur'un panoIsle'si, AYRI D1 (bağlama JFPANO).
// Her istekte (en sık dakikada bir) kopru.mjs oyunun ham kaydından (DB > jf_ev) yeni satırları JFPANO'ya çevirir. Yetki: x-pano-anahtar = PANO_ANAHTAR.
// Dış kaynaklar (AdMob, App Store, Google Play, Meta, Google Ads, Apple Ads, TikTok) henüz bağlanmadı: o uçlar "bağlı değil" döner, kartlar "rapor yok" yazar.
import { jfOzel, jfYol } from "./jfozel.mjs";
import { panoIsle as onurPano, PANO_YOLLARI } from "./lib/pano.mjs";
import { jkTazele, KOPRU } from "./kopru.mjs";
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
// Onur'un dış kaynak uçları (functions/_jk/dis, uyarla.py ile kopyalanır). Kendi yetki denetimleri var; veritabanı = JFPANO.
const DIS = { "/api/pano-gelir": disGelir, "/api/pano-play": disPlay, "/api/pano-meta": disMeta, "/api/pano-googleads": disGads, "/api/pano-googleads-kurulum": disGadsKur,
  "/api/pano-tiktok": disTiktok, "/api/pano-kaynak": disKaynak, "/api/pano-karne": disKarne };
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

// 26 Ara 2026: köprü yalnız pano açılınca çalışıyordu (21-26 Ara arası kimse açmayınca 23.848 satır bekledi). Artık oyundan ölçüm geldikçe arkada da yürür: en sık 5 dakikada bir, küçük parça.
let arkaSon = 0, arkaBirikme = true;
export async function jkArka(kaynak, hedef, simdi = Date.now()) {
  if (!kaynak || !hedef || simdi - arkaSon < 20000) return null; arkaSon = simdi;
  await semaKur(hedef);
  const r = await jkTazele(kaynak, hedef, simdi, { ...KOPRU, parti: 1000, enCokParti: 1, araSn: arkaBirikme ? 60 : 300 });
  if (r && !r.atlandi) arkaBirikme = r.islenen >= 1000; return r;
}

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
      return yanit(200, { ...y, islenen }); } catch (e) { return yanit(500, { ok: false, hata: "sorgu", mesaj: String((e && e.message) || e).slice(0, 160) }); }
  }
  if (DIS[ic]) {      // dış kaynak: Onur'un ucu, kendi Response'unu döndürür
    if (!hedef || !ayar.istek || !ayar.env) return yanit(503, { ok: false, hata: "depo", mesaj: "Pano veritabanı (JFPANO) bağlı değil." });
    await semaKur(hedef);
    const ortam = { ...JF_DIS_AYAR, ...ayar.env, VERITABANI: hedef, PANO_ANAHTAR: pano, YONETICI_ANAHTAR: "" };
    for (const k of Object.keys(JF_DIS_AYAR)) if (!String(ayar.env[k] || "").trim()) ortam[k] = JF_DIS_AYAR[k];
    return { yanit: await DIS[ic].onRequest({ request: ayar.istek, env: ortam }) };
  }
  if (!PANO_YOLLARI.includes(ic)) return yanit(404, { ok: false, hata: "yol", mesaj: "Uç yok." });
  if (!hedef) return yanit(503, { ok: false, hata: "depo", mesaj: "Pano veritabanı (JFPANO) bağlı değil." });
  await semaKur(hedef);
  let tazele = null;
  try { tazele = await jkTazele(kaynak, hedef, simdi); } catch (e) { tazele = { hata: String((e && e.message) || e).slice(0, 120) }; }
  const g = ayar.guncel ? [String(ayar.guncel)] : [];
  const o = await onurPano({ yontem: istek.yontem, yol: ic, sorgu: istek.sorgu || {}, baslik: istek.baslik || {} }, hedef,
    { panoAnahtar: pano, yoneticiAnahtar: "", bolumSayisi: JFP.bolumSayisi, hedef: JFP.kurulumHedefTl, saklamaGun: 180,
      paket: async () => ({ guncelEtiketler: g, canli: g, denetim: g.length ? "tamam" : "yok", uyari: g.length ? "" : "Canlı içerik sürümü okunamadı." }) }, simdi);
  if (o && o.govde && typeof o.govde === "object" && !Array.isArray(o.govde) && tazele && (tazele.hata || (istek.sorgu || {}).kopru === "1")) o.govde = { ...o.govde, kopru: tazele };
  return o;
}
