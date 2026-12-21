// KNOCK SHOT — PANO: oynama kayıtlarının gün aralığı sorgusu (PANO D1 AZALT 1'de lib/pano.mjs'ten taşındı; pano.mjs aynı adlarla yeniden dışa verir).
import { OYNAMA } from "./oynama.mjs";
const gunKaydir = (g, n) => { const p = g.split("-"); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]) + n * 86400000).toISOString().slice(0, 10); };
export const SUTUN = "json_extract(j.value, '$[0]') AS sira, json_extract(j.value, '$[1]') AS gun, json_extract(j.value, '$[2]') AS bolum, json_extract(j.value, '$[3]') AS mod, json_extract(j.value, '$[4]') AS sonuc, json_extract(j.value, '$[5]') AS kalan, json_extract(j.value, '$[6]') AS yildiz, json_extract(j.value, '$[9]') AS surum";
// [lo, hi] günlerinin kayıtları (iki depo biçimi birlikte). Parametreler: aralikBag(lo, hi)
export const ARALIK_SQL = "SELECT p.id AS id, " + SUTUN + " FROM oynama_paket p INDEXED BY oynama_paket_gun CROSS JOIN json_each(p.veri) j WHERE p.gun >= ? AND p.gun <= ? AND json_extract(j.value, '$[1]') BETWEEN ? AND ?"
  + " UNION ALL SELECT id, sira, gun, bolum, mod, sonuc, kalan, yildiz, surum FROM oynama INDEXED BY oynama_gun_sira WHERE gun >= ? AND gun <= ?";
export const aralikBag = (lo, hi) => [lo, gunKaydir(hi, OYNAMA.gunGeri + OYNAMA.gunIleri), lo, hi, lo, hi];
