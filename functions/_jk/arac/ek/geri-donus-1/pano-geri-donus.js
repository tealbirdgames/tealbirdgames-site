// PANO GERİ DÖNÜŞ 1 — /api/pano-geri-donus  (Raporlar › Geri dönüşler)
//   GET ?gun=90[&taze=1]  (pano anahtarı) → son N kayıt gününün kohortu; oyuncu kimliği yok (lib/geri_donus.mjs).
import { panoYetki } from '../../lib/pano.mjs';
import { geriDonusOku } from '../../lib/geri_donus.mjs';
import { kurAl } from '../../lib/sade.mjs';
import { kurOku } from '../../lib/kur.mjs';

const reply = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'x-pano-anahtar, x-yonetici-anahtar' } });

export async function onRequest({ request, env }) {
  const headers = Object.fromEntries(request.headers);
  const refused = panoYetki(headers, { panoAnahtar: env.PANO_ANAHTAR, yoneticiAnahtar: env.YONETICI_ANAHTAR });
  if (refused) return reply(refused.govde, refused.durum);
  if (request.method !== 'GET') return reply({ ok: false, mesaj: 'Yöntem desteklenmiyor.' }, 405);
  const db = env.VERITABANI;
  if (!db) return reply({ ok: false, mesaj: 'Veritabanı bağlantısı bulunamadı.' }, 503);
  const url = new URL(request.url);
  let kur = kurAl(env); try { kur = (await kurOku(db, Date.now(), { yedekUsd: kur })).usd || kur; } catch { /* yedek kur */ }
  try { return reply(await geriDonusOku(db, Date.now(), url.searchParams.get('gun'), url.searchParams.get('taze') === '1', kur)); }
  catch { return reply({ ok: false, mesaj: 'Geri dönüş verisi okunamadı.' }, 503); }
}
