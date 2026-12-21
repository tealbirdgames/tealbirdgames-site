// PANO TAM 1 (18.12.2026): kampanya kartının içi — ülke ülke ve video video harcama / tıklama / kuran / açan.
// TikTok: tiktok_ulke + tiktok_reklam. Meta: önbellekteki set (ülke) + reklam satırları. Google: pano_googleads_video (her Google kampanyası zaten tek ülke/bölge).
// Anahtar "kanal|kampanya adı" (ekran.mjs kampanya listesiyle aynı). Yalnız okur.
import { ACAN_SQL, ACAN_ILK } from "./kuran_acan.mjs";
import { kanalBul, bolgeBul, tiktokGunleri } from "./getiri.mjs";
import { META_AD } from "./sade.mjs";
const FARK = 3 * 3600000, GUN = 86400000;
const oku = async (db, sql, ...d) => { try { return (await db.prepare(sql).bind(...d).all()).results || []; } catch (e) { if (/no such (table|column)/i.test(String(e && e.message))) return []; throw e; } };
const iphoneMu = (ad) => /iphone|ios/i.test(ad);
// "KnockShot_Gece_TR_m4jGsIJg.mp4_Türkçe videolar" → "Gece TR"; "Knock Shot (Mobile Game)-Reply_to-0-20261210-005230-4_Ad name…" → "TikTok yapımı 10.12 00:52-4"
export function videoAd(s) {
  const t = String(s || "").trim(); let m;
  if ((m = t.match(/^(?:k_)?knock-?shot[_-](?:reklam-\d+-)?(.+?)_[A-Za-z0-9]{6,10}\.mp4/i))) return m[1].replace(/[_-]+/g, " ").replace(/^./, (c) => c.toLocaleUpperCase("tr"));
  if ((m = t.match(/^Knock Shot \(Mobile Game\)-.*?\d{4}(\d\d)(\d\d)-(\d\d)(\d\d)\d\d-(\d+)/))) return `TikTok yapımı ${m[2]}.${m[1]} ${m[3]}:${m[4]}-${m[5]}`;
  if ((m = t.match(/^auto carousel generation_([^_]+)/))) return "TikTok kaydırmalı " + m[1].replace(/^-/, "");
  return t.replace(/_?Ad name.*$/, "").replace(/\.mp4.*$/i, "").slice(0, 60) || "Adsız";
}
const topla = (harita, a, ek) => { const o = harita.get(a); if (!o) harita.set(a, { ...ek }); else for (const s of ["harcama", "gosterim", "tik", "kuran", "acan"]) if (ek[s] !== null && ek[s] !== undefined) o[s] = (o[s] || 0) + ek[s]; };

export async function kampanyaKirilim(db, lo, hi, { kur = 1 } = {}) {
  const K = new Map(), kmp = (kanal, ad) => { const a = kanal + "|" + ad; let v = K.get(a); if (!v) K.set(a, v = { ulke: new Map(), video: new Map(), gosterim: 0 }); return v; };
  const [tg, tu, tr, mo, gv, gk, ac] = await Promise.all([
    oku(db, "SELECT kampanya, MAX(ad) AS ad, SUM(gosterim) AS gosterim, SUM(kurulum) AS kurulum FROM tiktok_gun WHERE gun >= ? AND gun <= ? GROUP BY kampanya", lo, hi),
    oku(db, "SELECT kampanya, ulke, SUM(harcama) AS harcama, SUM(gosterim) AS gosterim, SUM(tiklama) AS tik, SUM(donusum) AS kuran FROM tiktok_ulke WHERE gun >= ? AND gun <= ? GROUP BY kampanya, ulke", lo, hi),
    oku(db, "SELECT kampanya, ad, SUM(harcama) AS harcama, SUM(gosterim) AS gosterim, SUM(tiklama) AS tik, SUM(kurulum) AS kuran FROM tiktok_reklam WHERE gun >= ? AND gun <= ? GROUP BY kampanya, ad", lo, hi),
    oku(db, "SELECT veri FROM pano_meta_onbellek WHERE son_cekim > 0"),
    oku(db, "SELECT kampanya_ad, ad, SUM(maliyet_micro) AS m, SUM(gosterim) AS gosterim, SUM(tiklama) AS tik, SUM(donusum) AS kuran FROM pano_googleads_video WHERE gun >= ? AND gun <= ? GROUP BY kampanya_ad, ad", lo, hi),
    oku(db, "SELECT ad, SUM(gosterim) AS gosterim, SUM(maliyet_micro) AS m, SUM(tiklama) AS tik, SUM(donusum_sayi) AS d FROM pano_googleads_kurulum WHERE donusum = '' AND gun >= ? AND gun <= ? GROUP BY ad", lo, hi),
    oku(db, ACAN_SQL, FARK, Date.parse((lo < ACAN_ILK ? ACAN_ILK : lo) + "T00:00:00Z") - FARK, Date.parse(hi + "T00:00:00Z") + GUN - FARK)]);
  const tkGun = await tiktokGunleri(db);
  const tad = new Map(tg.map((x) => [x.kampanya, x]));
  for (const x of tg) kmp("tiktok", x.ad).gosterim = x.gosterim;
  // iPhone'da 0 = "henüz bildirilmedi" (Apple gecikmesi) → boş
  for (const x of tu) { const k = tad.get(x.kampanya); if (!k || !(x.harcama > 0 || x.tik > 0)) continue; const bos = iphoneMu(k.ad) && !x.kuran; topla(kmp("tiktok", k.ad).ulke, x.ulke, { harcama: x.harcama, gosterim: x.gosterim, tik: x.tik, kuran: bos ? null : x.kuran, acan: null }); }
  for (const x of tr) { const k = tad.get(x.kampanya); if (!k || !(x.harcama > 0 || x.tik > 0)) continue; topla(kmp("tiktok", k.ad).video, videoAd(x.ad), { harcama: x.harcama, gosterim: x.gosterim, tik: x.tik, kuran: iphoneMu(k.ad) && !x.kuran ? null : x.kuran }); }
  for (const s of mo) { let v; try { v = JSON.parse(s.veri); } catch (e) { continue; }
    const ad = new Map([...(v.kampanyalar || []).map((k) => [String(k.id), k.ad]), ...Object.entries(META_AD)]), ici = (r) => r.gun >= lo && r.gun <= hi && ad.get(r.kampanya), sayilir = new Set((v.gunluk || []).filter((r) => ici(r) && r.indirme > 0).map((r) => r.kampanya));
    for (const r of (v.gunluk || []).filter(ici)) kmp("meta", ad.get(r.kampanya)).gosterim += r.gosterim || 0;
    const sat = (r) => ({ harcama: r.harcama, gosterim: r.gosterim, tik: r.linkTiklama ?? r.tiklama, kuran: sayilir.has(r.kampanya) ? r.indirme : null });
    for (const r of (v.setler || []).filter(ici)) topla(kmp("meta", ad.get(r.kampanya)).ulke, r.setAdi || "Adsız", { ...sat(r), acan: null });
    for (const r of (v.reklamlar || []).filter(ici)) topla(kmp("meta", ad.get(r.kampanya)).video, r.reklamAdi || "Adsız", sat(r)); }
  for (const x of gk) kmp("google", x.ad).gosterim = x.gosterim;
  for (const x of gv) topla(kmp("google", x.kampanya_ad).video, x.ad, { harcama: x.m / 1e6, gosterim: x.gosterim, tik: x.tik, kuran: x.kuran });
  // Google harcamasının videoya bağlanmayan kısmı yazı ve görsel reklamlardır → ayrı satır (toplam kampanya harcamasına eşit olsun)
  for (const x of gk) { const v = kmp("google", x.ad).video, l = [...v.values()], t = (k) => l.reduce((a, y) => a + (y[k] || 0), 0); if (l.length && x.m / 1e6 - t("harcama") > 0.5) v.set("Yazı, görsel ve diğer", { harcama: x.m / 1e6 - t("harcama"), gosterim: Math.max(0, x.gosterim - t("gosterim")), tik: Math.max(0, x.tik - t("tik")), kuran: Math.max(0, Math.round((x.d - t("kuran")) * 10) / 10) }); }
  // AÇAN ülke ülke: yalnız Android kampanyaları (iPhone'da oyuncu kampanyaya bağlanamaz)
  for (const r of ac) { if (r.p === "ios") continue; const kanal = kanalBul(r.kaynak, r.yon, new Date(r.g * GUN).toISOString().slice(0, 10), tkGun); if (kanal !== "tiktok" && kanal !== "meta") continue;
    const hedef = [...K.entries()].filter(([a, v]) => a.startsWith(kanal + "|") && !iphoneMu(a) && v.ulke.size).sort((a, b) => b[1].gosterim - a[1].gosterim)[0]; if (!hedef) continue;
    const u = kanal === "tiktok" ? r.ulke || "?" : bolgeBul(r.ulke), o = hedef[1].ulke.get(u);
    if (o) o.acan = (o.acan || 0) + r.n; else topla(hedef[1].ulke, u, { harcama: 0, gosterim: 0, tik: 0, kuran: null, acan: r.n }); }
  const liste = (m) => [...m.entries()].map(([ad, x]) => ({ ad, tl: Math.round((x.harcama || 0) * 100) / 100, gosterim: x.gosterim || 0, tik: x.tik || 0, kuran: x.kuran ?? null, acan: x.acan ?? null })).sort((a, b) => b.tl - a.tl || (b.acan || 0) - (a.acan || 0));
  return Object.fromEntries([...K.entries()].map(([a, v]) => [a, { gosterim: v.gosterim, ulkeler: liste(v.ulke), videolar: liste(v.video) }]));
}
