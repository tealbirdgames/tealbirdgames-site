#!/usr/bin/env python3
"""Onur'un Knock Shot panosunu (KnockShot/sunucu-ve-pano) Jetfold panosuna uyarlar.
Kullanım:  python3 uyarla.py <onur sunucu-ve-pano klasörü> <tealbirdgames-site klasörü>
  lib/                    → functions/_jk/lib/   (yalnız aşağıdaki ad süzgeçleri değişir: Knock Shot/KS → Jetfold/JF)
  functions/api/pano-*.js → functions/_jk/dis/   (dış kaynak uçları: AdMob, App Store, Play, Meta, Google Ads, TikTok, kaynak, karne; yol düzeltmesi)
  site/pano/genel*        → pano/jetfold/        (ad/logo, uç önü /api/jfp/, anahtar deposu, menü, ölçülmeyen sayaç cümleleri)
Onur'un dosyasında beklenen yer bulunamazsa DURUR (sessizce yanlış uyarlama yapılmaz)."""
import sys, re, pathlib, shutil

kok, site = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])


def zorunlu(metin, eski, yeni, ad, say=None, hazir=None):
    n = metin.count(eski)
    if n == 0 and hazir and re.search(hazir, metin):      # 21 Ara akşam: Onur'un paketi bu yeri zaten Jetfold'a çevirmiş
        print("  (zaten Jetfold:", ad + ")"); return metin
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
         'export const ksAdi = (ad) => /^\\s*(jetfold|jf\\b)/i.test(String(ad || ""));      // JETFOLD: yalnız adı "Jetfold"/"JF" ile başlayan kampanyalar', "sade ksAdi", r"export const ksAdi = \(ad\) => /\^\\s\*\(jetfold\|jf"),
        ('x.kaynak === "admob" && /^KS /.test(String(x.birim || ""))', 'x.kaynak === "admob" && /^Jetfold /.test(String(x.birim || ""))', "sade AdMob birimi", r'x\.kaynak === "admob" && /\^\(JF\|Jetfold\) /'),
    ],
    "ekran.mjs": [
        ('x.kaynak === "admob" && x.gun === gun && /^KS /.test(String(x.birim || ""))', 'x.kaynak === "admob" && x.gun === gun && /^Jetfold /.test(String(x.birim || ""))', "ekran AdMob birimi", r'x\.gun === gun && /\^\(JF\|Jetfold\) /'),
        ("if (/^KS iOS/i.test(x.birim))", "if (/^Jetfold iOS/i.test(x.birim))", "ekran AdMob iOS", r"if \(/\^\(JF\|Jetfold\) iOS/i"),
        # Jetfold: satın alma sayacı (iap) ilk günden (8 Ara) beri var; adım sayaçları (ürüne bakma, ödeme başladı…) ve "Neden vazgeçtin?" sorusu oyunda yok
        ('export const SATIN_SAYAC_BAS = "2026-12-17";', 'export const SATIN_SAYAC_BAS = "2026-12-08";      // JETFOLD: iap sayacı\nexport const JF_SATIN_ADIM = true;      // JETFOLD: adım sayaçları 26 Ara\'dan beri köprüden gelir (vazgeçme ve hata 1.0.73+)', "satın alma başlangıcı"),
        ("adimlar: olcer ? { olculuyor: true", "adimlar: (olcer && JF_SATIN_ADIM) ? { olculuyor: true", "satın alma adımları"),
        ("async function urunBakisOku(db, ar) { return ar.bit < SATIN_SAYAC_BAS ? null :", "async function urunBakisOku(db, ar) { return !JF_SATIN_ADIM || ar.bit < SATIN_SAYAC_BAS ? null :", "ürüne bakış"),
    ],
    "tiktokads.mjs": [
        ('export const bizimMi = (ad, id) => KS_TIKTOK_KAMPANYA.has(String(id ?? "")) || (/^\\s*(knock\\s*shot|ks)\\b/i.test(String(ad ?? "")) && !/jetfold/i.test(String(ad ?? "")));',
         'export const bizimMi = (ad, id) => /^\\s*(jetfold|jf)\\b/i.test(String(ad ?? "")) && !/knock\\s*shot/i.test(String(ad ?? ""));      // JETFOLD', "tiktok bizimMi", r"KS_TIKTOK_KAMPANYA\.has\(String\(id \?\? \"\"\)\) \|\| \(/\^\\s\*\(jetfold\|jf\)"),
    ],
}
for ad, l in YAMA.items():
    p = lib_h / ad
    s = p.read_text(encoding="utf-8")
    for t in l:
        eski, yeni, aciklama = t[:3]
        s = zorunlu(s, eski, yeni, aciklama, 1, t[3] if len(t) > 3 else None)
    p.write_text(s, encoding="utf-8")

# 21 Ara akşam: Onur'un Jetfold paketinde bizimMi Knock Shot kampanya kimliklerini (KS_TIKTOK_KAMPANYA) hâlâ "bizim" sayıyor → yalnız ad kuralı
_tt = lib_h / "tiktokads.mjs"; _s = _tt.read_text(encoding="utf-8")
_s2 = re.sub(r"export const bizimMi = \(ad, id\) => [^\n]*", lambda m: 'export const bizimMi = (ad, id) => /^\\s*(jetfold|jf)\\b/i.test(String(ad ?? "")) && !/knock\\s*shot/i.test(String(ad ?? ""));      // JETFOLD', _s, count=1)
if _s2 != _s: _tt.write_text(_s2, encoding="utf-8")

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
# 21 Ara: Onur AYRINTILAR grubunu menüden kaldırdı; bizde eski Jetfold ve Vapura panolarına bağlantı kalsın
if "['AYRINTILAR', [['/pano/ayrinti.html'" in g:
    g = zorunlu(g, "['AYRINTILAR', [['/pano/ayrinti.html', 'Eski ekranlar (Ayrıntılar)', 'dis'], ['/pano/sade.html', 'Sade özet (önceki pano)', 'dis']]]",
                "['AYRINTILAR', [['/pano/jetfold/eski/', 'Eski Jetfold panosu', 'dis'], ['/pano/', 'Vapura panosu', 'dis']]]", "menü", 1)
else:
    g = zorunlu(g, "['#ulkeler', 'Ülkeler ve cihazlar', 'dunya']]]];",
                "['#ulkeler', 'Ülkeler ve cihazlar', 'dunya']]], ['AYRINTILAR', [['/pano/jetfold/eski/', 'Eski Jetfold panosu', 'dis'], ['/pano/', 'Vapura panosu', 'dis']]]];", "menü (21 Ara)", 1)
g = g.replace("/pano/ayrinti.html#reklam", "/pano/jetfold/eski/")
g = g.replace("Knock Shot (KS) reklam birimleri", "Jetfold reklam birimleri")
g = g.replace("Knock Shot", "Jetfold")
g = g.replace('"KS" ile', '"JF" ile').replace('"Jetfold"/"KS"', '"Jetfold"/"JF"')
# Jetfold bant gösterimini ve reklam yükleme denemelerini henüz saymıyor (sunucu olcumBas'ı 2099 yapar): tarih yerine düz cümle
g = zorunlu(g, "' Bant sayacının başlangıcı ' + esc(gunAy(d.reklam.olcumBas.bant)) + ' (' + esc(H.gunlerYazi(dis.bant)) + ' ölçülmüyord",
            "(d.reklam.olcumBas.bant >= '2090' ? ' Bant gösterimi Jetfold’da henüz sayılmıyor' + ' (' : ' Bant sayacının başlangıcı ' + esc(gunAy(d.reklam.olcumBas.bant)) + ' (') + esc(H.gunlerYazi(dis.bant)) + ' ölçülmüyord", "bant notu", 1)
g = zorunlu(g, "'Reklam yükleme sayacının başlangıcı ' + esc(gunAy(d.reklam.olcumBas.yukleme)) + '; bu aralıkta '",
            "(d.reklam.olcumBas.yukleme >= '2090' ? 'Reklam yükleme denemeleri Jetfold’da henüz sayılmıyor; ' : 'Reklam yükleme sayacının başlangıcı ' + esc(gunAy(d.reklam.olcumBas.yukleme)) + '; ') + 'bu aralıkta '", "yükleme notu", 1)
# satın alma adımları / ürüne bakış: Jetfold bu sayaçları göndermiyor (sunucu JF_SATIN_ADIM=false); iap sayacı 8 Aralık'tan beri
g = zorunlu(g, "olcmuyor('bu tarihte sayılmıyordu') + '</div><p class=\"alt\">Bu sayaç 17 Aralık 2026’da başladı.</p>'",
            "olcmuyor('henüz sayılmıyor') + '</div><p class=\"alt\">Jetfold bu adımları henüz göndermiyor; satın alınan ürünler ayrıca sayılıyor.</p>'", "adım notu", 2)
g = zorunlu(g, "Oyuncu bazında satın alma sayacı 17 Aralık 2026’da başladı", "Oyuncu bazında satın alma sayacı 8 Aralık 2026’da başladı", "iap başlangıç notu", 1)
# "Neden almadılar?" kartı: Knock Shot'a özel not yerine Jetfold notu
for _eski in ("Ödemeden vazgeçen oyuncuya bir kez “Neden vazgeçtin?” diye sorulur. 19 Aralık’taki paketle (13SURUM31) başladı.",
              "Ödemeden vazgeçen oyuncuya bir kez “Neden vazgeçtin?” diye sorulur. Bu soru 19 Aralık 2026’da başladı."):      # 21 Ara: Onur metni değiştirdi
    if _eski in g: break
g = zorunlu(g, _eski, "Ödeme ekranını kapatan oyuncuya günde en çok bir kez sorulur. 1.0.74 sürümüyle başladı.", "neden notu", 1)
# Gelir kartı çizimi: Knock Shot'ın topu yerine kâğıt uçak ve pullar (aynı ölçü ve sınıf)
m = re.search(r"const CIZIM = '<svg class=\"cizim\".*?</svg>';", g, re.S)
if not m:
    sys.exit("UYARLAMA DURDU: CIZIM bulunamadı.")
UCAK_CIZIM = ('<svg class="cizim" viewBox="0 0 300 160" aria-hidden="true">'
  '<ellipse cx="150" cy="138" rx="120" ry="11" fill="#6C4CF1" opacity=".12"/>'
  '<path d="M28 118 C 80 60, 130 40, 186 58" fill="none" stroke="#6C4CF1" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round" opacity=".55"/>'
  '<g transform="translate(176 22) rotate(12)"><polygon points="78,26 0,0 26,34" fill="#FFFFFF" stroke="#3B2A8F" stroke-width="3" stroke-linejoin="round"/>'
  '<polygon points="78,26 26,34 34,62" fill="#E4DCFF" stroke="#3B2A8F" stroke-width="3" stroke-linejoin="round"/><path d="M26 34 78 26" stroke="#3B2A8F" stroke-width="2.4"/></g>'
  '<g transform="translate(40 92) rotate(-8)"><rect width="34" height="34" rx="3" fill="#F7BE3F" stroke="#C98A1A" stroke-width="2.5" stroke-dasharray="3 2.5"/><rect x="7" y="7" width="20" height="20" rx="2" fill="#FFF3CC"/></g>'
  '<g transform="translate(86 104) rotate(7)"><rect width="26" height="26" rx="3" fill="#7DC7A8" stroke="#3E8F6E" stroke-width="2.5" stroke-dasharray="3 2.5"/><rect x="5" y="5" width="16" height="16" rx="2" fill="#E6F7EF"/></g>'
  '<g transform="translate(118 112) rotate(-4)"><rect width="22" height="22" rx="3" fill="#F49AA9" stroke="#C25468" stroke-width="2.5" stroke-dasharray="3 2.5"/></g></svg>')
g = g[:m.start()] + "const CIZIM = '" + UCAK_CIZIM + "';" + g[m.end():]
# 26 Ara 2026: Jetfold'un kendi ekran / ödül adları ve ilk açılış yazısı
for _a, _b, _ad in [(' · Kabul’e basan <b>', ' · ilk uçağa dokunan <b>', 'ilk açılış yazısı'), ("profil: 'Profil' };\n  const IZ_ODUL = {", "profil: 'Profil', kitap: 'Kasaba kitabı' };\n  const IZ_ODUL = { hint: 'İpucu', life: 'Can / devam', x2: 'Bölüm ödülü 2 kat', ikikat: 'Bölüm ödülü 2 kat', chest: 'Günlük sandık', pul: 'Bedava pul', tour: 'Ligde ek hak', kit: 'Kitap parçası',", 'iz adları')]:
    g = zorunlu(g, _a, _b, _ad, 1)
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import jf_ekran
g = jf_ekran.yama(g)      # 21 Ara 2026: Jetfold'a özel "Market ve grafik" ekranı
(hedef / "genel.js").write_text(g, encoding="utf-8")
for ad in ("genel-hesap.js", "genel.css"):
    (hedef / ad).write_text((kaynak / ad).read_text(encoding="utf-8"), encoding="utf-8")
i = (kaynak / "index.html").read_text(encoding="utf-8")
i = zorunlu(i, "<title>Knock Shot · Pano</title>", "<title>Jetfold · Pano</title>", "başlık", 1, r"<title>Jetfold · Pano</title>")
i = i.replace('href="/pano/manifest.webmanifest"', 'href="/pano/jetfold/manifest.webmanifest"')
i = i.replace('href="/pano/simge-192.png"', 'href="/pano/jetfold/simge-192.png"').replace('href="/pano/simge-180.png"', 'href="/pano/jetfold/simge-180.png"')
i = re.sub(r'(href|src)="/pano/(genel[^"]*)"', r'\1="/pano/jetfold/\2"', i)
i = i.replace('<meta name="apple-mobile-web-app-title" content="Pano">', '<meta name="apple-mobile-web-app-title" content="Jetfold Pano">')
(hedef / "index.html").write_text(i, encoding="utf-8")
print("uyarlandı: lib", len(list(lib_h.glob("*.mjs"))), "dosya · dış uç", len(list(dis_h.glob("*.mjs"))), "· ön yüz 4 dosya")

# 21 Ara 2026 (Onur'un 21 Ara paketi): Google Ads API hesap numarası (Jetfold kampanyaları Onur'un 281-405-6123 hesabında, ad süzgeci "Jetfold")
# ve Knock Shot'a özel silinmiş Meta kampanya adı (META_AD) boşaltılır
_oi = site / "functions/_jk/lib/oyuncu_iz.mjs"      # 26 Ara 2026: Kasaba kitabı da "gezdiği yerler"de
_oi.write_text(zorunlu(_oi.read_text(encoding="utf-8"), 'ek_profil: "profil" };', 'ek_profil: "profil", ek_kitap: "kitap" };', "iz yeri kitap", 1), encoding="utf-8")
_ga = site / "functions/_jk/lib/gads_api.mjs"
if _ga.exists():
    _t = _ga.read_text(encoding="utf-8")
    if 'hesap: "GOOGLE-ADS-HESAP-NO"' in _t:
        _ga.write_text(_t.replace('hesap: "GOOGLE-ADS-HESAP-NO"', 'hesap: "2814056123"', 1), encoding="utf-8")
_sd = site / "functions/_jk/lib/sade.mjs"
_t = _sd.read_text(encoding="utf-8")
_t2 = re.sub(r'export const META_AD = \{[^\n]*\};', 'export const META_AD = {};      // JETFOLD: Knock Shot\'a özel ad kaldırıldı', _t, count=1)
if _t2 != _t: _sd.write_text(_t2, encoding="utf-8")

# 21 Ara akşam: Jetfold ürünleri ve fiyatları (Onur'un paketinde başka oyunun ürün listesi var)
import jf_urun
jf_urun.uygula(site)

# 27 Ara 2026: Onur'un "Geri dönüşler + ROAS" ekranı (ayrı paket, arac/ek/geri-donus-1)
import geri_donus
geri_donus.yama(site)
