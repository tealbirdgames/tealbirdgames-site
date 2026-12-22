// tealbirdgames.com/jf?k=<kaynak> — Jetfold tek bağlantı: Android → Google Play, iPhone/iPad/Mac → App Store, diğerleri ve önizleme botları → /jetfold/
// Arada sayfa yok; tıklama /git ile aynı sayaca yazılır (jf_android / jf_ios). 22 Ara 2026
import { TIKLAMA, kaynakAl, botMu, tiklamaSay } from './_pano/tiklama.mjs';

export async function onRequest({ request, env, waitUntil }) {
  const ua = request.headers.get('user-agent') || '', kaynak = kaynakAl(new URL(request.url).searchParams.get('k'));
  const H = { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex', vary: 'User-Agent' };
  const git = (location) => new Response(null, { status: 302, headers: { ...H, location } });
  if (botMu(ua)) return git('https://tealbirdgames.com/jetfold/');
  const hedef = /android/i.test(ua) ? 'jf_android' : /iphone|ipad|ipod|macintosh/i.test(ua) ? 'jf_ios' : '';
  if (!hedef) return git('https://tealbirdgames.com/jetfold/');
  if (request.method === 'GET' && env.DB) { const p = tiklamaSay(env.DB, hedef, kaynak, Date.now()).catch(() => {}); try { waitUntil(p); } catch (e) { /* yerel deneme */ } }
  return git((hedef === 'jf_android' ? TIKLAMA.jfandroid : TIKLAMA.jetfold) + encodeURIComponent(kaynak));
}
