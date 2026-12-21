// JETFOLD — TELEFON 1 (21.12.2026, Onur): oyuncu kartında telefon modeli.
// Android: tarayıcı bilgisindeki model kodu (SM-A546E …) isteğin başlığından okunur; oyun değişmez. iPhone modelini söylemez → ekran ölçüsünden olası modeller (oyun 13SURUM34+ gönderir).
// Oyuncu başına TEK satır, yalnız değişince yazılır. IP okunmaz.
export const SEMA_TELEFON = "CREATE TABLE IF NOT EXISTS oyuncu_telefon (id TEXT PRIMARY KEY, kod TEXT NOT NULL, os TEXT NOT NULL DEFAULT '', ekran TEXT NOT NULL DEFAULT '', zaman INTEGER NOT NULL) WITHOUT ROWID";
const kurulu = new WeakSet(), bilinen = new Map(), BELLEK = 4000, yokMu = (e) => /no such (table|column)/i.test(String(e && e.message));
/* tarayıcı bilgisi → { kod, os } | null. "Android 14; SM-A546E Build/UP1A…; wv)" */
export function uaTelefon(ua) {
  const s = String(ua || "").slice(0, 400);
  const i = /\((iPhone|iPad|iPod)[^)]*?OS (\d+(?:_\d+)*)/.exec(s); if (i) return { kod: i[1], os: i[2].replace(/_/g, ".") };
  const a = /Android (\d+(?:\.\d+)*);\s*(?:[a-z]{2}[-_][a-zA-Z]{2};\s*)?([^;)]+)/.exec(s); if (!a) return null;
  const kod = a[2].replace(/\s*Build\/.*$/, "").replace(/[^\x20-\x7e]/g, "").trim().slice(0, 40);
  return { kod: !kod || kod === "K" || kod === "wv" ? "Android" : kod, os: a[1] };
}
const S = { S901: "S22", S906: "S22+", S908: "S22 Ultra", S911: "S23", S916: "S23+", S918: "S23 Ultra", S921: "S24", S926: "S24+", S928: "S24 Ultra", S931: "S25", S936: "S25+", S938: "S25 Ultra", S937: "S25 Edge", S711: "S23 FE", S721: "S24 FE", S731: "S25 FE", S990: "S21 FE", G991: "S21", G996: "S21+", G998: "S21 Ultra", G990: "S21 FE", G980: "S20", G981: "S20", G985: "S20+", G986: "S20+", G988: "S20 Ultra", G780: "S20 FE", G781: "S20 FE", G973: "S10", G975: "S10+", G970: "S10e", G960: "S9", G965: "S9+", N970: "Note 10", N975: "Note 10+", N980: "Note 20", N981: "Note 20", N985: "Note 20 Ultra", N986: "Note 20 Ultra", N770: "Note 10 Lite", G770: "S10 Lite" };
const EK = [[/^(CPH|OPPO)/i, "Oppo"], [/^RMX/i, "realme"], [/^(vivo |V2\d{3}|I2\d{3})/i, "vivo"], [/^(Infinix )/i, ""], [/^(TECNO )/i, ""], [/^itel /i, ""], [/^Pixel/i, "Google"], [/^(moto|XT\d)/i, "Motorola"], [/^(Redmi|POCO|Mi |MIX)/i, "Xiaomi"], [/^(M2\d{3}|2\d{3}[0-9A-Z]{4,})/, "Xiaomi"], [/^(Nokia|TA-1)/i, "Nokia"], [/^(LM-|LG)/i, "LG"], [/^(ELE|VOG|MAR|POT|ANE|JNY|LYA|HMA|STK|MED|DUB|AMN|JKM)-/, "Huawei"], [/^(sdk_|Android SDK|emulator)/i, "Sanal telefon"]];
const EKRAN = { "440x956": "iPhone 16 ya da 17 Pro Max", "430x932": "iPhone 14, 15 Pro Max ya da 15, 16 Plus", "420x912": "iPhone Air", "402x874": "iPhone 16 Pro, 17 ya da 17 Pro", "393x852": "iPhone 14, 15 Pro ya da 15, 16", "390x844": "iPhone 12, 13 ya da 14", "428x926": "iPhone 12, 13 Pro Max ya da 14 Plus", "375x812": "iPhone X, XS, 11 Pro ya da mini", "414x896": "iPhone XR, 11 ya da XS, 11 Pro Max", "375x667": "iPhone SE, 7 ya da 8", "414x736": "iPhone 7 ya da 8 Plus", "320x568": "iPhone SE (ilk)" };
/* satır → panoda okunan ad. Emin olunamayan yerde model kodu olduğu gibi yazılır. */
export function telefonAdi(r) {
  if (!r || !r.kod) return null; const k = String(r.kod);
  if (/^iP/.test(k)) return k === "iPhone" && EKRAN[r.ekran] ? EKRAN[r.ekran] : k;
  const m = /^SM-([A-Z])(\d{3})/.exec(k);
  if (m) { const t = S[m[1] + m[2]]; if (t) return "Samsung Galaxy " + t; if (/[AMF]/.test(m[1])) return "Samsung Galaxy " + m[1] + m[2].slice(0, 2); return m[1] === "F" ? "Samsung Galaxy Z" : /[TXP]/.test(m[1]) ? "Samsung tablet (" + k + ")" : "Samsung " + k; }
  for (const [re, ad] of EK) if (re.test(k)) return ad ? (k.toLowerCase().startsWith(ad.toLowerCase()) ? k : ad + " " + k) : k;
  return k;
}
export async function telefonYaz(db, id, ua, ekran, simdi) {
  const t = uaTelefon(ua); if (!t) return false; const e = typeof ekran === "string" && /^\d{3,4}x\d{3,4}$/.test(ekran) ? ekran : "", iz = t.kod + "|" + t.os + "|" + e;
  if (bilinen.get(id) === iz) return false;
  if (!kurulu.has(db)) { await db.prepare(SEMA_TELEFON).run(); kurulu.add(db); }
  await db.prepare("INSERT INTO oyuncu_telefon (id, kod, os, ekran, zaman) SELECT ?1, ?2, ?3, ?4, ?5 WHERE EXISTS (SELECT 1 FROM skor WHERE id = ?1) ON CONFLICT(id) DO UPDATE SET kod = excluded.kod, os = excluded.os, ekran = CASE WHEN excluded.ekran = '' THEN oyuncu_telefon.ekran ELSE excluded.ekran END, zaman = excluded.zaman"
    + " WHERE excluded.kod <> oyuncu_telefon.kod OR excluded.os <> oyuncu_telefon.os OR (excluded.ekran <> '' AND excluded.ekran <> oyuncu_telefon.ekran)").bind(id, t.kod, t.os, e, simdi).run();
  if (bilinen.size >= BELLEK) bilinen.clear(); bilinen.set(id, iz); return true;
}
export async function telefonlar(db, idler) {
  if (!idler.length) return new Map();
  try { return new Map(((await db.prepare("SELECT t.id AS id, t.kod AS kod, t.os AS os, t.ekran AS ekran FROM json_each(?) x CROSS JOIN oyuncu_telefon t ON t.id = x.value").bind(JSON.stringify(idler)).all()).results || []).map((r) => [r.id, { ad: telefonAdi(r), kod: r.kod, os: r.os }])); }
  catch (e) { if (yokMu(e)) return new Map(); throw e; }
}
export async function telefonSil(db, id) { bilinen.delete(id); try { await db.prepare("DELETE FROM oyuncu_telefon WHERE id = ?").bind(id).run(); } catch (e) { if (!yokMu(e)) throw e; } }      // oyuncu verisini silerken
