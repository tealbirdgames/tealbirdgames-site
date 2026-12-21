// KNOCK SHOT — PANO D1 1 (27.11.2026): pano istatistik sonuçlarını D1'de SAKLAR (bütün çalışma örnekleri aynı sonucu görür).
//
// NEDEN: pano her açılışta / öne gelişte / "Yenile"de bütün kartları yeniden hesaplıyordu. Çalışma örneği (isolate) belleği kısa ömürlü ve
//   örnekler arasında paylaşılmadığı için günde 90–140 tam hesap oluyordu (~4M satır okuma; D1 ücretsiz sınırı günde 5M).
// KURAL:
//   - Olağan istek (açılış, sekmeye dönüş): saklanan sonuç 30 dakikadan YENİYSE o döner (1 satır okuma). Daha eskiyse yeniden hesaplanır ve saklanır.
//   - "Yenile" (sorguda taze=1): yeniden hesaplanır; AMA aynı kartın sonucu 2 dakikadan yeniyse hesaplanmaz, saklanan döner ("korundu").
//   - PANO KART YENİLE 1 (28.11): kart başındaki "Yenile" (taze=kart): o kartın sonucu yeniden hesaplanır; yalnız 5 saniyeden yeniyse saklanan döner.
//   - Her yanıtta "hesaplandi" (ms) ve "kaynak" ("saklanan" | "yeni") vardır; pano bunu kartta "şu saatte hesaplandı" diye yazar.
// GİZLİLİK: tablo yalnız sunucunun kendi veritabanındadır (paylaşılan önbellek değil). Anahtar adında pano anahtarının KENDİSİ yoktur,
//   yalnız kısa karması vardır (anahtar değişince eski sonuçlar kullanılmaz: içlerindeki opak "k"lar eski anahtarla şifreli).
// TABLO: sema/pano_d1.sql (kod ilk istekte kendisi de kurar). Kurulamazsa (ör. salt okunur veritabanı) pano eskisi gibi her seferinde hesaplar.
// ESKİ SATIRLAR: yazarken seyrek (olasılıkla) 3 günden eski satırlar silinir; tablo küçük kalır (gün başına birkaç düzine anahtar).

import { paketle, coz, SIKISTIR } from "./sikistir.mjs";      // PANO KAPANIS 1
export const SAKLA = {
  tazeSn: 1800,             // 30 dakika: olağan istek bu süreden yeni sonucu okur
  korumaSn: 120,            // 2 dakika: "Yenile" bu süreden yeni sonucu yeniden hesaplamaz
  kartKorumaSn: 5,          // 5 saniye: kart "Yenile"si (taze=kart) bu süreden yeni sonucu yeniden hesaplamaz
  enCokBayt: 1500000,       // bundan büyük sonuç saklanmaz (D1 satır sınırı 2 MB)
  temizleOlasilik: 0.05,    // yazmaların ~%5'inde eski satırlar silinir
  temizleGun: 3
};
export const SEMA_SAKLA = ["CREATE TABLE IF NOT EXISTS pano_sonuc (anahtar TEXT PRIMARY KEY, zaman INTEGER NOT NULL, govde TEXT NOT NULL) WITHOUT ROWID"];
export const SAKLA_OKU_SQL = "SELECT zaman, govde FROM pano_sonuc WHERE anahtar = ?";
export const SAKLA_YAZ_SQL = "INSERT INTO pano_sonuc (anahtar, zaman, govde) VALUES (?, ?, ?) ON CONFLICT(anahtar) DO UPDATE SET zaman = excluded.zaman, govde = excluded.govde";
export const SAKLA_TEMIZLE_SQL = "DELETE FROM pano_sonuc WHERE zaman < ?";

const kurulu = new WeakSet(), kurulamadi = new WeakSet();
async function hazir(db) {
  if (kurulu.has(db)) return true; if (kurulamadi.has(db)) return false;
  try { await db.batch(SEMA_SAKLA.map((s) => db.prepare(s))); kurulu.add(db); return true; }
  catch (e) { kurulamadi.add(db); return false; }
}

// pano anahtarının kısa karması (anahtar adına girer; anahtarın kendisi veritabanına yazılmaz)
const karmalar = new Map();
export async function anahtarKarma(gizli) {
  let k = karmalar.get(gizli); if (k) return k;
  const o = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("knockshot-pano-sonuc-1:" + gizli)));
  k = [...o.slice(0, 6)].map((x) => x.toString(16).padStart(2, "0")).join("");
  if (karmalar.size > 4) karmalar.clear(); karmalar.set(gizli, k); return k;
}

// Saklanan değer ya da yeni hesap. uret() → { durum, govde }; yalnız durum 200 saklanır.
// taze: false (olağan) | true (üst "Yenile") | "kart" (kart başındaki "Yenile")
// → { durum, govde, zaman, kaynak: "saklanan" | "yeni", korundu }
export async function sakli(db, anahtar, simdi, taze, uret, S = SAKLA) {
  let v = null;
  if (db && (await hazir(db))) { try { v = await db.prepare(SAKLA_OKU_SQL).bind(anahtar).first(); } catch (e) { v = null; } }
  const yas = v ? simdi - Number(v.zaman) : -1;
  // PANO D1 AZALT 1: koruma (%80) etkinse yeni hesap YOK: saklanan son sonuç (yaşı ne olursa olsun) döner; hiç yoksa 503 "koruma".
  if (S.koruma) {
    if (v) { try { return { durum: 200, govde: await coz(v.govde), zaman: Number(v.zaman), kaynak: "saklanan", korundu: true, koruma: true }; } catch (e) { /* bozuk satır */ } }
    return { durum: 503, govde: { ok: false, hata: "koruma", mesaj: "Veritabanı günlük sınıra yakın: bu sayı için saklanan sonuç yok, yeni hesap 03:00'ten sonra yapılır." }, zaman: simdi, kaynak: "koruma", korundu: false };
  }
  if (v && yas >= 0) {
    const sinir = (taze === "kart" ? Math.min(S.kartKorumaSn ?? SAKLA.kartKorumaSn, S.korumaSn) : taze ? S.korumaSn : S.tazeSn) * 1000;
    if (yas < sinir) { try { return { durum: 200, govde: await coz(v.govde), zaman: Number(v.zaman), kaynak: "saklanan", korundu: !!taze }; } catch (e) { /* bozuk satır: yeniden hesapla */ } }
  }
  const o = await uret();
  if (o.durum === 200 && db && kurulu.has(db)) {
    const metin = await paketle(JSON.stringify(o.govde)).catch(() => "x".repeat(SIKISTIR.enCok + 1));
    if (metin.length <= Math.max(S.enCokBayt, 0)) {
      try {
        await db.prepare(SAKLA_YAZ_SQL).bind(anahtar, simdi, metin).run();
        if (Math.random() < S.temizleOlasilik) await db.prepare(SAKLA_TEMIZLE_SQL).bind(simdi - S.temizleGun * 86400000).run();
      } catch (e) { /* saklanamadı: yanıt yine döner */ }
    }
  }
  return { ...o, zaman: simdi, kaynak: "yeni", korundu: false };
}

// aynı hesapta çıkan ikinci bir sonucu da sakla (ör. gün özeti hesaplanırken günün oyuncu listesi). Hata atmaz.
export async function sakliYaz(db, anahtar, simdi, govde, S = SAKLA) {
  if (!db || !(await hazir(db))) return false;
  let metin; try { metin = await paketle(JSON.stringify(govde)); } catch (e) { return false; } if (metin.length > S.enCokBayt) return false;
  try { await db.prepare(SAKLA_YAZ_SQL).bind(anahtar, simdi, metin).run(); return true; } catch (e) { return false; }
}

// pano yanıtına "ne zaman hesaplandı" alanlarını ekler
export function damgala(o, S = SAKLA) {
  if (o.durum !== 200 || !o.govde || typeof o.govde !== "object") return { durum: o.durum, govde: o.govde };
  return { durum: 200, govde: { ...o.govde, hesaplandi: o.zaman, kaynak: o.kaynak, korundu: !!o.korundu, sonrakiHesap: o.zaman + S.tazeSn * 1000, korumaSn: S.korumaSn } };
}
