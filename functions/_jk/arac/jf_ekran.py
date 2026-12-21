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

def yama(g):
    g = _degis(g, "    oyuncular: { baslik: 'Oyuncular', ana: true,",
               "    jfozel: { baslik: 'Market ve grafik', geri: ['#genel', 'Genel bakış'], alt: 'raporlar', serit: 'satin', ozel: true },      // 21 Ara 2026 (Jetfold'a özel)\n    oyuncular: { baslik: 'Oyuncular', ana: true,", "EKRANLAR")
    g = _degis(g, "['#satin', 'Satın almalar', 'canta'],", "['#satin', 'Satın almalar', 'canta'], ['#jfozel', 'Market ve grafik', 'grafik'],", "MENU")
    g = _degis(g, "    if (ro.ad === 'getiri') return getiriEkran(ic, no);", "    if (ro.ad === 'getiri') return getiriEkran(ic, no);\n    if (ro.ad === 'jfozel') return jfOzelEkran(ic, no);", "ekranCiz")
    g = _degis(g, "  async function kampanyaEkran(ic, no) {", EKRAN + "  async function kampanyaEkran(ic, no) {", "kampanyaEkran")
    return g

if __name__ == "__main__":
    p = sys.argv[1]
    s = open(p, encoding="utf-8").read()
    if "jfOzelEkran" in s:
        sys.exit("zaten var")
    open(p, "w", encoding="utf-8").write(yama(s))
    print("tamam")
