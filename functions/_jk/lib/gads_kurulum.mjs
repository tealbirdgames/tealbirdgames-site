// PANO GOOGLEADS KURULUM 1 (17.12.2026): Google Ads hesabının kendi saydığı harcama / tık / dönüşüm (kurulum, satın alma).
// Kaynak: hesabın içinde saatte bir çalışan Google Ads betiği (araclar/googleads-betik.js) → POST /api/pano-googleads-kurulum.
// Google Ads API geliştirici jetonu YOK; bu yol jetonsuz çalışır. Yetki: x-gads-anahtar = env.GADS_BETIK_ANAHTAR (sabit zamanlı karşılaştırma).
// Tablolar: sema/pano_googleads_kurulum.sql. Anahtar (gun, kampanya, donusum); donusum = '' satırı kampanyanın gün toplamıdır.
// Yazma: yalnız değişen satırlar yazılır, gönderilen tarih aralığında artık gelmeyen satırlar silinir (D1 yazma sayısı düşük kalır).

export const GADS_KURULUM_YOLU = "/api/pano-googleads-kurulum";
export const GK = {
  anahtarEnAz: 24,
  govdeEnCok: 1024 * 1024,      // 1 MiB
  satirEnCok: 6000,             // kampanya ve dönüşüm satırı, her biri
  gunEnCok: 400,                // gönderilen aralık en çok bu kadar gün
  metinEnCok: 200,
  tazeSaat: 3                   // panoda bundan eski veri "bekleniyor" sayılır
};

const GUN_RE = /^\d{4}-\d{2}-\d{2}$/;
const gunGecerli = (g) => typeof g === "string" && GUN_RE.test(g) && new Date(g + "T00:00:00Z").toISOString().slice(0, 10) === g;
const yazi = new TextEncoder();

// sabit zamanlı karşılaştırma: iki tarafın SHA-256 özeti karşılaştırılır (uzunluk da sızmaz)
export async function anahtarDogru(gelen, beklenen, A = GK) {
  const b = String(beklenen || ""), g = String(gelen || "");
  if (b.length < A.anahtarEnAz || !g) return false;
  const [x, y] = await Promise.all([crypto.subtle.digest("SHA-256", yazi.encode(g)), crypto.subtle.digest("SHA-256", yazi.encode(b))]);
  const u = new Uint8Array(x), v = new Uint8Array(y); let f = 0;
  for (let i = 0; i < u.length; i++) f |= u[i] ^ v[i];
  return f === 0;
}

const metin = (s, A) => { const t = String(s ?? "").trim(); return t.length && t.length <= A.metinEnCok ? t : null; };
const sayi = (n, tam = false) => { const x = Number(n); return Number.isFinite(x) && x >= 0 && x < 1e15 && (!tam || Number.isInteger(x)) ? x : null; };

// gövde doğrulama → { ok, veri } | { ok:false, hata }
export function govdeDogrula(g, A = GK) {
  if (!g || typeof g !== "object" || Array.isArray(g)) return { ok: false, hata: "gövde nesne değil" };
  const para = String(g.para || "").toUpperCase();
  if (!/^[A-Z]{3}$/.test(para)) return { ok: false, hata: "para birimi geçersiz" };
  if (!gunGecerli(g.baslangic) || !gunGecerli(g.bitis) || g.baslangic > g.bitis) return { ok: false, hata: "tarih aralığı geçersiz" };
  if ((Date.parse(g.bitis) - Date.parse(g.baslangic)) / 86400000 >= A.gunEnCok) return { ok: false, hata: "tarih aralığı çok uzun" };
  const k = Array.isArray(g.kampanyalar) ? g.kampanyalar : null, d = Array.isArray(g.donusumler) ? g.donusumler : [];
  if (!k) return { ok: false, hata: "kampanyalar yok" };
  if (k.length > A.satirEnCok || d.length > A.satirEnCok) return { ok: false, hata: "çok fazla satır" };
  const ici = (x) => gunGecerli(x) && x >= g.baslangic && x <= g.bitis;
  const kl = [], dl = [], anah = new Set();
  for (const [i, x] of k.entries()) {
    const r = { gun: x && x.gun, kampanya: metin(x && x.kampanyaId, A), ad: metin(x && x.kampanya, A), durum: metin(x && x.durum, A) || "",
      maliyet: sayi(x && x.maliyetMicro, true), tik: sayi(x && x.tiklama, true), gosterim: sayi(x && x.gosterim, true), donusum: sayi(x && x.donusum), tum: sayi(x && x.tumDonusum) };
    if (!ici(r.gun) || !r.kampanya || !r.ad || [r.maliyet, r.tik, r.gosterim, r.donusum, r.tum].includes(null)) return { ok: false, hata: "kampanya satırı " + i + " geçersiz" };
    const a = r.gun + "|" + r.kampanya + "|"; if (anah.has(a)) return { ok: false, hata: "kampanya satırı " + i + " tekrar" }; anah.add(a);
    kl.push(r);
  }
  for (const [i, x] of d.entries()) {
    const r = { gun: x && x.gun, kampanya: metin(x && x.kampanyaId, A), ad: metin(x && x.kampanya, A), donusumAd: metin(x && x.ad, A), kategori: metin(x && x.kategori, A) || "",
      donusum: sayi(x && x.donusum), tum: sayi(x && x.tumDonusum) };
    if (!ici(r.gun) || !r.kampanya || !r.ad || !r.donusumAd || r.donusum === null || r.tum === null) return { ok: false, hata: "dönüşüm satırı " + i + " geçersiz" };
    const a = r.gun + "|" + r.kampanya + "|" + r.donusumAd; if (anah.has(a)) return { ok: false, hata: "dönüşüm satırı " + i + " tekrar" }; anah.add(a);
    dl.push(r);
  }
  return { ok: true, veri: { para, baslangic: g.baslangic, bitis: g.bitis, hesap: metin(g.hesap, A) || "", saatDilimi: metin(g.saatDilimi, A) || "", kampanyalar: kl, donusumler: dl } };
}

const SUTUN = ["gun", "kampanya", "donusum", "ad", "durum", "kategori", "para", "maliyet_micro", "tiklama", "gosterim", "donusum_sayi", "tum_donusum", "zaman"];
const satirAnahtar = (r) => r.gun + "|" + r.kampanya + "|" + r.donusum;
const ayni = (a, b) => SUTUN.slice(3, 12).every((s) => String(a[s] ?? "") === String(b[s] ?? ""));

// D1'e yaz: yalnız değişenler + aralıkta artık gelmeyenleri sil + son alım bilgisi
export async function gadsKurulumYaz(db, v, simdi) {
  const yeni = [
    ...v.kampanyalar.map((r) => ({ gun: r.gun, kampanya: r.kampanya, donusum: "", ad: r.ad, durum: r.durum, kategori: "", para: v.para, maliyet_micro: r.maliyet, tiklama: r.tik, gosterim: r.gosterim, donusum_sayi: r.donusum, tum_donusum: r.tum, zaman: simdi })),
    ...v.donusumler.map((r) => ({ gun: r.gun, kampanya: r.kampanya, donusum: r.donusumAd, ad: r.ad, durum: "", kategori: r.kategori, para: v.para, maliyet_micro: 0, tiklama: 0, gosterim: 0, donusum_sayi: r.donusum, tum_donusum: r.tum, zaman: simdi }))
  ];
  const eski = (await db.prepare("SELECT " + SUTUN.join(", ") + " FROM pano_googleads_kurulum WHERE gun >= ? AND gun <= ?").bind(v.baslangic, v.bitis).all()).results || [];
  const em = new Map(eski.map((r) => [satirAnahtar(r), r])), ym = new Set(yeni.map(satirAnahtar));
  const yaz = yeni.filter((r) => { const e = em.get(satirAnahtar(r)); return !e || !ayni(e, r); });
  const sil = eski.filter((r) => !ym.has(satirAnahtar(r)));
  // D1 çağrı başına sorgu sayısı sınırlı (ücretsiz planda 50): satırlar JSON olarak tek parametreyle, parça parça yazılır
  const st = [], PARCA = 250;
  for (let i = 0; i < yaz.length; i += PARCA)
    st.push(db.prepare("INSERT INTO pano_googleads_kurulum (" + SUTUN.join(", ") + ") SELECT " + SUTUN.map((c) => "json_extract(value, '$." + c + "')").join(", ")
      + " FROM json_each(?) WHERE true ON CONFLICT (gun, kampanya, donusum) DO UPDATE SET " + SUTUN.slice(3).map((c) => c + " = excluded." + c).join(", "))
      .bind(JSON.stringify(yaz.slice(i, i + PARCA))));
  for (let i = 0; i < sil.length; i += PARCA)
    st.push(db.prepare("DELETE FROM pano_googleads_kurulum WHERE gun || '|' || kampanya || '|' || donusum IN (SELECT value FROM json_each(?))")
      .bind(JSON.stringify(sil.slice(i, i + PARCA).map(satirAnahtar))));
  st.push(db.prepare("INSERT INTO pano_googleads_kurulum_meta (id, son_alim, para, hesap, saat_dilimi, baslangic, bitis, satir) VALUES (1, ?, ?, ?, ?, ?, ?, ?)"
    + " ON CONFLICT (id) DO UPDATE SET son_alim = excluded.son_alim, para = excluded.para, hesap = excluded.hesap, saat_dilimi = excluded.saat_dilimi, baslangic = excluded.baslangic, bitis = excluded.bitis, satir = excluded.satir")
    .bind(simdi, v.para, v.hesap, v.saatDilimi, v.baslangic, v.bitis, yeni.length));
  await db.batch(st);
  return { yazilan: yaz.length, silinen: sil.length, ayni: yeni.length - yaz.length, toplam: yeni.length };
}

export async function gadsKurulumOku(db, lo, hi) {
  const meta = await db.prepare("SELECT son_alim, para, hesap, saat_dilimi, baslangic, bitis, satir FROM pano_googleads_kurulum_meta WHERE id = 1").first();
  const satirlar = (await db.prepare("SELECT " + SUTUN.slice(0, 12).join(", ") + " FROM pano_googleads_kurulum WHERE gun >= ? AND gun <= ? ORDER BY gun, kampanya, donusum").bind(lo, hi).all()).results || [];
  return { meta: meta || null, satirlar };
}

// PANO TAM 1: bir kampanyanın dönüşüm satırlarından KURULUM. Google aynı kişiyi hem "kurulum" (Play) hem "first_open" olarak verebilir → toplanmaz:
// Android'de Play kurulumu, yoksa first_open; iPhone'da first_open. Ana dönüşüm (conversions) varsa o, yoksa all_conversions.
export function kurulumSay(satirlar, iphone = false) {
  const l = (satirlar || []).filter((x) => x.donusum !== "" && donusumTuru(x.donusum, x.kategori) === "kurulum"), ilk = (x) => /first.?open|ilk a[çc]/i.test(x.donusum);
  const a = l.filter((x) => ilk(x) === !!iphone), s = a.length ? a : l, t = (k) => s.reduce((n, x) => n + (Number(x[k]) || 0), 0);
  return t("donusum_sayi") || t("tum_donusum");
}
// dönüşüm adı/kategorisi → "kurulum" | "satin" | "" (Play kurulumu, iOS first_open = kurulum; in_app_purchase = satın alma)
export function donusumTuru(ad, kategori) {
  const a = String(ad || "").toLowerCase(), k = String(kategori || "").toUpperCase();
  if (k === "PURCHASE" || /purchase|in_app|satın|satin/.test(a)) return "satin";
  if (k === "DOWNLOAD" || /install|first_open|first open|kurulum|yükleme|yukleme/.test(a)) return "kurulum";
  return "";
}
