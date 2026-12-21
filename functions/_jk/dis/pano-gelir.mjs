import { panoYetki } from '../lib/pano.mjs';
import { admobCek, ADMOB_GEREKLI } from '../lib/gelir_admob.mjs';
import { ascCek, ASC_GEREKLI } from '../lib/gelir_asc.mjs';
import { kaynakOku, kapsamHash } from '../lib/gelir_cache.mjs';
import { gun } from '../lib/gelir_ortak.mjs';
import { oyuncuGelirOku, oyuncuHazirla } from '../lib/gelir_oyuncu.mjs';
import { gaOku } from '../lib/gelir_ga.mjs';
import { aralikCoz } from '../lib/gelir_aralik.mjs';
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, private', 'X-Content-Type-Options': 'nosniff', Vary: 'x-pano-anahtar, x-yonetici-anahtar' } });
export async function onRequest(ctx) {
  const { request, env } = ctx;
  const auth = panoYetki(Object.fromEntries(request.headers), { panoAnahtar: env.PANO_ANAHTAR, yoneticiAnahtar: env.YONETICI_ANAHTAR });
  if (auth) return json(auth.govde, auth.durum);
  if (!['GET', 'POST'].includes(request.method)) return json({ ok: false, mesaj: 'Yöntem desteklenmiyor.' }, 405);
  if (request.method === 'POST' && request.headers.has('Origin') && request.headers.get('Origin') !== new URL(request.url).origin) return json({ ok: false, mesaj: 'Kaynak geçersiz.' }, 403);
  const zorla = request.method === 'POST', bugun = gun();
  try {
    if (!env.VERITABANI) return json({ ok: false, mesaj: 'VERITABANI bağlantısı kurulmalı.' }, 503);
    const params = new URL(request.url).searchParams;
    if (params.get('bolum') === 'ga') {
      try {return json({ok:true,ga:await gaOku(env.VERITABANI,env,zorla,Date.now(),params.get('aralik')||undefined)});}
      catch(e){if(e.message==='aralik')return json({ok:false,mesaj:'Geçersiz tarih aralığı.'},400);throw e;}
    }
    if (params.get('bolum') === 'oyuncular') {
      let body = {};
      if (request.method === 'POST') {
        const raw = await request.text(); if (raw.length > 22000) return json({ ok: false, mesaj: 'Çok fazla oyuncu.' }, 413);
        try { body = JSON.parse(raw); } catch { return json({ ok: false, mesaj: 'Geçersiz istek.' }, 400); }
      }
      try { return json(await oyuncuGelirOku(env.VERITABANI, env, { gun: params.get('gun') || undefined, aralik: params.get('aralik'), keys: body.keys, offset: params.get('offset'), top: params.get('top') === '1', asc: params.get('sira') === 'artan', force: request.method === 'POST' && params.get('taze') === '1' })); }
      catch (e) { if (['gun', 'anahtarlar', 'sayfa'].includes(e.message)) return json({ ok: false, mesaj: 'Geçersiz gün, oyuncu veya sayfa.' }, 400); throw e; }
    }
    const kaynak = async (ad, required, cek, bugunK = bugun, zorlaK = zorla) => {
      const eksik = required.filter(k => !String(env[k] || '').trim());
      if (eksik.length) return { bagli: false, eksik };
      const scope = await kapsamHash(required.map(k => env[k]));
      return kaynakOku(env.VERITABANI, ad, scope, bugunK, zorlaK, days => cek(env, bugunK, fetch, days), Date.now(), range);
    };
    // Sequential providers keep total open upstream connections under the Worker limit.
    let range;
    try { range = aralikCoz(params.get('aralik'),bugun); }
    catch { return json({ok:false,mesaj:'Geçersiz tarih aralığı. Başlangıç 20.11.2026 veya sonrası, bitiş bugün veya öncesi olmalı.'},400); }
    // PANO ADMOB BUGÜN 2: AdMob'un "bugün"ü hesabın rapor saat diliminde (son çekimde öğrenilen; ilk kez Pasifik)
    let admobSd = 'America/Los_Angeles';
    try { const m = await env.VERITABANI.prepare("SELECT bilgi FROM pano_gelir_meta WHERE kaynak='admob'").first(); admobSd = JSON.parse(m?.bilgi || '{}').saatDilimi || admobSd; } catch { /* varsayılan */ }
    // PANO YENİLE 1: POST'ta AdMob yalnız son çekim "enaz" dakikadan (1–60, varsayılan 1) eskiyse zorla çekilir; ?kaynak=admob → App Store zorlanmaz
    const enaz = Math.min(60, Math.max(1, Math.floor(Number(params.get('enaz')) || 1))) * 60000, yalnizAdmob = params.get('kaynak') === 'admob';
    const admob = await kaynak('admob', ADMOB_GEREKLI, admobCek, gun(Date.now(), admobSd), zorla ? enaz : false);
    // PANO KAPANIS 1 (P6): AdMob geldikçe gelir oyunculara dağıtılır (eskiden yalnız eski ekran açılınca dağıtılıyordu; 17.12'den beri durmuştu)
    const dag = oyuncuHazirla(env.VERITABANI, env).catch(() => null); if (ctx.waitUntil) ctx.waitUntil(dag); else await dag;
    const asc = await kaynak('asc', ASC_GEREKLI, ascCek, bugun, zorla && !yalnizAdmob);
    return json({ ok: true, aralik:range, admob, asc });
  } catch { return json({ ok: false, mesaj: 'Gelir önbelleği okunamadı. D1 şemasını ve bağlantısını kontrol edin.' }, 503); }
}
