#!/usr/bin/env python3
"""Onur'un Knock Shot panosunun ön yüzünü (site/pano/genel.js, genel-hesap.js, genel.css) Jetfold panosuna uyarlar.
Onur yeni sürüm gönderince: python3 uyarla.py <onur site/pano klasörü> <hedef klasör>  → aynı değişiklikler yeniden uygulanır.
Değişen yalnız: ad/logo, uçların önü (/api/jfp/), cihazda saklanan anahtarın adı, menüdeki eski ekran bağlantıları."""
import sys, re, pathlib

kaynak, hedef = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
hedef.mkdir(parents=True, exist_ok=True)

UCAK = ('<span class="logo"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">'
        '<path d="M3 11.5 21 4l-6.5 16-3.2-6.3z"/><path d="M21 4 11.3 13.7"/></svg></span>')


def zorunlu(metin, eski, yeni, ad, say=None):
    n = metin.count(eski)
    if n == 0 or (say is not None and n != say):
        sys.exit(f"UYARLAMA DURDU: {ad} bulunamadı ya da sayısı beklenenden farklı ({n}). Onur'un dosyası değişmiş; uyarla.py'yi güncelle.")
    return metin.replace(eski, yeni)


g = (kaynak / "genel.js").read_text(encoding="utf-8")
g = zorunlu(g, "'/api/pano-", "'/api/jfp/pano-", "uç yolları")
g = zorunlu(g, "const DEPO = 'ks_pano_okuma_anahtari', SEKME_DEPO = 'ks_pano_genel_aralik'",
            "const DEPO = 'vy_pano_okuma_anahtari', SEKME_DEPO = 'jf_pano_genel_aralik'", "anahtar deposu", 1)
m = re.search(r"const LOGO = '<span class=\"logo\">.*?</span>';", g)
if not m:
    sys.exit("UYARLAMA DURDU: LOGO bulunamadı.")
g = g[:m.start()] + "const LOGO = '" + UCAK + "';" + g[m.end():]
g = zorunlu(g, "['AYRINTILAR', [['/pano/ayrinti.html', 'Eski ekranlar (Ayrıntılar)', 'dis'], ['/pano/sade.html', 'Sade özet (önceki pano)', 'dis']]]",
            "['AYRINTILAR', [['/pano/jetfold/eski/', 'Eski Jetfold panosu', 'dis'], ['/pano/', 'Vapura panosu', 'dis']]]", "menü", 1)
g = g.replace("/pano/ayrinti.html#reklam", "/pano/jetfold/eski/")
g = g.replace("Knock Shot (KS) reklam birimleri", "Jetfold reklam birimleri")
g = g.replace("Knock Shot", "Jetfold")
g = g.replace('"KS" ile', '"JF" ile').replace('"Jetfold"/"KS"', '"Jetfold"/"JF"')
# Jetfold bant gösterimini ve reklam yükleme denemelerini henüz saymıyor (sunucu olcumBas'ı 2099 yapar): tarih yerine düz cümle
g = zorunlu(g, "' Bant sayacının başlangıcı ' + esc(gunAy(d.reklam.olcumBas.bant)) + ' (' + esc(H.gunlerYazi(dis.bant)) + ' ölçülmüyord",
            "(d.reklam.olcumBas.bant >= '2090' ? ' Bant gösterimi Jetfold’da henüz sayılmıyor' + ' (' : ' Bant sayacının başlangıcı ' + esc(gunAy(d.reklam.olcumBas.bant)) + ' (') + esc(H.gunlerYazi(dis.bant)) + ' ölçülmüyord", "bant notu", 1)
g = zorunlu(g, "'Reklam yükleme sayacının başlangıcı ' + esc(gunAy(d.reklam.olcumBas.yukleme)) + '; bu aralıkta '",
            "(d.reklam.olcumBas.yukleme >= '2090' ? 'Reklam yükleme denemeleri Jetfold’da henüz sayılmıyor; ' : 'Reklam yükleme sayacının başlangıcı ' + esc(gunAy(d.reklam.olcumBas.yukleme)) + '; ') + 'bu aralıkta '", "yükleme notu", 1)
(hedef / "genel.js").write_text(g, encoding="utf-8")

for ad in ("genel-hesap.js", "genel.css"):
    (hedef / ad).write_text((kaynak / ad).read_text(encoding="utf-8"), encoding="utf-8")

i = (kaynak / "index.html").read_text(encoding="utf-8")
i = zorunlu(i, "<title>Knock Shot · Pano</title>", "<title>Jetfold · Pano</title>", "başlık", 1)
i = i.replace('href="/pano/manifest.webmanifest"', 'href="/pano/jetfold/manifest.webmanifest"')
i = i.replace('href="/pano/simge-192.png"', 'href="/pano/jetfold/simge-192.png"').replace('href="/pano/simge-180.png"', 'href="/pano/jetfold/simge-180.png"')
i = re.sub(r'(href|src)="/pano/(genel[^"]*)"', r'\1="/pano/jetfold/\2"', i)
i = i.replace('<meta name="apple-mobile-web-app-title" content="Pano">', '<meta name="apple-mobile-web-app-title" content="Jetfold Pano">')
(hedef / "index.html").write_text(i, encoding="utf-8")
print("uyarlandı:", ", ".join(sorted(p.name for p in hedef.iterdir())))
