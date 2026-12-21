/* PANO TASARIM 3 — yeni panonun tarayıcı hesapları (DOM yok; Node testinde de çalışır): tarih aralığı, sayı ve tarih yazımı,
   karşılaştırma cümleleri, oyuncu kartının kendi tarihindeki sayıları.
   Tarih kuralı sunucuyla (lib/ekran.mjs ekranAralik) birebir aynı: Türkiye günü (UTC+3); bugün her aralığa DAHİL; 7 gün = bugün ve önceki 6 gün;
   önceki dönem = aynı uzunlukta, hemen önceki günler. */
(function (kok) {
  'use strict';
  const SAAT_FARK = 3 * 3600000, EN_UZUN = 92, EN_ESKI = 180;
  const AY = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const AY_UZUN = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const GUN_AD = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

  const gunTr = (ms) => new Date(ms + SAAT_FARK).toISOString().slice(0, 10);
  const gunEkle = (g, n) => new Date(Date.parse(g + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const gunGecerli = (g) => typeof g === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(g) && gunEkle(g, 0) === g;
  const gunListe = (lo, hi) => { const l = []; for (let g = lo; g <= hi; g = gunEkle(g, 1)) l.push(g); return l; };
  const gunFark = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);

  // r: { tur: 'bugun'|'dun'|'7'|'30' } ya da { tur: 'ozel', bas, bit } → { tur, bas, bit, n, gunler, onceki:{bas,bit,n,gunler} } | { hata }
  function aralik(r, bugun) {
    const tur = r && r.tur ? String(r.tur) : '7';
    let bas, bit;
    if (tur === 'ozel') {
      bas = r.bas; bit = r.bit;
      if (!gunGecerli(bas) || !gunGecerli(bit)) return { hata: 'Tarih geçersiz.' };
      if (bas > bit) return { hata: 'Başlangıç bitişten sonra olamaz.' };
      if (bit > bugun) return { hata: 'Bitiş bugünden ileri olamaz.' };
      if (bas < gunEkle(bugun, -EN_ESKI)) return { hata: 'En çok ' + EN_ESKI + ' gün geriye gidilir.' };
      if (gunFark(bas, bit) + 1 > EN_UZUN) return { hata: 'Aralık en çok ' + EN_UZUN + ' gün olabilir.' };
    } else if (tur === 'bugun') { bas = bit = bugun; }
    else if (tur === 'dun') { bas = bit = gunEkle(bugun, -1); }
    else if (tur === '7' || tur === '30') { bit = bugun; bas = gunEkle(bugun, 1 - Number(tur)); }
    else return { hata: 'Aralık geçersiz.' };
    const gunler = gunListe(bas, bit), n = gunler.length, obit = gunEkle(bas, -1), obas = gunEkle(bas, -n);
    return { tur, bas, bit, n, gunler, bugunDahil: bit === bugun, onceki: { bas: obas, bit: obit, n, gunler: gunListe(obas, obit) } };
  }
  // sunucu sorgusu
  const sorgu = (r) => (r.tur === 'ozel' ? { bas: r.bas, bit: r.bit } : { aralik: r.tur });
  const anahtar = (r) => (r.tur === 'ozel' ? r.bas + '_' + r.bit : r.tur);
  const esit = (a, b) => !!a && !!b && anahtar(a) === anahtar(b);

  /* ── yazım ── */
  const sayi = (n, k = 0) => (n === null || n === undefined || !Number.isFinite(Number(n)) ? '—' : Number(n).toLocaleString('tr-TR', { minimumFractionDigits: k, maximumFractionDigits: k }));
  const tl = (n, kesir) => { if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—'; const k = kesir === undefined ? (Math.abs(n) < 100 && Math.round(n) !== n ? 2 : 0) : kesir; return sayi(n, k) + ' TL'; };
  const tl2 = (n) => tl(n, 2);
  const yuzde = (n, k) => (n === null || n === undefined ? '—' : '%' + sayi(n, k === undefined ? (Math.abs(n) < 10 && Math.round(n * 10) % 10 !== 0 ? 1 : 0) : k));
  const gunAy = (g) => Number(g.slice(8, 10)) + ' ' + AY[Number(g.slice(5, 7)) - 1];
  const gunAyUzun = (g) => Number(g.slice(8, 10)) + ' ' + AY_UZUN[Number(g.slice(5, 7)) - 1];
  const gunAd = (g) => GUN_AD[new Date(g + 'T00:00:00Z').getUTCDay()];
  function aralikYazi(bas, bit, uzun) {
    const A = uzun ? AY_UZUN : AY, d = (g) => Number(g.slice(8, 10)), a = (g) => A[Number(g.slice(5, 7)) - 1], y = (g) => g.slice(0, 4);
    if (bas === bit) return d(bas) + ' ' + a(bas) + ' ' + y(bas);
    if (bas.slice(0, 7) === bit.slice(0, 7)) return d(bas) + ' – ' + d(bit) + ' ' + a(bit) + ' ' + y(bit);
    if (y(bas) === y(bit)) return d(bas) + ' ' + a(bas) + ' – ' + d(bit) + ' ' + a(bit) + ' ' + y(bit);
    return d(bas) + ' ' + a(bas) + ' ' + y(bas) + ' – ' + d(bit) + ' ' + a(bit) + ' ' + y(bit);
  }
  function aralikKisa(bas, bit) {      // yılsız: "11–16 Aralık", "16 Aralık"
    const d = (g) => Number(g.slice(8, 10)), a = (g) => AY_UZUN[Number(g.slice(5, 7)) - 1];
    if (bas === bit) return d(bas) + ' ' + a(bas);
    return bas.slice(0, 7) === bit.slice(0, 7) ? d(bas) + '–' + d(bit) + ' ' + a(bit) : d(bas) + ' ' + a(bas) + ' – ' + d(bit) + ' ' + a(bit);
  }
  // gün listesini kısa yaz: ["2026-12-16","2026-12-17"] → "16–17 Ara"; aralıklı ise virgülle
  function gunlerYazi(l) {
    if (!l || !l.length) return '';
    const p = []; let a = l[0], b = l[0];
    for (let i = 1; i <= l.length; i++) { if (i < l.length && l[i] === gunEkle(b, 1)) { b = l[i]; continue; } p.push(a === b ? gunAy(a) : (a.slice(0, 7) === b.slice(0, 7) ? Number(a.slice(8, 10)) + '–' + gunAy(b) : gunAy(a) + ' – ' + gunAy(b))); if (i < l.length) { a = b = l[i]; } }
    return p.join(', ');
  }
  const etiket = (r) => (r.tur === 'bugun' ? 'Bugün' : r.tur === 'dun' ? 'Dün' : r.tur === '7' ? '7 gün' : r.tur === '30' ? '30 gün' : r.bas === r.bit ? gunAy(r.bas) : gunAy(r.bas) + ' – ' + gunAy(r.bit));
  // "Önceki 7 güne göre" / "Düne göre" / "Önceki güne göre"
  function oncekiAd(ar, hal) {      // hal: 'e' (yönelme: -e göre), 'de' (bulunma), 'yalin'
    const n = ar.n;
    if (ar.tur === 'bugun') return hal === 'e' ? 'Düne' : hal === 'de' ? 'Dün' : 'Dün';
    if (n === 1) return hal === 'e' ? 'Önceki güne' : hal === 'de' ? 'Önceki gün' : 'Önceki gün';
    return hal === 'e' ? 'Önceki ' + n + ' güne' : hal === 'de' ? 'Önceki ' + n + ' günde' : 'Önceki ' + n + ' gün';
  }

  /* ── karşılaştırma ── */
  // es: sunucunun karşılaştırma nesnesi ({ cur, onc, yuzde, fark, tam, kismi }) → { yon: 'artti'|'azaldi'|'ayni'|null, yuzde, fark }
  function degisim(cur, onc) {
    if (cur === null || cur === undefined || onc === null || onc === undefined) return { yon: null };
    const f = cur - onc;
    if (Math.abs(f) < 1e-9) return { yon: 'ayni', fark: 0, yuzde: 0 };
    return { yon: f > 0 ? 'artti' : 'azaldi', fark: f, yuzde: onc ? (100 * f) / Math.abs(onc) : null };
  }
  // kısmi karşılaştırma notu: [{ad, gun, cur:[...]}] → "TikTok yalnız 2 gün, Google 1 gün karşılaştırıldı (öbür günlerde rapor yok)."
  function kismiNot(es, n) {
    if (!es || es.tam || !es.kismi || !es.kismi.length) return '';
    const yok = es.kismi.filter((k) => !k.gun).map((k) => k.ad), az = es.kismi.filter((k) => k.gun).map((k) => k.ad + ' ' + k.gun + (n ? '/' + n : '') + ' gün');
    return [az.length ? 'Yalnız iki dönemde de raporu olan günler karşılaştırıldı: ' + az.join(', ') + '.' : '', yok.length ? yok.join(' ve ') + ' karşılaştırmaya girmedi (raporu henüz yok).' : ''].filter(Boolean).join(' ');
  }
  // eksik: [{ad, gunler}] → "Rapor yok: App Store 16–17 Ara · AdMob 17 Ara"
  const eksikYazi = (l) => (l && l.length ? 'Rapor yok: ' + l.map((x) => x.ad + ' ' + gunlerYazi(x.gunler)).join(' · ') : '');

  /* ── oyuncu kartı: kendi tarihindeki sayılar (kart.gun: { 'YYYY-AA-GG': [deneme, geçilen, geçiş, ödüllü izledi, satın, bant] }) ── */
  function kartDonem(kart, ar) {
    // e: [deneme, geçilen bölüm, geçiş gördü, ödüllü izledi, satın alma, bant gördü]; reklam = geçiş + ödüllü (sonuna kadar) + bant
    // e[6] reklam TL (AdMob dağıtımı, yoksa oyunun ölçümü), e[7] satın alma TL (ortalama net fiyat) — eski yanıtlarda yok: 0
    const top = (gl) => { const t = [0, 0, 0, 0, 0, 0, 0, 0]; let gun = 0; for (const g of gl) { const e = kart.gun && kart.gun[g]; if (!e) continue; gun += e[0] > 0 ? 1 : 0; for (let i = 0; i < 8; i++) t[i] += Number(e[i]) || 0; }
      return { deneme: t[0], gecti: t[1], gecis: t[2], odullu: t[3], satin: t[4], bant: t[5], reklam: t[2] + t[3] + t[5], odulsuz: t[2] + t[5], reklamTl: t[6], satinTl: t[7], kazancTl: t[6] + t[7], gun }; };
    const c = top(ar.gunler), o = top(ar.onceki.gunler);
    const kayitli = !kart.kayitGunu || kart.kayitGunu <= ar.onceki.bit;      // önceki dönemin sonunda kayıtlı mıydı
    // önceki dönemde (ve öncesinde) hiç oynama kaydı yoksa 0 sayılmaz: oyuncu kayıt paylaşmamış olabilir
    const oynadigi = Object.keys(kart.gun || {}).filter((g) => Number(kart.gun[g][0]) > 0).sort(), ilkOyun = oynadigi[0] || null;
    const veriVar = !!ilkOyun && ilkOyun <= ar.onceki.bit;
    return { ...c, onceki: kayitli && veriVar ? o : null, oncekiNeden: !kayitli ? 'kayit' : !veriVar ? 'veri' : null, ilkOyun };
  }

  /* ── bölüm akışı yazısı ── */
  const sonucAd = (s) => (s === 'kazandi' ? 'Geçti' : s === 'kaybetti' ? 'Kaybetti' : 'Bıraktı');
  const modAd = (m) => (m === 'normal' ? '' : m === 'gunluk' ? 'Günlük görev' : m === 'kule' ? 'Kule' : m === 'turnuva' ? 'Turnuva' : m === 'usta' ? 'Usta' : m);

  // PANO ÖLÇÜM 1: kampanya durum sayacı ve kurulum başı toplamına girmeyenlerin nedenleri (sunucu kampanya.sayac / kampanya.toplam.disari)
  const DURUM_AD = { iyi: 'iyi', pahali: 'pahalı', tiklama: 'tıklama kampanyası', az: 'yorum için az kurulum', sifir: 'kurulum yok', olcmez: 'ölçülemiyor' };
  function sayacYazi(s) { const p = []; for (const d of ['iyi', 'pahali', 'az', 'tiklama', 'sifir', 'olcmez']) if (s && s[d]) p.push(s[d] + ' ' + DURUM_AD[d]); return p.join(', ') || 'Kampanya yok'; }
  function disariNot(d, tlYaz) {
    if (!d || !d.sayi) return '';
    const p = [];
    if (d.acan && d.acan.sayi) p.push(d.acan.sayi + ' kampanyada yalnız oynayan ölçülüyor');
    if (d.tiklama && d.tiklama.sayi) p.push(d.tiklama.sayi + ' tıklama kampanyası');
    if (d.sifir && d.sifir.sayi) p.push(d.sifir.sayi + ' kampanya 0 kurulum bildirdi');
    if (d.olcmez && d.olcmez.sayi) p.push(d.olcmez.sayi + ' kampanyanın kurulumu ölçülmüyor ya da reklama bağlanmadı');
    return 'Bu toplama girmeyen ' + d.sayi + ' kampanya (' + (tlYaz ? tlYaz(d.tl) : d.tl) + '): ' + p.join(', ') + '.';
  }
  const api = { DURUM_AD, sayacYazi, disariNot, SAAT_FARK, EN_UZUN, EN_ESKI, AY, AY_UZUN, gunTr, gunEkle, gunGecerli, gunListe, gunFark, aralik, sorgu, anahtar, esit,
    sayi, tl, tl2, yuzde, gunAy, gunAyUzun, gunAd, aralikYazi, aralikKisa, gunlerYazi, etiket, oncekiAd, degisim, kismiNot, eksikYazi, kartDonem, sonucAd, modAd };
  kok.GenelHesap = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
