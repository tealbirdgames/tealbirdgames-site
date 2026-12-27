/* PANO GERİ DÖNÜŞ 1 (26.12.2026): Raporlar › Geri dönüşler. Veri /api/pano-geri-donus (oyuncu kimliği yok); süzme ve kırılım burada.
   genel.js ekranı açınca window.PanoGeriDonus.ciz(ic, A) çağırır. A = { getir, esc, ik, ekranNo, no, YetkiHata, girisGoster }. */
(function () {
  'use strict';
  const AD = { platform: { android: 'Android', ios: 'iPhone', web: 'Web', bilinmiyor: 'Bilinmiyor' } };
  const ULKE = (() => { try { return new Intl.DisplayNames(['tr'], { type: 'region' }); } catch (e) { return null; } })();
  const ulkeAd = (u) => (u === '??' ? 'Bilinmiyor' : (ULKE && ULKE.of(u)) || u);
  const durum = { donem: 7, platform: '', ulke: '', kanal: '', kampanya: '', kirilim: 'kampanya', olcu: 'iki', sira: 'kayit', yon: -1, kitle: 'hepsi' };
  const KAYNAK_ILK = '2026-12-27';      // JETFOLD: oyuncunun hangi reklamdan geldiği bu günden beri biliniyor; "Reklamla gelenler" yalnız bu günden sonrasını (oyuncu + harcama) sayar
  // KİTLE (26.12, Onur: "para harcadığımız kitleyi görmeliyiz, genele değil"): açılışta yalnız reklamla geldiği bilinen oyuncular + o kanalların harcaması
  const REKLAM_KANAL = new Set(['google', 'meta', 'tiktok', 'apple']);
  try { const s = JSON.parse(localStorage.getItem('jf.pano.geridonus') || 'null'); if (s && typeof s === 'object') Object.assign(durum, s, { ulke: '', kampanya: '' }); if (durum.platform !== 'android' && durum.platform !== 'ios') durum.platform = ''; } catch (e) { /* yok */ }
  const sakla = () => { try { localStorage.setItem('jf.pano.geridonus', JSON.stringify({ donem: durum.donem, platform: durum.platform, kanal: durum.kanal, kirilim: durum.kirilim, olcu: durum.olcu, sira: durum.sira, yon: durum.yon, kitle: durum.kitle })); } catch (e) { /* özel kip */ } };
  let veri = null, A = null, yukleniyor = null;

  const gunEkle = (g, n) => { const d = new Date(g + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const AY = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const gunAy = (g) => Number(g.slice(8)) + ' ' + AY[Number(g.slice(5, 7)) - 1];
  const HAFTA = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  const haftaGunu = (g) => HAFTA[new Date(g + 'T00:00:00Z').getUTCDay()];
  const yz = (a, b) => (b ? (100 * a) / b : null);
  const yzYaz = (v) => (v === null ? '—' : '%' + (v >= 10 || v === 0 ? Math.round(v) : v.toFixed(1)).toString().replace('.', ','));
  const tl = (v) => (v > 0 && v < 10 ? v.toFixed(1).replace('.', ',') : Math.round(v || 0).toLocaleString('tr-TR')) + ' TL';
  const say = (v) => Number(v || 0).toLocaleString('tr-TR');

  // seçili süzgeçlerden geçen oyuncular
  function suz(x, haric, kaynak) {
    const s = veri.soz, d = durum;
    const ilk = veri.gunler.length - d.donem;
    return (kaynak || veri.oyuncular).filter((o) => o[0] >= ilk && (d.kitle !== 'reklam' || iosOzel() || veri.gunler[o[0]] >= KAYNAK_ILK)
      && (d.kitle === 'hepsi' || iosOzel() || REKLAM_KANAL.has(s.kanal[o[3]]) === (d.kitle === 'reklam'))
      && (haric === 'platform' || !d.platform || s.platform[o[1]] === d.platform)
      && (haric === 'ulke' || !d.ulke || s.ulke[o[2]] === d.ulke)
      && (haric === 'kanal' || !d.kanal || s.kanal[o[3]] === d.kanal)
      && (haric === 'kampanya' || !d.kampanya || (o[4] >= 0 && s.kampanya[o[4]] === d.kampanya)));
  }
  // bir grup: { o: oyuncular, h: harcama satırları }. i = gün sırası (veri.donusGunleri). Yalnız kayıt + N. günü BİTMİŞ kayıt günleri sayılır (dönüş, gelir ve harcama aynı günler).
  function olc(g, i) {
    const n = veri.donusGunleri[i], son = veri.gunler.length - 2 - n; let a = 0, b = 0, ge = 0, ha = 0;      // son: bu sıraya kadar olan kayıt günlerinin N. günü bitti
    for (const o of g.o) { if (o[0] > son) continue; b++; if (o[5] & (1 << i)) a++; if (o[6]) ge += o[6][i]; }
    for (const x of g.h) if (x[0] <= son) ha += x[5];
    return { a, b, ge, ha, bitti: son >= veri.gunler.length - durum.donem };
  }
  const toplamlar = (g) => { let ge = 0, ha = 0; for (const o of g.o) if (o[6]) ge += o[6][o[6].length - 1]; for (const x of g.h) ha += x[5]; return { ge, ha }; };
  const roas = (ge, ha) => (ha >= 1 ? (100 * ge) / ha : null);
  const roasSinif = (v) => (v === null ? '' : v >= 100 ? ' iyi' : '');
  // renk: dönüş 40+ → koyu mor; ROAS 100+ → koyu yeşil
  const renk = (v, tur) => { if (v === null) return ''; const t = Math.max(0, Math.min(1, v / (tur === 'roas' ? 100 : 40))), koyu = t > 0.6;
    return 'background:rgba(' + (tur === 'roas' ? '22,128,84,' : '91,63,208,') + (0.06 + t * 0.78).toFixed(2) + ');color:' + (koyu ? '#fff' : 'var(--yazi)'); };
  function hucre(g, i, enAz = 1) {
    const s = olc(g, i), d = yz(s.a, s.b), r = s.b ? roas(s.ge, s.ha) : null; if (!s.b) return '<td class="gd-bos">·</td>';
    const ip = say(s.a) + ' / ' + say(s.b) + ' kişi · gelir ' + tl(s.ge) + ' · harcama ' + tl(s.ha), az = s.b < enAz ? ' gd-az' : '', sifir = veri.donusGunleri[i] === 0;
    if (durum.olcu === 'roas') return '<td class="gd-h' + az + '" style="' + renk(r, 'roas') + '" title="' + ip + '">' + yzYaz(r) + '</td>';
    const st = sifir ? '' : renk(d);
    if (durum.olcu === 'donus') return '<td class="gd-h' + az + '" style="' + st + '" title="' + ip + '">' + yzYaz(d) + '</td>';
    return '<td class="gd-iki' + az + '" title="' + ip + '"><span style="' + st + '">' + yzYaz(d) + '</span><span class="r" style="' + renk(r, 'roas') + '">' + yzYaz(r) + '</span></td>';
  }
  const paraHucre = (g) => { const t = toplamlar(g), r = g.o.length ? roas(t.ge, t.ha) : null; return '<td>' + (t.ha > 0 ? tl(t.ha) : '—') + '</td><td>' + (t.ha > 0 && g.o.length ? tl(t.ha / g.o.length) : '—') + '</td><td>' + (g.o.length ? tl(t.ge) : '—') + '</td><td class="gd-son' + roasSinif(r) + '"><b>' + yzYaz(r) + '</b></td>'; };
  const basliklar = () => veri.donusGunleri.map((n) => '<th>' + n + '. gün</th>').join('') + '<th>Harcama</th><th>Kişi başı</th><th>Gelir</th><th>ROAS<br>bugüne dek</th>';
  const lejant = () => (durum.olcu === 'iki' ? '<p class="gd-lejant"><i class="m"></i>üstte geri dönüş <i class="y"></i>altta ROAS</p>' : '');

  function secenekler(tur, haric) {
    const l = suz(null, haric), m = new Map();
    for (const o of l) { const i = tur === 'platform' ? o[1] : tur === 'ulke' ? o[2] : tur === 'kanal' ? o[3] : o[4]; if (i < 0) continue; const v = veri.soz[tur][i]; m.set(v, (m.get(v) || 0) + 1); }
    return [...m].sort((a, b) => b[1] - a[1]);
  }
  const adi = (tur, v) => (tur === 'platform' ? AD.platform[v] || v : tur === 'ulke' ? ulkeAd(v) : tur === 'kanal' ? (veri.kanalAd[v] || v) : v);

  function suzgecHtml() {
    const e = A.esc, sec = (tur, bas) => {
      const l = secenekler(tur, tur), d = durum[tur];
      if (d && !l.some(([v]) => v === d)) l.push([d, 0]);
      return '<label class="gd-sec"><span>' + bas + '</span><select data-gd="' + tur + '"><option value="">Hepsi</option>' + l.map(([v, n]) => '<option value="' + e(v) + '"' + (v === d ? ' selected' : '') + '>' + e(adi(tur, v)) + ' (' + say(n) + ')</option>').join('') + '</select></label>';
    };
    return '<div class="secici gd-kitle" role="group" aria-label="Kitle">' + [['reklam', 'Reklamla gelenler'], ['organik', 'Reklamsız gelenler'], ['hepsi', 'Hepsi']].map(([k, a]) => '<button type="button" data-gd-kitle="' + k + '" class="' + (durum.kitle === k ? 'secili' : '') + '">' + a + '</button>').join('') + '</div>'
      + '<div class="secici gd-donem" role="group" aria-label="Kayıt dönemi">' + [[7, '7 gün'], [14, '14 gün'], [30, '30 gün'], [60, '60 gün'], [90, '90 gün']].filter(([n]) => n <= veri.gunler.length).map(([n, a]) => '<button type="button" data-gd-donem="' + n + '" class="' + (durum.donem === n ? 'secili' : '') + '">' + a + '</button>').join('') + '</div>'
      + '<div class="secici gd-platform" role="group" aria-label="Platform">' + [['', 'Tümü'], ['android', 'Android'], ['ios', 'iPhone']].map(([k, a]) => '<button type="button" data-gd-platform="' + k + '" data-gd-p="1" class="' + ((durum.platform || '') === k ? 'secili' : '') + '">' + a + '</button>').join('') + '</div>'
      + '<div class="gd-suzgec gd-uc">' + sec('ulke', 'Ülke') + sec('kanal', 'Nereden geldi') + sec('kampanya', 'Kampanya') + '</div>'
      + '<div class="secici gd-olcu" role="group" aria-label="Gösterilen">' + [['iki', 'İkisi birden'], ['donus', 'Geri dönüş'], ['roas', 'ROAS']].map(([k, a]) => '<button type="button" data-gd-olcu="' + k + '" class="' + (durum.olcu === k ? 'secili' : '') + '">' + a + '</button>').join('') + '</div>';
  }

  // BAĞLANAMAYAN HARCAMA (26.12, Onur onayı): oyuncusu görünmeyen harcama "Reklamla gelenler" ROAS'ına girmez, ayrı yazılır.
  //   = iPhone harcaması (Apple kuralı: oyuncu kampanyaya bağlanamaz; Apple Ads dahil) + verinin tamamında tek oyuncusu olmayan kampanya (ör. tıklama kampanyası).
  let kmpVar = null;
  // PLATFORM DÜĞMELERİ (27.12, Onur: "android ios tümü diye de bölelim"). iPhone + "Reklamla gelenler": Apple reklamla geleni ayırmaya izin vermediği için tüm iPhone oyuncuları ÷ tüm iPhone reklam harcaması gösterilir.
  function iosOzel() { return durum.platform === 'ios' && durum.kitle === 'reklam'; }
  function bagliMi(x) {
    if (!kmpVar) { kmpVar = new Set(); for (const o of veri.oyuncular) if (o[4] >= 0) kmpVar.add(o[4]); }
    const s = veri.soz; if (!REKLAM_KANAL.has(s.kanal[x[3]])) return false;
    if (x[1] >= 0 && s.platform[x[1]] === 'ios') return false;
    return x[4] < 0 || kmpVar.has(x[4]);
  }
  function harcamaAyir() {
    const hepsi = suz(null, null, veri.harcama || []);
    if (iosOzel()) return { h: hepsi, tum: hepsi };
    if (durum.kitle !== 'reklam') return { h: durum.kitle === 'organik' ? [] : hepsi, tum: durum.kitle === 'organik' ? [] : hepsi };
    return { h: hepsi.filter(bagliMi), tum: hepsi };
  }
  function kitleNot() {
    if (iosOzel()) return '<p class="gd-uyari gd-disari">iPhone\'da reklamla gelen oyuncu ayrılamıyor (Apple kuralı). Burada <b>bütün iPhone oyuncuları</b> ÷ <b>bütün iPhone reklam harcaması</b> var; kendi bulup indirenler de içinde, gerçek reklam ROAS\'ı bundan düşüktür.</p>';
    if (durum.kitle === 'hepsi') return '<p class="gd-uyari">Hepsi: reklamsız gelenler de içinde. 27 Aralık’tan önce gelenlerin hangi reklamdan geldiği bilinmediği için Jetfold’da açılışta bu görünür; o günden sonrası için “Reklamla gelenler”i seç. Reklamlar 22 Aralık’ta başladı: daha uzun dönem seçince reklamsız günlerin geliri de sayılır ve ROAS olduğundan yüksek görünür.</p>';
    if (durum.kitle === 'organik') return '<p class="not gd-kitle-not">Reklamsız gelenler: mağazadan kendi bulanlar, kaynağı belli olmayanlar ve iPhone\'da ayrılamayanlar. Harcama yok, ROAS hesaplanmaz.</p>';
    const ilk = veri.gunler.length - durum.donem, s = veri.soz, m = new Map(); let disari = 0;
    for (const x of veri.harcama || []) { if (x[0] < ilk || veri.gunler[x[0]] < KAYNAK_ILK || bagliMi(x)) continue; const kn = s.kanal[x[3]];
      const ad = kn === 'appstore' ? 'iPhone\'daki Google / Meta / TikTok' : kn === 'apple' ? 'Apple Ads' : x[4] >= 0 ? s.kampanya[x[4]] : (veri.kanalAd[kn] || kn);
      m.set(ad, (m.get(ad) || 0) + x[5]); disari += x[5]; }
    return '<p class="not gd-kitle-not">Yalnız reklamla geldiği bilinen oyuncular ve o oyuncuları getiren reklamların harcaması. Kaynak bilgisi 27 Aralık’ta başladı: önceki günler burada yok, onlar için “Hepsi”ne bak.</p>'
      + (disari >= 1 ? '<p class="gd-uyari gd-disari">Oyuncusu görünmeyen harcama <b>' + tl(disari) + '</b> ROAS\'a girmedi: ' + [...m].sort((a, b) => b[1] - a[1]).map(([a, v]) => A.esc(a) + ' ' + tl(v)).join(' · ') + '. iPhone\'da Apple oyuncunun hangi reklamdan geldiğini vermiyor; tıklama kampanyası kurulum saymıyor.</p>' : '');
  }

  function eksikNot() {
    const ilk = veri.gunler.length - durum.donem, m = new Map(); for (const [i, k] of veri.harcamaEksik || []) if (i >= ilk) m.set(k, (m.get(k) || 0) + 1);
    return m.size ? '<p class="gd-uyari">Harcama raporu eksik: ' + [...m].map(([k, n]) => A.esc(k) + ' ' + n + ' gün').join(', ') + '. O günlerin harcaması sayılamadığı için ROAS olduğundan yüksek görünebilir.</p>' : '';
  }
  function ozetHtml(g) {
    const t = toplamlar(g), rt = roas(t.ge, t.ha);
    const kutu = (n, i) => { const s = olc(g, i), d = yz(s.a, s.b), r = roas(s.ge, s.ha);
      return '<div class="gd-kutu"><div class="et">' + n + '. gün</div>' + (s.b || s.ha ? (durum.olcu !== 'roas' ? '<div class="d">' + yzYaz(d) + '</div><div class="alt">' + say(s.a) + ' / ' + say(s.b) + ' kişi</div>' : '')
        + (durum.olcu !== 'donus' ? '<div class="d r">' + yzYaz(r) + '</div><div class="alt">' + tl(s.ge) + ' / ' + tl(s.ha) + '</div>' : '') : '<div class="d">—</div><div class="alt">daha gelmedi</div>') + '</div>'; };
    return '<section class="kart gd-ozet"><div class="kart-bas"><h2>' + A.ik('gecmis') + 'Geri dönüş ve ROAS</h2><span class="rozet gri">' + say(g.o.length) + ' kayıt</span></div><div class="kart-govde">'
      + '<div class="gd-para"><span>Harcama <b>' + tl(t.ha) + '</b></span><span>Gelir <b>' + tl(t.ge) + '</b></span><span>ROAS bugüne dek <b>' + yzYaz(rt) + '</b></span></div>'
      + '<div class="gd-kutular">' + veri.donusGunleri.map(kutu).join('') + '</div>' + (durum.olcu === 'iki' ? '<p class="gd-lejant"><i class="m"></i>geri dönüş (dönen / kayıt) <i class="y"></i>ROAS (gelir / harcama)</p>' : '') + ayniGrupHtml(g) + eksikNot() + '</div></section>';
  }

  // AYNI GRUP (26.12, Onur: "günler üst üste eklenmemiş gibi"): kutular her gün için FARKLI kayıt günlerini sayar (N. günü dolanlar), o yüzden 7. gün 3. günden düşük görünebilir.
  //   Burada her satır TEK grup: o grubun parası gün gün birikerek gider.
  function ayniGrupHtml(g) {
    if (durum.olcu === 'donus') return '';
    const L = veri.gunler.length, D = veri.donusGunleri, satir = [];
    for (let j = D.length - 1; j >= 1 && satir.length < 4; j--) {
      const son = L - 2 - D[j]; if (son < L - durum.donem) continue;
      const o = g.o.filter((x) => x[0] <= son), ha = g.h.filter((x) => x[0] <= son).reduce((t, x) => t + x[5], 0); if (o.length < 10 || ha < 1) continue;      // 1-2 kişilik ya da harcamasız grup gösterilmez
      const hc = D.map((n, i) => { if (i > j) return '<td class="gd-bos">·</td>'; const ge = o.reduce((t, x) => t + (x[6] ? x[6][i] : 0), 0), r = roas(ge, ha); return '<td class="gd-h' + roasSinif(r) + '" title="' + tl(ge) + ' / ' + tl(ha) + '">' + yzYaz(r) + '<span class="gd-alt">' + tl(ge) + '</span></td>'; }).join('');
      satir.push('<tr><td class="sol"><b>' + D[j] + ' günü dolanlar</b><span class="gd-alt">' + gunAy(veri.gunler[son]) + '\'a dek kayıt · ' + say(o.length) + ' kişi · ' + tl(ha) + '</span></td>' + hc + '</tr>');
    }
    if (!satir.length) return '';
    return '<h3 class="gd-ara">Aynı grup, gün gün biriken ROAS</h3><div class="gd-kaydir"><table class="gd-tablo gd-ayni"><thead><tr><th class="sol">Grup</th>' + D.map((n) => '<th>' + n + '. gün</th>').join('') + '</tr></thead><tbody>' + satir.join('') + '</tbody></table></div>'
      + '<p class="not">Her satır tek grup: soldan sağa para birikir, azalmaz. Üstteki kutular ise her gün için o günü dolmuş bütün kayıtları sayar; gruplar farklı olduğu için 7. gün 3. günden düşük çıkabilir.</p>';
  }

  function tabloHtml(g) {
    const satirlar = [], ilk = veri.gunler.length - durum.donem;
    for (let i = veri.gunler.length - 1; i >= ilk; i--) {
      const gl = { o: g.o.filter((o) => o[0] === i), h: g.h.filter((x) => x[0] === i) }; if (!gl.o.length && !gl.h.length) continue;
      satirlar.push('<tr><td class="sol"><b>' + gunAy(veri.gunler[i]) + '</b> <span class="soluk">' + haftaGunu(veri.gunler[i]) + '</span></td><td>' + say(gl.o.length) + '</td>' + veri.donusGunleri.map((n, j) => hucre(gl, j, 5)).join('') + paraHucre(gl) + '</tr>');
    }
    const top = '<tr class="gd-top"><td class="sol"><b>Hepsi</b></td><td><b>' + say(g.o.length) + '</b></td>' + veri.donusGunleri.map((n, j) => hucre(g, j)).join('') + paraHucre(g) + '</tr>';
    return '<section class="kart"><div class="kart-bas"><h2>' + A.ik('takvim') + 'Gün gün</h2></div><div class="kart-govde">' + lejant() + '<div class="gd-kaydir"><table class="gd-tablo"><thead><tr><th class="sol">Kayıt günü</th><th>Kayıt</th>' + basliklar() + '</tr></thead><tbody>' + top + satirlar.join('') + '</tbody></table></div>'
      + '<p class="not">Her satır o gün kaydolanlar. "·" = o gün daha gelmedi. 5 kişiden az kayıtlı satırlar soluk.</p></div></section>';
  }

  // KIRILIM SIRALAMA (26.12, Onur: "tabloda tıklayınca sıralama yapayım"): başlığa tıkla → o sütuna göre; yine tıkla → ters. Boş değerler hep altta.
  function siraDeger(k, gl) {
    const c = durum.sira;
    if (c === 'ad') return k === '__yok' ? null : adi(durum.kirilim, k).toLocaleLowerCase('tr');
    if (c === 'kayit') return gl.o.length;
    if (c === 'kb') { const t = toplamlar(gl); return t.ha > 0 && gl.o.length ? t.ha / gl.o.length : null; }
    if (c === 'harcama' || c === 'gelir' || c === 'roas') { const t = toplamlar(gl); return c === 'harcama' ? (t.ha > 0 ? t.ha : null) : c === 'gelir' ? (gl.o.length ? t.ge : null) : (gl.o.length ? roas(t.ge, t.ha) : null); }
    const i = Number(c.slice(1)), x = olc(gl, i); if (!x.bitti) return null;
    return durum.olcu === 'roas' ? roas(x.ge, x.ha) : yz(x.a, x.b);
  }
  const siraBas = (k, yazi, sinif) => '<th' + (sinif ? ' class="' + sinif + '"' : '') + '><button type="button" class="gd-sira' + (durum.sira === k ? ' secili' : '') + '" data-gd-sira="' + k + '" title="Sırala">' + yazi + (durum.sira === k ? ' <i>' + (durum.yon < 0 ? '▼' : '▲') + '</i>' : '') + '</button></th>';

  function kirilimHtml(g) {
    const tur = durum.kirilim, e = A.esc, m = new Map(), al = (k) => { let v = m.get(k); if (!v) m.set(k, v = { o: [], h: [] }); return v; }, SN = { platform: 1, ulke: 2, kanal: 3, kampanya: 4 }[tur];
    const ad = (x) => (x[SN] < 0 ? '__yok' : veri.soz[tur][x[SN]]);
    for (const o of g.o) al(ad(o)).o.push(o); for (const x of g.h) al(ad(x)).h.push(x);
    const YOK = { kampanya: 'Kampanyasız', ulke: 'Ülkesi belli olmayan harcama', platform: 'Platformu belli olmayan harcama', kanal: 'Bilinmiyor' }[tur];
    const sd = new Map([...m].map(([k, gl]) => [k, siraDeger(k, gl)])), bosMu = (v) => v === null || v === undefined;
    const satir = [...m].sort((a, b) => { const x = sd.get(a[0]), y = sd.get(b[0]);
      if (bosMu(x) !== bosMu(y)) return bosMu(x) - bosMu(y);
      const f = bosMu(x) ? 0 : typeof x === 'string' ? x.localeCompare(y, 'tr') : x - y;
      return f * durum.yon || (a[0] === '__yok') - (b[0] === '__yok') || b[1].o.length - a[1].o.length || b[1].h.length - a[1].h.length; })
      .map(([k, gl]) => '<tr><td class="sol gd-ad' + (tur === 'kampanya' ? ' gd-uzun' : '') + '">' + (k === '__yok' ? '<span class="soluk">' + YOK + '</span>' : e(adi(tur, k))) + '</td><td>' + say(gl.o.length) + '</td>' + veri.donusGunleri.map((n, j) => hucre(gl, j, 10)).join('') + paraHucre(gl) + '</tr>');
    const sek = [['ulke', 'Ülke'], ['kanal', 'Nereden geldi'], ['kampanya', 'Kampanya'], ['platform', 'Platform']];
    return '<section class="kart"><div class="kart-bas"><h2>' + A.ik('dunya') + 'Kırılım</h2></div><div class="kart-govde"><div class="secici gd-kirilim" role="group" aria-label="Kırılım">' + sek.map(([k, a]) => '<button type="button" data-gd-kirilim="' + k + '" class="' + (tur === k ? 'secili' : '') + '">' + a + '</button>').join('') + '</div>'
      + lejant() + '<div class="gd-kaydir"><table class="gd-tablo"><thead><tr>' + siraBas('ad', e(sek.find((x) => x[0] === tur)[1]), 'sol') + siraBas('kayit', 'Kayıt') + veri.donusGunleri.map((n, j) => siraBas('g' + j, n + '. gün')).join('') + siraBas('harcama', 'Harcama') + siraBas('kb', 'Kişi başı') + siraBas('gelir', 'Gelir') + siraBas('roas', 'ROAS<br>bugüne dek') + '</tr></thead><tbody>' + satir.join('') + '</tbody></table></div>'
      + '<p class="not">' + (tur === 'kampanya' && durum.kitle === 'reklam' ? 'Kampanya tablosunda oyuncusu görünmeyen kampanyalar da harcamasıyla durur (ROAS —). ' : '') + 'Sıralamak için sütun başlığına dokun; yine dokununca ters döner. 10 kişiden az kayıtlı satırlar soluk. "—" = harcama yok ya da bağlanamadı.' + (tur === 'kampanya' ? ' ' + e(veri.not.kampanya) : tur === 'kanal' ? ' ' + e(veri.not.appstore) : tur === 'ulke' ? ' Ülke harcaması kampanya adındaki ülkeden okunur.' : '') + '</p></div></section>';
  }

  function ciz() {
    const ic = document.getElementById('gdGovde'); if (!ic || !veri) return;
    const kay = [...ic.querySelectorAll('.gd-kaydir')].map((x) => x.scrollLeft), ha = harcamaAyir(), g = { o: suz(), h: ha.h }, gTum = { o: g.o, h: ha.tum };
    ic.innerHTML = suzgecHtml() + kitleNot() + ozetHtml(g) + kirilimHtml(durum.kirilim === 'kampanya' ? gTum : g) + tabloHtml(g)
      + '<p class="not">' + A.esc(veri.not.roas) + '</p><p class="not">' + A.esc(veri.not.tanim) + ' ' + A.esc(veri.not.kohort) + ' ' + A.esc(veri.not.sinir) + '</p>'
      + '<p class="not">Hesap: ' + new Date(veri.hesaplandi).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) + (veri.onbellek ? ' (30 dk saklanır)' : '') + ' · <button type="button" class="metin-dugme" data-gd-yenile="1">Yenile</button></p>';
    ic.querySelectorAll('.gd-kaydir').forEach((x, i) => { x.scrollLeft = kay[i] || 0; });
  }

  async function al(taze) {
    const p = A.getir('/api/jfp/pano-geri-donus', taze ? { gun: 90, taze: 1 } : { gun: 90 });
    yukleniyor = p; const j = await p; if (yukleniyor !== p) return; if (!j || !j.ok) throw new Error((j && j.mesaj) || 'veri yok');
    veri = j; kmpVar = null; if (durum.donem > veri.gunler.length) durum.donem = veri.gunler.length;
  }

  async function ac(ic, a) {
    A = a;
    ic.innerHTML = '<div id="gdGovde"><div class="yukleniyor">Yükleniyor…</div></div>';
    try { await al(false); if (A.ekranNo() !== A.no) return; ciz(); }
    catch (e) { if (A.YetkiHata && e instanceof A.YetkiHata) return A.girisGoster('Anahtar geçersiz.'); const g = document.getElementById('gdGovde'); if (g) g.innerHTML = '<div class="hata-kutu">Veri alınamadı: ' + A.esc(e.message) + '</div>'; }
  }

  document.addEventListener('change', (e) => { const s = e.target.closest && e.target.closest('[data-gd]'); if (!s || !veri) return; durum[s.dataset.gd] = s.value; sakla(); ciz(); });
  document.addEventListener('click', async (e) => {
    const t = e.target.closest && e.target.closest('[data-gd-donem],[data-gd-olcu],[data-gd-kirilim],[data-gd-yenile],[data-gd-sira],[data-gd-kitle],[data-gd-p]'); if (!t || !veri) return;
    if (t.dataset.gdP) { durum.platform = t.dataset.gdPlatform || ''; durum.kanal = ''; durum.kampanya = ''; durum.ulke = ''; }
    else if (t.dataset.gdDonem) durum.donem = Number(t.dataset.gdDonem);
    else if (t.dataset.gdOlcu) durum.olcu = t.dataset.gdOlcu;
    else if (t.dataset.gdKitle) { durum.kitle = t.dataset.gdKitle; durum.kanal = ''; durum.kampanya = ''; }
    else if (t.dataset.gdKirilim) durum.kirilim = t.dataset.gdKirilim;
    else if (t.dataset.gdSira) { const k = t.dataset.gdSira; if (durum.sira === k) durum.yon = -durum.yon; else { durum.sira = k; durum.yon = k === 'ad' ? 1 : -1; } }
    else if (t.dataset.gdYenile) { t.disabled = true; try { await al(true); } catch (er) { /* eski veri kalır */ } }
    sakla(); ciz();
  });
  window.PanoGeriDonus = { ciz: ac };
})();
