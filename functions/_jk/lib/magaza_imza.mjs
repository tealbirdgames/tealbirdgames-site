// 1.3.1 MAĞAZA DOĞRULAMA — imza katmanı (ağa çıkmayan Apple JWS doğrulaması + Google Play hizmet hesabı jetonu).
// Apple: StoreKit 2 "Transaction.jwsRepresentation" / "RenewalInfo.jwsRepresentation" yerelde doğrulanır (Apple API anahtarı GEREKMEZ):
//   başlık alg ES256 + x5c (3 sertifika: yaprak → ara → kök). Kök sertifikanın DER SHA-256 parmak izi Apple Root CA - G3'e SABİTLİ
//   (https://www.apple.com/certificateauthority/AppleRootCA-G3.cer, 16.12.2026'da indirilip hesaplandı). Her sertifikanın imzası bir üsttekinin
//   anahtarıyla, JWS imzası yaprak anahtarıyla (P-256) WebCrypto ile denetlenir. Geçerlilik tarihleri işlemin signedDate anına göre (Apple önerisi).
//   Apple'a özgü uzantılar: yaprak 1.2.840.113635.100.6.11.1, ara 1.2.840.113635.100.6.2.1 (WWDR). OCSP / iptal listesi sorulmaz.
// Google: ortamdaki hizmet hesabı JSON'u (client_email + private_key) ile RS256 JWT → oauth2 erişim jetonu; bellekte süresinden ~60 sn öncesine dek saklanır.
// Gizli değer DOSYADAN okunmaz, günlüğe yazılmaz.

export const APPLE_KOK_G3_SHA256 = "63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179";
export const OID_APPLE_YAPRAK = "1.2.840.113635.100.6.11.1";
export const OID_APPLE_ARA = "1.2.840.113635.100.6.2.1";
const OID_EC = "1.2.840.10045.2.1", OID_P256 = "1.2.840.10045.3.1.7", OID_P384 = "1.3.132.0.34";
const OID_IMZA = { "1.2.840.10045.4.3.2": "SHA-256", "1.2.840.10045.4.3.3": "SHA-384" };
const OID_TEMEL_KISIT = "2.5.29.19";
const EGRI = { [OID_P256]: { ad: "P-256", n: 32 }, [OID_P384]: { ad: "P-384", n: 48 } };
const metin = new TextEncoder();
const hexle = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
const esitBayt = (a, b) => { if (a.length !== b.length) return false; let f = 0; for (let i = 0; i < a.length; i++) f |= a[i] ^ b[i]; return f === 0; };
const hata = (ne) => { const e = new Error("jws:" + ne); e.kod = ne; return e; };

// --- base64 ---
export function b64Coz(s) { const bin = atob(s); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; }
export function b64urlCoz(s) {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw hata("b64");
  const t = s.replace(/-/g, "+").replace(/_/g, "/"); return b64Coz(t + "=".repeat((4 - (t.length % 4)) % 4));
}
export function b64url(b) { let s = ""; const u = new Uint8Array(b); for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }

// --- en küçük DER okuyucu (yalnız kesin uzunluk; düşük etiket numarası) ---
export function derOku(b, i) {
  if (i + 2 > b.length) throw hata("der");
  const etiket = b[i]; if ((etiket & 0x1f) === 0x1f) throw hata("der");
  let u = b[i + 1], bas = i + 2;
  if (u & 0x80) {
    const n = u & 0x7f; if (n < 1 || n > 4 || bas + n > b.length) throw hata("der");
    u = 0; for (let k = 0; k < n; k++) u = u * 256 + b[bas + k]; bas += n;
  }
  const son = bas + u; if (son > b.length) throw hata("der");
  return { etiket, bas, son, bastan: i, ham: b.subarray(i, son), ic: b.subarray(bas, son) };
}
export function derCocuk(b, d) {
  const l = []; let i = d.bas;
  while (i < d.son) { const c = derOku(b, i); if (c.son > d.son) throw hata("der"); l.push(c); i = c.son; }
  return l;
}
export function oidMetin(b) {
  if (!b.length) throw hata("oid");
  const p = [], ilk = b[0]; let v = 0, i = 0, bas = true;
  for (; i < b.length; i++) {
    v = v * 128 + (b[i] & 0x7f);
    if (!(b[i] & 0x80)) { if (bas) { const x = v < 80 ? Math.floor(v / 40) : 2; p.push(x, v - x * 40); bas = false; } else p.push(v); v = 0; }
  }
  if (b[b.length - 1] & 0x80 || ilk === 0x80) throw hata("oid");
  return p.join(".");
}
function zamanCoz(b, d) {
  const s = String.fromCharCode(...d.ic); let m;
  if (d.etiket === 0x17 && (m = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/.exec(s))) { const y = Number(m[1]); return Date.UTC(y < 50 ? 2000 + y : 1900 + y, m[2] - 1, m[3], m[4], m[5], m[6]); }
  if (d.etiket === 0x18 && (m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/.exec(s))) return Date.UTC(Number(m[1]), m[2] - 1, m[3], m[4], m[5], m[6]);
  throw hata("zaman");
}
const oidAl = (b, d) => { if (d.etiket !== 0x06) throw hata("oid"); return oidMetin(d.ic); };

// X.509 sertifikası → { tbs (ham bayt), imzaAlg, imza (DER ECDSA), yayinci, konu (ham bayt), once, sonra, spki (ham), egri, uzanti: Set(oid), ca }
export function sertifikaCoz(der) {
  const b = der instanceof Uint8Array ? der : new Uint8Array(der);
  const kok = derOku(b, 0); if (kok.etiket !== 0x30 || kok.son !== b.length) throw hata("sertifika");
  const [tbs, alg, imza, ...fazla] = derCocuk(b, kok);
  if (!tbs || !alg || !imza || fazla.length || tbs.etiket !== 0x30 || alg.etiket !== 0x30 || imza.etiket !== 0x03) throw hata("sertifika");
  const t = derCocuk(b, tbs); let k = 0; if (t[0] && t[0].etiket === 0xa0) k = 1;
  const [seri, icAlg, yayinci, gecerlilik, konu, spki] = t.slice(k, k + 6);
  if (!spki || seri.etiket !== 0x02 || icAlg.etiket !== 0x30 || yayinci.etiket !== 0x30 || gecerlilik.etiket !== 0x30 || konu.etiket !== 0x30 || spki.etiket !== 0x30) throw hata("sertifika");
  const imzaAlg = oidAl(b, derCocuk(b, alg)[0]);
  if (imzaAlg !== oidAl(b, derCocuk(b, icAlg)[0])) throw hata("imza-alg");      // dış ve iç imza algoritması aynı olmalı
  const [once, sonra] = derCocuk(b, gecerlilik).map((d) => zamanCoz(b, d));
  const [anahtarAlg, anahtarBit] = derCocuk(b, spki);
  if (!anahtarAlg || anahtarAlg.etiket !== 0x30 || !anahtarBit || anahtarBit.etiket !== 0x03) throw hata("spki");
  const ak = derCocuk(b, anahtarAlg);
  if (oidAl(b, ak[0]) !== OID_EC || !ak[1]) throw hata("spki");
  const egri = oidAl(b, ak[1]);
  const uzanti = new Set(); let ca = false;
  for (const d of t.slice(k + 6)) {
    if (d.etiket !== 0xa3) continue;
    const liste = derCocuk(b, d)[0]; if (!liste || liste.etiket !== 0x30) throw hata("uzanti");
    for (const u of derCocuk(b, liste)) {
      const p = derCocuk(b, u), oid = oidAl(b, p[0]); uzanti.add(oid);
      if (oid === OID_TEMEL_KISIT) {
        const deger = p[p.length - 1]; if (deger.etiket !== 0x04) throw hata("uzanti");
        const ic = derOku(deger.ic, 0), ici = ic.etiket === 0x30 ? derCocuk(deger.ic, ic) : [];
        ca = !!(ici[0] && ici[0].etiket === 0x01 && ici[0].ic[0] === 0xff);
      }
    }
  }
  if (imza.ic[0] !== 0) throw hata("imza");      // BIT STRING: kullanılmayan bit 0
  return { tbs: tbs.ham, imzaAlg, imza: imza.ic.subarray(1), yayinci: yayinci.ham, konu: konu.ham, once, sonra, spki: spki.ham, egri, uzanti, ca };
}

// DER ECDSA imzası (SEQUENCE { r, s }) → ham r||s (WebCrypto biçimi)
export function ecdsaHam(der, n) {
  const d = derOku(der, 0); if (d.etiket !== 0x30 || d.son !== der.length) throw hata("ecdsa");
  const p = derCocuk(der, d); if (p.length !== 2 || p[0].etiket !== 0x02 || p[1].etiket !== 0x02) throw hata("ecdsa");
  const out = new Uint8Array(n * 2);
  p.forEach((x, j) => { let v = x.ic; while (v.length > 1 && v[0] === 0) v = v.subarray(1); if (v.length > n) throw hata("ecdsa"); out.set(v, j * n + (n - v.length)); });
  return out;
}
export async function anahtarAl(s) {
  const e = EGRI[s.egri]; if (!e) throw hata("egri");
  return { anahtar: await crypto.subtle.importKey("spki", s.spki.slice(), { name: "ECDSA", namedCurve: e.ad }, false, ["verify"]), n: e.n, egri: e.ad };
}
// çocuk sertifikanın imzası, üst sertifikanın anahtarıyla
export async function sertifikaImzaDogrula(cocuk, ust) {
  const hash = OID_IMZA[cocuk.imzaAlg]; if (!hash) throw hata("imza-alg");
  if (!esitBayt(cocuk.yayinci, ust.konu)) throw hata("zincir-ad");
  const a = await anahtarAl(ust);
  return await crypto.subtle.verify({ name: "ECDSA", hash }, a.anahtar, ecdsaHam(cocuk.imza, a.n), cocuk.tbs.slice());
}
export async function sha256Hex(b) { return hexle(await crypto.subtle.digest("SHA-256", typeof b === "string" ? metin.encode(b) : b)); }

// StoreKit 2 JWS → { yuk, baslik }; geçersizse hata atar (e.kod). secenek.kokParmak yalnız testte değişir (üretim: Apple G3 sabiti).
export async function appleJwsDogrula(jws, secenek = {}) {
  const kokParmak = String(secenek.kokParmak || APPLE_KOK_G3_SHA256).toLowerCase();
  const p = String(jws || "").split(".");
  if (p.length !== 3 || !p[0] || !p[1] || !p[2]) throw hata("bicim");
  let baslik, yuk;
  try { baslik = JSON.parse(new TextDecoder().decode(b64urlCoz(p[0]))); } catch { throw hata("baslik"); }
  if (!baslik || baslik.alg !== "ES256" || !Array.isArray(baslik.x5c) || baslik.x5c.length !== 3) throw hata("baslik");
  let zincir;
  try { zincir = baslik.x5c.map((x) => { if (typeof x !== "string" || x.length > 8192 || !/^[A-Za-z0-9+/=]+$/.test(x)) throw hata("x5c"); return b64Coz(x); }); } catch { throw hata("x5c"); }
  const [yaprakDer, araDer, kokDer] = zincir;
  if ((await sha256Hex(kokDer)) !== kokParmak) throw hata("kok");      // kök SABİTLİ: Apple Root CA - G3
  let yaprak, ara, kok;
  try { yaprak = sertifikaCoz(yaprakDer); ara = sertifikaCoz(araDer); kok = sertifikaCoz(kokDer); } catch { throw hata("sertifika"); }
  if (!ara.uzanti.has(OID_APPLE_ARA) || !ara.ca) throw hata("ara");
  if (!yaprak.uzanti.has(OID_APPLE_YAPRAK)) throw hata("yaprak");
  let tamam;
  try { tamam = (await sertifikaImzaDogrula(yaprak, ara)) && (await sertifikaImzaDogrula(ara, kok)) && (await sertifikaImzaDogrula(kok, kok)); } catch { tamam = false; }
  if (!tamam) throw hata("zincir");
  const ya = await anahtarAl(yaprak); if (ya.egri !== "P-256") throw hata("egri");
  const imza = b64urlCoz(p[2]); if (imza.length !== 64) throw hata("imza");
  if (!(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, ya.anahtar, imza, metin.encode(p[0] + "." + p[1])))) throw hata("imza");
  try { yuk = JSON.parse(new TextDecoder().decode(b64urlCoz(p[1]))); } catch { throw hata("yuk"); }
  if (!yuk || typeof yuk !== "object") throw hata("yuk");
  // geçerlilik: imza anına (signedDate) göre; yoksa şimdiye göre
  const an = Number.isFinite(Number(yuk.signedDate)) && Number(yuk.signedDate) > 0 ? Number(yuk.signedDate) : (secenek.simdi || Date.now());
  for (const s of [yaprak, ara, kok]) if (an < s.once || an > s.sonra) throw hata("sure");
  return { yuk, baslik };
}

// --- Google Play: hizmet hesabı → erişim jetonu (bellekte saklanır) ---
export const GOOGLE_OAUTH = "https://oauth2.googleapis.com/token";
export const ANDROIDPUBLISHER = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications/";
const KAPSAM = "https://www.googleapis.com/auth/androidpublisher";
const jetonBellek = new Map();      // client_email → { jeton, son (ms) }
export function jetonBellekSil() { jetonBellek.clear(); }
export function hesapCoz(json) {
  let h; try { h = typeof json === "string" ? JSON.parse(json) : json; } catch { return null; }
  if (!h || typeof h.client_email !== "string" || !/^\S+@\S+$/.test(h.client_email) || typeof h.private_key !== "string") return null;
  const pem = h.private_key.match(/-----BEGIN PRIVATE KEY-----([\sA-Za-z0-9+/=]+)-----END PRIVATE KEY-----/);
  if (!pem) return null;
  return { eposta: h.client_email, anahtarDer: pem[1].replace(/\s+/g, ""), kid: /^[A-Za-z0-9_-]{1,128}$/.test(h.private_key_id || "") ? h.private_key_id : null };
}
// → erişim jetonu | hata atar (e.kod: "yapilandirma" | "magaza")
export async function googleJeton(hesap, getir = fetch, simdi = Date.now()) {
  const b = jetonBellek.get(hesap.eposta); if (b && b.son - 60000 > simdi) return b.jeton;
  let anahtar;
  try { anahtar = await crypto.subtle.importKey("pkcs8", b64Coz(hesap.anahtarDer), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]); }
  catch { const e = new Error("google-anahtar"); e.kod = "yapilandirma"; throw e; }
  const iat = Math.floor(simdi / 1000), bas = { alg: "RS256", typ: "JWT", ...(hesap.kid ? { kid: hesap.kid } : {}) };
  const govde = { iss: hesap.eposta, scope: KAPSAM, aud: GOOGLE_OAUTH, iat, exp: iat + 3600 };
  const imzasiz = b64url(metin.encode(JSON.stringify(bas))) + "." + b64url(metin.encode(JSON.stringify(govde)));
  const imza = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", anahtar, metin.encode(imzasiz));
  let r; try { r = await getir(GOOGLE_OAUTH, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: imzasiz + "." + b64url(imza) }).toString() }); }
  catch { const e = new Error("google-ag"); e.kod = "magaza"; throw e; }
  if (!r.ok) { const e = new Error("google-oauth " + r.status); e.kod = r.status >= 500 || r.status === 429 ? "magaza" : "yapilandirma"; throw e; }
  let j; try { j = await r.json(); } catch { j = null; }
  if (!j || typeof j.access_token !== "string" || !j.access_token) { const e = new Error("google-oauth-bicim"); e.kod = "magaza"; throw e; }
  const sure = Number(j.expires_in) > 0 ? Number(j.expires_in) : 3600;
  jetonBellek.set(hesap.eposta, { jeton: j.access_token, son: simdi + sure * 1000 });
  return j.access_token;
}
// Play Developer API GET → { durum, govde }. 401'de bellekteki jeton düşer (sonraki istek yenisini alır).
export async function playGetir(hesap, yol, getir = fetch, simdi = Date.now()) {
  const jeton = await googleJeton(hesap, getir, simdi);
  let r; try { r = await getir(ANDROIDPUBLISHER + yol, { method: "GET", headers: { authorization: "Bearer " + jeton } }); }
  catch { const e = new Error("play-ag"); e.kod = "magaza"; throw e; }
  if (r.status === 401) jetonBellek.delete(hesap.eposta);
  let govde = null; try { govde = await r.json(); } catch {}
  return { durum: r.status, govde };
}
