import { getir, sayi } from './gelir_ortak.mjs';
import { ILK_GUN, tarihler, aralikGrupla } from './gelir_aralik.mjs';
export const ADMOB_GEREKLI = ['ADMOB_ISTEMCI_ID', 'ADMOB_ISTEMCI_SIR', 'ADMOB_YENILEME_JETONU', 'ADMOB_YAYINCI', 'ADMOB_UYGULAMALAR'];
export function admobCoz(data) {
  if (!Array.isArray(data)) throw new Error('rapor-bicimi');
  const header = data.find(x => x.header)?.header, footer = data.find(x => x.footer)?.footer;
  const rows = data.filter(x => x.row).map(x => x.row);
  if (!header || !footer || footer.warnings?.length || Number(footer.matchingRowCount) !== rows.length) throw new Error('eksik-rapor');
  const para = header.localizationSettings?.currencyCode;
  if (para !== 'TRY') throw new Error('para-birimi');
  return rows.map(({ dimensionValues: d, metricValues: m }) => {
    const date = d.DATE?.value;
    if (!/^\d{8}$/.test(date) || !d.AD_UNIT?.value || !d.COUNTRY?.value || !d.FORMAT?.value) throw new Error('rapor-bicimi');
    return { gun: `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}`, ulke: d.COUNTRY.value, birim: (d.AD_UNIT.displayLabel || d.AD_UNIT.value) + ' · ' + d.FORMAT.value, tur: d.FORMAT.value, gosterim: sayi(m.IMPRESSIONS?.integerValue), eslesen: sayi(m.MATCHED_REQUESTS?.integerValue), tiklama: sayi(m.CLICKS?.integerValue), tutar: sayi(m.ESTIMATED_EARNINGS?.microsValue) / 1e6, para, adet: 0, indirme: 0, pay: 0, pay_para: '' };
  });
}
export async function googleJeton(env, fetcher = fetch) {
  const token = await getir(fetcher, 'https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'refresh_token', client_id: env.ADMOB_ISTEMCI_ID, client_secret: env.ADMOB_ISTEMCI_SIR, refresh_token: env.ADMOB_YENILEME_JETONU }) });
  if (!token.ok) throw new Error('oauth-' + token.status);
  const { access_token } = await token.json(); if (!access_token) throw new Error('oauth-yanit');
  return access_token;
}
export const ADMOB_VARSAYILAN_SD = 'America/Los_Angeles';
// Hesabın rapor saat dilimi (accounts.get → reportingTimeZone). Hata ya da geçersiz değer: null (istek eskisi gibi Pasifik saatiyle gider).
export async function admobSaatDilimi(env, token, fetcher = fetch) {
  try {
    const r = await getir(fetcher, `https://admob.googleapis.com/v1/accounts/${env.ADMOB_YAYINCI}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) return null;
    const tz = String((await r.json()).reportingTimeZone || '');
    return /^[A-Za-z]+(\/[A-Za-z0-9_+-]+){1,2}$/.test(tz) ? tz : null;
  } catch { return null; }
}
export async function admobCek(env, bugun, fetcher = fetch, days = tarihler(ILK_GUN, bugun), yalnizPasifik = false) {
  const access_token = await googleJeton(env, fetcher);
  const date = g => { const [year, month, day] = g.split('-').map(Number); return { year, month, day }; };
  const apps = env.ADMOB_UYGULAMALAR.split(',').map(x => x.trim()).filter(Boolean);
  if (!apps.length || apps.some(x => !/^ca-app-pub-\d+~\d+$/.test(x)) || !/^pub-\d+$/.test(env.ADMOB_YAYINCI)) throw new Error('uygulama-ayari');
  // PANO ADMOB BUGÜN 2: rapor günü hesabın saat diliminde (AdMob sitesindeki "Bugün" ile aynı). Okunamazsa eskisi gibi Pasifik.
  let saatDilimi = yalnizPasifik ? null : await admobSaatDilimi(env, access_token, fetcher);
  // AdMob API timeZone alanında yalnız Pasifik'i kabul ediyor (başkası 400). Hesap saat dilimi için alan GÖNDERİLMEZ (hesap varsayılanı);
  // o da 400 alırsa eskisi gibi Pasifik'le baştan çekilir.
  const cekRapor = (group, sd) => getir(fetcher, `https://admob.googleapis.com/v1/accounts/${env.ADMOB_YAYINCI}/networkReport:generate`, { method: 'POST', headers: { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ reportSpec: { dateRange: { startDate: date(group[0]), endDate: date(group.at(-1)) }, dimensions: ['DATE', 'COUNTRY', 'AD_UNIT', 'FORMAT'], metrics: ['ESTIMATED_EARNINGS', 'IMPRESSIONS', 'MATCHED_REQUESTS', 'CLICKS'], dimensionFilters: [{ dimension: 'APP', matchesAny: { values: apps } }], ...(sd && sd !== ADMOB_VARSAYILAN_SD ? {} : { timeZone: ADMOB_VARSAYILAN_SD }), localizationSettings: { currencyCode: 'TRY', languageCode: 'tr-TR' }, maxReportRows: 100000 } }) });
  const rows = [];
  for (const group of aralikGrupla(days)) {
  let r = await cekRapor(group, saatDilimi);
  if (!r.ok && r.status === 400 && saatDilimi && saatDilimi !== ADMOB_VARSAYILAN_SD) { saatDilimi = null; return admobCek(env, bugun, fetcher, days, true); }
  if (!r.ok) throw new Error('admob-' + r.status);
  rows.push(...admobCoz(await r.json()));
  }
  return { rows, eksikGunler: [], saatDilimi: saatDilimi || ADMOB_VARSAYILAN_SD };
}
