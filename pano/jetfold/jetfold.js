// JETFOLD — canlı pano (8 Ara 2026). Tek uç: GET /api/pano-jetfold?gun=7|14|30 (x-pano-anahtar). Yalnız okur.
'use strict';
const DEPO = 'vy_pano_okuma_anahtari', ARALIK = 'jf_pano_aralik', BEKLE = 25000;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sayi = (n) => (n == null ? '–' : Number(n).toLocaleString('tr-TR'));
const yuzde = (x) => (x == null ? '–' : '%' + Math.round(x * 100));
const AY = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const gunAd = (g) => { const p = g.split('-'); return +p[2] + ' ' + AY[+p[1] - 1]; };
const saat = (ms) => new Date(ms).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
const dk = (sn) => (sn >= 3600 ? (sn / 3600).toFixed(1).replace('.', ',') + ' sa' : Math.round(sn / 60) + ' dk');
const STICKER = { ilk: 'İlk Uçuş', on: 'On Sayfa', kus: 'Kusursuz Pilot', zor: 'Zorlu Rota', seri: 'Kesintisiz Uçuş', atas: 'Ataş Ustası', kalp: 'Resim Çizen', islak: 'Buz Pilotu', gun: 'Her Gün Uçuş', lg_bronz: 'Bronz Lig', lg_gumus: 'Gümüş Lig', lg_altin: 'Altın Lig', lg_elmas: 'Elmas Lig', destek: 'Destekçi Pilot', filo: 'Filo Komutanı', silgi: 'Silgi', cetvel: 'Cetvel', pergel: 'Pergel', zil: 'Teneffüs Zili', tebesir: 'Tebeşir', kalem: 'Kurşun Kalem', k_altin: 'Altın Kupa', k_gumus: 'Gümüş Kupa', k_bronz: 'Bronz Kupa', k_madalya: 'Turnuva Madalyası', k_katilim: 'Kupa Pilotu' };
const ODUL = { hint: 'İpucu', life: 'Can (devam)', heart: 'Can', skip: 'Bölüm atla' };
let ulkeAd = null; try { ulkeAd = new Intl.DisplayNames(['tr'], { type: 'region' }); } catch (e) { /* eski tarayıcı */ }
const bayrak = (cc) => (cc && /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((c) => 127397 + c.charCodeAt(0))) : '🏳️');
const ulke = (cc) => (cc ? bayrak(cc) + ' ' + esc((ulkeAd && (() => { try { return ulkeAd.of(cc); } catch (e) { return cc; } })()) || cc) : 'Bilinmiyor');

let anahtar = null, aralik = 14, veri = null, kontrol = null, zaman = 0;
try { const a = Number(localStorage.getItem(ARALIK)); if ([7, 14, 30].includes(a)) aralik = a; } catch (e) { /* */ }

/* ───── istek ───── */
async function getir(taze) {
  if (kontrol) kontrol.abort();
  const k = new AbortController(); kontrol = k;
  const sure = setTimeout(() => k.abort(), BEKLE);
  durum('yukleniyor');
  try {
    const r = await fetch('/api/pano-jetfold?gun=' + aralik + (taze ? '&taze=1' : ''), { headers: { 'x-pano-anahtar': anahtar }, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: k.signal });
    let j = null; try { j = await r.json(); } catch (e) { /* */ }
    if (k !== kontrol) return;
    if (r.status === 403) return cik('Anahtar yanlış.');
    if (r.status === 503) return cik((j && j.mesaj) || 'Pano kapalı.');
    if (!r.ok || !j || !j.ok) throw new Error('cevap');
    veri = j; zaman = Date.now(); $('uyari').hidden = true; ciz(); durum('tamam');
  } catch (e) {
    if (k !== kontrol) return;
    $('uyariYazi').textContent = 'Sayılar alınamadı. Bağlantıyı kontrol et.'; $('uyari').hidden = false; durum('hata');
  } finally { clearTimeout(sure); if (k === kontrol) kontrol = null; }
}
function durum(d) {
  $('durum').hidden = false;
  $('nokta').className = 'dot' + (d === 'hata' ? ' kirmizi' : d === 'yukleniyor' ? ' bekle' : '');
  $('durumYazi').textContent = d === 'yukleniyor' ? 'Yükleniyor…' : d === 'hata' ? 'Bağlantı yok' : 'Güncel · ' + saat(veri && veri.hesap ? veri.hesap : zaman);
  $('yenile').disabled = d === 'yukleniyor';
}

/* ───── giriş / çıkış ───── */
function ac(a) { anahtar = a; $('giris').hidden = true; $('pano').hidden = false; getir(false); }
function cik(mesaj) {
  anahtar = null; veri = null; try { localStorage.removeItem(DEPO); } catch (e) { /* */ }
  $('pano').hidden = true; $('durum').hidden = true; $('uyari').hidden = true; $('giris').hidden = false; $('girisMesaj').textContent = mesaj || '';
}
$('girisForm').addEventListener('submit', (e) => {
  e.preventDefault(); const a = $('anahtar').value.trim(); if (!a) return;
  if ($('hatirla').checked) { try { localStorage.setItem(DEPO, a); } catch (er) { /* */ } }
  $('anahtar').value = ''; $('girisMesaj').textContent = ''; ac(a);
});
$('cik').addEventListener('click', () => cik(''));
$('yenile').addEventListener('click', () => getir(true));
$('tekrar').addEventListener('click', () => getir(false));
$('aralik').addEventListener('click', (e) => {
  const b = e.target.closest('[data-g]'); if (!b) return;
  aralik = +b.dataset.g; try { localStorage.setItem(ARALIK, String(aralik)); } catch (er) { /* */ }
  getir(false);
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && anahtar && Date.now() - zaman > 120000) getir(false); });
setInterval(() => { if (document.visibilityState === 'visible' && anahtar) getir(false); }, 300000);

/* ───── çizim yardımcıları ───── */
const kutu = (et, deger, alt, sinif) => '<div class="k ' + (sinif || '') + '"><span class="et">' + et + '</span><b>' + deger + '</b><div class="altsatir">' + (alt || '') + '</div></div>';
function fark(b, d) {
  if (d == null) return '';
  const f = b - d; return '<span class="fark ' + (f > 0 ? 'art' : f < 0 ? 'az' : 'ayni') + '">' + (f > 0 ? '+' : '') + sayi(f) + '</span> düne göre';
}
const oranSinif = (x) => (x == null ? '' : x >= 0.7 ? 'iyi' : x >= 0.4 ? 'orta' : 'kotu');
const bos = (y) => '<p class="bos">' + (y || 'Henüz veri yok.') + '</p>';
function cubuklar(satirlar, en) {      // [{ad, n, alt, vurgu}]
  if (!satirlar.length) return bos();
  const m = en || Math.max(1, ...satirlar.map((s) => s.n));
  return satirlar.map((s) => '<div class="cubuk' + (s.vurgu ? ' vurgu' : '') + '"><span class="ad">' + s.ad + '</span><span class="yol"><i style="width:' + Math.max(2, Math.round((s.n / m) * 100)) + '%"></i></span><span class="sag">' + (s.yazi || sayi(s.n)) + (s.alt ? '<small>' + s.alt + '</small>' : '') + '</span></div>').join('');
}

/* ───── çizim ───── */
function ciz() {
  const v = veri; if (!v) return;
  document.querySelectorAll('#aralik [data-g]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.g === v.aralik)));
  const o = v.ozet, b = o.bugun || {}, d = o.dun;
  $('okNot').textContent = gunAd(v.bugunGun) + ' (İstanbul saati). Aralık: son ' + v.aralik + ' gün.';

  const biten = (b.kazanilan || 0) + (b.kaybedilen || 0);
  const kisiSure = b.oyuncu ? b.sn / b.oyuncu : 0;
  $('kpis').innerHTML = [
    kutu('Şu an oynayan', sayi(o.canli), 'son 15 dakikada', 'ana'),
    kutu('Bugün oynayan', sayi(b.oyuncu), fark(b.oyuncu || 0, d ? d.oyuncu : null)),
    kutu('Bugün yeni oyuncu', sayi(b.yeni), fark(b.yeni || 0, d ? d.yeni : null), 'yesil'),
    kutu('Bugün geçilen bölüm', sayi(b.kazanilan), biten ? yuzde(b.kazanilan / biten) + ' kazanma' : ''),
    kutu('Oyuncu başı süre', b.oyuncu ? dk(kisiSure) : '–', 'bugün, ortalama'),
    kutu('Ertesi gün dönen', yuzde(o.d1), o.d1Kohort ? sayi(o.d1Kohort) + ' yeni oyuncudan' : 'en az 2 gün veri gerekir'),
  ].join('');

  // günlük grafik
  const adim = window.innerWidth < 640 ? Math.ceil(v.gunler.length / 5) : v.gunler.length <= 14 ? 1 : 3;
  const L = v.gunler, mx = Math.max(1, ...L.map((x) => x.oyuncu));
  $('grafik').innerHTML = L.some((x) => x.oyuncu)
    ? '<div class="bars">' + L.map((x) => '<div class="bar' + (x.gun === v.bugunGun ? ' bugun' : '') + '" title="' + gunAd(x.gun) + ': ' + x.oyuncu + ' oyuncu, ' + x.yeni + ' yeni"><em>' + (x.oyuncu || '') + '</em><span class="govde" style="height:' + Math.round((x.oyuncu / mx) * 100) + '%"><b style="height:' + (x.oyuncu ? Math.round((x.yeni / x.oyuncu) * 100) : 0) + '%;margin-top:auto"></b></span></div>').join('') + '</div><div class="axis">' + L.map((x, i) => '<span>' + ((L.length - 1 - i) % adim === 0 ? gunAd(x.gun) : '') + '</span>').join('') + '</div>'
    : bos('Henüz oynayan yok. Güncellemeyi alan iPhone\'lar oyunu açtıkça burası dolacak.');
  $('gunTablo').innerHTML = '<table><thead><tr><th>Gün</th><th>Oynayan</th><th>Yeni</th><th>Geçilen</th><th>Kaybedilen</th><th>Kişi başı</th><th>Geçiş rek.</th><th>Ödüllü</th><th>Satın alma</th><th>Ertesi gün</th></tr></thead><tbody>'
    + L.slice().reverse().map((x) => '<tr><td>' + gunAd(x.gun) + '</td><td>' + sayi(x.oyuncu) + '</td><td>' + sayi(x.yeni) + '</td><td>' + sayi(x.kazanilan) + '</td><td>' + sayi(x.kaybedilen) + '</td><td>' + (x.oyuncu ? dk(x.sn / x.oyuncu) : '–') + '</td><td>' + sayi(x.gecis) + '</td><td>' + sayi(x.odullu) + '</td><td>' + sayi(x.satin) + '</td><td>' + (x.d1 == null ? '–' : yuzde(x.d1) + (x.d1Kesin ? '' : ' <small class="dur">sürüyor</small>')) + '</td></tr>').join('') + '</tbody></table>';

  // bölümler
  const B = v.bolumler;
  $('bolumTablo').innerHTML = B.length ? '<table><thead><tr><th>Bölüm</th><th>Oyuncu</th><th>Kazanma</th><th>Kaybetme</th><th>Yarım</th><th>Ort. süre</th><th>İpucu</th><th>Devam</th></tr></thead><tbody>'
    + B.map((x) => '<tr><td>' + x.lv + '</td><td>' + sayi(x.oyuncu) + '</td><td><span class="oran ' + oranSinif(x.kazanmaOran) + '">' + yuzde(x.kazanmaOran) + '</span></td><td>' + sayi(x.kaybetme) + '</td><td>' + sayi(x.yarim) + '</td><td>' + (x.kazanma ? x.snKazan + ' sn' : '–') + '</td><td>' + sayi(x.ipucu) + '</td><td>' + (x.devamTeklif ? sayi(x.devamEvet) + '/' + sayi(x.devamTeklif) : '–') + '</td></tr>').join('') + '</tbody></table>' : bos();
  $('zorlar').innerHTML = cubuklar(v.zorlar.map((x) => ({ ad: x.lv + '. bölüm', n: Math.round((1 - x.kazanmaOran) * 100), yazi: '%' + Math.round((1 - x.kazanmaOran) * 100), alt: 'kaybediyor · ' + sayi(x.kazanma + x.kaybetme) + ' kez' })), 100);
  $('birakilan').innerHTML = cubuklar(v.birakilan.map((x) => ({ ad: x.lv + '. bölüm', n: x.yarim, alt: 'kez' })));
  $('vardi').innerHTML = cubuklar(v.vardi.map((x) => ({ ad: (x.dilim * 10 + 1) + '–' + (x.dilim * 10 + 10), n: x.n, alt: 'oyuncu' })));

  // reklam
  const aOy = o.araOyuncu || 0, devamT = o.devamEvet + o.devamHayir;
  $('rkKpis').innerHTML = [
    kutu('Geçiş reklamı', sayi(o.gecis), aOy ? (o.gecis / aOy).toFixed(1).replace('.', ',') + ' / oyuncu' : ''),
    kutu('Ödüllü reklam', sayi(o.odullu), aOy ? (o.odullu / aOy).toFixed(1).replace('.', ',') + ' / oyuncu' : ''),
    kutu('Reklamsız satın alma', sayi(o.satin), aOy ? yuzde(o.satin / aOy) + ' oyuncu' : ''),
    kutu('Devam teklifi kabul', devamT ? yuzde(o.devamEvet / devamT) : '–', devamT ? sayi(o.devamEvet) + ' / ' + sayi(devamT) : 'can bitince sorulan'),
  ].join('');
  $('odulTur').innerHTML = v.odulTur.length ? '<h4>Ödüllü reklam neden izlendi</h4>' + cubuklar(v.odulTur.map((x) => ({ ad: esc(ODUL[x.s] || x.s || 'Diğer'), n: x.n }))) : '';

  // sticker
  $('sticker').innerHTML = cubuklar(v.stickerTur.map((x) => ({ ad: esc(STICKER[x.s] || x.s), n: x.k, alt: 'oyuncu' })));

  // sürüm
  const sT = v.surum.reduce((a, x) => a + x.k, 0), guncelK = v.surum.filter((x) => x.v === v.guncel).reduce((a, x) => a + x.k, 0);
  $('surum').innerHTML = (v.guncel && sT ? '<p class="secili-ozet">Güncel sürüm ' + esc(v.guncel) + ': oyuncuların ' + yuzde(guncelK / sT) + '\'si aldı</p>' : '')
    + cubuklar(v.surum.map((x) => ({ ad: esc(x.v || '?') + ' <small class="dur">' + esc(x.pf === 'android' ? 'Android' : x.pf === 'ios' ? 'iOS' : x.pf || '') + '</small>' + (x.v === v.guncel ? '<span class="etiket yesil">güncel</span>' : ''), n: x.k, alt: 'oyuncu', vurgu: x.v === v.guncel })));
  $('ulke').innerHTML = cubuklar(v.ulke.map((x) => ({ ad: ulke(x.cc), n: x.k })));
  $('isletim').innerHTML = cubuklar(v.isletim.map((x) => ({ ad: esc(x.os || 'Bilinmiyor'), n: x.k })));

  // hata
  const H = v.hata;
  $('hata').innerHTML = (H.surum.length ? '<p class="secili-ozet">Son 24 saatte ' + sayi(H.son24) + ' hata</p>' + cubuklar(H.surum.map((x) => ({ ad: esc(x.v || '?'), n: x.n, alt: 'hata' }))) : bos('Bu aralıkta hata raporu yok. 👍'))
    + H.bas.map((x) => '<div class="hata-sat"><code>' + esc(x.msg) + '</code><span class="dur">' + sayi(x.n) + ' kez · sürüm ' + esc(x.v) + ' · ' + esc(x.kind) + ' · son ' + gunAd(new Date(x.son + 3 * 3600000).toISOString().slice(0, 10)) + ' ' + saat(x.son) + '</span></div>').join('');

  // tıklama
  const T = v.tiklama, tT = T.gunler.reduce((a, x) => a + x.ios, 0), tm = Math.max(1, ...T.gunler.map((x) => x.ios));
  $('tiklama').innerHTML = tT ? '<p class="secili-ozet">' + sayi(tT) + ' tıklama, son ' + v.aralik + ' gün</p><div class="minibars">' + T.gunler.map((x) => '<i class="' + (x.ios ? '' : 'sifir') + '" style="height:' + Math.round((x.ios / tm) * 100) + '%" title="' + gunAd(x.gun) + ': ' + x.ios + '"></i>').join('') + '</div><div class="axis"><span>' + gunAd(T.gunler[0].gun) + '</span><span style="text-align:right">' + gunAd(T.gunler[T.gunler.length - 1].gun) + '</span></div>'
    + '<h4 class="alt-not">Nereden geldi</h4>' + cubuklar(T.kaynaklar.map((x) => ({ ad: esc(x.kaynak), n: x.n }))) : bos('Bu aralıkta tıklama yok.');

  // kullanım
  const K = v.kullanim;
  $('kullanim').innerHTML = K ? [
    kutu('Bugün okuma', sayi(K.bugun.okuma), yuzde(K.bugun.okuma / K.okumaSinir) + ' / ' + sayi(K.okumaSinir)),
    kutu('Bugün yazma', sayi(K.bugun.yazma), yuzde(K.bugun.yazma / K.yazmaSinir) + ' / ' + sayi(K.yazmaSinir)),
    kutu('Dün okuma', sayi(K.dun.okuma), ''),
    kutu('Dün yazma', sayi(K.dun.yazma), ''),
  ].join('') : '';
}

/* ───── başla ───── */
let kayitli = null; try { kayitli = localStorage.getItem(DEPO); } catch (e) { /* */ }
if (kayitli) ac(kayitli); else $('giris').hidden = false;
