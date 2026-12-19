// PANO REKLAM KARNESİ 1 — /api/pano-karne
//   GET  ?aralik=YYYY-AA-GG..YYYY-AA-GG   (pano anahtarı)  → karnenin kendi verisi: elle kayıtlar + Apple Ads günlük kampanya satırları
//   GET  ?bolum=liste                     (pano anahtarı)  → bütün elle kayıtlar (en yeni önce, en çok 500)
//   POST ?islem=ekle   gövde: kayıt | [kayıt…] | {kayitlar:[…]}  (YÖNETİCİ anahtarı) → elle kayıt ekler (en çok 50, hepsi ya da hiçbiri)
//   POST ?islem=sil&id=N                                   (YÖNETİCİ anahtarı) → elle kaydı siler
// Kayıt biçimi ve örnekler: RAPOR.md / sema/pano_karne_ornek.sql. Gizli değer yanıta yazılmaz.
import { panoYetki } from '../lib/pano.mjs';
import { gun } from '../lib/gelir_ortak.mjs';
import { aralikCoz } from '../lib/gelir_aralik.mjs';
import { KARNE, karneKayitDogrula, karneElleOku, karneAppleOku, karneEkle, karneSil } from '../lib/karne.mjs';
// PANO REKLAM BAĞLANTI 2: TikTok Ads satırları (API) + "Yenile"de Apple/TikTok çekimi (son başarılı 1 saatten eskiyse; kilitli)
import { reklamTazele } from '../lib/appleads.mjs';
import { tiktokTazele, tiktokVeri, tiktokKarneSatirlari } from '../lib/tiktokads.mjs';
import { sureli, BEKLE_MS } from '../lib/sureli.mjs';

const reply = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'x-pano-anahtar, x-yonetici-anahtar' } });

export async function onRequest(context) {
  const { request, env } = context, waitUntil = context.waitUntil ? (p) => context.waitUntil(p) : null;
  const headers = Object.fromEntries(request.headers);
  const auth = { panoAnahtar: env.PANO_ANAHTAR, yoneticiAnahtar: env.YONETICI_ANAHTAR };
  const refused = panoYetki(headers, auth);
  if (refused) return reply(refused.govde, refused.durum);
  if (!['GET', 'POST'].includes(request.method)) return reply({ ok: false, mesaj: 'Yöntem desteklenmiyor.' }, 405);
  const url = new URL(request.url);
  if (request.method === 'POST' && headers.origin && headers.origin !== url.origin) return reply({ ok: false, mesaj: 'Kaynak geçersiz.' }, 403);
  // yazma yalnız yönetici anahtarıyla (pano okuma anahtarı yazamaz); meta eşleşmesiyle aynı kural
  const duzenleyebilir = !panoYetki({ 'x-yonetici-anahtar': headers['x-yonetici-anahtar'] || headers['x-pano-anahtar'] }, auth);
  const db = env.VERITABANI;
  if (!db) return reply({ ok: false, mesaj: 'Veritabanı bağlantısı bulunamadı.' }, 503);
  try {
    if (request.method === 'POST') {
      if (!duzenleyebilir) return reply({ ok: false, mesaj: 'Elle kayıt için yönetici anahtarı gerekir.' }, 403);
      const islem = url.searchParams.get('islem');
      if (islem === 'sil') {
        const id = Number(url.searchParams.get('id'));
        if (!Number.isInteger(id) || id < 1) return reply({ ok: false, mesaj: 'Geçersiz kayıt numarası.' }, 400);
        const n = await karneSil(db, id);
        return n ? reply({ ok: true, silinen: id }) : reply({ ok: false, mesaj: 'Kayıt bulunamadı.' }, 404);
      }
      if (islem !== 'ekle') return reply({ ok: false, mesaj: 'islem: ekle | sil.' }, 400);
      const raw = await request.text();
      if (raw.length > KARNE.enCokGovde) return reply({ ok: false, mesaj: 'İstek çok büyük.' }, 413);
      let body; try { body = JSON.parse(raw); } catch { return reply({ ok: false, mesaj: 'Geçersiz JSON.' }, 400); }
      const liste = Array.isArray(body) ? body : Array.isArray(body?.kayitlar) ? body.kayitlar : [body];
      if (!liste.length || liste.length > KARNE.enCokKayit) return reply({ ok: false, mesaj: 'Bir istekte 1–' + KARNE.enCokKayit + ' kayıt.' }, 400);
      const kayitlar = [];
      for (let i = 0; i < liste.length; i++) {
        const v = karneKayitDogrula(liste[i]);
        if (v.hata) return reply({ ok: false, mesaj: (liste.length > 1 ? (i + 1) + '. kayıt: ' : '') + v.hata }, 400);
        kayitlar.push(v.kayit);
      }
      const ids = await karneEkle(db, kayitlar, Date.now());
      return reply({ ok: true, eklenen: kayitlar.length, idler: ids });
    }
    if (url.searchParams.get('bolum') === 'liste') return reply({ ok: true, duzenleyebilir, ...(await karneElleOku(db, null)) });
    let aralik;
    try { aralik = aralikCoz(url.searchParams.get('aralik'), gun()); }
    catch { return reply({ ok: false, mesaj: 'Geçersiz tarih aralığı.' }, 400); }
    let cekim = null;
    if (url.searchParams.get('taze')) {      // karne "Yenile": iki kaynak birlikte, en çok BEKLE_MS; uzarsa arka planda sürer, eski veri döner
      const getir = typeof env.TEST_GETIR === 'function' ? env.TEST_GETIR : undefined, simdi = Date.now();
      const [apl, tt] = await Promise.all([sureli(reklamTazele(db, env, simdi, getir), BEKLE_MS, waitUntil), sureli(tiktokTazele(db, env, simdi, getir), BEKLE_MS, waitUntil)]);
      cekim = { apple: apl, tiktok: tt };
    }
    const elle = await karneElleOku(db, aralik);
    const apple = await karneAppleOku(db, env, aralik);
    const tv = await tiktokVeri(db, env, aralik);
    const tiktok = { bagli: tv.bagli, durum: tv.durum, veri: tv.veri, sonCekim: tv.sonCekim || null, kapsam: tv.kapsam || null, kurulumOlcum: !!tv.kurulumOlcum,
      kampanyalar: tv.kampanyalar || [], satirlar: tiktokKarneSatirlari(tv) };
    return reply({ ok: true, aralik, duzenleyebilir, elle, apple, tiktok, cekim });
  } catch { return reply({ ok: false, mesaj: 'Reklam karnesi okunamadı. D1 şemasını (sema/pano_karne.sql) kontrol edin.' }, 503); }
}
