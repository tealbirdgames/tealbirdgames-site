# 21 Ara 2026: Jetfold'a özel "Market ve grafik" ekranı (Onur'un panosunda karşılığı yok). uyarla.py genel.js'i yazmadan önce
# yama(g) çağırır; elle de çalışır: python3 functions/_jk/arac/jf_ekran.py pano/jetfold/genel.js
import sys

def _degis(g, eski, yeni, ad):
    if eski not in g:
        sys.exit("JF EKRAN DURDU: bulunamadı: " + ad)
    return g.replace(eski, yeni, 1)

EKRAN = r"""
  /* ───────── 21 Ara 2026: Jetfold'a özel — Pul Marketi sekmeleri ve grafik kalitesi (OTA 1.0.46) ───────── */
  async function jfOzelEkran(ic, no) {
    ic.innerHTML = '<div class="ana-icerik"><div class="yukleniyor">Yükleniyor…</div></div>';
    const ar = H.aralik(sekme, bugun());
    let d; try { d = await getir('/api/jfp/jf-ozel', { bas: ar.bas, bit: ar.bit }); } catch (e) { if (no === ekranNo) ic.innerHTML = '<div class="ana-icerik"><p class="bos">' + esc(e.message || 'Okunamadı.') + '</p></div>'; return; }
    if (no !== ekranNo) return;
    const SK = { one: 'Öne çıkan', kap: 'Kaplamalar', pul: 'Pul al' }, SC = { auto: 'Otomatik', high: 'Yüksek', mid: 'Orta', low: 'Düşük' }, LV = ['Düşük', 'Orta', 'Yüksek'];
    const PF = (p) => (p === 'ios' ? 'iPhone' : p === 'android' ? 'Android' : 'Web');
    const kart = (ikon, baslik, govde) => '<section class="kart tam"><div class="kart-bas"><h2>' + ik(ikon) + '<span class="kb">' + esc(baslik) + '</span></h2></div><div class="kart-govde">' + govde + '</div></section>';
    const tablo = (bas, satir) => satir.length ? '<table class="tablo"><tr>' + bas.map((b) => '<th>' + esc(b) + '</th>').join('') + '</tr>' + satir.map((r) => '<tr>' + r.map((x) => '<td>' + esc(String(x)) + '</td>').join('') + '</tr>').join('') + '</table>' : '';
    const sk = ['one', 'kap', 'pul'].map((s) => { const r = (d.sekme || []).find((x) => x.s === s) || { n: 0, k: 0 }; return [SK[s], r.k, r.n]; });
    const skBos = sk.every((r) => !r[2]);
    const secim = ['auto', 'high', 'mid', 'low'].map((s) => { const l = (d.secim || []).filter((x) => x.s === s); const k = l.reduce((a, x) => a + x.k, 0); return [SC[s], k, l.map((x) => PF(x.pf) + ' ' + x.k).join(' · ') || '—']; });
    const oto = (d.oto || []).map((x) => [LV[x.a] || x.a, PF(x.pf), x.k, x.fps == null ? '—' : x.fps + ' kare/sn']);
    const sv = d.surum || { yeni: 0, hepsi: 0 };
    ic.innerHTML = '<div class="ana-icerik">'
      + kart('canta', '1.0.46 güncellemesi', '<p>Bu aralıkta oynayan <b>' + sv.hepsi + '</b> oyuncunun <b>' + sv.yeni + '</b> tanesi yeni Pul Marketi ve grafik kalitesi sürümünde (1.0.46 ve sonrası).</p><p class="not">Ölçüm 21 Aralık 2026’da başladı; öncesi “0” değil, “ölçülmüyordu”.</p>')
      + kart('canta', 'Pul Marketi sekmeleri', (skBos ? '<p class="bos">Bu aralıkta sekmelere dokunan olmadı.</p>' : tablo(['Sekme', 'Kişi', 'Dokunma'], sk))
        + '<p class="not">Market “Öne çıkan” sekmesiyle açılır; sayılan, oyuncunun sekmeye kendisinin dokunması. “Pul al”a bakiyedeki “+” ve “Pul al ›” düğmesiyle geçenler de bu satırda.</p>')
      + kart('grafik', 'Grafik kalitesi: oyuncunun seçtiği', (secim.some((r) => r[1]) ? tablo(['Seçim', 'Kişi', 'Platform'], secim) : '<p class="bos">Henüz Ayarlar’dan seçim yapan yok.</p>')
        + '<p class="not">Her oyuncunun bu aralığın sonundaki son seçimi. Hiç dokunmayan oyuncu Otomatik’tedir ve burada sayılmaz.</p>')
      + kart('grafik', 'Otomatik’in kendiliğinden düşürdükleri', (oto.length ? tablo(['İndiği seviye', 'Platform', 'Kişi', 'Ölçülen akıcılık'], oto) : '<p class="bos">Otomatik henüz kimseyi düşürmedi.</p>')
        + '<p class="not">Otomatik, ana ekranda birkaç saniye akıcılığı ölçer; iki saniye üst üste 45 karenin altında Orta’ya, 30’un altında Düşük’e iner. Zayıf telefonlar (2 GB RAM ya da 4 çekirdek ve altı) zaten Orta’da başlar ve burada görünmez.</p>')
      + '</div>';
    seritCiz(); guncelYaz();
  }
"""

YOL = r"""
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
      + kart('saat', 'Veri akışı', sat('Oyundan gelen son kayıt', son) + (geri == null ? '' : sat('Panonun öbür ekranlarına işlenmeyi bekleyen', geri > 0 ? geri.toLocaleString('tr-TR') + ' kayıt' : 'yok', geri > 1500 ? 'Birikme var; arkada kendiliğinden işleniyor.' : '')))
      + (t.n ? kart('kisi', 'Yeni oyuncu nereye kadar gidiyor', '<div class="orta">' + t.n + ' yeni oyuncu</div>' + sat('3. bölümü geçen', t.b3 + ' · ' + y(t.b3, t.n)) + sat('6. bölümü geçen', t.b6 + ' · ' + y(t.b6, t.n)) + sat('10. bölümü geçen', t.b10 + ' · ' + y(t.b10, t.n)) + sat('20. bölümü geçen', t.b20 + ' · ' + y(t.b20, t.n))
          + sat('Ertesi gün geri gelen', t.ertesiN ? t.ertesi + ' / ' + t.ertesiN + ' · ' + y(t.ertesi, t.ertesiN) : '—', 'Bugün gelenler hesaba katılmaz; dün gelenlerin günü daha bitmedi.') + sat('İlk gün sayfada geçen süre', sn(t.sure), 'Ortadaki oyuncu.') + sat('Hiç bölüme başlamayan', d.oynamadi)
          + '<p class="not">Yalnız oyunu açıp ölçümü bize ulaşanlar. Mağazadan yükleyip hiç açmayanlar ile ölçüme izin vermeyen Avrupa ülkeleri burada yok. ABD’den gelip hiç bölüm geçmeyen cihazlar (mağaza denetimi) sayılmaz.</p>')
        + kart('katman', 'Bölüm bölüm', tablo(['Bölüm', 'Giren', 'Geçen', 'Burada bıraktı', 'Yanlış dokunan', 'Canı biten', 'İpucu', 'Süre'], d.bolum.filter((b) => b.girdi).map((b) => [b.lv, b.girdi, y(b.gecti, b.girdi), b.kaldi + ' · ' + y(b.kaldi, b.girdi), y(b.yanlisKisi, b.girdi), b.kaybetti, b.ipucu, sn(b.sn)]))
          + '<p class="not">“Burada bıraktı”: şimdiye kadar başladığı en ileri bölüm bu ve onu geçmedi. Bugün gelenler oynamaya devam edebilir, o yüzden bugünün rakamı yüksek görünür. Yeni oyuncu daha kolay açılan ilk bölümleri de oynuyor olabilir; bölüm numarası aynıdır.</p>')
        + kart('dunya', 'Ülke ülke', grup('Ülke', d.ulke, (u) => (u === '?' ? 'Bilinmiyor' : ulkeAd(u)))) + kart('telefon', 'iPhone ve Android', grup('Platform', d.platform, (p) => PF[p] || p))
        + kart('gecmis', 'İlk açtığı sürüm', grup('Sürüm', d.surum) + '<p class="not">Kişi sayısı az olan satırlarda yüzdeye bakıp karar verme.</p>') + kart('takvim', 'Geldiği gün', grup('Gün', d.gunler, gunAy))
        : kart('kisi', 'Yeni oyuncu nereye kadar gidiyor', '<p class="bos">Bu aralıkta yeni oyuncu yok.</p>'))
      + '</div>';
    seritCiz(); guncelYaz();
  }
"""

def yama(g):
    g = _degis(g, "    oyuncular: { baslik: 'Oyuncular', ana: true,",
               "    jfozel: { baslik: 'Market ve grafik', geri: ['#genel', 'Genel bakış'], alt: 'raporlar', serit: 'satin', ozel: true },      // 21 Ara 2026 (Jetfold'a özel)\n    jfyol: { baslik: 'Yeni oyuncu yolu', geri: ['#genel', 'Genel bakış'], alt: 'raporlar', serit: 'oyuncuOzet', ozel: true },      // 26 Ara 2026 (Jetfold'a özel)\n    oyuncular: { baslik: 'Oyuncular', ana: true,", "EKRANLAR")
    g = _degis(g, "['#satin', 'Satın almalar', 'canta'],", "['#jfyol', 'Yeni oyuncu yolu', 'kisi'], ['#satin', 'Satın almalar', 'canta'], ['#jfozel', 'Market ve grafik', 'grafik'],", "MENU")
    g = _degis(g, "    if (ro.ad === 'getiri') return getiriEkran(ic, no);", "    if (ro.ad === 'getiri') return getiriEkran(ic, no);\n    if (ro.ad === 'jfozel') return jfOzelEkran(ic, no);\n    if (ro.ad === 'jfyol') return jfYolEkran(ic, no);", "ekranCiz")
    g = _degis(g, "  async function kampanyaEkran(ic, no) {", EKRAN + YOL + "  async function kampanyaEkran(ic, no) {", "kampanyaEkran")
    return g

if __name__ == "__main__":
    p = sys.argv[1]
    s = open(p, encoding="utf-8").read()
    if "jfOzelEkran" in s:
        sys.exit("zaten var")
    open(p, "w", encoding="utf-8").write(yama(s))
    print("tamam")
