// SIRALAMA-TURNUVA 1 — kalıcı Dünya sıralamasında "gizli ad" + opak tutamaç (lib/siralama.mjs ve lib/tutamac.mjs kullanır).
// KURAL: Dünya listesinde SEN ve KARŞILIKLI arkadaşların dışında hiç kimsenin adı / kodu / kimliği istemciye GİTMEZ. Her gizli satırda yalnız
//   sira, bolum, yildiz, avatar ve 'tut' (opak tutamaç) vardır. Tutamaç yalnız "arkadaş ekle" için kullanılır (POST /api/dost-tut), gerçek kimlik ya da ad/kod içermez.
// TUTAMAÇ (durumsuz, kısa ömürlü): 6 saatlik pencere (no) + SIV benzeri şifreleme. tag = HMAC(sir, "t"+no+":"+id)[0..8]; ks = HMAC(sir, "k"+no+":"+tag); ct = id (32'ye "-" ile doldurulmuş) XOR ks.
//   tut = base64url(no[4] | tag[8] | ct[32]). Çözme: pencere şimdi ya da bir önceki olmalı (6–12 saat), etiket doğrulanır. Sır ("sir"): D1'de bir kez üretilen 32 rastgele bayt (dışarı çıkmaz).
//   Aynı oyuncunun tutamacı pencere içinde aynıdır (liste önbellekte herkese aynı kalabilir); pencere değişince değişir.
import { KIMLIK_RE } from "./cekirdek.mjs";
export const TUTAMAC = { pencereMs: 6 * 3600000 };
const TE = new TextEncoder();
const b64 = (u) => { let s = ""; for (const b of u) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const b64coz = (t) => { try { const s = atob(String(t).replace(/-/g, "+").replace(/_/g, "/")); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; } catch { return null; } };
const hex = (u) => [...u].map((b) => b.toString(16).padStart(2, "0")).join("");
const bellek = new WeakMap();        // db → sır (CryptoKey)
export async function sirAl(db) {
  if (bellek.has(db)) return bellek.get(db);
  await db.prepare("CREATE TABLE IF NOT EXISTS gizli_anahtar (k TEXT PRIMARY KEY, v TEXT NOT NULL)").run();
  let r = await db.prepare("SELECT v FROM gizli_anahtar WHERE k = 'tutamac'").first();
  if (!r) { const y = new Uint8Array(32); crypto.getRandomValues(y); await db.prepare("INSERT OR IGNORE INTO gizli_anahtar (k, v) VALUES ('tutamac', ?)").bind(hex(y)).run(); r = await db.prepare("SELECT v FROM gizli_anahtar WHERE k = 'tutamac'").first(); }
  const ham = new Uint8Array(r.v.match(/../g).map((x) => parseInt(x, 16)));
  const k = await crypto.subtle.importKey("raw", ham, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); bellek.set(db, k); return k;
}
const hm = async (k, metin) => new Uint8Array(await crypto.subtle.sign("HMAC", k, TE.encode(metin)));
const pencere = (simdi) => Math.floor(simdi / TUTAMAC.pencereMs);
export async function tutUret(db, id, simdi = Date.now()) {
  const k = await sirAl(db), no = pencere(simdi), tag = (await hm(k, "t" + no + ":" + id)).slice(0, 8), ks = await hm(k, "k" + no + ":" + hex(tag));
  const yuk = TE.encode(id.padEnd(32, "-")), ct = new Uint8Array(32); for (let i = 0; i < 32; i++) ct[i] = yuk[i] ^ ks[i];
  const cikti = new Uint8Array(44); cikti[0] = (no >>> 24) & 255; cikti[1] = (no >>> 16) & 255; cikti[2] = (no >>> 8) & 255; cikti[3] = no & 255; cikti.set(tag, 4); cikti.set(ct, 12);
  return b64(cikti);
}
export async function tutCoz(db, tut, simdi = Date.now()) {         // → kimlik | null
  if (typeof tut !== "string" || tut.length !== 59) return null;
  const u = b64coz(tut); if (!u || u.length !== 44) return null;
  const no = ((u[0] << 24) | (u[1] << 16) | (u[2] << 8) | u[3]) >>> 0, simdiNo = pencere(simdi);
  if (no > simdiNo || simdiNo - no > 1) return null;                // en çok bir önceki pencere (6–12 saat)
  const k = await sirAl(db), tag = u.slice(4, 12), ks = await hm(k, "k" + no + ":" + hex(tag)), yuk = new Uint8Array(32);
  for (let i = 0; i < 32; i++) yuk[i] = u[12 + i] ^ ks[i];
  let id = ""; for (const b of yuk) id += String.fromCharCode(b); id = id.replace(/-+$/, "");
  if (!KIMLIK_RE.test(id)) return null;
  const bekle = (await hm(k, "t" + no + ":" + id)).slice(0, 8); let f = 0; for (let i = 0; i < 8; i++) f |= bekle[i] ^ tag[i];
  return f === 0 ? id : null;
}
// YILDIZLI MASKE (EK): "Mert" → "M****", "Ayşe Hanım" → "A****"; sabit 4 yıldız. Boş / harfsiz ad → "****".
export function maskeAd(ad) { const c = Array.from(String(ad ?? "").trim())[0]; return (c && /[\p{L}\p{N}]/u.test(c) ? c : "") + "****"; }
// siralama satırlarını (yap() içinde '_o' = dizin satırı eklenmiş) maskele. bagl: { benId, dost:Set, bekleyen:Set, gelen:Set, simdi }
export async function maskele(govde, db, bagl) {
  const liste = []; for (const a of [govde.oyuncular, govde.cevre]) if (Array.isArray(a)) liste.push(...a); if (govde.ben) liste.push(govde.ben);
  const onbellek = new Map();
  for (const r of liste) {
    const o = r._o; if (!o) continue; delete r._o;
    if (o.id === bagl.benId) { r.ben = true; delete r.arkadas; continue; }
    if (bagl.dost.has(o.id)) { r.arkadas = true; continue; }
    // GİZLİ: ad, kod, kimlik YOK
    r.maskeAd = maskeAd(r.ad); r.ad = ""; delete r.kod; delete r.arkadas; delete r.ben; r.gizli = true;      // maskeAd: adın ilk harfi + SABİT 4 yıldız (uzunluk sızmaz); tam ad ya da kod YOK
    if (!onbellek.has(o.id)) onbellek.set(o.id, await tutUret(db, o.id, bagl.simdi));
    r.tut = onbellek.get(o.id);
    if (bagl.bekleyen.has(o.id)) r.bekliyor = true; else if (bagl.gelen.has(o.id)) r.gelen = true;
  }
  return govde;
}
