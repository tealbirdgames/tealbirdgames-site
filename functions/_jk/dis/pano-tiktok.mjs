// PANO REKLAM BAĞLANTI 2 — /api/pano-tiktok (TikTok Ads kaynak kartı + yetkilendirme)
//   GET  ?aralik=YYYY-AA-GG..YYYY-AA-GG [&taze=1]   (pano anahtarı)   → kart verisi; taze=1: son başarılı çekim 1 saatten eskiyse önce çeker (kilitli)
//   POST ?islem=yetki   gövde {auth_code}            (YÖNETİCİ anahtarı) → auth_code'u erişim jetonuna çevirir, D1'e ŞİFRELİ yazar, ilk çekimi dener
//   POST ?islem=birak                                (YÖNETİCİ anahtarı) → D1'deki jetonu siler (bağlantıyı kopar / yeniden yetkilendirme)
// Jeton hiçbir yanıtta yer almaz. TikTok'a yalnız rapor (okuma) istekleri gider.
import { panoYetki } from '../lib/pano.mjs';
import { gun } from '../lib/gelir_ortak.mjs';
import { aralikCoz } from '../lib/gelir_aralik.mjs';
import { sureli, BEKLE_MS } from '../lib/sureli.mjs';
import { TIKTOK, TikTokHata, tiktokAyar, tiktokVeri, tiktokTazele, tiktokYetki, tiktokBirak } from '../lib/tiktokads.mjs';

const reply = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow', Vary: 'x-pano-anahtar' } });
const getirAl = (env) => (typeof env.TEST_GETIR === 'function' ? env.TEST_GETIR : (u, o) => fetch(u, o));      // TEST_GETIR yalnız testte (Cloudflare ortamı işlev taşıyamaz)

export async function onRequest(context) {
  const { request, env } = context, waitUntil = context.waitUntil ? (p) => context.waitUntil(p) : null;
  const headers = Object.fromEntries(request.headers);
  const auth = { panoAnahtar: env.PANO_ANAHTAR, yoneticiAnahtar: env.YONETICI_ANAHTAR };
  const refused = panoYetki(headers, auth);
  if (refused) return reply(refused.govde, refused.durum);
  if (!['GET', 'POST'].includes(request.method)) return reply({ ok: false, mesaj: 'Yöntem desteklenmiyor.' }, 405);
  const url = new URL(request.url), simdi = Date.now(), getir = getirAl(env);
  if (request.method === 'POST' && headers.origin && headers.origin !== url.origin) return reply({ ok: false, mesaj: 'Kaynak geçersiz.' }, 403);
  const duzenleyebilir = !panoYetki({ 'x-yonetici-anahtar': headers['x-yonetici-anahtar'] || headers['x-pano-anahtar'] }, auth);
  const db = env.VERITABANI || null, a = tiktokAyar(env);
  if (request.method === 'POST') {
    if (!duzenleyebilir) return reply({ ok: false, hata: 'yetki', mesaj: 'TikTok bağlantısı için yönetici anahtarı gerekir.' }, 403);
    if (!db) return reply({ ok: false, mesaj: 'Veritabanı bağlantısı bulunamadı.' }, 503);
    const islem = url.searchParams.get('islem');
    if (islem === 'birak') return reply(await tiktokBirak(db));
    if (islem !== 'yetki') return reply({ ok: false, mesaj: 'islem: yetki | birak.' }, 400);
    const ham = await request.text();
    if (ham.length > 4000) return reply({ ok: false, mesaj: 'Gövde çok büyük.' }, 413);
    let body; try { body = JSON.parse(ham || '{}'); } catch { return reply({ ok: false, mesaj: 'Geçersiz JSON.' }, 400); }
    try {
      const r = await tiktokYetki(db, env, body && (body.auth_code ?? body.code), simdi, getir);
      const cekim = await sureli(tiktokTazele(db, env, simdi, getir), BEKLE_MS, waitUntil);
      return reply({ ...r, cekim });
    } catch (e) {
      const kod = e instanceof TikTokHata ? e.kod : 'beklenmeyen';      // TikTok'un ham mesajı / jeton yanıta yazılmaz
      return reply({ ok: false, hata: kod }, kod === 'uygulama-yok' ? 503 : kod === 'kod-bicim' ? 400 : 502);
    }
  }
  let aralik;
  try { aralik = aralikCoz(url.searchParams.get('aralik'), gun()); }
  catch { return reply({ ok: false, mesaj: 'Geçersiz tarih aralığı.' }, 400); }
  try {
    const cekim = url.searchParams.get('taze') && db ? await sureli(tiktokTazele(db, env, simdi, getir), BEKLE_MS, waitUntil) : null;
    const v = await tiktokVeri(db, env, aralik);
    // yetki sayfası için gerekenler (gizli değil): uygulama kimliği + kayıtlı yönlendirme adresi
    const yetki = a.uygulama ? { appId: a.appId, yonlendirme: a.yonlendirme, sayfa: TIKTOK.yetkiSayfa } : null;
    return reply({ ok: true, aralik, duzenleyebilir, ...v, yetki, cekim, kaynak: a.envJeton ? 'ortam' : 'd1' });
  } catch { return reply({ ok: false, mesaj: 'TikTok verisi okunamadı.' }, 503); }
}
