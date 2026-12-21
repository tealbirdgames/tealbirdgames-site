export const TTL = 6 * 3600_000;
// PANO ADMOB BUGÜN 1: AdMob bugünü gün içinde dolar → saatte bir yenilenir (App Store günlük rapor: 6 saat)
export const TTL_KAYNAK = { admob: 9 * 60_000 };      // PANO YENİLE 1: pano açıkken 10 dakikada bir sorulur → her soruda gerçekten tazelenir
export const ttlAl = (kaynak) => TTL_KAYNAK[kaynak] || TTL;
export const gun = (ms = Date.now(), tz = 'America/Los_Angeles') => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
export const kaydir = (g, n) => new Date(Date.parse(g + 'T12:00:00Z') + n * 86400_000).toISOString().slice(0, 10);
export const gunler = g => Array.from({ length: 30 }, (_, i) => kaydir(g, -i));
export function sayi(v) { if (v === undefined || v === null || String(v).trim() === '' || !Number.isFinite(Number(v))) throw new Error('rapor-bicimi'); return Number(v); }
export async function getir(fetcher, url, init = {}) {
  return fetcher(url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(15000) });
}
export function toplam(rows) {
  const o = { adet: 0, indirme: 0, gosterim: 0, eslesen: 0, tiklama: 0, tutar: {}, pay: {}, ecpm: {} };
  for (const r of rows) {
    o.adet += r.adet || 0; o.indirme += r.indirme || 0; o.gosterim += r.gosterim || 0; o.eslesen += r.eslesen || 0; o.tiklama += r.tiklama || 0;
    if (r.para) o.tutar[r.para] = (o.tutar[r.para] || 0) + r.tutar;
    if (r.pay_para) o.pay[r.pay_para] = (o.pay[r.pay_para] || 0) + r.pay;
  }
  for (const [p, v] of Object.entries(o.tutar)) o.ecpm[p] = o.gosterim ? v * 1000 / o.gosterim : null;
  return o;
}
export function ozet(rows, bugun) {
  const grup = key => Object.entries(Object.groupBy(rows, r => r[key])).map(([ad, r]) => ({ ad, ...toplam(r) }));
  return { donemler: [1, 7, 30].map(n => ({ gun: n, ...toplam(rows.filter(r => r.gun >= kaydir(bugun, 1 - n) && r.gun <= bugun)) })), ulkeler: grup('ulke'), birimler: grup('birim') };
}
