"""Jetfold ürünleri ve fiyatları (21 Ara 2026): Onur'un paketindeki başka oyunun ürün listesi yerine.
TL: iki mağazada aynı (claude/jetfold-teklifler.md). USD: Türkiye tabanından yaklaşık karşılık (yalnız TR dışı satışın yaklaşık tutarı için; rapor gelince gerçeği kullanılır)."""
import re, pathlib, sys
LISTE = {"kese": (89.99, 2.99), "sandik": (349.99, 9.99), "hazine": (399.99, 11.99), "noads": (499.99, 14.99),
         "reklamsiz_hazine": (549.99, 15.99), "kurtarma": (299.99, 8.99), "kumbara": (299.99, 8.99), "hosgeldin": (149.99, 4.99)}
AD = {"kese": "Kese · 300 pul", "sandik": "Sandık · 1.200 pul", "hazine": "Hazine · 2.500 pul + Siyah altın", "noads": "Reklamsız oyna",
      "reklamsiz_hazine": "Reklamsız + Hazine", "kurtarma": "Kurtarma paketi", "kumbara": "Pul kumbarası", "hosgeldin": "Hoş geldin paketi"}
def uygula(site):
    site = pathlib.Path(site)
    sb = site / "functions/_jk/lib/satis_bekleyen.mjs"; s = sb.read_text(encoding="utf-8")
    l = "export const LISTE = { " + ", ".join(f"{k}: [{t}, {u}]" for k, (t, u) in LISTE.items()) + " };      // JETFOLD ürünleri [TRY, USD yaklaşık]"
    s, n1 = re.subn(r"export const LISTE = \{[^\n]*", lambda m: l, s, count=1)
    s, n2 = re.subn(r"export const LISTE4 = \{[^\n]*", lambda m: "export const LISTE4 = {};      // JETFOLD: ülkeye özel yerel fiyat yok (USD karşılığı kullanılır)", s, count=1)
    if not (n1 and n2): sys.exit("JF ÜRÜN: LISTE bulunamadı")
    sb.write_text(s, encoding="utf-8")
    gj = site / "pano/jetfold/genel.js"; g = gj.read_text(encoding="utf-8")
    a = "const URUN_AD = { " + ", ".join(f"{k}: '{v}'" for k, v in AD.items()) + " };      // JETFOLD"
    g, n3 = re.subn(r"const URUN_AD = \{[^\n]*?\};", lambda m: a, g, count=1)
    if not n3: sys.exit("JF ÜRÜN: URUN_AD bulunamadı")
    gj.write_text(g, encoding="utf-8")
if __name__ == "__main__": uygula(sys.argv[1])
