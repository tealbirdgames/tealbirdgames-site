// Vapura Yetiş — siteden mağazaya giden tıklamalar (sayım + yönlendirme). Ayrıntı: functions/_pano/tiklama.mjs
// GET /git/ios?k=kaynak → 302 App Store (ct=kaynak) · GET /git/android?k=kaynak → 302 Google Play · GET /git/gor?k=kaynak → 204 (sayfa görüntüleme)
import { TIKLAMA, kaynakAl, botMu, tiklamaSay } from '../_pano/tiklama.mjs';

export async function onRequest({ request, env, params, waitUntil }) {
  const parca = Array.isArray(params.h) ? params.h : [params.h].filter(Boolean);
  const hedef = String(parca[0] || ''), url = new URL(request.url), kaynak = kaynakAl(url.searchParams.get('k'));
  const sayilir = request.method === 'GET' && !botMu(request.headers.get('user-agent') || '');
  const say = (h) => { if (!sayilir || !env.DB) return; const p = tiklamaSay(env.DB, h, kaynak, Date.now()).catch(() => {}); try { waitUntil(p); } catch (e) { /* yerel deneme */ } };
  const H = { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex' };
  if (hedef === 'ios') { say('ios'); return new Response(null, { status: 302, headers: { ...H, location: TIKLAMA.appStore + encodeURIComponent(kaynak) } }); }
  if (hedef === 'jetfold') { say('jf_ios'); return new Response(null, { status: 302, headers: { ...H, location: TIKLAMA.jetfold + encodeURIComponent(kaynak) } }); }
  if (hedef === 'android') { say('android'); return new Response(null, { status: 302, headers: { ...H, location: TIKLAMA.android + encodeURIComponent(kaynak) } }); }
  if (hedef === 'gor') { say('gor'); return new Response(null, { status: 204, headers: { ...H, 'access-control-allow-origin': '*' } }); }
  return new Response('Bulunamadı', { status: 404, headers: H });
}
