// PANO GOOGLEADS KURULUM 1 — POST: Google Ads betiği (araclar/googleads-betik.js) saatte bir günlük kampanya + dönüşüm satırlarını gönderir.
//   Yetki: x-gads-anahtar = env.GADS_BETIK_ANAHTAR (en az 24 karakter; yoksa ya da yanlışsa 401). Pano anahtarı POST'ta geçmez.
// GET: pano yetkisiyle (x-pano-anahtar) okunur. ?baslangic=YYYY-MM-DD&bitis=YYYY-MM-DD (varsayılan son 7 gün).
import { panoYetki } from '../lib/pano.mjs';
import { GK, anahtarDogru, govdeDogrula, gadsKurulumYaz, gadsKurulumOku } from '../lib/gads_kurulum.mjs';

const reply = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
const GUN = /^\d{4}-\d{2}-\d{2}$/;

export async function onRequest({ request, env }) {
  const db = env.VERITABANI;
  if (request.method === 'POST') {
    if (!(await anahtarDogru(request.headers.get('x-gads-anahtar'), env.GADS_BETIK_ANAHTAR))) return reply({ ok: false, mesaj: 'Anahtar yanlış.' }, 401);
    const boy = Number(request.headers.get('content-length') || 0);
    if (boy > GK.govdeEnCok) return reply({ ok: false, mesaj: 'Gövde çok büyük.' }, 413);
    const metin = await request.text();
    if (metin.length > GK.govdeEnCok) return reply({ ok: false, mesaj: 'Gövde çok büyük.' }, 413);
    let govde; try { govde = JSON.parse(metin); } catch { return reply({ ok: false, mesaj: 'JSON okunamadı.' }, 400); }
    const d = govdeDogrula(govde);
    if (!d.ok) return reply({ ok: false, mesaj: d.hata }, 400);
    if (!db) return reply({ ok: false, mesaj: 'Veritabanı bağlantısı bulunamadı.' }, 503);
    try { return reply({ ok: true, ...(await gadsKurulumYaz(db, d.veri, Date.now())) }); }
    catch { return reply({ ok: false, mesaj: 'Yazılamadı. D1 şemasını (sema/pano_googleads_kurulum.sql) kontrol edin.' }, 503); }
  }
  if (request.method !== 'GET') return reply({ ok: false, mesaj: 'Yöntem desteklenmiyor.' }, 405);
  const refused = panoYetki(Object.fromEntries(request.headers), { panoAnahtar: env.PANO_ANAHTAR, yoneticiAnahtar: env.YONETICI_ANAHTAR });
  if (refused) return reply(refused.govde, refused.durum);
  if (!db) return reply({ ok: false, mesaj: 'Veritabanı bağlantısı bulunamadı.' }, 503);
  const u = new URL(request.url), bugun = new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
  const lo = GUN.test(u.searchParams.get('baslangic') || '') ? u.searchParams.get('baslangic') : new Date(Date.parse(bugun) - 6 * 86400000).toISOString().slice(0, 10);
  const hi = GUN.test(u.searchParams.get('bitis') || '') ? u.searchParams.get('bitis') : bugun;
  if (lo > hi || Date.parse(hi) - Date.parse(lo) > GK.gunEnCok * 86400000) return reply({ ok: false, mesaj: 'Tarih aralığı geçersiz.' }, 400);
  try { return reply({ ok: true, baslangic: lo, bitis: hi, ...(await gadsKurulumOku(db, lo, hi)) }); }
  catch { return reply({ ok: false, mesaj: 'Okunamadı. D1 şemasını (sema/pano_googleads_kurulum.sql) kontrol edin.' }, 503); }
}
