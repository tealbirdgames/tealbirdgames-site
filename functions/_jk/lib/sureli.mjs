// PANO REKLAM BAĞLANTI 2 — süreli bekleme: iş ms içinde bitmezse yanıt beklemeden döner ({yapildi:false, neden:'suruyor'}),
// iş waitUntil ile arka planda sürer (Cloudflare). İşin hatası yutulur (çekim işlevleri hatayı kendi durum satırına yazar).
export async function sureli(is, ms, waitUntil) {
  let t; const zaman = new Promise((r) => { t = setTimeout(() => r({ yapildi: false, neden: "suruyor" }), ms); });
  const guvenli = is.catch(() => ({ yapildi: true, ok: false, hata: "beklenmeyen" }));
  const s = await Promise.race([guvenli, zaman]); clearTimeout(t);
  if (s && s.neden === "suruyor" && waitUntil) waitUntil(guvenli);
  return s;
}
export const BEKLE_MS = 20000;      // panoda "Yenile" çekimi en çok bu kadar beklenir; uzarsa arka planda sürer, eski veri döner
