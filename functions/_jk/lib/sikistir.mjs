// PANO KAPANIS 1 (P25): D1 tek değer sınırı 2 MB. Oyuncu arttıkça günlük özet (20.12: 535 KB) ve kart listesi büyür; büyük metin gzip + base64 saklanır (~10 kat küçük).
// Küçük metin olduğu gibi kalır; eski (sıkıştırılmamış) satırlar aynen okunur.
export const SIKISTIR = { esik: 500000, enCok: 1800000 };
export async function paketle(metin, S = SIKISTIR) {
  if (metin.length <= S.esik) return metin;
  const b = new Uint8Array(await new Response(new Blob([metin]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
  let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768));
  return "gz:" + btoa(s);
}
export async function coz(metin) {      // saklanan metin → nesne (bozuksa hata atar)
  if (typeof metin !== "string" || !metin.startsWith("gz:")) return JSON.parse(metin);
  const b = Uint8Array.from(atob(metin.slice(3)), (c) => c.charCodeAt(0));
  return JSON.parse(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
}
