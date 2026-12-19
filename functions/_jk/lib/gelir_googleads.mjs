// PANO GOOGLEADS 1 — Google Ads kampanya harcaması GA4 Data API'den (Google Ads API geliştirici jetonu gerekmez).
// Kimlik: panonun GA4 kartıyla aynı OAuth yenileme jetonu (ADMOB_ISTEMCI_ID / _SIR / _YENILEME_JETONU, analytics.readonly).
// Mülk: GADS_GA_PROPERTY varsa o, yoksa GA_PROPERTY (Knock Shot 565839832). Google Ads hesabı 281-405-6123 bu mülke 10.12.2026'da bağlandı.
// Para birimi: GA4 mülkünün para birimi (yanıt metadata.currencyCode). Kur dönüşümü yapılmaz; TRY dışı tutar panoda ayrı yazılır.
import { googleJeton } from './gelir_admob.mjs';
import { getir, gun, kaydir, sayi } from './gelir_ortak.mjs';

export const GADS_TTL = 30 * 60 * 1000;
export const GADS_BAGLANTI = '2026-12-10';
export const GADS_GEREKLI = ['ADMOB_ISTEMCI_ID', 'ADMOB_ISTEMCI_SIR', 'ADMOB_YENILEME_JETONU'];
const ENCOK_GUN = 400;
const BOS = new Set(['', '(not set)', '(none)']);
const API = 'https://analyticsdata.googleapis.com/v1beta/';

export const gadsMulk = env => {
  const v = String(env.GADS_GA_PROPERTY || env.GA_PROPERTY || '').trim();
  return /^\d{1,20}$/.test(v) ? v : null;
};
export function gadsEksik(env) {
  const eksik = GADS_GEREKLI.filter(k => !String(env[k] || '').trim());
  if (!gadsMulk(env)) eksik.push('GA_PROPERTY');
  return eksik;
}
const tarih = d => /^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : null;
const temizAd = v => BOS.has(String(v ?? '').trim()) ? null : String(v).trim().slice(0, 200);

// GA4 runReport yanıtını { boyut: değer, metrik: sayı } satırlarına çevirir; sayfalama gerekiyorsa (rowCount > rows) hata.
export function gadsSatirlar(report, boyutlar, metrikler) {
  if (!report || report.error) throw new Error('ga-yanit');
  const dims = (report.dimensionHeaders || []).map(x => x.name), mets = (report.metricHeaders || []).map(x => x.name);
  if (boyutlar.some(n => !dims.includes(n)) || metrikler.some(n => !mets.includes(n))) {
    if (!report.rows?.length && !Number(report.rowCount || 0)) return [];  // boş rapor: başlık dönmeyebilir
    throw new Error('ga-bicim');
  }
  const rows = report.rows || [];
  if (Number(report.rowCount || 0) > rows.length) throw new Error('ga-eksik');
  return rows.map(r => Object.fromEntries([
    ...dims.map((k, i) => [k, r.dimensionValues?.[i]?.value ?? '']),
    ...mets.map((k, i) => [k, sayi(r.metricValues?.[i]?.value)])
  ]));
}

// İki rapordan ortak biçim: harcama satırları (gün × kampanya) + yeni kullanıcı satırları (gün × ilk kampanya).
export function gadsCoz(maliyetRaporu, kullaniciRaporu, { para, saatDilimi, baslangic, bitis }) {
  const maliyet = gadsSatirlar(maliyetRaporu, ['date', 'sessionGoogleAdsCampaignName'], ['advertiserAdCost', 'advertiserAdClicks', 'advertiserAdImpressions']);
  const kullanici = gadsSatirlar(kullaniciRaporu, ['date', 'firstUserGoogleAdsCampaignName'], ['newUsers']);
  const satir = new Map();
  const al = (g, ad) => {
    const k = g + '\u0000' + ad;
    if (!satir.has(k)) satir.set(k, { gun: g, kampanya: ad, harcama: 0, tiklama: 0, gosterim: 0, yeniKullanici: 0 });
    return satir.get(k);
  };
  for (const r of maliyet) {
    const g = tarih(r.date); if (!g) throw new Error('ga-tarih');
    if (!(r.advertiserAdCost || r.advertiserAdClicks || r.advertiserAdImpressions)) continue;
    const s = al(g, temizAd(r.sessionGoogleAdsCampaignName) || 'Kampanya adı yok');
    s.harcama += Math.max(0, r.advertiserAdCost); s.tiklama += Math.max(0, r.advertiserAdClicks); s.gosterim += Math.max(0, r.advertiserAdImpressions);
  }
  for (const r of kullanici) {
    const g = tarih(r.date), ad = temizAd(r.firstUserGoogleAdsCampaignName);
    if (!g) throw new Error('ga-tarih');
    if (!ad || !r.newUsers) continue;   // Google Ads dışından gelen kullanıcı "(not set)"
    al(g, ad).yeniKullanici += Math.max(0, r.newUsers);
  }
  const gunluk = [...satir.values()].filter(s => s.gun >= baslangic && s.gun <= bitis)
    .map(s => ({ ...s, harcama: Math.round(s.harcama * 1e6) / 1e6, para }))
    .sort((a, b) => a.gun < b.gun ? -1 : a.gun > b.gun ? 1 : a.kampanya.localeCompare(b.kampanya));
  return { baslangic, bitis, gun: bitis, para, saatDilimi, gunluk };
}

// PANO REKLAM KIRILIM 1: reklam grubu kırılımı (gün × kampanya × reklam grubu). GA4'te video / öğe adı yok (yalnız kreatif kimliği);
// öğe düzeyi için Google Ads API gerekir. Biçim gadsCoz ile aynı, "grup" alanı ek.
export function gadsGrupCoz(maliyetRaporu, kullaniciRaporu, { para, baslangic, bitis }) {
  const maliyet = gadsSatirlar(maliyetRaporu, ['date', 'sessionGoogleAdsCampaignName', 'sessionGoogleAdsAdGroupName'], ['advertiserAdCost', 'advertiserAdClicks', 'advertiserAdImpressions']);
  const kullanici = gadsSatirlar(kullaniciRaporu, ['date', 'firstUserGoogleAdsCampaignName', 'firstUserGoogleAdsAdGroupName'], ['newUsers']);
  const satir = new Map();
  const al = (g, k, gr) => { const a = g + '\u0000' + k + '\u0000' + gr; if (!satir.has(a)) satir.set(a, { gun: g, kampanya: k, grup: gr, harcama: 0, tiklama: 0, gosterim: 0, yeniKullanici: 0 }); return satir.get(a); };
  for (const r of maliyet) {
    const g = tarih(r.date); if (!g) throw new Error('ga-tarih');
    if (!(r.advertiserAdCost || r.advertiserAdClicks || r.advertiserAdImpressions)) continue;
    const s = al(g, temizAd(r.sessionGoogleAdsCampaignName) || 'Kampanya adı yok', temizAd(r.sessionGoogleAdsAdGroupName) || 'Reklam grubu adı yok');
    s.harcama += Math.max(0, r.advertiserAdCost); s.tiklama += Math.max(0, r.advertiserAdClicks); s.gosterim += Math.max(0, r.advertiserAdImpressions);
  }
  for (const r of kullanici) {
    const g = tarih(r.date), k = temizAd(r.firstUserGoogleAdsCampaignName); if (!g) throw new Error('ga-tarih');
    if (!k || !r.newUsers) continue;
    al(g, k, temizAd(r.firstUserGoogleAdsAdGroupName) || 'Reklam grubu adı yok').yeniKullanici += Math.max(0, r.newUsers);
  }
  return [...satir.values()].filter(s => s.gun >= baslangic && s.gun <= bitis).map(s => ({ ...s, harcama: Math.round(s.harcama * 1e6) / 1e6, para }))
    .sort((a, b) => a.gun < b.gun ? -1 : a.gun > b.gun ? 1 : a.kampanya.localeCompare(b.kampanya) || a.grup.localeCompare(b.grup));
}

async function rapor(fetcher, headers, mulk, govde) {
  const r = await getir(fetcher, `${API}properties/${mulk}:runReport`, { method: 'POST', headers, body: JSON.stringify(govde) });
  if (!r.ok) throw new Error('ga-' + r.status);
  return r.json();
}

export async function gadsCek(env, { fetcher = fetch, now = Date.now() } = {}) {
  const mulk = gadsMulk(env); if (!mulk) throw new Error('ga-property');
  const token = await googleJeton(env, fetcher);
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  const ilk = /^\d{4}-\d{2}-\d{2}$/.test(env.GADS_BASLANGIC || '') ? env.GADS_BASLANGIC : GADS_BAGLANTI;
  // Bitiş mülkün saat diliminde "bugün"; ilk istekte saat dilimi bilinmediği için endDate 'today' (GA mülk saatine göre çözer).
  const alt = kaydir(gun(now, 'UTC'), -ENCOK_GUN), baslangic = ilk > alt ? ilk : alt;
  const ortak = { dateRanges: [{ startDate: baslangic, endDate: 'today' }], limit: '10000', keepEmptyRows: false };
  const maliyet = await rapor(fetcher, headers, mulk, { ...ortak,
    dimensions: [{ name: 'date' }, { name: 'sessionGoogleAdsCampaignName' }],
    metrics: [{ name: 'advertiserAdCost' }, { name: 'advertiserAdClicks' }, { name: 'advertiserAdImpressions' }] });
  const kullanici = await rapor(fetcher, headers, mulk, { ...ortak,
    dimensions: [{ name: 'date' }, { name: 'firstUserGoogleAdsCampaignName' }],
    metrics: [{ name: 'newUsers' }],
    dimensionFilter: { notExpression: { filter: { fieldName: 'firstUserGoogleAdsCampaignName', stringFilter: { value: '(not set)', matchType: 'EXACT' } } } } });
  const saatDilimi = maliyet.metadata?.timeZone || kullanici.metadata?.timeZone || 'America/Los_Angeles';
  const bitis = gun(now, saatDilimi);
  let para = maliyet.metadata?.currencyCode || kullanici.metadata?.currencyCode || String(env.GADS_PARA || '').trim() || null;
  if (para && !/^[A-Z]{3}$/.test(para)) throw new Error('ga-para-birimi');
  const veri = gadsCoz(maliyet, kullanici, { para: para || 'TRY', saatDilimi, baslangic, bitis });
  if (!para && veri.gunluk.some(r => r.harcama > 0)) throw new Error('ga-para-birimi');   // para bilinmeden tutar yazılmaz
  // PANO REKLAM KIRILIM 1: reklam grubu raporları isteğe bağlı; GA4 reddederse kampanya rakamları yine gelir, kart kodu yazar
  let gruplar = null, grupHata = '';
  if (veri.gunluk.length) try {
    const gm = await rapor(fetcher, headers, mulk, { ...ortak, dimensions: [{ name: 'date' }, { name: 'sessionGoogleAdsCampaignName' }, { name: 'sessionGoogleAdsAdGroupName' }],
      metrics: [{ name: 'advertiserAdCost' }, { name: 'advertiserAdClicks' }, { name: 'advertiserAdImpressions' }] });
    const gk = await rapor(fetcher, headers, mulk, { ...ortak, dimensions: [{ name: 'date' }, { name: 'firstUserGoogleAdsCampaignName' }, { name: 'firstUserGoogleAdsAdGroupName' }], metrics: [{ name: 'newUsers' }],
      dimensionFilter: { notExpression: { filter: { fieldName: 'firstUserGoogleAdsCampaignName', stringFilter: { value: '(not set)', matchType: 'EXACT' } } } } });
    gruplar = gadsGrupCoz(gm, gk, { para: veri.para, baslangic, bitis });
  } catch (e) { gruplar = null; grupHata = String(e && e.message || 'hata').slice(0, 40); }
  else gruplar = [];
  return { ...veri, gruplar, grupHata, mulk, paraKaynagi: para ? 'ga4' : 'yok', kisitli: [maliyet, kullanici].some(r => r.metadata?.subjectToThresholding || r.metadata?.dataLossFromOtherRow || r.metadata?.samplingMetadatas?.length) };
}

// D1 istek önbelleği (pano_googleads_onbellek): 30 dk taze; aynı anda tek çekim (kilit); zorlamada en sık 1 dk; hatada önceki rapor kalır.
export async function gadsOnbellek(db, mulk, produce, { now = Date.now(), force = false } = {}) {
  const read = () => db.prepare('SELECT * FROM pano_googleads_onbellek WHERE mulk=?').bind(mulk).first();
  let row = await read(), bekle = 0;
  const gunDegisti = r => !!r?.son_cekim && gun(now, JSON.parse(r.veri).saatDilimi || 'America/Los_Angeles') !== r.gun;
  if (force || !row?.son_cekim || now - row.son_cekim >= GADS_TTL || gunDegisti(row)) {
    const lock = crypto.randomUUID();
    const claim = await db.prepare(`INSERT INTO pano_googleads_onbellek(mulk,son_deneme,kilit,kilit_son) VALUES(?,?,?,?)
      ON CONFLICT(mulk) DO UPDATE SET son_deneme=excluded.son_deneme,kilit=excluded.kilit,kilit_son=excluded.kilit_son
      WHERE pano_googleads_onbellek.son_deneme<=? AND pano_googleads_onbellek.kilit_son<=? RETURNING mulk`).bind(mulk, now, lock, now + 120000, now - 60000, now).first();
    if (claim) {
      try {
        const data = await produce();
        const json = JSON.stringify(data);
        if (new TextEncoder().encode(json).length > 1500000) throw new Error('ga-rapor-siniri');
        await db.prepare(`UPDATE pano_googleads_onbellek SET son_cekim=?,gun=?,veri=?,hata=0,hata_kodu='',kilit='',kilit_son=0 WHERE mulk=? AND kilit=?`).bind(now, data.gun, json, mulk, lock).run();
      } catch (e) {
        await db.prepare(`UPDATE pano_googleads_onbellek SET hata=1,hata_kodu=?,kilit='',kilit_son=0 WHERE mulk=? AND kilit=?`).bind(String(e && e.message || 'hata').slice(0, 80), mulk, lock).run();
      }
      row = await read();
    } else {
      row = await read();
      bekle = Math.max(1, Math.ceil((Math.max(row.son_deneme + 60000, row.kilit_son) - now) / 1000));
    }
  }
  return { veri: row?.son_cekim ? JSON.parse(row.veri) : null, sonCekim: row?.son_cekim || null, hata: !!row?.hata, hataKodu: row?.hata_kodu || '',
    eski: !!row?.son_cekim && (!!row.hata || now - row.son_cekim >= GADS_TTL || gunDegisti(row)), bekle };
}

// Kampanya özeti (tüm rapor dönemi). Pano kartı seçili dönemi gunluk satırlarından kendisi toplar.
export function gadsRapor(veri) {
  const map = new Map();
  for (const r of veri.gunluk) {
    const k = map.get(r.kampanya) || { ad: r.kampanya, harcama: 0, tiklama: 0, gosterim: 0, yeniKullanici: 0, ilkGun: r.gun, sonGun: r.gun };
    k.harcama += r.harcama; k.tiklama += r.tiklama; k.gosterim += r.gosterim; k.yeniKullanici += r.yeniKullanici;
    if (r.gun < k.ilkGun) k.ilkGun = r.gun; if (r.gun > k.sonGun) k.sonGun = r.gun;
    map.set(r.kampanya, k);
  }
  const kampanyalar = [...map.values()].sort((a, b) => b.harcama - a.harcama || a.ad.localeCompare(b.ad));
  return { baslangic: veri.baslangic, bitis: veri.bitis, para: veri.para, saatDilimi: veri.saatDilimi, kisitli: !!veri.kisitli, baglantiGunu: GADS_BAGLANTI, kampanyalar, gunluk: veri.gunluk,
    gruplar: Array.isArray(veri.gruplar) ? veri.gruplar : null, grupDurum: Array.isArray(veri.gruplar) ? 'var' : veri.grupHata ? 'alinamadi' : 'sonraki-cekim', grupHata: veri.grupHata || '' };
}
