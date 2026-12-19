#!/usr/bin/env python3
"""Onur'un Knock Shot panosunu (KnockShot/sunucu-ve-pano) Jetfold panosuna uyarlar.
Kullanım:  python3 uyarla.py <onur sunucu-ve-pano klasörü> <tealbirdgames-site klasörü>
  lib/                    → functions/_jk/lib/   (yalnız aşağıdaki ad süzgeçleri değişir: Knock Shot/KS → Jetfold/JF)
  functions/api/pano-*.js → functions/_jk/dis/   (dış kaynak uçları: AdMob, App Store, Play, Meta, Google Ads, TikTok, kaynak, karne; yol düzeltmesi)
  site/pano/genel*        → pano/jetfold/        (ad/logo, uç önü /api/jfp/, anahtar deposu, menü, ölçülmeyen sayaç cümleleri)
Onur'un dosyasında beklenen yer bulunamazsa DURUR (sessizce yanlış uyarlama yapılmaz)."""
import sys, re, pathlib, shutil

kok, site = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])


def zorunlu(metin, eski, yeni, ad, say=None):
    n = metin.count(eski)
    if n == 0 or (say is not None and n != say):
        sys.exit(f"UYARLAMA DURDU: {ad} bulunamadı ya da sayısı beklenenden farklı ({n}). Onur'un dosyası değişmiş; uyarla.py'yi güncelle.")
    return metin.replace(eski, yeni)


# ── 1) sunucu kütüphanesi ──
lib_h = site / "functions/_jk/lib"
if lib_h.exists():
    shutil.rmtree(lib_h)
shutil.copytree(kok / "lib", lib_h)
YAMA = {
    "sade.mjs": [
        ('export const ksAdi = (ad) => /^\\s*(knock\\s*shot|ks)/i.test(String(ad || ""));',
         'export const ksAdi = (ad) => /^\\s*(jetfold|jf\\b)/i.test(String(ad || ""));      // JETFOLD: yalnız adı "Jetfold"/"JF" ile başlayan kampanyalar', "sade ksAdi"),
        ('x.kaynak === "admob" && /^KS /.test(String(x.birim || ""))', 'x.kaynak === "admob" && /^Jetfold /.test(String(x.birim || ""))', "sade AdMob birimi"),
    ],
    "ekran.mjs": [
        ('x.kaynak === "admob" && x.gun === gun && /^KS /.test(String(x.birim || ""))', 'x.kaynak === "admob" && x.gun === gun && /^Jetfold /.test(String(x.birim || ""))', "ekran AdMob birimi"),
        ("if (/^KS iOS/i.test(x.birim))", "if (/^Jetfold iOS/i.test(x.birim))", "ekran AdMob iOS"),
    ],
    "tiktokads.mjs": [
        ('export const bizimMi = (ad, id) => KS_TIKTOK_KAMPANYA.has(String(id ?? "")) || (/^\\s*(knock\\s*shot|ks)\\b/i.test(String(ad ?? "")) && !/jetfold/i.test(String(ad ?? "")));',
         'export const bizimMi = (ad, id) => /^\\s*(jetfold|jf)\\b/i.test(String(ad ?? "")) && !/knock\\s*shot/i.test(String(ad ?? ""));      // JETFOLD', "tiktok bizimMi"),
    ],
}
for ad, l in YAMA.items():
    p = lib_h / ad
    s = p.read_text(encoding="utf-8")
    for eski, yeni, aciklama in l:
        s = zorunlu(s, eski, yeni, aciklama, 1)
    p.write_text(s, encoding="utf-8")

# ── 2) dış kaynak uçları ──
dis_h = site / "functions/_jk/dis"
dis_h.mkdir(parents=True, exist_ok=True)
for ad in ["pano-gelir.js", "pano-play.js", "pano-meta.js", "pano-googleads.js", "pano-googleads-kurulum.js", "pano-tiktok.js", "pano-kaynak.js", "pano-karne.js"]:
    s = (kok / "functions/api" / ad).read_text(encoding="utf-8")
    s = zorunlu(s, "'../../lib/", "'../lib/", ad + " yolları")
    (dis_h / ad.replace(".js", ".mjs")).write_text(s, encoding="utf-8")

# ── 3) ön yüz ──
kaynak, hedef = kok / "site/pano", site / "pano/jetfold"
UCAK = ('<span class="logo"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">'
        '<path d="M3 11.5 21 4l-6.5 16-3.2-6.3z"/><path d="M21 4 11.3 13.7"/></svg></span>')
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
print("uyarlandı: lib", len(list(lib_h.glob("*.mjs"))), "dosya · dış uç", len(list(dis_h.glob("*.mjs"))), "· ön yüz 4 dosya")
