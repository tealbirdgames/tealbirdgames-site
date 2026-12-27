/* PANO TASARIM 3 (17.12.2026) — yeni pano: "A · Önce sonuç". Veri: /api/pano-ekran (yalnız okur), oyuncu geçmişi /api/pano-oyuncu.
   Her ekranın üstünde tarih seçici (Bugün / Dün / 7 gün / 30 gün / Özel aralık) ve canlı şerit; her kartın kendi tarih çipi vardır:
   kartta farklı tarih seçilirse yalnız o kart değişir (o tarihin verisi ayrıca çekilir). Her sayı sunucudan gelir; burada yalnız yazılır.
   Raporu gelmemiş gün "rapor yok" yazılır, 0 sayılmaz. Önceki dönem karşılaştırması sunucunun eş gün hesabıdır. */
(function () {
  'use strict';
  const H = window.GenelHesap;
  const DEPO = 'vy_pano_okuma_anahtari', SEKME_DEPO = 'jf_pano_genel_aralik', BEKLE = 30000;
  const ONIZLEME = typeof window.SADE_ONIZLEME === 'object' && window.SADE_ONIZLEME !== null;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const depoOku = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const depoYaz = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* yalnız bellekte */ } };
  const simdi = () => (ONIZLEME && window.SADE_ONIZLEME_ZAMAN ? window.SADE_ONIZLEME_ZAMAN : Date.now());
  const bugun = () => H.gunTr(simdi());
  const { sayi, tl, tl2, yuzde, gunAy, gunAyUzun } = H;

  /* ───────── simgeler ───────── */
  const P = {
    ev: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    kisi: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.4 3.4 0 0 1 0 6.8M18 14.7c2 .7 3.2 2.5 3.5 5.3"/>',
    megafon: '<path d="M3 10v4a1 1 0 0 0 1 1h2l5 4V5L6 9H4a1 1 0 0 0-1 1z"/><path d="M15 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12"/>',
    grafik: '<path d="M4 20h16M7 16v-5M11 16V7M15 16v-3M19 16V9"/>',
    cuzdan: '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18M16 14.5h2"/><path d="M6 6V5a2 2 0 0 1 2-2h9"/>',
    oynat: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m10 9 5 3-5 3z"/>',
    canta: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
    katman: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 12.5 9 5 9-5M3 17l9 5 9-5"/>',
    dunya: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
    zil: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    takvim: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14h2M14 14h2"/>',
    sag: '<path d="m9 6 6 6-6 6"/>', asagi: '<path d="m6 9 6 6 6-6"/>', yukari: '<path d="m6 15 6-6 6 6"/>', sol: '<path d="m15 6-6 6 6 6"/>',
    yildiz: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8Z"/>',
    telefon: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    gecmis: '<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3 4v4h4M12 8v4.5l3 2"/>',
    lira: '<circle cx="12" cy="12" r="9"/><path d="M10 6.5v11c3.5 0 6-2 6-5.5M8 11.5l6-2.5M8 14.5l6-2.5"/>',
    hedef: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12 20 4M16.5 4H20v3.5"/>',
    bayrak: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    uyari: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.01"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', ara: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    saat: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', dis: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'
  };
  const ik = (a, s = 'i') => '<svg class="' + s + '" viewBox="0 0 24 24" aria-hidden="true">' + P[a] + '</svg>';
  const LOGO = '<span class="logo"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M3 11.5 21 4l-6.5 16-3.2-6.3z"/><path d="M21 4 11.3 13.7"/></svg></span>';
  const git = (href, yazi) => '<a class="git" href="' + href + '">' + esc(yazi) + ik('sag', 'k') + '</a>';

  /* ───────── istek ───────── */
  let anahtar = ONIZLEME ? 'onizleme' : depoOku(DEPO);
  class YetkiHata extends Error {}
  function sorguAnahtari(yol, sorgu) {
    const l = Object.entries(sorgu || {}).filter(([, v]) => v !== undefined && v !== null && v !== '').sort(([a], [b]) => (a < b ? -1 : 1));
    return yol + '?' + new URLSearchParams(l).toString();
  }
  async function getir(yol, sorgu = {}, { post = false } = {}) {
    const a = sorguAnahtari(yol, sorgu);
    if (ONIZLEME) { const s = sorguAnahtari(yol, Object.fromEntries(Object.entries(sorgu).filter(([k]) => k !== 'taze'))); if (s in window.SADE_ONIZLEME) { const j = JSON.parse(JSON.stringify(window.SADE_ONIZLEME[s])); if (j.koruma && j.koruma.aktif) korumaGoster(j.koruma); return j; } throw new Error('Önizleme verisi yok: ' + s); }
    const c = new AbortController(), t = setTimeout(() => c.abort(), BEKLE);
    try {
      const r = await fetch(a, { method: post ? 'POST' : 'GET', headers: { 'x-pano-anahtar': anahtar || '' }, cache: 'no-store', signal: c.signal });
      if (r.status === 401 || r.status === 403) throw new YetkiHata('Anahtar geçersiz.');
      const j = await r.json().catch(() => null);
      if (j && j.koruma && j.koruma.aktif && !r.ok) korumaGoster(j.koruma);
      if (!r.ok || !j) throw new Error((j && j.mesaj) || 'Sunucu yanıt vermedi (' + r.status + ').');
      if (j.koruma && j.koruma.aktif) korumaGoster(j.koruma);      // PANO D1 AZALT 1: veritabanı günlük sınıra yakın → saklanan sayılar
      return j;
    } finally { clearTimeout(t); }
  }

  /* ───────── veritabanı koruması (PANO D1 AZALT 1) ───────── */
  let korumaSon = null;
  const korumaHtml = () => (korumaSon ? '<div class="koruma-uyari" id="korumaUyari" role="status">' + esc('Pano bugün çok fazla okuma yaptı, sayılar ' + (korumaSon.saat || '—') + ' itibarıyla (03.00’te yenilenir)') + '</div>' : '<div id="korumaUyari" hidden></div>');
  function korumaGoster(k) { korumaSon = k; const e = $('korumaUyari'); if (e) e.outerHTML = korumaHtml(); }

  /* ───────── durum ───────── */
  const kayitliSekme = (() => { try { const v = JSON.parse(depoOku(SEKME_DEPO) || 'null'); return v && v.tur ? v : null; } catch (e) { return null; } })();
  let sekme = kayitliSekme && !H.aralik(kayitliSekme, bugun()).hata ? kayitliSekme : { tur: '7' };
  const kartTarih = new Map();      // kart kimliği → aralık (sekmeden farklıysa)
  const veriBellek = new Map();     // aralık anahtarı → Promise<veri>
  let canli = null, bugunVeri = null, ekranNo = 0;
  function veriAl(r, taze) {
    const k = H.anahtar(r) + '|' + bugun();
    if (taze || !veriBellek.has(k)) {
      const p = getir('/api/jfp/pano-ekran', { ...H.sorgu(r), ...(taze ? { taze: 1 } : {}) });
      veriBellek.set(k, p); p.catch(() => { if (veriBellek.get(k) === p) veriBellek.delete(k); });
    }
    return veriBellek.get(k);
  }

  /* ───────── ortak parçalar ───────── */
  const AD_PLATFORM = { ios: 'iPhone', android: 'Android', web: 'Web' };
  const ulkeAd = (k) => { if (!k) return ''; try { return new Intl.DisplayNames(['tr'], { type: 'region' }).of(String(k).toUpperCase()) || k; } catch (e) { return k; } };
  const RENKLER = ['#F08A3C', '#7A5CFA', '#2FA7A0', '#E0567A', '#3F7FE0', '#C9902B', '#8A57D6', '#3AA36A'];
  const renk = (s) => { let h = 0; for (const c of String(s || '')) h = (h * 31 + c.codePointAt(0)) >>> 0; return RENKLER[h % RENKLER.length]; };
  const harf = (ad) => (String(ad || '?').trim()[0] || '?').toLocaleUpperCase('tr');
  const oncekiDe = (ar) => H.oncekiAd(ar, 'de'), oncekiE = (ar) => H.oncekiAd(ar, 'e'), oncekiY = (ar) => H.oncekiAd(ar, 'yalin');
  const aralikAr = (d) => ({ tur: d.aralik.tur, n: d.aralik.n, bas: d.aralik.bas, bit: d.aralik.bit, bugunDahil: d.aralik.bugunDahil });
  // karşılaştırma cümlesi: k = sunucu nesnesi { deger, onceki, es }; iyiYon: 'artis' | 'azalis' | null; birim: (n) => yazı
  // PANO KAPANIS 1 (P9): bugün bitmediği için kıyasa girmez (sunucu: k.bugunHaric). Önceki dönem 0 ya da çok küçükse yüzde yazılmaz ("%178.950 artış" olmaz).
  const BUYUK = 1000;      // bundan büyük yüzde yazılmaz
  const kiyasEt = (k, ar, hal) => (k && k.bugunHaric && ar.n > 1 ? 'Bitmiş ' + (ar.n - 1) + ' gün, önceki dönemin aynı günlerine' + (hal === 'e' ? ' göre' : '') : oncekiE(ar) + (hal === 'e' ? ' göre' : ''));
  const gunSonu = (k, ar, yazi) => '<p class="alt soluk">' + esc(oncekiY(ar)) + ' ' + yazi + ' · bugün bitmedi, karşılaştırma gün sonunda.</p>';
  function karsCumle(k, ar, { iyiYon = 'artis', birim = (n) => sayi(n), ad = '' } = {}) {
    if (k && !k.es && k.bugunHaric && ar.n === 1) return gunSonu(k, ar, k.onceki === null || k.onceki === undefined ? '—' : esc(birim(k.onceki)));
    if (!k || !k.es) return '<p class="alt soluk">' + esc(oncekiDe(ar)) + ' karşılaştırılacak rapor yok.</p>';
    const es = k.es, d = H.degisim(es.cur, es.onc);
    let cumle, sinif = 'notr';
    if (d.yon === 'ayni') cumle = kiyasEt(k, ar, 'e') + ' değişmedi.';
    else if (es.onc === 0) cumle = oncekiDe(ar) + (k.onceki > 0 ? ' ' + birim(k.onceki) + ' idi; raporlar tamamlanmadan karşılaştırılamaz.' : ' yoktu; karşılaştırılamaz.');
    else if (d.yuzde !== null && Math.abs(d.yuzde) > BUYUK) cumle = oncekiDe(ar) + ' ' + birim(es.onc) + ' idi; çok küçük olduğu için yüzde yazılmaz.';
    else {
      const p = d.yuzde !== null ? yuzde(Math.abs(d.yuzde), Math.abs(d.yuzde) >= 10 ? 0 : 1) : '';
      cumle = kiyasEt(k, ar, 'e') + ' ' + (ad ? ad + ' ' : '') + p + ' ' + (d.yon === 'artti' ? 'arttı' : 'azaldı') + ' (' + birim(es.onc) + ' → ' + birim(es.cur) + ').';
      if (iyiYon) sinif = (d.yon === 'artti') === (iyiYon === 'artis') ? 'iyi' : 'kotu';
    }
    const not = H.kismiNot(es, k.bugunHaric ? ar.n - 1 : ar.n);
    return '<p class="alt ' + sinif + '">' + esc(cumle) + '</p>' + (not ? '<p class="not">' + esc(not) + '</p>' : '');
  }
  // PANO ADMOB BUGÜN 1: AdMob son çekim saati + bugünün durumu (kısmi / henüz yok)
  // PANO YENİLE 1: küçük "Yenile" düğmesi (AdMob'u zorla tazeler) + son güncelleme saati
  const admobYenileSatir = (a) => (!a ? '' : '<div class="admob-yenile"><button type="button" data-admob-yenile title="AdMob gelirini şimdi tazele"><span class="ik-don">↻</span> Yenile</button><span>Son güncelleme ' + esc(a.sonCekim ? saatYaz(a.sonCekim).replace('.', ':') : '—') + (a.hata ? ' · son deneme başarısız' : '') + '</span></div>');
  const admobNot = (a, uzun, dugmeli) => { if (!a) return ''; const p = dugmeli ? [] : ['AdMob son güncelleme: ' + (a.sonCekim ? saatYaz(a.sonCekim).replace('.', ':') : '—') + (a.hata ? ' (son deneme başarısız)' : '')];
    if (a.bugun === 'kismi') p.push('Bugünün AdMob sayısı gecikmeli ve eksik gelir; pano açıkken 10 dakikada bir yenilenir, gün bitince kesinleşir');
    const tr = /Istanbul/.test(a.saatDilimi || '');      // PANO ADMOB BUGÜN 2: AdMob günü hesabın rapor saat diliminde
    if (a.bugun === 'yok') p.push(tr ? 'Bugünün AdMob raporu henüz gelmedi' : "Bugünün AdMob raporu henüz yok (AdMob günü Türkiye saatiyle ~11:00'de başlar)");
    if (uzun) p.push(tr ? "AdMob günü Türkiye saatiyle sayılır (AdMob sitesindeki 'Bugün' ile aynı). Yalnız Jetfold (JF) reklam birimleri" : 'AdMob günü ' + (a.saatDilimi || 'America/Los_Angeles') + ' saat dilimiyle sayılır (Pasifik: Türkiye saatiyle ~11:00 – ertesi gün ~11:00). Yalnız Jetfold (JF) reklam birimleri');
    return (dugmeli ? admobYenileSatir(a) : '') + (p.length ? '<p class="not">' + esc(p.join('. ')) + '.</p>' : ''); };
  // PANO ADMOB BUGÜN 2: Android / iOS ayrı (AdMob raporundaki JF birimleri)
  const admobPlatform = (a) => (a.deger === null || !a.tur ? '' : '<div class="sayilar" style="--s:2;margin:6px 0 10px"><div><div class="et">Android</div><div class="d">' + esc(admobTl(a.tur.android || 0)) + '</div></div><div><div class="et">iOS</div><div class="d">' + esc(admobTl(a.tur.ios || 0)) + '</div></div></div>');
  const admobTl = (v) => (Math.abs(v) < 1000 ? tl2(v) : tl(v, 0));      // AdMob tutarı kuruşla (sitedeki 23,98 TL ile karşılaştırılabilsin)
  const admobKars = (a, ar) => karsCumle(a, ar, { birim: (n) => admobTl(n) });
  const eksikNot = (l) => { const y = H.eksikYazi(l); return y ? '<p class="not">' + esc(y) + '</p>' : ''; };
  const raporYok = '<span class="olcmuyor">rapor yok</span>', olcmuyor = (y = 'henüz ölçülmüyor') => '<span class="olcmuyor">' + esc(y) + '</span>';
  const deger = (v, f) => (v === null || v === undefined ? raporYok : f(v));
  function cubuklar(l, { genislik = 92 } = {}) {
    const m = Math.max(1, ...l.map((x) => Math.abs(Number(x.n) || 0)));
    return '<div class="cubuklar">' + l.map((x) => '<div class="c" style="grid-template-columns:' + genislik + 'px 1fr auto"><span class="ad">' + esc(x.ad) + '</span><span class="serit-cubuk"><i style="width:' + (x.n === null ? 0 : Math.max(2, (100 * Math.abs(x.n)) / m)) + '%"></i></span><span class="d">' + x.yazi + '</span></div>').join('') + '</div>';
  }
  function sutunlar(l, { sinif = 'sutunlar', yazi = true } = {}) {      // l: [{ et, n (null = rapor yok), son }]
    const m = Math.max(1, ...l.map((x) => Number(x.n) || 0));
    return '<div class="' + sinif + '">' + l.map((x) => '<div class="s' + (x.son ? ' son' : '') + (x.n === null ? ' yok' : '') + '" title="' + esc(x.ipucu || '') + '">' + (yazi ? '<b>' + (x.n === null ? '' : esc(sayi(x.n))) + '</b>' : '') + '<i style="height:' + (x.n === null ? 30 : Math.max(4, (100 * x.n) / m)) + '%"></i></div>').join('') + '</div>'
      + '<div class="' + (sinif === 'mini' ? 'mini-alt' : 'sutun-alt') + '">' + l.map((x) => '<span>' + esc(x.et) + '</span>').join('') + '</div>';
  }
  function halka(oran, ortaYazi, altYazi, dilimler) {      // oran 0..100 ya da dilimler [{oran, renk}]
    const r = 52, c = 2 * Math.PI * r; let ic = '', bas = 0;
    const dl = dilimler || [{ oran: Math.max(0, Math.min(100, oran || 0)), renk: '#6E51E6' }];
    for (const d of dl) { const u = (c * d.oran) / 100; ic += '<circle cx="66" cy="66" r="' + r + '" fill="none" stroke="' + d.renk + '" stroke-width="16" stroke-dasharray="' + u + ' ' + (c - u) + '" stroke-dashoffset="' + -bas + '" stroke-linecap="' + (dl.length === 1 ? 'round' : 'butt') + '"/>'; bas += u; }
    return '<div class="halka"><svg viewBox="0 0 132 132"><circle cx="66" cy="66" r="' + r + '" fill="none" stroke="#EEEAFE" stroke-width="16"/>' + ic + '</svg><div class="orta-yazi"><div>' + ortaYazi + (altYazi ? '<small>' + esc(altYazi) + '</small>' : '') + '</div></div></div>';
  }
  function cizgiGrafik(gunluk) {      // [{gun, gelirTl, giderTl}] — null gün çizilmez (rapor yok)
    const W = 330, Hh = 170, sol = 40, alt = 22, ust = 8, n = gunluk.length;
    const deg = gunluk.flatMap((g) => [g.gelirTl, g.giderTl]).filter((v) => v !== null);
    const m = Math.max(1, ...deg), adim = Math.pow(10, Math.floor(Math.log10(m))), tepe = Math.ceil(m / adim) * adim;
    const x = (i) => sol + (n === 1 ? (W - sol) / 2 : (i * (W - sol - 10)) / (n - 1)), y = (v) => ust + (Hh - alt - ust) * (1 - v / tepe);
    const yol = (f) => { let s = '', ac = false; gunluk.forEach((g, i) => { const v = f(g); if (v === null) { ac = false; return; } s += (ac ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); ac = true; }); return s; };
    const nok = (f, r) => gunluk.map((g, i) => (f(g) === null ? '' : '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(f(g)).toFixed(1) + '" r="3.5" fill="' + r + '"/>')).join('');
    let izg = ''; for (let k = 0; k <= 3; k++) { const v = (tepe * k) / 3, yy = y(v); izg += '<line x1="' + sol + '" x2="' + W + '" y1="' + yy + '" y2="' + yy + '" stroke="#E6E3F1" stroke-dasharray="3 4"/><text x="' + (sol - 6) + '" y="' + (yy + 4) + '" text-anchor="end">' + esc(sayi(v)) + '</text>'; }
    const etk = gunluk.map((g, i) => (n <= 10 || i % Math.ceil(n / 8) === 0 || i === n - 1 ? '<text x="' + x(i) + '" y="' + (Hh - 4) + '" text-anchor="middle">' + Number(g.gun.slice(8, 10)) + '</text>' : '')).join('');
    const gelirYol = yol((g) => g.gelirTl), giderYol = yol((g) => g.giderTl);
    return '<div class="grafik"><svg viewBox="0 0 ' + W + ' ' + Hh + '">' + izg + etk + '<path d="' + gelirYol + '" fill="none" stroke="#6E51E6" stroke-width="2.5"/><path d="' + giderYol + '" fill="none" stroke="#E0932F" stroke-width="2.5"/>' + nok((g) => g.gelirTl, '#6E51E6') + nok((g) => g.giderTl, '#E0932F') + '</svg></div>';
  }
  const CIZIM = '<svg class="cizim" viewBox="0 0 300 160" aria-hidden="true"><ellipse cx="150" cy="138" rx="120" ry="11" fill="#6C4CF1" opacity=".12"/><path d="M28 118 C 80 60, 130 40, 186 58" fill="none" stroke="#6C4CF1" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round" opacity=".55"/><g transform="translate(176 22) rotate(12)"><polygon points="78,26 0,0 26,34" fill="#FFFFFF" stroke="#3B2A8F" stroke-width="3" stroke-linejoin="round"/><polygon points="78,26 26,34 34,62" fill="#E4DCFF" stroke="#3B2A8F" stroke-width="3" stroke-linejoin="round"/><path d="M26 34 78 26" stroke="#3B2A8F" stroke-width="2.4"/></g><g transform="translate(40 92) rotate(-8)"><rect width="34" height="34" rx="3" fill="#F7BE3F" stroke="#C98A1A" stroke-width="2.5" stroke-dasharray="3 2.5"/><rect x="7" y="7" width="20" height="20" rx="2" fill="#FFF3CC"/></g><g transform="translate(86 104) rotate(7)"><rect width="26" height="26" rx="3" fill="#7DC7A8" stroke="#3E8F6E" stroke-width="2.5" stroke-dasharray="3 2.5"/><rect x="5" y="5" width="16" height="16" rx="2" fill="#E6F7EF"/></g><g transform="translate(118 112) rotate(-4)"><rect width="22" height="22" rx="3" fill="#F49AA9" stroke="#C25468" stroke-width="2.5" stroke-dasharray="3 2.5"/></g></svg>';

  /* ───────── kartlar ───────── */
  // her kart: { baslik(d), ikon, sinif, govde(d, ar) }; d = /api/pano-ekran yanıtı, ar = kartın aralığı
  const K = {};
  const para = (d) => d.para;
  function zararYazi(net) { if (net === null || net === undefined) return raporYok; const z = net < 0; return '<span class="' + (z ? 'zarar' : 'kar') + '">' + esc(tl(Math.abs(net), 0)) + ' ' + (z ? 'zarar' : 'kâr') + '</span>'; }
  function netKars(d, ar) {      // net: zarar azaldıysa iyi
    const n = para(d).net; if (!n.es) return n.bugunHaric && ar.n === 1 ? gunSonu(n, ar, zararYazi(n.onceki)) : karsCumle(n, ar);
    const c = n.es.cur, o = n.es.onc;
    let cumle, sinif = 'notr';
    if (c < 0 && o < 0) { const dd = H.degisim(-c, -o); cumle = esc(kiyasEt(n, ar, 'e') + ' zarar ' + (dd.yon === 'ayni' ? 'değişmedi.' : (dd.yuzde !== null && Math.abs(dd.yuzde) <= BUYUK ? yuzde(Math.abs(dd.yuzde)) + ' ' : '') + (dd.yon === 'azaldi' ? 'azaldı' : 'arttı') + ' (' + tl(-o, 0) + ' → ' + tl(-c, 0) + ').')); sinif = dd.yon === 'azaldi' ? 'iyi' : dd.yon === 'artti' ? 'kotu' : 'notr'; }
    else if (Math.abs(o) < 1) cumle = esc(oncekiDe(ar) + ' gelir ve gider yoktu; karşılaştırılamaz.');
    else cumle = esc(oncekiY(ar) + ': ') + zararYazi(o) + '.';      // PANO DÜZELT 2: kâr/zarar rakamı her yerde yeşil/kırmızı
    const not = H.kismiNot(n.es, n.bugunHaric ? ar.n - 1 : ar.n);
    return '<p class="alt ' + sinif + '">' + cumle + '</p>' + (not ? '<p class="not">' + esc(not) + '</p>' : '');
  }
  // PANO KAPANIS 1 (P21): bugün için mağaza raporu ertesi gün gelir; satışlar anlık sayılır → kayıt yoksa "satış yok"
  const magazaYaz = (m, ar, f) => (m.deger === null && ar.bas === bugun() ? '<span class="soluk">henüz satış yok</span>' : deger(m.deger, f));
  const yeniSay = (y, ar) => (bugunSecili(ar) && canli && canli.bugunYeni > y.toplam ? canli.bugunYeni : y.toplam);      // üst şeritle aynı canlı sayı
  const oynayanYazi = (y) => esc(sayi(y.oynayan)) + ' kişi en az bir bölüm oynadı';
  K.gelirGider = { baslik: () => 'Gelir ve gider', ikon: 'cuzdan', sinif: 'vurgu',
    govde: (d, ar) => { const p = para(d);
      return CIZIM + '<div class="buyuk">' + (p.net.deger === null ? raporYok : '<span class="' + (p.net.deger < 0 ? 'zarar' : 'kar') + '">' + esc(tl(Math.abs(p.net.deger), 0)) + ' <span class="ek">' + (p.net.deger < 0 ? 'zarar' : 'kâr') + '</span></span>') + '</div>'
        + netKars(d, ar) + '<hr class="ayrac"><div class="ikili"><div class="sayilar" style="--s:2;flex:1;max-width:340px"><div><div class="et">Gelir</div><div class="d">' + deger(p.gelir.deger, (v) => esc(tl(v, 0))) + '</div></div><div><div class="et">Harcama</div><div class="d">' + deger(p.gider.deger, (v) => esc(tl(v, 0))) + '</div></div></div>' + git('#gelir', 'Ayrıntılar') + '</div>'
        + eksikNot([...p.gelir.eksik, ...p.gider.eksik]); } };
  K.yeniOyuncularMasa = { baslik: () => 'Yeni oyuncular', ikon: 'kisi',
    govde: (d, ar) => { const o = d.oyuncu, y = o.yeni, son = y.gunluk.slice(-7);
      return '<div class="yeni-ust"><div><div class="buyuk">' + esc(sayi(yeniSay(y, ar))) + '</div><p class="alt"><b>kaydoldu</b> · ' + oynayanYazi(y) + '</p>' + karsCumle(y.kars, ar) + '</div><div>' + sutunlar(son.map((x, i) => ({ et: String(Number(x.gun.slice(8, 10))), n: x.n, son: i === son.length - 1 }))) + '</div></div><hr class="ayrac">'
        + '<div class="sayilar" style="--s:3"><div><div class="et">Kurulum</div><div class="d">' + (o.kurulum.tahmin ? '<span class="soluk" style="font-size:.6em">' + (o.kurulum.tahmin.enAz ? 'en az ' : '') + '</span>' + esc(sayi(Math.max(o.kurulum.tahmin.n, yeniSay(y, ar)))) : deger(o.kurulum.deger, (v) => esc(sayi(v)))) + '</div></div><div><div class="et">Kuran ve oynayan</div><div class="d">' + deger(o.oran.yuzde, (v) => esc(yuzde(v))) + '</div></div><div><div class="et">İlk gün ort.</div><div class="d">' + (o.ilkGun.ort === null ? '—' : esc(sayi(o.ilkGun.ort, 1)) + ' bölüm') + '</div></div></div>'
        + '<p style="font-weight:700;margin:14px 0 0">' + esc(donusCumle(o)) + '</p>'
        + (o.kurulum.tahmin && o.kurulum.tahmin.enAz ? '<p class="not">Mağazaların bildirdiği kurulum ' + (o.kurulum.deger === null ? 'henüz yok' : esc(sayi(o.kurulum.deger))) + '; ' + (o.kurulum.tahmin.androidSon ? 'Google Play raporu ' + esc(gunAy(o.kurulum.tahmin.androidSon)) + ' gününe kadar geldi' : 'raporlar 1-3 gün geriden gelir') + '. Gelmeyen günlerde kaydolan kadar saydık.</p>' : '') + pencereHtml(o.aktif && o.aktif.pencere)
        + '<hr class="ayrac"><div class="ikili"><span class="alt">Kaydolan başına ' + (o.maliyet.tl === null ? '—' : esc(tl2(o.maliyet.tl))) + '</span>' + git('#oyuncu-ozeti', 'Oyuncu özetini aç') + '</div>'; } };
  // AKTİF PENCERE 1: aktif oynayan = birden fazla giren
  const pencereHtml = (p) => (!p ? '' : '<hr class="ayrac"><h3 class="md-yb">Oyuna girenler</h3><div class="kaydir"><table class="tablo pencere"><thead><tr><th></th><th>Giren</th><th>Aktif<small>birden fazla girdi</small></th><th>1 kez girdi</th><th>Oynamadı<small>açıp kapattı</small></th></tr></thead><tbody>'
    + [['Bugün', p.bugun], ['Dün', p.dun], ['Son 7 gün', p.hafta]].map(([a, x]) => '<tr><td><b>' + a + '</b></td><td>' + esc(sayi(x.giren)) + '</td><td class="kar"><b>' + esc(sayi(x.cok)) + '</b></td><td>' + esc(sayi(x.tek)) + '</td><td>' + esc(sayi(x.bos)) + '</td></tr>').join('') + '</tbody></table></div><p class="not">Eski ve yeni bütün oyuncular. Aynı kişi bir satırda bir kez sayılır. Giriş sayısı 18 Aralık akşamından beri tutuluyor.</p>');
  const donusCumle = (o) => (o.ertesi.yuzde === null && o.yedinci.yuzde === null ? 'Dönüş: bu aralıkta ölçülecek grup yok.' : 'Ertesi gün ' + (o.ertesi.yuzde === null ? '—' : yuzde(o.ertesi.yuzde)) + (o.ertesi.sonTam ? ' (dün)' : '') + ', 7. gün ' + (o.yedinci.yuzde === null ? '—' : yuzde(o.yedinci.yuzde)) + ' geri döndü.');
  K.uyarilar = { baslik: (d) => (d.uyarilar.length ? d.uyarilar.length + ' uyarı' : 'Uyarı yok'), ikon: 'zil', sinif: 'uyari-kart',
    govde: (d, ar) => '<p class="alt">' + esc(oncekiDe(ar)) + ' ' + (d.oncekiUyariSayisi ? d.oncekiUyariSayisi + ' uyarı vardı.' : 'uyarı yoktu.') + '</p>'
      + (d.uyarilar.length ? d.uyarilar.map((u) => '<div class="uyari ' + esc(u.renk) + '">' + ik('uyari') + '<div style="flex:1">' + esc(u.yazi) + '</div>' + (u.tur === 'bolum' ? '<a href="#bolumler">' + ik('sag', 'k') + '</a>' : u.tur === 'kampanya' ? '<a href="#kampanyalar">' + ik('sag', 'k') + '</a>' : '') + '</div>').join('') : '<p class="bos">Her şey yolunda görünüyor.</p>') };
  function kampanyaSayac(s) { return H.sayacYazi(s); }
  K.kampanyaMasa = { baslik: () => 'Kampanyalar', ikon: 'megafon',
    govde: (d, ar) => { const l = d.kampanya.liste.slice().sort((a, b) => b.tl - a.tl).slice(0, 6);
      return '<div class="ikili"><div class="orta">' + esc(kampanyaSayac(d.kampanya.sayac)) + '</div><span class="alt">' + esc(oncekiDe(ar)) + ' ' + esc(d.kampanya.oncekiSayac.iyi) + ' iyi kampanya</span></div><p class="alt">En çok harcayanlar</p>'
        + '<table class="tablo kmp-t" style="margin-top:8px"><tr><th>Kampanya</th><th>Harcama</th><th>Kuran</th><th>Oynayan</th><th>Kuran başı</th></tr>' + l.map((k) => '<tr><td>' + esc(kampanyaAd(k)) + '</td><td>' + esc(tl(k.tl, 0)) + '</td><td>' + (k.kurulum === null ? '<span class="soluk">—</span>' : esc(kuranYazi(k))) + '</td><td>' + (k.acan === null ? '<span class="soluk">—</span>' : esc(sayi(k.acan))) + '</td><td class="' + (k.durum === 'iyi' ? 'iyi' : k.durum === 'pahali' ? 'kotu' : 'soluk') + '">' + (k.birimTl === null || k.birimTur === 'acan' ? '—' : esc(tl2(k.birimTl))) + '</td></tr>').join('') + '</table>'
        + '<hr class="ayrac"><div class="ikili"><span class="alt">Hedef en fazla ' + esc(tl(d.kampanya.hedefTl)) + ' / kurulum</span>' + git('#kampanyalar', 'Karşılaştır') + '</div>'; } };
  const kampanyaAd = (k) => [k.kanalAd, k.yer, k.platform].filter(Boolean).join(' · ') || k.ad;
  K.reklamOzet = { baslik: () => 'Oyun içi reklamlar', ikon: 'oynat', sinif: 'rapor',
    govde: (d, ar) => '<div class="ikili"><div class="orta">' + deger(d.reklam.admob.deger, (v) => esc(admobTl(v)) + ' gelir') + '</div>' + git('#reklamlar', 'Ayrıntılar') + '</div>' + admobKars(d.reklam.admob, ar)
      + (d.reklam.admob.deger === null || !d.reklam.admob.tur ? '' : '<p class="alt">Android ' + esc(admobTl(d.reklam.admob.tur.android || 0)) + ' · iOS ' + esc(admobTl(d.reklam.admob.tur.ios || 0)) + '</p>')
      + '<p class="alt">Kişi başına günde ' + (d.reklam.cur.kisiBasiGun === null ? '—' : esc(sayi(d.reklam.cur.kisiBasiGun, 1))) + ' reklam</p>' + admobNot(d.reklam.admob) + eksikNot(d.reklam.admob.eksik) };
  K.satinOzet = { baslik: () => 'Satın almalar', ikon: 'canta', sinif: 'rapor',
    govde: (d, ar) => { const m = d.satin.magaza;      // PANO KAPANIS 1 (P19): adet ve tutar aynı kaynaktan (mağaza)
      return '<div class="ikili"><div class="orta">' + esc(sayi(m.adet)) + ' satış</div>' + git('#satin', 'Adımlar') + '</div><p class="alt">' + esc(oncekiDe(ar)) + ' ' + esc(sayi(m.oncekiAdet)) + ' satış vardı.</p>'
        + '<p class="alt">' + magazaYaz(m, ar, (v) => esc(tl(v, 0)) + ' mağaza geliri') + '</p>' + (ar.bas === bugun() ? '' : eksikNot(m.eksik)); } };
  const bolumYok = (d) => '<p class="bos">' + (d.bolum.kisi ? 'Henüz belli değil: bu oyuncuların hepsi dün ya da bugün oynadı. En az bir gün oynamayan “bıraktı” sayılır.' : 'Bu aralıkta yeni oyuncu yok.') + '</p>';
  K.bolumOzet = { baslik: (d) => (d.bolum.enCokKayip ? d.bolum.enCokKayip.bolum + '. bölüm' : 'Bölümler'), ikon: 'bayrak', sinif: 'rapor',
    govde: (d, ar) => { const b = d.bolum.enCokKayip; if (!b) return bolumYok(d);
      const o = b.onceki; return '<div class="ikili"><div class="orta">' + esc(yuzde(b.oran)) + ' bıraktı</div>' + git('#bolumler', 'Bölümler') + '</div>'
        + '<p class="alt ' + (o && o.oran < b.oran ? 'kotu' : o && o.oran > b.oran ? 'iyi' : '') + '">' + (o ? esc(oncekiDe(ar)) + ' bu oran ' + esc(yuzde(o.oran)) + ' idi.' : esc(oncekiDe(ar)) + ' bu bölüme gelen yoktu.') + '</p>'
        + '<p class="alt">' + esc(sayi(b.karar)) + ' kişiden ' + esc(sayi(b.birakti)) + ' kişi bıraktı (en az 1 gündür oynamıyor)' + (b.erken ? ' · grup küçük, karar için erken' : '') + '.</p>'; } };
  K.ulkeOzet = { baslik: () => 'Ülkeler ve cihazlar', ikon: 'dunya', sinif: 'rapor',
    govde: (d, ar) => { const u = d.ulke.yeni, i = u.ulkeler[0];
      return '<div class="ikili"><div class="orta">' + (i ? esc(i.ad) + ' ilk sırada' : 'Ülke bilgisi yok') + '</div>' + git('#ulkeler', 'Dağılım') + '</div><p class="alt">' + (i ? esc(sayi(i.n)) + ' yeni oyuncu bölüm oynadı · ' + esc(oncekiDe(ar)) + ' ' + esc(sayi(i.onceki)) : '') + '</p>'; } };

  // Oyuncu özeti
  K.yeniDetay = { baslik: () => 'Yeni oyuncular', ikon: 'kisi',
    govde: (d, ar) => { const y = d.oyuncu.yeni;
      const l = y.gunluk.length > 14 ? y.gunluk.slice(-14) : y.gunluk;
      return '<div class="sayilar" style="--s:2"><div><div class="et">Kaydolan</div><div class="d">' + esc(sayi(yeniSay(y, ar))) + '</div></div><div><div class="et">En az bir bölüm oynayan</div><div class="d">' + esc(sayi(y.oynayan)) + '</div></div></div>' + karsCumle(y.kars, ar)
        + sutunlar(l.map((x, i) => ({ et: String(Number(x.gun.slice(8, 10))), n: x.n, son: i === l.length - 1 }))) + '<div class="ikili" style="margin-top:12px"><span class="alt">Kaydolan, gün gün · ' + esc(H.AY_UZUN[Number(ar.bit.slice(5, 7)) - 1]) + '</span>' + git('#oyuncular', 'Oyuncu kartları') + '</div>' + pencereHtml(d.oyuncu.aktif && d.oyuncu.aktif.pencere)
        + '<p class="not">Kaydolan: o gün (Türkiye saati) oyunu açıp Kabul’e basan. iPhone ' + esc(sayi(y.ios)) + ' · Android ' + esc(sayi(y.android)) + (y.bilinmiyor ? ' · bilinmiyor ' + esc(sayi(y.bilinmiyor)) : '') + '.</p>'; } };
  K.kurulumOyun = { baslik: () => 'Kurulumdan oyuna', ikon: 'telefon',
    govde: (d, ar) => { const o = d.oyuncu, r = o.oran;
      if (r.yuzde === null) return '<p class="alt">' + raporYok + ' Oran hesaplanamıyor: bu günlerin mağaza kurulum raporu gelmedi ya da 17 Aralık 2026’dan önce (oynayan sayımı o gün tamamlandı).</p>' + eksikNot(o.kurulum.eksik);
      return '<div class="halka-satir">' + halka(r.yuzde, esc(yuzde(r.yuzde))) + '<div><div style="font-weight:800;font-size:18px">' + esc(sayi(r.kurulum)) + ' kişi kurdu</div><div style="font-weight:800;font-size:18px;margin-top:6px">' + esc(sayi(r.oynayan)) + ' kişi oynadı</div><p class="alt">' + esc(sayi(Math.max(0, r.kurulum - r.oynayan))) + ' kişi henüz bir bölüm oynamadı.</p></div></div>'
        + '<hr class="ayrac"><p class="alt">' + (o.oncekiOran.yuzde === null ? esc(oncekiDe(ar)) + ' kurulum raporu yok.' : esc(oncekiDe(ar)) + ' kuranlardan oynayan ' + esc(yuzde(o.oncekiOran.yuzde)) + '.') + '</p>'
        + '<p class="not">Yalnız mağaza raporu gelen günler: App Store ' + esc(sayi(o.kurulum.ios.raporlu)) + ', Google Play ' + esc(sayi(o.kurulum.android.raporlu)) + ' / ' + esc(ar.n) + ' gün.</p>' + eksikNot(o.kurulum.eksik); } };
  function donusSatir(ad, x, onc) {
    return '<div style="margin-bottom:14px"><div class="ikili"><b style="font-size:16.5px">' + esc(ad + (x.sonTam ? ' (dün)' : '')) + '</b><b style="font-size:24px">' + (x.yuzde === null ? '—' : esc(yuzde(x.yuzde))) + '</b></div><div class="serit-cubuk kalin" style="margin:6px 0"><i style="width:' + (x.yuzde || 0) + '%"></i></div>'
      + '<p class="alt">' + (x.kohort ? esc(sayi(x.donen)) + ' / ' + esc(sayi(x.kohort)) + ' kişi döndü' : 'Ölçülecek grup yok') + ' · ' + (onc.yuzde === null ? 'önceki oran yok' : 'Önceki oran ' + esc(yuzde(onc.yuzde))) + '</p></div>';
  }
  // PANO D1 AZALT 1 EK + PANO DÜZELT 2: toplam kayıtlı oyuncu = oyundaki sıralamadaki oyuncu sayısı (tüm zamanlar; tarih seçiminden bağımsız); bugün + = bugün sıralamaya katılan
  // PANO REKLAM GETİRİ 1 EK 4: "+N" seçili tarihin yeni oyuncusu (tek tanım: sıralamaya katılan). Bugün seçiliyse bugünkü (tk.bugun), değilse o gün / aralık (d.oyuncu.yeni.toplam)
  const bugunSecili = (ar) => !ar || (ar.bas === bugun() && ar.bit === bugun());
  const donemEt = (ar) => (ar.bas === ar.bit ? (ar.bas === H.gunEkle(bugun(), -1) ? 'dün' : gunAy(ar.bas)) : H.aralikKisa(ar.bas, ar.bit) + ':');
  function toplamKayitliHtml(tk, ar, d) {
    if (!tk || tk.toplam === null || tk.toplam === undefined) return '<p class="bos">Toplam henüz ölçülmüyor.</p>';
    const n = bugunSecili(ar) ? tk.bugun || 0 : d && d.oyuncu && d.oyuncu.yeni ? d.oyuncu.yeni.toplam : null;
    return '<div class="ikili"><div><span class="buyuk" style="display:inline-block;margin-right:10px">' + esc(sayi(tk.toplam)) + '</span>' + (n === null ? '' : '<span class="alt iyi">' + esc(bugunSecili(ar) ? 'bugün' : donemEt(ar)) + ' +' + esc(sayi(n)) + '</span>') + '</div></div>'
      + '<p class="not">Oyundaki sıralamada görünen bütün oyuncular (sıralamadaki sayıyla aynı). Tarih seçiminden bağımsız.</p>';
  }
  /* PANO AKTİF OYUNCU 1: oyuna giren / bölüm oynayan / bölüm geçen (tekil kişi). Kartın kendi tarihi (varsayılan bugün) + ana aralığın toplamı. */
  const AKTIF_KART = ['aktif', 'aktif@oy'], aktifElle = new Set();      // kullanıcı kartın tarihini kendisi seçtiyse varsayılan "bugün" uygulanmaz
  function aktifVarsayilan() { for (const k of AKTIF_KART) if (!aktifElle.has(k) && !kartTarih.has(k) && sekme.tur !== 'bugun') kartTarih.set(k, { tur: 'bugun' }); }
  function aktifFark(c, o) {
    const f = H.degisim(c, o);
    return f.yon === null ? '' : f.yon === 'ayni' ? '<small class="soluk">±0</small>' : '<small class="' + (f.fark > 0 ? 'iyi' : 'kotu') + '">' + (f.fark > 0 ? '+' : '−') + esc(sayi(Math.abs(f.fark))) + '</small>';
  }
  function aktifEk(e) {      // HIRS 1: ilk açılış sayacı, oturum, bildirime dokunma (18.12 akşamından beri)
    if (!e || !(e.ilk || e.oturum || e.bildirim)) return ''; const p = [];
    if (e.ilk) p.push('Oyunu ilk kez açan <b>' + esc(sayi(e.ilk.acildi)) + '</b> (iPhone ' + esc(sayi(e.ilk.ios)) + ', Android ' + esc(sayi(e.ilk.android)) + ') · ilk uçağa dokunan <b>' + esc(sayi(e.ilk.kabul)) + '</b>');
    if (e.oturum) p.push('Oyuna giriş <b>' + esc(sayi(e.oturum.say)) + '</b> · kişi başı ' + esc(sayi(e.oturum.say / Math.max(1, e.oturum.kisi), 1)));
    if (e.bildirim) p.push('Bildirime dokunan <b>' + esc(sayi(e.bildirim.kisi)) + '</b> kişi');
    return '<p class="alt" style="margin-top:6px">' + p.join('<br>') + '</p>';
  }
  function aktifSatir(et, a, ar) {
    const q = a.kiyas, h = (ad, k) => '<div><div class="et">' + ad + '</div><div class="d">' + esc(sayi(a[k])) + ' ' + (q ? aktifFark(q.cur[k], q.onc[k]) : '') + '</div></div>';
    const alt = q ? 'Fark: ' + kiyasEt({ bugunHaric: q.haric }, ar, 'e') : oncekiY(ar) + ' ' + sayi(a.onceki.giren) + ' giren, ' + sayi(a.onceki.oynayan) + ' oynayan · bugün bitmedi, fark gün sonunda';
    return '<p style="font-weight:700;margin:6px 0 2px">' + esc(et) + '</p><div class="sayilar" style="--s:3">' + h('Oyuna giren', 'giren') + h('Bölüm oynayan', 'oynayan') + h('Bölüm geçen', 'gecen') + '</div>'
      + '<p class="alt" style="margin-top:2px">' + esc(alt) + '</p>';
  }
  K.aktif = { baslik: () => 'Aktif oyuncular', ikon: 'kisi',
    govde: (d, ar, kid) => {
      const a = d.oyuncu && d.oyuncu.aktif; if (!a) return '<p class="bos">Bu sürümde yok.</p>';
      const r = kartTarih.get(kid) || sekme, ayni = H.esit(r, sekme), yer = 'aktifAna-' + kid.replace(/[^a-z]/gi, '');
      if (!ayni) veriAl(sekme).then((m) => { const el = $(yer); if (el && m.oyuncu && m.oyuncu.aktif) el.innerHTML = aktifSatir('Ana aralık toplamı · ' + H.etiket(sekme) + (m.aralik.bas !== m.aralik.bit ? ' (' + H.aralikKisa(m.aralik.bas, m.aralik.bit) + ')' : ''), m.oyuncu.aktif, aralikAr(m)); }).catch(() => {});
      return aktifSatir('Seçili gün · ' + H.etiket(r), a, ar) + aktifEk(a.ek)
        + '<hr class="ayrac"><div id="' + yer + '">' + (ayni ? '<p class="alt">Ana aralık toplamı: kartın tarihi ana tarihle aynı (' + esc(H.etiket(sekme)) + ').</p>' : '<div class="yukleniyor">Yükleniyor…</div>') + '</div>'
        + '<p class="not">' + esc(a.tanim.giren) + ' ' + esc(a.tanim.oynayan) + ' ' + esc(a.tanim.gecen) + ' ' + esc(a.tanim.tekil) + '</p>';
    } };
  // PUAN 1 (21.12, Onur): kaç kez istendi + App Store'daki genel puan. Kişi kişi yıldızı mağazalar vermez.
  K.puan = { baslik: () => 'Oyunun puanı', ikon: 'yildiz',
    govde: (d) => { const p = d.magazaPuan && d.magazaPuan.ort ? d.magazaPuan : null, n = d.satin && d.satin.bakis ? d.satin.bakis.puanSoruldu || 0 : 0, y = (v) => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
      return (p ? '<div class="orta">★ ' + esc(y(p.ort)) + '</div><p class="alt">App Store · ' + esc(sayi(p.adet)) + ' oy</p>' + p.ulkeler.slice(0, 5).map((x) => '<div class="satir"><span class="ad">' + esc(ulkeAd(x.ulke)) + '</span><b>★ ' + esc(y(x.ort)) + ' · ' + esc(sayi(x.adet)) + ' oy</b></div>').join('') : '<p class="bos">App Store puanı şu an alınamadı.</p>')
        + '<hr class="ayrac"><div class="satir"><span class="ad">Oyunda puan istendi</span><b>' + esc(sayi(n)) + ' kez</b></div><p class="not">İstendi: 5. bölümden sonra Apple’dan ya da Google’dan puan penceresi istendi; açıp açmamaya onlar karar verir. Kimin kaç yıldız verdiğini ikisi de bildirmez. Sayım yeni oyun paketiyle başlar. Google Play puanı Play Console’da görünür.</p>'; } };
  // MAĞAZA PUANI 1 (21.12, Onur): iki mağazadaki puan, yıldızlar ve son yorumlar; sürüm yalnız küçük satır
  let mdHepsi = false, mdSon = null; const mdS = { sira: 'yeni', yildiz: '', yer: '' };
  K.magazaDurum = { tarihsiz: 1, baslik: () => 'Mağaza puanı ve yorumlar', ikon: 'yildiz',
    govde: (d) => { mdSon = d; const m = d.magazaDurum || {}, ap = d.magazaPuan && d.magazaPuan.ort ? d.magazaPuan : null, y2 = (v) => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 2 }), yil = (n) => '<span class="md-y" aria-label="' + n + ' yıldız">' + '★'.repeat(n) + '<i>' + '★'.repeat(5 - n) + '</i></span>';
      const dagU = ap && ap.ulkeler.every((q) => q.dagilim) ? ap.ulkeler : null;      // Apple'ın yıldız dağılımı: yazısız verilenler de içinde
      const bir = (ad, x, puan, alt, dag) => { x = x || {}; const l = x.yorumlar || [], dagN = dag ? dag.reduce((t, q) => t + q.adet, 0) : 0, say = [5, 4, 3, 2, 1].map((n, i) => [n, dag ? dag.reduce((t, q) => t + q.dagilim[i], 0) : l.filter((q) => q.yildiz === n).length]), en = Math.max(1, ...say.map((q) => q[1]));
        const sur = [x.yayinda, x.siradaki].filter(Boolean).map((q) => esc(q.surum) + ' ' + esc(q.yazi.toLocaleLowerCase('tr-TR'))).join(' · ');
        return '<div class="md-m"><h3>' + ad + '</h3>' + (puan ? '<div class="md-p">★ ' + esc(y2(puan)) + '</div>' : '<p class="bos">Puan henüz okunamadı.</p>') + '<p class="alt">' + alt + '</p>'
          + (l.length || dag ? say.map((q) => '<div class="md-b"><span>' + q[0] + ' ★</span><i><b style="width:' + Math.round(q[1] / en * 100) + '%"></b></i><span>' + q[1] + '</span></div>').join('') + (dag ? '<p class="md-az">' + (say.slice(1).some((q) => q[1]) ? '5’ten az veren: ' + esc(dag.flatMap((q) => [4, 3, 2, 1].map((n, i) => (q.dagilim[i + 1] ? q.dagilim[i + 1] + ' kişi ' + n + ' yıldız (' + ulkeAd(q.ulke) + ')' : '')).filter(Boolean)).join(', ')) + '.' : 'Herkes 5 yıldız vermiş.') + '</p><p class="not">' + dagN + ' kişinin ' + l.length + ' tanesi yorum yazdı. Apple yalnız yorum yazanın adını gösteriyor.</p>' : '<p class="not">Yıldız dağılımı, okunan ' + l.length + ' değerlendirmeden.</p>') : '')
          + (x.yorumHata ? '<p class="not">Yeni yorumlar okunamadı (' + esc(x.yorumHata) + ').</p>' : '') + (sur ? '<p class="not">Sürüm: ' + sur + '</p>' : '') + '</div>'; };
      const hepsi = [['App Store', m.ios], ['Google Play', m.android]].flatMap(([ad, x]) => ((x && x.yorumlar) || []).filter((q) => q.metin).map((q) => ({ ...q, m: ad }))), sirali = hepsi.filter((q) => (!mdS.yildiz || q.yildiz === Number(mdS.yildiz)) && (!mdS.yer || q.m === mdS.yer)).sort((a, b) => (mdS.sira === 'dusuk' ? a.yildiz - b.yildiz : mdS.sira === 'yuksek' ? b.yildiz - a.yildiz : mdS.sira === 'eski' ? 2 * (a.zaman - b.zaman) : 0) || b.zaman - a.zaman), mdSec = (k, ad, l) => '<select data-md="' + k + '" aria-label="' + ad + '">' + l.map(([v, t]) => '<option value="' + v + '"' + (mdS[k] === v ? ' selected' : '') + '>' + t + '</option>').join('') + '</select>', gor = sirali.slice(0, mdHepsi ? 60 : 5), ip = d.satin && d.satin.bakis ? d.satin.bakis.puanSoruldu || 0 : 0;
      return '<div class="md">' + bir('App Store', m.ios, ap && ap.ort, ap ? esc(sayi(ap.adet)) + ' oy · ' + ap.ulkeler.slice(0, 4).map((q) => esc(ulkeAd(q.ulke)) + ' ' + esc(y2(q.ort)) + ' (' + esc(sayi(q.adet)) + ')').join(', ') : d.magazaPuan && d.magazaPuan.hata ? 'Apple cevap vermedi (' + esc(d.magazaPuan.hata) + ').' : '', dagU) + bir('Google Play', m.android, m.android && m.android.puan && m.android.puan.ort, m.android && m.android.puan ? 'Google’ın ' + esc(new Date(m.android.puan.gun + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })) + ' raporu' : 'Google puan raporunu 1-2 gün geriden verir.') + '</div>'
        + '<hr class="ayrac"><h3 class="md-yb">Yorumlar</h3>' + (hepsi.length ? '<div class="suzgec md-suz">' + mdSec('sira', 'Sıralama', [['yeni', 'En yeni'], ['eski', 'En eski'], ['dusuk', 'En düşük yıldız'], ['yuksek', 'En yüksek yıldız']]) + mdSec('yildiz', 'Yıldız', [['', 'Yıldız: hepsi'], ...[5, 4, 3, 2, 1].map((n) => [String(n), n + ' yıldız'])]) + mdSec('yer', 'Mağaza', [['', 'Mağaza: hepsi'], ['App Store', 'App Store'], ['Google Play', 'Google Play']]) + '</div>' : '') + (gor.length ? gor.map((q) => '<div class="md-yo">' + yil(q.yildiz) + ' <span class="alt">' + esc([q.m, q.ad, q.yer, q.zaman ? new Date(q.zaman).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }) : ''].filter(Boolean).join(' · ')) + '</span><p>' + esc(q.metin) + '</p></div>').join('') + (sirali.length > 5 ? '<button type="button" class="md-hep" id="mdHepsi">' + (mdHepsi ? 'Daha az göster' : 'Hepsini göster (' + sirali.length + ')') + '</button>' : '') : '<p class="bos">' + (hepsi.length ? 'Bu seçime uyan yorum yok.' : 'Yazılı yorum yok.') + '</p>')
        + '<p class="not">Oyunda puan ' + esc(sayi(ip)) + ' kez istendi.' + (m.zaman ? ' Son bakış ' + esc(new Date(m.zaman).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })) + '.' : '') + '</p>'; } };
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('#mdHepsi'); if (!b) return; mdHepsi = !mdHepsi; const g = b.closest('.kart-govde'); if (g && mdSon) g.innerHTML = K.magazaDurum.govde(mdSon); });
  document.addEventListener('change', (e) => { const b = e.target.closest && e.target.closest('[data-md]'); if (!b) return; mdS[b.dataset.md] = b.value; const g = b.closest('.kart-govde'); if (g && mdSon) g.innerHTML = K.magazaDurum.govde(mdSon); });
  K.takip = { baslik: () => 'Takip ettiklerim', ikon: 'kisi', govde: () => { if (!takip.veri) takipAl(); return takipOzet(); } };
  K.toplamKayitli = { baslik: () => 'Toplam kayıtlı oyuncu', ikon: 'kisi', govde: (d, ar) => toplamKayitliHtml(d.toplamKayitli || (canli && canli.toplamKayitli), ar, d) };
  K.geriDonen = { baslik: () => 'Geri dönenler', ikon: 'gecmis',
    govde: (d) => { const o = d.oyuncu, a = (x) => (x.gunler ? H.aralikKisa(x.gunler[0], x.gunler[1]) : '—');
      return donusSatir('Ertesi gün', o.ertesi, o.oncekiErtesi) + donusSatir('7. gün', o.yedinci, o.oncekiYedinci)
        + '<p class="alt">İlk oyun tarihi ertesi gün için ' + esc(a(o.ertesi)) + ', 7. gün için ' + esc(a(o.yedinci)) + '.' + (o.ertesi.sonTam ? ' Bugün bitmediği için son bitmiş gün (dün) gösteriliyor.' : o.ertesi.bugunHaric ? ' Bugün bitmedi; bugünkü dönüşler yarın sayılır.' : '') + '</p>'
        + '<p class="not">Dönüş günü seçili aralığa düşen kayıt günleri; yalnız oynama kaydı paylaşan oyuncular (' + esc(sayi(o.yeni.paylasan)) + ' / ' + esc(sayi(o.yeni.toplam)) + ').</p>'; } };
  K.ilkGun = { baslik: () => 'İlk gün', ikon: 'katman',
    govde: (d, ar) => { const o = d.oyuncu; return '<div class="buyuk">' + (o.ilkGun.ort === null ? '—' : esc(sayi(o.ilkGun.ort, 1)) + ' bölüm') + '</div><p class="alt">Kişi başına ortalama · ' + esc(oncekiY(ar)) + ' ' + (o.oncekiIlkGun.ort === null ? '—' : esc(sayi(o.oncekiIlkGun.ort, 1))) + '</p>'
      + (o.ilkGun.bugunDahil ? '<p class="not">Bugün kaydolanların günü henüz bitmedi.</p>' : '') + '<div class="git-sag">' + git('#bolumler', 'Bölümlere git') + '</div>'; } };
  K.maliyet = { baslik: () => 'Oyuncu maliyeti', ikon: 'lira',
    govde: (d, ar) => { const m = d.oyuncu.maliyet; return '<div class="buyuk">' + (m.tl === null ? '—' : esc(tl2(m.tl))) + '</div><p class="alt">Kaydolan başına · ' + esc(oncekiY(ar)) + ' ' + (m.oncekiTl === null ? '—' : esc(tl2(m.oncekiTl))) + '</p><p class="not">Reklam harcaması (raporu gelen günler) ÷ kaydolan oyuncu (reklamsız gelenler dahil).</p>' + eksikNot(d.para.gider.eksik); } };

  // Gelir ve gider
  K.sonuc = { baslik: () => 'Sonuç', ikon: 'cuzdan', sinif: 'vurgu',
    govde: (d, ar) => { const p = para(d); return '<div class="buyuk">' + zararYazi(p.net.deger) + '</div>' + netKars(d, ar)
      + '<div class="ikili" style="margin-top:16px;font-weight:700;font-size:16px"><span>' + deger(p.gelir.deger, (v) => esc(tl(v, 0))) + ' gelir</span><span class="soluk">–</span><span>' + deger(p.gider.deger, (v) => esc(tl(v, 0))) + ' reklam gideri</span></div>' + eksikNot([...p.gelir.eksik, ...p.gider.eksik]); } };
  K.harcama = { baslik: () => 'Reklam harcaması', ikon: 'megafon',
    govde: (d, ar) => { const g = para(d).gider, kb = d.kurBilgi;
      return '<div class="buyuk">' + deger(g.deger, (v) => esc(tl(v, 0))) + '</div>' + karsCumle(g, ar, { iyiYon: null, birim: (n) => tl(n, 0) })
        + cubuklar(g.kanallar.map((k) => ({ ad: k.ad, n: k.tl, yazi: k.tl === null ? raporYok : esc(tl(k.tl, 0)) + (k.asil && k.asil.USD ? '<br><small class="soluk">' + esc(sayi(k.asil.USD, 2)) + ' $</small>' : '') + (k.durduruldu && !k.tl ? '<br><small class="soluk">durduruldu</small>' : '') })))
        + (g.haric.length ? '<p class="not">Sayılmayan (adı "Jetfold"/"JF" ile başlamıyor): ' + esc(g.haric.map((x) => x.kanalAd + ' · ' + x.ad + ' ' + tl(x.tl, 0)).join('; ')) + '.</p>' : '')
        + '<p class="not">Dolar harcamalar güncel TCMB döviz satış kuruyla TL yapıldı (1 $ = ' + esc(sayi(kb ? kb.usd : d.para.kur, 2)) + ' TL). Google: ' + esc(g.kanallar.find((k) => k.id === 'google').kaynak === 'GA4' ? 'GA4 maliyet verisi' : 'Google Ads') + '.</p>' + eksikNot(g.eksik)
        + '<hr class="ayrac"><div class="git-sag" style="margin:0">' + git('#kampanyalar', 'Kampanyalara git') + '</div>'; } };
  K.kazanc = { baslik: () => 'Kazanç kaynakları', ikon: 'lira',
    govde: (d, ar) => { const g = para(d).gelir, a = g.admob.deger || 0, m = g.magaza.deger || 0, t = a + m;
      return '<div class="buyuk">' + deger(g.deger, (v) => esc(tl(v, 0))) + '</div>' + karsCumle(g, ar, { birim: (n) => tl(n, 0) })
        + '<div class="yigin"><i style="width:' + (t ? (100 * a) / t : 0) + '%;background:#E9B35A"></i><i style="width:' + (t ? (100 * m) / t : 0) + '%;background:#6E51E6"></i></div>'
        + '<div class="satir"><span class="lejant"><i style="background:#E9B35A"></i><b>AdMob reklamları</b></span><b>' + deger(g.admob.deger, (v) => esc(admobTl(v))) + '</b></div>'
        + (g.admob.deger === null || !g.admob.tur ? '' : '<div class="satir" style="padding-left:22px"><span class="notr">Android</span><span class="notr">' + esc(admobTl(g.admob.tur.android || 0)) + '</span></div><div class="satir" style="padding-left:22px"><span class="notr">iOS</span><span class="notr">' + esc(admobTl(g.admob.tur.ios || 0)) + '</span></div>')
        + '<div class="satir"><span class="lejant"><i style="background:#6E51E6"></i><b>Mağaza satışları</b></span><b>' + magazaYaz(g.magaza, ar, (v) => esc(tl(v, 0))) + '</b></div>'
        + '<div class="satir" style="padding-left:22px"><span class="notr">Google Play</span><span class="notr">' + magazaYaz(g.play, ar, (v) => esc(tl(v, 0))) + '</span></div><div class="satir" style="padding-left:22px"><span class="notr">App Store</span><span class="notr">' + magazaYaz(g.appStore, ar, (v) => esc(tl(v, 0))) + '</span></div>'
        + (g.admob.olagandisiTl ? '<div class="bilgi-kutu">' + ik('uyari', 'k') + '<span>AdMob gelirinden ' + esc(tl2(g.admob.olagandisiTl)) + ' olağan dışı ' + (g.admob.olagandisi.length === 1 ? 'tek satırdan' : g.admob.olagandisi.length + ' satırdan') + ': ' + esc(g.admob.olagandisi.map((x) => gunAy(x.gun) + ' ' + x.ulkeAdi + ', ' + x.gosterim + ' gösterim ' + tl2(x.tl)).join('; ')) + '. Bunu düzenli gelir sayma.</span></div>' : '')
        + '<p class="not">Mağaza tutarları sana kalan paradır (vergi ve mağaza payı düşülmüş). Google Play’in kazanç raporu gelene kadar yaklaşık.</p>' + admobNot(g.admob, false, true) + eksikNot(g.eksik); } };
  K.gunluk = { baslik: () => 'Günlük değişim', ikon: 'grafik',
    govde: (d, ar) => { const l = para(d).gunluk, tam = l.filter((g) => g.gelirTl !== null && g.giderTl !== null && !g.gelirEksik.length && !g.giderEksik.length);
      const ort = tam.length ? tam.reduce((t, g) => t + (g.gelirTl - g.giderTl), 0) / tam.length : null, son = l[l.length - 1];
      return '<p class="alt">' + (ort === null ? 'Günlük ortalama: tüm kaynakların raporu gelen gün yok.' : 'Günlük ortalama ' + zararYazi(ort) + ' (' + tam.length + ' tam raporlu gün)') + '</p>'
        + '<div class="ikili" style="margin:10px 0 4px"><span class="lejant"><i style="background:#6E51E6"></i><b>Gelir</b><i style="background:#E0932F;margin-left:14px"></i><b>Harcama</b></span><span class="alt">TL</span></div>' + cizgiGrafik(l)
        + '<hr class="ayrac"><div class="ikili"><b>' + esc(gunAyUzun(son.gun)) + '</b><b>' + (son.gelirTl === null ? 'gelir rapor yok' : esc(tl(son.gelirTl, 0)) + ' gelir') + ' · ' + (son.giderTl === null ? 'gider rapor yok' : esc(tl(son.giderTl, 0)) + ' gider') + '</b></div>'
        + (son.gelirEksik.length || son.giderEksik.length ? '<p class="not">' + esc(gunAy(son.gun)) + ' için rapor yok: ' + esc([...son.gelirEksik, ...son.giderEksik].join(', ')) + '.</p>' : '')
        + '<details style="margin-top:10px"><summary class="git" style="cursor:pointer">Gün gün gör</summary>' + l.slice().reverse().map((g) => '<div class="satir"><span>' + esc(gunAy(g.gun)) + '</span><span>' + (g.gelirTl === null ? 'rapor yok' : esc(tl(g.gelirTl, 0))) + ' · ' + (g.giderTl === null ? 'rapor yok' : esc(tl(g.giderTl, 0))) + (g.gelirEksik.length || g.giderEksik.length ? ' <small class="soluk">(eksik: ' + esc([...g.gelirEksik, ...g.giderEksik].join(', ')) + ')</small>' : '') + '</span></div>').join('') + '</details>'; } };

  // Kampanyalar
  K.kurulumMaliyet = { baslik: () => 'Kurulum maliyeti', ikon: 'hedef', sinif: 'vurgu',
    govde: (d, ar) => { const k = d.kampanya, t = k.toplam, o = t.olculen, oo = k.onceki.olculen, dd = H.degisim(o.birimTl, oo.birimTl);
      return '<div class="ikili" style="justify-content:flex-start;align-items:baseline;gap:18px"><div class="buyuk">' + (o.birimTl === null ? '—' : esc(tl2(o.birimTl))) + '</div><span class="alt">kurulum başına</span></div>'
        + '<p class="alt ' + (dd.yon === 'azaldi' ? 'iyi' : dd.yon === 'artti' ? 'kotu' : '') + '">' + esc(oncekiY(ar)) + ' ' + (oo.birimTl === null ? '—' : esc(tl2(oo.birimTl))) + (dd.yuzde !== null && dd.yon && dd.yon !== 'ayni' ? ' · ' + esc(yuzde(Math.abs(dd.yuzde))) + ' daha ' + (dd.yon === 'azaldi' ? 'ucuz' : 'pahalı') : '') + '</p><hr class="ayrac">'
        + '<div class="sayilar kucuk-d"><div><div class="et">Harcama</div><div class="d">' + esc(tl(t.tl, 0)) + '</div></div><div><div class="et">Tıklama</div><div class="d">' + esc(sayi(t.tik)) + '</div></div><div><div class="et">Kuran</div><div class="d">' + esc(sayi(t.kurulum)) + '</div></div><div><div class="et">Oynayan</div><div class="d">' + (t.acan === null ? '—' : esc(sayi(t.acan))) + '</div></div></div>'
        + '<p class="alt" style="margin-top:12px">Kurulum başı yalnız kurulumu ölçülen kampanyalardan (' + esc(tl(o.tl, 0)) + ' / ' + esc(sayi(o.kurulum)) + ' kurulum). ' + esc(H.disariNot(t.disari, (n) => tl(n, 0))) + '</p>'; } };
  // PANO KURAN / AÇAN 1: "Açma oranı %40 · açan başına 4,10 TL"
  // 18.12 Onur: "Kuran 0, Açan 5" olmaz. Oynayan kurandan çoksa platform kurulumu geç bildiriyordur: en az oynayan kadar kuran vardır
  const kuranGec = (c) => !!c.enAz;      // sunucu işaretler: kuran = oynayan, fiyat da ona bölünür
  const kuranYazi = (c) => (kuranGec(c) ? 'en az ' + sayi(c.kurulum) : sayi(c.kurulum));
  const acanYazi = (c) => [c.acanYuzde !== null && c.acanYuzde !== undefined && c.platform !== 'iPhone' ? 'Kuranların ' + yuzde(c.acanYuzde) + ' oynadı' : '', c.acanBasiTl && c.birimTur !== 'acan' && !c.enAz && c.platform !== 'iPhone' ? 'oynayan başına ' + tl2(c.acanBasiTl) : ''].filter(Boolean).join(' · ');
  function kampanyaKart(c, ar, hedef) {
    const r = c.durum === 'iyi' ? '<span class="rozet iyi">İyi</span>' : c.durum === 'pahali' ? '<span class="rozet kotu">Pahalı</span>' : c.durum === 'az' ? '<span class="rozet gri">Yorum için az kurulum</span>' : c.durum === 'tiklama' ? '<span class="rozet gri">Tıklama kampanyası</span>' : c.durum === 'sifir' ? '<span class="rozet kotu">Kurulum yok</span>' : '<span class="rozet gri">Ölçülemiyor</span>';
    const birim = c.birimTl === null ? '<span class="alt">' + esc(c.kurulumNot || (c.kurulum === 0 ? 'bu aralıkta kuran olmadı' : 'kurulum ölçülmüyor')) + '</span>' : '<span style="font-size:26px;font-weight:800">' + esc(tl2(c.birimTl)) + '</span><span class="alt">' + (c.birimTur === 'acan' ? 'oynayan başına' : kuranGec(c) ? 'kurulum başına, en fazla' : 'kurulum başına') + '</span>';
    return '<p class="alt" style="margin:-8px 0 10px">' + esc(c.platform || '') + (c.durduruldu ? ' · durduruldu' : '') + '</p><div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">' + r + birim + '</div>'
      + '<p class="alt">' + (c.onceki ? esc(oncekiY(ar)) + ' ' + (c.onceki.birimTl === null ? esc(tl(c.onceki.tl, 0)) + ' harcama' : esc(tl2(c.onceki.birimTl))) : esc(oncekiDe(ar)) + ' harcama yoktu.') + '</p><hr class="ayrac">'
      + '<div class="sayilar kucuk-d"><div><div class="et">Harcama</div><div class="d">' + esc(tl(c.tl, 0)) + '</div>' + (c.para === 'USD' ? '<small class="soluk">' + esc(sayi(c.harcama, 2)) + ' $</small>' : '') + '</div><div><div class="et">Tıklama</div><div class="d">' + esc(sayi(c.tik)) + '</div></div><div><div class="et">Kuran</div><div class="d">' + (c.kurulum === null ? olcmuyor('bildirilmedi') : esc(kuranYazi(c))) + '</div>' + (kuranGec(c) ? '<small class="soluk">' + esc(c.kanalAd || 'platform') + ' şimdilik ' + esc(sayi(c.kurulumBildirilen)) + ' bildirdi</small>' : '') + '</div><div><div class="et">Oynayan</div><div class="d">' + (c.acan === null ? '—' : esc(sayi(c.acan))) + '</div></div></div>'
      + (acanYazi(c) ? '<p style="font-weight:700;margin:12px 0 0">' + esc(acanYazi(c)) + '</p>' : '')
      + (c.harcamaYokGun >= 2 ? '<div class="bilgi-kutu">' + ik('uyari', 'k') + '<span>' + c.harcamaYokGun + ' gündür hiç harcama yok.</span></div>' : '')
      + (c.eksikGun.length ? '<p class="not">Rapor yok: ' + esc(H.gunlerYazi(c.eksikGun)) + '</p>' : '') + '<div data-kirilim></div><p class="not">' + esc(c.ad) + '</p>';
  }
  // PANO TAM 1: kart içi ayrıntı (ülke ülke, video video). Kuran boş = platform henüz bildirmedi
  const kirilimBellek = new Map();
  function kirilimAl(r) { const k = H.anahtar(r) + '|' + bugun(); if (!kirilimBellek.has(k)) { const p = getir('/api/jfp/pano-ekran', { parca: 'kirilim', ...H.sorgu(r) }); kirilimBellek.set(k, p); p.catch(() => kirilimBellek.delete(k)); } return kirilimBellek.get(k); }
  function kirilimHtml(x, kanal) {
    if (!x) return '';
    const yz = (v) => (v === null ? '<span class="soluk">—</span>' : esc(sayi(v))), acanVar = x.ulkeler.some((u) => u.acan !== null);
    const yer = (a) => (a === '?' ? 'Bilinmiyor' : /^[A-Z]{2}$/.test(a) ? ulkeAd(a) : a);
    const tablo = (bas, l, ac, adF) => (l.length ? '<details class="kir"><summary>' + bas + ' (' + l.length + ')</summary><div class="kaydir"><table class="tablo"><tr><th>' + (ac === null ? 'Video' : 'Ülke') + '</th><th>Harcama</th><th>Kuran</th>' + (ac ? '<th>Oynayan</th>' : '') + '<th>Tıklama</th><th>Gösterim</th></tr>'
      + l.map((u) => '<tr><td class="sar">' + esc(adF(u.ad)) + '</td><td>' + esc(tl(u.tl, 0)) + '</td><td>' + yz(u.kuran) + '</td>' + (ac ? '<td>' + yz(u.acan) + '</td>' : '') + '<td>' + esc(sayi(u.tik)) + '</td><td>' + esc(sayi(u.gosterim)) + '</td></tr>').join('') + '</table></div></details>' : '');
    return (x.gosterim ? '<p class="alt" style="margin-top:12px">Gösterim ' + esc(sayi(x.gosterim)) + '</p>' : '') + tablo('Ülkeler', x.ulkeler, acanVar, yer) + tablo('Videolar', x.videolar, null, (a) => a);
  }
  async function kirilimDoldur(el, c, r, no) {
    const y = el.querySelector('[data-kirilim]'); if (!y) return;
    try { const k = await kirilimAl(r); if (no === ekranNo && y.isConnected) y.innerHTML = kirilimHtml(k.kampanya[c.kanal + '|' + c.ad], c.kanal); }
    catch (e) { if (no === ekranNo && y.isConnected) y.innerHTML = '<p class="not">Ülke ve video ayrıntısı alınamadı.</p>'; }
  }

  // Oyun içi reklamlar
  K.admob = { baslik: () => 'AdMob geliri', ikon: 'lira', sinif: 'vurgu',
    govde: (d, ar) => { const a = d.reklam.admob, t = a.tur;
      return '<div class="buyuk">' + deger(a.deger, (v) => esc(admobTl(v))) + '</div>' + admobKars(a, ar)
        + admobPlatform(a)
        + cubuklar([{ ad: 'Ödüllü', n: t.odullu, yazi: esc(admobTl(t.odullu)) }, { ad: 'Geçiş', n: t.gecis, yazi: esc(admobTl(t.gecis)) }, { ad: 'Bant', n: t.bant, yazi: esc(admobTl(t.bant)) }])
        + (a.olagandisiTl ? '<div class="bilgi-kutu">' + ik('uyari', 'k') + '<span>' + esc(tl2(a.olagandisiTl)) + ' olağan dışı ' + (a.olagandisi.length === 1 ? 'tek satırdan' : 'satırlardan') + ': ' + esc(a.olagandisi.map((x) => gunAy(x.gun) + ' ' + x.ulkeAdi + ' · ' + x.gosterim + ' gösterim').join('; ')) + '. Onsuz ' + esc(tl(a.deger - a.olagandisiTl, 0)) + '.</span></div>' : '')
        + admobNot(a, true, true) + eksikNot(a.eksik); } };
  K.gosterim = { baslik: () => 'Günlük gösterim', ikon: 'oynat',
    govde: (d, ar) => { const c = d.reklam.cur, o = d.reklam.onc, dis = d.reklam.olcumDisi;
      const sat = (ad, alt, gunde, top, olc) => '<div class="satir"><div><div class="ad">' + esc(ad) + '</div><div class="alt">' + esc(alt) + '</div></div><div style="text-align:right"><b>' + (olc ? 'Günde ' + (gunde === null ? '—' : esc(sayi(gunde, 1))) : olcmuyor('ölçülmüyordu')) + '</b><div class="alt">Toplam ' + esc(sayi(top)) + '</div></div></div>';
      return '<div class="orta">Kişi başına ' + (c.kisiBasiGun === null ? '—' : esc(sayi(c.kisiBasiGun, 1))) + ' reklam</div><p class="alt">' + esc(oncekiY(ar)) + ' · Kişi başına günde ' + (o.kisiBasiGun === null ? '—' : esc(sayi(o.kisiBasiGun, 1))) + '</p>'
        + sat('Ödüllü reklam', 'Ödül için açılan video', c.gunde.odullu, c.odullu, true) + sat('Geçiş reklamı', 'Bölüm arası tam ekran', c.gunde.gecis, c.gecis, true) + sat('Bant reklamı', 'Ekran kenarındaki şerit', c.gunde.bant, c.bant, dis.bant.length < ar.n)
        + '<div class="satir"><b class="notr">Toplam gösterim</b><b>' + esc(sayi(c.toplam)) + '</b></div>'
        + '<p class="not">Oyunun kendi sayacı; kişi = o gün oynama kaydı gelen oyuncu (' + esc(sayi(c.oyuncuGun)) + ' oyuncu-gün).' + (dis.bant.length ? (d.reklam.olcumBas.bant >= '2090' ? ' Bant gösterimi Jetfold’da henüz sayılmıyor' + ' (' : ' Bant sayacının başlangıcı ' + esc(gunAy(d.reklam.olcumBas.bant)) + ' (') + esc(H.gunlerYazi(dis.bant)) + ' ölçülmüyordu).' : '') + '</p>'; } };
  K.gosterilemeyen = { baslik: () => 'Gösterilemeyenler', ikon: 'uyari',
    govde: (d, ar) => { const x = d.reklam.doluluk, o = d.reklam.oncekiDoluluk, dis = d.reklam.olcumDisi.yukleme;
      if (!x.istek) return '<p class="alt">' + (dis.length === ar.n ? (d.reklam.olcumBas.yukleme >= '2090' ? 'Reklam yükleme denemeleri Jetfold’da henüz sayılmıyor; ' : 'Reklam yükleme sayacının başlangıcı ' + esc(gunAy(d.reklam.olcumBas.yukleme)) + '; ') + 'bu aralıkta ' + olcmuyor('ölçülmüyordu') : 'Bu aralıkta reklam isteği yok.') + '</p>';
      const y = (n) => sayi((100 * n) / x.istek, 0);
      return '<div class="orta">' + esc(yuzde(x.olmadiYuzde)) + ' yüklenemedi</div><p class="alt ' + (o.olmadiYuzde === null ? '' : o.olmadiYuzde > x.olmadiYuzde ? 'iyi' : o.olmadiYuzde < x.olmadiYuzde ? 'kotu' : '') + '">' + (o.olmadiYuzde === null ? esc(oncekiDe(ar)) + ' ölçülmüyordu.' : esc(oncekiDe(ar)) + ' ' + esc(yuzde(o.olmadiYuzde)) + ' idi.') + '</p>'
        + '<p class="alt">Oyun ' + esc(sayi(x.istek)) + ' kez reklam yükledi.</p><div class="yigin" style="gap:0"><i style="width:' + y(x.yuklendi) + '%;background:#6E51E6"></i><i style="width:' + y(x.uygunYok) + '%;background:#E9A93B"></i><i style="width:' + y(x.hata) + '%;background:#C42F3B"></i></div>'
        + '<div class="satir"><span class="lejant"><i style="background:#6E51E6"></i><b>Yüklendi</b></span><b>' + esc(sayi(x.yuklendi)) + ' · %' + y(x.yuklendi) + '</b></div><div class="satir"><span class="lejant"><i style="background:#E9A93B"></i><b>Uygun reklam yoktu</b></span><b>' + esc(sayi(x.uygunYok)) + ' · %' + y(x.uygunYok) + '</b></div><div class="satir"><span class="lejant"><i style="background:#C42F3B"></i><b>Hata oluştu</b></span><b>' + esc(sayi(x.hata)) + ' · %' + y(x.hata) + '</b></div>'
        + (x.kilit && x.kilit.cikti > 0 ? '<hr class="ayrac"><div class="satir"><div><div class="ad">Reklam engelleyici kilidi çıktı</div><div class="alt">Kısa süre denendi, 19 Aralık 2026’da kapatıldı</div></div><b>' + esc(sayi(x.kilit.cikti)) + ' kez</b></div><div class="satir"><span class="ad">Engelleyiciyi kapatıp devam etti</span><b>' + esc(sayi(x.kilit.acildi)) + ' kez</b></div>' : '')
        + '<p class="not">Sayaç yükleme denemelerini sayar (gösterimi değil). ' + (dis.length ? esc(H.gunlerYazi(dis)) + ' ölçülmüyordu.' : '') + '</p>'; } };

  // Satın almalar
  K.magaza = { baslik: () => 'Mağaza geliri', ikon: 'canta', sinif: 'vurgu',
    govde: (d, ar) => { const m = d.satin.magaza, n = m.adet;
      return '<div class="buyuk">' + magazaYaz(m, ar, (v) => esc(tl(v, 0))) + '</div>' + karsCumle(m, ar, { birim: (v) => tl(v, 0) }) + '<hr class="ayrac">'
        + '<div class="sayilar" style="--s:2"><div><div class="et">Tamamlanan satış</div><div class="d">' + esc(sayi(n)) + ' satış</div></div><div><div class="et">Satış başına</div><div class="d">' + (n && m.deger ? esc(tl(m.deger / n, 0)) : '—') + '</div></div></div>'
        + '<p class="not">Sana kalan tutar: App Store ve Google Play raporlarından, vergi ve mağaza payı düşülmüş.' + (m.yaklasik ? ' <b>' + esc(sayi(m.yaklasik.adet)) + ' satış yeni geldi:</b> mağaza doğruladı, tutarı yaklaşık. Rapor gelince (genelde ertesi gün) kesinleşir.' : '') + '</p>' + (ar.bas === bugun() ? '' : eksikNot(m.eksik)); } };
  K.adimlar = { baslik: () => 'Satın alma adımları', ikon: 'katman',
    govde: (d) => { const s = d.satin;
      const a = s.adimlar, sr = (ad, n) => '<div class="satir"><span class="ad">' + ad + '</span><b>' + esc(sayi(n)) + '</b></div>';
      return (a.olculuyor ? '<div class="orta">' + esc(sayi(a.basladi)) + ' kez fiyat düğmesine basıldı</div>' + sr('Mağaza açıldı', a.magaza) + sr('Ürüne bakıldı', a.bakildi) + sr('Fiyat düğmesine basıldı', a.basladi) + sr('Ödeme ekranını kapattı', a.iptal) + (a.basladi - a.iptal - a.bekliyor - a.hata - s.sayac.adet > 0 ? sr('Yarım kaldı, sonuç gelmedi', a.basladi - a.iptal - a.bekliyor - a.hata - s.sayac.adet) : '') + (a.bekliyor ? sr('Ödeme bekliyor', a.bekliyor) : '') + (a.hata ? sr('Hata oldu', a.hata) : '') + sr('Satın alındı', s.sayac.adet) + '<p class="not">Oyunun kendi sayacı, 17 Aralık 2026’dan beri.</p>'
        : '<div class="orta">' + olcmuyor('henüz sayılmıyor') + '</div><p class="alt">Jetfold bu adımları henüz göndermiyor; satın alınan ürünler ayrıca sayılıyor.</p>')
        + (s.teklif.goruldu ? '<hr class="ayrac"><div class="satir"><span class="ad">Reklamsız teklifini gördü</span><b>' + esc(sayi(s.teklif.goruldu)) + '</b></div><div class="satir"><span class="ad">Kabul etti</span><b>' + esc(sayi(s.teklif.kabul)) + '</b></div><div class="satir"><span class="ad">Geçti</span><b>' + esc(sayi(s.teklif.ret)) + '</b></div><p class="not">Oyunun reklamsız teklif sayacı.</p>' : ''); } };
  // HIRS 1: hangi ürüne bakıldı (oyunun kendi sayacı)
  const URUN_AD = { kese: 'Kese · 300 pul', sandik: 'Sandık · 1.200 pul', hazine: 'Hazine · 2.500 pul + Siyah altın', noads: 'Reklamsız oyna', reklamsiz_hazine: 'Reklamsız + Hazine', kurtarma: 'Kurtarma paketi', kumbara: 'Pul kumbarası', hosgeldin: 'Hoş geldin paketi' };      // JETFOLD
  const YER_AD = { mg: 'mağazada', gc: 'bölüm sonunda', tb: 'top bitince', cb: 'can bitince', bt: 'bölüm başında', an: 'ana sayfada', rt: 'reklam sonrasında', vz: 'son soruda', kmb: 'kumbarada', szn: 'sezon kartında' };
  /* NEDEN 1: "Neden vazgeçtin?" cevapları */
  const NEDEN_AD = { pahali: 'Pahalı geldi', yontem: 'Ödeme yöntemim yok', bakti: 'Sadece baktım' };
  const urunAdi = (k) => URUN_AD[k] || k;
  /* SATIN ALAN 1 (21.12, Onur): kim aldı, kim ödemede hata aldı; satıra basınca oyuncunun kartı açılır */
  const HATA_AD = { uy: 'Ürün mağazada açılmadı', iy: 'Bu telefonda satın alma kapalı', cd: 'İnternet yoktu', bg: 'Google Play’e bağlanamadı', rd: 'Ödeme reddedildi', bi: 'Beklenmeyen işlem', bl: 'Mağaza hata verdi' };
  const kisiSatir = (x, alt, sag) => '<div class="satir" data-oyac="' + esc(x.k) + '" style="cursor:pointer"><div><div class="ad">' + esc(x.ad || 'Adsız') + (x.kod ? ' <small class="soluk">#' + esc(x.kod) + '</small>' : '') + '</div><div class="alt">' + esc(alt.filter(Boolean).join(' · ')) + '</div></div><b style="text-align:right">' + sag + '</b></div>';
  const ilkOn = (l) => l.slice(0, 10).join('') + (l.length > 10 ? '<details style="margin-top:10px"><summary class="git" style="cursor:pointer">Kalan ' + (l.length - 10) + ' kişiyi göster</summary>' + l.slice(10).join('') + '</details>' : '');
  K.alanlar = { baslik: () => 'Satın alan oyuncular', ikon: 'kisi',
    govde: (d) => { const l = d.satin.alanlar; if (!l) return '<p class="alt">Bu sayaç 17 Aralık 2026’da başladı.</p>'; const n = l.reduce((t, x) => t + x.n, 0), kisi = new Set(l.map((x) => x.k)).size, fark = (d.satin.magaza.adet || 0) - n;
      return (l.length ? '<div class="orta">' + esc(sayi(kisi)) + ' kişi · ' + esc(sayi(n)) + ' satın alma</div>' + ilkOn(l.map((x) => kisiSatir(x, [gunAy(x.gun), x.ulke ? ulkeAd(x.ulke) : '', AD_PLATFORM[x.platform] || '', x.bolum ? 'Bölüm ' + x.bolum : ''], esc(urunAdi(x.urun) + (x.n > 1 ? ' × ' + x.n : '')) + (x.tl === null ? '' : '<div class="alt" style="white-space:nowrap">≈ ' + esc(tl2(x.tl)) + '</div>')))) : '<p class="bos">Bu aralıkta satın alan yok.</p>')
        + (fark > 0 ? '<p class="not"><b>Mağaza ' + esc(sayi(fark)) + ' satış daha bildirdi:</b> oyundan kayıt gelmediği için kime ait olduğu bilinmiyor.</p>' : '') + '<p class="not">Yaklaşık tutar: vergi ve mağaza payı düşülmüş, sana kalan. Satıra basınca oyuncunun kartı açılır.</p>'; } };
  K.hatalar = { baslik: () => 'Ödeme hatası alanlar', ikon: 'uyari',
    govde: (d) => { const l = d.satin.hatalar; if (!l) return '<p class="alt">Bu sayaç 17 Aralık 2026’da başladı.</p>'; if (!l.length) return '<p class="bos">Bu aralıkta hata alan yok.</p>';
      return ilkOn(l.map((x) => kisiSatir(x, [gunAy(x.gun), x.ulke ? ulkeAd(x.ulke) : '', AD_PLATFORM[x.platform] || '', urunAdi(x.urun), x.n > 1 ? sayi(x.n) + ' kez' : '', x.aldi ? 'sonra aldı' : ''], x.neden.length ? esc(x.neden.map((y) => HATA_AD[y] || y).join(', ')) : '<span class="soluk">Nedeni kayıtlı değil</span>')))
        + '<p class="not">Ödeme ekranı açılamadı ya da mağaza ödemeyi tamamlayamadı; ücret alınmadı.</p>'; } };
  K.nedenler = { baslik: () => 'Neden almadılar?', ikon: 'canta',
    govde: (d) => { const n = d.satin.bakis && d.satin.bakis.neden; if (!n || !n.soruldu) return '<p class="bos">Bu aralıkta cevap yok.</p><p class="not">Ödeme ekranını kapatan oyuncuya günde en çok bir kez sorulur. 1.0.74 sürümüyle başladı.</p>';
      const t = n.pahali + n.yontem + n.bakti, sus = Math.max(0, n.soruldu - t);
      return '<div class="sayilar" style="--s:3"><div><div class="et">Pahalı geldi</div><div class="d">' + esc(sayi(n.pahali)) + '</div></div><div><div class="et">Ödeme yöntemi yok</div><div class="d">' + esc(sayi(n.yontem)) + '</div></div><div><div class="et">Sadece baktı</div><div class="d">' + esc(sayi(n.bakti)) + '</div></div></div><p class="alt">' + esc(sayi(n.soruldu)) + ' kişiye soruldu' + (sus ? ' · ' + esc(sayi(sus)) + ' kişi cevap vermeden kapattı' : '') + '</p>'
        + ilkOn((n.kisiler || []).map((x) => '<div class="satir" data-oyac="' + esc(x.k) + '" style="cursor:pointer"><div><div class="ad">' + esc(x.ad || 'Adsız') + (x.kod ? ' <small class="soluk">#' + esc(x.kod) + '</small>' : '') + '</div><div class="alt">' + esc([gunAy(x.gun), x.bolum ? 'Bölüm ' + x.bolum : '', x.urunler.map((u) => urunAdi(u)).join(', ')].filter(Boolean).join(' · ')) + '</div></div><b>' + esc(NEDEN_AD[x.cevap] || 'Cevap vermedi') + '</b></div>')); } };
  K.bakis = { baslik: () => 'Hangi ürüne bakıldı', ikon: 'canta',
    govde: (d) => { const b = d.satin.bakis; if (!b) return '<div class="orta">' + olcmuyor('henüz sayılmıyor') + '</div><p class="alt">Jetfold bu adımları henüz göndermiyor; satın alınan ürünler ayrıca sayılıyor.</p>';
      if (!b.liste.length) return '<p class="bos">Bu aralıkta ürüne bakan olmadı.</p>';
      return b.liste.map((x) => { const y = Object.entries(x.kaynak).sort((p, q) => q[1] - p[1])[0];
        return '<div class="satir"><div><div class="ad">' + esc(URUN_AD[x.urun] || x.urun) + '</div><div class="alt">' + [x.basladi ? esc(sayi(x.basladi)) + ' kez ödemeye basıldı' : '', x.iptal ? esc(sayi(x.iptal)) + ' kez vazgeçildi' : '', x.bitti ? '<b>' + esc(sayi(x.bitti)) + ' kez alındı</b>' : '', y ? 'en çok ' + esc(YER_AD[y[0]] || y[0]) : ''].filter(Boolean).join(' · ') + '</div></div><b>' + esc(sayi(x.bakildi)) + ' bakış</b></div>'; }).join('')
        + (b.soru.soruldu ? '<hr class="ayrac"><div class="satir"><div><div class="ad">“Vazgeçiyor musun?” soruldu</div><div class="alt">' + esc(sayi(b.soru.cikti)) + ' kez yine çıkıldı · ' + esc(sayi(b.soru.devam)) + ' kez satın ala basıldı</div></div><b>' + esc(sayi(b.soru.soruldu)) + ' kez</b></div><div class="satir"><span class="ad">Bu soruyla satın alındı</span><b>' + esc(sayi(b.soru.aldi)) + '</b></div>' : '')
        + (b.uclu && b.uclu.verildi ? '<div class="satir"><div><div class="ad">3. bölümde bedava üçlü atış</div><div class="alt">' + esc(sayi(b.uclu.kullandi)) + ' kez kullanıldı · ' + esc(sayi(b.uclu.teklif)) + ' kez Küçük Cephane gösterildi</div></div><b>' + esc(sayi(b.uclu.verildi)) + ' kez</b></div>' : '')
        + (b.kumbaraHatirlat ? '<div class="satir"><span class="ad">Altın yetmeyince kumbara gösterildi</span><b>' + esc(sayi(b.kumbaraHatirlat)) + ' kez</b></div>' : '')
        + '<p class="not">Oyunun kendi sayacı, 17 Aralık 2026’dan beri. Bir oyuncu aynı ürüne birkaç kez bakabilir.</p>'; } };
  K.urunler = { baslik: () => 'Satılan ürünler', ikon: 'lira',
    govde: (d, ar) => { const s = d.satin, l = s.urunler;
      return '<div class="orta">' + esc(sayi(s.magaza.adet)) + ' paket</div><p class="alt">' + esc(oncekiDe(ar)) + ' ' + esc(sayi(s.magaza.oncekiAdet)) + ' paket.</p>'
        + (l.length ? l.map((x) => '<div class="satir"><div><div class="ad">' + esc(urunAdi(x.urun) || x.magaza) + '</div><div class="alt">' + esc(x.magaza) + ' · ' + esc(sayi(x.adet)) + ' satış' + (x.yaklasik ? ' · yaklaşık' : '') + '</div></div><b>' + esc(tl(x.tl, 0)) + '</b></div>').join('') : '<p class="bos">Bu aralıkta mağaza raporunda satış yok.</p>')
        + (s.sayac.olculuyor ? '' : '<p class="not">Oyuncu bazında satın alma sayacı 8 Aralık 2026’da başladı; seçilen tarih ondan önce.</p>') + eksikNot(s.magaza.eksik); } };

  // Bölümler
  K.enCokKayip = { baslik: () => 'En çok kayıp', ikon: 'bayrak', sinif: 'vurgu',
    govde: (d, ar) => { const b = d.bolum.enCokKayip; if (!b) return bolumYok(d);
      const o = b.onceki, f = o ? b.oran - o.oran : null;
      return '<div class="buyuk zarar">' + esc(b.bolum) + '. bölümde ' + esc(yuzde(b.oran)) + '</div><p style="font-weight:600;font-size:17px;margin:6px 0 10px">' + esc(sayi(b.karar)) + ' oyuncudan ' + esc(sayi(b.birakti)) + ' kişi burada bıraktı (en az 1 gündür oynamıyor).</p>' + (b.suren ? '<p class="alt">' + esc(sayi(b.suren)) + ' kişi daha bu bölümde ama dün ya da bugün oynadı; bırakan sayılmaz.</p>' : '')
        + (b.erken ? '<p class="alt notr">Grup ' + d.bolum.enAz + ' kişiden küçük; karar için erken.</p>' : '')
        + '<p class="alt ' + (f > 0 ? 'kotu' : f < 0 ? 'iyi' : '') + '">' + (o ? esc(oncekiY(ar)) + ' ' + esc(yuzde(o.oran)) + (f ? ' · ' + esc(sayi(Math.abs(f), 1)) + ' puan ' + (f > 0 ? 'arttı' : 'azaldı') : '') : esc(oncekiDe(ar)) + ' bu bölüme gelen yoktu.') + '</p>'; } };
  K.bolumAkis = { baslik: () => 'Bölüm akışı', ikon: 'katman',
    govde: (d, ar, kid) => { const b = d.bolum, l = b.liste, kac = goster.get(kid) || 10, en = b.enCokKayip ? b.enCokKayip.bolum : null, m = Math.max(1, ...l.map((x) => x.basladi));
      return '<div class="orta">' + esc(sayi(b.kisi)) + ' kişi başladı</div><p class="alt">' + esc(oncekiDe(ar)) + ' ' + esc(sayi(b.oncekiKisi)) + ' kişi başlamıştı.</p>'
        + '<table class="tablo"><tr><th>Bölüm</th><th></th><th>Başlayan</th><th>Bırakan</th><th>Sürüyor</th><th>Oran</th></tr>' + l.slice(0, kac).map((x) => '<tr class="' + (x.bolum === en ? 'vurgu' : '') + '"><td>' + x.bolum + '</td><td class="cub"><span class="serit-cubuk"><i style="width:' + (100 * x.basladi) / m + '%"></i></span></td><td>' + esc(sayi(x.basladi)) + '</td><td>' + esc(sayi(x.birakti)) + '</td><td>' + esc(sayi(x.suren)) + '</td><td>' + (x.karar ? esc(yuzde(x.oran)) : '—') + '</td></tr>').join('') + '</table>'
        + '<hr class="ayrac"><p class="alt">Bıraktı: bu bölümde kalmış ve en az 1 gündür oynamıyor. Sürüyor: bu bölümde ama dün ya da bugün oynadı. Oran sürenler hariç. Grup: aralıkta kaydolup en az bir bölüm oynayanlar.</p>'
        + (l.length > kac ? '<div class="git-sag"><a class="git" href="#" data-daha="' + esc(kid) + '">Sonraki 10 bölümü göster' + ik('sag', 'k') + '</a></div>' : ''); } };
  K.bolumAyrinti = { baslik: (d) => (d.bolum.enCokKayip ? d.bolum.enCokKayip.bolum + '. bölüm ayrıntısı' : 'Bölüm ayrıntısı'), ikon: 'hedef',
    govde: (d, ar) => { const b = d.bolum.enCokKayip; if (!b) return '<p class="bos">Bırakan yok.</p>';
      return '<div class="orta">' + esc(sayi(b.birakti)) + ' oyuncu</div><p class="alt">' + (b.onceki ? esc(oncekiDe(ar)) + ' ' + esc(sayi(b.onceki.birakti)) + ' kişi burada bıraktı.' : esc(oncekiDe(ar)) + ' burada bırakan yoktu.') + '</p>'
        + '<div class="satir"><span>Denedi, geçemedi</span><b>' + esc(sayi(b.denediGecemedi)) + ' kişi</b></div><div class="satir"><span>Önceki bölümü kazandı, buna başlamadı</span><b>' + esc(sayi(b.actiOynamadi)) + ' kişi</b></div>' + (b.kayitYok ? '<div class="satir"><span>Oynama kaydı yok</span><b>' + esc(sayi(b.kayitYok)) + ' kişi</b></div>' : '')
        + '<p class="not">' + esc(b.bolum) + '. bölümde ' + esc(sayi(b.deneme)) + ' deneme, ' + esc(sayi(b.kazanilan)) + ' başarılı (grubun tüm denemeleri).</p><div class="git-sag">' + git('#oyuncular', 'Oyunculara git') + '</div>'; } };

  // Ülkeler ve cihazlar
  K.ulkeYeni = { baslik: () => 'Yeni oyuncular', ikon: 'dunya',
    govde: (d, ar) => { const u = d.ulke.yeni, i = u.ulkeler[0];
      return '<div class="orta">' + (i ? esc(i.ad) + ' ilk sırada' : 'Ülke bilgisi yok') + '</div><p class="alt">' + (i ? esc(sayi(i.n)) + ' yeni oyuncu bölüm oynadı · ' + esc(oncekiDe(ar)) + ' ' + esc(sayi(i.onceki)) : '') + '</p>'
        + u.ulkeler.map((x) => '<div style="margin:14px 0"><div class="ikili"><b>' + esc(x.ad) + '</b><span><b>' + esc(sayi(x.n)) + ' kişi</b><b style="display:inline-block;min-width:56px;text-align:right">' + esc(yuzde(x.yuzde)) + '</b></span></div><div class="serit-cubuk kalin" style="margin-top:8px"><i style="width:' + (x.yuzde || 0) + '%"></i></div></div>').join('')
        + (u.diger ? '<div class="satir"><span class="notr">Diğer ülkeler</span><b>' + esc(sayi(u.diger)) + ' kişi</b></div>' : '') + (u.bilinmiyor ? '<div class="satir"><span class="notr">Ülkesi bilinmiyor</span><b>' + esc(sayi(u.bilinmiyor)) + ' kişi</b></div>' : '')
        + '<hr class="ayrac"><div class="ikili"><b>Toplam ' + esc(sayi(u.toplam)) + ' kişi</b>' + git('#oyuncular', 'Ülkeye göre filtrele') + '</div>'; } };
  K.platform = { baslik: () => 'Platformlar', ikon: 'telefon',
    govde: (d, ar) => { const c = d.ulke.cihaz, p = c.platform, n = c.oynayan || 1;
      const dl = [{ ad: 'Android', n: p.android, renk: '#6E51E6' }, { ad: 'iPhone', n: p.ios, renk: '#E9A93B' }, { ad: 'Web', n: p.web, renk: '#2FA7A0' }, { ad: 'Bilinmiyor', n: p.bilinmiyor, renk: '#C9C7D6' }].filter((x) => x.n);
      return '<div class="orta">' + esc(sayi(c.oynayan)) + ' kişi oynadı</div><p class="alt">' + esc(oncekiDe(ar)) + ' ' + esc(sayi(c.onceki.oynayan)) + ' kişi oynadı.</p>'
        + '<div class="halka-satir" style="margin-top:12px">' + halka(null, esc(sayi(c.oynayan)), 'oyuncu', dl.map((x) => ({ oran: (100 * x.n) / n, renk: x.renk }))) + '<div>' + dl.map((x) => '<div style="margin:6px 0"><span class="lejant"><i style="background:' + x.renk + '"></i><span class="notr">' + esc(x.ad) + '</span></span><div style="font-weight:800;font-size:19px;margin-left:21px">' + esc(sayi(x.n)) + ' · ' + esc(yuzde((100 * x.n) / n, 0)) + '</div></div>').join('') + '</div></div>'
        + '<p class="not">Oynayan: aralıkta oynama kaydı gelen oyuncu. Platform o günlerdeki reklam sayacından, yoksa kayıttan.</p>'; } };
  K.surum = { baslik: () => 'Oyun sürümleri', ikon: 'katman',
    govde: (d, ar) => { const s = d.ulke.surum, l = d.ulke.cihaz.surum, f = s.pay.yuzde !== null && s.oncekiPay.yuzde !== null ? s.pay.yuzde - s.oncekiPay.yuzde : null;
      return '<div class="orta">' + (s.pay.yuzde === null ? 'Sürüm bilgisi yok' : esc(yuzde(s.pay.yuzde, 0)) + ' güncel mağaza sürümünde') + '</div>'
        + (s.guncel ? '<p class="alt ' + (f > 0 ? 'iyi' : f < 0 ? 'kotu' : '') + '">' + esc(oncekiY(ar)) + ' ' + (s.oncekiPay.yuzde === null ? '—' : esc(yuzde(s.oncekiPay.yuzde, 0))) + (f ? ' · ' + esc(sayi(Math.abs(f), 0)) + ' puan ' + (f > 0 ? 'arttı' : 'azaldı') : '') + ' · güncel: ' + esc(s.guncel) + '</p>' : '')
        + '<div class="cubuklar" style="margin-top:12px">' + l.map((x) => '<div class="c" style="grid-template-columns:96px 1fr 60px 52px"><span class="ad">' + esc(x.surum) + '</span><span class="serit-cubuk"><i style="width:' + (x.yuzde || 0) + '%"></i></span><span class="d">' + esc(sayi(x.n)) + '</span><span class="d">' + esc(yuzde(x.yuzde, 0)) + '</span></div>').join('') + '</div>'
        + paketDagHtml(d.ulke.cihaz.paket)
        + '<p class="not">Her oyuncunun aralıkta son kullandığı sürüm (reklam sayacındaki derleme numarasından). "Bilinmiyor": o günlerde reklam sayacı göndermeyen oyuncu.</p>'; } };
  // Canlı güncelleme (paket) dağılımı: mağaza sürümünden ayrı şey. PANO KAPANIS 1: "sürüm" değil "oyun paketi" yazılır
  function paketDagHtml(l) {
    if (!l || !l.length) return '';
    const topla = (l) => l.reduce((a, p) => a + p.n, 0);
    const sat = (x) => { const g = topla(x.guncel), e = topla(x.eski);
      const p = [g ? '<span class="kar">güncel paket ' + esc(sayi(g)) + '</span>' : '', e ? '<span class="soluk">eski paket ' + esc(sayi(e)) + '</span>' : '', x.bilinmiyor ? '<span class="soluk">paketi bilinmiyor ' + esc(sayi(x.bilinmiyor)) + '</span>' : ''].filter(Boolean);
      return '<div style="margin:4px 0"><b>' + esc(x.surum === 'bilinmiyor' ? 'Mağaza sürümü bilinmiyor' : x.surum) + ':</b> ' + esc(sayi(x.n)) + ' oyuncu — ' + p.join(' · ') + '</div>'; };
    return '<hr class="ayrac"><p style="font-weight:700;margin:8px 0 4px">Oyun paketi (mağazasız, sessiz inen güncelleme)</p>' + l.map(sat).join('') + '<p class="not">Yeni kuran oyuncu ilk açılışta mağazadaki paketle oynar; güncel paket arkadan iner ve sonraki açılışta gelir. “Eski paket” çoğunlukla budur.</p>';
  }

  /* ───────── kart kabuğu ───────── */
  const goster = new Map();
  function kabuk(kid, tanim, ek = '') {
    const r = kartTarih.get(kid);
    return '<section class="kart ' + (tanim.sinif || '') + ' ' + ek + '" data-kart="' + esc(kid) + '"><div class="kart-bas"><h2>' + ik(tanim.ikon) + '<span class="kb">…</span></h2>'
      + (tanim.tarihsiz ? '' : '<button type="button" class="cip' + (r ? ' farkli' : '') + '" data-cip="' + esc(kid) + '">' + ik('takvim', 'k') + '<span>' + esc(H.etiket(r || sekme)) + '</span>' + ik('asagi', 'k') + '</button>') + '</div><div class="kart-govde"><div class="yukleniyor">Yükleniyor…</div></div></section>';
  }
  function tanimAl(kid) { if (kid.startsWith('kmp:')) return { baslik: () => '', ikon: 'megafon' }; return K[kid.split('@')[0]]; }
  async function kartDoldur(kid, no) {
    const el = document.querySelector('[data-kart="' + CSS.escape(kid) + '"]'); if (!el) return;
    const t = tanimAl(kid), r = kartTarih.get(kid) || sekme, ar = H.aralik(r, bugun());
    if (ar.hata) { el.querySelector('.kart-govde').innerHTML = '<div class="hata-kutu">' + esc(ar.hata) + '</div>'; return; }
    try {
      const d = await veriAl(r); if (no !== ekranNo) return;
      if (kid.startsWith('kmp:')) {
        const a = kid.slice(4), c = d.kampanya.liste.find((x) => x.kanal + '|' + x.ad === a);
        el.querySelector('.kb').textContent = c ? kampanyaBaslik(c) : a.split('|')[1];
        el.querySelector('.kart-govde').innerHTML = c ? kampanyaKart(c, aralikAr(d), d.kampanya.hedefTl) : '<p class="bos">Bu tarihte harcaması yok.</p>';
        if (c) kirilimDoldur(el, c, r, no);
        return;
      }
      el.querySelector('.kb').textContent = t.baslik(d);
      el.querySelector('.kart-govde').innerHTML = t.govde(d, aralikAr(d), kid);
    } catch (e) { if (e instanceof YetkiHata) return girisGoster('Anahtar geçersiz.'); if (no === ekranNo) el.querySelector('.kart-govde').innerHTML = '<div class="hata-kutu">Veri alınamadı: ' + esc(e.message) + '</div>'; }
  }
  const kampanyaBaslik = (c) => [c.kanalAd, c.yer].filter(Boolean).join(' · ') || c.kanalAd;

  /* ───────── ekranlar ───────── */
  const EKRANLAR = {
    genel: { baslik: 'Genel bakış', ana: true, alt: 'ozet', serit: 'oyuncu',
      kartlar: [['gelirGider', 's8 o1 kahraman'], ['yeniOyuncularMasa', 's6 o3'], ['uyarilar', 's4 o2'], ['magazaDurum', 's12 o2'], ['toplamKayitli', 's12 o2'], ['kampanyaMasa', 's6 o4'], ['#Diğer raporlar', 'o5'], ['reklamOzet', 's3 o6'], ['satinOzet', 's3 o7'], ['bolumOzet', 's3 o8'], ['ulkeOzet', 's3 o9']] },
    'oyuncu-ozeti': { baslik: 'Oyuncu özeti', geri: ['#genel', 'Genel bakış'], alt: 'oyuncular', serit: 'oyuncu', kartlar: [['yeniDetay', 'tam'], ['takip'], ['puan'], ['aktif'], ['toplamKayitli'], ['kurulumOyun'], ['geriDonen'], ['ilkGun'], ['maliyet']] },
    gelir: { baslik: 'Gelir ve gider', geri: ['#genel', 'Genel bakış'], alt: 'raporlar', serit: 'harcama', kartlar: [['sonuc', 'tam'], ['harcama'], ['kazanc'], ['gunluk', 'tam']] },
    kampanyalar: { baslik: 'Kampanyalar', geri: ['#genel', 'Genel bakış'], alt: 'kampanyalar', serit: 'harcama', ozel: true },
    getiri: { baslik: 'Reklamdan gelenler', geri: ['#kampanyalar', 'Kampanyalar'], alt: 'kampanyalar', serit: 'harcama', ozel: true },      // PANO REKLAM GETİRİ 1
    reklamlar: { baslik: 'Oyun içi reklamlar', geri: ['#genel', 'Genel bakış'], alt: 'raporlar', serit: 'reklam', kartlar: [['admob', 'tam'], ['gosterim'], ['gosterilemeyen']] },
    satin: { baslik: 'Satın almalar', geri: ['#genel', 'Genel bakış'], alt: 'raporlar', serit: 'satin', kartlar: [['magaza', 'tam'], ['alanlar'], ['hatalar'], ['adimlar'], ['nedenler'], ['bakis'], ['urunler']] },
    bolumler: { baslik: 'Bölümler', geri: ['#genel', 'Genel bakış'], alt: 'raporlar', serit: 'bolum', kartlar: [['enCokKayip'], ['bolumAyrinti'], ['bolumAkis', 'tam']] },
    ulkeler: { baslik: 'Ülkeler ve cihazlar', geri: ['#genel', 'Genel bakış'], alt: 'raporlar', serit: 'cihaz', kartlar: [['ulkeYeni'], ['platform'], ['surum']] },
    jfozel: { baslik: 'Market ve grafik', geri: ['#genel', 'Genel bakış'], alt: 'raporlar', serit: 'satin', ozel: true },      // 21 Ara 2026 (Jetfold'a özel)
    jfyol: { baslik: 'Yeni oyuncu yolu', geri: ['#genel', 'Genel bakış'], alt: 'raporlar', serit: 'oyuncuOzet', ozel: true },      // 26 Ara 2026 (Jetfold'a özel)
    oyuncular: { baslik: 'Oyuncular', ana: true, alt: 'oyuncular', serit: 'oyuncuOzet', ozel: true },
    'geri-donus': { baslik: 'Geri dönüşler', geri: ['#genel', 'Genel bakış'], alt: 'raporlar', serit: 'oyuncu', ozel: true, tarihsiz: 'Kayıt gününe göre' },      // PANO GERİ DÖNÜŞ 1 (geri-donus.js)
    oyuncu: { baslik: 'Oyuncu geçmişi', geri: ['#oyuncular', 'Oyuncular'], alt: 'oyuncular', serit: 'tekOyuncu', ozel: true }
  };
  const MENU = [['PANO', [['#genel', 'Genel bakış', 'ev'], ['#oyuncular', 'Oyuncular', 'kisi'], ['#oyuncu-ozeti', 'Oyuncu özeti', 'kisi']]],
    ['RAPORLAR', [['#gelir', 'Gelir ve gider', 'cuzdan'], ['#kampanyalar', 'Kampanyalar', 'megafon'], ['#getiri', 'Reklamdan gelenler', 'hedef'], ['#geri-donus', 'Geri dönüşler', 'gecmis'], ['#reklamlar', 'Oyun içi reklamlar', 'oynat'], ['#jfyol', 'Yeni oyuncu yolu', 'kisi'], ['#satin', 'Satın almalar', 'canta'], ['#jfozel', 'Market ve grafik', 'grafik'], ['#bolumler', 'Bölümler', 'katman'], ['#ulkeler', 'Ülkeler ve cihazlar', 'dunya']]], ['AYRINTILAR', [['/pano/jetfold/eski/', 'Eski Jetfold panosu', 'dis'], ['/pano/', 'Vapura panosu', 'dis']]]];      // PANO KAPANIS 1: iki eski pano menüden kalktı (adresleri duruyor: /pano/ayrinti.html, /pano/sade.html)
  const ALT = [['ozet', '#genel', 'Özet', 'ev'], ['oyuncular', '#oyuncular', 'Oyuncular', 'kisi'], ['kampanyalar', '#kampanyalar', 'Kampanyalar', 'megafon'], ['raporlar', '#gelir', 'Raporlar', 'grafik']];

  function rota() {
    const h = decodeURIComponent((location.hash || '#genel').slice(1));
    if (h.startsWith('oyuncu/')) return { ad: 'oyuncu', k: h.slice(7) };
    if (h === 'takip') { takip.ac = true; return { ad: 'oyuncular' }; }
    return { ad: EKRANLAR[h] ? h : 'genel' };
  }
  // PANO KUR 1 (21.12, Onur): sağ üstte güncel kurlar (TCMB döviz satış). Rupi, real, Meksika ve Filipin pesosunu TCMB yayımlamaz: TCMB doları × Avrupa Merkez Bankası çapraz kuru
  let kurSon = null, kurAcik = false;
  const kurTl = (v) => sayi(v, v < 10 ? 3 : 2);
  function kurHtml() {
    const k = kurSon; if (!k || !k.liste || !k.liste.length) return '';
    return '<span class="kur-et">' + (k.yedek ? 'Kur (TCMB’ye ulaşılamadı, son bilinen)' : 'TCMB döviz satış · ' + esc(gunAy(k.gun))) + '</span>'
      + k.liste.map((x, i) => '<span class="kur' + (i > 1 && !kurAcik ? ' kur-ek' : '') + '" title="' + esc('1 ' + x.ad + ' = ' + kurTl(x.tl) + ' TL' + (x.kaynak === 'capraz' ? ' (TCMB doları ve Avrupa Merkez Bankası çapraz kurundan)' : '')) + '"><b>' + esc(x.para) + '</b> ' + esc(kurTl(x.tl)) + '</span>').join('')
      + '<button type="button" class="kur-ac" data-kurac>' + (kurAcik ? 'Azalt' : 'Tüm kurlar') + '</button>';
  }
  function kurCiz(k) { if (k) kurSon = k; const el = $('kurlar'); if (el) el.innerHTML = kurHtml(); }
  function iskelet(ro) {
    const e = EKRANLAR[ro.ad], ar = H.aralik(sekme, bugun());
    const yan = '<aside class="yan"><div class="marka">' + LOGO + 'Jetfold</div>' + MENU.map(([g, l]) => '<div class="grup">' + g + '</div>' + l.map(([h, a, i]) => '<a class="ogee' + (h === '#' + ro.ad || (ro.ad === 'oyuncu' && h === '#oyuncular') ? ' secili' : '') + '" href="' + h + '">' + ik(i) + esc(a) + (h === '#oyuncular' ? '<span class="nokta canli"></span>' : '') + '</a>').join('')).join('')
      + '<div class="tarih-not"><b>' + ik('takvim', 'k') + 'Tarih seçimi</b>Kartlar sayfanın tarihini izler. Bir kartta farklı bir tarih seçersen yalnızca o kart değişir.</div><div class="son-guncel">' + ik('saat', 'k') + ' Son güncelleme<b id="sonGuncel">—</b></div></aside>';
    const ust = '<div class="ust">' + (e.geri ? '<a class="geri" href="' + e.geri[0] + '">' + ik('sol', 'k') + esc(e.geri[1]) + '</a>' : '<div class="marka">' + LOGO + 'Jetfold</div>') + '<button type="button" class="menu-dugme" id="menuAc">' + ik('menu', 'k') + 'Menü</button></div>';
    const secici = '<div class="secici" role="group" aria-label="Tarih">' + [['bugun', 'Bugün'], ['dun', 'Dün'], ['7', '7 gün'], ['30', '30 gün']].map(([t, a]) => '<button type="button" data-sekme="' + t + '" class="' + (sekme.tur === t ? 'secili' : '') + '">' + a + '</button>').join('')
      + '<button type="button" data-sekme="ozel" class="' + (sekme.tur === 'ozel' ? 'secili' : '') + '">' + ik('takvim', 'k') + 'Özel aralık</button></div>';
    const bas = e.tarihsiz ? '<div class="baslik-alan"><div class="baslik-satir"><h1 id="ekranBaslik">' + esc(e.baslik) + '</h1><span class="tarih-yazi">' + esc(e.tarihsiz) + '</span></div></div>' : '<div class="baslik-alan"><div class="baslik-satir"><h1 id="ekranBaslik">' + esc(e.baslik) + '</h1><span class="tarih-yazi">' + esc(H.aralikYazi(ar.bas, ar.bit, innerWidth >= 1100)) + '<span class="onceki-yazi">/ Önceki dönem ' + esc(H.aralikKisa(ar.onceki.bas, ar.onceki.bit)) + '</span></span></div>' + secici + '</div>';
    // TELEFON 1 (21.12, Onur: "telden açınca eksik gibi"): raporlar arası geçiş telefonda da tek dokunuş (masada soldaki menü)
    const rapor = e.alt === 'raporlar' ? '<nav class="rapor-sekme" aria-label="Raporlar">' + MENU[1][1].filter((x) => x[0] !== '#kampanyalar' && x[0] !== '#getiri').map(([h, a]) => '<a href="' + h + '"' + (h === '#' + ro.ad ? ' class="secili" aria-current="page"' : '') + '>' + esc(a) + '</a>').join('') + '</nav>' : '';
    const serit = '<div class="serit" id="serit"><div class="sol"><span class="nokta canli"></span><span id="seritYazi">…</span><span class="harfler" id="seritHarf"></span><span class="ek" id="seritEk"></span></div><span id="seritBag"></span></div>';
    const alt = '<nav class="alt-cubuk">' + ALT.map(([a, h, y, i]) => '<a href="' + h + '" class="' + (e.alt === a ? 'secili' : '') + '"><span class="ik">' + ik(i) + '</span>' + y + '</a>').join('') + '</nav>';
    return '<div class="kabuk">' + yan + '<main class="ana' + (e.ana ? '' : ' uzun-ekran') + '"><div class="kurlar" id="kurlar">' + kurHtml() + '</div>' + ust + korumaHtml() + bas + rapor + (e.tarihsiz ? '' : serit) + '<div id="icerik"></div></main></div>' + alt;
  }
  function kartIzgara(e) {
    if (e.kartlar && EKRANLAR.genel === e) return '<div class="izgara">' + e.kartlar.map(([kid, s]) => (kid.startsWith('#') ? '<h2 class="bolum-baslik ' + s + '">' + esc(kid.slice(1)) + '</h2>' : kabuk(kid, K[kid], s))).join('') + '</div>';
    return '<div class="ana-icerik">' + e.kartlar.map(([kid, s]) => kabuk(kid, K[kid], s || '')).join('') + '</div>';
  }
  async function ekranCiz() {
    if (!anahtar) return girisGoster('');
    const no = ++ekranNo, ro = rota(), e = EKRANLAR[ro.ad];
    document.title = e.baslik + ' · Jetfold Pano';
    $('uygulama').innerHTML = iskelet(ro);
    const ic = $('icerik'), rs = document.querySelector('.rapor-sekme .secili'); if (rs) rs.parentNode.scrollLeft = rs.offsetLeft - 60;
    if (ro.ad === 'kampanyalar') return kampanyaEkran(ic, no);
    if (ro.ad === 'oyuncular') return oyuncularEkran(ic, no);
    if (ro.ad === 'oyuncu') return oyuncuEkran(ic, no, ro.k);
    if (ro.ad === 'getiri') return getiriEkran(ic, no);
    if (ro.ad === 'geri-donus') { if (window.PanoGeriDonus) return window.PanoGeriDonus.ciz(ic, { getir, esc, ik, no, ekranNo: () => ekranNo, YetkiHata, girisGoster }); ic.innerHTML = '<div class="hata-kutu">Geri dönüş ekranı yüklenemedi (geri-donus.js).</div>'; return; }      // PANO GERİ DÖNÜŞ 1
    if (ro.ad === 'jfozel') return jfOzelEkran(ic, no);
    if (ro.ad === 'jfyol') return jfYolEkran(ic, no);
    aktifVarsayilan();
    ic.innerHTML = kartIzgara(e);
    for (const [kid] of e.kartlar) if (!kid.startsWith('#')) kartDoldur(kid, no);
    seritCiz();
    guncelYaz();
  }
  async function guncelYaz() { try { const d = await veriAl(sekme); kurCiz(d.kurBilgi); const el = $('sonGuncel'); if (el) el.textContent = saatYaz(d.hesaplandi || d.zaman) + ' · Türkiye saati'; } catch (e) { /* kartlar kendi hatasını yazar */ } }
  const saatYaz = (ms) => (ms ? new Date(Number(ms) + H.SAAT_FARK).toISOString().slice(11, 16).replace(':', '.') : '—');

  // KAMPANYA SÜZGEÇ 1 (21.12, Onur): platform, telefon, ülke ve durum süzgeci + sıralama + tablo görünümü. Ülke, çok ülkeli kampanyada ülke dökümünden okunur.
  const KMP_BOS = { kanal: '', tel: '', ulke: '', durum: '', sira: 'harcama', gor: 'kart' };
  let kmpS = { ...KMP_BOS }; try { kmpS = { ...KMP_BOS, ...JSON.parse(localStorage.getItem('ks_pano_kmp') || '{}') }; } catch (e) { /* ilk açılış */ }
  const KMP_SIRA = [['harcama', 'En çok harcanan'], ['kuran', 'En çok kuran'], ['oynayan', 'En çok oynayan'], ['pahali', 'Kuran başına en pahalı'], ['ucuz', 'Kuran başına en ucuz'], ['oynayanPahali', 'Oynayan başına en pahalı'], ['oynayanUcuz', 'Oynayan başına en ucuz'], ['tik', 'En çok tıklanan']];
  const KMP_TERS = { pahali: 'ucuz', oynayanPahali: 'oynayanUcuz' };      // tablo başlığına ikinci basış ters çevirir
  const KMP_DURUM = [['iyi', 'İyi'], ['pahali', 'Pahalı'], ['az', 'Yorum için az'], ['sifir', 'Kurulum yok']];
  const kmpYer = (a) => { a = String(a || ''); if (a === 'US') return 'ABD'; if (a === 'GB') return 'Birleşik Krallık'; if (/^[A-Z]{2}$/.test(a)) return ulkeAd(a); const b = ['Türkiye', 'Hindistan', 'ABD', 'Brezilya', 'Meksika', 'Filipinler', 'Avrupa', 'Birleşik Krallık'].find((x) => a.toLocaleLowerCase('tr').includes(x.toLocaleLowerCase('tr'))); return b || (a === '?' || !a ? 'Bilinmiyor' : a); };
  function kmpSuzgecHtml() {
    const sec = (id, ad, ilk, l) => '<select data-kmp="' + id + '" aria-label="' + ad + '">' + (ilk ? '<option value="">' + ilk + '</option>' : '') + l.map(([v, t]) => '<option value="' + esc(v) + '"' + (kmpS[id] === v ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select>';
    return '<div class="suzgec kmp-suz">' + sec('tel', 'Telefon', 'Telefon: hepsi', [['Android', 'Android'], ['iPhone', 'iPhone']]) + sec('kanal', 'Platform', 'Platform: hepsi', [['google', 'Google'], ['meta', 'Meta'], ['tiktok', 'TikTok'], ['apple', 'Apple']]) + sec('ulke', 'Ülke', 'Ülke: hepsi', kmpS.ulke ? [[kmpS.ulke, kmpS.ulke]] : []) + sec('durum', 'Durum', 'Durum: hepsi', KMP_DURUM) + sec('sira', 'Sıralama', '', KMP_SIRA).replace('<select ', '<select class="kmp-sira" ') + '</div>'
      + '<div class="gorunum" role="group" aria-label="Görünüm"><button type="button" data-kmpgor="kart">Kartlar</button><button type="button" data-kmpgor="tablo">Tablo</button><button type="button" data-kmpgor="sil" hidden>Süzgeci temizle</button></div>';
  }
  function kmpSatirlar(liste, kir) {      // süzülmüş satırlar: { c, v: { tl, tik, kuran, acan }, parca }
    const l = []; for (const c of liste) {
      if (kmpS.tel && c.platform !== kmpS.tel) continue; if (kmpS.kanal && c.kanal !== kmpS.kanal) continue; if (kmpS.durum && c.durum !== kmpS.durum) continue;
      let v = { tl: c.tl, tik: c.tik, kuran: c.kurulum, acan: c.acan }, parca = false;
      if (kmpS.ulke && !(c.yer && kmpYer(c.yer) === kmpS.ulke)) { const u = (((kir || {})[c.kanal + '|' + c.ad] || {}).ulkeler || []).filter((x) => kmpYer(x.ad) === kmpS.ulke); if (!u.length) continue; const t = (a) => (u.some((x) => x[a] !== null) ? u.reduce((n, x) => n + (x[a] || 0), 0) : null); v = { tl: t('tl') || 0, tik: t('tik') || 0, kuran: t('kuran'), acan: t('acan') }; parca = true; }
      v.birim = v.kuran > 0 && v.tl > 0 ? v.tl / v.kuran : null; v.oyn = v.acan > 0 && v.tl > 0 ? v.tl / v.acan : null; l.push({ c, v, parca });
    }
    const az = (f) => (a, b) => (f(a) ?? Infinity) - (f(b) ?? Infinity) || b.v.tl - a.v.tl, cok = (f) => (a, b) => (f(b) ?? -1) - (f(a) ?? -1) || b.v.tl - a.v.tl;
    return l.sort({ kuran: cok((x) => x.v.kuran), oynayan: cok((x) => x.v.acan), ucuz: az((x) => x.v.birim), pahali: cok((x) => x.v.birim), oynayanUcuz: az((x) => x.v.oyn), oynayanPahali: cok((x) => x.v.oyn), tik: cok((x) => x.v.tik) }[kmpS.sira] || cok((x) => x.v.tl));
  }
  function kmpKur(d, no) {
    const liste = d.kampanya.liste; let kir = null;
    const kaydet = () => { try { localStorage.setItem('ks_pano_kmp', JSON.stringify(kmpS)); } catch (e) { /* saklanamazsa bu açılışta geçerli */ } };
    const sy = (v) => (v === null || v === undefined ? '—' : esc(sayi(v))), pr = (v) => (v === null || v === undefined ? '—' : esc(tl2(v)));
    const ciz = () => {
      if (no !== ekranNo || !$('kmpGovde')) return; const l = kmpSatirlar(liste, kir), t = (a) => l.reduce((n, x) => n + (x.v[a] || 0), 0), ol = l.filter((x) => x.v.kuran > 0), suz = kmpS.tel || kmpS.kanal || kmpS.ulke || kmpS.durum;
      document.querySelectorAll('[data-kmpgor]').forEach((b) => { if (b.dataset.kmpgor === 'sil') b.hidden = !suz; else b.classList.toggle('acik', b.dataset.kmpgor === kmpS.gor); if (b.dataset.kmpgor !== 'sil') b.setAttribute('aria-pressed', String(b.dataset.kmpgor === kmpS.gor)); });
      $('kmpBaslik').textContent = l.length + (suz ? ' / ' + liste.length : '') + ' kampanya';
      $('kmpOzet').innerHTML = suz && l.length ? '<div class="kmp-oz"><span>Harcama <b>' + esc(tl(t('tl'), 0)) + '</b></span><span>Kuran <b>' + sy(t('kuran')) + '</b></span><span>Oynayan <b>' + sy(t('acan')) + '</b></span><span>Kuran başı <b>' + (ol.length ? pr(ol.reduce((n, x) => n + x.v.tl, 0) / ol.reduce((n, x) => n + x.v.kuran, 0)) : '—') + '</b></span></div>' : '';
      if (!l.length) { $('kmpGovde').innerHTML = '<p class="bos">' + (kmpS.ulke && !kir ? 'Ülke dökümü yükleniyor…' : 'Bu süzgece uyan kampanya yok.') + '</p>'; return; }
      if (kmpS.gor === 'tablo') {
        const bas = [['', 'Kampanya'], ['harcama', 'Harcama'], ['kuran', 'Kuran'], ['oynayan', 'Oynayan'], ['pahali', 'Kuran başı'], ['oynayanPahali', 'Oynayan başı'], ['tik', 'Tıklama']], onS = (k) => kmpS.sira === k || KMP_TERS[k] === kmpS.sira, diz = [0, 1, 2, 3, 4, 5, 6]; if (innerWidth < 700) { const i = bas.findIndex(([k]) => k && onS(k)); if (i > 1) { diz.splice(i, 1); diz.splice(1, 0, i); } }
        $('kmpGovde').innerHTML = '<section class="kart"><div class="kaydir"><table class="tablo"><thead><tr>' + diz.map((i) => { const [k, a] = bas[i], on = onS(k); return '<th>' + (k ? '<button type="button" class="kmp-th' + (on ? ' acik' : '') + '" data-kmpsira="' + k + '">' + a + (on ? (/ucuz/i.test(kmpS.sira) ? ' ↑' : ' ↓') : '') + '</button>' : a) + '</th>'; }).join('') + '</tr></thead><tbody>'
          + l.map(({ c, v, parca }) => { const h = ['<td class="sar"><b>' + esc(c.kanalAd + ' · ' + (parca ? kmpS.ulke : c.yer || 'çok ülke')) + '</b><br><span class="alt">' + esc([c.platform, c.durduruldu ? 'durduruldu' : ''].filter(Boolean).join(' · ')) + '</span></td>', '<td>' + esc(tl(v.tl, 0)) + '</td>', '<td>' + sy(v.kuran) + '</td>', '<td>' + sy(v.acan) + '</td>', '<td>' + pr(v.birim) + '</td>', '<td>' + pr(v.oyn) + '</td>', '<td>' + sy(v.tik) + '</td>']; return '<tr>' + diz.map((i) => h[i]).join('') + '</tr>'; }).join('') + '</tbody></table></div></section>';
        return;
      }
      $('kmpGovde').innerHTML = '<div class="liste-izgara">' + l.map(({ c, v, parca }) => '<div class="kmp-kutu">' + (parca ? '<p class="kmp-parca">' + esc(kmpS.ulke) + ': ' + esc(tl(v.tl, 0)) + ' · ' + sy(v.kuran) + ' kuran · ' + sy(v.acan) + ' oynayan. Kart bütün ülkelerin toplamı.</p>' : '') + kabuk('kmp:' + c.kanal + '|' + c.ad, { ikon: 'megafon' }) + '</div>').join('') + '</div>';
      for (const { c } of l) kartDoldur('kmp:' + c.kanal + '|' + c.ad, no);
    };
    const ulkeler = () => { const e = document.querySelector('[data-kmp="ulke"]'); if (!e) return; const h = new Set(); for (const c of liste) { if (c.yer) h.add(kmpYer(c.yer)); for (const u of (((kir || {})[c.kanal + '|' + c.ad] || {}).ulkeler || [])) if (u.tl > 0.5 || u.kuran > 0) h.add(kmpYer(u.ad)); } if (kmpS.ulke) h.add(kmpS.ulke);
      e.innerHTML = '<option value="">Ülke: hepsi</option>' + [...h].sort((a, b) => a.localeCompare(b, 'tr')).map((a) => '<option' + (a === kmpS.ulke ? ' selected' : '') + '>' + esc(a) + '</option>').join(''); };
    document.querySelectorAll('[data-kmp]').forEach((e) => { e.onchange = () => { kmpS[e.dataset.kmp] = e.value; kaydet(); ciz(); }; });
    document.querySelectorAll('[data-kmpgor]').forEach((b) => { b.onclick = () => { if (b.dataset.kmpgor === 'sil') { kmpS = { ...KMP_BOS, sira: kmpS.sira, gor: kmpS.gor }; document.querySelectorAll('[data-kmp]').forEach((e) => { e.value = kmpS[e.dataset.kmp]; }); } else kmpS.gor = b.dataset.kmpgor; kaydet(); ciz(); }; });
    $('kmpGovde').onclick = (ev) => { const b = ev.target.closest('[data-kmpsira]'); if (!b) return; const k = b.dataset.kmpsira; kmpS.sira = KMP_TERS[k] && kmpS.sira === k ? KMP_TERS[k] : k; const e = document.querySelector('[data-kmp="sira"]'); if (e) e.value = kmpS.sira; kaydet(); ciz(); };
    ulkeler(); ciz();
    kirilimAl(sekme).then((x) => { if (no !== ekranNo) return; kir = x.kampanya; ulkeler(); if (kmpS.ulke) ciz(); }).catch(() => {});
  }

  /* ───────── 21 Ara 2026: Jetfold'a özel — Pul Marketi sekmeleri ve grafik kalitesi (OTA 1.0.46) ───────── */
  async function jfOzelEkran(ic, no) {
    ic.innerHTML = '<div class="ana-icerik"><div class="yukleniyor">Yükleniyor…</div></div>';
    const ar = H.aralik(sekme, bugun());
    let d; try { d = await getir('/api/jfp/jf-ozel', { bas: ar.bas, bit: ar.bit }); } catch (e) { if (no === ekranNo) ic.innerHTML = '<div class="ana-icerik"><p class="bos">' + esc(e.message || 'Okunamadı.') + '</p></div>'; return; }
    if (no !== ekranNo) return;
    const SK = { one: 'Öne çıkan', kap: 'Kaplamalar', pul: 'Pul al' }, SC = { auto: 'Otomatik', high: 'Yüksek', mid: 'Orta', low: 'Düşük' }, LV = ['Düşük', 'Orta', 'Yüksek'];
    const PF = (p) => (p === 'ios' ? 'iPhone' : p === 'android' ? 'Android' : 'Web');
    const kart = (ikon, baslik, govde) => '<section class="kart tam"><div class="kart-bas"><h2>' + ik(ikon) + '<span class="kb">' + esc(baslik) + '</span></h2></div><div class="kart-govde">' + govde + '</div></section>';
    const satirK = (ad, n, alt) => '<div class="satir"><div><div class="ad">' + esc(ad) + '</div>' + (alt ? '<div class="alt">' + esc(alt) + '</div>' : '') + '</div><b style="white-space:nowrap">' + esc(n) + '</b></div>';
    const tablo = (bas, satir) => satir.length ? '<table class="tablo"><tr>' + bas.map((b) => '<th>' + esc(b) + '</th>').join('') + '</tr>' + satir.map((r) => '<tr>' + r.map((x) => '<td>' + esc(String(x)) + '</td>').join('') + '</tr>').join('') + '</table>' : '';
    const sk = ['one', 'kap', 'pul'].map((s) => { const r = (d.sekme || []).find((x) => x.s === s) || { n: 0, k: 0 }; return [SK[s], r.k, r.n]; });
    const skBos = sk.every((r) => !r[2]);
    const secim = ['auto', 'high', 'mid', 'low'].map((s) => { const l = (d.secim || []).filter((x) => x.s === s); const k = l.reduce((a, x) => a + x.k, 0); return [SC[s], k, l.map((x) => PF(x.pf) + ' ' + x.k).join(' · ') || '—']; });
    const oto = (d.oto || []).map((x) => [LV[x.a] || x.a, PF(x.pf), x.k, x.fps == null ? '—' : x.fps + ' kare/sn']);
    const sv = d.surum || { yeni: 0, hepsi: 0 };
    ic.innerHTML = '<div class="ana-icerik">'
      + kart('canta', '1.0.46 güncellemesi', '<p>Bu aralıkta oynayan <b>' + sv.hepsi + '</b> oyuncunun <b>' + sv.yeni + '</b> tanesi yeni Pul Marketi ve grafik kalitesi sürümünde (1.0.46 ve sonrası).</p><p class="not">Ölçüm 21 Aralık 2026’da başladı; öncesi “0” değil, “ölçülmüyordu”.</p>')
      + kart('canta', 'Satın alma tutarları', ((d.tutar || []).length ? d.tutar.map((x) => { const [u, p] = String(x.s || '').split('|'); return '<div class="satir"><div><div class="ad">' + esc(URUN_AD[u] || u) + '</div><div class="alt">' + esc(PF(x.pf) + ' · ' + x.n + ' adet') + '</div></div><b style="white-space:nowrap">' + esc((x.kurus / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + (p || '')) + '</b></div>'; }).join('') : '<p class="bos">Bu aralıkta tutarı ölçülen satış yok.</p>')
        + '<p class="not">Oyuncunun mağazada gördüğü fiyat; vergi ve mağaza payı düşülmemiştir, iade ve deneme alımları ayrılmaz. Kesin tutar mağaza raporundadır. 1.0.77 sürümüyle başladı.</p>')
      + kart('hedef', 'Teklifler', (() => { const T = (ev, s) => (d.teklif || []).find((x) => x.ev === ev && (s === undefined || String(x.s) === s)) || { n: 0, k: 0 };
          const l = [['hosgeldin', 'Hoş geldin paketi'], ['kurtarma', 'Kurtarma paketi'], ['noads', 'Reklamsız oyna']].map(([s, ad]) => [ad, T('offer', s), T('offer_red', s), T('iap_bas', s), T('iap', s)]).filter((r) => r[1].n || r[3].n || r[4].n);
          return l.length ? l.map((r) => satirK(r[0], sayi(r[1].k) + ' kişi gördü', [r[1].n + ' kez gösterildi', r[2].n ? r[2].n + ' kez kapattı' : '', r[3].n + ' kez fiyata bastı', r[4].n + ' kez aldı'].filter(Boolean).join(' · '))).join('') : '<p class="bos">Bu aralıkta teklif gösterilmedi.</p>'; })()
        + '<p class="not">“Kapattı” ve “Reklamsız oyna” penceresinin görülmesi 1.0.77 sürümüyle başladı.</p>')
      + kart('oynat', 'Uçuş hakkı ve pul', (() => { const T = (ev, s) => (d.teklif || []).filter((x) => x.ev === ev && (s === undefined || String(x.s) === s)).reduce((a, x) => ({ n: a.n + x.n, k: Math.max(a.k, x.k) }), { n: 0, k: 0 }), r = (ad, t) => satirK(ad, sayi(t.n) + ' kez', sayi(t.k) + ' kişi');
          return r('Hakkı bitti', T('can_bitti')) + r('Reklam izleyip hak aldı', T('can_al', 'ad')) + r('Pulla doldurdu', T('can_al', 'pul')) + r('Pulu yetmedi', T('pul_eksik')); })())
      + kart('oynat', 'Reklam engelleyici', (() => { const T = (ev, s) => (d.teklif || []).find((x) => x.ev === ev && (s === undefined || String(x.s) === s)) || { n: 0, k: 0 }, a = T('adb_on'), w = T('adb_wall'), t = T('adb_retry', '1'), o = T('adb_off');
          return a.n || w.n ? satirK('Engelleyici bulundu', sayi(a.k) + ' kişi') + satirK('“Engelleyiciyi kapat” penceresi', sayi(w.k) + ' kişi', w.n + ' kez') + satirK('Kapatıp devam eden', sayi(t.k + o.k) + ' kişi') : '<p class="bos">Bu aralıkta engelleyici kullanan görülmedi.</p>'; })()
        + '<p class="not">Yalnız reklamların başladığı bölüme gelmiş oyuncuda denetlenir.</p>')
      + kart('canta', 'Pul Marketi sekmeleri', (skBos ? '<p class="bos">Bu aralıkta sekmelere dokunan olmadı.</p>' : tablo(['Sekme', 'Kişi', 'Dokunma'], sk))
        + '<p class="not">Market “Öne çıkan” sekmesiyle açılır; sayılan, oyuncunun sekmeye kendisinin dokunması. “Pul al”a bakiyedeki “+” ve “Pul al ›” düğmesiyle geçenler de bu satırda.</p>')
      + kart('grafik', 'Grafik kalitesi: oyuncunun seçtiği', (secim.some((r) => r[1]) ? tablo(['Seçim', 'Kişi', 'Platform'], secim) : '<p class="bos">Henüz Ayarlar’dan seçim yapan yok.</p>')
        + '<p class="not">Her oyuncunun bu aralığın sonundaki son seçimi. Hiç dokunmayan oyuncu Otomatik’tedir ve burada sayılmaz.</p>')
      + kart('grafik', 'Otomatik’in kendiliğinden düşürdükleri', (oto.length ? tablo(['İndiği seviye', 'Platform', 'Kişi', 'Ölçülen akıcılık'], oto) : '<p class="bos">Otomatik henüz kimseyi düşürmedi.</p>')
        + '<p class="not">Otomatik, ana ekranda birkaç saniye akıcılığı ölçer; iki saniye üst üste 45 karenin altında Orta’ya, 30’un altında Düşük’e iner. Zayıf telefonlar (2 GB RAM ya da 4 çekirdek ve altı) zaten Orta’da başlar ve burada görünmez.</p>')
      + '</div>';
    seritCiz(); guncelYaz();
  }

  /* ───────── 26 Ara 2026: Jetfold'a özel — yeni oyuncunun ilk 20 bölümdeki yolu (Cem: "insanların analizlerini net alamıyoruz") ───────── */
  async function jfYolEkran(ic, no) {
    ic.innerHTML = '<div class="ana-icerik"><div class="yukleniyor">Yükleniyor…</div></div>';
    const ar = H.aralik(sekme, bugun());
    let d; try { d = await getir('/api/jfp/jf-ozel', { b: 'yol', bas: ar.bas, bit: ar.bit }); } catch (e) { if (no === ekranNo) ic.innerHTML = '<div class="ana-icerik"><p class="bos">' + esc(e.message || 'Okunamadı.') + '</p></div>'; return; }
    if (no !== ekranNo) return;
    const kart = (ikon, baslik, govde) => '<section class="kart tam"><div class="kart-bas"><h2>' + ik(ikon) + '<span class="kb">' + esc(baslik) + '</span></h2></div><div class="kart-govde">' + govde + '</div></section>';
    const tablo = (bas, satir) => '<div style="overflow-x:auto"><table class="tablo"><tr>' + bas.map((b) => '<th>' + esc(b) + '</th>').join('') + '</tr>' + satir.map((r) => '<tr>' + r.map((x) => '<td>' + esc(String(x)) + '</td>').join('') + '</tr>').join('') + '</table></div>';
    const y = (a, b) => (b ? '%' + Math.round((100 * a) / b) : '—'), sn = (s) => (s == null ? '—' : s < 60 ? Math.round(s) + ' sn' : (s / 60).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' dk');
    const t = d.toplam, sat = (ad, n, alt) => '<div class="satir"><div><div class="ad">' + esc(ad) + '</div>' + (alt ? '<div class="alt">' + esc(alt) + '</div>' : '') + '</div><b>' + esc(n) + '</b></div>';
    const PF = { ios: 'iPhone', android: 'Android', web: 'Web' }, grup = (bas, l, ad) => (l.length ? tablo([bas, 'Yeni', '3’ü geçen', '6’yı geçen', '10’u geçen', 'Ertesi gün'], l.map((r) => [ad ? ad(r.ad) : r.ad, r.n, y(r.b3, r.n), y(r.b6, r.n), y(r.b10, r.n), r.ertesiN ? r.ertesi + ' / ' + r.ertesiN : '—'])) : '<p class="bos">Kayıt yok.</p>');
    const son = d.sonKayit ? new Date(d.sonKayit).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '—', geri = d.islenen == null ? null : Math.max(0, d.sonSatir - d.islenen);
    ic.innerHTML = '<div class="ana-icerik">'
      + kart('saat', 'Veri akışı', sat('Oyundan gelen son kayıt', son) + (geri == null ? '' : sat('Panonun öbür ekranlarına işlenmeyi bekleyen', geri > 0 ? geri.toLocaleString('tr-TR') + ' kayıt' : 'yok', geri > 1500 ? 'Birikme var; arkada kendiliğinden işleniyor.' : ''))
        + sat('Bugün gelen kayıt', sayi(d.bugunOlay || 0), 'Günlük sınır ' + sayi(d.gunSinir || 60000) + '. Sınır dolarsa o günün kalanı yazılmaz.') + ((d.bugunOlay || 0) > 0.7 * (d.gunSinir || 60000) ? '<div class="hata-kutu">Günlük kayıt sınırına yaklaşıldı. Sınır yükseltilmezse bugünün rakamları eksik kalır.</div>' : '')
        + (d.acilis ? sat('Oyunu ilk kez açan telefon', sayi(d.acilis.acildi), 'Kimliksiz sayaç, Avrupa hariç, 27 Aralık’ta başladı. Android ' + sayi(d.acilis.android) + ' · iPhone ' + sayi(d.acilis.ios)) : ''))
      + (t.n ? kart('kisi', 'Yeni oyuncu nereye kadar gidiyor', '<div class="orta">' + t.n + ' yeni oyuncu</div>' + sat('3. bölümü geçen', t.b3 + ' · ' + y(t.b3, t.n)) + sat('6. bölümü geçen', t.b6 + ' · ' + y(t.b6, t.n)) + sat('10. bölümü geçen', t.b10 + ' · ' + y(t.b10, t.n)) + sat('20. bölümü geçen', t.b20 + ' · ' + y(t.b20, t.n))
          + sat('Ertesi gün geri gelen', t.ertesiN ? t.ertesi + ' / ' + t.ertesiN + ' · ' + y(t.ertesi, t.ertesiN) : '—', 'Bugün gelenler hesaba katılmaz; dün gelenlerin günü daha bitmedi.') + sat('İlk gün sayfada geçen süre', sn(t.sure), 'Ortadaki oyuncu.') + sat('Hiç bölüme başlamayan', d.oynamadi)
          + '<p class="not">Yalnız oyunu açıp ölçümü bize ulaşanlar. Mağazadan yükleyip hiç açmayanlar ile ölçüme izin vermeyen Avrupa ülkeleri burada yok. Mağaza denetim cihazları sayılmaz' + (d.denetim ? ' (bu aralıkta ' + d.denetim + ')' : '') + ': ABD’den, iPhone ya da Android 11 ile gelip hiç bölüm geçmeyenler. iPhone’da ve Avrupa’da izin sorusu 3. bölümden sonra gelir: daha önce bırakan ya da izin vermeyen burada görünmez, o yüzden bu iki grubun oranları olduğundan iyi görünür.</p>')
        + kart('katman', 'Bölüm bölüm', tablo(['Bölüm', 'Giren', 'Geçen', 'Burada bıraktı', 'Yanlış dokunan', 'Canı biten', 'İpucu', 'Süre'], d.bolum.filter((b) => b.girdi).map((b) => [b.lv, b.girdi, y(b.gecti, b.girdi), b.kaldi + ' · ' + y(b.kaldi, b.girdi), y(b.yanlisKisi, b.girdi), b.kaybetti, b.ipucu, sn(b.sn)]))
          + '<p class="not">“Burada bıraktı”: şimdiye kadar başladığı en ileri bölüm bu ve onu geçmedi. Bugün gelenler oynamaya devam edebilir, o yüzden bugünün rakamı yüksek görünür. Yeni oyuncu daha kolay açılan ilk bölümleri de oynuyor olabilir; bölüm numarası aynıdır.</p>')
        + kart('dunya', 'Ülke ülke', grup('Ülke', d.ulke, (u) => (u === '?' ? 'Bilinmiyor' : ulkeAd(u)))) + kart('telefon', 'iPhone ve Android', grup('Platform', d.platform, (p) => PF[p] || p))
        + kart('gecmis', 'İlk açtığı sürüm', grup('Sürüm', d.surum) + '<p class="not">Kişi sayısı az olan satırlarda yüzdeye bakıp karar verme.</p>') + kart('takvim', 'Geldiği gün', grup('Gün', d.gunler, gunAy))
        : kart('kisi', 'Yeni oyuncu nereye kadar gidiyor', '<p class="bos">Bu aralıkta yeni oyuncu yok.</p>'))
      + '</div>';
    seritCiz(); guncelYaz();
  }
  async function kampanyaEkran(ic, no) {
    ic.innerHTML = '<div class="ana-icerik">' + kabuk('kurulumMaliyet', K.kurulumMaliyet, 'tam') + '</div><p style="margin:-4px 2px 14px">' + git('#getiri', 'Reklamdan gelen oyuncular ne getirdi') + '</p><div id="kmpListe"><div class="yukleniyor">Yükleniyor…</div></div>';
    kartDoldur('kurulumMaliyet', no); seritCiz(); guncelYaz();
    try {
      const d = await veriAl(sekme); if (no !== ekranNo) return;
      const k = d.kampanya, l = k.liste;
      const tkK = (d.para.gider.kanallar || []).find((x) => x.id === 'tiktok'), tikTl = tkK ? (Number(tkK.tl) || 0) - k.liste.reduce((a, c) => a + (c.kanal === 'tiktok' ? Number(c.tl) || 0 : 0), 0) : 0;
      $('kmpListe').innerHTML = (gadsHata ? '<div class="hata-kutu">Google Ads bağlantısı çalışmıyor (' + esc(gadsHata) + '). Google kuran sayısı eksik olabilir.</div>' : '') + kmpSuzgecHtml() + '<div class="liste-bas"><h2 id="kmpBaslik"></h2></div><div id="kmpOzet"></div>'
        + '<p style="font-weight:700;margin:6px 2px 10px">Kurulum başına hedef en fazla ' + esc(tl(k.hedefTl)) + '.</p><div style="display:flex;gap:10px;margin:0 2px 16px">' + (k.sayac.iyi ? '<span class="rozet iyi">' + k.sayac.iyi + ' iyi</span>' : '') + (k.sayac.pahali ? '<span class="rozet kotu">' + k.sayac.pahali + ' pahalı</span>' : '') + (k.sayac.az ? '<span class="rozet gri">' + k.sayac.az + ' yorum için az</span>' : '') + (k.sayac.tiklama ? '<span class="rozet gri">' + k.sayac.tiklama + ' tıklama</span>' : '') + (k.sayac.sifir ? '<span class="rozet kotu">' + k.sayac.sifir + ' kurulum yok</span>' : '') + (k.sayac.olcmez ? '<span class="rozet gri">' + k.sayac.olcmez + ' ölçülemiyor</span>' : '') + '</div>'
        + '<div id="kmpGovde"></div>'
        + (tikTl > 1 ? '<p class="not">Kapanan TikTok tıklama kampanyaları listede yok, harcaması toplam gidere dahil: ' + esc(tl(tikTl, 0)) + '.</p>' : '')
        + (d.para.gider.haric.length ? '<p class="not">Sayılmayan kampanyalar (adı "Jetfold" ya da "JF" ile başlamıyor): ' + esc(d.para.gider.haric.map((x) => x.kanalAd + ' · ' + x.ad + ' ' + tl(x.tl, 0)).join('; ')) + '.</p>' : '')
        + '<p class="not"><b>Kuran:</b> oyunu telefonuna yükleyen (her reklam platformunun kendi sayısı; birkaç saat geç gelebilir, o zaman “en az” yazar). <b>Oynayan:</b> oyunu açıp Kabul’e basan, yani oyuna giren (bizim oyuncu kaydımız; Google’da GA4 daha çok saydıysa o). Oynayan 16.12’den önce ölçülmüyordu, 16.12 de eksik. TikTok’un oynayanı Google Play bilgisinden eşleme. iPhone’da Google yalnız ilk açılışı sayar, kuran ve oynayan aynı çıkar; Meta ve TikTok’ta iPhone oynayanı kampanyaya bağlanamaz (Apple kuralı). İyi: kuran başı fiyat hedefin altında; 10’dan az kurulumla yorum yapılmaz.</p>';
      kmpKur(d, no);
    } catch (e) { if (e instanceof YetkiHata) return girisGoster('Anahtar geçersiz.'); $('kmpListe').innerHTML = '<div class="hata-kutu">Veri alınamadı: ' + esc(e.message) + '</div>'; }
  }
  let gadsHata = '';

  /* ───────── canlı şerit ───────── */
  async function canliAl() { try { canli = await getir('/api/jfp/pano-ekran', { parca: 'canli' }); } catch (e) { if (e instanceof YetkiHata) girisGoster('Anahtar geçersiz.'); } return canli; }
  async function bugunAl() { try { bugunVeri = await veriAl({ tur: 'bugun' }); } catch (e) { bugunVeri = null; } return bugunVeri; }
  async function seritCiz(tekOyuncu) {
    const ro = rota(), e = EKRANLAR[ro.ad], y = $('seritYazi'); if (!y) return;
    const bag = (h, t) => { $('seritBag').innerHTML = '<a class="bag" href="' + h + '">' + esc(t) + ik('sag', 'k') + '</a>'; };
    const c = canli || await canliAl(); if (!$('seritYazi')) return;
    const kisi = c ? c.simdiOyunda : null, sar = H.aralik(sekme, bugun()), bugunMu = bugunSecili(sar);
    // EK 4: "şu an oynuyor" yalnız BUGÜN seçiliyken; başka gün / aralıkta şerit o dönemin yeni oyuncusunu yazar (kartla aynı sayı)
    const nokta = document.querySelector('#serit .nokta'); if (nokta) nokta.style.display = bugunMu || e.serit === 'tekOyuncu' ? '' : 'none';
    if (!bugunMu && ['oyuncu', 'oyuncuOzet', 'cihaz', 'bolum'].includes(e.serit)) {
      if ($('seritHarf')) $('seritHarf').innerHTML = ''; y.textContent = '…';
      const tp = c && c.toplamKayitli && c.toplamKayitli.toplam !== null && c.toplamKayitli.toplam !== undefined ? ' · toplam ' + sayi(c.toplamKayitli.toplam) + ' oyuncu' : '';
      if ($('seritEk')) $('seritEk').textContent = '';
      bag(e.serit === 'oyuncu' ? '#oyuncular' : e.serit === 'oyuncuOzet' ? '#oyuncu-ozeti' : '#oyuncular', e.serit === 'oyuncuOzet' ? 'Oyuncu özeti' : 'Oyuncu listesi');
      try { const d = await veriAl(sekme); if (!$('seritYazi')) return; const et = donemEt(sar); y.textContent = (et.endsWith(':') ? et.slice(0, -1) + ':' : et.charAt(0).toLocaleUpperCase('tr') + et.slice(1)) + ' ' + sayi(d.oyuncu.yeni.toplam) + ' oyuncu kaydoldu' + tp + '.'; }
      catch (er) { y.textContent = 'Yeni oyuncu bilgisi alınamadı'; }
      return;
    }
    const oyn = () => (kisi === null ? 'Canlı bilgi alınamadı' : kisi ? 'Şu an ' + sayi(kisi) + ' kişi oynuyor' : 'Şu an oynayan yok');
    if (c && $('seritHarf')) $('seritHarf').innerHTML = c.harfler.map((h) => '<span style="background:' + renk(h) + '">' + esc(h) + '</span>').join('') + (c.simdiOyunda > 3 ? '<span style="background:#ECEAF4;color:var(--ikinci)">+' + (c.simdiOyunda - 3) + '</span>' : '');
    const toplamYazi = c && c.toplamKayitli && c.toplamKayitli.toplam !== null && c.toplamKayitli.toplam !== undefined ? ' · toplam ' + sayi(c.toplamKayitli.toplam) + ' oyuncu' : '';
    if (c && $('seritEk') && e.serit === 'oyuncu') $('seritEk').textContent = 'Bugün ' + sayi(c.bugunYeni ?? (c.toplamKayitli ? c.toplamKayitli.bugun : 0)) + ' oyuncu kaydoldu' + toplamYazi + '.';
    else if (c && $('seritEk') && e.serit === 'oyuncuOzet' && toplamYazi) $('seritEk').textContent = 'Toplam ' + sayi(c.toplamKayitli.toplam) + ' oyuncu.';
    if (e.serit === 'oyuncu') { y.textContent = oyn(); bag(ro.ad === 'genel' ? '#oyuncular' : '#oyuncular', ro.ad === 'genel' ? (innerWidth >= 1100 ? 'Canlı oyuncu listesi' : 'Oyuncu listesi') : 'Oyuncu listesi'); }
    else if (e.serit === 'oyuncuOzet') { y.textContent = oyn(); bag('#oyuncu-ozeti', 'Oyuncu özeti'); }
    else if (e.serit === 'cihaz') { y.textContent = kisi ? 'Şu an ' + [c.platform.android ? c.platform.android + ' Android' : '', c.platform.ios ? c.platform.ios + ' iPhone' : '', c.platform.web ? c.platform.web + ' web' : '', c.platform.bilinmiyor ? c.platform.bilinmiyor + ' bilinmeyen cihaz' : ''].filter(Boolean).join(', ') : oyn(); bag('#oyuncular', 'Oyuncular'); }
    else if (e.serit === 'bolum') {
      y.textContent = oyn(); bag('#oyuncular', 'Oyuncular');
      try { const d = await veriAl(sekme), b = d.bolum.enCokKayip; if (b && c && $('seritYazi')) { const n = c.bolum[b.bolum] || 0; y.textContent = 'Şu an ' + sayi(n) + ' kişi ' + b.bolum + '. bölümde'; } } catch (er) { /* sade şerit kalır */ }
    } else if (e.serit === 'tekOyuncu') { y.textContent = tekOyuncu || '…'; bag('#oyuncular', 'Oyuncu listesi'); }
    else {
      y.textContent = oyn();
      const b = await bugunAl(); if (!b || !$('seritYazi')) return;
      if (e.serit === 'harcama') { y.textContent = b.para.gider.deger === null ? 'Bugünün harcama raporu henüz yok' : 'Bugün şu ana kadar ' + tl(b.para.gider.deger, 0) + ' harcandı'; bag('#genel', 'Özet'); }
      else if (e.serit === 'reklam') { y.textContent = 'Bugün oyunda ' + sayi(b.reklam.cur.toplam) + ' reklam gösterildi'; bag('#gelir', 'Gelir özeti'); }
      else if (e.serit === 'satin') { y.textContent = b.satin.magaza.adet ? 'Bugün ' + sayi(b.satin.magaza.adet) + ' satış' : 'Bugün henüz satış yok'; bag('#gelir', 'Gelir özeti'); }
    }
  }

  /* ───────── oyuncular ───────── */
  const oyListe = { canli: null, kayit: null, ara: null, araYazi: '', canliAcik: 60, kayitAcik: 3, suzgec: { ulke: '', platform: '', sira: 'son', geri: false, reklamsiz: false, satin: false, surum: '', odullu: '' }, tumSuzgec: false,
    gorunum: depoOku('ks.pano.oyGorunum') === 'liste' ? 'liste' : 'kart', tablo: null, tabloAralik: '', tabloAcik: 50, sirali: 12, sut: 'son', yon: -1 };      // PANO LİSTE 1
  // CANLI AN 1: şu an oyunda olanlar (5 sn'de bir); k → { an, yer, bolum, kesin }. Henüz gelmediyse sunucunun kart bilgisi
  let anlar = null, anCanli = { n: 0, kesin: 0 };
  /* PANO TAKİP 1 (19.12, Onur): yıldıza basınca oyuncu takibe alınır; liste sunucuda (telefon + bilgisayar aynı) */
  const takip = { set: new Set(), veri: null, yuk: null, ac: false };
  const takipBtn = (k) => { const v = takip.set.has(k.k); return '<button type="button" class="takip" data-takip="' + esc(k.k) + '" aria-pressed="' + v + '" aria-label="' + (v ? 'Takibi bırak' : 'Takip et') + '" title="' + (v ? 'Takibi bırak' : 'Takip et') + '">' + (v ? '★' : '☆') + '</button>'; };
  function takipAl() { if (ONIZLEME) return Promise.resolve(); return takip.yuk || (takip.yuk = getir('/api/jfp/pano-ekran', { parca: 'oyuncular', liste: 'takip' }).then((v) => { takip.veri = v; takip.set = new Set(v.kartlar.map((k) => k.k)); takipCiz(); }, () => {}).finally(() => { takip.yuk = null; })); }
  function takipCiz() {
    for (const b of document.querySelectorAll('[data-takip]')) { const v = takip.set.has(b.dataset.takip); b.textContent = v ? '★' : '☆'; b.setAttribute('aria-pressed', String(v)); b.title = v ? 'Takibi bırak' : 'Takip et'; b.setAttribute('aria-label', b.title); }
    if (oyuncularCiz && rota().ad === 'oyuncular') oyuncularCiz(); const o = document.querySelector('[data-kart="takip"] .kart-govde'); if (o) o.innerHTML = takipOzet();
  }
  async function takipDegis(b) {
    const k = b.dataset.takip, ac = !takip.set.has(k); if (ac) takip.set.add(k); else takip.set.delete(k); takipCiz();
    try { await getir('/api/jfp/pano-takip', { k, ac: ac ? '1' : '0' }, { post: true }); if (takip.yuk) await takip.yuk; await takipAl(); } catch (e) { if (ac) takip.set.delete(k); else takip.set.add(k); takipCiz(); alertYaz('Takip kaydedilemedi: ' + e.message); }
  }
  function alertYaz(m) { const d = document.createElement('div'); d.className = 'hata-kutu takip-hata'; d.textContent = m; document.body.append(d); setTimeout(() => d.remove(), 4000); }
  const takipListe = () => (takip.veri ? takip.veri.kartlar.filter((k) => takip.set.has(k.k)) : []);
  function takipOzet() {
    const l = takipListe().sort((a, b) => sonAn(b) - sonAn(a)); if (!takip.veri) return '<div class="yukleniyor">Yükleniyor…</div>';
    return (l.length ? l.slice(0, 8).map((k) => '<div class="satir" data-oyac="' + esc(k.k) + '" style="cursor:pointer"><div><div class="ad">' + esc(k.ad || 'Adsız') + (k.kod ? ' <small class="soluk">#' + esc(k.kod) + '</small>' : '') + '</div><div class="alt">' + esc(oyunda(k) ? neredeYaz(k) : sonYaz(k) ? 'Son ' + sonYaz(k) : '') + (k.altin === null || k.altin === undefined ? '' : ' · ' + esc(sayi(k.altin)) + ' altın') + '</div></div><b>Bölüm ' + esc(sayi(k.bolum || 0)) + '</b></div>').join('') : '<p class="bos">Henüz kimseyi takip etmiyorsun. Oyuncu kartındaki ☆ işaretine bas.</p>') + '<p style="margin:12px 0 0">' + git('#takip', 'Takip ettiklerimi aç') + '</p>';
  }
  const oyunda = (k) => (anlar ? anlar.has(k.k) : k.simdi !== undefined ? k.simdi : k.dakikaOnce !== null && k.dakikaOnce <= 10);
  const neredeYaz = (k) => { const a = anlar && anlar.get(k.k); return !a || !a.kesin ? 'Şu an oyunda' : a.yer === 'oyun' && a.bolum ? 'Şu an ' + a.bolum + '. bölümde' : NEREDE[a.yer] ? 'Şu an ' + NEREDE[a.yer] : 'Şu an ana ekranda'; };
  const NEREDE = { magaza: 'mağazada', gunluk: 'günlük ödüllerde', dunya: 'dünyalar haritasında', siralama: 'sıralamada', turnuva: 'turnuvada', gorunum: 'görünümlerde', cark: 'şans çarkında', kumbara: 'kumbarada', sezon: 'sezon kartında', yildiz: 'yıldız yolunda', profil: 'profilinde', ayar: 'ayarlarda', kazandi: 'kazanma ekranında', sonuc: 'bölüm sonunda', reklam: 'reklam izliyor' };
  // canlı paket rozeti (PANO GETİRİ DÜZELT 3 EK): son oynadığı paket = şu anki canlı paket → yeşil "son güncelleme", değilse gri "eski paket: X"
  // PANO PAKET ETİKET 2: etiket = oyunun gönderdiği en yeni paket (reklam paketi ya da oynama kaydı); yanında o paketin günü
  // SADE SÜRÜM 1: kartta yalnız "Güncel sürüm / 1 eski sürüm / 2 eski sürüm"; iç ad (13SURUM..) ve gün yalnız üstüne gelince görünür
  const surumSade = (etiket, durum, geri) => !etiket ? '' : durum === 'guncel' ? 'Güncel sürüm' : durum === 'eski' ? (geri > 10 ? 'Çok eski sürüm' : geri > 0 ? geri + ' eski sürüm' : 'Eski sürüm') : 'Sürüm bilinmiyor';
  function paketRozet(etiket, durum, kucuk, gun, geri) {
    if (!etiket) return '';
    return '<span class="rozet ' + (durum === 'guncel' ? 'iyi' : 'gri') + '"' + (kucuk ? ' style="padding:2px 8px;font-size:12px;margin-left:6px"' : ' style="margin-left:8px"') + ' title="' + esc(etiket + (gun ? ' · son görüldüğü gün ' + gunAy(gun) : '')) + '">' + esc(surumSade(etiket, durum, geri)) + '</span>';
  }
  function oyuncuKart(k, kid) {
    const r = kartTarih.get(kid) || sekme, ar = H.aralik(r, bugun()), x = H.kartDonem(k, ar), canliMi = oyunda(k);
    const o = x.onceki, f = o ? x.gecti - o.gecti : null;
    const kars = !o ? (x.oncekiNeden === 'veri' ? oncekiDe(ar) + ' oynama kaydı yok.' : oncekiDe(ar) + ' kayıtlı değildi.') : f === 0 ? oncekiE(ar) + ' göre aynı sayıda bölüm.' : oncekiE(ar) + ' göre ' + Math.abs(f) + ' bölüm ' + (f > 0 ? 'fazla' : 'az');
    return '<section class="kart oy-k" data-oy="' + esc(kid) + '" data-oyac="' + esc(k.k) + '" tabindex="0" role="link" aria-label="' + esc((k.ad || 'Adsız') + ' ayrıntısı') + '"><div class="oy-bas"><span class="avatar" style="background:' + renk(k.k) + '">' + esc(harf(k.ad)) + '</span><div style="flex:1;min-width:0"><div class="oy-ad">' + esc(k.ad || 'Adsız') + '</div><div class="oy-alt">' + (k.kod ? '#' + esc(k.kod) : '') + (k.ulke ? ' · ' + esc(k.ulke === 'US' ? 'ABD' : ulkeAd(k.ulke)) : '') + '</div></div>' + takipBtn(k)
      + '<button type="button" class="cip' + (kartTarih.get(kid) ? ' farkli' : '') + '" data-cip="' + esc(kid) + '">' + ik('takvim', 'k') + '<span>' + esc(H.etiket(r)) + '</span>' + ik('asagi', 'k') + '</button></div>'
      + '<div class="oy-cihaz"><span class="oy-tel">' + ik('telefon', 'k') + '<b>' + esc(k.telefon || AD_PLATFORM[k.platform] || 'Cihaz bilinmiyor') + '</b>' + paketRozet(k.paketEtiket, k.paket, true, k.paketGun, k.paketGeri) + '</span><b class="oy-blm">' + (k.bitti ? 'Bitirdi' : 'Bölüm ' + esc(k.bolum)) + '</b></div>'
      + '<div class="sayilar bes">' + [['Geçti', sayi(x.gecti)], ['Reklam', sayi(x.reklam)], ['Ödüllü', sayi(x.odullu)], ['Satış', sayi(x.satin || 0)], ['Pul', k.altin === null || k.altin === undefined ? '–' : sayi(k.altin)]].map((c) => '<div><div class="et">' + c[0] + '</div><div class="d">' + esc(c[1]) + '</div></div>').join('') + '</div>'
      + '<div class="oy-alt-satir">' + (canliMi ? '<span class="simdi"><span class="nokta canli"></span>' + esc(neredeYaz(k)) + '</span>' : '<span>' + (sonYaz(k) ? 'Son ' + esc(sonYaz(k)) : '') + '</span>')
      + (f ? '<span class="' + (f > 0 ? 'iyi' : 'kotu') + '" title="' + esc(kars) + '">' + (f > 0 ? '+' : '−') + Math.abs(f) + ' bölüm</span>' : '') + (x.kazancTl > 0 ? '<span class="kar" title="Seçili aralıkta tahmini reklam geliri + satın alma">' + esc(tl2(x.kazancTl)) + '</span>' : '')
      + '<span class="oy-gun">' + (k.kayitGunu === bugun() ? 'İlk günü' : k.kayitGunu ? 'Kayıt ' + gunAy(k.kayitGunu) : '') + (k.geriDondu ? ' · geri döndü' : '') + '</span></div></section>';
  }
  function suz(l, ar) {
    const s = oyListe.suzgec;
    let o = l.filter((k) => (!s.ulke || k.ulke === s.ulke) && (!s.platform || k.platform === s.platform) && (!s.surum || k.magaza === s.surum) && (!s.geri || k.geriDondu === true));
    if (s.reklamsiz) o = o.filter((k) => H.kartDonem(k, ar).reklam === 0);
    if (s.satin) o = o.filter((k) => H.kartDonem(k, ar).satin > 0);
    if (s.odullu === 'var') o = o.filter((k) => H.kartDonem(k, ar).odullu > 0); else if (s.odullu === 'yok') o = o.filter((k) => H.kartDonem(k, ar).odullu === 0);
    const d = new Map(o.map((k) => [k, H.kartDonem(k, ar)])), alan = { reklam: 'reklam', kazanc: 'kazancTl', odullu: 'odullu', odulsuz: 'odulsuz' }[s.sira];
    const son = (k) => k.sonZaman || (k.sonGun ? Date.parse(k.sonGun) : 0);
    if (s.sira === 'bolum') o.sort((a, b) => (b.bolum || 0) - (a.bolum || 0));
    else if (s.sira === 'altinCok') o.sort((a, b) => (b.altin ?? -1) - (a.altin ?? -1));
    else if (s.sira === 'altinAz') o.sort((a, b) => (a.altin ?? 9e15) - (b.altin ?? 9e15));
    else if (s.sira === 'kayit') o.sort((a, b) => (b.kayit || 0) - (a.kayit || 0));
    else if (s.sira === 'gecti') o.sort((a, b) => H.kartDonem(b, ar).gecti - H.kartDonem(a, ar).gecti);
    else if (alan) o.sort((a, b) => d.get(b)[alan] - d.get(a)[alan] || son(b) - son(a));      // PANO GETİRİ DÜZELT 3 EK 2: seçili aralıkta
    else o.sort((a, b) => son(b) - son(a));
    return o;
  }
  /* ── PANO LİSTE 1: liste görünümü (sütun başlığına basınca sıralanır) ── */
  const sonYaz = (k) => (k.sonZaman ? (H.gunTr(Number(k.sonZaman)) === bugun() ? '' : gunAy(H.gunTr(Number(k.sonZaman))) + ' ') + saatYaz(k.sonZaman) : k.sonGun ? gunAy(k.sonGun) : '');      // gün yazılmazsa dünkü 22.08 bugün sanılıyordu
  const sonAn = (k) => (oyunda(k) ? 9e15 : k.sonZaman || (k.sonGun ? Date.parse(k.sonGun) : 0));
  const SUTUN = [      // [anahtar, başlık, değer(k, x), yazı(k, x), metin mi]
    ['ad', 'Oyuncu', (k) => String(k.ad || '').toLocaleLowerCase('tr'), null, true],
    ['son', 'Son görülme', (k) => sonAn(k), (k) => (oyunda(k) ? '<span class="simdi-k"><span class="nokta canli"></span>' + esc(neredeYaz(k).replace('Şu an ', '')) + '</span>' : esc(sonYaz(k) || '–'))],
    ['bolum', 'Bölüm', (k) => k.bolum || 0, (k) => (k.bitti ? 'Bitirdi' : esc(sayi(k.bolum || 0)))],
    ['gecti', 'Geçtiği', (k, x) => x.gecti, (k, x) => esc(sayi(x.gecti)), false, 1],
    ['deneme', 'Deneme', (k, x) => x.deneme, (k, x) => esc(sayi(x.deneme)), false, 1],
    ['reklam', 'Reklam', (k, x) => x.reklam, (k, x) => esc(sayi(x.reklam)), false, 1],
    ['odullu', 'Ödüllü', (k, x) => x.odullu, (k, x) => esc(sayi(x.odullu)), false, 1],
    ['gecis', 'Geçiş', (k, x) => x.gecis, (k, x) => esc(sayi(x.gecis)), false, 1],
    ['satin', 'Satın alma', (k, x) => x.satin, (k, x) => esc(sayi(x.satin)), false, 1],
    ['kazanc', 'Kazanç', (k, x) => x.kazancTl, (k, x) => (x.kazancTl > 0 ? esc(tl2(x.kazancTl)) : '–'), false, 2],
    ['altin', 'Pul', (k) => (k.altin === null || k.altin === undefined ? -1 : k.altin), (k) => (k.altin === null || k.altin === undefined ? '–' : esc(sayi(k.altin)))],
    ['ulke', 'Ülke', (k) => (k.ulke ? ulkeAd(k.ulke) : ''), (k) => esc(k.ulke ? ulkeAd(k.ulke) : '–'), true],
    ['cihaz', 'Cihaz', (k) => AD_PLATFORM[k.platform] || '', (k) => esc(AD_PLATFORM[k.platform] || '–') + (k.telefon ? '<div class="alt">' + esc(k.telefon) + '</div>' : ''), true],
    ['surum', 'Sürüm', (k) => (k.magaza || '') + ' ' + (k.paketEtiket || ''), (k) => k.paketEtiket ? '<span' + (k.paket === 'guncel' ? ' class="iyi"' : '') + ' title="' + esc([k.magaza, k.paketEtiket].filter(Boolean).join(' · ')) + '">' + esc(surumSade(k.paketEtiket, k.paket, k.paketGeri)) + '</span>' : '–', true],
    ['kayit', 'Kayıt', (k) => k.kayit || 0, (k) => (k.kayitGunu ? esc(gunAy(k.kayitGunu)) : '–')]
  ];
  /* ALTIN 1: "altına ihtiyaç duyuyorlar mı?" özeti. 180 = en ucuz güç (Üçlü atış), 240 = Bomba. */
  function altinOzet(l) {
    const a = l.map((k) => k.altin).filter((x) => x !== null && x !== undefined).sort((x, y) => x - y); if (a.length < 2) return '';
    const az = a.filter((x) => x < 60).length;
    return '<p class="not altin-ozet" style="margin:0 2px 10px"><b>Pul:</b> tam ortadaki oyuncuda ' + esc(sayi(a[Math.floor(a.length / 2)])) + ' pul var. İpucu (60 pul) alamayacak oyuncu: <b>' + esc(sayi(az)) + '</b> / ' + esc(sayi(a.length)) + ' (' + esc(yuzde(100 * az / a.length)) + ').</p>';
  }
  function listeHtml(l, ar) {
    const c = SUTUN.find((s) => s[0] === oyListe.sut) || SUTUN[1], d = new Map(l.map((k) => [k, H.kartDonem(k, ar)])), y = oyListe.yon;
    const s = l.slice().sort((a, b) => { const p = c[2](a, d.get(a)), q = c[2](b, d.get(b)); return (c[4] ? (!p - !q) || y * String(p).localeCompare(String(q), 'tr') : y * (p - q)) || sonAn(b) - sonAn(a); });
    const goster = s.slice(0, oyListe.tabloAcik);
    return altinOzet(l) + '<div class="oy-tablo" id="oyTablo"><table><thead><tr>' + SUTUN.map((x) => '<th' + (x[0] === c[0] ? ' aria-sort="' + (y < 0 ? 'descending' : 'ascending') + '"' : '') + (x[4] ? ' class="m"' : '') + '><button type="button" data-sut="' + x[0] + '">' + x[1] + '<i>' + (x[0] === c[0] ? (y < 0 ? '▼' : '▲') : '') + '</i></button></th>').join('') + '</tr></thead><tbody>'
      + '<tr class="toplam"><td class="m">Toplam ' + esc(sayi(l.length)) + ' oyuncu</td>' + SUTUN.slice(1).map((x) => '<td>' + (x[5] ? esc((x[5] === 2 ? tl2 : sayi)(l.reduce((t, k) => t + x[2](k, d.get(k)), 0))) : '') + '</td>').join('') + '</tr>'
      + goster.map((k) => '<tr data-oyac="' + esc(k.k) + '" tabindex="0">' + SUTUN.map((x) => (x[0] === 'ad' ? '<td class="m">' + takipBtn(k) + '<b>' + esc(k.ad || 'Adsız') + '</b>' + (k.kod ? '<small>#' + esc(k.kod) + '</small>' : '') + '</td>' : '<td' + (x[4] ? ' class="m"' : '') + '>' + x[3](k, d.get(k)) + '</td>')).join('') + '</tr>').join('') + '</tbody></table></div>'
      + (s.length > goster.length ? '<button type="button" class="genis-dugme" id="tabloDaha">100 oyuncu daha göster (' + esc(sayi(s.length - goster.length)) + ' kaldı)' + ik('asagi', 'k') + '</button>' : '');
  }
  const aralikSorgu = (ar) => (sekme.tur === 'ozel' ? { bas: ar.bas, bit: ar.bit } : { aralik: sekme.tur });
  async function tabloAl(ar) { const a = JSON.stringify(aralikSorgu(ar)) + ar.bit; const t = await getir('/api/jfp/pano-ekran', { parca: 'oyuncular', liste: 'tablo', ...aralikSorgu(ar) }); oyListe.tablo = t; oyListe.tabloAralik = a; }
  const suzgecVar = () => { const s = oyListe.suzgec; return !!(s.ulke || s.platform || s.surum || s.odullu || s.geri || s.reklamsiz || s.satin); };
  const tabloGerek = () => oyListe.gorunum === 'liste' || oyListe.suzgec.sira !== 'son' || suzgecVar();      // PANO KAPANIS 1 (P18): süzgeç ekrandaki birkaç karta değil, aralıktaki bütün oyunculara uygulanır
  // 5 sn'de bir: yalnız Oyuncular açıkken ve sayfa görünürken
  function canliKoy(c) { const e = oyListe.canli; if (e && anlar && c) { const v = new Set(c.kartlar.map((k) => k.k)); c.kartlar = [...e.kartlar.filter((k) => anlar.has(k.k) && !v.has(k.k)), ...c.kartlar]; } oyListe.canli = c; }      // saklanan (en çok 25 sn eski) liste, ekrandaki yeni kartı silmesin
  let anSuruyor = false, tabloZaman = 0;
  async function anTazele() {
    if (ONIZLEME || anSuruyor || document.hidden || rota().ad !== 'oyuncular' || !oyuncularCiz) return; anSuruyor = true;
    try {
      const v = await getir('/api/jfp/pano-ekran', { parca: 'an' }), m = new Map(v.liste.map((x) => [x.k, x]));
      const iz = (q) => (q ? [...q.values()].map((x) => x.k + x.yer + (x.kesin ? x.bolum : '')).sort().join() : null), degisti = iz(m) !== iz(anlar);
      const bilinen = new Set(oyListe.canli ? oyListe.canli.kartlar.map((k) => k.k) : []);
      let yeniKart = false; const eksik = v.liste.filter((x) => !bilinen.has(x.k));
      // SAYI = KART: kart listesi sunucuda 25 sn saklanır; yeni gelenin kartı tek tek ve hemen alınır, sayı kartlarla AYNI anda çizilir
      if (eksik.length) { yeniKart = true; try {
        if (oyListe.canli && eksik.length <= 8) { const g = (await Promise.all(eksik.map((x) => getir('/api/jfp/pano-ekran', { parca: 'oyuncular', liste: 'tek', k: x.k }).catch(() => null)))).flatMap((r) => (r && r.kartlar) || []); oyListe.canli.kartlar = [...g, ...oyListe.canli.kartlar.filter((k) => !g.some((y) => y.k === k.k))]; }
        else canliKoy(await getir('/api/jfp/pano-ekran', { parca: 'oyuncular', liste: 'canli' })); } catch (e) { /* sonraki turda */ } }
      anlar = m; anCanli = { n: v.simdiOyunda, kesin: v.kesin }; if (canli) canli.simdiOyunda = v.simdiOyunda;
      if (tabloGerek() && Date.now() - tabloZaman > 30000 && bugunSecili(H.aralik(sekme, bugun()))) { tabloZaman = Date.now(); await tabloAl(H.aralik(sekme, bugun())).catch(() => {}); }
      if ((degisti || yeniKart) && rota().ad === 'oyuncular' && oyuncularCiz) { oyuncularCiz(); seritCiz(); }
    } catch (e) { /* sonraki turda */ } finally { anSuruyor = false; }
  }
  async function oyuncularEkran(ic, no) {
    aktifVarsayilan();
    const ar = H.aralik(sekme, bugun()), s = oyListe.suzgec;
    ic.innerHTML = '<label class="ara-kutu">' + ik('ara') + '<input id="araYazi" type="search" placeholder="Oyuncu adı veya numarası ara" value="' + esc(oyListe.araYazi) + '" autocomplete="off"></label>'
      + '<div class="suzgec"><select id="sUlke" aria-label="Ülke"><option value="">Ülke</option></select><select id="sPlatform" aria-label="Platform"><option value="">Platform</option><option value="android">Android</option><option value="ios">iPhone</option><option value="web">Web</option></select><select id="sSira" aria-label="Sıralama"><option value="son">Sırala</option><option value="gecti">Geçtiği bölüm</option><option value="bolum">En ileri bölüm</option><option value="kayit">Son kayıt</option><option value="reklam">İzlediği reklam (çoktan aza)</option><option value="kazanc">Kazanç (reklam + satın alma)</option><option value="altinCok">Pulu en çok olan</option><option value="altinAz">Pulu en az olan</option><option value="odullu">Ödüllü reklam</option><option value="odulsuz">Ödülsüz reklam (geçiş + banner)</option></select><select id="sOdullu" aria-label="Ödüllü reklam"><option value="">Ödüllü: hepsi</option><option value="var">Ödüllü izleyenler</option><option value="yok">Hiç ödüllü izlemeyenler</option></select></div>'
      + '<div class="suzgec"><label><input type="checkbox" id="sGeri"' + (s.geri ? ' checked' : '') + '>Geri dönenler</label><label><input type="checkbox" id="sReklam"' + (s.reklamsiz ? ' checked' : '') + '>Reklam görmeyenler</label><label><input type="checkbox" id="sSatin"' + (s.satin ? ' checked' : '') + '>Satın alanlar</label><a class="git" href="#" id="tumSuzgec" style="margin-left:auto;align-self:center">Tüm filtreler' + ik(oyListe.tumSuzgec ? 'yukari' : 'sag', 'k') + '</a></div>'
      + '<div class="suzgec" id="ekSuzgec"' + (oyListe.tumSuzgec ? '' : ' hidden') + '><select id="sSurum" aria-label="Sürüm"><option value="">Tüm sürümler</option></select></div><div class="gorunum" role="group" aria-label="Görünüm"><button type="button" data-gor="kart">Kartlar</button><button type="button" data-gor="liste">Liste</button></div><button type="button" class="takip-ac" id="takipAc" aria-pressed="false"></button><hr class="ayrac" style="margin:8px 0 0"><div id="araSonuc"></div><div id="takipBolum" hidden></div><div id="digerBolum"><div id="siraliBolum" hidden><div class="liste-bas"><h2 id="siraliBaslik"></h2></div><p class="alt" id="siraliAlt" style="margin:0 2px 12px"></p><div id="siraliListe"></div></div>'
      + kabuk('aktif@oy', K.aktif).replace('class="kart ', 'style="margin:12px 0" class="kart ')
      + '<section class="kart" id="toplamKart" style="margin:12px 0"><div class="kart-bas"><h2>' + ik('kisi') + '<span class="kb">Toplam kayıtlı oyuncu</span></h2></div><div class="kart-govde" id="toplamGovde"><div class="yukleniyor">Yükleniyor…</div></div></section>'
      + '<div id="kartBolum"><div class="liste-bas"><h2 id="canliBaslik2">Şu an oynayanlar</h2></div><p class="alt" id="canliAlt" style="margin:0 2px 12px"></p><div id="canliListe"><div class="yukleniyor">Yükleniyor…</div></div>'
      + '<div class="liste-bas"><h2>Son kayıt olanlar</h2></div><p class="alt" id="kayitAlt" style="margin:0 2px 12px"></p><div id="kayitListe"><div class="yukleniyor">Yükleniyor…</div></div></div></div>';
    seritCiz(); guncelYaz(); kartDoldur('aktif@oy', no);
    const ciz = () => {
      if (no !== ekranNo) return;
      const hepsi = [...(oyListe.canli ? oyListe.canli.kartlar : []), ...(oyListe.kayit ? oyListe.kayit.kartlar : []), ...(oyListe.tablo ? oyListe.tablo.kartlar : []), ...(oyListe.ara ? oyListe.ara.kartlar : [])];
      const secim = (id, l, ad) => { const e = $(id), v = e.value, yeni = [...new Set(l.filter(Boolean))].sort().map((x) => '<option value="' + esc(x) + '">' + esc(ad(x)) + '</option>').join(''); if (e.dataset.iz === yeni) return; e.dataset.iz = yeni; e.innerHTML = e.options[0].outerHTML + yeni; e.value = v; };      // açık menü canlı yenilemede kapanmasın
      secim('sUlke', hepsi.map((k) => k.ulke), ulkeAd); secim('sSurum', hepsi.map((k) => k.magaza), (x) => x);
      $('sUlke').value = s.ulke; $('sPlatform').value = s.platform; $('sSira').value = s.sira; $('sSurum').value = s.surum; $('sOdullu').value = s.odullu;
      const tkv = (oyListe.canli && oyListe.canli.toplamKayitli) || (oyListe.kayit && oyListe.kayit.toplamKayitli) || (canli && canli.toplamKayitli); if ($('toplamGovde') && (oyListe.canli || oyListe.kayit)) { $('toplamGovde').innerHTML = toplamKayitliHtml(tkv, ar, null); if (!bugunSecili(ar)) veriAl(sekme).then((d) => { if ($('toplamGovde')) $('toplamGovde').innerHTML = toplamKayitliHtml(tkv, ar, d); }).catch(() => {}); }
      if (oyListe.ara && oyListe.araYazi) { const l = suz(oyListe.ara.kartlar, ar); $('araSonuc').innerHTML = '<div class="liste-bas"><h2>Arama: ' + esc(oyListe.araYazi) + '</h2></div>' + (l.length ? (oyListe.gorunum === 'liste' ? listeHtml(l, ar) : '<div class="liste-izgara">' + l.map((k) => oyuncuKart(k, 'oy:' + k.k)).join('') + '</div>') : '<p class="bos">' + esc(oyListe.ara.kartlar.length ? 'Bulundu ama seçili süzgeçlere uymuyor. Süzgeçleri temizle.' : ({ kodYok: 'Bu numarada kayıtlı oyuncu yok. Oyundaki adı “Player 5661” gibiyse o sayı numara değil addır: “Player 5661” diye ara. Yine çıkmazsa telefon sıralamaya hiç kaydolmamıştır.', oynamadi: 'Oyuncu kayıtlı ama henüz 1. bölümü geçmemiş.', adYok: 'Bu adla kayıtlı oyuncu yok.' })[oyListe.ara.araNeden] || 'Bulunamadı.') + '</p>'); } else $('araSonuc').innerHTML = '';
      for (const b of ic.querySelectorAll('[data-gor]')) b.setAttribute('aria-pressed', String(b.dataset.gor === oyListe.gorunum));
      $('takipAc').innerHTML = '★ Takip ettiklerim <span>' + esc(sayi(takip.set.size)) + '</span>'; $('takipAc').setAttribute('aria-pressed', String(takip.ac)); $('digerBolum').hidden = takip.ac; $('takipBolum').hidden = !takip.ac;
      if (takip.ac) { const l = suz(takipListe(), ar); $('takipBolum').innerHTML = '<div class="liste-bas"><h2>Takip ettiklerim</h2></div>' + (!takip.veri ? '<div class="yukleniyor">Yükleniyor…</div>' : !l.length ? '<p class="bos">' + (takip.set.size ? 'Seçili süzgeçlere uyan yok.' : 'Henüz kimseyi takip etmiyorsun. Oyuncu kartındaki ☆ işaretine bas.') + '</p>' : oyListe.gorunum === 'liste' ? listeHtml(l, ar) : '<div class="liste-izgara">' + l.map((k) => oyuncuKart(k, 'oy:' + k.k)).join('') + '</div>'); return; }
      const tumu = tabloGerek(), aramada = !!(oyListe.ara && oyListe.araYazi); $('kartBolum').hidden = tumu; $('siraliBolum').hidden = !tumu || (aramada && oyListe.gorunum === 'liste');
      if (tumu && !$('siraliBolum').hidden) {
        const t = oyListe.tablo, secili = $('sSira').selectedOptions[0];
        $('siraliBaslik').textContent = oyListe.gorunum === 'liste' ? 'Oyuncu listesi' : s.sira === 'son' ? (t ? 'Süzgece uyan ' + sayi(suz(t.kartlar, ar).length) + ' oyuncu' : 'Süzgece uyan oyuncular') : 'Sıralama: ' + (secili ? secili.textContent : '');
        $('siraliAlt').textContent = !t ? '' : H.aralikYazi(t.bas, t.bit) + ' oynayan ya da kaydolan ' + sayi(t.kartlar.length) + (t.kesildi ? '+' : '') + ' oyuncu · şu an oyunda ' + sayi(anlar ? anCanli.n : t.kartlar.filter((k) => k.simdi).length) + (oyListe.gorunum === 'liste' ? ' · başlığa bas, sırala' : '');
        const kay = $('oyTablo') ? $('oyTablo').scrollLeft : 0, l = t ? suz(t.kartlar, ar) : [];
        $('siraliListe').innerHTML = !t ? '<div class="yukleniyor">Yükleniyor…</div>' : !l.length ? '<p class="bos">Bu süzgece uyan oyuncu yok.</p>' : oyListe.gorunum === 'liste' ? listeHtml(l, ar) : '<div class="liste-izgara">' + l.slice(0, oyListe.sirali).map((k) => oyuncuKart(k, 'oy:' + k.k)).join('') + '</div>' + (l.length > oyListe.sirali ? '<button type="button" class="genis-dugme" id="siraliDaha">Devamını göster' + ik('asagi', 'k') + '</button>' : '');
        if ($('oyTablo')) $('oyTablo').scrollLeft = kay; const b = $('siraliDaha'); if (b) b.onclick = () => { oyListe.sirali += 24; ciz(); };
      }
      const td = $('tabloDaha'); if (td) td.onclick = () => { oyListe.tabloAcik += 100; ciz(); };
      if (oyListe.canli) {
        const l = suz(oyListe.canli.kartlar.filter(oyunda), ar).sort((a, b) => takip.set.has(b.k) - takip.set.has(a.k)), cn = anlar ? anCanli.n : oyListe.canli.simdiOyunda, tahmin = anlar ? cn - anCanli.kesin : 0, bekleyen = suzgecVar() ? 0 : cn - l.length;
        $('canliBaslik2').innerHTML = 'Şu an oynayanlar <span style="display:inline-block;min-width:1.6em;padding:2px 10px;margin-left:6px;border-radius:999px;background:#E6F6EC;color:#127A3A;font-size:.8em;text-align:center">' + esc(sayi(cn)) + ' kişi</span>';
        $('canliAlt').textContent = 'Anlık, 3 saniyede bir yenilenir · son 5 saatte ' + sayi(oyListe.canli.sonSaat) + ' kişi' + (tahmin > 0 ? ' · ' + sayi(tahmin) + ' kişi eski pakette: son 10 dakikaya göre tahmin' : '') + (bekleyen > 0 ? ' · ' + sayi(bekleyen) + ' kart yükleniyor' : '');
        $('canliListe').innerHTML = l.length ? '<div class="liste-izgara">' + l.slice(0, oyListe.canliAcik).map((k) => oyuncuKart(k, 'oy:' + k.k)).join('') + '</div>' + (l.length > oyListe.canliAcik ? '<button type="button" class="genis-dugme" id="canliTum">' + l.length + ' oyuncunun tümünü gör' + ik('asagi', 'k') + '</button>' : '') : '<p class="bos">Şu an oynayan yok.</p>';
        const b = $('canliTum'); if (b) b.onclick = () => { oyListe.canliAcik = 1e9; ciz(); };
      }
      if (oyListe.kayit) {
        const l = suz(oyListe.kayit.kartlar, ar);
        $('kayitAlt').textContent = sayi(oyListe.kayit.kartlar.length) + (oyListe.kayit.kesildi ? '+ (ilk ' + oyListe.kayit.sinir + ')' : '') + ' oyuncu · ' + H.aralikYazi(oyListe.kayit.bas, oyListe.kayit.bit);
        $('kayitListe').innerHTML = l.length ? '<div class="liste-izgara">' + l.slice(0, oyListe.kayitAcik).map((k) => oyuncuKart(k, 'oy:' + k.k)).join('') + '</div>' + (l.length > oyListe.kayitAcik ? '<button type="button" class="genis-dugme" id="kayitDaha">Diğer kayıtları göster' + ik('asagi', 'k') + '</button>' : '') : '<p class="bos">Bu aralıkta kayıt olan yok.</p>';
        const b = $('kayitDaha'); if (b) b.onclick = () => { oyListe.kayitAcik += 10; ciz(); };
      }
    };
    oyuncularCiz = ciz;
    const tabloIste = async () => { if (!tabloGerek()) return; if (oyListe.tabloAralik !== JSON.stringify(aralikSorgu(ar)) + ar.bit) oyListe.tablo = null; else if (Date.now() - tabloZaman < 30000) return; ciz(); tabloZaman = Date.now();
      try { await tabloAl(ar); ciz(); } catch (e) { if (no === ekranNo && !oyListe.tablo) $('siraliListe').innerHTML = '<div class="hata-kutu">Liste alınamadı: ' + esc(e.message) + '</div>'; } };
    const SIRA_SUT = { son: 'son', gecti: 'gecti', bolum: 'bolum', kayit: 'kayit', reklam: 'reklam', kazanc: 'kazanc', odullu: 'odullu', odulsuz: 'gecis' };
    for (const [id, a] of [['sUlke', 'ulke'], ['sPlatform', 'platform'], ['sSira', 'sira'], ['sSurum', 'surum'], ['sOdullu', 'odullu']]) $(id).onchange = (ev) => { s[a] = ev.target.value; if (a === 'sira') { oyListe.sut = SIRA_SUT[s.sira] || 'son'; oyListe.yon = -1; oyListe.sirali = 12; } ciz(); tabloIste(); };
    for (const b of ic.querySelectorAll('[data-gor]')) b.onclick = () => { oyListe.gorunum = b.dataset.gor; depoYaz('ks.pano.oyGorunum', oyListe.gorunum); ciz(); tabloIste(); };
    ic.onclick = (ev) => { const b = ev.target.closest('[data-sut]'); if (!b) return; const x = SUTUN.find((y) => y[0] === b.dataset.sut);
      if (oyListe.sut === x[0]) oyListe.yon = -oyListe.yon; else { oyListe.sut = x[0]; oyListe.yon = x[4] ? 1 : -1; } ciz(); };
    for (const [id, a] of [['sGeri', 'geri'], ['sReklam', 'reklamsiz'], ['sSatin', 'satin']]) $(id).onchange = (ev) => { s[a] = ev.target.checked; oyListe.sirali = 12; ciz(); tabloIste(); };
    $('takipAc').onclick = () => { takip.ac = !takip.ac; if (!takip.ac && location.hash === '#takip') history.replaceState(null, '', '#oyuncular'); ciz(); };
    takipAl();
    $('tumSuzgec').onclick = (ev) => { ev.preventDefault(); oyListe.tumSuzgec = !oyListe.tumSuzgec; $('ekSuzgec').hidden = !oyListe.tumSuzgec; };
    ciz(); tabloIste();
    let t = null;
    $('araYazi').oninput = (ev) => { clearTimeout(t); const v = ev.target.value.trim(); oyListe.araYazi = v; t = setTimeout(async () => {
      if (!v) { oyListe.ara = null; return ciz(); }
      if (v.length < 2 && !/^#?\d{1,4}$/.test(v)) return;
      try { oyListe.ara = await getir('/api/jfp/pano-ekran', { parca: 'oyuncular', liste: 'ara', ara: v }); ciz(); } catch (e) { $('araSonuc').innerHTML = '<div class="hata-kutu">' + esc(e.message) + '</div>'; } }, 350); };
    try {
      const [c, k] = await Promise.all([getir('/api/jfp/pano-ekran', { parca: 'oyuncular', liste: 'canli' }), getir('/api/jfp/pano-ekran', { parca: 'oyuncular', liste: 'kayit', ...(sekme.tur === 'ozel' ? { bas: ar.bas, bit: ar.bit } : { aralik: sekme.tur }) })]);
      canliKoy(c); oyListe.kayit = k; ciz(); anTazele();
    } catch (e) { if (e instanceof YetkiHata) return girisGoster('Anahtar geçersiz.'); if (no === ekranNo) $('kayitListe').innerHTML = '<div class="hata-kutu">Oyuncular alınamadı: ' + esc(e.message) + '</div>'; }
  }
  let oyuncularCiz = null;

  /* ───────── oyuncu geçmişi ───────── */
  let oyVeri = null, oyAcikGun = null;
  function oyDonem(o, ar) {
    const gl = new Map((o.gunluk || []).map((g) => [g.gun, g])), rk = new Map((o.reklamGunluk || []).map((g) => [g.gun, g])), bt = new Map((o.bantGunluk || []).map((g) => [g.gun, Number(g.n) || 0]));
    const ilk = new Map();      // bölüm → ilk kazanıldığı gün (tekrar kazanmak yeni bölüm sayılmaz)
    for (const g of [...gl.keys()].sort()) for (const b of gl.get(g).bolumler || []) if (b.mod === 'normal' && b.kazandi && !ilk.has(b.bolum)) ilk.set(b.bolum, g);
    const top = (gunler) => { const t = { gun: 0, gecti: 0, yildiz: 0, deneme: 0, basarili: 0, basarisiz: 0, gecis: 0, odullu: 0, bant: 0 };
      for (const g of gunler) { const x = gl.get(g); if (x && x.n) { t.gun++; t.deneme += x.n; t.basarili += x.kazandi; t.basarisiz += x.kaybetti + x.birakti; for (const b of x.bolumler) if (b.mod === 'normal' && b.kazandi) { if (ilk.get(b.bolum) === g) t.gecti++; t.yildiz += b.yildiz || 0; } }
        const r = rk.get(g); if (r) { t.gecis += r.gordu || 0; t.odullu += r.izledi || 0; } t.bant += Math.max(bt.get(g) || 0, (r && r.bant) || 0); }
      t.reklam = t.gecis + t.odullu + t.bant; return t; };
    return { c: top(ar.gunler), o: top(ar.onceki.gunler), gl, rk, bt, ilk };
  }
  function oyKartGovde(tur, o, kid) {
    const r = kartTarih.get(kid) || sekme, ar = H.aralik(r, bugun()), x = oyDonem(o, ar), c = x.c, p = x.o;
    const kayitOnce = !o.kayitGunu || o.kayitGunu <= ar.onceki.bit, veriOnce = !!o.ilkGun && o.ilkGun <= ar.onceki.bit;      // ilkGun: ilk oynama kaydı
    const yok = !kayitOnce ? oncekiDe(ar) + ' kayıtlı değildi.' : !veriOnce ? oncekiDe(ar) + ' oynama kaydı yok.' : null;
    if (tur === 'hero') {
      const f = c.gecti - p.gecti;
      return '<div class="oy-bas"><span class="avatar buyuk-a" style="background:' + renk(o.k) + '">' + esc(harf(o.ad)) + '</span><div style="flex:1;min-width:0"><div class="oy-ad" style="font-size:24px">' + esc(o.ad || 'Adsız') + ' <span class="soluk" style="font-size:16px;font-weight:500">' + (o.kod ? '#' + esc(o.kod) : '') + '</span></div><div class="oy-alt">' + esc(o.ulkeAd || '') + '</div></div>' + takipBtn(o) + cip(kid) + '</div>'
        + '<p style="font-weight:700;margin:16px 0 4px">' + esc([AD_PLATFORM[o.platform] || 'Cihaz bilinmiyor', o.telefon ? o.telefon.ad : '', o.telefon && o.telefon.os && o.platform === 'android' ? 'Android ' + o.telefon.os : '', o.surum ? 'Sürüm ' + o.surum : '', o.kayitGunu ? 'Kayıt ' + gunAy(o.kayitGunu) : ''].filter(Boolean).join(' · ')) + paketRozet(o.paketEtiket, o.paketDurum, false, o.paketGun, o.paketGeri) + '</p><p class="alt">' + esc(o.kaynakYazi || 'Geliş kaynağı bilinmiyor') + '</p>' + (o.altin ? '<p style="font-weight:700;margin:8px 0 0">Elinde ' + esc(sayi(o.altin.altin)) + ' pul var' + (o.altin.zaman ? ' <span class="soluk" style="font-weight:500">· ' + esc(gunAy(H.gunTr(o.altin.zaman)) + ' ' + saatYaz(o.altin.zaman)) + '</span>' : '') + '</p>' : '') + '<hr class="ayrac">'
        + '<div class="sayilar" style="--s:4"><div><div class="et">Oynadı</div><div class="d">' + c.gun + ' gün</div></div><div><div class="et">Geçti</div><div class="d">' + esc(sayi(c.gecti)) + ' bölüm</div></div><div><div class="et">Kazandı</div><div class="d">' + esc(sayi(c.yildiz)) + ' yıldız</div></div><div><div class="et">Denedi</div><div class="d">' + esc(sayi(c.deneme)) + ' kez</div></div></div>'
        + '<p class="alt ' + (!yok && f > 0 ? 'iyi' : !yok && f < 0 ? 'kotu' : '') + '">' + esc(yok ? yok : f === 0 ? oncekiE(ar) + ' göre aynı sayıda bölüm geçti.' : oncekiE(ar) + ' göre ' + Math.abs(f) + ' bölüm ' + (f > 0 ? 'fazla' : 'az') + ' geçti.') + '</p>'
        + '<p style="font-weight:600;margin:10px 0 0">' + esc(sayi(c.deneme)) + ' deneme · ' + esc(sayi(c.basarili)) + ' başarılı · ' + esc(sayi(c.basarisiz)) + ' başarısız</p>' + cevapHtml(o);
    }
    if (tur === 'iz') return izHtml(o, ar);
    if (tur === 'reklam') return '<div class="orta">' + esc(sayi(c.reklam)) + ' reklam gördü</div><p class="alt">' + esc(!kayitOnce ? oncekiDe(ar) + ' kayıtlı değildi.' : oncekiDe(ar) + ' ' + sayi(p.reklam) + ' reklam gördü.') + '</p><div class="sayilar" style="--s:3;margin-top:12px"><div><div class="et">Geçiş</div><div class="d">' + esc(sayi(c.gecis)) + ' gördü</div></div><div><div class="et">Ödüllü</div><div class="d">' + esc(sayi(c.odullu)) + ' izledi</div></div><div><div class="et">Bant</div><div class="d">' + esc(sayi(c.bant)) + ' gördü</div></div></div><p class="not">Reklam ağının bildirdiği gerçek gösterim. Reklam açıkken oyundan çıksa da sayılır.</p>';
    if (tur === 'satin') { const l = (o.satin || []).filter((x) => x.sonGun >= ar.bas && x.ilkGun <= ar.bit);
      return (o.satin && o.satin.length ? '<div class="orta">' + esc(sayi(l.reduce((t, x) => t + x.adet, 0))) + ' satın alma</div>' + l.map((x) => '<div class="satir"><div><div class="ad">' + esc(urunAdi(x.urun)) + '</div><div class="alt">' + esc(gunAy(x.ilkGun)) + (x.sonGun !== x.ilkGun ? ' – ' + esc(gunAy(x.sonGun)) : '') + '</div></div><b>' + esc(sayi(x.adet)) + ' adet</b></div>').join('') : '<div class="orta">Satın alma yok</div>'); }
    if (tur === 'gunler') {
      const gunler = ar.gunler.slice().reverse(), oynanan = c.gun;
      if (!oyAcikGun || !ar.gunler.includes(oyAcikGun)) oyAcikGun = gunler.find((g) => x.gl.has(g)) || null;
      return '<p class="alt">' + oynanan + ' gün oynadı · ' + esc(yok ? yok.replace(/\.$/, '') : oncekiDe(ar) + ' ' + p.gun + ' gün') + '</p>' + gunler.map((g) => {
        const d = x.gl.get(g), r = x.rk.get(g), b = Math.max(x.bt.get(g) || 0, (r && r.bant) || 0), ac = g === oyAcikGun;
        if (!d) return '<div class="gun-satir"><div class="ust-s"><b>' + esc(gunAyUzun(g)) + (g === bugun() ? ' · Bugün' : '') + '</b><span class="soluk">' + (o.kayitGunu && g < o.kayitGunu ? 'Kayıt yoktu' : 'Oynamadı') + '</span></div></div>';
        const nb = d.bolumler.filter((y) => y.mod === 'normal').map((y) => y.bolum), lo = nb.length ? Math.min(...nb) : null, hi = nb.length ? Math.max(...nb) : null;
        const gecti = d.bolumler.filter((y) => y.mod === 'normal' && y.kazandi && x.ilk.get(y.bolum) === g).length;
        return '<div class="gun-satir"><div class="ust-s"><b>' + esc(gunAyUzun(g)) + (g === bugun() ? ' · Bugün' : '') + '</b><button type="button" class="bag" data-gun="' + g + '">' + (ac ? 'Ayrıntıları gizle' + ik('yukari', 'k') : (lo === null ? 'Ayrıntılar' : 'Bölüm ' + lo + (hi !== lo ? '–' + hi : '')) + ik('sag', 'k')) + '</button></div>'
          + '<p class="alt" style="font-weight:600;color:var(--ikinci)">' + gecti + ' bölüm geçti · ' + (d.kaybetti + d.birakti) + ' kez kaybetti</p><p class="alt">' + (r ? r.gordu : 0) + ' geçiş · ' + (r ? r.izledi : 0) + ' ödüllü izledi · ' + b + ' bant</p>' + (ac ? akisHtml(o, g) : '') + '</div>';
      }).join('');
    }
    return '';
  }
  /* OYUNCU İZİ 1 (19.12, Onur): nereye kaç kez girdi, hangi ürüne / teklife baktı, ödüllü reklamı izledi mi, neden reklam görmedi */
  const IZ_YER = { acilis: 'Oyunu açtı', magaza: 'Mağaza', gunluk: 'Günlük', cark: 'Şans çarkı', kumbara: 'Kumbara', sezon: 'Sezon kartı', harita: 'Harita', siralama: 'Sıralama', turnuva: 'Turnuva', gorunum: 'Görünüm', profil: 'Profil', kitap: 'Kasaba kitabı' };
  const IZ_ODUL = { hint: 'İpucu', life: 'Can / devam', x2: 'Bölüm ödülü 2 kat', ikikat: 'Bölüm ödülü 2 kat', chest: 'Günlük sandık', pul: 'Bedava pul', tour: 'Ligde ek hak', kit: 'Kitap parçası', ikiKat: 'Bölüm ödülü 2 kat', odulluGecis: 'Bölüm arası ödüllü', gunlukGuc: 'Günlük güç', gunlukIkiKat: 'Günlük ödül 2 kat', gucTanitim: 'Güç deneme', topBitti: 'Top bitince', canBitti: 'Can bitince', yildizYolu: 'Yıldız yolu', seriHediye: 'Seri hediyesi', cark: 'Çark', magazaAltin: 'Bedava altın' };
  const IZ_DIGER = { puanSoruldu: 'Oyuna puan vermesi istendi', guncSoruldu: 'Güncelleme penceresini gördü', guncAldi: 'Güncelle’ye bastı', guncSonra: 'Güncellemeye “Daha sonra” dedi', altinYetmedi: 'Bir şey almak istedi, altını yetmedi', adYazdi: 'Adını yazdı', siraSekme: 'Sıralama sekmesi değiştirdi', davet: 'Arkadaş çağırdı', bildirim: 'Bildirime dokundu', ucluDenedi: 'Hediye üçlü atışı kullandı', ucluTeklif: 'Küçük Cephane önerisini gördü', kumbaraHatirlat: 'Altını yetmedi, kumbara hatırlatıldı', vazSoru: 'Teklifi kapatırken son soruyu gördü', vazAldi: 'Son soruda satın almaya bastı' };
  /* NEDEN 1 EK (21.12, Onur): sorulan soru ve verdiği cevap kartın en üstünde; tarihten bağımsız (ömürde bir kez sorulur) */
  function cevapHtml(o) {
    const d = (o.iz && o.iz.diger) || {}, v = [['ndPahali', 'pahali'], ['ndYontem', 'yontem'], ['ndBakti', 'bakti']].find(([a]) => Object.keys(d[a] || {}).length), g = Object.keys((v ? d[v[0]] : d.ndSoru) || {}).sort().pop();
    if (!g) return '';
    const u = Object.entries((o.iz && o.iz.urunler) || {}).filter(([, x]) => x.iptal && x.iptal[g]).map(([k]) => urunAdi(k));
    return '<div class="cevap-kutu"><div class="et">“Neden vazgeçtin?” diye soruldu · ' + esc(gunAy(g)) + '</div><b>' + esc(v ? NEDEN_AD[v[1]] : 'Cevap vermeden kapattı') + '</b>' + (u.length ? '<div class="alt">Vazgeçtiği: ' + esc(u.join(', ')) + '</div>' : '') + '</div>';
  }
  function izHtml(o, ar) {
    const iz = o.iz; if (!iz) return '<p class="bos">İz kaydı yok.</p>';
    const T = (x) => Object.entries(x || {}).reduce((t, [g, n]) => t + (g >= ar.bas && g <= ar.bit ? n : 0), 0), kez = (n) => '<span style="white-space:nowrap">' + esc(sayi(n)) + ' kez</span>';
    const bas = (t) => '<p style="font-weight:700;margin:14px 0 2px">' + t + '</p>', sat = (a, alt, b) => '<div class="satir"><div><div class="ad">' + esc(a) + '</div>' + (alt ? '<div class="alt">' + esc(alt) + '</div>' : '') + '</div><b>' + b + '</b></div>';
    const r = iz.reklam || {}; let h = '';
    if (r.engelli && !r.saglam && !r.yuklendi) h += '<p class="rozet kotu" style="display:block;white-space:normal;padding:10px 12px">Neden reklam görmüyor: telefonunda reklam adresi engelli (reklam engelleyici ya da özel DNS). Oyun istedi, ' + esc(sayi(r.hata)) + ' kez engellendi.</p>';
    else if (r.engelli) h += '<p class="not">Telefonunda reklam adresi zaman zaman engelli.</p>';
    /* IZ 34: girdi → kullandı mı. "Kullanmadı" yalnız kullanımı da sayan paketin (yp) olduğu günlerde yazılır. */
    const yp = iz.yapti || {}, Y = (k) => T(yp[k]), al = (u) => T(((iz.urunler || {})[u] || {}).aldi);
    const girdiOlculen = (k) => Object.entries(iz.yerler[k] || {}).some(([g, n]) => n && g >= ar.bas && g <= ar.bit && (yp.yp || {})[g]);
    const YAPTI = { cark: [[Y('y_cark'), 'kez ücretsiz çevirdi'], [Y('y_cark2'), 'kez reklamla çevirdi']], gunluk: [[Y('y_gunluk'), 'kez günlük ödülü aldı'], [Y('y_gunluk2'), 'kez 2 katını aldı'], [Y('y_gorev'), 'görev ödülü aldı'], [Y('y_yildiz') + Y('y_yildiz2'), 'yıldız yolu ödülü aldı']],
      sezon: [[Y('y_sezon'), 'kez sezon ödülü aldı'], [al('sezonyilbasi26'), 'kart satın aldı']], kumbara: [[al('kumbara'), 'kez kırdı']], magaza: [[Y('y_alguc'), 'kez altınla güç aldı']], gorunum: [[Y('y_algor'), 'görünüm aldı']] };
    const yaptiYazi = (k) => { const l = YAPTI[k]; if (!l) return ''; const v = l.filter((x) => x[0]).map((x) => sayi(x[0]) + ' ' + x[1]); return v.length ? v.join(' · ') : k === 'magaza' || k === 'gorunum' ? '' : girdiOlculen(k) ? { cark: 'girdi, çevirmedi', kumbara: 'girdi, kırmadı' }[k] || 'girdi, ödül almadı' : ''; };
    const y = Object.keys(IZ_YER).map((k) => [k, T(iz.yerler[k])]).filter((x) => x[1]).sort((a, b) => (a[0] === 'acilis' ? -1 : b[0] === 'acilis' ? 1 : b[1] - a[1]));
    h += bas('Gezdiği yerler') + (y.length ? y.map(([k, n]) => sat(IZ_YER[k], yaptiYazi(k), kez(n))).join('') : '<p class="alt">Bu tarihlerde kayıt yok.</p>');
    const u = Object.entries(iz.urunler || {}).map(([k, v]) => ({ k, t: T(v.teklif), b: T(v.bakti), s: T(v.basladi), i: T(v.iptal), g: T(v.gecti), a: T(v.aldi), e: T(v.hata), w: T(v.bekliyor) })).filter((x) => x.t + x.b + x.s + x.a + x.g + x.e + x.w).sort((a, b) => (b.a - a.a) || (b.s - a.s) || (b.b + b.t - a.b - a.t));
    h += bas('Teklif ve ürünler') + (u.length ? u.map((x) => sat(urunAdi(x.k), [x.t ? 'teklifi ' + sayi(x.t) + ' kez gördü' : '', x.b ? sayi(x.b) + ' kez baktı' : '', x.g ? sayi(x.g) + ' kez geçti' : '', x.s ? sayi(x.s) + ' kez ödemeye bastı' : '', x.i ? sayi(x.i) + ' kez vazgeçti' : '', x.e ? sayi(x.e) + ' kez hata aldı' : '', x.w ? 'onay bekliyor' : ''].filter(Boolean).join(' · '), x.a ? '<span class="iyi">Aldı</span>' : x.s ? 'Ödemeye bastı' : x.b ? 'Baktı' : 'Gördü')).join('') : '<p class="alt">Hiçbir ürüne bakmadı.</p>');
    const od = Object.entries(iz.oduller || {}).map(([k, v]) => ({ k, g: T(v.gordu), z: T(v.izledi), y: T(v.yarida), n: T(v.gelmedi) })).filter((x) => x.g + x.z + x.y + x.n).sort((a, b) => b.z - a.z || b.g - a.g);
    h += bas('Ödüllü reklamlar') + (od.length ? od.map((x) => sat(IZ_ODUL[x.k] || x.k, [x.g ? 'düğmeyi ' + sayi(x.g) + ' kez gördü' : '', x.y ? sayi(x.y) + ' kez yarıda bıraktı' : '', x.n ? sayi(x.n) + ' kez reklam gelmedi' : ''].filter(Boolean).join(' · '), x.z ? '<span class="iyi">' + esc(sayi(x.z)) + ' izledi</span>' : 'izlemedi')).join('') : '<p class="alt">Ödüllü reklam düğmesi görmedi.</p>');
    const d = Object.keys(IZ_DIGER).map((k) => [k, T((iz.diger || {})[k])]).filter((x) => x[1]); for (const [k, a] of [['g_buzBombasi', 'Bomba kullandı'], ['g_ucluAtis', 'Üçlü atış kullandı'], ['g_seriAtis', 'Seri atış kullandı'], ['y_top5', 'Altınla ek top aldı']]) if (Y(k)) d.push([k, Y(k), a]);
    if (d.length) h += bas('Başka neler yaptı') + d.map(([k, n, a]) => sat(a || IZ_DIGER[k], '', kez(n))).join('');
    return h + '<p class="not">Günlük, harita, sıralama, çark gibi ekranlara girişler 19 Aralık 2026’dan beri sayılır. Saat tutulmaz, gün tutulur.</p>';
  }
  function akisHtml(o, g) {
    const a = (o.akis || []).find((x) => x.gun === g); if (!a) return '<p class="not">Bu günün olay akışı yok.</p>';
    const kayip = new Map(), satir = a.olaylar.map(([b, m, s, y], i) => {
      let sag, nk;
      if (s === 'kazandi') { sag = '<span class="iyi">Geçti' + (y ? ' · ' + y + ' yıldız' : '') + '</span>'; nk = 'g'; }
      else { const k = b + '|' + m, n = (kayip.get(k) || 0) + 1; kayip.set(k, n); sag = '<span class="kotu">' + (n > 1 ? n + '. kez ' : '') + (s === 'kaybetti' ? 'kaybetti' : 'bıraktı').replace(/^./, (c) => (n > 1 ? c : c.toLocaleUpperCase('tr'))) + '</span>'; nk = 'k'; }
      return '<div class="o"><span class="sira">' + (a.kesildi + i + 1) + '.</span><span class="n ' + nk + '"></span><span class="d">' + esc((H.modAd(m) ? H.modAd(m) + ' · ' : '') + b + '. bölüm') + '</span><span class="s">' + sag + '</span></div>';
    });
    return '<div class="akis">' + satir.reverse().join('') + '</div><p class="not">Sıra oyundaki oynama sırasıdır (saat kaydedilmiyor). Reklamlar gün toplamı olarak yukarıda.' + (a.kesildi ? ' İlk ' + a.kesildi + ' deneme gösterilmedi.' : '') + '</p>';
  }
  const cip = (kid) => '<button type="button" class="cip' + (kartTarih.get(kid) ? ' farkli' : '') + '" data-cip="' + esc(kid) + '">' + ik('takvim', 'k') + '<span>' + esc(H.etiket(kartTarih.get(kid) || sekme)) + '</span>' + ik('asagi', 'k') + '</button>';
  async function oyuncuEkran(ic, no, k) {
    ic.innerHTML = '<div class="yukleniyor">Yükleniyor…</div>';
    seritCiz('…'); guncelYaz(); if (!takip.veri) takipAl();
    try {
      const [v, kart] = await Promise.all([getir('/api/jfp/pano-oyuncu', { k }), getir('/api/jfp/pano-ekran', { parca: 'oyuncular', liste: 'tek', k }).catch(() => null)]);
      if (no !== ekranNo) return;
      const o = v.oyuncu, ka = (kart && kart.kartlar.find((x) => x.k === k)) || (oyListe.canli && oyListe.canli.kartlar.find((x) => x.k === k)) || (oyListe.kayit && oyListe.kayit.kartlar.find((x) => x.k === k)) || (oyListe.ara && oyListe.ara.kartlar.find((x) => x.k === k)) || null;
      const kayitGunu = o.kayitZaman ? H.gunTr(Number(o.kayitZaman)) : ka ? ka.kayitGunu : o.ilkGun;
      oyVeri = { ...o, k, kayitGunu, platform: (ka && ka.platform) || (o.kayit && o.kayit.platform) || null, surum: ka ? ka.magaza : null,
        paketEtiket: (o.sur && o.sur.etiket) || (ka && ka.paketEtiket) || null, paketGun: (o.sur && o.sur.etiket ? o.paketGun : ka ? ka.paketGun : null) || null, paketGeri: o.sur && o.sur.etiket ? o.sur.geri ?? null : ka ? ka.paketGeri ?? null : null, paketDurum: (o.sur && o.sur.etiket ? o.sur.durum : ka ? ka.paket : null) || null, ulkeAd: o.ulke && o.ulke.ulke ? ulkeAd(o.ulke.ulke) : ka && ka.ulke ? ulkeAd(ka.ulke) : '',
        kaynakYazi: [o.kayit && o.kayit.kaynakAd, o.ulke && o.ulke.ulke ? ulkeAd(o.ulke.ulke) : '', ((ka && ka.platform) || (o.kayit && o.kayit.platform)) === 'ios' ? 'App Store' : ((ka && ka.platform) || (o.kayit && o.kayit.platform)) === 'android' ? 'Google Play' : ''].filter(Boolean).join(' · ') };
      const dk = ka && ka.dakikaOnce !== null ? ka.dakikaOnce : null;
      seritCiz(dk !== null && dk <= 10 ? (o.ad || 'Oyuncu') + ' şu an ' + (o.ulastigiBolum || (ka && ka.bolum) || '?') + '. bölümde' : (o.ad || 'Oyuncu') + ' · ' + (o.ulastigiBolum || (ka && ka.bolum) || '?') + '. bölüm · son oynama ' + (o.sonGun ? gunAy(o.sonGun) : '—'));
      const parca = (tur, kid, baslik, ikon, sinif) => '<section class="kart ' + (sinif || '') + '" data-oyk="' + tur + '" data-kid="' + kid + '">' + (baslik ? '<div class="kart-bas"><h2>' + ik(ikon) + esc(baslik) + '</h2>' + cip(kid) + '</div>' : '') + '<div class="kart-govde">' + oyKartGovde(tur, oyVeri, kid) + '</div></section>';
      ic.innerHTML = '<div class="ana-icerik">' + parca('hero', 'oyh', '', '', 'vurgu tam') + parca('iz', 'oyi', 'Oyuncunun izi', 'gecmis', 'tam') + '<section class="kart tam"><div class="kart-bas"><h2>' + ik('lira') + 'Nereden geldi, ne getirdi</h2></div><div class="kart-govde">' + getiriTekHtml(o.getiri, oyVeri.ulkeAd) + '</div></section>' + parca('reklam', 'oyr', 'Reklamlar', 'oynat') + parca('satin', 'oys', 'Alışveriş', 'canta') + parca('gunler', 'oyg', 'Gün gün geçmiş', 'gecmis', 'tam') + '</div>';
    } catch (e) { if (e instanceof YetkiHata) return girisGoster('Anahtar geçersiz.'); if (no === ekranNo) ic.innerHTML = '<div class="hata-kutu">Oyuncu alınamadı: ' + esc(e.message) + '</div>'; }
  }
  function oyYenile() { for (const el of document.querySelectorAll('[data-oyk]')) { el.querySelector('.kart-govde').innerHTML = oyKartGovde(el.dataset.oyk, oyVeri, el.dataset.kid); const c = el.querySelector('.cip'); if (c) c.outerHTML = cip(el.dataset.kid); } }

  /* ───────── reklamdan gelenler (PANO REKLAM GETİRİ 1) ───────── */
  const olcm = (neden) => '<span class="olcm"' + (neden ? ' title="' + esc(neden) + '"' : '') + '>ölçülemiyor</span>';
  const olcb = (neden) => '<span class="olcm"' + (neden ? ' title="' + esc(neden) + '"' : '') + '>oyuncuya bağlanmıyor</span>';      // kampanya düzeyinde panelde ölçülüyor
  const panelYazi = (s) => (s.panel && s.panel.length ? '<p class="not"><b>Reklam paneli (kampanya düzeyi):</b> ' + s.panel.map((p) => esc(p.platform + ' ' + tl(p.tl, 0) + (p.kurulum !== null && p.kurulum !== undefined ? ' · ' + sayi(p.kurulum) + ' kurulum' + (p.kurulumBasiTl !== null ? ' · kurulum başı ' + tl(p.kurulumBasiTl) : '') : ' · kurulum raporu yok') + (p.bagli ? '' : ' (oyuncuya bağlanmıyor)'))).join('; ') + '.</p>' : '');
  const gdRozet = (s) => (!s.harcamaTl ? (s.bagsizTl ? '<span class="rozet gri">oyuncuya bağlanmıyor</span>' : '<span class="rozet gri">reklam harcaması yok</span>') : s.geriDonus === null ? '<span class="rozet gri">oyuncuya bağlanmıyor</span>'
    : '<span class="rozet ' + (s.geriDonus >= 100 ? 'iyi' : 'kotu') + '">%' + esc(sayi(s.geriDonus)) + ' geri dönüş</span>');
  const gdYazi = (s) => (!s.harcamaTl ? '—' : s.geriDonus === null ? olcb(s.neden.join(' ')) : '<span class="' + (s.geriDonus >= 100 ? 'kar' : 'zarar') + '">%' + esc(sayi(s.geriDonus)) + '</span>');
  const donusYazi = (d) => (!d ? '—' : d.kisi ? esc(yuzde(d.yuzde)) + ' <small>' + d.donen + '/' + d.kisi + '</small>' : '<small>henüz erken</small>');
  const kutu = (et, d) => '<div><div class="et">' + esc(et) + '</div><div class="d">' + d + '</div></div>';
  function getiriKart(s, oturumVar, sinif) {
    const yok = !s.oyuncu, v = (x) => (yok ? '—' : x);
    return '<section class="kart getiri-k ' + (sinif || '') + '"><div class="kart-bas"><h2>' + ik(s.kanal === 'toplam' ? 'grafik' : 'megafon') + esc(s.ad) + '</h2>' + gdRozet(s) + '</div><div class="kart-govde">'
      + '<div class="sayilar kucuk-d g3">'
      + kutu('Gelen oyuncu', yok && (s.harcamaTl || s.bagsizTl) ? olcb(s.neden.join(' ')) : esc(sayi(s.oyuncu)) + (s.oyuncu ? ' <small>' + [s.android ? s.android + ' And' : '', s.ios ? s.ios + ' iPh' : ''].filter(Boolean).join(' · ') + '</small>' : ''))
      + kutu('Harcama', s.harcamaTl ? esc(tl(s.harcamaTl, 0)) : '—')
      + kutu('Kurulum başı', s.kurulumBasiTl !== null ? esc(tl(s.kurulumBasiTl)) + ' <small>oyuncuya göre</small>' : s.harcamaTl ? olcb(s.neden.join(' ')) : '—')
      + kutu('1. gün dönen', v(donusYazi(s.donus[1]))) + kutu('3. gün', v(donusYazi(s.donus[3]))) + kutu('7. gün', v(donusYazi(s.donus[7])))
      + kutu('Bölüm / oyuncu', v(esc(sayi(s.bolum, 1)))) + kutu('İlk bölümde kalan', v(esc(yuzde(s.ilkBolumdeYuzde)))) + kutu('Oturum / oyuncu', v(oturumVar && s.oturum !== null ? esc(sayi(s.oturum, 1)) : olcm('Oyun oturum sayısını henüz göndermiyor.')))
      + kutu('Reklam / oyuncu', v(esc(sayi((s.gecis || 0) + (s.odullu || 0), 1)) + ' <small>geçiş ' + esc(sayi(s.gecis, 1)) + ' · ödüllü ' + esc(sayi(s.odullu, 1)) + '</small>'))
      + kutu('Reklam geliri / oyuncu', v(esc(tl2(s.oyuncuBasiReklamTl))))
      + kutu('Satın alan', v(esc(yuzde(s.satinAlanYuzde)) + ' <small>' + s.satinAlan + ' kişi</small>'))
      + kutu('Satın alma', v(esc(tl(s.satinTl))) + (s.fiyatsizAdet ? ' <small>+' + s.fiyatsizAdet + ' fiyatı bilinmeyen</small>' : ''))
      + kutu('Oyuncu başı getiri', v('<b>' + esc(tl2(s.oyuncuBasiTl)) + '</b>')) + kutu('Geri dönüş', gdYazi(s))
      + '</div>'
      + panelYazi(s)
      + (s.bagsizTl ? '<p class="not">iPhone harcaması (' + esc(tl(s.bagsizTl, 0)) + ') oyuncu başına bölünmedi: iPhone’dan gelenler “App Store” satırında (Apple kuralı).</p>' : '')
      + (s.neden.length ? '<p class="not olcm-not">' + esc(s.neden.join(' ')) + '</p>' : '')
      + '</div></section>';
  }
  async function getiriEkran(ic, no) {
    ic.innerHTML = '<div class="yukleniyor">Yükleniyor…</div>'; seritCiz(); guncelYaz();
    try {
      const [g, oz] = await Promise.all([getir('/api/jfp/pano-ekran', { parca: 'getiri', ...H.sorgu(sekme) }), veriAl(sekme).catch(() => null)]); if (no !== ekranNo) return;
      // PANO KAPANIS 1 (P16): buradaki harcama ile Genel'deki toplam neden farklı, açıkça yazılır
      const gd = oz && oz.para.gider.deger !== null ? oz.para.gider.deger : null, kalan = gd === null ? 0 : gd - g.toplam.harcamaTl - (g.toplam.bagsizTl || 0);
      const gdNot = gd === null ? '' : '<p class="not" style="margin:-6px 4px 14px">Toplam reklam harcaması ' + esc(tl(gd, 0)) + ' = oyuncuya bağlanan ' + esc(tl(g.toplam.harcamaTl, 0)) + (g.toplam.bagsizTl ? ' + iPhone kampanyaları ' + esc(tl(g.toplam.bagsizTl, 0)) + ' (Apple kimin hangi reklamdan geldiğini vermez)' : '') + (Math.abs(kalan) >= 1 ? ' + tıklama ve kapanan kampanyalar ' + esc(tl(kalan, 0)) : '') + '. Geri dönüş yalnız ilk tutardan hesaplanır.</p>';
      const t = { ...g.toplam, kanal: 'toplam', ad: 'Bütün gelenler' };
      const olcmList = [...new Set(g.kanallar.flatMap((s) => s.neden))];
      if (!g.oturumOlculuyor) olcmList.push('Oturum sayısı ölçülmüyor.');
      if (!g.satinOlculuyor) olcmList.push('Satın alma tutarı: mağaza raporunda ürün fiyatı yok.');
      const bt = g.bolgeler.length ? '<section class="kart tam"><div class="kart-bas"><h2>' + ik('dunya') + 'Ülke ve bölge</h2></div><div class="kart-govde"><div class="kaydir"><table class="tablo getiri-t"><thead><tr><th>Kanal · bölge</th><th>Oyuncu</th><th>Harcama</th><th>Kurulum başı</th><th>1. gün</th><th>Getiri / oyuncu</th><th>Geri dönüş</th></tr></thead><tbody>'
        + g.bolgeler.map((b) => '<tr><td>' + esc(b.ad.replace(/ \(.*\)$/, '') + ' · ' + b.bolge) + '</td><td>' + esc(sayi(b.oyuncu)) + '</td><td>' + (b.harcamaTl ? esc(tl(b.harcamaTl, 0)) : '—') + '</td><td>' + (b.kurulumBasiTl !== null ? esc(tl(b.kurulumBasiTl)) : b.harcamaTl ? olcb(b.neden.join(' ')) : '—') + '</td><td>' + (b.oyuncu ? donusYazi(b.donus[1]) : '—') + '</td><td>' + (b.oyuncu ? esc(tl2(b.oyuncuBasiTl)) : '—') + '</td><td>' + gdYazi(b) + '</td></tr>').join('')
        + '</tbody></table></div><p class="not">Bölge: oyuncunun ülkesi; harcama kampanya adındaki bölgeden (Türkiye, ABD, Hindistan, Avrupa…). Ülkesi olmayan oyuncu “Bilinmiyor”.</p></div></section>' : '';
      const bl = g.kanallar.find((s) => s.kanal === 'bilinmeyen'), blPay = bl && t.oyuncu ? Math.round((100 * bl.oyuncu) / t.oyuncu) : 0;
      ic.innerHTML = '<div class="ana-icerik">' + getiriKart(t, g.oturumOlculuyor, 'vurgu tam') + gdNot
        + (blPay >= 10 ? '<p class="not olcm-not" style="margin:-6px 4px 14px">Bu dönemde gelenlerin %' + blPay + '’inin nereden geldiği bilinmiyor (telefon kaynak bilgisini göndermedi). Kanal satırlarındaki kurulum başı maliyet bu yüzden gerçeğinden yüksek, geri dönüş düşük görünebilir.</p>' : '') + '</div>'
        + '<div class="liste-bas"><h2>Kanal kanal</h2></div><div class="liste-izgara getiri-izgara">' + g.kanallar.map((s) => getiriKart(s, g.oturumOlculuyor)).join('') + '</div>'
        + '<div class="ana-icerik">' + bt
        + '<section class="kart tam"><div class="kart-bas"><h2>' + ik('uyari') + 'Oyuncuya bağlanmayanlar ve ölçülemeyenler</h2></div><div class="kart-govde">' + (olcmList.length ? '<ul class="olcm-liste">' + olcmList.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '<p class="bos">Hepsi ölçülüyor.</p>')
        + '<p class="not">Gelen oyuncu: seçili tarihte sıralamaya katılan (yeni oyuncu ile aynı tanım). Sayılar bu oyuncuların bugüne kadarki hepsi. ' + esc(g.not.reklamGeliri) + ' ' + esc(g.not.satin) + ' ' + esc(g.not.donus) + ' Geri dönüş = oyuncu başı getiri ÷ kurulum başı maliyet.</p></div></section></div>';
    } catch (e) { if (e instanceof YetkiHata) return girisGoster('Anahtar geçersiz.'); if (no === ekranNo) ic.innerHTML = '<div class="hata-kutu">Veri alınamadı: ' + esc(e.message) + '</div>'; }
  }
  // oyuncu ayrıntısı: tek oyuncunun kanalı ve getirisi
  function getiriTekHtml(g, ulke) {
    if (!g) return '<p class="bos">Getiri bilgisi yok.</p>';
    const ev = (x) => (x === null ? '<small>henüz değil</small>' : x ? '<span class="kar">Döndü</span>' : '<span class="zarar">Dönmedi</span>');
    const kanal = g.kanal === 'bilinmeyen' ? olcb(g.kanalNeden) : esc(g.kanalAd) + (g.yonlendiren && g.kanal === 'playdiger' ? ' <small>' + esc(g.yonlendiren) + '</small>' : '');
    const kmp = g.kampanya ? esc(g.kampanya) : g.kanal === 'organik' ? '— <small>reklam değil</small>' : olcb(g.kampanyaNeden || g.kanalNeden);
    const ilk = g.ilkAcilis ? gunAy(H.gunTr(g.ilkAcilis)) + ' ' + saatYaz(g.ilkAcilis) : g.kayitGun ? gunAy(g.kayitGun) : '—';
    const nedenler = [...new Set([g.kanalNeden, g.kampanya ? null : g.kampanyaNeden, g.oturumNeden].filter(Boolean))];
    return '<div class="sayilar kucuk-d g3">' + kutu('Kanal', kanal) + kutu('Kampanya', kmp) + kutu('Ülke', ulke ? esc(ulke) : '—')
      + kutu('İlk açılış', esc(ilk)) + kutu('1. gün', ev(g.donus[1])) + kutu('3. gün', ev(g.donus[3])) + kutu('7. gün', ev(g.donus[7]))
      + kutu('Oynadığı bölüm', esc(sayi(g.bolum.deneme)) + ' <small>' + esc(sayi(g.bolum.kazanilan)) + ' kazandı</small>') + kutu('Vardığı bölüm', esc(g.bolum.ulasilan ?? '—'))
      + kutu('Oturum', g.oturum !== null ? esc(sayi(g.oturum)) : olcm(g.oturumNeden))
      + kutu('Reklam', esc(sayi(g.reklam.gecis + g.reklam.odullu)) + ' <small>geçiş ' + g.reklam.gecis + ' · ödüllü ' + g.reklam.odullu + (g.reklam.banner ? ' · banner ' + g.reklam.banner : '') + '</small>')
      + kutu('Reklam geliri (tahmini)', esc(tl2(g.reklam.tl)) + (g.reklam.bugunOlcumTl !== null && g.reklam.bugunOlcumTl !== undefined ? ' <small>' + esc(tl2(g.reklam.bugunOlcumTl)) + ' oyunun ölçümü, AdMob payı gelince kesinleşir</small>' : ''))
      + kutu('Satın alma', g.satin.adet ? esc(sayi(g.satin.adet)) + ' adet · ' + esc(tl(g.satin.tl)) + (g.satin.fiyatsiz ? ' <small>+' + g.satin.fiyatsiz + ' fiyatı bilinmeyen</small>' : '') : 'Yok <small>17 Aralık 2026’dan beri sayılır</small>')
      + kutu('Toplam getiri', '<b>' + esc(tl2(g.toplamTl)) + '</b>') + '</div>'
      + (nedenler.length ? '<p class="not olcm-not">' + esc(nedenler.join(' ')) + '</p>' : '')
      + '<p class="not">Reklam geliri AdMob raporunun bu oyuncuya düşen payı (ülke × gösterim)' + (g.reklam.bugunNot ? '. ' + esc(g.reklam.bugunNot) : '.') + ' Satın alma: mağaza raporundaki net fiyat.</p>';
  }

  /* ───────── takvim ───────── */
  let tk = null;      // { hedef: 'sekme' | kart kimliği, secim: aralık, ayni: bool, ay: 'YYYY-AA', ilk: gün | null }
  function takvimAc(hedef) {
    const r = hedef === 'sekme' ? sekme : kartTarih.get(hedef) || null, ar = H.aralik(r || sekme, bugun());
    tk = { hedef, secim: r ? { ...r } : null, ayni: hedef !== 'sekme' && !r, ay: (r && r.tur === 'ozel' ? r.bit : ar.bit).slice(0, 7), ilk: null, ozelAcik: (r || sekme).tur === 'ozel' || hedef === 'sekme' };
    takvimCiz();
  }
  function kartAdi(hedef) {
    if (hedef.startsWith('oy:')) return 'bu oyuncu kartı'; if (hedef.startsWith('kmp:')) return 'bu kampanya kartı'; if (/^oy[hrsg]$/.test(hedef)) return 'bu kart';
    const el = document.querySelector('[data-kart="' + CSS.escape(hedef) + '"] .kb'); return el ? '“' + el.textContent + '” kartı' : 'bu kart';
  }
  function takvimCiz() {
    const b = bugun(), enEski = H.gunEkle(b, -H.EN_ESKI), s = tk.secim, sar = s && !tk.ayni ? H.aralik(s, b) : null;
    const [yy, aa] = tk.ay.split('-').map(Number), ilk = new Date(Date.UTC(yy, aa - 1, 1)), gunSay = new Date(Date.UTC(yy, aa, 0)).getUTCDate(), bosluk = (ilk.getUTCDay() + 6) % 7;
    const ayAd = (y, a) => H.AY_UZUN[a - 1] + ' ' + y, onc = aa === 1 ? [yy - 1, 12] : [yy, aa - 1], snr = aa === 12 ? [yy + 1, 1] : [yy, aa + 1];
    const oncVar = (onc[0] + '-' + String(onc[1]).padStart(2, '0')) >= enEski.slice(0, 7), snrVar = (snr[0] + '-' + String(snr[1]).padStart(2, '0')) <= b.slice(0, 7);
    let hucre = ''; for (let i = 0; i < bosluk; i++) hucre += '<span></span>';
    for (let d = 1; d <= gunSay; d++) {
      const g = tk.ay + '-' + String(d).padStart(2, '0'), kapali = g > b || g < enEski;
      const bas = tk.ilk || (sar ? sar.bas : null), bit = tk.ilk ? null : sar ? sar.bit : null;
      const ic = bas && bit && g >= bas && g <= bit, uc = g === bas || g === bit;
      hucre += '<button type="button" data-tgun="' + g + '"' + (kapali ? ' disabled' : '') + ' class="' + (ic ? 'ic ' : '') + (uc ? 'uc ' : '') + (g === b ? 'bugun ' : '') + (ic && g === bas ? 'bas-uc ' : '') + (ic && g === bit ? 'bit-uc' : '') + '"><span>' + d + '</span></button>';
    }
    const ozet = tk.ilk ? '<div class="ikili"><b>' + esc(H.gunAyUzun(tk.ilk)) + ' – …</b><span class="alt">Bitiş gününü seç</span></div>' : sar && !sar.hata ? '<div class="ikili"><b>' + esc(sar.bas === sar.bit ? H.gunAyUzun(sar.bas) : H.aralikKisa(sar.bas, sar.bit)) + '</b><b style="color:var(--mor)">' + sar.n + ' gün</b></div><p class="alt">Karşılaştırma dönemi ' + esc(H.aralikKisa(sar.onceki.bas, sar.onceki.bit)) + '.' + (sar.bugunDahil ? ' Bugün dahil.' : '') + '</p>' : sar && sar.hata ? '<p class="hata-kutu">' + esc(sar.hata) + '</p>' : tk.ayni ? '<p class="alt">Kart sekmenin tarihini (' + esc(H.etiket(sekme)) + ') izler.</p>' : '';
    const hazir = [['bugun', 'Bugün'], ['dun', 'Dün'], ['7', '7 gün'], ['30', '30 gün']].map(([t, a]) => '<button type="button" data-thazir="' + t + '" class="' + (!tk.ayni && s && s.tur === t && !tk.ilk ? 'secili' : '') + '">' + a + '</button>').join('') + '<button type="button" data-thazir="ozel" class="' + (!tk.ayni && ((s && s.tur === 'ozel') || tk.ilk) ? 'secili' : '') + '">' + ik('takvim', 'k') + 'Özel aralık</button>';
    const html = '<div class="perde" id="perde"><div class="sayfa" role="dialog" aria-modal="true" aria-label="Tarih seç"><div class="tutamac"></div><div class="bas"><h3>' + (tk.hedef === 'sekme' ? 'Tarihi seç' : 'Kartın tarihini seç') + '</h3><button type="button" class="vazgec" id="tVazgec">Vazgeç</button></div>'
      + '<p class="alt">' + (tk.hedef === 'sekme' ? 'Sayfadaki bütün kartlar bu tarihi izler (kendi tarihi seçilenler dışında).' : 'Yalnızca ' + esc(kartAdi(tk.hedef)) + ' değişir.') + '</p>'
      + (tk.hedef !== 'sekme' ? '<button type="button" class="ayni' + (tk.ayni ? ' secili' : '') + '" id="tAyni"><span><span class="yuvarlak"></span>Sekmeyle aynı</span><span class="notr">' + esc(H.etiket(sekme)) + '</span></button>' : '<div style="height:12px"></div>')
      + '<div class="hazir">' + hazir + '</div>'
      + '<div class="ay-bas"><button type="button" id="tOnc"' + (oncVar ? '' : ' disabled') + '>' + ik('sol', 'k') + esc(H.AY_UZUN[onc[1] - 1]) + '</button><b>' + esc(ayAd(yy, aa)) + '</b><button type="button" id="tSnr"' + (snrVar ? '' : ' disabled') + '>' + esc(H.AY_UZUN[snr[1] - 1]) + ik('sag', 'k') + '</button></div>'
      + '<div class="takvim">' + ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map((x) => '<span class="gb">' + x + '</span>').join('') + hucre + '</div>'
      + '<div class="secim-ozet">' + ozet + '</div><button type="button" class="uygula" id="tUygula"' + (tk.ilk || (!tk.ayni && (!sar || sar.hata)) ? ' disabled' : '') + '>' + (tk.hedef === 'sekme' ? 'Uygula' : 'Bu karta uygula') + '</button></div></div>';
    let el = $('takvimKatman'); if (!el) { el = document.createElement('div'); el.id = 'takvimKatman'; document.body.appendChild(el); }
    el.innerHTML = html;
    $('perde').onclick = (ev) => { if (ev.target.id === 'perde') takvimKapat(); };
    $('tVazgec').onclick = takvimKapat;
    if ($('tAyni')) $('tAyni').onclick = () => { tk.ayni = true; tk.ilk = null; takvimCiz(); };
    $('tOnc').onclick = () => { tk.ay = onc[0] + '-' + String(onc[1]).padStart(2, '0'); takvimCiz(); };
    $('tSnr').onclick = () => { tk.ay = snr[0] + '-' + String(snr[1]).padStart(2, '0'); takvimCiz(); };
    for (const x of el.querySelectorAll('[data-thazir]')) x.onclick = () => { const t = x.dataset.thazir; tk.ayni = false; tk.ilk = null; if (t === 'ozel') { tk.secim = tk.secim && tk.secim.tur === 'ozel' ? tk.secim : null; } else tk.secim = { tur: t }; takvimCiz(); };
    for (const x of el.querySelectorAll('[data-tgun]')) x.onclick = () => { const g = x.dataset.tgun; tk.ayni = false;
      if (!tk.ilk) { tk.ilk = g; tk.secim = null; } else { const [a, c] = g < tk.ilk ? [g, tk.ilk] : [tk.ilk, g]; tk.secim = { tur: 'ozel', bas: a, bit: c }; tk.ilk = null; }
      takvimCiz(); };
    $('tUygula').onclick = () => { takvimUygula(); };
  }
  function takvimKapat() { const el = $('takvimKatman'); if (el) el.innerHTML = ''; tk = null; }
  function takvimUygula() {
    const h = tk.hedef, s = tk.ayni ? null : tk.secim;
    if (h === 'sekme') { if (!s) return; sekmeAyarla(s); takvimKapat(); return; }
    if (AKTIF_KART.includes(h)) aktifElle.add(h);
    if (!s || H.esit(s, sekme)) kartTarih.delete(h); else kartTarih.set(h, s);
    takvimKapat(); kartYenile(h);
  }
  function kartYenile(h) {
    if (h.startsWith('oy:')) { if (oyuncularCiz) oyuncularCiz(); return; }
    if (/^oy[hrsgi]$/.test(h)) return oyYenile();
    const el = document.querySelector('[data-kart="' + CSS.escape(h) + '"]'); if (!el) return;
    const t = tanimAl(h); el.outerHTML = kabuk(h, t, el.className.replace(/^kart\s*/, '').replace(t.sinif || '', '').trim()); kartDoldur(h, ekranNo);
  }
  function sekmeAyarla(s) {
    sekme = s; depoYaz(SEKME_DEPO, JSON.stringify(s));
    for (const [k, v] of [...kartTarih]) if (H.esit(v, s)) kartTarih.delete(k);
    oyListe.kayit = null; oyListe.kayitAcik = 3; oyListe.tabloAcik = 50; oyListe.sirali = 12; ekranCiz();
  }

  /* ───────── menü (telefon) ───────── */
  function menuAc() {
    let el = $('takvimKatman'); if (!el) { el = document.createElement('div'); el.id = 'takvimKatman'; document.body.appendChild(el); }
    el.innerHTML = '<div class="perde" id="perde"><div class="sayfa menu-sayfa"><div class="tutamac"></div><div class="bas"><h3>Menü</h3><button type="button" class="vazgec" id="tVazgec">Kapat</button></div>'
      + MENU.map(([g, l]) => '<div class="grup">' + g + '</div>' + l.map(([h, a, i]) => '<a href="' + h + '">' + ik(i) + esc(a) + '</a>').join('')).join('') + '<div class="grup">ANAHTAR</div><a href="#" id="cikis">' + ik('dis') + 'Pano anahtarını unut</a></div></div>';
    $('perde').onclick = (ev) => { if (ev.target.id === 'perde' || ev.target.closest('a')) { if (ev.target.closest('#cikis')) { ev.preventDefault(); depoYaz(DEPO, null); anahtar = null; el.innerHTML = ''; return girisGoster(''); } el.innerHTML = ''; } };
    $('tVazgec').onclick = () => { el.innerHTML = ''; };
  }

  /* ───────── giriş ───────── */
  function girisGoster(mesaj) {
    $('uygulama').innerHTML = '<div class="giris"><div class="marka" style="margin-bottom:18px">' + LOGO + 'Jetfold</div><h1 style="font-size:26px">Pano</h1><p class="alt">Pano okuma anahtarını gir. Anahtar yalnız bu cihazda saklanır.</p><form id="girisForm"><input id="girisAnahtar" type="password" autocomplete="current-password" placeholder="Pano anahtarı"><button class="uygula" type="submit">Aç</button></form>' + (mesaj ? '<p class="kotu">' + esc(mesaj) + '</p>' : '') + '</div>';
    $('girisForm').onsubmit = (ev) => { ev.preventDefault(); const v = $('girisAnahtar').value.trim(); if (!v) return; anahtar = v; depoYaz(DEPO, v); veriBellek.clear(); baslat(); };
  }

  /* ───────── olaylar ───────── */
  document.addEventListener('click', async (ev) => {
    const tk = ev.target.closest('[data-takip]'); if (tk) { ev.preventDefault(); ev.stopPropagation(); return takipDegis(tk); }
    if (ev.target.closest('[data-kurac]')) { kurAcik = !kurAcik; return kurCiz(); }
    const yb = ev.target.closest('[data-admob-yenile]');
    if (yb) { ev.preventDefault(); if (yb.disabled) return; yb.disabled = true; yb.classList.add('donuyor');
      try { if (ONIZLEME) await new Promise((r) => setTimeout(r, 600)); else await kaynaklariYenile(1); } finally { document.querySelectorAll('[data-admob-yenile]').forEach((b) => { b.disabled = false; b.classList.remove('donuyor'); }); }
      return; }
    const c = ev.target.closest('[data-cip]'); if (c) { ev.preventDefault(); return takvimAc(c.dataset.cip); }
    const s = ev.target.closest('[data-sekme]'); if (s) { ev.preventDefault(); const t = s.dataset.sekme; if (t === 'ozel') return takvimAc('sekme'); return sekmeAyarla({ tur: t }); }
    const d = ev.target.closest('[data-daha]'); if (d) { ev.preventDefault(); goster.set(d.dataset.daha, (goster.get(d.dataset.daha) || 10) + 10); return kartYenile(d.dataset.daha); }
    const g = ev.target.closest('[data-gun]'); if (g) { ev.preventDefault(); oyAcikGun = oyAcikGun === g.dataset.gun ? '-' : g.dataset.gun; return oyYenile(); }
    if (ev.target.closest('#menuAc')) { ev.preventDefault(); return menuAc(); }
    const oa = ev.target.closest('[data-oyac]'); if (oa && !ev.target.closest('a, button, select, input, label')) { location.hash = '#oyuncu/' + encodeURIComponent(oa.dataset.oyac); }      // GETİRİ 1 EK 3: küçük karta tıklayınca ayrıntı
  });
  document.addEventListener('keydown', (ev) => { const oa = ev.key === 'Enter' && ev.target.closest && ev.target.closest('[data-oyac]'); if (oa && ev.target === oa) { location.hash = '#oyuncu/' + encodeURIComponent(oa.dataset.oyac); return; }
    if (ev.key === 'Escape' && $('takvimKatman') && $('takvimKatman').innerHTML) { $('takvimKatman').innerHTML = ''; tk = null; } });
  window.addEventListener('hashchange', () => { takvimKapat(); oyAcikGun = null; ekranCiz(); window.scrollTo(0, 0); });

  // kaynakların kendi uçları: her biri kendi süresine göre yeniler; sonra bu sayfanın sayıları yeniden hesaplatılır (taze=1)
  const YENILE = [['/api/jfp/pano-googleads', {}], ['/api/jfp/pano-meta', {}], ['/api/jfp/pano-tiktok', { taze: 1 }],
    ['/api/jfp/pano-play', { bolum: 'sistem' }], ['/api/jfp/pano-play', { bolum: 'gelir' }], ['/api/jfp/pano-kaynak', {}], ['/api/jfp/pano-reklam', { taze: 1 }]];
  // PANO YENİLE 1: AdMob bugünü POST ile zorla (son çekim "enaz" dakikadan eskiyse; açılışta 5, düğmede 1); App Store zorlanmaz
  async function kaynaklariYenile(enaz = 5) {
    if (ONIZLEME) return;
    await Promise.allSettled([getir('/api/jfp/pano-gelir', { kaynak: 'admob', enaz }, { post: true }).then((r) => { if (r && r.admob && r.admob.sonCekim) admobSon = r.admob.sonCekim; }), ...YENILE.map(([y, s]) => getir(y, s).then((r) => { if (y === '/api/jfp/pano-googleads' && r && r.gads) gadsHata = r.gads.ok ? '' : r.gads.hata || 'bilinmiyor'; return r; }))]);
    veriBellek.clear(); kirilimBellek.clear(); await veriAl(sekme, true).catch(() => null); yenidenCiz(enaz !== 1);
  }
  let admobSon = null;
  // PANO KAPANIS 1 (P22): arka plan yenilemesi okurken ekranı başa atmaz, açık ayrıntıyı kapatmaz. Oyuncular ekranı kendi kendine tazelenir
  function yenidenCiz(arka) {
    const ro = rota().ad, u = $('uygulama'), y = window.scrollY, ae = document.activeElement;
    if (arka && (ro === 'oyuncular' || ro === 'oyuncu' || document.querySelector('#icerik details[open], #takvimKatman .perde') || (ae && /^(INPUT|SELECT)$/.test(ae.tagName)))) return guncelYaz();
    u.style.minHeight = u.offsetHeight + 'px'; ekranCiz(); window.scrollTo(0, y);
    setTimeout(() => { window.scrollTo(0, y); u.style.minHeight = ''; }, 400);
  }
  let kurulu = false;
  function baslat() {
    if (!anahtar) return girisGoster('');
    ekranCiz();
    if (kurulu) return; kurulu = true;
    kaynaklariYenile();
    if (!ONIZLEME) setInterval(() => { if (!document.hidden) kaynaklariYenile(9); }, 10 * 60000);      // PANO TAM 1: açık panoda BÜTÜN platformlar 10 dk'da bir yenilenir
    if (!ONIZLEME) setInterval(anTazele, 3000);      // CANLI AN 1
    if (!ONIZLEME) document.addEventListener('visibilitychange', () => { if (!document.hidden) anTazele(); });
    if (!ONIZLEME) setInterval(async () => { if (document.hidden) return; await canliAl(); seritCiz(); if (rota().ad === 'oyuncular') { try { canliKoy(await getir('/api/jfp/pano-ekran', { parca: 'oyuncular', liste: 'canli' })); if (oyuncularCiz) oyuncularCiz(); } catch (e) { /* sonraki turda */ } } }, 20000);
  }
  window.PanoGenel = { K, EKRANLAR, H };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', baslat); else baslat();
})();
