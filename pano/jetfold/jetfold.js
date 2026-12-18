// JETFOLD — canlı pano (8 Ara 2026; v2 15 Ara: daha görsel ve anlaşılır; v3 16 Ara: tarih aralığı, karşılaştırma, 7. gün, öneriler, oyuncu tablosu, güncel içerik, kaynaklar).
// Uçlar: GET /api/pano-jetfold?gun=1|7|14|30 ya da ?bas=YYYY-AA-GG&son=YYYY-AA-GG (x-pano-anahtar); GET /api/pano-jetfold-kaynak. Yalnız okur.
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
const STICKER = { ilk: 'İlk Uçuş', on: 'On Sayfa', kus: 'Kusursuz Pilot', zor: 'Zorlu Rota', seri: 'Kesintisiz Uçuş', atas: 'Ataş Ustası', kalp: 'Resim Çizen', islak: 'Buz Pilotu', gun: 'Her Gün Uçuş', lg_bronz: 'Amatör Ligi', lg_gumus: 'Tecrübeli Ligi', lg_altin: 'Usta Ligi', lg_elmas: 'Profesyonel Ligi', kombo: 'Seri Atış', k_altin: 'Altın Kupa', k_gumus: 'Gümüş Kupa', k_bronz: 'Bronz Kupa', k_katilim: 'Katılım Kupası', destek: 'Destekçi Pilot', filo: 'Filo Komutanı', silgi: 'Silgi', cetvel: 'Cetvel', pergel: 'Pergel', zil: 'Teneffüs Zili', tebesir: 'Tebeşir', kalem: 'Kurşun Kalem', k_altin: 'Altın Kupa', k_gumus: 'Gümüş Kupa', k_bronz: 'Bronz Kupa', k_madalya: 'Turnuva Madalyası', k_katilim: 'Kupa Pilotu' };
const ODUL = { hint: 'İpucu', life: 'Can (devam)', heart: 'Can', skip: 'Bölüm atla' };
let ulkeAd = null; try { ulkeAd = new Intl.DisplayNames(['tr'], { type: 'region' }); } catch (e) { /* eski tarayıcı */ }
const bayrak = (cc) => (cc && /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((c) => 127397 + c.charCodeAt(0))) : '🏳️');
const ulke = (cc) => (cc ? bayrak(cc) + ' ' + esc((ulkeAd && (() => { try { return ulkeAd.of(cc); } catch (e) { return cc; } })()) || cc) : 'Bilinmiyor');

let anahtar = null, secim = '14', veri = null, kontrol = null, zaman = 0, incele = false, oySayi = 20;
try { incele = localStorage.getItem('jf_pano_incele') === '1'; } catch (e) { /* */ }
try { const a = localStorage.getItem(ARALIK) || ''; if (/^(1|7|14|30|dun)$/.test(a) || /^ozel\|\d{4}-\d{2}-\d{2}\|\d{4}-\d{2}-\d{2}$/.test(a)) secim = a; } catch (e) { /* */ }
const trBugun = () => new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
const gunKay = (g, n) => new Date(Date.parse(g + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
function sorgu() {
  if (secim === 'dun') { const d = gunKay(trBugun(), -1); return 'bas=' + d + '&son=' + d + '&ad=dun'; }
  if (secim.startsWith('ozel|')) { const p = secim.split('|'); return 'bas=' + p[1] + '&son=' + p[2]; }
  return 'gun=' + secim;
}

/* ───── istek ───── */
async function getir(taze) {
  if (kontrol) kontrol.abort();
  const k = new AbortController(); kontrol = k;
  const sure = setTimeout(() => k.abort(), BEKLE);
  durum('yukleniyor');
  try {
    const r = await fetch('/api/pano-jetfold?' + sorgu() + (incele ? '&inceleme=1' : '') + (taze ? '&taze=1' : ''), { headers: { 'x-pano-anahtar': anahtar }, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: k.signal });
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
  if (b.dataset.g === 'ozel') {
    const oz = $('ozelAralik'); oz.hidden = !oz.hidden; const bg = trBugun();
    $('ozelBas').max = bg; $('ozelSon').max = bg;
    if (!$('ozelSon').value) $('ozelSon').value = bg; if (!$('ozelBas').value) $('ozelBas').value = gunKay(bg, -6);
    return;
  }
  $('ozelAralik').hidden = true;
  secim = b.dataset.g; try { localStorage.setItem(ARALIK, secim); } catch (er) { /* */ }
  oySayi = 20; getir(false);
});
$('ozelUygula').addEventListener('click', () => {
  let a = $('ozelBas').value, z = $('ozelSon').value; if (!a || !z) return; if (a > z) [a, z] = [z, a];
  secim = 'ozel|' + a + '|' + z; try { localStorage.setItem(ARALIK, secim); } catch (er) { /* */ } oySayi = 20; getir(false);
});
['oyAra', 'oyPf', 'oyYeni', 'oyEski', 'oySatin'].forEach((id) => $(id).addEventListener('input', () => { oySayi = 20; if (veri) oyTabloCiz(veri); }));
$('oyDaha').addEventListener('click', () => { oySayi += 40; if (veri) oyTabloCiz(veri); });
$('oyKart').addEventListener('click', (e) => { if (e.target === $('oyKart') || e.target.closest('.kapat')) $('oyKart').close(); });
$('inceleBtn').addEventListener('click', () => { incele = !incele; try { localStorage.setItem('jf_pano_incele', incele ? '1' : '0'); } catch (er) { /* */ } getir(false); });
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

/* ───── pano v2 (15 Ara 2026): özet cümlesi, eğrili sayı kutuları, SVG günlük grafik, dünyalar, zorluk haritası, lig, davet hunileri ───── */
const DUNYA = ['Okul sırası', 'Kütüphane masası', 'Ofis masası', 'Tren kompartımanı', 'Park bankı', 'Pencere önü', 'Sahil', 'Havalimanı', 'Uzay', 'Buzul'];
const RUTBE = [{ t: 'Çaylak', c: '#FFFEF8', e: '#B9B2A2' }, { t: 'Amatör', c: '#E3A574', e: '#8E4E22' }, { t: 'Tecrübeli', c: '#D5DCE6', e: '#5C6B80' }, { t: 'Usta', c: '#F5D163', e: '#8C6A06' }, { t: 'Profesyonel', c: '#9FD8F2', e: '#2D6E9A' }];
const amblem = (k) => '<svg viewBox="0 0 64 72" aria-hidden="true"><path d="M32 4l24 9v20c0 17-11 28-24 35C19 61 8 50 8 33V13z" fill="' + RUTBE[k].c + '" stroke="' + RUTBE[k].e + '" stroke-width="4" stroke-linejoin="round"/><polygon points="32,18 44,44 32,38 20,44" fill="#2B3A55"/></svg>';
const sure = (sn) => (sn == null ? '–' : Math.floor(sn / 60) + ':' + String(Math.round(sn % 60)).padStart(2, '0'));
const oranYaz = (a, b) => (b ? '%' + Math.round((a / b) * 100) : '–');

/* ipucu (hover + dokunma) */
const ip = () => $('ipucu');
function ipGoster(html, x, y) { const t = ip(); t.innerHTML = html; t.hidden = false; const r = t.getBoundingClientRect(); let L = x + 12, T = y - r.height - 10; if (L + r.width > innerWidth - 8) L = x - r.width - 12; if (L < 8) L = 8; if (T < 8) T = y + 16; t.style.left = L + 'px'; t.style.top = T + 'px'; }
function ipGizle() { ip().hidden = true; }
document.addEventListener('scroll', ipGizle, { passive: true });
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('[data-ip]')) ipGizle(); });
function ipBagla(kok) {
  kok.querySelectorAll('[data-ip]').forEach((el) => {
    el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') ipGoster(el.dataset.ip, e.clientX, e.clientY); });
    el.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') ipGoster(el.dataset.ip, e.clientX, e.clientY); });
    el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') ipGizle(); });
    el.addEventListener('click', (e) => { const r = el.getBoundingClientRect(); ipGoster(el.dataset.ip, r.left + r.width / 2, r.top); });
  });
}

/* küçük eğri (son N gün) */
function egri(seri) {
  if (!seri || seri.length < 2 || !seri.some((x) => x)) return '';
  const W = 100, H = 28, m = Math.max(1, ...seri), n = seri.length;
  const p = seri.map((v, i) => [(i / (n - 1)) * W, H - 2 - (v / m) * (H - 6)]);
  const d = p.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('');
  const s = p[n - 1];
  return '<svg class="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path class="a" d="' + d + 'L' + W + ' ' + H + 'L0 ' + H + 'z"/><path class="c" d="' + d + '" vector-effect="non-scaling-stroke"/><circle cx="' + s[0] + '" cy="' + s[1] + '" r="3" vector-effect="non-scaling-stroke"/></svg>';
}
const kutu2 = (et, deger, alt, ne, seri, sinif) => '<div class="k ' + (sinif || '') + '"><span class="et">' + et + '</span><b>' + deger + '</b><div class="altsatir">' + (alt || '') + '</div>' + egri(seri) + (ne ? '<span class="ne">' + ne + '</span>' : '') + '</div>';

/* günlük oyuncular: üst üste çubuk (eski = s1, yeni = s3), 3 ızgara çizgisi, bugün vurgulu */
function gunGrafik(v) {
  const L = v.gunler; if (!L.some((x) => x.oyuncu)) return bos('Henüz oynayan yok.');
  const W = Math.max(320, Math.round(($('grafik').clientWidth || 720))), H = W < 500 ? 200 : 240, pl = 28, pr = 6, pt = 18, pb = 26, n = L.length, bw = (W - pl - pr) / n, gap = Math.max(2, Math.min(8, bw * 0.22));
  const mx = Math.max(1, ...L.map((x) => x.oyuncu)), adimY = mx <= 4 ? 1 : mx <= 10 ? 2 : mx <= 25 ? 5 : mx <= 50 ? 10 : Math.ceil(mx / 4 / 10) * 10, ust = Math.ceil(mx / adimY) * adimY;
  const y = (val) => pt + (H - pt - pb) * (1 - val / ust);
  let g = '<g class="grid">'; for (let k = 0; k <= ust; k += adimY) g += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(k) + '" y2="' + y(k) + '"/>'; g += '</g><g class="ax">';
  for (let k = 0; k <= ust; k += adimY) g += '<text x="' + (pl - 6) + '" y="' + (y(k) + 4) + '" text-anchor="end">' + k + '</text>';
  const etG = W < 500 ? 52 : 64, her = Math.max(1, Math.ceil(etG / bw));
  L.forEach((x, i) => { if ((i % her === 0 && (n - 1 - i) * bw >= etG) || i === n - 1) g += '<text x="' + (pl + i * bw + bw / 2) + '" y="' + (H - 8) + '" text-anchor="middle"' + (x.gun === v.bugunGun ? ' class="bugun-et"' : '') + '>' + (x.gun === v.bugunGun ? 'Bugün' : gunAd(x.gun)) + '</text>'; });
  g += '</g>';
  L.forEach((x, i) => {
    const x0 = pl + i * bw + gap / 2, w = bw - gap, eski = Math.max(0, x.oyuncu - x.yeni), yE = y(eski), yT = y(x.oyuncu), r = Math.min(4, w / 2);
    const ipH = '<b>' + gunAd(x.gun) + (x.gun === v.bugunGun ? ' (bugün)' : '') + '</b><br>' + x.oyuncu + ' oyuncu · ' + x.yeni + ' yeni<br>' + sayi(x.kazanilan) + ' bölüm geçildi' + (x.oyuncu ? ' · kişi başı ' + dk(x.sn / x.oyuncu) : '') + (x.d1 != null && x.d1Kohort ? '<br>Ertesi gün dönen: ' + yuzde(x.d1) + ' (' + x.d1Kohort + ' yeniden)' : '');
    g += '<g class="gun" data-ip="' + esc(ipH) + '"><rect class="hit" x="' + (pl + i * bw) + '" y="' + pt + '" width="' + bw + '" height="' + (H - pt - pb) + '" rx="4"/>';
    if (eski) g += '<path class="s1" d="M' + x0 + ' ' + y(0) + 'V' + (yE + (x.yeni ? 0 : r)) + (x.yeni ? 'H' + (x0 + w) : 'Q' + x0 + ' ' + yE + ' ' + (x0 + r) + ' ' + yE + 'H' + (x0 + w - r) + 'Q' + (x0 + w) + ' ' + yE + ' ' + (x0 + w) + ' ' + (yE + r)) + 'V' + y(0) + 'z" style="fill:var(--s1)"/>';
    if (x.yeni) { const yb = eski ? yE - 2 : y(0); g += '<path d="M' + x0 + ' ' + yb + 'V' + (yT + r) + 'Q' + x0 + ' ' + yT + ' ' + (x0 + r) + ' ' + yT + 'H' + (x0 + w - r) + 'Q' + (x0 + w) + ' ' + yT + ' ' + (x0 + w) + ' ' + (yT + r) + 'V' + yb + 'z" style="fill:var(--s3)"/>'; }
    if (x.oyuncu && (n <= 16 || x.gun === v.bugunGun)) g += '<text class="deger" x="' + (x0 + w / 2) + '" y="' + (yT - 5) + '" text-anchor="middle">' + x.oyuncu + '</text>';
    g += '</g>';
  });
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Günlük oyuncu grafiği">' + g + '</svg>';
}

/* zorluk: kaybetme oranı → 5 basamak */
const zorBas = (b) => { const t = b.kazanma + b.kaybetme; if (t < 3) return -1; const z = b.kaybetme / t; return z < 0.1 ? 0 : z < 0.25 ? 1 : z < 0.4 ? 2 : z < 0.6 ? 3 : 4; };
function huni(adimlar) {
  const m = Math.max(1, adimlar[0].n);
  return '<div class="huni">' + adimlar.map((a, i) => '<div class="adim"><span>' + a.ad + '</span><span class="sag">' + sayi(a.n) + (i ? '<small>' + oranYaz(a.n, adimlar[i - 1].n) + '</small>' : '') + '</span><span class="yol"><i style="width:' + Math.max(a.n ? 3 : 0, Math.round((a.n / m) * 100)) + '%"></i></span></div>').join('') + '</div>';
}

/* v3: öneriler — eşikler Onur'un Knock Shot panosundaki gibi: yarıda bırakma %30 ve üstü sorun, %15–30 dikkat */
const ONERI = { enAzOyuncu: 10, sorun: 0.30, dikkat: 0.15 };
function oneriler(v) {
  const out = [];
  const B = (v.bolumler || []).filter((b) => b.lv > 0 && b.lv < 100000 && b.oyuncu > 0).map((b) => ({ ...b, bir: Math.max(0, b.oyuncu - b.kazanan), oran: Math.max(0, b.oyuncu - b.kazanan) / b.oyuncu }));
  const yeter = B.filter((b) => b.oyuncu >= ONERI.enAzOyuncu).sort((a, b) => b.oran - a.oran || b.bir - a.bir);
  const en = yeter[0];
  if (en && en.oran >= ONERI.dikkat) out.push({ d: en.oran >= ONERI.sorun ? 'sorun' : 'dikkat', b: en.lv + '. bölümü dene. ' + en.oyuncu + ' kişiden ' + en.bir + '\'i geçemeden bıraktı (%' + Math.round(en.oran * 100) + ').', a: 'Yarıda bırakma %30 ve üstü sorun, %15–30 dikkat. En az ' + ONERI.enAzOyuncu + ' kişinin oynadığı bölümlere bakılır.' });
  else if (!yeter.length) { const az = B.filter((b) => b.oyuncu >= 3).sort((a, b) => b.oran - a.oran)[0]; if (az && az.oran >= ONERI.sorun) out.push({ d: 'bilgi', b: 'Karar için erken: hiçbir bölümü ' + ONERI.enAzOyuncu + ' kişi oynamadı.', a: 'Şimdilik en çok bırakılan ' + az.lv + '. bölüm (' + az.oyuncu + ' kişiden ' + az.bir + ').' }); }
  const I = v.icerik || {};
  if (I.yeniIlkEski) out.push({ d: 'dikkat', b: 'Yeni gelen ' + I.yeni + ' oyuncunun ' + I.yeniIlkEski + '\'i ilk oturumu eski içerikle oynadı' + (I.yeniSonraGuncel != null ? ', ' + I.yeniSonraGuncel + '\'i sonra güncellendi' : '') + '.', a: 'Çözüm: mağaza sürümüne son içerik ve ilk açılışta güncel içeriği indirme (planlandı).' });
  if (I.aktif && I.aktifGuncel < I.aktif) out.push({ d: 'bilgi', b: 'Son 2 günde oynayan ' + I.aktif + ' kişiden ' + (I.aktif - I.aktifGuncel) + '\'i hâlâ eski içerikte.', a: 'Oyunu kapatıp açınca güncel içerik gelir.' });
  const H = v.hata || {}; if (H.son24 >= 10) out.push({ d: 'sorun', b: 'Son 24 saatte ' + H.son24 + ' hata raporu geldi.', a: 'Teknik → Hatalar bölümüne bak.' });
  const o = v.ozet || {}; if (o.d1Kohort >= 20 && o.d1 != null && o.d1 < 0.2) out.push({ d: 'dikkat', b: 'Yeni gelenlerin ancak %' + Math.round(o.d1 * 100) + '\'i ertesi gün döndü.', a: 'İlk bölümler ve ilk oturum deneyimine bak.' });
  if (!out.length) out.push({ d: 'iyi', b: 'Acil bir sorun görünmüyor.', a: 'Bölümler, hatalar ve dönüş normal.' });
  const sira = { sorun: 0, dikkat: 1, bilgi: 2, iyi: 3 }; return out.sort((a, b) => sira[a.d] - sira[b.d]).slice(0, 4);
}

/* v3: oyuncu tablosu + kartı */
const pfAd = (pf) => (pf === 'android' ? 'Android' : pf === 'ios' ? 'iOS' : pf === 'web' ? 'Web' : pf || '?');
const surumHap = (x, g) => esc(x || '?') + (x && g ? (x === g ? '<span class="etiket yesil">güncel</span>' : '<span class="etiket eski">eski</span>') : '');
const zamanOnce = (ms) => { const d = Math.max(0, Date.now() - ms) / 60000; return d < 1 ? 'şimdi' : d < 60 ? Math.round(d) + ' dk önce' : d < 1440 ? Math.round(d / 60) + ' sa önce' : Math.round(d / 1440) + ' gün önce'; };
function oySuz(v) {
  const q = $('oyAra').value.trim().toLowerCase(), pf = $('oyPf').value, yn = $('oyYeni').checked, es = $('oyEski').checked, sa = $('oySatin').checked;
  return (v.oyuncular || []).filter((x) => (!q || x.k.toLowerCase().includes(q)) && (!pf || x.pf === pf) && (!yn || (x.ilk && x.ilk >= v.bas && x.ilk <= v.son)) && (!es || (v.guncel && x.v !== v.guncel)) && (!sa || x.iap > 0));
}
function oyTabloCiz(v) {
  const L = oySuz(v), gor = L.slice(0, oySayi);
  $('oyTablo').innerHTML = L.length ? '<table class="oy-tablo"><thead><tr><th>Oyuncu</th><th>Son görülme</th><th>Platform · sürüm</th><th>Ulaştığı bölüm</th><th>Gün</th><th>Reklam</th><th>Lig</th><th>Satın alma</th></tr></thead><tbody>'
    + gor.map((x, i) => '<tr data-i="' + (v.oyuncular.indexOf(x)) + '" tabindex="0"><td><code>' + esc(x.k) + '</code> ' + bayrak(x.cc) + (x.ilk && x.ilk >= v.bas && x.ilk <= v.son ? '<span class="etiket yesil">yeni</span>' : '') + '</td><td>' + zamanOnce(x.st) + '</td><td>' + pfAd(x.pf) + ' · ' + surumHap(x.v, v.guncel) + '</td><td>' + (x.mx || '–') + '</td><td>' + x.gun + '</td><td>' + sayi((x.gi || 0) + (x.od || 0)) + '</td><td>' + (x.lig != null && RUTBE[x.lig] ? RUTBE[x.lig].t : '–') + '</td><td>' + (x.iap ? '✓' : '–') + '</td></tr>').join('') + '</tbody></table>'
    : bos('Bu süzgece uyan oyuncu yok.');
  $('oyDaha').hidden = L.length <= gor.length; $('oyDaha').textContent = 'Daha fazla göster (' + gor.length + '/' + L.length + ')';
  $('oyTablo').querySelectorAll('tr[data-i]').forEach((tr) => { const ac = () => oyKartAc(v, v.oyuncular[+tr.dataset.i]); tr.addEventListener('click', ac); tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') ac(); }); });
}
function oyKartAc(v, x) {
  if (!x) return;
  const g14 = new Set(x.g14 || []); let nokta = ''; for (let i = 0; i < 14; i++) { const g = gunKay(v.son, i - 13); nokta += '<i class="' + (g14.has(i) ? 'var' : '') + '" title="' + gunAd(g) + '"></i>'; }
  const ilkEski = v.guncel && x.v0 && x.v0 !== v.guncel;
  $('oyKartIc').innerHTML = '<div class="kart-bas"><div class="kart-kim"><div><h2><code>' + esc(x.k) + '</code> ' + bayrak(x.cc) + '</h2><span class="note">' + ulke(x.cc) + ' · ' + pfAd(x.pf) + ' · ' + esc(x.os || '') + '</span></div></div><button type="button" class="kapat" aria-label="Kapat">✕</button></div>'
    + '<div class="kpis">' + [kutu('Ulaştığı bölüm', x.mx || '–', ''), kutu('Oynadığı gün', x.gun, 'seçili dönemde'), kutu('Geçilen bölüm', sayi(x.w), 'seçili dönemde'), kutu('Reklam', sayi((x.gi || 0) + (x.od || 0)), sayi(x.gi) + ' geçiş · ' + sayi(x.od) + ' ödüllü')].join('') + '</div>'
    + '<h3>Kimlik ve geliş</h3><table class="kv"><tr><td>İlk geldiği gün</td><td>' + (x.ilk ? gunAd(x.ilk) : 'bilinmiyor') + '</td></tr><tr><td>Son görülme</td><td>' + zamanOnce(x.st) + '</td></tr><tr><td>Şu anki sürüm</td><td>' + surumHap(x.v, v.guncel) + '</td></tr><tr><td>İlk oturumdaki sürüm</td><td>' + esc(x.v0 || '?') + (ilkEski ? ' <span class="etiket eski">eski içerikle başladı</span>' : '') + '</td></tr><tr><td>Lig</td><td>' + (x.lig != null && RUTBE[x.lig] ? RUTBE[x.lig].t + ' · ' + x.lt + ' deneme' : 'oynamadı') + '</td></tr><tr><td>İpucu</td><td>' + sayi(x.ip) + '</td></tr><tr><td>Reklamsız satın alma</td><td>' + (x.iap ? 'aldı' : 'yok') + '</td></tr></table>'
    + '<h3>Son 14 günde oynadığı günler</h3><div class="g14">' + nokta + '</div><p class="note">' + gunAd(gunKay(v.son, -13)) + ' → ' + gunAd(v.son) + '. Nereden geldiği (reklam/mağaza) oyunda tutulmuyor.</p>';
  $('oyKart').showModal();
}
function icerikCiz(v) {
  const I = v.icerik || {};
  $('icerikKpis').innerHTML = [
    kutu('Güncel içerikte', I.aktif ? I.aktifGuncel + ' / ' + I.aktif : '–', I.guncel ? 'son 2 günde oynayan · güncel ' + esc(I.guncel) : 'güncel sürüm bilinmiyor'),
    kutu('Eski içerikte', I.aktif ? String(I.aktif - I.aktifGuncel) : '–', 'son 2 günde oynayan'),
    kutu('İlk oturumu eski içerikle', I.yeni ? (I.yeniIlkEski || 0) + ' / ' + I.yeni : '–', 'bu dönem gelen yeni oyuncu'),
    kutu('Sonra güncellenen', I.yeniIlkEski ? (I.yeniSonraGuncel || 0) + ' / ' + I.yeniIlkEski : '–', 'eski içerikle başlayıp güncele geçen'),
  ].join('');
  $('icerikIlk').innerHTML = (I.ilkSurum || []).length ? '<h4>Yeni oyuncuların ilk oturumdaki sürümü</h4>' + cubuklar(I.ilkSurum.map((x) => ({ ad: surumHap(x.v, I.guncel), n: x.n, alt: 'oyuncu', vurgu: x.v === I.guncel }))) : '';
}

function ciz() {
  const v = veri; if (!v) return;
  const sk = secim.startsWith('ozel|') ? 'ozel' : secim;
  document.querySelectorAll('#aralik [data-g]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.g === sk)));
  const inc = v.inceleme || { gizli: true, n: 0 };
  $('inceleBtn').setAttribute('aria-pressed', String(!!inc.gizli)); $('inceleBtn').textContent = inc.gizli ? 'Apple inceleme cihazları gizli' + (inc.n ? ' (' + inc.n + ')' : '') : 'Apple inceleme cihazları dahil';
  const o = v.ozet, b = o.bugun || {}, d = o.dun, L = v.gunler;
  const tekGun = v.bas === v.son, donemAd = tekGun ? (v.son === v.bugunGun ? 'Bugün' : v.son === gunKay(v.bugunGun, -1) ? 'Dün' : gunAd(v.son)) : (v.son === v.bugunGun && v.aralikAd !== 'ozel' ? 'Son ' + v.aralik + ' gün' : gunAd(v.bas) + ' – ' + gunAd(v.son));
  const onceAd = tekGun ? 'bir önceki güne' : 'önceki ' + v.aralik + ' güne';
  $('okNot').textContent = (tekGun ? donemAd + ', ' + gunAd(v.son) : donemAd + ' (' + gunAd(v.bas) + ' – ' + gunAd(v.son) + ')') + ' · İstanbul saati. Karşılaştırma: ' + gunAd(v.karsi.bas) + (v.karsi.bas !== v.karsi.son ? ' – ' + gunAd(v.karsi.son) : '') + '.';
  document.querySelector('.sayfa-baslik').textContent = donemAd;

  /* özet cümlesi (v3: seçili dönem + önceki dönemle karşılaştırma) */
  const KR = v.karsi || {}, araYeni = L.reduce((t, x) => t + (x.yeni || 0), 0), araReklam = (o.gecis || 0) + (o.odullu || 0);
  const yuzdeFark = (a, b) => (KR.eksik && !b ? null : b ? (a - b) / b : a ? null : 0);
  const farkYaz = (a, b) => { const f = yuzdeFark(a, b); if (f == null) return KR.eksik ? '<span class="fark ayni">önceki dönemde veri yok</span>' : ''; const r = Math.round(f * 100); return '<span class="fark ' + (r > 0 ? 'art' : r < 0 ? 'az' : 'ayni') + '">' + (r > 0 ? '+' : '') + '%' + r + '</span> ' + onceAd + ' göre'; };
  const zorBugun = (v.zorlar || [])[0];
  let cumle = donemAd + ' <b>' + sayi(o.araOyuncu) + ' kişi</b> oynadı' + (araYeni ? ', <b>' + araYeni + '</b>\'i yeni' : '') + '.';
  const fO = yuzdeFark(o.araOyuncu, KR.oyuncu), fY = yuzdeFark(araYeni, KR.yeni);
  if (fO != null) cumle += ' Oynayan ' + onceAd + ' göre <b>' + (fO >= 0 ? '+' : '') + '%' + Math.round(fO * 100) + '</b>' + (fY != null ? ', yeni oyuncu <b>' + (fY >= 0 ? '+' : '') + '%' + Math.round(fY * 100) + '</b>' : '') + '.';
  else if (KR.eksik) cumle += ' Önceki dönemde veri olmadığı için karşılaştırma yok.';
  if (o.canli) cumle += ' Şu an <b>' + o.canli + '</b> kişi oyunda.';
  cumle += ' ' + sayi(o.kazanilan) + ' bölüm geçildi.';
  if (zorBugun) cumle += ' En çok <b>' + zorBugun.lv + '. bölümde</b> takılıyorlar (%' + Math.round((1 - zorBugun.kazanmaOran) * 100) + ' kaybediyor).';
  const lg = v.ozel || {}; if (lg.tour_start) cumle += ' Ligde <b>' + lg.tour_start.k + ' kişi</b> deneme yaptı.';
  $('ozetCumle').innerHTML = cumle;

  const oyGun = L.reduce((t, x) => t + (x.oyuncu || 0), 0), kisiSure = oyGun ? o.sn / oyGun : 0, D7 = v.d7 || { kohort: 0 };
  $('kpis').innerHTML = [
    kutu2('Şu an oynayan', sayi(o.canli), 'son 15 dakikada', 'Oyunu şu an açık tutanlar.', null, 'ana'),
    kutu2('Oynayan', sayi(o.araOyuncu), farkYaz(o.araOyuncu, KR.oyuncu), 'Seçili dönemde oyunu en az bir kez açan kişi. Birden çok gün oynayan bir kez sayılır.', L.map((x) => x.oyuncu)),
    kutu2('Yeni oyuncu', sayi(araYeni), farkYaz(araYeni, KR.yeni), 'Oyunu bu dönemde ilk kez açanlar.', L.map((x) => x.yeni), 'yesil'),
    kutu2('Geçilen bölüm', sayi(o.kazanilan), farkYaz(o.kazanilan, KR.kazanilan), 'Bitirilen sayfa sayısı.', L.map((x) => x.kazanilan)),
    kutu2('Oyuncu başı süre', oyGun ? dk(kisiSure) : '–', 'oynadığı gün başına', 'Bir kişinin bir günde oyunda geçirdiği ortalama süre.', L.map((x) => (x.oyuncu ? x.sn / x.oyuncu : 0))),
    kutu2('Ertesi gün dönen', yuzde(o.d1), o.d1Kohort ? sayi(o.d1Kohort) + ' yeni oyuncudan' + (o.d1Kohort < 20 ? ' · karar için erken' : '') : 'en az 2 gün veri gerekir', 'Yeni gelenlerin kaçı ertesi gün tekrar oynadı.', null),
    kutu2('7. gün dönen', D7.kohort ? yuzde(D7.donen / D7.kohort) : '–', D7.kohort ? D7.donen + ' / ' + D7.kohort + ' yeni oyuncu · ' + gunAd(D7.bas) + (D7.bas !== D7.son ? '–' + gunAd(D7.son) : '') + ' gelenler' + (D7.kohort < 20 ? ' · karar için erken' : '') : 'en az 8 gün veri gerekir', 'İlk geldiği günden tam 7 gün sonra yeniden oynayanlar. Son tamamlanan 7 günün gelenlerine bakılır.', null),
  ].join('');

  /* bugün ne yapmalıyım? */
  $('oneriler').innerHTML = oneriler(v).map((x) => '<li class="oneri-' + x.d + '"><span class="oneri-et">' + ({ sorun: 'Sorun', dikkat: 'Dikkat', iyi: 'İyi', bilgi: 'Bilgi' }[x.d]) + '</span><div><b>' + x.b + '</b>' + (x.a ? '<span>' + x.a + '</span>' : '') + '</div></li>').join('');

  /* oyuncular */
  $('grafik').innerHTML = gunGrafik(v); ipBagla($('grafik'));
  oyTabloCiz(v); icerikCiz(v); if (typeof kaynakCiz === 'function') kaynakCiz();
  $('gunTablo').innerHTML = '<table><thead><tr><th>Gün</th><th>Oynayan</th><th>Yeni</th><th>Geçilen</th><th>Kaybedilen</th><th>Kişi başı</th><th>Geçiş rek.</th><th>Ödüllü</th><th>Satın alma</th><th>Ertesi gün</th></tr></thead><tbody>'
    + L.slice().reverse().map((x) => '<tr><td>' + gunAd(x.gun) + '</td><td>' + sayi(x.oyuncu) + '</td><td>' + sayi(x.yeni) + '</td><td>' + sayi(x.kazanilan) + '</td><td>' + sayi(x.kaybedilen) + '</td><td>' + (x.oyuncu ? dk(x.sn / x.oyuncu) : '–') + '</td><td>' + sayi(x.gecis) + '</td><td>' + sayi(x.odullu) + '</td><td>' + sayi(x.satin) + '</td><td>' + (x.d1Kohort ? yuzde(x.d1) : '–') + '</td></tr>').join('') + '</tbody></table>';

  /* dünyalar */
  const DW = v.dunyalar || [], dm = Math.max(1, ...DW.map((x) => x.girdi));
  $('dunyalar').innerHTML = DW.length ? DW.map((x) => '<div class="dunya' + (x.girdi ? '' : ' bos') + '"><span class="ad">' + (x.d + 1) + '. ' + DUNYA[x.d] + '<small>Bölüm ' + (x.d * 30 + 1) + '–' + (x.d * 30 + 30) + '</small></span><span class="yol"><i class="g" style="width:' + (x.girdi / dm) * 100 + '%"></i><i class="b" style="width:' + (x.bitirdi / dm) * 100 + '%"></i></span><span class="sag"><b>' + x.girdi + '</b> girdi · <b>' + x.bitirdi + '</b> bitirdi</span></div>').join('') : bos();

  /* zorluk haritası */
  const BL = new Map((v.bolumler || []).filter((x) => x.lv <= 300).map((x) => [x.lv, x]));
  $('zorLejant').innerHTML = '<span>kolay</span><i class="h-kare v0"></i><i class="h-kare v1"></i><i class="h-kare v2"></i><i class="h-kare v3"></i><i class="h-kare v4"></i><span>zor</span><i class="h-kare yok" style="margin-left:8px"></i><span>az veri</span>';
  let h = '';
  for (let w = 0; w < 10; w++) {
    h += '<div class="h-satir"><span class="ad">' + (w + 1) + '. ' + DUNYA[w] + '</span><div class="h-kareler">';
    for (let i = 1; i <= 30; i++) {
      const lv = w * 30 + i, x = BL.get(lv), z = x ? zorBas(x) : -1, t = x ? x.kazanma + x.kaybetme : 0;
      const det = '<b>' + lv + '. bölüm</b> · ' + DUNYA[w] + '<br>' + (x ? (t ? '%' + Math.round((x.kaybetme / t) * 100) + ' kaybediyor · ' + t + ' bitiş · ' + x.oyuncu + ' oyuncu' : x.oyuncu + ' oyuncu başladı') + (x.kazanma ? '<br>Ortalama kazanma süresi ' + sure(x.snKazan) : '') + (x.ipucu ? ' · ' + x.ipucu + ' ipucu' : '') + (x.yarim ? ' · ' + x.yarim + ' yarım' : '') : 'Bu aralıkta oynanmadı.');
      h += '<button type="button" class="h-kare ' + (z < 0 ? 'yok' : 'v' + z) + '" data-lv="' + lv + '" data-d="' + esc(det) + '" aria-label="' + lv + '. bölüm"></button>';
    }
    h += '</div></div>';
  }
  $('harita').innerHTML = h;
  $('harita').querySelectorAll('.h-kare').forEach((k) => {
    const sec = () => { $('harita').querySelectorAll('.h-kare.sec').forEach((e) => e.classList.remove('sec')); k.classList.add('sec'); $('haritaDetay').innerHTML = k.dataset.d; };
    k.addEventListener('click', sec);
    k.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') ipGoster(k.dataset.d, e.clientX, e.clientY); });
    k.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') ipGizle(); });
  });
  $('zorlar').innerHTML = cubuklar(v.zorlar.map((x) => ({ ad: x.lv + '. bölüm', n: Math.round((1 - x.kazanmaOran) * 100), yazi: '%' + Math.round((1 - x.kazanmaOran) * 100), alt: 'kaybediyor · ' + sayi(x.kazanma + x.kaybetme) + ' kez' })), 100);
  $('birakilan').innerHTML = cubuklar(v.birakilan.map((x) => ({ ad: x.lv + '. bölüm', n: x.yarim, alt: 'kez' })));
  const B = v.bolumler;
  $('bolumTablo').innerHTML = B.length ? '<table><thead><tr><th>Bölüm</th><th>Oyuncu</th><th>Kazanma</th><th>Kaybetme</th><th>Yarım</th><th>Ort. süre</th><th>İpucu</th><th>Devam</th></tr></thead><tbody>'
    + B.map((x) => '<tr><td>' + (x.lv >= 200000 ? 'Lig' : x.lv >= 100000 ? 'Günün Sayfası' : x.lv) + '</td><td>' + sayi(x.oyuncu) + '</td><td><span class="oran ' + oranSinif(x.kazanmaOran) + '">' + yuzde(x.kazanmaOran) + '</span></td><td>' + sayi(x.kaybetme) + '</td><td>' + sayi(x.yarim) + '</td><td>' + (x.kazanma ? x.snKazan + ' sn' : '–') + '</td><td>' + sayi(x.ipucu) + '</td><td>' + (x.devamTeklif ? x.devamEvet + '/' + x.devamTeklif : '–') + '</td></tr>').join('') + '</tbody></table>' : bos();

  /* lig */
  const Z = v.ozel || {}, g0 = (k) => (Z[k] ? Z[k].k : 0), LG = v.lig || { rutbe: [0, 0, 0, 0, 0], sonuc: [], sure: [] };
  $('ligKpis').innerHTML = [
    kutu2('Lig daveti gören', sayi(g0('tour_inv')), 'kişi', 'Bölüm sonunda lig daveti çıkanlar.'),
    kutu2('"Şimdi uç" diyen', sayi(g0('tour_inv_go')), g0('tour_inv') ? oranYaz(g0('tour_inv_go'), g0('tour_inv')) + ' davetten' : '', 'Davetten lige gidenler.'),
    kutu2('Deneme başlatan', sayi(g0('tour_start')), Z.tour_start ? sayi(Z.tour_start.n) + ' deneme' : '', 'Ligde en az bir deneme yapan kişi.'),
    kutu2('Deneme bitiren', sayi(g0('tour_done')), Z.tour_done ? 'ortalama ' + sure(Z.tour_done.ort) : '', '5 sayfayı sonuna kadar bitirenler.'),
    kutu2('Reklamla hak alan', sayi(g0('tour_ad')), Z.tour_ad ? sayi(Z.tour_ad.n) + ' reklam' : '', '3 hakkı bitince reklam izleyip +1 hak alanlar.'),
    kutu2('Tur sonucu alan', sayi(g0('tour_award')), '', 'Turu bitince sonucu otomatik gelenler.'),
  ].join('');
  const rm = Math.max(1, ...LG.rutbe);
  $('rutbe').innerHTML = LG.rutbe.some((x) => x) ? LG.rutbe.map((n, k) => '<div class="rutbe-sat">' + amblem(k) + '<span>' + RUTBE[k].t + '</span><span class="yol"><i style="width:' + (n ? Math.max(3, (n / rm) * 100) : 0) + '%"></i></span><b>' + n + '</b></div>').join('') : bos('Henüz ligde oynayan yok.');
  let yk = 0, kl = 0, ds = 0; for (const r of LG.sonuc) { if (r.yeni > r.eski) yk += r.n; else if (r.yeni < r.eski) ds += r.n; else kl += r.n; }
  $('ligSonuc').innerHTML = yk + kl + ds ? '<div class="sonuc3"><div class="yuk"><b>▲ ' + yk + '</b><span>yükseldi</span></div><div><b>● ' + kl + '</b><span>kaldı</span></div><div class="dus"><b>▼ ' + ds + '</b><span>düştü</span></div></div>' : bos('Bu aralıkta biten tur yok. İlk tur 19 Aralık 00:00\'da bitiyor.');
  $('ligSure').innerHTML = LG.sure.length ? cubuklar(LG.sure.sort((a, c) => a.tier - c.tier).map((x) => ({ ad: RUTBE[x.tier] ? RUTBE[x.tier].t : '?', n: x.ort, yazi: sure(x.ort), alt: 'ortalama · en iyi ' + sure(x.en) + ' · ' + x.n + ' deneme' }))) : bos('Henüz biten deneme yok.');

  /* davetler ve paylaşım */
  const GS = v.gunSayfa || { basla: { k: 0 }, bitir: { k: 0 } };
  $('gsHuni').innerHTML = g0('daily_inv') ? huni([{ ad: 'Davet gösterildi', n: g0('daily_inv') }, { ad: '"Şimdi oyna" dedi', n: g0('daily_inv_go') }, { ad: 'Günün Sayfası\'nı bitirdi', n: Math.min(GS.bitir.k, g0('daily_inv_go')) }]) + '<p class="hnot">Aralıkta Günün Sayfası\'nı bitiren toplam: ' + GS.bitir.k + ' kişi (davetsiz gelenler dahil).</p>' : bos('Bu aralıkta davet gösterilmedi.');
  $('ligHuni').innerHTML = g0('tour_inv') ? huni([{ ad: 'Davet gösterildi', n: g0('tour_inv') }, { ad: '"Şimdi uç" dedi', n: g0('tour_inv_go') }, { ad: 'Denemeyi bitirdi', n: Math.min(g0('tour_done'), g0('tour_inv_go')) }]) : bos('Bu aralıkta lig daveti gösterilmedi.');
  const pk = (v.tiklama.kaynaklar || []).find((x) => x.kaynak === 'pasaport');
  $('paylasKpis').innerHTML = [
    kutu2('Günlük sonuç paylaşan', sayi(g0('share')), Z.share ? sayi(Z.share.n) + ' paylaşım' : '', 'Günün Sayfası sonucunu paylaşanlar.'),
    kutu2('Pasaport paylaşan', sayi(g0('share_ps')), '', 'Dünya bitince damga notundan paylaşanlar.'),
    kutu2('Pasaport linkinden gelen', sayi(pk ? pk.n : 0), 'App Store\'a tıklama', 'Paylaşılan linke basıp App Store\'a gidenler.'),
    kutu2('Etkinlikten açan', sayi(g0('evt_open')), 'App Store etkinlik kartından', '"Dört Yeni Dünya" etkinlik kartından oyunu açanlar.'),
  ].join('');

  /* reklam */
  const aOy = o.araOyuncu || 0, devamT = o.devamEvet + o.devamHayir;
  $('rkKpis').innerHTML = [
    kutu('Geçiş reklamı', sayi(o.gecis), aOy ? (o.gecis / aOy).toFixed(1).replace('.', ',') + ' / oyuncu' : ''),
    kutu('Ödüllü reklam', sayi(o.odullu), aOy ? (o.odullu / aOy).toFixed(1).replace('.', ',') + ' / oyuncu' : ''),
    kutu('Reklamsız satın alma', sayi(o.satin), aOy ? yuzde(o.satin / aOy) + ' oyuncu' : ''),
    kutu('Devam teklifi kabul', devamT ? yuzde(o.devamEvet / devamT) : '–', devamT ? sayi(o.devamEvet) + ' / ' + sayi(devamT) : 'can bitince sorulan'),
  ].join('');
  $('odulTur').innerHTML = v.odulTur.length ? '<h4>Ödüllü reklam neden izlendi</h4>' + cubuklar(v.odulTur.map((x) => ({ ad: esc(ODUL[x.s] || (x.s === 'tour' ? 'Lig: +1 hak' : x.s) || 'Diğer'), n: x.n }))) : '';

  /* pul ve market (18 Ara 2026, OTA 1.0.34) */
  pulCiz(v);

  /* teknik */
  $('sticker').innerHTML = cubuklar(v.stickerTur.map((x) => ({ ad: esc(STICKER[x.s] || x.s), n: x.k, alt: 'oyuncu' })));
  const sT = v.surum.reduce((a, x) => a + x.k, 0), guncelK = v.surum.filter((x) => x.v === v.guncel).reduce((a, x) => a + x.k, 0);
  $('surumOzet').textContent = v.guncel && sT ? 'güncel ' + v.guncel + ': oyuncuların ' + yuzde(guncelK / sT) + '\'si' : '';
  $('surum').innerHTML = cubuklar(v.surum.map((x) => ({ ad: esc(x.v || '?') + ' <small class="dur">' + esc(x.pf === 'android' ? 'Android' : x.pf === 'ios' ? 'iOS' : x.pf || '') + '</small>' + (x.v === v.guncel ? '<span class="etiket yesil">güncel</span>' : ''), n: x.k, alt: 'oyuncu', vurgu: x.v === v.guncel })));
  $('ulke').innerHTML = cubuklar(v.ulke.map((x) => ({ ad: ulke(x.cc), n: x.k })));
  $('isletim').innerHTML = cubuklar(v.isletim.map((x) => ({ ad: esc(x.os || 'Bilinmiyor'), n: x.k })));
  const H = v.hata;
  $('hataOzet').textContent = 'son 24 saatte ' + sayi(H.son24);
  $('hata').innerHTML = (H.surum.length ? cubuklar(H.surum.map((x) => ({ ad: esc(x.v || '?'), n: x.n, alt: 'hata' }))) : bos('Bu aralıkta hata raporu yok. 👍'))
    + H.bas.map((x) => '<div class="hata-sat"><code>' + esc(x.msg) + '</code><span class="dur">' + sayi(x.n) + ' kez · sürüm ' + esc(x.v) + ' · ' + esc(x.kind) + ' · son ' + gunAd(new Date(x.son + 3 * 3600000).toISOString().slice(0, 10)) + ' ' + saat(x.son) + '</span></div>').join('');
  const T = v.tiklama, tT = T.gunler.reduce((a, x) => a + x.ios, 0);
  $('tkOzet').textContent = sayi(tT) + ' tıklama';
  $('tiklama').innerHTML = tT ? cubuklar(T.kaynaklar.map((x) => ({ ad: esc(x.kaynak), n: x.n }))) : bos('Bu aralıkta tıklama yok.');
  const K = v.kullanim;
  $('kullanim').innerHTML = K ? [
    kutu('Bugün okuma', sayi(K.bugun.okuma), yuzde(K.bugun.okuma / K.okumaSinir) + ' / ' + sayi(K.okumaSinir)),
    kutu('Bugün yazma', sayi(K.bugun.yazma), yuzde(K.bugun.yazma / K.yazmaSinir) + ' / ' + sayi(K.yazmaSinir)),
    kutu('Dün okuma', sayi(K.dun.okuma), ''), kutu('Dün yazma', sayi(K.dun.yazma), ''),
  ].join('') : '';
  navYerles();
}

/* ───── pul ve market (18 Ara 2026): jf_ev pul / pul_use / skin ───── */
const PULKAY = { win: 'Sayfa geçme', x2: '2 katına (ödüllü reklam)', chest: 'Günlük sandık', chest_ad: 'Sandık (reklamlı)', daily: 'Günün Sayfası', tour: 'Lig ödülü', stamp: 'Dünya damgası', replay: 'Tekrar oynanan sayfa' };
const PULYER = { hint: 'İpucu', continue: 'Devam et', tour_try: 'Lig: +1 hak' };
const KAPLAMA = { klasik: 'Klasik defter', gazete: 'Gazete', harita: 'Eski harita', kraft: 'Kraft kâğıdı', origami: 'Origami', gece: 'Yıldızlı gece', kar: 'Kar kâğıdı', altin: 'Siyah altın' };
function pulCiz(v) {
  const P = v.pul || { kazanc: [], harcama: [], takilan: [], sahip: 0, ortBakiye: null, enBakiye: 0 };
  const top = (l) => l.reduce((a, x) => a + (x.top || 0), 0), kz = top(P.kazanc), hr = top(P.harcama);
  const x2 = P.kazanc.find((x) => x.s === 'x2'), kap = P.harcama.filter((x) => /^skin_/.test(x.s)), kapK = kap.reduce((a, x) => a + x.k, 0);
  const az = P.sahip > 0 && P.sahip < 30 ? ' · karar için erken (' + P.sahip + ' kişi)' : '';
  $('pulKpis').innerHTML = [
    kutu('Pul kazanan', sayi(P.sahip), 'oyuncu' + az),
    kutu('Kazanılan pul', sayi(kz), P.sahip ? Math.round(kz / P.sahip) + ' / oyuncu' : ''),
    kutu('Harcanan pul', sayi(hr), kz ? yuzde(hr / kz) + ' kazanılanın' : ''),
    kutu('"2 katına" izleyen', sayi(x2 ? x2.k : 0), x2 ? sayi(x2.n) + ' ödüllü reklam' : 'ödüllü reklam'),
    kutu('Kaplama alan', sayi(kapK), kap.length ? sayi(kap.reduce((a, x) => a + x.n, 0)) + ' alım' : 'pulla'),
    kutu('Ortalama bakiye', P.ortBakiye == null ? '–' : sayi(P.ortBakiye), P.enBakiye ? 'en yüksek ' + sayi(P.enBakiye) : 'son görülen'),
  ].join('');
  $('pulKaz').innerHTML = P.kazanc.length ? cubuklar(P.kazanc.sort((a, b) => b.top - a.top).map((x) => ({ ad: esc(PULKAY[x.s] || x.s), n: x.top, alt: sayi(x.k) + ' kişi' }))) : bos('Bu aralıkta pul kazanılmadı ya da pul verisi henüz yok.');
  const har = P.harcama.filter((x) => !/^skin_/.test(x.s));
  $('pulHar').innerHTML = P.harcama.length ? cubuklar(har.concat(kap.length ? [{ s: 'kaplama', top: kap.reduce((a, x) => a + x.top, 0), k: kapK }] : []).sort((a, b) => b.top - a.top).map((x) => ({ ad: esc(x.s === 'kaplama' ? 'Kaplama alımı' : PULYER[x.s] || x.s), n: x.top, alt: sayi(x.k) + ' kişi' }))) : bos('Bu aralıkta pul harcanmadı.');
  $('pulKap').innerHTML = kap.length ? cubuklar(kap.sort((a, b) => b.k - a.k).map((x) => { const id = x.s.slice(5); return { ad: esc(KAPLAMA[id] || id), n: x.k, alt: 'kişi' }; })) : bos('Henüz pulla kaplama alan yok.');
  $('pulTak').innerHTML = P.takilan.length ? cubuklar(P.takilan.sort((a, b) => b.k - a.k).map((x) => ({ ad: esc(KAPLAMA[x.s] || x.s), n: x.k, alt: 'kişi' }))) : bos('Bu aralıkta kaplama değiştiren yok.');
}

/* ───── v3 kaynaklar: Meta, TikTok, AdMob, App Store Connect, Google Play (GET /api/pano-jetfold-kaynak) ───── */
let kaynak = null, kaynakAralik = '', kaynakKontrol = null;
const para = (n, c) => (n == null ? '–' : Number(n).toLocaleString('tr-TR', { maximumFractionDigits: n >= 100 ? 0 : 2, minimumFractionDigits: n >= 100 ? 0 : 2 }) + ' ' + ({ TRY: '₺', USD: '$', EUR: '€' }[c || 'TRY'] || c));
const KARNE = { iyi: 5 };      // kurulum başı ≤ 5 ₺ devam (Cem'in 16 Ara ölçütü ~3–5 ₺)
async function kaynakGetir(taze) {
  if (!veri || !anahtar) return;
  const ar = veri.bas + '|' + veri.son; if (!taze && kaynak && kaynakAralik === ar) return kaynakCiz();
  if (kaynakKontrol) kaynakKontrol.abort(); const k = new AbortController(); kaynakKontrol = k; const sure = setTimeout(() => k.abort(), 40000);
  $('kaynaklar').innerHTML = '<p class="bos">Kaynaklar yükleniyor…</p>';
  try {
    const r = await fetch('/api/pano-jetfold-kaynak?bas=' + veri.bas + '&son=' + veri.son + (taze ? '&taze=kart' : ''), { headers: { 'x-pano-anahtar': anahtar }, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: k.signal });
    const j = await r.json(); if (!r.ok || !j.ok) throw new Error('cevap');
    kaynak = j; kaynakAralik = ar;
  } catch (e) { if (k !== kaynakKontrol) return; kaynak = null; $('kaynaklar').innerHTML = bos('Kaynaklar alınamadı. "Kaynakları yenile" ile tekrar dene.'); }
  finally { clearTimeout(sure); if (k === kaynakKontrol) kaynakKontrol = null; }
  kaynakCiz();
}
function kaynakCiz() {
  if (!kaynak) { if (!kaynakKontrol) kaynakGetir(false); return; }
  if (veri && kaynakAralik !== veri.bas + '|' + veri.son) return kaynakGetir(false);
  const K = Object.fromEntries(kaynak.kaynaklar.map((x) => [x.id, x])), saatY = kaynak.hesap ? saat(kaynak.hesap) : '';
  const durumY = (x) => (x.kullanilmiyor ? '<span class="nokta-b"></span>' + esc(x.kullanilmiyor) : !x.bagli ? '<span class="nokta-b"></span>Bağlı değil' + (x.eksik.length ? '<small>Eksik: ' + x.eksik.map(esc).join(', ') + '</small>' : '') : x.hata ? '<span class="nokta-b hata"></span>Hata<small>' + esc(x.hata) + '</small>' : '<span class="nokta-b bagli"></span>Bağlı');
  $('kaynaklar').innerHTML = kaynak.kaynaklar.map((x) => '<div class="kaynak"><div><b>' + esc(x.ad) + '</b><small>' + esc(x.ne) + '</small></div><div class="dur">' + durumY(x) + '</div><div class="dur">' + (x.bagli && !x.hata ? 'son çekim ' + saatY : '') + '</div></div>').join('');
  const bagliDegil = (x) => (x && x.bagli && !x.hata && x.veri ? null : '<p class="bos">' + (x && x.hata ? 'Alınamadı: ' + esc(x.hata) : esc((x && x.ad) || '') + ' bağlı değil. Durum → Kaynaklar.') + '</p>');

  /* reklam karnesi */
  const sat = []; let topH = 0, topK = 0, cur = 'TRY';
  for (const id of ['meta', 'tiktok']) {
    const x = K[id]; if (!x) continue;
    if (!(x.bagli && !x.hata && x.veri)) { sat.push('<tr><td><b>' + esc(x.ad) + '</b></td><td colspan="6" class="dur">' + (x.hata ? 'Alınamadı: ' + esc(x.hata) : 'Bağlı değil') + '</td></tr>'); continue; }
    const V = x.veri, h = V.kampanya.reduce((a, c) => a + c.harcama, 0), g = V.kampanya.reduce((a, c) => a + c.gosterim, 0), t = V.kampanya.reduce((a, c) => a + c.tiklama, 0), kr = V.kampanya.reduce((a, c) => a + c.kurulum, 0); cur = V.para || cur;
    topH += h; topK += kr;
    const kb = kr ? h / kr : null, karar = !h ? '<span class="dur">harcama yok</span>' : !kr ? '<span class="etiket eski">kurulum ölçülmedi</span>' : kb <= KARNE.iyi ? '<span class="etiket yesil">devam</span>' : '<span class="etiket eski">pahalı</span>';
    sat.push('<tr><td><b>' + esc(x.ad) + '</b></td><td class="sayi">' + para(h, V.para) + '</td><td class="sayi">' + sayi(g) + '</td><td class="sayi">' + sayi(t) + '</td><td class="sayi">' + sayi(kr) + '</td><td class="sayi">' + (kb == null ? '–' : para(kb, V.para)) + '</td><td>' + karar + '</td></tr>');
    for (const c of V.kampanya) sat.push('<tr class="alt-sat"><td>↳ ' + esc(c.ad) + '</td><td class="sayi">' + para(c.harcama, V.para) + '</td><td class="sayi">' + sayi(c.gosterim) + '</td><td class="sayi">' + sayi(c.tiklama) + '</td><td class="sayi">' + sayi(c.kurulum) + '</td><td class="sayi">' + (c.kurulum ? para(c.harcama / c.kurulum, V.para) : '–') + '</td><td></td></tr>');
  }
  $('karne').innerHTML = '<table class="karne"><thead><tr><th>Platform</th><th class="sayi">Harcama</th><th class="sayi">Gösterim</th><th class="sayi">Tıklama</th><th class="sayi">Kurulum</th><th class="sayi">Kurulum başı</th><th>Karar</th></tr></thead><tbody>' + sat.join('') + '</tbody></table><p class="note">Kurulum = reklam platformunun kendi saydığı (iOS\'ta gecikmeli). Karar ölçütü: kurulum başı ' + KARNE.iyi + ' ₺ ve altı "devam".</p>';
  const yeniOy = veri ? veri.gunler.reduce((a, x) => a + (x.yeni || 0), 0) : 0;
  $('karneCumle').innerHTML = topH ? 'Bu dönemde reklama <b>' + para(topH, cur) + '</b> harcandı, platformlar <b>' + sayi(topK) + ' kurulum</b> saydı' + (topK ? ' (kurulum başı <b>' + para(topH / topK, cur) + '</b>)' : '') + '. Aynı dönemde oyuna <b>' + sayi(yeniOy) + ' yeni oyuncu</b> geldi' + (yeniOy ? ' (yeni oyuncu başı ' + para(topH / yeniOy, cur) + ')' : '') + '.' : (K.meta && K.meta.bagli) || (K.tiktok && K.tiktok.bagli) ? 'Bu dönemde Jetfold kampanyalarında harcama yok.' : 'Reklam hesapları bağlı değil. Bağlanınca harcama ve kurulum başı maliyet burada görünür.';

  /* gelir ve gider */
  const A = K.admob, S = K.appstore, aOk = A && A.bagli && !A.hata && A.veri, sOk = S && S.bagli && !S.hata && S.veri;
  const gRows = [];
  gRows.push(kutu('Reklam geliri (AdMob)', aOk ? para(A.veri.gelir, A.veri.para) : '–', aOk ? sayi(A.veri.gosterim) + ' gösterim · tahmini' : (A && A.hata ? 'alınamadı' : 'bağlı değil')));
  gRows.push(kutu('App Store satışı', sOk ? (S.veri.gelir ? para(S.veri.gelir, S.veri.para || 'USD') : '0') : '–', sOk ? sayi(S.veri.satin) + ' satın alma · net' : (S && S.hata ? 'alınamadı' : 'bağlı değil')));
  gRows.push(kutu('Reklam harcaması', topH ? para(topH, cur) : '–', 'Meta + TikTok'));
  const net = aOk && topH && (A.veri.para || 'TRY') === cur ? A.veri.gelir - topH : null;
  gRows.push(kutu('Reklam geliri − harcama', net == null ? '–' : para(net, cur), net == null ? 'iki taraf da bağlı olunca' : 'App Store satışı hariç (farklı para birimi)'));
  $('gelir').innerHTML = '<div class="kpis dort ic">' + gRows.join('') + '</div><p class="note">Kâr kesin bilinmez: gelir hangi reklamdan geldiğiyle eşleşmiyor. AdMob tutarı tahmini, App Store 1–2 gün geriden gelir.</p>';

  /* nereden geldiler */
  const tk = veri && veri.tiklama ? veri.tiklama.gunler.reduce((a, x) => a + x.ios, 0) : 0;
  $('nereden').innerHTML = sOk ? '<div class="kpis dort ic">' + [kutu('İlk kez indirme', sayi(S.veri.indirme), 'App Store\'un saydığı'), kutu('Siteden App Store\'a', sayi(tk), 'tealbirdgames.com tıklaması')].join('') + '</div>'
      + (S.veri.kaynak && S.veri.kaynak.length ? '<h4>İndirme kaynağı</h4>' + cubuklar(S.veri.kaynak.map((x) => ({ ad: esc(({ 'App Store search': 'App Store araması', 'App Store browse': 'App Store\'da gezinme', 'Web referrer': 'Web sitesi', 'App referrer': 'Başka bir uygulama', 'Unavailable': 'Bilinmiyor' })[x.ad] || x.ad), n: x.n }))) : '')
      + '<p class="note">' + esc(S.veri.kaynakNot || '') + (S.veri.eksikGun && S.veri.eksikGun.length ? ' Raporu olmayan günler: ' + S.veri.eksikGun.map(gunAd).join(', ') + '.' : '') + ' ' + esc(S.veri.not || '') + '</p>'
    : (bagliDegil(S) + '<p class="note">Şimdilik bildiğimiz: siteden App Store\'a ' + sayi(tk) + ' tıklama (Teknik bölümünde kaynaklarıyla).</p>');

  /* Android vitals */
  const P = K.play;
  $('vitals').innerHTML = P && P.bagli && !P.hata && P.veri && (P.veri.cokme.length || P.veri.anr.length) ? '<h4>Android çökme ve donma</h4><div class="scroll"><table><thead><tr><th>Gün</th><th>Çökme oranı</th><th>Donma (ANR)</th><th>Kullanıcı</th></tr></thead><tbody>' + P.veri.cokme.map((c) => { const a = P.veri.anr.find((x) => x.gun === c.gun) || {}; return '<tr><td>' + gunAd(c.gun) + '</td><td>%' + (c.oran * 100).toFixed(2).replace('.', ',') + '</td><td>' + (a.oran != null ? '%' + (a.oran * 100).toFixed(2).replace('.', ',') : '–') + '</td><td>' + sayi(c.kullanici) + '</td></tr>'; }).join('') + '</tbody></table></div><p class="note">' + esc(P.veri.not) + '</p>' : '';
}
$('kaynakYenile').addEventListener('click', () => kaynakGetir(true));

/* bölüm sekmeleri: başlığın altına yapışır, görünen bölüm vurgulanır */
function navYerles() { const n = document.querySelector('.bolum-nav'), u = document.querySelector('.ust'); if (n && u) n.style.top = u.offsetHeight + 'px'; }
let rsz = 0; addEventListener('resize', () => { navYerles(); clearTimeout(rsz); rsz = setTimeout(() => { if (veri) { $('grafik').innerHTML = gunGrafik(veri); ipBagla($('grafik')); } }, 200); });
const navLink = [...document.querySelectorAll('.bolum-nav a')];
if (navLink[0]) navLink[0].classList.add('on');
if ('IntersectionObserver' in window) {
  const gor = new IntersectionObserver((es) => { es.forEach((e) => { if (e.isIntersecting) navLink.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id)); }); }, { rootMargin: '-40% 0px -55% 0px' });
  document.querySelectorAll('section.bolum').forEach((s) => gor.observe(s));
}

/* ───── başla ───── */
let kayitli = null; try { kayitli = localStorage.getItem(DEPO); } catch (e) { /* */ }
if (kayitli) ac(kayitli); else $('giris').hidden = false;
