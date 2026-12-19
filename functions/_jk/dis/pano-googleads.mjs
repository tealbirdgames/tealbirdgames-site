// PANO GOOGLEADS 1 — GET: önbellekteki Google Ads raporu (30 dk'dan eskiyse yeniler). POST: "Yenile" (en sık dakikada bir çekim).
import { panoYetki } from '../lib/pano.mjs';
import { gadsApiTazele } from '../lib/gads_api.mjs';
import { GADS_BAGLANTI, gadsCek, gadsEksik, gadsMulk, gadsOnbellek, gadsRapor } from '../lib/gelir_googleads.mjs';

const reply = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'x-pano-anahtar, x-yonetici-anahtar' } });

export async function onRequest({ request, env }) {
  const headers = Object.fromEntries(request.headers);
  const refused = panoYetki(headers, { panoAnahtar: env.PANO_ANAHTAR, yoneticiAnahtar: env.YONETICI_ANAHTAR });
  if (refused) return reply(refused.govde, refused.durum);
  if (!['GET', 'POST'].includes(request.method)) return reply({ ok: false, mesaj: 'Yöntem desteklenmiyor.' }, 405);
  const url = new URL(request.url);
  if (request.method === 'POST' && headers.origin && headers.origin !== url.origin) return reply({ ok: false, mesaj: 'Kaynak geçersiz.' }, 403);
  const eksik = gadsEksik(env);
  if (eksik.length) return reply({ ok: true, bagli: false, eksik, baglantiGunu: GADS_BAGLANTI, mesaj: 'Eksik ayar: ' + eksik.join(', ') });
  const db = env.VERITABANI;
  if (!db) return reply({ ok: false, mesaj: 'Veritabanı bağlantısı bulunamadı.' }, 503);
  const mulk = gadsMulk(env);
  try {
    // PANO TAM 1: Google Ads'in kendi sayıları (kurulum dahil) API'den; GA4 yalnız "yeni kullanıcı" ve yedek
    const [cache, gads] = await Promise.all([gadsOnbellek(db, mulk, () => gadsCek(env), { force: request.method === 'POST' }), gadsApiTazele(db, env, { enAzDk: request.method === 'POST' ? 1 : 5 }).catch(() => ({ ok: false, hata: 'gads-beklenmeyen' }))]);
    const ortak = { ok: true, gads, bagli: true, mulk, baglantiGunu: GADS_BAGLANTI, hata: cache.hata, hataKodu: cache.hata ? cache.hataKodu : '', bekle: cache.bekle };
    if (!cache.veri) return reply({ ...ortak, mevcut: false });
    return reply({ ...ortak, mevcut: true, eski: cache.eski, sonCekim: cache.sonCekim, rapor: gadsRapor(cache.veri) });
  } catch { return reply({ ok: false, mesaj: 'Google Ads raporu okunamadı. D1 şemasını (sema/pano_googleads.sql) kontrol edin.' }, 503); }
}
