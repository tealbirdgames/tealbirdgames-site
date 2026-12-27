#!/usr/bin/env python3
"""Onur'un 26-27 Aralık 2026 "Geri dönüşler + ROAS" ekranı (Drive › uretim › pano-geri-donus-1) → Jetfold panosu.
Kullanım: python3 geri_donus.py <tealbirdgames-site>   (uyarla.py en sonda kendisi çağırır; iki kez çalıştırmak zararsız)
Onur'un özgün dosyaları arac/ek/geri-donus-1/ içinde (.txt: Cloudflare functions/ altındaki .js/.mjs dosyalarını uç sanıp derlemeye çalışıyor). Beklenen yer bulunamazsa DURUR."""
import sys, pathlib

def yama(site):
    site = pathlib.Path(site); ek = pathlib.Path(__file__).resolve().parent / "ek/geri-donus-1"; lib = site / "functions/_jk/lib"; on = site / "pano/jetfold"
    def z(s, a, b, ad):
        if s.count(a) != 1: sys.exit(f"GERİ DÖNÜŞ DURDU: {ad} ({s.count(a)})")
        return s.replace(a, b)
    lf = lambda p: p.read_bytes().decode("utf-8").replace("\r\n", "\n")
    def yz(p, s):      # var olan dosyanın satır sonu korunur
        cr = p.exists() and b"\r\n" in p.read_bytes(); p.write_bytes((s.replace("\n", "\r\n") if cr else s).encode("utf-8"))
    # 1) kütüphane
    s = lf(ek / "geri_donus.mjs.txt")
    s = z(s, '"Meksika": "MX", "Filipinler": "PH" };', '"Meksika": "MX", "Filipinler": "PH", "Suudi Arabistan": "SA" };      // JETFOLD: Arabistan kampanyası', "ülke adı")
    s = z(s, "Oturum sayacı 18 Aralık'tan beri; öncesinde yalnız oynama kaydı paylaşanlar ve reklam görenler sayılabildi (dönüş eksik görünebilir).", "Jetfold'da kayıtlar 8 Aralık'tan beri tutuluyor. Oyuncunun hangi reklamdan geldiği 27 Aralık'ta (Android 1.0.13) başladı; daha önce gelen Android oyuncuları o gün ülkelerinde çıkan reklama yazıldı (tahmin). Avrupa ve iPhone oyuncusu ancak izin verirse kaydedilir.", "sınır notu")
    (lib / "geri_donus.mjs").write_text(s, encoding="utf-8")
    p = lib / "gelir_aralik.mjs"; s = lf(p)
    if "OLCUM_ILK" not in s:
        yz(p, s.rstrip("\n") + '\n// JETFOLD: oyunun gösterim başına gelir ölçümü (ad_gelir) her yeni oyuncuda bu günden beri var\nexport const OLCUM_ILK = "2026-12-28";\n')
    p = lib / "kuran_acan.mjs"; s = lf(p)
    if "arabistan" not in s: yz(p, z(s, 'filipinler: "Filipinler" };', 'filipinler: "Filipinler", arabistan: "Suudi Arabistan" };      // JETFOLD: Arabistan', "YER"))
    p = lib / "getiri.mjs"; s = lf(p)
    if "Suudi Arabistan" not in s: yz(p, z(s, 'PH: "Filipinler" };', 'PH: "Filipinler", SA: "Suudi Arabistan" };      // JETFOLD: Arabistan', "BOLGE"))
    s = lf(lib / "geri_donus.mjs"); (lib / "geri_donus.mjs").write_text(z(s, 'anahtar: "geridonus2" }', 'anahtar: "geridonus2j" }', "önbellek adı"), encoding="utf-8")
    # KAYNAK TAHMİNİ: 'google-tahmin' etiketi (jkpano.mjs kaynakTahmin yazar) her ekranda Google Ads sayılır
    p = lib / "getiri.mjs"; s = lf(p)
    if "google-tahmin" not in s: yz(p, z(s, 'if (e === "google-ads") return "google";', 'if (e === "google-ads" || e === "google-tahmin") return "google";      // JETFOLD: tahmin = kaynak ölçümünden önce, reklam çıkan ülkeden gelen Android oyuncusu', "kanal"))
    p = lib / "kuran_acan.mjs"; s = lf(p)
    if "google-tahmin" not in s: yz(p, z(s, "h.kaynak IN ('google-ads', ", "h.kaynak IN ('google-ads', 'google-tahmin', ", "açan"))
    # AdMob anahtarları gelene kadar geçmiş gelir elle aktarılıyor (pano_gelir_meta.kapsam = 'elle'): oyunculara dağıtım onunla da çalışsın. Anahtar girilince kapsam değişir, her gün yeniden çekilir.
    p = lib / "gelir_oyuncu.mjs"; s = lf(p)
    if "'elle'" not in s:
        s = z(s, "  const scope = await kapsamHash(ADMOB_GEREKLI.map(k => env[k]));\n  if (ADMOB_GEREKLI.some(k => !env[k]) ||", "  const elle = meta?.kapsam === 'elle', scope = elle ? 'elle' : await kapsamHash(ADMOB_GEREKLI.map(k => env[k]));      // JETFOLD: elle aktarım\n  if ((!elle && ADMOB_GEREKLI.some(k => !env[k])) ||", "elle dağıtım")
        yz(p, s)
    p = lib / "sade.mjs"; s = lf(p)      # Jetfold'da GA4 maliyet yedeği yok: o gün satır yoksa bile kaynak adı doğru yazılsın
    if 'kaynak: g ? "GA4"' not in s: yz(p, z(s, 'kaynak: "GA4", gadsSon:', 'kaynak: g ? "GA4" : "Google Ads", gadsSon:', "GA4 adı"))
    # 2) uç
    s = lf(ek / "pano-geri-donus.js.txt"); s = z(s, "'../../lib/pano.mjs'", "'../lib/pano.mjs'", "yol 1").replace("'../../lib/", "'../lib/")
    (site / "functions/_jk/dis/pano-geri-donus.mjs").write_text(s, encoding="utf-8")
    # 3) ön yüz
    s = lf(ek / "geri-donus.js.txt")
    s = z(s, "'/api/pano-geri-donus'", "'/api/jfp/pano-geri-donus'", "uç"); s = s.replace("ks.pano.geridonus3", "jf.pano.geridonus2")
    s = z(s, "yon: -1, kitle: 'reklam' };", "yon: -1, kitle: 'reklam' };\n  const KAYNAK_ILK = '2026-12-22';      // JETFOLD: reklamların ilk günü; \"Reklamla gelenler\" yalnız bu günden sonrasını (oyuncu + harcama) sayar", "kaynak başlangıcı sabiti")
    s = z(s, "return (kaynak || veri.oyuncular).filter((o) => o[0] >= ilk\n", "return (kaynak || veri.oyuncular).filter((o) => o[0] >= ilk && (d.kitle !== 'reklam' || iosOzel() || veri.gunler[o[0]] >= KAYNAK_ILK)\n", "kaynak başlangıcı")
    s = z(s, "for (const x of veri.harcama || []) { if (x[0] < ilk || bagliMi(x)) continue;", "for (const x of veri.harcama || []) { if (x[0] < ilk || veri.gunler[x[0]] < KAYNAK_ILK || bagliMi(x)) continue;", "dışarıda kalan")
    s = z(s, "Yalnız reklamla geldiği bilinen oyuncular ve o oyuncuları getiren reklamların harcaması.</p>'", "Yalnız reklamla geldiği bilinen oyuncular ve o oyuncuları getiren reklamların harcaması. 27 Aralık’tan önce gelen Android oyuncuları, o gün ülkelerinde çıkan reklama yazıldı (tahmin): oyun kaynağı o tarihten beri ölçüyor.</p>'", "reklam notu")
    s = z(s, "Hepsi: reklamsız gelenler de içinde. Harcadığın paranın karşılığını görmek için \"Reklamla gelenler\"i seç.", "Hepsi: reklamsız gelenler de içinde. Harcadığın paranın karşılığı için “Reklamla gelenler”i seç. Reklamlar 22 Aralık’ta başladı: burada 7 günden uzun dönem seçince reklamsız günlerin geliri de sayılır ve ROAS olduğundan yüksek görünür.", "hepsi notu")
    s = z(s, "iPhone\\'da Apple oyuncunun hangi reklamdan geldiğini vermiyor; tıklama kampanyası kurulum saymıyor.", "Avrupa’da oyuncu izin vermeden kayıt tutmuyoruz (yasa gereği), o yüzden oradan gelenler görünmüyor.", "dışarı notu")
    (on / "geri-donus.js").write_text(s, encoding="utf-8"); (on / "geri-donus.css").write_text(lf(ek / "geri-donus.css.txt"), encoding="utf-8")
    p = on / "genel.js"; s = lf(p)
    if "'geri-donus'" not in s:
        a = "    oyuncu: { baslik: 'Oyuncu geçmişi',"; s = z(s, a, "    'geri-donus': { baslik: 'Geri dönüşler', geri: ['#genel', 'Genel bakış'], alt: 'raporlar', serit: 'oyuncu', ozel: true, tarihsiz: 'Kayıt gününe göre' },      // PANO GERİ DÖNÜŞ 1 (geri-donus.js)\n" + a, "ekran")
        s = z(s, "['#getiri', 'Reklamdan gelenler', 'hedef'], ", "['#getiri', 'Reklamdan gelenler', 'hedef'], ['#geri-donus', 'Geri dönüşler', 'gecmis'], ", "menü")
        a = "    const bas = '<div class=\"baslik-alan\">"; s = z(s, a, "    const bas = e.tarihsiz ? '<div class=\"baslik-alan\"><div class=\"baslik-satir\"><h1 id=\"ekranBaslik\">' + esc(e.baslik) + '</h1><span class=\"tarih-yazi\">' + esc(e.tarihsiz) + '</span></div></div>' : '<div class=\"baslik-alan\">", "başlık")
        s = z(s, "+ korumaHtml() + bas + rapor + serit + '", "+ korumaHtml() + bas + rapor + (e.tarihsiz ? '' : serit) + '", "şerit")
        a = "    if (ro.ad === 'getiri') return getiriEkran(ic, no);\n"; s = z(s, a, a + "    if (ro.ad === 'geri-donus') { if (window.PanoGeriDonus) return window.PanoGeriDonus.ciz(ic, { getir, esc, ik, no, ekranNo: () => ekranNo, YetkiHata, girisGoster }); ic.innerHTML = '<div class=\"hata-kutu\">Geri dönüş ekranı yüklenemedi (geri-donus.js).</div>'; return; }      // PANO GERİ DÖNÜŞ 1\n", "dağıtım")
        yz(p, s)
    p = on / "index.html"; s = lf(p); V = "20261227d"
    import re
    s2 = re.sub(r"(geri-donus\.(?:js|css)\?v=)[^\"]*", lambda m: m.group(1) + V, s)
    if s2 != s: p.write_text(s2, encoding="utf-8"); s = s2
    if "geri-donus.js" not in s:
        s = re.sub(r'(<script src="/pano/jetfold/genel\.js\?v=)[^"]*(" defer></script>)', lambda m: f'<script src="/pano/jetfold/geri-donus.js?v={V}" defer></script>\n' + m.group(1) + V + m.group(2) + f'\n<link rel="stylesheet" href="/pano/jetfold/geri-donus.css?v={V}">', s, count=1)
        if "geri-donus.js" not in s: sys.exit("GERİ DÖNÜŞ DURDU: index.html")
        yz(p, s)
    print("geri dönüşler ekranı işlendi")

if __name__ == "__main__": yama(sys.argv[1])
