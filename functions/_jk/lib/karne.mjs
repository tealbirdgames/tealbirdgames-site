// PANO REKLAM KARNESİ 1 — Gelir sekmesinin üstündeki "Reklam karnesi"nin sunucu tarafı.
// (1) ELLE KAYIT: API'si bağlı olmayan reklam platformlarının (şimdilik Apple Ads ve TikTok) harcaması ekrandan okunup buraya yazılır.
//     Bir kayıt = bir tarih aralığı + platform + ülke(ler) + harcama (kendi para biriminde) + kurulum (bilinmiyorsa boş) + tıklama.
//     Kur dönüşümü YOK. Kayıt gün sayısına eşit bölünür; karne seçili aralığa düşen günleri sayar (kısmi örtüşmede "gün oranıyla" yazar).
// (2) APPLE ADS: lib/appleads.mjs'in yazdığı günlük kampanya satırları + kampanya ülkeleri (reklam_kampanya). API bağlıyken karne
//     o günler için elle Apple kaydını SAYMAZ (çift sayım olmasın).
// Okuma ucu yalnız SELECT yapar; tablo yoksa boş döner. Yazma yalnız yönetici anahtarıyla (functions/api/pano-karne.js).
import { reklamAyar } from "./appleads.mjs";

export const KARNE = { platformlar: ["apple", "tiktok", "meta", "google"], enCokGun: 93, enCokKayit: 50, enCokUlke: 40, enCokGovde: 40000, listeEnCok: 500 };
export const KARNE_SEMA = [
  "CREATE TABLE IF NOT EXISTS pano_reklam_elle (id INTEGER PRIMARY KEY AUTOINCREMENT, platform TEXT NOT NULL CHECK (platform IN ('apple','tiktok','meta','google')), bas TEXT NOT NULL, bit TEXT NOT NULL, ulke TEXT NOT NULL DEFAULT '', ulke_tiklama TEXT NOT NULL DEFAULT '', kampanya TEXT NOT NULL DEFAULT '', harcama REAL NOT NULL CHECK (harcama >= 0), para TEXT NOT NULL, kurulum INTEGER CHECK (kurulum IS NULL OR kurulum >= 0), tiklama INTEGER CHECK (tiklama IS NULL OR tiklama >= 0), durum TEXT NOT NULL DEFAULT '' CHECK (durum IN ('','acik','durdu')), notu TEXT NOT NULL DEFAULT '', zaman INTEGER NOT NULL, CHECK (bas <= bit))",
  "CREATE INDEX IF NOT EXISTS pano_reklam_elle_aralik ON pano_reklam_elle (bit, bas)"
];

const GUN = 86400000;
const gunMu = (g) => typeof g === "string" && /^\d{4}-\d{2}-\d{2}$/.test(g) && Number.isFinite(Date.parse(g + "T12:00:00Z")) && new Date(Date.parse(g + "T12:00:00Z")).toISOString().slice(0, 10) === g;
const gunFark = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / GUN);
// ülke kodu: ISO 3166 iki harf; "UK" → GB, "AB" → EU (Avrupa grubu). Boş = ülke bilinmiyor.
export const ulkeKodu = (x) => { const k = String(x ?? "").trim().toUpperCase(); return k === "UK" ? "GB" : k === "AB" ? "EU" : k; };
const tamSayi = (v) => (v === null || v === undefined || v === "" ? null : Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 1e9 ? Number(v) : NaN);
const metin = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);

/* gelen JSON → { kayit } | { hata } (mesaj Türkçe, değer yansıtılmaz) */
export function karneKayitDogrula(g) {
  if (!g || typeof g !== "object" || Array.isArray(g)) return { hata: "Kayıt bir nesne olmalı." };
  const platform = String(g.platform ?? "").trim().toLowerCase();
  if (!KARNE.platformlar.includes(platform)) return { hata: "platform: apple | tiktok | meta | google." };
  const bas = String(g.bas ?? g.baslangic ?? ""), bit = String(g.bit ?? g.bitis ?? g.bas ?? g.baslangic ?? "");
  if (!gunMu(bas) || !gunMu(bit) || bas > bit) return { hata: "bas/bit: YYYY-AA-GG ve bas ≤ bit olmalı." };
  if (gunFark(bas, bit) + 1 > KARNE.enCokGun) return { hata: "Bir kayıt en çok " + KARNE.enCokGun + " günü kapsar." };
  const ulkeler = (Array.isArray(g.ulke) ? g.ulke : String(g.ulke ?? "").split(/[\s,;+]+/)).map(ulkeKodu).filter(Boolean);
  if (ulkeler.some((k) => !/^[A-Z]{2}$/.test(k)) || ulkeler.length > KARNE.enCokUlke || new Set(ulkeler).size !== ulkeler.length) return { hata: "ulke: iki harfli kodlar (TR, IN, US, GB…; AB = Avrupa grubu), virgülle." };
  const harcama = Number(g.harcama);
  if (g.harcama === null || g.harcama === "" || !Number.isFinite(harcama) || harcama < 0 || harcama > 1e9) return { hata: "harcama: 0 veya artı sayı." };
  const para = String(g.para ?? "").trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(para)) return { hata: "para: üç harfli kod (TRY, USD, EUR…)." };
  const kurulum = tamSayi(g.kurulum), tiklama = tamSayi(g.tiklama);
  if (Number.isNaN(kurulum)) return { hata: "kurulum: boş (ölçülemiyor) ya da 0 veya artı tam sayı." };
  if (Number.isNaN(tiklama)) return { hata: "tiklama: boş ya da 0 veya artı tam sayı." };
  let ulkeTiklama = "";
  if (g.ulkeTiklama !== undefined && g.ulkeTiklama !== null && g.ulkeTiklama !== "") {
    const u = g.ulkeTiklama;
    if (typeof u !== "object" || Array.isArray(u)) return { hata: "ulkeTiklama: { \"CA\": 488, … } biçiminde olmalı." };
    const o = {};
    for (const [k0, v] of Object.entries(u)) {
      const k = ulkeKodu(k0), n = tamSayi(v);
      if (!ulkeler.includes(k) || n === null || Number.isNaN(n)) return { hata: "ulkeTiklama: anahtarlar ulke listesinde, değerler tam sayı olmalı." };
      o[k] = n;
    }
    if (Object.keys(o).length) ulkeTiklama = JSON.stringify(o);
  }
  const durum = String(g.durum ?? "").trim().toLowerCase();
  if (!["", "acik", "durdu"].includes(durum)) return { hata: "durum: acik | durdu | boş." };
  return { kayit: { platform, bas, bit, ulke: ulkeler.join(","), ulkeTiklama, kampanya: metin(g.kampanya, 120), harcama: Math.round(harcama * 100) / 100, para, kurulum, tiklama, durum, notu: metin(g.not ?? g.notu, 200) } };
}

const satirAc = (r) => ({ id: r.id, platform: r.platform, bas: r.bas, bit: r.bit, ulkeler: r.ulke ? String(r.ulke).split(",") : [], ulkeTiklama: r.ulke_tiklama ? JSON.parse(r.ulke_tiklama) : null,
  kampanya: r.kampanya, harcama: r.harcama, para: r.para, kurulum: r.kurulum ?? null, tiklama: r.tiklama ?? null, durum: r.durum || "", not: r.notu || "", zaman: r.zaman });
const tabloYok = (e) => /no such table/i.test(String(e && e.message));
async function hepsi(db, sql, ...d) { try { return (await db.prepare(sql).bind(...d).all()).results; } catch (e) { if (tabloYok(e)) return null; throw e; } }

/* elle kayıtlar: aralığa değenler (aralik verilmezse son eklenenler) */
export async function karneElleOku(db, aralik) {
  const r = aralik ? await hepsi(db, "SELECT * FROM pano_reklam_elle WHERE bit >= ? AND bas <= ? ORDER BY bas, id LIMIT ?", aralik.baslangic, aralik.bitis, KARNE.listeEnCok)
    : await hepsi(db, "SELECT * FROM pano_reklam_elle ORDER BY bas DESC, id DESC LIMIT ?", KARNE.listeEnCok);
  return r === null ? { tablo: false, kayitlar: [] } : { tablo: true, kayitlar: r.map(satirAc) };
}

/* Apple Ads (API) günlük kampanya satırları + ülke/durum; bağlı değilse yalnız durum */
export async function karneAppleOku(db, env, aralik) {
  const a = reklamAyar(env);
  if (!a.bagli) return { bagli: false, eksik: a.eksik };
  const d = await hepsi(db, "SELECT basari, sonuc FROM reklam_durum WHERE ad = 'cek'");
  if (d === null || !d[0] || !d[0].basari) return { bagli: true, veri: false, sonSonuc: d && d[0] ? d[0].sonuc : "" };
  const kapsam = (await hepsi(db, "SELECT MIN(gun) AS ilk FROM appleads_gun")) || [];
  const kamp = (await hepsi(db, "SELECT kampanya, ad, ulkeler, durum FROM reklam_kampanya")) || [];
  const satir = (await hepsi(db, "SELECT gun, kampanya, MAX(ad) AS ad, SUM(harcama) AS harcama, MAX(para) AS para, SUM(dokunma) AS dokunma, SUM(indirme_toplam) AS indirme FROM appleads_gun WHERE gun >= ? AND gun <= ? GROUP BY gun, kampanya ORDER BY gun, kampanya", aralik.baslangic, aralik.bitis)) || [];
  const sonGun = new Date(d[0].basari).toISOString().slice(0, 10);
  return { bagli: true, veri: true, sonCekim: new Date(d[0].basari).toISOString(), kapsam: kapsam[0] && kapsam[0].ilk ? { bas: kapsam[0].ilk, bit: sonGun } : null,
    kampanyalar: kamp.map((k) => ({ kampanya: k.kampanya, ad: k.ad, ulkeler: k.ulkeler ? k.ulkeler.split(",") : [], durum: k.durum || "" })),
    satirlar: satir.map((x) => ({ gun: x.gun, kampanya: x.kampanya, ad: x.ad, harcama: Math.round((x.harcama || 0) * 100) / 100, para: x.para || "", dokunma: x.dokunma || 0, indirme: x.indirme || 0 })) };
}

export async function karneEkle(db, kayitlar, simdi) {
  for (const q of KARNE_SEMA) await db.prepare(q).run();
  // tek batch: ya hepsi yazılır ya hiçbiri
  const sonuc = await db.batch(kayitlar.map((k) => db.prepare("INSERT INTO pano_reklam_elle (platform, bas, bit, ulke, ulke_tiklama, kampanya, harcama, para, kurulum, tiklama, durum, notu, zaman) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id")
    .bind(k.platform, k.bas, k.bit, k.ulke, k.ulkeTiklama, k.kampanya, k.harcama, k.para, k.kurulum, k.tiklama, k.durum, k.notu, simdi)));
  return sonuc.map((r) => (r && r.results && r.results[0] ? r.results[0].id : null));
}
export async function karneSil(db, id) {
  try { const r = await db.prepare("DELETE FROM pano_reklam_elle WHERE id = ?").bind(id).run(); return Number((r && r.meta && r.meta.changes) || 0); }
  catch (e) { if (tabloYok(e)) return 0; throw e; }
}
