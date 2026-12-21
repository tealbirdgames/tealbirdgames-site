// PANO D1 1 EK — oyuncunun canlı paketi: güncel / eski / bilinmiyor. İSTEMCİ DEĞİŞMEDİ: sunucuya zaten gelen veriyle çalışır.
// KAYNAK: oynama kaydındaki "surum" alanı = oyunun BK_SURUM etiketi (paketin index.html'inde yazılı; ör. gömülü iOS paketleri "SADE 5",
//         canlı production paketi w4d4448a0b5b1 "birlesik-24"). İstemci paket kimliğini (wXXXX) YOLLAMAZ; yalnız bu etiketi yollar.
// GÜNCEL ETİKET: düz ortam değişkeni GUNCEL_PAKET (gizli DEĞİL, wrangler.toml [vars]):  "w4d4448a0b5b1=birlesik-24,wa7bb87d320a7=birlesik-24"
//   (kimlik=etiket çiftleri, virgülle). Kimlik verilmezse yalnız etiket de olur: "birlesik-24".
// DENETİM: sunucu kendi statik dosyalarından /guncelleme/production.json ve android-production.json'u okur (D1'e dokunmaz). Oradaki "surum"
//   kimliği GUNCEL_PAKET'te yoksa (yeni paket terfi edildi, değişken güncellenmedi) pano uyarır ve o durumda "güncel" demez → "bilinmiyor".
export const PAKET = { degisken: "GUNCEL_PAKET", belgeler: ["/guncelleme/production.json", "/guncelleme/android-production.json"], bellekSn: 300,
  // PANO SÜRÜM 1: her platformun kanal belgesi + iki paket belgesi (paket.js canliBak ile aynı seçim: derleme test listesindeyse test, değilse production)
  kanallar: { ios: { kanal: "/guncelleme/kanal.json", test: "/guncelleme/test.json", production: "/guncelleme/production.json", on: "" },
    android: { kanal: "/guncelleme/kanal-android.json", test: "/guncelleme/android-test.json", production: "/guncelleme/android-production.json", on: "android-" } } };

export function paketAyar(deger) {
  const ciftler = String(deger || "").split(",").map((x) => x.trim()).filter(Boolean).map((x) => { const i = x.indexOf("="); return i < 0 ? [null, x] : [x.slice(0, i).trim(), x.slice(i + 1).trim()]; });
  const etiketler = [...new Set(ciftler.map((c) => c[1]).filter(Boolean))], kimlikler = new Map(ciftler.filter((c) => c[0]).map((c) => [c[0], c[1]]));
  return { etiketler, kimlikler };
}

// router: env'den ayar + (varsa) statik kanal belgeleriyle denetim. Sonuç 5 dk bellekte (her pano isteğinde altı statik okuma olmasın).
// PANO SÜRÜM 1: "güncel etiket" = ŞU AN bir kanal belgesinde duran paketlerin etiketleri (GUNCEL_PAKET'te kalmış eski kimliklerin etiketi değil:
//   ör. 12HIZ1 artık hiçbir belgede yok → eski). Belgeler okunamıyorsa (ASSETS yok) eskisi gibi GUNCEL_PAKET'teki bütün etiketler.
let bellek = null;
const ham = (j) => (j && typeof j === "object" ? j : null);
function belgeOzet(j, kimlikler) {
  if (!j) return null;
  const tam = (x) => (Number.isInteger(x) && x > 0 ? x : null);
  return { kimlik: typeof j.surum === "string" ? j.surum : null, etiket: typeof j.surum === "string" ? kimlikler.get(j.surum) || null : null, lo: tam(j.enDusukDerleme), hi: tam(j.enYuksekDerleme),
    durum: typeof j.durum === "string" ? j.durum : null, gomuluDerlemeler: Array.isArray(j.gomuluDerlemeler) ? j.gomuluDerlemeler.filter((x) => Number.isInteger(x)) : null };
}
export async function paketBilgi(env, simdi = Date.now(), P = PAKET) {
  const deger = String((env && env[P.degisken]) || "");
  if (bellek && bellek.ham === deger && simdi - bellek.zaman < P.bellekSn * 1000) return bellek.bilgi;
  const { etiketler, kimlikler } = paketAyar(deger), canli = [], kanallar = {};
  let denetim = "yok";
  if (env && env.ASSETS && typeof env.ASSETS.fetch === "function") {
    denetim = "tamam";
    const al = async (yol) => { try { const r = await env.ASSETS.fetch(new Request("https://pano.yerel" + yol)); if (!r.ok) return null; return ham(await r.json()); } catch { denetim = "okunamadi"; return null; } };
    for (const [platform, b] of Object.entries(P.kanallar || {})) {
      const k = await al(b.kanal), t = belgeOzet(await al(b.test), kimlikler), pr = belgeOzet(await al(b.production), kimlikler);
      kanallar[platform] = { liste: k && Array.isArray(k.test) ? k.test.filter((x) => Number.isInteger(x)) : [], kanalVar: !!k, test: t, production: pr };
      for (const [ad, o] of [[b.test, t], [b.production, pr]]) if (o && o.kimlik) canli.push({ belge: ad.split("/").pop(), kimlik: o.kimlik, etiket: o.etiket, platform });
      // 1.3.1 KANAL DOSYASI (kanal-1300-1): kanal belgesinde "dosya": { "<derleme>": "<ad>" } → o derleme <on><ad>.json okur (paket.js canliBak ile aynı)
      const dosya = {};
      if (k && k.dosya && typeof k.dosya === "object") for (const [d, ad] of Object.entries(k.dosya)) {
        if (!/^\d{1,6}$/.test(d) || typeof ad !== "string" || !/^[a-z0-9]{1,20}$/.test(ad)) continue;
        const yol = "/guncelleme/" + (b.on || "") + ad + ".json", o = belgeOzet(await al(yol), kimlikler);
        dosya[d] = { ad, belge: o };
        if (o && o.kimlik && !canli.some((c) => c.belge === yol.split("/").pop() && c.platform === platform)) canli.push({ belge: yol.split("/").pop(), kimlik: o.kimlik, etiket: o.etiket, platform });
      }
      kanallar[platform].dosya = dosya;
    }
  }
  const tanimsiz = canli.filter((c) => !c.etiket && kimlikler.size > 0);
  const uyari = !etiketler.length ? "GUNCEL_PAKET tanımlı değil: güncel paket bilinmiyor (wrangler.toml [vars])."
    : tanimsiz.length ? "canlı paket değişmiş (" + tanimsiz.map((c) => c.belge + " " + c.kimlik).join(", ") + ") ama GUNCEL_PAKET güncellenmemiş: güncel/eski ayrımı yapılmadı." : null;
  const canliEt = [...new Set(canli.map((c) => c.etiket).filter(Boolean))];
  const guncelEtiketler = uyari && tanimsiz.length ? [] : canli.length ? canliEt : etiketler;
  const bilgi = { sira: etiketler, guncelEtiketler, canli, kanallar, denetim, uyari };
  bellek = { ham: deger, zaman: simdi, bilgi };
  return bilgi;
}
// tek oyuncu: son oynama kaydının etiketi → durum
export function paketDurumu(surum, guncelEtiketler) {
  if (!surum || !guncelEtiketler || !guncelEtiketler.length) return "bilinmiyor";
  return guncelEtiketler.includes(surum) ? "guncel" : "eski";
}
