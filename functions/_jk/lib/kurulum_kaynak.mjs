// 1.3.1 KURULUM KAYNAĞI — POST /api/kaynak  { id, anahtar, platform: "android" | "ios", referrer?, tiklamaSn?, kurulumSn?, appleJeton? }
// Kabuk (paket.js > Kaynak, derleme 1300+) oyuncu sunucuya kayıtlı olunca BİR KEZ gönderir:
//   Android: Play Install Referrer dizgesi (utm_source / utm_medium / utm_campaign / utm_content / gclid).
//   iOS    : Apple AdServices jetonu (24 saat geçerli) → sunucu Apple'ın attribution API'sine sorar (anahtar gerekmez).
// Sonuç oyuncu kaydına yazılır: edinim (pano kaynağı; YALNIZ şimdiye dek "bilinmiyor" ise — siteden gelen ilk dokunuş korunur) + kaynak (ayrıntı).
// pano_huni_cihaz.kaynak da aynı kuralla güncellenir (depo tetikleyicisi kaynağı yalnız ilk eklemede yazar).
// İlk dokunuş kalıcı: kayıtta "kaynak" varsa ikinci istek hiçbir şey yazmaz ({ ok, zaten }). Apple henüz yanıt vermediyse { ok:false, hata:"tekrar" } → kabuk sonra yeniden dener.
// Meta reklamının Play yönlendireni şifrelidir (utm_content JSON: source.data + source.nonce, AES-256-GCM). Ortamda META_YONLENDIREN_ANAHTAR
//   (Meta > Uygulama ayarları > Temel > "Install Referrer Decryption Key", 64 hane) varsa çözülür → kampanya / reklam seti / reklam kimliği.
// IP okunmaz. Yanıtta kimlik yok.
import { kimlikDogrula } from "./siralama.mjs";

export const KAYNAK_YOLLARI = ["/api/kaynak"];
export const APPLE_ATTRIBUTION = "https://api-adservices.apple.com/api/v1/";
const hata = (durum, kod, mesaj) => ({ durum, govde: { ok: false, hata: kod, mesaj } });
const kisa = (v, n) => (v == null ? null : String(v).slice(0, n));
const sayi = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : null);
const META_KAYNAK = ["apps.facebook.com", "apps.instagram.com", "facebook", "fb", "instagram", "ig", "meta", "an"];

// Play Install Referrer → { etiket, ayrinti }
export function yonlendirenCoz(referrer) {
  let p; try { p = new URLSearchParams(String(referrer || "").slice(0, 2048)); } catch { p = new URLSearchParams(); }
  const al = (k) => kisa(p.get(k), 200);
  const a = { utm_source: al("utm_source"), utm_medium: al("utm_medium"), utm_campaign: al("utm_campaign"), utm_content: kisa(p.get("utm_content"), 1500), gclid: al("gclid") };
  for (const k of Object.keys(a)) if (a[k] == null || a[k] === "") delete a[k];
  const kaynak = String(a.utm_source || "").toLowerCase(), ortam = String(a.utm_medium || "").toLowerCase();
  let metaSifreli = null; try { const j = JSON.parse(a.utm_content || "null"); if (j && j.source && j.source.data && j.source.nonce) metaSifreli = j; } catch {}
  let etiket = "play-diger";
  if (a.gclid || (kaynak === "google" && /cpc|ppc|paid/.test(ortam)) || kaynak === "googleads") etiket = "google-ads";
  else if (metaSifreli || META_KAYNAK.includes(kaynak)) etiket = "meta";
  else if (kaynak.includes("tiktok") || kaynak === "bytedance" || kaynak === "pangle") etiket = "tiktok";
  else if (kaynak === "google-play" && (ortam === "organic" || !ortam)) etiket = "play-organik";
  else if (!kaynak && !a.utm_campaign) etiket = "play-organik";
  return { etiket, ayrinti: a, metaSifreli };
}

// Meta'nın şifreli yönlendireni (AES-256-GCM; anahtar 64 hane onaltılık). Çözülemezse null.
const hex = (h) => { const s = String(h || ""); if (!/^([0-9a-fA-F]{2})+$/.test(s)) return null; const b = new Uint8Array(s.length / 2); for (let i = 0; i < b.length; i++) b[i] = parseInt(s.substr(i * 2, 2), 16); return b; };
export async function metaCoz(j, anahtarHex) {
  try {
    const k = hex(anahtarHex), veri = hex(j && j.source && j.source.data), nonce = hex(j && j.source && j.source.nonce);
    if (!k || k.length !== 32 || !veri || !nonce) return null;
    const anahtar = await crypto.subtle.importKey("raw", k, { name: "AES-GCM" }, false, ["decrypt"]);
    const acik = new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, anahtar, veri));
    const o = JSON.parse(acik), sec = {};
    for (const a of ["ad_id", "adgroup_id", "adgroup_name", "campaign_id", "campaign_name", "campaign_group_id", "campaign_group_name", "account_id", "ad_objective_name", "is_instagram", "publisher_platform", "platform_position"])
      if (o[a] != null) sec[a] = kisa(o[a], 200);
    return sec;
  } catch { return null; }
}

// Apple AdServices: jeton düz metin POST; 200 → { attribution, orgId, campaignId, adGroupId, keywordId, adId, conversionType, countryOrRegion, clickDate }.
// 404 = henüz hazır değil (Apple: birkaç sn sonra yeniden dene). 400 = jeton geçersiz / süresi geçmiş.
export async function appleSor(jeton, getir = fetch) {
  const r = await getir(APPLE_ATTRIBUTION, { method: "POST", headers: { "content-type": "text/plain" }, body: String(jeton) });
  if (r.status === 404) return { tekrar: true };
  if (!r.ok) return { gecersiz: true, durum: r.status };
  const j = await r.json(), sec = {};
  for (const a of ["attribution", "orgId", "campaignId", "adGroupId", "keywordId", "adId", "conversionType", "countryOrRegion", "clickDate"]) if (j[a] != null) sec[a] = typeof j[a] === "boolean" ? j[a] : kisa(j[a], 64);
  return { sonuc: sec };
}

export async function kaynakIsle(istek, db, depo, ortam = {}, simdi = Date.now(), getir = fetch) {
  const y = String(istek.yontem).toUpperCase();
  if (y === "OPTIONS") return { durum: 204, govde: null };
  if (y !== "POST") return hata(405, "yontem", "Yalnız POST.");
  const g = istek.govde || {}, platform = String(g.platform || "");
  if (!["android", "ios"].includes(platform)) return hata(400, "platform", "platform: android | ios");
  const d = await kimlikDogrula(depo, g); if (d.hata) return d.hata;
  const o = d.o;
  if (o.kaynak && typeof o.kaynak === "object") return { durum: 200, govde: { ok: true, zaten: true } };
  let etiket, ayrinti = { platform, t: simdi };
  if (platform === "android") {
    if (typeof g.referrer !== "string" || !g.referrer) return hata(400, "referrer", "referrer gerekli.");
    const c = yonlendirenCoz(g.referrer); etiket = c.etiket; Object.assign(ayrinti, c.ayrinti);
    const ts = sayi(g.tiklamaSn), ks = sayi(g.kurulumSn); if (ts) ayrinti.tiklamaSn = ts; if (ks) ayrinti.kurulumSn = ks;
    if (c.metaSifreli) { const m = ortam.META_YONLENDIREN_ANAHTAR ? await metaCoz(c.metaSifreli, ortam.META_YONLENDIREN_ANAHTAR) : null; if (m) { ayrinti.meta = m; delete ayrinti.utm_content; } else ayrinti.metaSifreli = true; }
  } else {
    const jeton = String(g.appleJeton || ""); if (!jeton || jeton.length > 4096) return hata(400, "jeton", "appleJeton gerekli.");
    let a; try { a = await appleSor(jeton, getir); } catch { return hata(502, "tekrar", "Apple yanıt vermedi."); }
    if (a.tekrar) return hata(503, "tekrar", "Apple henüz hazır değil.");
    if (a.gecersiz) { etiket = "app-store"; ayrinti.apple = { gecersiz: a.durum }; }
    else { etiket = a.sonuc.attribution === true ? "apple-ads" : "app-store"; ayrinti.apple = a.sonuc; }
  }
  ayrinti.etiket = etiket;
  const eskiEdinim = o.edinim || "bilinmiyor", yeniEdinim = eskiEdinim === "bilinmiyor" ? etiket : eskiEdinim;
  await depo.yaz("oyuncu:" + o.id, { ...o, edinim: yeniEdinim, kaynak: ayrinti });
  if (db && yeniEdinim !== eskiEdinim) { try { await db.prepare("UPDATE pano_huni_cihaz SET kaynak = ? WHERE id = ? AND kaynak = 'bilinmiyor'").bind(yeniEdinim, o.id).run(); } catch {} }
  return { durum: 200, govde: { ok: true, etiket } };
}
