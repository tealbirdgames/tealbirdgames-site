// KNOCK SHOT — PANO "SADE OYUNCULAR" (pano-sade-1). YALNIZ OKUR. Yeni uç: /api/pano-oyuncu-kartlar  (lib/pano.mjs yetkiyi denetleyip buraya yollar)
//   liste=canli                 → "şu an oynayanlar": son 5 saatte yeni bölüme geçen ya da kaydolan en çok 60 oyuncu
//   liste=kayit & donem=bugun|dun|7 → "son kayıt olanlar": o günlerde kaydolup en az 1 bölüm oynayan, en yeni 400 oyuncu (Türkiye günü)
//   liste=ara & ara=…           → bütün oyuncularda ad / kod arama (en çok 20 oyuncu)
// Her oyuncu için tek satırlık özet kart (ülke, platform, sürüm, kayıt anı, bölüm, bugünkü bölümler, geri döndü mü, reklam, satın alma, son görülme).
// Süzme (ülke, platform, geri dönenler, reklam görmeyenler, satın alanlar) ve ad arama tarayıcıda yapılır: istek başına yük sabit, süzgeç yeni sorgu açmaz.
// YÜK: aday listesi dizinden (sira_kod.zaman / skor.bz); zenginleştirme kimlik listesine göre birincil anahtar ya da (id, gun) dizininden
//   (oynama_paket (id, paket), reklam_sayac_id, satin_sayac_id, oyuncu_ulke, depo, pano_huni_cihaz). Hiçbir sorgu bütün oynama kayıtlarını taramaz. Yazma YOK.
// SAKLANMAYAN / BİLİNMEYEN: reklam ve kayıt kaynağı yalnız veri paylaşan oyuncularda vardır; yoksa "bilinmiyor" döner, uydurulmaz.
import { gosterimler } from "./reklam_say.mjs";      // REKLAM SAYIM 1
import { oyuncuGunleri, cihazOzet } from "./pano_ozet.mjs";      // PANO D1 AZALT 1
import { OYNADI_SQL } from "./huni.mjs";
import { ulkeKodu } from "./ulke.mjs";
import { cihazlar, surumKolon, reklamPaketleri, sonPaket } from "./surum_bilgi.mjs";
import { oyuncuDetaylari, detayDis } from "./oyuncu_detay.mjs";
import { adAnahtar, araAnahtar } from "./siralama.mjs";

export const OYUNCU_SADE_YOLU = "/api/pano-oyuncu-kartlar";
export const SADE = { saatFark: 3 * 3600000, yakinDk: 10, saatDk: 300, canliEnCok: 60, kayitEnCok: 400, araEnCok: 20, araUzunluk: 40, dilim: 400 };
export const SADE_DONEMLER = { bugun: 1, dun: 1, "7": 7 };

const cevap = (durum, govde) => ({ durum, govde });
const hata = (durum, kod, mesaj) => cevap(durum, { ok: false, hata: kod, mesaj });
const tabloYok = (e) => /no such (table|index|column)/i.test(String(e && e.message));
const oku = async (db, sql, ...d) => { try { return (await db.prepare(sql).bind(...d).all()).results || []; } catch (e) { if (tabloYok(e)) return []; throw e; } };
const gunMs = (g) => { const p = g.split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]); };
const gunKaydir = (g, n) => new Date(gunMs(g) + n * 86400000).toISOString().slice(0, 10);
const gunTr = (ms) => new Date(ms + SADE.saatFark).toISOString().slice(0, 10);
const gunUtc = (ms) => new Date(ms).toISOString().slice(0, 10);
const trBas = (g) => gunMs(g) - SADE.saatFark;                      // Türkiye gününün başı (UTC ms)
const parcala = (l, n) => { const d = []; for (let i = 0; i < l.length; i += n) d.push(l.slice(i, i + n)); return d; };

/* ───────── aday listeleri (dizinden) ───────── */
export const KAYIT_ADAY_SQL = "SELECT k.id AS id, k.zaman AS zaman, k.kod AS kod, s.ad AS ad, s.bolum AS bolum, s.yildiz AS yildiz, s.bz AS bz FROM sira_kod k LEFT JOIN skor s ON s.id = k.id"
  + " WHERE " + OYNADI_SQL + " AND k.zaman >= ? AND k.zaman < ? ORDER BY k.zaman DESC LIMIT ?";
export const CANLI_ADAY_SQL = "SELECT s.id AS id, k.zaman AS zaman, k.kod AS kod, s.ad AS ad, s.bolum AS bolum, s.yildiz AS yildiz, s.bz AS bz FROM skor s LEFT JOIN sira_kod k ON k.id = s.id"
  + " WHERE " + OYNADI_SQL + " AND s.bz >= ? AND s.bz <= ? ORDER BY s.bz DESC LIMIT ?";
export const CANLI_SAY_SQL = "SELECT COALESCE(SUM(bz >= ?), 0) AS yakin, COUNT(*) AS saat FROM skor s WHERE " + OYNADI_SQL + " AND bz >= ? AND bz <= ?";
export const ARA_ADAY_SQL = "SELECT s.id AS id, k.zaman AS zaman, k.kod AS kod, s.ad AS ad, s.bolum AS bolum, s.yildiz AS yildiz, s.bz AS bz FROM json_each(?) x CROSS JOIN skor s ON s.id = x.value LEFT JOIN sira_kod k ON k.id = s.id WHERE " + OYNADI_SQL + " LIMIT ?";

/* ───────── zenginleştirme sorguları (kimlik listesine göre) ───────── */
export const S_OLUSMA_SQL = "SELECT x.value AS id, json_extract(d.v, '$.olusturma') AS olusturma FROM json_each(?) x JOIN depo d ON d.k = 'oyuncu:' || x.value";
export const S_SURUM_SQL = "SELECT x.value AS id,"
  + " (SELECT json_extract(p.veri, '$[' || (json_array_length(p.veri) - 1) || '][9]') FROM oynama_paket p WHERE p.id = x.value ORDER BY p.paket DESC LIMIT 1) AS a,"
  + " (SELECT p.gun FROM oynama_paket p WHERE p.id = x.value ORDER BY p.paket DESC LIMIT 1) AS ag,"
  + " (SELECT o.surum FROM oynama o WHERE o.id = x.value ORDER BY o.sira DESC LIMIT 1) AS b FROM json_each(?) x";
export const S_ULKE_SQL = "SELECT x.value AS id, u.ulke AS ulke, u.gun AS gun FROM json_each(?) x JOIN oyuncu_ulke u ON u.id = x.value";
// gün gün özet: birincil anahtar (id, paket) üstünden o oyuncunun paketleri (yeni oyuncuda birkaç satır)
export const S_ETKINLIK_SQL = "SELECT x.value AS id, json_extract(j.value, '$[1]') AS gun, COUNT(*) AS n, SUM(json_extract(j.value, '$[4]') = 'kazandi') AS k FROM json_each(?) x"
  + " CROSS JOIN oynama_paket p ON p.id = x.value CROSS JOIN json_each(p.veri) j GROUP BY x.value, json_extract(j.value, '$[1]')";
export const S_ETKINLIK_ESKI_SQL = "SELECT x.value AS id, o.gun AS gun, COUNT(*) AS n, SUM(o.sonuc = 'kazandi') AS k FROM json_each(?) x CROSS JOIN oynama o ON o.id = x.value GROUP BY x.value, o.gun";
export const REKLAM_OLAYLARI_SADE = ["gecis_gosterildi", "gecis_yok", "odullu_basladi", "odullu_tamam", "odullu_yarim", "odullu_yok", "reklam_yuklendi", "reklam_hata", "gecis_firsat"];
export const S_REKLAM_SQL = "SELECT x.value AS id, r.olay AS olay, SUM(r.say) AS n, SUM(CASE WHEN r.gun = ? THEN r.say ELSE 0 END) AS b FROM json_each(?) x CROSS JOIN reklam_sayac r ON r.id = x.value"
  + " WHERE r.olay IN (" + REKLAM_OLAYLARI_SADE.map((o) => "'" + o + "'").join(", ") + ") GROUP BY x.value, r.olay";

const bolumAd = (b, toplam) => (b !== null && b !== undefined && toplam && b > toplam ? "bitti" : null);

/* adaylar: [{ id, zaman, kod, ad, bolum, yildiz, bz }]  X: { simdi, bilgi, opak, bolumSayisi }  → kart listesi (kimlik YOK; "k" opak) */
export async function kartlariKur(db, adaylar, X) {
  const bugun = gunTr(X.simdi), cikti = [];
  const idler = [...new Set(adaylar.map((r) => r.id))];
  const olusma = new Map(), surum = new Map(), ulke = new Map(), etk = new Map(), rek = new Map();
  const cihaz = await cihazlar(db, idler, 800, X.ox ? await cihazOzet(db, idler, X.ox) : null), detay = await oyuncuDetaylari(db, idler), rpak = await reklamPaketleri(db, idler);
  for (const d of parcala(idler, SADE.dilim)) {
    const j = JSON.stringify(d);
    for (const r of await oku(db, S_OLUSMA_SQL, j)) olusma.set(r.id, Number(r.olusturma) || null);
    for (const r of await oku(db, S_SURUM_SQL, j)) surum.set(r.id, { etiket: r.a || r.b || null, gun: r.a ? r.ag || null : null });
    for (const r of await oku(db, S_ULKE_SQL, j)) ulke.set(r.id, { ulke: ulkeKodu(r.ulke), gun: r.gun || null });
    if (!X.ox) for (const sql of [S_ETKINLIK_SQL, S_ETKINLIK_ESKI_SQL]) for (const r of await oku(db, sql, j)) {
      if (!r.gun) continue; let m = etk.get(r.id); if (!m) etk.set(r.id, m = new Map());
      const e = m.get(r.gun) || { n: 0, k: 0 }; e.n += Number(r.n) || 0; e.k += Number(r.k) || 0; m.set(r.gun, e);
    }
    for (const r of await oku(db, S_REKLAM_SQL, bugun, j)) { let m = rek.get(r.id); if (!m) rek.set(r.id, m = {}); m[r.olay] = { n: Number(r.n) || 0, b: Number(r.b) || 0 }; }
  }
  for (const [id, a] of await gosterimler(db, idler)) {      // REKLAM SAYIM 1: ağın bildirdiği gösterim sayaçtan büyükse o
    let m = rek.get(id); if (!m) rek.set(id, m = {});
    for (const [olay, hedef] of [["gecis_gosterildi", ["gecis_gosterildi"]], ["odullu_basladi", ["odullu_basladi", "odullu_tamam"]]]) { let n = 0; for (const x of a.values()) n += x[olay] || 0; const b = (a.get(bugun) || {})[olay] || 0;
      for (const h of hedef) { const e = m[h] || { n: 0, b: 0 }; m[h] = { n: Math.max(e.n, n), b: Math.max(e.b, b) }; } } }
  if (X.ox) for (const [id, a] of await oyuncuGunleri(db, idler, X.ox)) { const m = new Map(); for (const [g, e] of a) m.set(g, { n: e.n, k: e.k }); etk.set(id, m); }      // PANO D1 AZALT 1: günlük özetten
  for (const r of adaylar) {
    const kay = olusma.get(r.id) || r.zaman || null, kayGun = kay ? gunTr(kay) : null, u = ulke.get(r.id) || null;
    const so = surum.get(r.id) || {}, sp = sonPaket(so.etiket || null, so.gun || null, rpak.get(r.id));      // PANO PAKET ETİKET 2
    const c = cihaz.get(r.id) || null, sk = surumKolon(sp.etiket, c, X.bilgi), dt = detayDis(detay.get(r.id)), e = etk.get(r.id) || null, rk = rek.get(r.id) || null;
    const gunler = e ? [...e.keys()].sort() : [], bz = Number(r.bz) || null, bzGun = bz ? gunTr(bz) : null;
    const bg = e && e.get(bugun) ? e.get(bugun) : null;
    // geri döndü: kayıt gününden SONRAKİ bir günde oynadıysa (oynama kaydı), yoksa son bölüm geçişi / son görülme günü kayıt gününden sonraysa. Hiç kanıt yoksa: kayıt verisi varsa hayır, yoksa bilinmiyor.
    let geri = null;
    if (kayGun) {
      if (gunler.some((g) => g > kayGun)) geri = true;
      else if (bzGun && bzGun > kayGun) geri = true;
      else if (u && u.gun && u.gun > gunUtc(kay)) geri = true;
      else if (gunler.length || bzGun || u) geri = false;
    }
    const sonGunler = [gunler.length ? gunler[gunler.length - 1] : null, bzGun, u && u.gun ? u.gun : null].filter((g) => g && g <= gunKaydir(bugun, 1));
    const sonGun = sonGunler.length ? sonGunler.sort()[sonGunler.length - 1] : kayGun;
    const gor = rk ? ((rk.gecis_gosterildi || {}).n || 0) : null, bas = rk ? ((rk.odullu_basladi || {}).n || 0) : null, tam = rk ? ((rk.odullu_tamam || {}).n || 0) : null;
    const sat = detay.get(r.id) && detay.get(r.id).satin ? detay.get(r.id).satin : null;
    cikti.push({ k: await X.opak(r.id), ad: r.ad ?? null, kod: r.kod == null ? null : String(r.kod).padStart(4, "0"), ulke: u ? u.ulke : null,
      platform: c ? c.platform : (dt.kayit && ["ios", "android", "web"].includes(dt.kayit.platform) ? dt.kayit.platform : null),
      magaza: sk.magaza && !/^derleme /.test(sk.magaza) ? sk.magaza : null, paket: sk.durum, paketGeri: sk.geri ?? null, paketEtiket: sk.etiket || null, paketGun: sk.etiket ? sp.gun : null, paketHedef: sk.hedef || null,      // paket: guncel | eski | bilinmiyor (oyunun canlı paketi)
      kayit: kay, kayitGunu: kayGun, bolum: r.bolum ?? null, bitti: bolumAd(r.bolum, X.bolumSayisi) === "bitti", yildiz: r.yildiz ?? null,
      bugunBolum: bg ? bg.n : 0, bugunKazandi: bg ? bg.k : 0, oynananGun: gunler.length, geriDondu: geri,
      reklam: rk ? { gordu: gor, odulluBasladi: bas, izledi: tam, bugunGordu: (rk.gecis_gosterildi || {}).b || 0, bugunIzledi: (rk.odullu_tamam || {}).b || 0 } : null,
      satin: sat ? { adet: sat.adet, urunler: sat.urunler.map((x) => ({ urun: x.urun, adet: x.adet, ilk: x.ilk })) } : null,
      teklif: dt.teklif, kaynak: dt.kayit ? { kaynak: dt.kayit.kaynak, ad: dt.kayit.kaynakAd, platform: dt.kayit.platform } : null,
      sonGun, sonZaman: bz && bzGun === sonGun ? bz : null, dakikaOnce: bz ? Math.max(0, Math.floor((X.simdi - bz) / 60000)) : null });
  }
  return cikti;
}

/* ───────── uç ───────── */
async function canli(db, X) {
  const simdi = X.simdi, saat = simdi - SADE.saatDk * 60000, yakin = simdi - SADE.yakinDk * 60000;
  const say = (await oku(db, CANLI_SAY_SQL, yakin, saat, simdi + 60000))[0] || { yakin: 0, saat: 0 };
  const adaylar = await oku(db, CANLI_ADAY_SQL, saat, simdi + 60000, SADE.canliEnCok);
  return cevap(200, { ok: true, liste: "canli", bugun: gunTr(simdi), zaman: simdi, yakinDk: SADE.yakinDk, saatDk: SADE.saatDk, simdiOyunda: Number(say.yakin) || 0, sonSaat: Number(say.saat) || 0,
    bolumSayisi: X.bolumSayisi, kartlar: await kartlariKur(db, adaylar, X) });
}
async function kayit(db, donem, X) {
  const n = SADE_DONEMLER[donem]; if (!n) return hata(400, "donem", "donem: bugun | dun | 7");
  const bugun = gunTr(X.simdi);
  // bugun: [bugün, yarın) · dun: [dün, bugün) · 7: [bugün-6, yarın)   (Türkiye günü)
  const bas = donem === "7" ? gunKaydir(bugun, -(n - 1)) : donem === "dun" ? gunKaydir(bugun, -1) : bugun;
  const bit = donem === "dun" ? bugun : gunKaydir(bugun, 1);
  const adaylar = await oku(db, KAYIT_ADAY_SQL, trBas(bas), trBas(bit), SADE.kayitEnCok + 1);
  const kesildi = adaylar.length > SADE.kayitEnCok; if (kesildi) adaylar.length = SADE.kayitEnCok;
  return cevap(200, { ok: true, liste: "kayit", donem, bugun, gunden: bas, gune: donem === "dun" ? gunKaydir(bugun, -1) : bugun, zaman: X.simdi, bolumSayisi: X.bolumSayisi, kesildi, sinir: SADE.kayitEnCok,
    kartlar: await kartlariKur(db, adaylar, X) });
}
async function ara(db, ham, X) {
  const a = String(ham || "").trim(); if ([...a].length > SADE.araUzunluk) return hata(400, "ara", "Arama çok uzun.");
  if ([...a].length < 2 && !/^#?\d{1,4}$/.test(a)) return hata(400, "ara", "En az 2 harf yaz.");
  const kod = a.replace(/^#/, ""); let idler = [];
  if (/^[1-9]\d{3}$/.test(kod)) idler = (await oku(db, "SELECT id FROM sira_kod WHERE kod = ? LIMIT ?", Number(kod), SADE.araEnCok)).map((r) => r.id);
  const n = adAnahtar(a), an = araAnahtar(a);
  if (n) idler.push(...(await oku(db, "SELECT id FROM sira_kod WHERE adn >= ? AND adn < ? ORDER BY adn LIMIT ?", n, n + "\u{10FFFF}", SADE.araEnCok)).map((r) => r.id));
  if (an) idler.push(...(await oku(db, "SELECT id FROM sira_ara WHERE ara >= ? AND ara < ? ORDER BY ara LIMIT ?", an, an + "\u{10FFFF}", SADE.araEnCok)).map((r) => r.id));
  idler = [...new Set(idler)].slice(0, SADE.araEnCok);
  const adaylar = idler.length ? await oku(db, ARA_ADAY_SQL, JSON.stringify(idler), SADE.araEnCok) : [];
  return cevap(200, { ok: true, liste: "ara", ara: a, bugun: gunTr(X.simdi), zaman: X.simdi, bolumSayisi: X.bolumSayisi, kartlar: await kartlariKur(db, adaylar, X) });
}

/* pano.mjs çağırır (yetki ve db denetlendikten sonra). s: sorgu. X: { simdi, bilgi, opak, bolumSayisi } */
export async function oyuncuSadeIsle(db, s, X) {
  const liste = String(s.liste || "");
  if (liste === "canli") return canli(db, X);
  if (liste === "kayit") return kayit(db, String(s.donem || "bugun"), X);
  if (liste === "ara") return ara(db, s.ara, X);
  return hata(400, "liste", "liste: canli | kayit | ara");
}

/* ───────── tek oyuncu kartı ek alanları (pano.mjs oyuncuUcu çağırır; EKLEME: eski alanlar aynı) ───────── */
/* r: oyuncunun bütün saklanan kayıtları (OYUNCU_SQL satırları). → gün gün, en yeni gün üstte; her günde bölüm başına deneme / kazanma / kaybetme */
export function gunlukOzet(r, enCokGun = 30, bolumEnCok = 60) {
  const m = new Map();
  for (const x of r) {
    if (!x.gun) continue; let g = m.get(x.gun); if (!g) m.set(x.gun, g = { gun: x.gun, n: 0, kazandi: 0, kaybetti: 0, birakti: 0, b: new Map() });
    g.n++; if (x.sonuc === "kazandi") g.kazandi++; else if (x.sonuc === "kaybetti") g.kaybetti++; else g.birakti++;
    const a = x.mod + "|" + x.bolum; let b = g.b.get(a);
    if (!b) g.b.set(a, b = { bolum: x.bolum, mod: x.mod, deneme: 0, kazandi: 0, kaybetti: 0, birakti: 0, yildiz: null, ilk: x.sira });
    b.deneme++; if (x.sonuc === "kazandi") { b.kazandi++; b.yildiz = Math.max(b.yildiz || 0, Number(x.yildiz) || 0); } else if (x.sonuc === "kaybetti") b.kaybetti++; else b.birakti++;
    if (x.sira < b.ilk) b.ilk = x.sira;
  }
  return [...m.values()].sort((a, b) => (a.gun < b.gun ? 1 : -1)).slice(0, enCokGun).map((g) => ({ gun: g.gun, n: g.n, kazandi: g.kazandi, kaybetti: g.kaybetti, birakti: g.birakti,
    bolumler: [...g.b.values()].sort((a, b) => a.ilk - b.ilk).slice(0, bolumEnCok).map(({ ilk, ...b }) => b) }));
}
export const REKLAM_GUN_SQL = "SELECT gun, olay, SUM(say) AS n FROM reklam_sayac WHERE id = ? AND olay IN ('gecis_gosterildi', 'gecis_yok', 'odullu_basladi', 'odullu_tamam', 'odullu_yarim', 'odullu_yok',"
  + " 'reklamsiz_teklif_goruldu', 'reklamsiz_teklif_kabul', 'reklamsiz_teklif_ret') GROUP BY gun, olay";
const REKLAM_ALAN = { gecis_gosterildi: "gordu", gecis_yok: "gecisYok", odullu_basladi: "odulluBasladi", odullu_tamam: "izledi", odullu_yarim: "odulluYarim", odullu_yok: "odulluYok",
  reklamsiz_teklif_goruldu: "teklifGoruldu", reklamsiz_teklif_kabul: "teklifKabul", reklamsiz_teklif_ret: "teklifRet" };
/* reklam olayları gün gün (en yeni gün üstte, en çok 30 gün). Veri yoksa boş dizi: "bilinmiyor" ile "0" ayrımı istemcide `reklam` özetinden. */
export async function reklamGunluk(db, id, enCokGun = 30) {
  const m = new Map();
  for (const x of await oku(db, REKLAM_GUN_SQL, id)) {
    let g = m.get(x.gun); if (!g) m.set(x.gun, g = { gun: x.gun, gordu: 0, gecisYok: 0, odulluBasladi: 0, izledi: 0, odulluYarim: 0, odulluYok: 0, teklifGoruldu: 0, teklifKabul: 0, teklifRet: 0 });
    g[REKLAM_ALAN[x.olay]] += Number(x.n) || 0;
  }
  for (const [gun, x] of (await gosterimler(db, [id])).get(id) || []) {      // REKLAM SAYIM 1
    let g = m.get(gun); if (!g) m.set(gun, g = { gun, gordu: 0, gecisYok: 0, odulluBasladi: 0, izledi: 0, odulluYarim: 0, odulluYok: 0, teklifGoruldu: 0, teklifKabul: 0, teklifRet: 0 });
    g.gordu = Math.max(g.gordu, x.gecis_gosterildi || 0); g.odulluBasladi = Math.max(g.odulluBasladi, x.odullu_basladi || 0); g.izledi = Math.max(g.izledi, x.odullu_basladi || 0); g.bant = x.banner_gosterim || 0;
  }
  return [...m.values()].sort((a, b) => (a.gun < b.gun ? 1 : -1)).slice(0, enCokGun);
}
export async function kayitAni(db, id) {
  const r = await oku(db, S_OLUSMA_SQL, JSON.stringify([id]));
  return r.length ? Number(r[0].olusturma) || null : null;
}
