// KNOCK SHOT — PANO SÜRÜM 1: panodaki "Sürüm" kolonu = platform + mağaza sürümü + paket etiketi, güncel / eski.
// YENİ VERİ YAZILMAZ, ŞEMA DEĞİŞMEZ, İSTEMCİ DEĞİŞMEZ. Yalnız sunucuya zaten gelen veri okunur:
//  - ETİKET: oynama kaydındaki "surum" (oyunun BK_SURUM'u; ör. "12HIZ2", "birlesik-24", gömülü "12SON4" / "SADE 5"). Paylaşan her oyuncuda var.
//  - PLATFORM + KABUK DERLEMESİ: reklam_sayac (REKLAM KAYDI 1). İstemci bunları YALNIZ reklam sayacı olan pakette yollar (oynama.js).
//    Oyuncunun en son satırı alınır. Reklam olayı hiç olmamış oyuncuda (ör. 1.0, reklam kodundan önceki paketler, 14 günden eski) YOKTUR:
//    o zaman platform etiketten tahmin edilir (yalnız tek platformda bulunan etiket), bilinmiyorsa yazılmaz.
//  - GÜNCEL PAKET: canlı kanal belgeleri (kanal.json + test/production.json, iOS ve Android) + GUNCEL_PAKET (paket kimliği → etiket). lib/paket_durum.mjs.
// SAF işlevler (surumKolon, dagilim, magazaSurumu) + tek okuyan işlev (cihazlar: kimlik başına 1 satır, reklam_sayac_id dizininden).

export const PLATFORM_AD = { ios: "iOS", android: "Android", web: "Web" };

// kabuk derlemesi → mağaza sürümü. Kaynak: gorevler/*.md (1.0 = iOS derleme 3, TestFlight 1 ve 4; 1.1 = 14, test 15; 1.1.1 = 16; 1.2 = 1100+ iki platformda;
// Android kapalı test ara derlemeleri 1005–1099). DOĞRULANACAK: iOS 1 / 3 / 4 ve Android 1005–1099'un sürüm adı. Tabloda olmayan derleme "derleme N" yazılır.
export const MAGAZA = {
  ios: [[1, 3, "1.0"], [4, 4, "1.0 TestFlight"], [14, 14, "1.1"], [15, 15, "1.1 TestFlight"], [16, 16, "1.1.1"], [1100, 1199, "1.2"], [1200, 1299, "1.3"], [1300, 1301, "1.3.1"], [1302, 1302, "1.4"], [1303, 1303, "1.4.1"]],      // PANO OYUNCU DETAY 1: 1.3 = 1200–1299 (07.12 gönderildi, iki mağazada yayında)
  android: [[1005, 1099, "kapalı test"], [1100, 1199, "1.2"], [1200, 1299, "1.3"], [1300, 1300, "1.3.1"], [1301, 1301, "1.3.2"], [1302, 1302, "1.4"], [1303, 1303, "1.4.1"]]      // kanal-1300-1: 1.3.1 = 1300–1399
};
// Kanal belgelerinde artık bulunmayan (ya da hiç bulunmamış) bilinen etiketler. gomulu: uygulamanın içindeki oyun (canlı paket değil).
export const ETIKET = {
  "SADE 5": { platform: "ios", gomulu: true },          // eski iOS kabuklarının gömülü oyunu (paket-etiketi notu). DOĞRULANACAK: hangi derlemeler
  "12SON4": { gomulu: true, magaza: "1.2" },             // 1.2'nin gömülü oyunu (iOS ve Android 1101)
  "12HIZ1": { platform: "ios", magaza: "1.2" }           // wcc3a9dbfb0ef: yalnız iOS 1101–1199; yerini 12HIZ2 aldı
};

export function magazaSurumu(platform, derleme) {
  const t = MAGAZA[platform]; if (!t || !(derleme > 0)) return null;
  for (const [a, b, ad] of t) if (derleme >= a && derleme <= b) return ad;
  const son = t[t.length - 1]; return derleme > son[1] ? son[2] + "+ (" + derleme + ")" : "derleme " + derleme;      // listeye eklenmemiş daha yeni derleme: "1.4.1+ (1304)"
}

// canlı belgelere göre bu platform + derleme hangi paketi almalı → { kanal, durum: paket | gomulu | kapsam | yok, etiket?, kimlik? } | null (bilinmiyor)
export function beklenen(bilgi, platform, derleme) {
  const k = bilgi && bilgi.kanallar && bilgi.kanallar[platform];
  if (!k || !(derleme > 0)) return null;
  const oz = k.dosya && k.dosya[String(derleme)];      // kanal-1300-1: derlemeye özel kanal dosyası (1300 → surum131)
  const kanal = oz ? oz.ad : Array.isArray(k.liste) && k.liste.includes(derleme) ? "test" : "production", b = oz ? oz.belge : k[kanal];
  if (!b || b.durum === "yok") return { kanal, durum: "yok" };
  if (b.durum === "gomulu" || (Array.isArray(b.gomuluDerlemeler) && b.gomuluDerlemeler.includes(derleme))) return { kanal, durum: "gomulu" };
  if (!b.kimlik) return { kanal, durum: "yok" };
  if ((b.lo && derleme < b.lo) || (b.hi && derleme > b.hi)) return { kanal, durum: "kapsam" };
  return { kanal, durum: "paket", etiket: b.etiket || null, kimlik: b.kimlik };
}

// etiket hangi canlı belgelerde → tek platformdaysa o platform; hepsi 1100+ ise mağaza "1.2"
function etiketIzi(etiket, bilgi) {
  const iz = { platformlar: new Set(), lo: Infinity, hi: 0 };
  for (const [p, k] of Object.entries((bilgi && bilgi.kanallar) || {})) for (const b of [k && k.test, k && k.production, ...Object.values((k && k.dosya) || {}).map((x) => x.belge)]) {
    if (!b || !b.kimlik || b.etiket !== etiket) continue;
    iz.platformlar.add(p); iz.lo = Math.min(iz.lo, b.lo || 0); iz.hi = Math.max(iz.hi, b.hi || 99999999);
  }
  return { platform: iz.platformlar.size === 1 ? [...iz.platformlar][0] : null, magaza: !iz.platformlar.size ? null : iz.lo >= 1100 && iz.hi <= 1199 ? "1.2" : iz.lo >= 1200 && iz.hi <= 1299 ? "1.3" : null };      // 1300+ kanalı birden çok mağaza sürümünü kapsar: etiketten sürüm çıkarılmaz
}

/* SADE SÜRÜM 1 (19.12, Onur): kaç canlı sürüm geride? sıra = GUNCEL_PAKET'teki yayın sırası. Bilinmiyorsa null ("eski sürüm" yazılır). */
export function kacGeri(etiket, hedef, sira) {
  if (!etiket || !hedef || !Array.isArray(sira)) return null;
  const a = sira.indexOf(etiket), b = sira.indexOf(hedef); return a < 0 || b < 0 || a > b ? null : b - a;
}
/* tek oyuncu → { yazi, platform, magaza, derleme, etiket, gomulu, durum: guncel | eski | bilinmiyor, hedef, neden, kaynak: reklam | etiket }
   etiket: son oynama kaydının sürüm adı. cihaz: { platform, derleme } | null (reklam_sayac'tan). bilgi: paketBilgi() sonucu. */
export function surumKolon(etiket, cihaz, bilgi) {
  const e = typeof etiket === "string" && etiket ? etiket : null, bil = (e && ETIKET[e]) || null, iz = e ? etiketIzi(e, bilgi) : { platform: null, magaza: null };
  const cp = cihaz && PLATFORM_AD[cihaz.platform] ? cihaz.platform : null, derleme = cp && cihaz.derleme > 0 ? Number(cihaz.derleme) : null;
  const platform = cp || (bil && bil.platform) || iz.platform || null;
  const magaza = (cp && derleme ? magazaSurumu(cp, derleme) : null) || (bil && bil.magaza) || iz.magaza || null;
  const gomulu = !!(bil && bil.gomulu), g = (bilgi && bilgi.guncelEtiketler) || [];
  let durum = "bilinmiyor", hedef = null, neden = null;
  const b = cp && derleme ? beklenen(bilgi, cp, derleme) : null;
  if (!e) neden = "oynama kaydı yok";
  else if (b && b.durum === "paket" && b.etiket) { hedef = b.etiket; durum = e === b.etiket ? "guncel" : "eski"; neden = b.kanal + " kanalı " + b.etiket; }
  else if (b && b.durum === "gomulu") { durum = gomulu ? "guncel" : "eski"; neden = b.kanal + " kanalı gömülü oyuna döndürüyor"; }
  else if (b && (b.durum === "kapsam" || b.durum === "yok")) { durum = "eski"; neden = "bu derleme canlı güncelleme almıyor; mağazadan güncellemeli"; }
  else if (g.length) { durum = g.includes(e) && !gomulu ? "guncel" : "eski"; neden = "etikete göre (platform / derleme bilinmiyor)"; }
  const bas = [platform ? PLATFORM_AD[platform] : null, magaza].filter(Boolean).join(" ");
  const yazi = (bas ? bas + " · " : "") + (e ? e + (gomulu ? " (gömülü)" : "") : "–");
  return { yazi, platform, magaza, derleme, etiket: e, gomulu, durum, geri: durum === "eski" ? kacGeri(e, hedef || (g.length ? (bilgi.sira || []).filter((x) => g.includes(x)).pop() : null), bilgi && bilgi.sira) : durum === "guncel" ? 0 : null, hedef, neden, kaynak: cp ? (cihaz.kaynak || "reklam") : "etiket" };
}

// yanıta giden küçük biçim: { ust: "iOS 1.2", etiket, gomulu?: true, durum, neden? }. Yazı: ust + " · " + etiket (+ " (gömülü)").
export function surDis(k) {
  const o = { ust: [k.platform ? PLATFORM_AD[k.platform] : null, k.magaza].filter(Boolean).join(" ") || null, etiket: k.etiket, durum: k.durum };
  if (k.geri > 0) o.geri = k.geri;      // SADE SÜRÜM 1
  if (k.gomulu) o.gomulu = true; if (k.neden) o.neden = (k.derleme ? "derleme " + k.derleme + " · " : "") + k.neden;
  if (k.derleme) o.derleme = k.derleme;      // PANO OYUNCU DETAY 1: mağaza derleme numarası ayrı alan
  if (k.platform && k.kaynak !== "reklam") o.platformKaynak = k.kaynak;      // satin | kayit | etiket: platform nereden öğrenildi (yazılmazsa reklam kaydından; satır küçük kalsın)
  return o;
}
export const surumDis = (etiket, cihaz, bilgi) => surDis(surumKolon(etiket, cihaz, bilgi));
// liste satırlarına "sur" ekler (satır: { surum, cihaz? }); iç alan "cihaz" yanıttan çıkarılır. Yeni nesne döner.
export const surumEkle = (liste, bilgi) => (liste || []).map(({ cihaz, ...p }) => ({ ...p, sur: surumDis(p.surum, cihaz || null, bilgi) }));

/* PANO GETİRİ DÜZELT 3 EK: "Cihazlar" canlı paket dağılımı. ham: [{ surum (mağaza sürümü | "bilinmiyor"), etiketler, platform, derleme, n }]
   → [{ surum, n, guncel: [{ etiket, n }], eski: [{ etiket, n }], bilinmiyor }]. Durum canlı belgelere göre İSTEKTE hesaplanır (önbellekteki ekran yanıtı eskimesin). */
export function paketDagilim(ham, bilgi) {
  const m = new Map();
  for (const x of ham || []) {
    const cihaz = x.platform ? { platform: x.platform, derleme: x.derleme } : null, ets = x.etiketler && x.etiketler.length ? x.etiketler : [null];
    const ad = ets.map((e) => surumKolon(e, cihaz, bilgi)), s = ad.find((a) => a.durum === "guncel") || ad.find((a) => a.etiket) || ad[0];
    let v = m.get(x.surum); if (!v) m.set(x.surum, v = { surum: x.surum, n: 0, guncel: new Map(), eski: new Map(), bilinmiyor: 0 });
    v.n += x.n;
    if (!s.etiket || s.durum === "bilinmiyor") v.bilinmiyor += x.n; else { const t = s.durum === "guncel" ? v.guncel : v.eski; t.set(s.etiket, (t.get(s.etiket) || 0) + x.n); }
  }
  const l = (t) => [...t].map(([etiket, n]) => ({ etiket, n })).sort((a, b) => b.n - a.n);
  return [...m.values()].map((v) => ({ ...v, guncel: l(v.guncel), eski: l(v.eski) })).sort((a, b) => (a.surum === "bilinmiyor") - (b.surum === "bilinmiyor") || b.n - a.n);
}

// özet kartı: [{ etiketler:[…], platform?, derleme?, oyuncu }] → aynı yazılı satırlar toplanır. Aynı gün iki paketle oynayan: güncel olan seçilir.
export function dagilim(gruplar, bilgi, enCok = 12) {
  const m = new Map();
  for (const x of gruplar || []) {
    const cihaz = x.platform ? { platform: x.platform, derleme: x.derleme } : null, ets = (x.etiketler && x.etiketler.length ? x.etiketler : [null]);
    const adaylar = ets.map((e) => surumKolon(e, cihaz, bilgi)), s = adaylar.find((a) => a.durum === "guncel") || adaylar.find((a) => a.etiket) || adaylar[0];
    const v = m.get(s.yazi) || { yazi: s.yazi, durum: s.durum, platform: s.platform, oyuncu: 0 }; v.oyuncu += x.oyuncu; m.set(s.yazi, v);
  }
  return [...m.values()].sort((a, b) => b.oyuncu - a.oyuncu || (a.yazi < b.yazi ? -1 : 1)).slice(0, enCok);
}

/* PANO PAKET ETİKET 2: canlı paket etiketi = reklam_paket (oyunun reklam paketindeki "surum") ve oynama_paket içinden EN YENİ olanı.
   Yalnız oynama kaydına bakınca oynamadan güncelleme alan oyuncu eski etiketle görünüyordu. Kimlik başına 1 satır (birincil anahtar (id, paket)). */
export const SON_REKLAM_PAKET_SQL = "SELECT x.value AS id, (SELECT r.gun || '|' || r.surum FROM reklam_paket r WHERE r.id = x.value AND r.gun <= ? ORDER BY r.paket DESC LIMIT 1) AS c FROM json_each(?) x";
// kimlik → { gun, etiket }. bit: bu günden sonraki paketler sayılmaz (geçmiş aralık). Tablo yoksa boş.
export async function reklamPaketleri(db, idler, bit = "9999-12-31", dilim = 800) {
  const m = new Map(), l = [...new Set(idler || [])];
  for (let i = 0; i < l.length; i += dilim) {
    let sat; try { sat = (await db.prepare(SON_REKLAM_PAKET_SQL).bind(bit, JSON.stringify(l.slice(i, i + dilim))).all()).results || []; }
    catch (e) { if (/no such table/i.test(String(e && e.message))) return m; throw e; }
    for (const r of sat) { if (!r.c) continue; const s = String(r.c), k = s.indexOf("|"), et = s.slice(k + 1).trim(); if (k > 0 && et) m.set(r.id, { gun: s.slice(0, k), etiket: et }); }
  }
  return m;
}
// oynama etiketi + günü ile reklam paketi ({ gun, etiket }) → en yenisi. Aynı gün: reklam paketi (oyun her açılışta gönderir).
export function sonPaket(etiket, gun, rp) {
  if (rp && rp.etiket && (!etiket || !gun || rp.gun >= gun)) return { etiket: rp.etiket, gun: rp.gun, kaynak: "reklam" };
  return etiket ? { etiket, gun: gun || null, kaynak: "oynama" } : { etiket: null, gun: null, kaynak: null };
}

// kimlik → { platform, derleme } (oyuncunun en son reklam sayacı satırı). Tablo yoksa boş. Kimlik başına 1 satır okunur (reklam_sayac_id (id, gun) dizini).
export const CIHAZ_SQL = "SELECT x.value AS id, (SELECT r.platform || '|' || r.derleme FROM reklam_sayac r WHERE r.id = x.value ORDER BY r.gun DESC, r.derleme DESC LIMIT 1) AS pd FROM json_each(?) x";
// PANO OYUNCU DETAY 1: reklam olayı olmayan oyuncuda platform / derleme sırayla satın alma sayacından (satin_sayac_id dizini), o da yoksa
// yalnız platform kayıt isteğinin tarayıcı bilgisinden (pano_huni_cihaz; derleme 0 = bilinmiyor). kaynak: reklam | satin | kayit. Her yedek yalnız eksik kalan kimliklere sorulur.
export const CIHAZ_SATIN_SQL = "SELECT x.value AS id, (SELECT s.platform || '|' || s.derleme FROM satin_sayac s WHERE s.id = x.value ORDER BY s.gun DESC, s.derleme DESC LIMIT 1) AS pd FROM json_each(?) x";
export const CIHAZ_KAYIT_SQL = "SELECT id, platform || '|0' AS pd FROM pano_huni_cihaz WHERE id IN (SELECT value FROM json_each(?)) AND platform IN ('ios', 'android', 'web')";
// onceden: (PANO D1 AZALT 1) günlük özetten bulunan reklam cihazları; yalnız eksik kalanlar sorulur (bulunan: reklam kaynağı atlanır)
export async function cihazlar(db, idler, dilim = 800, onceden = null) {
  const m = new Map(), l = [...new Set(idler || [])];
  if (onceden) for (const [id, c] of onceden) if (PLATFORM_AD[c.platform]) m.set(id, c);
  if (!db || !l.length) return m;
  for (const [sql, kaynak] of (onceden ? [] : [[CIHAZ_SQL, "reklam"]]).concat([[CIHAZ_SATIN_SQL, "satin"], [CIHAZ_KAYIT_SQL, "kayit"]])) {
    const eksik = l.filter((id) => !m.has(id)); if (!eksik.length) break;
    try {
      for (let i = 0; i < eksik.length; i += dilim) for (const r of (await db.prepare(sql).bind(JSON.stringify(eksik.slice(i, i + dilim))).all()).results || []) {
        if (!r.pd || m.has(r.id)) continue; const j = String(r.pd).lastIndexOf("|"), platform = String(r.pd).slice(0, j), derleme = Number(String(r.pd).slice(j + 1));
        if (PLATFORM_AD[platform]) m.set(r.id, { platform, derleme: derleme > 0 ? derleme : 0, kaynak });
      }
    } catch (e) { if (!/no such (table|index|column)/i.test(String(e && e.message))) throw e; }
  }
  return m;
}
