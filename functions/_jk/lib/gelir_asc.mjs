import { getir, sayi } from './gelir_ortak.mjs';
import { ILK_GUN, tarihler } from './gelir_aralik.mjs';
export const ASC_GEREKLI = ['ASC_ISSUER', 'ASC_ANAHTAR_ID', 'ASC_P8', 'ASC_SATICI', 'ASC_UYGULAMA_SKU'];
const b64 = bytes => btoa(String.fromCharCode(...bytes)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
export async function ascJwt(env, now = Date.now()) {
  const pem = env.ASC_P8.replace(/\\n/g, '\n').replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, '');
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), c => c.charCodeAt(0)), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const enc = obj => b64(new TextEncoder().encode(JSON.stringify(obj)));
  const data = enc({ alg: 'ES256', kid: env.ASC_ANAHTAR_ID, typ: 'JWT' }) + '.' + enc({ iss: env.ASC_ISSUER, iat: Math.floor(now / 1000) - 30, exp: Math.floor(now / 1000) + 600, aud: 'appstoreconnect-v1' });
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(data));
  return data + '.' + b64(new Uint8Array(sig));
}
const iap = new Set(['IA1', 'IA1-M', 'IA9', 'IA9-M', 'IAY', 'IAY-M', 'FI1']);
const downloads = new Set(['1', '1F', '1T', 'F1']);
export function ascTsv(text, date, appSku) {
  const lines = text.replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/), head = lines.shift().split('\t');
  const required = ['SKU', 'Parent Identifier', 'Product Type Identifier', 'Units', 'Customer Price', 'Developer Proceeds', 'Customer Currency', 'Currency of Proceeds', 'Country Code'];
  const eksik = required.filter(k => !head.includes(k)); if (eksik.length) throw new Error('rapor-bicimi-sutun-' + eksik.length + '-' + head.length);
  return lines.filter(Boolean).flatMap(line => {
    const cells = line.split('\t'); if (cells.length < required.length || cells.length > head.length + 2) throw new Error('rapor-bicimi-satir-' + cells.length + '-' + head.length);
    while (cells.length < head.length) cells.push('');
    const r = Object.fromEntries(head.map((h, i) => [h, cells[i]])), t = r['Product Type Identifier'];
    const sale = iap.has(t) && r['Parent Identifier'] === appSku;
    const download = downloads.has(t) && r.SKU === appSku && sayi(r['Customer Price']) === 0;
    if (!sale && !download) return [];
    const n = sayi(r.Units), price = sayi(r['Customer Price']), pay = sayi(r['Developer Proceeds']);
    if (sale && (!/^[A-Z]{3}$/.test(r['Customer Currency']) || !/^[A-Z]{3}$/.test(r['Currency of Proceeds']))) throw new Error('para-birimi');
    // Apple can encode refund sign in Units and/or price: apply it exactly once.
    const amount = p => n < 0 ? -Math.abs(n * p) : n * p;
    return [{ gun: date, ulke: r['Country Code'], birim: r.SKU, tur: sale ? 'iap' : 'indirme', adet: sale ? n : 0, indirme: download ? n : 0, tutar: sale ? amount(price) : 0, para: sale ? r['Customer Currency'] : '', pay: sale ? amount(pay) : 0, pay_para: sale ? r['Currency of Proceeds'] : '', gosterim: 0, eslesen: 0, tiklama: 0 }];
  });
}
export async function ascGun(env, date, jwt, fetcher = fetch) {
  const q = new URLSearchParams({ 'filter[frequency]': 'DAILY', 'filter[reportType]': 'SALES', 'filter[reportSubType]': 'SUMMARY', 'filter[reportDate]': date, 'filter[vendorNumber]': env.ASC_SATICI, 'filter[version]': '1_0' });
  const r = await getir(fetcher, 'https://api.appstoreconnect.apple.com/v1/salesReports?' + q, { headers: { Authorization: `Bearer ${jwt}`, Accept: 'application/a-gzip' } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('asc-' + r.status);
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (bytes[0] !== 31 || bytes[1] !== 139) throw new Error('gzip-bicimi');
  const text = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  return ascTsv(text, date, env.ASC_UYGULAMA_SKU);
}
export async function ascCek(env, bugun, fetcher = fetch, days = tarihler(ILK_GUN, bugun)) {
  const jwt = await ascJwt(env), rows = [], eksikGunler = [];
  // Three requests at a time: below Workers' six simultaneous connections.
  for (let i = 0; i < days.length; i += 3) {
    const values = await Promise.all(days.slice(i, i + 3).map(async d => [d, await ascGun(env, d, jwt, fetcher)]));
    for (const [d, r] of values) if (r === null) eksikGunler.push(d); else rows.push(...r);
  }
  return { rows, eksikGunler };
}
