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
  if (hedef === 'jfandroid') { say('jf_android'); return new Response(null, { status: 302, headers: { ...H, location: TIKLAMA.jfandroid + encodeURIComponent(kaynak) } }); }
  if (hedef === 'android') { say('android'); return new Response(null, { status: 302, headers: { ...H, location: TIKLAMA.android + encodeURIComponent(kaynak) } }); }
  // Jetfold web edition (tealbirdgames.com/jetfold/oyna, 12 Dec 2026): visits, finished pages, shares and app taps → 204
  if (hedef === 'jfweb') {
    const W = ['ac_direkt', 'ac_paylas', 'ac_webpaylas', 'ac_tiktok', 'ac_instagram', 'ac_meta', 'ac_reddit', 'ac_dh', 'ac_eksi', 'ac_qr', 'ac_site', 'bitti', 'paylas', 'indir_bitti', 'indir_tekrar'];
    const k = String(url.searchParams.get('k') || '').toLowerCase().slice(0, 24), kay = W.includes(k) ? k : 'diger';
    if (sayilir && env.DB) { const p = tiklamaSay(env.DB, 'jf_web', kay, Date.now()).catch(() => {}); try { waitUntil(p); } catch (e) { /* yerel deneme */ } }
    return new Response(null, { status: 204, headers: { ...H, 'access-control-allow-origin': '*' } });
  }
  if (hedef === 'gor') { say('gor'); return new Response(null, { status: 204, headers: { ...H, 'access-control-allow-origin': '*' } }); }
  return new Response('Bulunamadı', { status: 404, headers: H });
}
