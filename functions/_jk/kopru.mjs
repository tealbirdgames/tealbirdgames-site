// JETFOLD PANO KÖPRÜSÜ (19 Ara 2026). Onur'un Knock Shot panosu (lib/ekran.mjs ve arkadaşları, DEĞİŞTİRİLMEDEN) Jetfold verisini okusun diye
// oyunun ham ölçüm kaydını (ferrytales-challenge D1 > jf_ev) Knock Shot tablolarının şekline çevirir ve AYRI bir D1'e (jetfold-pano) yazar.
// Artımlı: yalnız son işlenen satırdan (rowid) sonrasını okur; her şeyi baştan yazmaz (D1 yazma sınırı).
//
// Eşleme (Jetfold → Knock Shot):
//   kurulum (u)                       → sira_kod (kod = ilk olayın satır numarası, zaman = ilk olay), skor (ad "Pilot #kod", bolum = ulaşılan ana sayfa), oyuncu_ulke, pano_huni_cihaz
//   lv_win / lv_fail / lv_leave       → oynama (sonuc kazandi / kaybetti / birakti; mod: normal = ana sayfa, gunluk / tur / etkinlik)
//   ad_inter / ad_reward              → reklam_sayac (gecis_gosterildi; odullu_basladi + odullu_tamam: oyun yalnız ödülü alınan videoyu yazar)
//   iap                               → satin_sayac (urun = mağaza ürün kimliği)
// İnceleme cihazları sayılmaz: jk_bekle'de bekler, sayfa geçerse eklenir. 27 Ara 2026'ya kadar ABD'den gelip sayfa geçmeyen HERKES bekliyordu.
// Artık yalnız denetim cihazına benzeyenler bekler: ABD + (iPhone ya da Android 11) + hiç sayfa geçmemiş + reklamdan geldiği bilinmiyor.
//   Dayanak: sayfa geçmeyen 34 ABD Android cihazının 31'i Android 11, hepsi mağazaya sürüm gönderilen saatlerde gelip aynı şeyi yapıyor (aç, ipucu, ayrıl).
export const KOPRU = { parti: 2500, enCokParti: 2, araSn: 20, anaUst: 50000 };      // istek başına en çok 5000 satır (ilk kurulum birkaç açılışta tamamlanır)

const trGun = (ms) => new Date(ms + 3 * 3600000).toISOString().slice(0, 10);
const modAd = (lv) => (lv < 100000 ? "normal" : lv < 200000 ? "gunluk" : lv < 300000 ? "tur" : "etkinlik");
const SONUC = { lv_win: "kazandi", lv_fail: "kaybetti", lv_leave: "birakti" };
// 26 Ara 2026 (Cem: "panoya hepsi akmıyor"): market, teklif, giriş, ekran ve reklam teşhis olayları da köprüden geçer.
//   open → oturum_basla · mk_ac → magaza_acildi · pk_gor → urun_bakildi · pk_bas (1.0.72'ye kadar) / iap_bas (1.0.73+) → satin_basla · iap_iptal, iap_hata → satin_iptal, satin_hata · iap → satin_bitti
//   offer → teklif_goruldu · ikikat_teklif → odullu_teklif · gun_ac, tour_start, daily_inv_go → hirs ek_* (gezilen ekran) · notif_tap → bildirim_dokunma
//   ad_yuk / ad_hata → reklam_yuklendi / reklam_hata · ad_yok → gecis_yok ya da odullu_yok · ad_yarim → odullu_yarim · ad_gelir → reklam_gelir (ve bantta banner_gosterim)
const ilgili = new Set(["open", "lv_start", "lv_win", "lv_fail", "lv_leave", "ad_inter", "ad_reward", "iap", "hint", "continue",
  "mk_ac", "pk_gor", "pk_bas", "iap_bas", "iap_iptal", "iap_hata", "offer", "ikikat_teklif", "gun_ac", "tour_start", "daily_inv_go", "notif_tap", "ad_yuk", "ad_hata", "ad_yok", "ad_yarim", "ad_gelir",
  "ekran", "odul_gor", "ad_firsat", "ad_odul_bas", "kabuk", "notif_plan", "iap_bekle", "neden", "kaynak",      // bu satır 1.0.74+
  "iap_tutar", "offer_red", "pul_eksik", "adb_on", "adb_off"]);      // 1.0.77+ (son üçü daha eski sürümlerde de var)
const denetimMi = (r) => r.cc === "US" && (r.pf !== "android" || !r.os || r.os === "Android 11");
const reklamKaynak = (r) => r.ev === "kaynak" && /^(google-ads|meta|tiktok)\|/.test(String(r.s || ""));
const surumNo = (v) => String(v || "").split(".").reduce((s, x) => s * 1000 + (Number(x) || 0), 0), V73 = surumNo("1.0.73"), V74 = surumNo("1.0.74");
const EKRAN_YER = { turnuva: "ek_turnuva", dunya: "ek_harita", defter: "ek_koleksiyon", gorunum: "ek_koleksiyon", kitap: "ek_kitap", ayar: "ek_ayar" };
const KAYNAK_ET = new Set(["google-ads", "meta", "tiktok", "play-organik", "play-diger"]);
// ödeme hatası kodu → Knock Shot'ın neden kodu (hirs · sh_*)
const HATA_NEDEN = { 6777023: "uy", 6777008: "iy", 6777009: "iy", 6777014: "cd", 6777025: "cd", 6777026: "cd", 6777001: "bg", 6777002: "bg", 6777007: "rd", 6777018: "bi", 6777010: "bi" };
const kisa = (s, y) => { const t = String(s || y).replace(/[^A-Za-z0-9_]/g, "").slice(0, 24); return t || y; };
const REK = new Set(["gecis", "odullu", "banner"]);

export const SEMA_KOPRU = [
  "CREATE TABLE IF NOT EXISTS jk_durum (ad TEXT PRIMARY KEY, deger INTEGER NOT NULL) WITHOUT ROWID",
  "CREATE TABLE IF NOT EXISTS jk_bekle (u TEXT PRIMARY KEY, zaman INTEGER NOT NULL) WITHOUT ROWID",
  // 1.0.77+: satın alınan ürünün mağazadaki liste fiyatı (oyuncunun para biriminde, yüzde bir birim = kuruş; vergi ve mağaza payı düşülmemiş)
  "CREATE TABLE IF NOT EXISTS jk_satin_tutar (gun TEXT NOT NULL, id TEXT NOT NULL, urun TEXT NOT NULL, platform TEXT NOT NULL, para TEXT NOT NULL, kurus INTEGER NOT NULL, say INTEGER NOT NULL, PRIMARY KEY (gun, id, urun, platform, para)) WITHOUT ROWID"
];

async function tum(db, sql, ...p) { return (await db.prepare(sql).bind(...p).all()).results || []; }
async function yaz(db, l) { for (let i = 0; i < l.length; i += 80) await db.batch(l.slice(i, i + 80)); }

// satırları oyuncu oyuncu işler ve hedef tabloya yazılacak deyimleri üretir
function deyimler(hedef, satirlar, derMap = new Map()) {
  const d = [], p = (q, ...v) => d.push(hedef.prepare(q).bind(...v));
  const oy = new Map(), reklam = new Map(), satin = new Map(), gelir = new Map(), tutar = new Map();
  for (const r of satirlar) {
    if (!ilgili.has(r.ev)) continue;
    let o = oy.get(r.u);
    if (!o) oy.set(r.u, (o = { ilkR: r.r, ilkT: r.t, ilkG: r.g, son: r.t, pf: r.pf || "", cc: r.cc || "", bolum: 1, kazan: 0, oynadi: 0, enUstKazan: 0, oyunSay: 0, gunler: new Map() }));
    o.son = Math.max(o.son, r.t); if (r.pf && !o.pf) o.pf = r.pf; if (r.v) { o.v = r.v; o.vr = r.r; o.vg = r.g; } if (r.os) o.os = r.os;
    const lv = Number(r.lv) || 0, ana = lv > 0 && lv < KOPRU.anaUst;
    if (ana && (r.ev === "open" || r.ev === "lv_start")) o.bolum = Math.max(o.bolum, lv);
    if (r.ev === "lv_start" || r.ev === "lv_win" || r.ev === "lv_fail") o.oynadi = 1;
    if (SONUC[r.ev]) {
      if (ana && r.ev === "lv_win") { o.bolum = Math.max(o.bolum, lv + 1); o.kazan++; o.enUstKazan = Math.max(o.enUstKazan, lv); }
      o.oyunSay++; o.gunler.set(r.g, (o.gunler.get(r.g) || 0) + 1);
      p("INSERT OR IGNORE INTO oynama (no, id, sira, gun, bolum, mod, sonuc, kalan, yildiz, top, ek_top, surum) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL, ?)",
        r.r, r.u, r.r, r.g, lv, modAd(lv), SONUC[r.ev], r.ev === "lv_win" ? Number(r.b) || 0 : 0, String(r.v || ""));
    }
    const rk = (olay, yer) => { const k = [r.g, r.u, olay, yer, r.pf || "", r.v || ""].join("\u0001"); const x = reklam.get(k); if (x) { x.n++; x.lv = lv; } else reklam.set(k, { g: r.g, u: r.u, olay, yer, pf: r.pf || "", v: r.v || "", lv, n: 1 }); };
    if (r.ev === "ad_inter") rk("gecis_gosterildi", String(r.s || "gecis").slice(0, 30));
    if (r.ev === "ad_reward") { const y = String(r.s || "odul").slice(0, 30); if (surumNo(r.v) < V74) rk("odullu_basladi", y); rk("odullu_tamam", y); }      // 1.0.74+: başlama ayrı olay (ad_odul_bas)
    const s = String(r.s || "");
    if (r.ev === "open") { rk("oturum_basla", "oyun"); if (r.c !== null && r.c !== undefined && !(o.pulT > r.t)) { o.pul = Math.max(0, Number(r.c) || 0); o.pulT = r.t; o.pulG = r.g; } }      // 1.0.77+: c = açılıştaki pul
    else if (r.ev === "iap_tutar") { const [urun, para] = s.split("|"), m = Number(r.b); if (urun && /^[A-Z]{3}$/.test(para || "") && Number.isInteger(m) && m > 0) { const k = [r.g, r.u, urun, r.pf || "", para].join("\u0001"), x = tutar.get(k); if (x) { x.m += m; x.n++; } else tutar.set(k, { g: r.g, u: r.u, urun: urun.slice(0, 40), pf: r.pf || "", para, m, n: 1 }); } }
    else if (r.ev === "mk_ac") rk("magaza_acildi", "pencere");
    else if (r.ev === "pk_gor") rk("urun_bakildi", "mg_" + kisa(s, "bilinmiyor"));
    else if (r.ev === "iap_bas" || (r.ev === "pk_bas" && surumNo(r.v) < V73)) rk("satin_basla", "mg_" + kisa(s, "bilinmiyor"));
    else if (r.ev === "iap_iptal") rk("satin_iptal", "mg_" + kisa(s, "bilinmiyor"));
    else if (r.ev === "iap_hata") { rk("satin_hata", "mg_" + kisa(s, "bilinmiyor")); if (surumNo(r.v) >= V74) rk("hirs", "sh_" + (HATA_NEDEN[Number(r.a)] || "bl")); }
    else if (r.ev === "iap") { rk("satin_bitti", "mg_" + kisa(s, "bilinmiyor")); if (s === "noads") rk("reklamsiz_teklif_kabul", "ayar"); }
    else if (r.ev === "offer") { rk("teklif_goruldu", "mg_" + kisa(s, "teklif")); if (s === "noads") rk("reklamsiz_teklif_goruldu", "ayar"); }
    else if (r.ev === "offer_red") { rk("teklif_gecti", "mg_" + kisa(s, "teklif")); if (s === "noads") rk("reklamsiz_teklif_ret", "ayar"); }
    else if (r.ev === "pul_eksik") rk("hirs", "ek_yetmedi");
    else if (r.ev === "adb_on") rk("reklam_yuklendi", "yolahg1");      // Knock Shot'ın yol teşhisi: reklam adresi engelli / açık (oyuncu_iz.mjs)
    else if (r.ev === "adb_off") rk("reklam_yuklendi", "yolagg1");
    else if (r.ev === "ikikat_teklif") { if (surumNo(r.v) < V74) rk("odullu_teklif", "ikikat"); }
    else if (r.ev === "odul_gor") rk("odullu_teklif", kisa(s, "odul"));
    else if (r.ev === "ad_odul_bas") rk("odullu_basladi", kisa(s, "hint"));
    else if (r.ev === "ad_firsat") rk("gecis_firsat", kisa(s, "bilinmiyor"));
    else if (r.ev === "ekran") { if (EKRAN_YER[s]) rk("hirs", EKRAN_YER[s]); }
    else if (r.ev === "iap_bekle") rk("satin_bekliyor", "mg_" + kisa(s, "bilinmiyor"));
    else if (r.ev === "neden") { if (["soru", "pahali", "yontem", "bakti"].includes(s)) rk("hirs", "nd_" + s); }
    else if (r.ev === "notif_plan") { const n = Number(r.a) || 0; rk("bildirim_plan", s === "izin_yok" ? "izin_yok" : n > 14 ? "plan_15" : n > 5 ? "plan_6_14" : n > 0 ? "plan_1_5" : "plan_0"); }
    else if (r.ev === "kabuk") o.der = Number(r.a) || 0;
    else if (r.ev === "kaynak") { const e = s.split("|")[0]; if (KAYNAK_ET.has(e)) o.kaynak = e; }
    else if (r.ev === "gun_ac") rk("hirs", "ek_gunluk");
    else if (r.ev === "tour_start") rk("hirs", "ek_turnuva");
    else if (r.ev === "notif_tap") rk("bildirim_dokunma", "hatirlatma");
    else if (r.ev === "ad_yuk" && REK.has(s)) rk("reklam_yuklendi", s);
    else if (r.ev === "ad_hata" && REK.has(s.split("_")[0])) { rk("reklam_hata", kisa(s, "gecis")); if (Number(r.b) === 1) rk("reklam_yuklendi", "yolahg1"); }      // 1.0.77+: b = 1 → internet var, reklam adresi kapalı
    else if (r.ev === "ad_yok") rk(s === "odullu" ? "odullu_yok" : "gecis_yok", s === "odullu" ? "odul" : "hazir_degil");
    else if (r.ev === "ad_yarim") rk("odullu_yarim", "odul");
    else if (r.ev === "ad_gelir") { const [tur, para] = s.split("|"); const m = Number(r.a);
      if (REK.has(tur) && /^[A-Z]{3}$/.test(para || "") && Number.isInteger(m) && m >= 0) { if (tur === "banner") rk("banner_gosterim", "banner");
        const kes = Math.min(3, Math.max(0, Number(r.b) || 0)), k = [r.g, r.u, tur, r.pf || "", para, kes].join("\u0001"), x = gelir.get(k); if (x) { x.m += m; x.n++; } else gelir.set(k, { g: r.g, u: r.u, tur, pf: r.pf || "", para, kes, m, n: 1 }); } }
    if (r.ev === "iap") { const k = [r.g, r.u, String(r.s || "?"), r.pf || "", r.v || ""].join("\u0001"); const x = satin.get(k); if (x) x.n++; else satin.set(k, { g: r.g, u: r.u, urun: String(r.s || "?").slice(0, 40), pf: r.pf || "", v: r.v || "", n: 1 }); }
  }
  for (const [u, o] of oy) {
    p("INSERT INTO sira_kod (id, adn, kod, zaman) VALUES (?, 'pilot', ?, ?) ON CONFLICT(id) DO UPDATE SET zaman = MIN(zaman, excluded.zaman)", u, o.ilkR, o.ilkT);
    p("INSERT INTO skor (id, ad, avatar, bolum, yildiz, bz, rs, nb, ny) VALUES (?, ?, NULL, ?, ?, ?, 0, ?, 0) ON CONFLICT(id) DO UPDATE SET bolum = MAX(bolum, excluded.bolum), yildiz = yildiz + excluded.yildiz, bz = MAX(bz, excluded.bz), nb = MAX(nb, excluded.nb)",
      u, "Pilot " + o.ilkR, o.bolum, o.kazan, o.son, o.bolum);
    p("INSERT OR IGNORE INTO oyuncu_ulke (id, ulke, ilk, gun) VALUES (?, ?, ?, ?)", u, o.cc || "??", o.ilkG, o.ilkG);
    p("INSERT INTO pano_huni_cihaz (id, gun, platform, kaynak, oynadi, bes, onbolum) VALUES (?, ?, ?, 'bilinmiyor', ?, ?, ?) ON CONFLICT(id) DO UPDATE SET oynadi = MAX(oynadi, excluded.oynadi), bes = MAX(bes, excluded.bes), onbolum = MAX(onbolum, excluded.onbolum), platform = CASE WHEN platform = '' THEN excluded.platform ELSE platform END",
      u, o.ilkG, o.pf, o.oynadi, o.enUstKazan >= 5 ? 1 : 0, o.enUstKazan >= 10 ? 1 : 0);
    if (o.kaynak) p("UPDATE pano_huni_cihaz SET kaynak = ? WHERE id = ? AND kaynak IN ('bilinmiyor', 'google-tahmin')", o.kaynak, u);
    if (o.v) p("INSERT OR IGNORE INTO reklam_paket (id, paket, gun, platform, derleme, surum, veri, gelir, adet) SELECT ?1, ?2, ?3, ?4, MAX(?5, COALESCE((SELECT MAX(derleme) FROM reklam_paket WHERE id = ?1), 0)), ?6, '[]', '[]', 0", u, o.vr, o.vg, o.pf, o.der || 0, o.v);      // canlı içerik sürümü (pano "güncel / eski")
    if (o.os) { const im = /^iOS (.+)$/.exec(o.os), an = /^Android (.+)$/.exec(o.os); if (im || an) p("INSERT INTO oyuncu_telefon (id, kod, os, ekran, zaman) VALUES (?, ?, ?, '', ?) ON CONFLICT(id) DO UPDATE SET os = excluded.os, zaman = excluded.zaman WHERE excluded.os <> oyuncu_telefon.os AND oyuncu_telefon.kod IN ('Android', 'iPhone') AND oyuncu_telefon.ekran = ''", u, im ? "iPhone" : "Android", (im || an)[1], o.son); }      // yalnız sistem sürümü (gizlilik metninde yazılı); model gönderilmiyor
    // pul bakiyesi: panonun "Altın" alanı yedek.altin'dan okur. Jetfold'da bulut yedeği yok; yalnız bakiye yazılır, yedek içeriği boş kalır.
    if (o.pulT) p("INSERT INTO yedek (id, anahtar_karma, sira, damga, sema, zaman, bayt, bolum, yildiz, altin, veri, gun) VALUES (?, '', 0, '', 0, ?, 0, ?, 0, ?, '', ?) ON CONFLICT(id) DO UPDATE SET altin = excluded.altin, zaman = excluded.zaman, bolum = MAX(bolum, excluded.bolum), gun = excluded.gun WHERE excluded.zaman >= yedek.zaman", u, o.pulT, o.bolum, o.pul, o.pulG);
    for (const [g, n] of o.gunler) p("INSERT INTO oynama_oyuncu (id, anahtar_karma, gun, say) VALUES (?, '', ?, ?) ON CONFLICT(id) DO UPDATE SET say = say + excluded.say", u, g, n);
  }
  const der = (u) => Math.max((oy.get(u) || {}).der || 0, derMap.get(u) || 0);      // mağaza paketinin numarası (kabuk olayı, 1.0.74+); bilinmiyorsa 0
  for (const x of reklam.values())
    p("INSERT INTO reklam_sayac (gun, id, olay, yer, platform, derleme, surum, bolum, say) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(gun, id, olay, yer, platform, derleme) DO UPDATE SET say = say + excluded.say, surum = excluded.surum, bolum = excluded.bolum",
      x.g, x.u, x.olay, x.yer, x.pf, der(x.u), x.v, x.lv, x.n);
  for (const x of gelir.values())
    p("INSERT INTO reklam_gelir (gun, id, yer, platform, para, kesinlik, micro_toplam, say) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(gun, id, yer, platform, para, kesinlik) DO UPDATE SET micro_toplam = micro_toplam + excluded.micro_toplam, say = say + excluded.say", x.g, x.u, x.tur, x.pf, x.para, x.kes, x.m, x.n);
  for (const x of tutar.values())
    p("INSERT INTO jk_satin_tutar (gun, id, urun, platform, para, kurus, say) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(gun, id, urun, platform, para) DO UPDATE SET kurus = kurus + excluded.kurus, say = say + excluded.say", x.g, x.u, x.urun, x.pf, x.para, x.m, x.n);
  for (const x of satin.values())
    p("INSERT INTO satin_sayac (gun, id, urun, platform, derleme, surum, say) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(gun, id, urun, platform, derleme) DO UPDATE SET say = say + excluded.say", x.g, x.u, x.urun, x.pf, der(x.u), x.v, x.n);
  return d;
}

// kaynak = oyunun D1'i (jf_ev), hedef = pano D1'i (Knock Shot şeması). Döner: { islenen, son, bekleyen }
export async function jkTazele(kaynak, hedef, simdi = Date.now(), K = KOPRU) {
  for (const s of SEMA_KOPRU) await hedef.prepare(s).run();
  const dur = Object.fromEntries((await tum(hedef, "SELECT ad, deger FROM jk_durum")).map((r) => [r.ad, r.deger]));
  if (dur.zaman && simdi - dur.zaman < K.araSn * 1000) return { islenen: 0, son: dur.son || 0, atlandi: true };
  let son = dur.son || 0, islenen = 0, birikme = false;
  // 27 Ara 2026: eski kuralla bekletilen ama denetim cihazına benzemeyenler bir kez eklenir (abd2 = yapıldı)
  if (dur.son && dur.abd2 === undefined) { const k = await hedef.prepare("INSERT OR IGNORE INTO jk_durum (ad, deger) VALUES ('abd2', ?)").bind(simdi).run();
    if (k.meta && k.meta.changes) try {
      const b = (await tum(hedef, "SELECT u FROM jk_bekle")).map((r) => r.u);
      const s = b.length ? (await tum(kaynak, "SELECT rowid AS r, t, g, u, v, os, pf, cc, ev, lv, a, b, c, s FROM jf_ev WHERE u IN (SELECT value FROM json_each(?)) AND rowid <= ? ORDER BY rowid", JSON.stringify(b), dur.son)) : [];
      const al = new Set(); for (const r of s) if (reklamKaynak(r) || (r.os && !denetimMi(r))) al.add(r.u);
      if (al.size) { const l = s.filter((r) => al.has(r.u)); await yaz(hedef, [...deyimler(hedef, l), hedef.prepare("UPDATE pano_gun_ozet SET kesin = 0 WHERE kesin = 1 AND gun >= ?").bind(l.reduce((m, r) => (r.g < m ? r.g : m), l[0].g)), ...[...al].map((u) => hedef.prepare("DELETE FROM jk_bekle WHERE u = ?").bind(u))]); }
    } catch (e) { await hedef.prepare("DELETE FROM jk_durum WHERE ad = 'abd2'").run(); throw e; } }
  if (dur.son === undefined) await hedef.prepare("INSERT OR IGNORE INTO jk_durum (ad, deger) VALUES ('son', 0)").run();
  for (let i = 0; i < K.enCokParti; i++) {
    const l = await tum(kaynak, "SELECT rowid AS r, t, g, u, v, os, pf, cc, ev, lv, a, b, c, s FROM jf_ev WHERE rowid > ? ORDER BY rowid LIMIT ?", son, K.parti);
    if (!l.length) break;
    const ust = l[l.length - 1].r;
    // 21 Ara: aynı anda gelen pano istekleri aynı satırları 2-3 kez işliyordu (sayaçlar şişti). Önce aralığı kap: 'son' hâlâ bizim okuduğumuz değerse ilerlet.
    const kap = await hedef.prepare("UPDATE jk_durum SET deger = ? WHERE ad = 'son' AND deger = ?").bind(ust, son).run();
    if (!kap.meta || !kap.meta.changes) break;      // başka bir istek bu aralığı aldı
    // inceleme cihazı ayıklama
    const uler = [...new Set(l.map((r) => r.u))];
    const var_ = new Set((await tum(hedef, "SELECT id FROM sira_kod WHERE id IN (SELECT value FROM json_each(?))", JSON.stringify(uler))).map((r) => r.id));
    const bekle = new Set((await tum(hedef, "SELECT u FROM jk_bekle WHERE u IN (SELECT value FROM json_each(?))", JSON.stringify(uler))).map((r) => r.u));
    const ilkSatir = new Map(); for (const r of l) if (!ilkSatir.has(r.u)) ilkSatir.set(r.u, r);
    const kazandi = new Set(l.filter((r) => r.ev === "lv_win" || reklamKaynak(r)).map((r) => r.u));      // sayfa geçti ya da reklamdan geldiği kesin
    const atla = new Set(), gecmisAl = [], ek = [];
    for (const u of uler) {
      if (var_.has(u)) continue;
      const abd = bekle.has(u) || denetimMi(ilkSatir.get(u));
      if (abd && !kazandi.has(u)) { atla.add(u); if (!bekle.has(u)) ek.push(hedef.prepare("INSERT OR IGNORE INTO jk_bekle (u, zaman) VALUES (?, ?)").bind(u, simdi)); }
      else if (bekle.has(u)) gecmisAl.push(u);      // bekleyen cihaz sayfa geçti: bütün geçmişiyle eklenir
    }
    let satir = l.filter((r) => !atla.has(r.u) && !gecmisAl.includes(r.u));
    for (const u of gecmisAl) {
      satir = satir.concat(await tum(kaynak, "SELECT rowid AS r, t, g, u, v, os, pf, cc, ev, lv, a, b, c, s FROM jf_ev WHERE u = ? AND rowid <= ? ORDER BY rowid", u, ust));
      ek.push(hedef.prepare("DELETE FROM jk_bekle WHERE u = ?").bind(u));
    }
    satir.sort((a, b) => a.r - b.r);
    // geç gelen satır: Onur'un günlük özetleri (pano_gun_ozet, kesin=1) o günden itibaren yeniden hesaplanır (KS'de bunu oynama_paket tetikleyicisi yapar; bizde oynama'ya doğrudan yazılıyor)
    const enEski = satir.reduce((m, r) => (m === null || r.g < m ? r.g : m), null);
    if (enEski) ek.push(hedef.prepare("UPDATE pano_gun_ozet SET kesin = 0 WHERE kesin = 1 AND gun >= ?").bind(enEski));
    const derMap = new Map((await tum(hedef, "SELECT id, MAX(derleme) AS d FROM reklam_paket WHERE id IN (SELECT value FROM json_each(?)) GROUP BY id", JSON.stringify(uler))).map((r) => [r.id, Number(r.d) || 0]));
    try { await yaz(hedef, [...deyimler(hedef, satir, derMap), ...ek]); }
    catch (e) { await hedef.prepare("UPDATE jk_durum SET deger = ? WHERE ad = 'son' AND deger = ?").bind(son, ust).run(); throw e; }      // yazılamadıysa aralığı geri bırak
    son = ust; islenen += l.length;
    if (l.length < K.parti) break;
    if (i === K.enCokParti - 1) birikme = true;      // daha satır var: bir sonraki istek beklemeden sürdürür
  }
  // skor_bolum: her geçişte silip yeniden yazmak günde on binlerce satır yazıyordu; köprü sıklaşınca (60 → 20 sn) on dakikada bire indi
  if (islenen && simdi - (dur.bolum || 0) > 600000) await hedef.batch([
    hedef.prepare("INSERT INTO jk_durum (ad, deger) VALUES ('bolum', ?) ON CONFLICT(ad) DO UPDATE SET deger = excluded.deger").bind(simdi),
    hedef.prepare("DELETE FROM skor_bolum"),
    hedef.prepare("INSERT INTO skor_bolum (bolum, sayi) SELECT bolum, COUNT(*) FROM skor GROUP BY bolum")]);
  if (birikme) await hedef.prepare("DELETE FROM pano_sonuc").run().catch(() => {});      // geride satır varken saklanan ekran yarım veriyle hesaplanmış olabilir
  if (!birikme) await hedef.prepare("INSERT INTO jk_durum (ad, deger) VALUES ('zaman', ?) ON CONFLICT(ad) DO UPDATE SET deger = excluded.deger").bind(simdi).run();
  const bk = (await tum(hedef, "SELECT COUNT(*) AS n FROM jk_bekle"))[0];
  return { islenen, son, birikme, bekleyen: bk ? bk.n : 0 };
}
