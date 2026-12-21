// KNOCK SHOT 1.2 — S2: GİRİŞ BELİRTECİ DOĞRULAMA (Apple / Google kimlik belirteci = ID token, JWT RS256) + APPLE KOD DEĞİŞİMİ VE İPTAL (ES256 client_secret).
// Tasarım: v5-birlesik\hesap-giris-tasarim-1\TASARIM.md §1.6. Kütüphane yok: yalnız Web Crypto (crypto.subtle) — Cloudflare Workers ve Node 20+ aynı.
// Bu dosya VERİTABANINA DOKUNMAZ. Tek kullanım (aynı belirtecin ikinci kez kullanılmaması) ve nonce'ın kendi imzası lib/hesap.mjs'de denetlenir.
//
// jetonDogrula(saglayici, jeton, nonce, ayar, simdi, ag) → { ok:true, sub, iat, exp, nonceYok } | { ok:false, kod, neden }
//   ayar: { appleAud, googleAud, googleAzp:[…], jwks?: { apple, google } (yalnız yerel test), nonceSizKabulSn }
//   ag:   { fetch } (test sahte ağ verir; yoksa küresel fetch)
// appleKodDegis(kod, ayar, simdi, ag)   → { ok:true, yenileme } | { ok:false, neden }      (authorization_code → refresh_token)
// appleIptal(yenileme, ayar, simdi, ag) → { ok:true } | { ok:false, neden }                 (/auth/revoke)
//   ayar: { appleAud (client_id = paket kimliği), appleTakim, appleAnahtarNo, appleP8 (PEM metni), appleAdres? (yalnız test) }

export const JWKS_ADRES = { apple: "https://appleid.apple.com/auth/keys", google: "https://www.googleapis.com/oauth2/v3/certs" };
export const ISS = { apple: ["https://appleid.apple.com"], google: ["accounts.google.com", "https://accounts.google.com"] };
export const APPLE_ADRES = "https://appleid.apple.com";
export const JETON = {
  jwksSureMs: 3600000,       // JWKS bellekte / caches.default'ta 1 saat
  jwksYenidenEnAzMs: 300000, // bilinmeyen kid gelince yeniden indirme en çok 5 dk'da bir (sahte kid ile Apple/Google'a sel yapılamasın)
  expPayMs: 60000,           // exp > şimdi − 60 sn
  iatEnEskiMs: 600000,       // iat > şimdi − 10 dk
  iatGelecekMs: 300000,      // iat < şimdi + 5 dk (saat kayması payı)
  nonceSizMs: 300000,        // belirteçte nonce yoksa (eklenti aktaramadıysa) yalnız iat ≤ 5 dk ise kabul (yedek yol; yanıtta nonceYok:true)
  jetonEnCokBayt: 8192,
  appleGizliSn: 300          // ES256 client_secret ömrü (5 dk)
};

const te = new TextEncoder(), td = new TextDecoder();
export function b64uKodla(u8) { let s = ""; for (const x of u8) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
export function b64uCoz(s) {
  if (typeof s !== "string" || !/^[A-Za-z0-9_-]*$/.test(s)) throw new Error("b64u");
  const t = s.replace(/-/g, "+").replace(/_/g, "/"); const p = t + "===".slice((t.length + 3) % 4);
  return Uint8Array.from(atob(p), (c) => c.charCodeAt(0));
}
export async function sha256hex(metin) { const b = await crypto.subtle.digest("SHA-256", te.encode(metin)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""); }
const red = (kod, neden) => ({ ok: false, kod, neden });

// ---------- JWKS önbelleği (iş örneği belleği + caches.default) ----------
const bellek = new Map();        // adres → { zaman, anahtarlar: Map(kid → CryptoKey|null), jwk: [] }
const sonIndirme = new Map();    // adres → ms (yeniden indirme kısıtı)
export function jwksBellekSifirla() { bellek.clear(); sonIndirme.clear(); }
async function jwksIndir(adres, simdi, ag) {
  const f = (ag && ag.fetch) || globalThis.fetch;
  let govde = null;
  const cb = typeof caches !== "undefined" && caches.default ? caches.default : null, cAnahtar = cb ? new Request(adres, { method: "GET" }) : null;
  if (cb && !(ag && ag.fetch)) { try { const v = await cb.match(cAnahtar); if (v) govde = await v.json(); } catch (e) { govde = null; } }
  if (!govde) {
    const r = await f(adres, { method: "GET", headers: { accept: "application/json" } });
    if (!r || !r.ok) throw new Error("jwks " + (r ? r.status : "yok"));
    govde = await r.json();
    if (cb && !(ag && ag.fetch)) { try { await cb.put(cAnahtar, new Response(JSON.stringify(govde), { headers: { "content-type": "application/json", "cache-control": "public, max-age=3600" } })); } catch (e) {} }
  }
  if (!govde || !Array.isArray(govde.keys)) throw new Error("jwks biçim");
  const kayit = { zaman: simdi, jwk: govde.keys.filter((k) => k && k.kty === "RSA" && typeof k.kid === "string" && typeof k.n === "string" && typeof k.e === "string"), anahtarlar: new Map() };
  bellek.set(adres, kayit); sonIndirme.set(adres, simdi);
  return kayit;
}
async function anahtarBul(adres, kid, simdi, ag) {        // → CryptoKey | null
  let k = bellek.get(adres);
  if (!k || simdi - k.zaman > JETON.jwksSureMs) k = await jwksIndir(adres, simdi, ag);
  let j = k.jwk.find((x) => x.kid === kid);
  if (!j && simdi - (sonIndirme.get(adres) || 0) >= JETON.jwksYenidenEnAzMs) { k = await jwksIndir(adres, simdi, ag); j = k.jwk.find((x) => x.kid === kid); }      // anahtar dönüşü: bir kez yeniden indir
  if (!j) return null;
  if (k.anahtarlar.has(kid)) return k.anahtarlar.get(kid);
  let ck = null;
  try { ck = await crypto.subtle.importKey("jwk", { kty: "RSA", n: j.n, e: j.e, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]); } catch (e) { ck = null; }
  k.anahtarlar.set(kid, ck); return ck;
}

// ---------- kimlik belirteci ----------
const audIcerir = (aud, bekl) => !!bekl && (aud === bekl || (Array.isArray(aud) && aud.includes(bekl)));
export async function jetonDogrula(saglayici, jeton, nonce, ayar = {}, simdi = Date.now(), ag = null, A = JETON) {
  if (saglayici !== "apple" && saglayici !== "google") return red("saglayici", "Sağlayıcı geçersiz.");
  const aud = saglayici === "apple" ? ayar.appleAud : ayar.googleAud;
  if (!aud) return red("saglayici-kapali", "Bu sağlayıcı sunucuda ayarlı değil.");
  if (typeof jeton !== "string" || jeton.length < 20 || jeton.length > A.jetonEnCokBayt) return red("jeton", "biçim");
  const p = jeton.split("."); if (p.length !== 3) return red("jeton", "biçim");
  let bas, ic, imza;
  try { bas = JSON.parse(td.decode(b64uCoz(p[0]))); ic = JSON.parse(td.decode(b64uCoz(p[1]))); imza = b64uCoz(p[2]); } catch (e) { return red("jeton", "biçim"); }
  if (!bas || typeof bas !== "object" || !ic || typeof ic !== "object") return red("jeton", "biçim");
  if (bas.alg !== "RS256") return red("jeton", "alg");                 // "none", HS256 (açık anahtarı sır sanma saldırısı), ES… reddedilir
  if (typeof bas.kid !== "string" || !bas.kid || bas.kid.length > 200) return red("jeton", "kid");
  const adres = (ayar.jwks && ayar.jwks[saglayici]) || JWKS_ADRES[saglayici];
  let ak; try { ak = await anahtarBul(adres, bas.kid, simdi, ag); } catch (e) { return red("jwks", "Anahtar listesi alınamadı."); }
  if (!ak) return red("jeton", "kid");
  let gecerli = false; try { gecerli = await crypto.subtle.verify({ name: "RSASSA-PKCS1-v1_5" }, ak, imza, te.encode(p[0] + "." + p[1])); } catch (e) { gecerli = false; }
  if (!gecerli) return red("jeton", "imza");
  if (!ISS[saglayici].includes(ic.iss)) return red("jeton", "iss");
  if (!audIcerir(ic.aud, aud)) return red("jeton", "aud");
  if (saglayici === "google" && Array.isArray(ayar.googleAzp) && ayar.googleAzp.length) {
    if (!ayar.googleAzp.includes(ic.azp) && ic.azp !== aud) return red("jeton", "azp");      // Android / iOS istemci kimliği ya da web istemcisinin kendisi
  }
  if (!Number.isFinite(ic.exp) || ic.exp * 1000 <= simdi - A.expPayMs) return red("jeton", "exp");
  if (!Number.isFinite(ic.iat) || ic.iat * 1000 <= simdi - A.iatEnEskiMs || ic.iat * 1000 > simdi + A.iatGelecekMs) return red("jeton", "iat");
  if (typeof ic.sub !== "string" || !ic.sub || ic.sub.length > 255) return red("jeton", "sub");
  let nonceYok = false;
  if (ic.nonce === undefined || ic.nonce === null || ic.nonce === "") {
    if (ic.iat * 1000 <= simdi - A.nonceSizMs) return red("jeton", "nonce");                  // yedek yol: nonce aktarılamadıysa yalnız taze belirteç (+ tek kullanım, hesap.mjs)
    nonceYok = true;
  } else {
    if (typeof nonce !== "string" || !nonce) return red("jeton", "nonce");
    const uy = ic.nonce === nonce || (saglayici === "apple" && ic.nonce === (await sha256hex(nonce)));      // Apple: eklenti nonce'ı SHA-256 hex olarak da koyabilir
    if (!uy) return red("jeton", "nonce");
  }
  return { ok: true, sub: ic.sub, iat: ic.iat, exp: ic.exp, nonceYok };
}

// ---------- Apple: client_secret (ES256), kod değişimi, iptal ----------
function pemCoz(pem) {
  const govde = String(pem || "").replace(/-----BEGIN [A-Z ]+-----/g, "").replace(/-----END [A-Z ]+-----/g, "").replace(/\s+/g, "");
  return Uint8Array.from(atob(govde), (c) => c.charCodeAt(0));
}
const p8Bellek = new Map();
async function p8Anahtar(pem) {
  if (p8Bellek.has(pem)) return p8Bellek.get(pem);
  const k = await crypto.subtle.importKey("pkcs8", pemCoz(pem), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  p8Bellek.set(pem, k); return k;
}
export const appleHazirMi = (ayar) => !!(ayar && ayar.appleAud && ayar.appleTakim && ayar.appleAnahtarNo && ayar.appleP8);
export async function appleGizli(ayar, simdi = Date.now(), A = JETON) {      // Apple'ın istediği client_secret: kid = Key ID, iss = Team ID, sub = client_id, aud = appleid.apple.com
  const iat = Math.floor(simdi / 1000);
  const bas = b64uKodla(te.encode(JSON.stringify({ alg: "ES256", kid: ayar.appleAnahtarNo, typ: "JWT" })));
  const ic = b64uKodla(te.encode(JSON.stringify({ iss: ayar.appleTakim, iat, exp: iat + A.appleGizliSn, aud: APPLE_ADRES, sub: ayar.appleAud })));
  const imza = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await p8Anahtar(ayar.appleP8), te.encode(bas + "." + ic)));      // Web Crypto ECDSA çıktısı r||s (64 bayt) = JWS biçimi
  return bas + "." + ic + "." + b64uKodla(imza);
}
async function applePost(yol, alanlar, ayar, ag) {
  const f = (ag && ag.fetch) || globalThis.fetch;
  const r = await f((ayar.appleAdres || APPLE_ADRES) + yol, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(alanlar).toString() });
  let govde = null; try { govde = await r.json(); } catch (e) { govde = null; }
  return { durum: r.status, govde };
}
export async function appleKodDegis(kod, ayar, simdi = Date.now(), ag = null) {
  if (!appleHazirMi(ayar)) return { ok: false, neden: "ayar" };
  if (typeof kod !== "string" || !/^[A-Za-z0-9._-]{8,512}$/.test(kod)) return { ok: false, neden: "kod" };
  try {
    const r = await applePost("/auth/token", { client_id: ayar.appleAud, client_secret: await appleGizli(ayar, simdi), code: kod, grant_type: "authorization_code" }, ayar, ag);
    if (r.durum !== 200 || !r.govde || typeof r.govde.refresh_token !== "string" || !r.govde.refresh_token) return { ok: false, neden: "apple " + r.durum + (r.govde && r.govde.error ? " " + String(r.govde.error).slice(0, 40) : "") };
    return { ok: true, yenileme: r.govde.refresh_token };
  } catch (e) { return { ok: false, neden: "ag" }; }
}
export async function appleIptal(yenileme, ayar, simdi = Date.now(), ag = null) {
  if (!appleHazirMi(ayar)) return { ok: false, neden: "ayar" };
  try {
    const r = await applePost("/auth/revoke", { client_id: ayar.appleAud, client_secret: await appleGizli(ayar, simdi), token: yenileme, token_type_hint: "refresh_token" }, ayar, ag);
    return r.durum === 200 ? { ok: true } : { ok: false, neden: "apple " + r.durum };
  } catch (e) { return { ok: false, neden: "ag" }; }
}
