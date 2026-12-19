// PANO NEREDEN GELDİ 1 — /api/pano-kaynak  (Gelir sekmesi "Nereden geldiler?" kartı)
//   GET  ?aralik=YYYY-AA-GG..YYYY-AA-GG  (pano anahtarı) → mağazaların kaynak kırılımı (iPhone: App Store Connect Analytics,
//        Android: Play store_performance traffic_source) + reklam platformlarının kendi saydığı kurulum için karne verisi (elle + Apple Ads).
//        Son çekim eskiyse (iPhone 3 sa, Android 12 sa) önce mağazadan yeni veri ister; ara süresinde yalnız D1'den okur.
//   POST ?islem=yenile&aralik=…         (pano anahtarı) → çekimi şimdi dener (en sık 2 dakikada bir), sonra aynı yanıt.
// Gizli değer yanıta yazılmaz; hata yalnız kısa kodla döner.
import { panoYetki } from '../lib/pano.mjs';
import { gun } from '../lib/gelir_ortak.mjs';
import { aralikCoz } from '../lib/gelir_aralik.mjs';
import { kaynakGuncelle, kaynakOku } from '../lib/kaynak.mjs';
import { karneElleOku, karneAppleOku } from '../lib/karne.mjs';

const reply = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'x-pano-anahtar, x-yonetici-anahtar' } });

export async function onRequest({ request, env }) {
  const headers = Object.fromEntries(request.headers);
  const refused = panoYetki(headers, { panoAnahtar: env.PANO_ANAHTAR, yoneticiAnahtar: env.YONETICI_ANAHTAR });
  if (refused) return reply(refused.govde, refused.durum);
  if (!['GET', 'POST'].includes(request.method)) return reply({ ok: false, mesaj: 'Yöntem desteklenmiyor.' }, 405);
  const url = new URL(request.url);
  if (request.method === 'POST' && (url.searchParams.get('islem') !== 'yenile' || (headers.origin && headers.origin !== url.origin))) return reply({ ok: false, mesaj: 'İstek geçersiz.' }, 400);
  let aralik;
  try { aralik = aralikCoz(url.searchParams.get('aralik'), gun()); }
  catch { return reply({ ok: false, mesaj: 'Geçersiz tarih aralığı.' }, 400); }
  const db = env.VERITABANI;
  if (!db) return reply({ ok: false, mesaj: 'Veritabanı bağlantısı bulunamadı.' }, 503);
  try {
    // mağazadan çekim başarısız olsa da okuma sürer (durum kodu yanıtta)
    try { await kaynakGuncelle(db, env, { zorla: request.method === 'POST' }); } catch {}
    const veri = await kaynakOku(db, env, aralik);
    let karne = null;
    try { karne = { elle: await karneElleOku(db, aralik), apple: await karneAppleOku(db, env, aralik) }; } catch {}
    return reply({ ok: true, aralik, ...veri, karne });
  } catch { return reply({ ok: false, mesaj: 'Kaynak verisi okunamadı.' }, 503); }
}
