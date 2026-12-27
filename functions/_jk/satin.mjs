// 27 Ara 2026: Google Play satın almasını mağazadan doğrulama (Onur'un magaza_dogrula.mjs'inin Jetfold karşılığı; kimlik = ölçüm kurulumu, ayrı oyuncu anahtarı yok).
//   POST /api/jf-satin { u, k: "hazine", token } → { ok, durum, test } | { ok:false, hata }
// Oyun bunu yalnız ölçüm için çağırır; ürün oyuncuya verildikten SONRA gider, cevap ne olursa olsun satın almayı etkilemez.
// Saklanan: jetonun SHA-256 karması, ürün, durum, deneme alımı mı. Jetonun kendisi, fiyat, sipariş numarası SAKLANMAZ. Tablo: JFPANO > satin_dogrulama (Onur'un şeması).
import { hesapCoz, playGetir, sha256Hex } from './lib/magaza_imza.mjs';
import { magazaHazir } from './lib/magaza_dogrula.mjs';
const PAKET = 'com.tealbirdgames.jetfold', ON = 'com.ornek.jetfold.';      // ON: satis_bekleyen.mjs'in beklediği ön ek
export const SKU = { noads: 'jetfold_noads', kese: 'jetfold_pul_300', sandik: 'jetfold_pul_1200', hazine: 'jetfold_pul_2500', reklamsiz_hazine: 'jetfold_noads_hazine', kurtarma: 'jetfold_kurtarma', kumbara: 'jetfold_kumbara', hosgeldin: 'jetfold_hosgeldin' };
const DURUM = { 0: 'satin', 1: 'iptal', 2: 'beklemede' }, sinir = { t: 0, n: 0, u: new Map() };
export async function satinIsle(b, hedef, env, simdi = Date.now(), getir = fetch) {
  const no = (hata, durum = 200) => ({ durum, govde: { ok: false, hata } });
  if (!b || typeof b !== 'object' || !/^[A-Za-z0-9_-]{8,40}$/.test(String(b.u || '')) || !Object.hasOwn(SKU, String(b.k)) || typeof b.token !== 'string' || !/^[A-Za-z0-9._:-]{20,1024}$/.test(b.token)) return no('veri', 400);
  if (!hedef) return no('depo');
  const islem = await sha256Hex('android:' + b.token); await magazaHazir(hedef);
  const v = await hedef.prepare("SELECT durum, test FROM satin_dogrulama WHERE platform = 'android' AND islem = ?").bind(islem).first();
  if (v && v.durum !== 'beklemede') return { durum: 200, govde: { ok: true, durum: v.durum, test: !!v.test } };
  if (simdi - sinir.t > 600000) { sinir.t = simdi; sinir.n = 0; sinir.u.clear(); }
  const kez = (sinir.u.get(b.u) || 0) + 1; sinir.u.set(b.u, kez); if (++sinir.n > 300 || kez > 20) return no('sinir', 429);
  const hesap = hesapCoz(env.PLAY_SERVIS_JSON || env.GOOGLE_PLAY_HESAP_JSON || ''); if (!hesap) return no('yapilandirma');
  let r; try { r = await playGetir(hesap, PAKET + '/purchases/products/' + SKU[b.k] + '/tokens/' + encodeURIComponent(b.token), getir, simdi); }
  catch (e) { return no(e && e.kod === 'yapilandirma' ? 'yapilandirma' : 'magaza'); }
  if ([400, 404, 410].includes(r.durum)) return no('gecersiz');
  if (r.durum === 401 || r.durum === 403) return no('yapilandirma');      // hizmet hesabının sipariş görme yetkisi yok
  if (r.durum !== 200 || !r.govde || typeof r.govde !== 'object') return no('magaza');
  if (r.govde.productId != null && r.govde.productId !== SKU[b.k]) return no('gecersiz');
  const durum = DURUM[r.govde.purchaseState] || 'bilinmiyor', test = r.govde.purchaseType === 0, iso = new Date(simdi).toISOString();
  await hedef.prepare("INSERT INTO satin_dogrulama (platform, islem, id, urun, test, durum, gun, guncelleme) VALUES ('android', ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(platform, islem) DO UPDATE SET test = excluded.test, durum = excluded.durum, guncelleme = excluded.guncelleme")
    .bind(islem, b.u, ON + b.k, test ? 1 : 0, durum, iso.slice(0, 10), iso).run();
  return { durum: 200, govde: { ok: true, durum, test } };
}
