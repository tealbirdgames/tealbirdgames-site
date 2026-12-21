// PANO KAPANIS 1 (P11): oyun günü TELEFONUN saatine göre yazar; pano, AdMob ve reklam panelleri Türkiye gününe göre çalışır. Brezilya'da akşam oynanan bölüm
// Türkiye'de ertesi gündür ve yanlış güne yazılıyordu. Oyuncunun "bugünü" (istek saat diliminden) ile gelen satırlar Türkiye'nin bugününe çevrilir.
// Geçmiş günlerin satırlarına (çevrim dışı kuyruk) dokunulmaz: hangi saatte oynandığı bilinmez. SAF; saat dilimi yoksa ya da tanınmazsa hiçbir şey değişmez.
const gunDilim = (ms, dilim) => new Intl.DateTimeFormat("en-CA", { timeZone: dilim, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
export function gunTrYap(g, dilim, simdi) {
  if (!g || typeof g !== "object" || !dilim) return 0;
  let yerel, tr; try { yerel = gunDilim(simdi, dilim); tr = gunDilim(simdi, "Europe/Istanbul"); } catch (e) { return 0; }
  let n = 0;
  // Satış satırı Google Play raporunun günüyle (UTC) yazılır: rapor gelince aynı satış ikinci kez sayılmasın.
  const utc = gunDilim(simdi, "UTC");
  if (utc !== yerel && g.satin && Array.isArray(g.satin.satirlar)) for (const a of g.satin.satirlar) if (Array.isArray(a) && a[0] === yerel) { a[0] = utc; n++; }
  if (yerel === tr) return n;
  if (Array.isArray(g.kayitlar)) for (const k of g.kayitlar) if (k && k.gun === yerel) { k.gun = tr; n++; }
  for (const l of [g.reklam && g.reklam.satirlar, g.reklam && g.reklam.gelir]) if (Array.isArray(l)) for (const a of l) if (Array.isArray(a) && a[0] === yerel) { a[0] = tr; n++; }
  return n;
}
