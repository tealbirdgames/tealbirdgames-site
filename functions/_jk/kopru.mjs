// JETFOLD PANO KÖPRÜSÜ (19 Ara 2026). Onur'un Knock Shot panosu (lib/ekran.mjs ve arkadaşları, DEĞİŞTİRİLMEDEN) Jetfold verisini okusun diye
// oyunun ham ölçüm kaydını (ferrytales-challenge D1 > jf_ev) Knock Shot tablolarının şekline çevirir ve AYRI bir D1'e (jetfold-pano) yazar.
// Artımlı: yalnız son işlenen satırdan (rowid) sonrasını okur; her şeyi baştan yazmaz (D1 yazma sınırı).
//
// Eşleme (Jetfold → Knock Shot):
//   kurulum (u)                       → sira_kod (kod = ilk olayın satır numarası, zaman = ilk olay), skor (ad "Pilot #kod", bolum = ulaşılan ana sayfa), oyuncu_ulke, pano_huni_cihaz
//   lv_win / lv_fail / lv_leave       → oynama (sonuc kazandi / kaybetti / birakti; mod: normal = ana sayfa, gunluk / tur / etkinlik)
//   ad_inter / ad_reward              → reklam_sayac (gecis_gosterildi; odullu_basladi + odullu_tamam: oyun yalnız ödülü alınan videoyu yazar)
//   iap                               → satin_sayac (urun = mağaza ürün kimliği)
// İnceleme cihazları (ABD'den gelip hiç sayfa geçmeyen kurulum; Apple/Google denetçileri) eski panodaki kuralla sayılmaz: jk_bekle'de bekler, sayfa geçerse eklenir.
export const KOPRU = { parti: 2500, enCokParti: 2, araSn: 60, anaUst: 100000 };      // istek başına en çok 5000 satır (ilk kurulum birkaç açılışta tamamlanır)

const trGun = (ms) => new Date(ms + 3 * 3600000).toISOString().slice(0, 10);
const modAd = (lv) => (lv < 100000 ? "normal" : lv < 200000 ? "gunluk" : lv < 300000 ? "tur" : "etkinlik");
const SONUC = { lv_win: "kazandi", lv_fail: "kaybetti", lv_leave: "birakti" };
const ilgili = new Set(["open", "lv_start", "lv_win", "lv_fail", "lv_leave", "ad_inter", "ad_reward", "iap", "hint", "continue"]);

export const SEMA_KOPRU = [
  "CREATE TABLE IF NOT EXISTS jk_durum (ad TEXT PRIMARY KEY, deger INTEGER NOT NULL) WITHOUT ROWID",
  "CREATE TABLE IF NOT EXISTS jk_bekle (u TEXT PRIMARY KEY, zaman INTEGER NOT NULL) WITHOUT ROWID"
];

async function tum(db, sql, ...p) { return (await db.prepare(sql).bind(...p).all()).results || []; }
async function yaz(db, l) { for (let i = 0; i < l.length; i += 80) await db.batch(l.slice(i, i + 80)); }

// satırları oyuncu oyuncu işler ve hedef tabloya yazılacak deyimleri üretir
function deyimler(hedef, satirlar) {
  const d = [], p = (q, ...v) => d.push(hedef.prepare(q).bind(...v));
  const oy = new Map(), reklam = new Map(), satin = new Map();
  for (const r of satirlar) {
    if (!ilgili.has(r.ev)) continue;
    let o = oy.get(r.u);
    if (!o) oy.set(r.u, (o = { ilkR: r.r, ilkT: r.t, ilkG: r.g, son: r.t, pf: r.pf || "", cc: r.cc || "", bolum: 1, kazan: 0, oynadi: 0, enUstKazan: 0, oyunSay: 0, gunler: new Map() }));
    o.son = Math.max(o.son, r.t); if (r.pf && !o.pf) o.pf = r.pf; if (r.v) { o.v = r.v; o.vr = r.r; o.vg = r.g; }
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
    if (r.ev === "ad_reward") { const y = String(r.s || "odul").slice(0, 30); rk("odullu_basladi", y); rk("odullu_tamam", y); }
    if (r.ev === "iap") { const k = [r.g, r.u, String(r.s || "?"), r.pf || "", r.v || ""].join("\u0001"); const x = satin.get(k); if (x) x.n++; else satin.set(k, { g: r.g, u: r.u, urun: String(r.s || "?").slice(0, 40), pf: r.pf || "", v: r.v || "", n: 1 }); }
  }
  for (const [u, o] of oy) {
    p("INSERT INTO sira_kod (id, adn, kod, zaman) VALUES (?, 'pilot', ?, ?) ON CONFLICT(id) DO UPDATE SET zaman = MIN(zaman, excluded.zaman)", u, o.ilkR, o.ilkT);
    p("INSERT INTO skor (id, ad, avatar, bolum, yildiz, bz, rs, nb, ny) VALUES (?, ?, NULL, ?, ?, ?, 0, ?, 0) ON CONFLICT(id) DO UPDATE SET bolum = MAX(bolum, excluded.bolum), yildiz = yildiz + excluded.yildiz, bz = MAX(bz, excluded.bz), nb = MAX(nb, excluded.nb)",
      u, "Pilot " + o.ilkR, o.bolum, o.kazan, o.son, o.bolum);
    p("INSERT OR IGNORE INTO oyuncu_ulke (id, ulke, ilk, gun) VALUES (?, ?, ?, ?)", u, o.cc || "??", o.ilkG, o.ilkG);
    p("INSERT INTO pano_huni_cihaz (id, gun, platform, kaynak, oynadi, bes, onbolum) VALUES (?, ?, ?, 'bilinmiyor', ?, ?, ?) ON CONFLICT(id) DO UPDATE SET oynadi = MAX(oynadi, excluded.oynadi), bes = MAX(bes, excluded.bes), onbolum = MAX(onbolum, excluded.onbolum), platform = CASE WHEN platform = '' THEN excluded.platform ELSE platform END",
      u, o.ilkG, o.pf, o.oynadi, o.enUstKazan >= 5 ? 1 : 0, o.enUstKazan >= 10 ? 1 : 0);
    if (o.v) p("INSERT OR IGNORE INTO reklam_paket (id, paket, gun, platform, derleme, surum, veri, gelir, adet) VALUES (?, ?, ?, ?, 0, ?, '[]', '[]', 0)", u, o.vr, o.vg, o.pf, o.v);      // canlı içerik sürümü (pano "güncel / eski")
    for (const [g, n] of o.gunler) p("INSERT INTO oynama_oyuncu (id, anahtar_karma, gun, say) VALUES (?, '', ?, ?) ON CONFLICT(id) DO UPDATE SET say = say + excluded.say", u, g, n);
  }
  for (const x of reklam.values())
    p("INSERT INTO reklam_sayac (gun, id, olay, yer, platform, derleme, surum, bolum, say) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?) ON CONFLICT(gun, id, olay, yer, platform, derleme) DO UPDATE SET say = say + excluded.say, surum = excluded.surum, bolum = excluded.bolum",
      x.g, x.u, x.olay, x.yer, x.pf, x.v, x.lv, x.n);
  for (const x of satin.values())
    p("INSERT INTO satin_sayac (gun, id, urun, platform, derleme, surum, say) VALUES (?, ?, ?, ?, 0, ?, ?) ON CONFLICT(gun, id, urun, platform, derleme) DO UPDATE SET say = say + excluded.say", x.g, x.u, x.urun, x.pf, x.v, x.n);
  return d;
}

// kaynak = oyunun D1'i (jf_ev), hedef = pano D1'i (Knock Shot şeması). Döner: { islenen, son, bekleyen }
export async function jkTazele(kaynak, hedef, simdi = Date.now(), K = KOPRU) {
  for (const s of SEMA_KOPRU) await hedef.prepare(s).run();
  const dur = Object.fromEntries((await tum(hedef, "SELECT ad, deger FROM jk_durum")).map((r) => [r.ad, r.deger]));
  if (dur.zaman && simdi - dur.zaman < K.araSn * 1000) return { islenen: 0, son: dur.son || 0, atlandi: true };
  let son = dur.son || 0, islenen = 0, birikme = false;
  if (dur.son === undefined) await hedef.prepare("INSERT OR IGNORE INTO jk_durum (ad, deger) VALUES ('son', 0)").run();
  for (let i = 0; i < K.enCokParti; i++) {
    const l = await tum(kaynak, "SELECT rowid AS r, t, g, u, v, pf, cc, ev, lv, a, b, c, s FROM jf_ev WHERE rowid > ? ORDER BY rowid LIMIT ?", son, K.parti);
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
    const kazandi = new Set(l.filter((r) => r.ev === "lv_win").map((r) => r.u));
    const atla = new Set(), gecmisAl = [], ek = [];
    for (const u of uler) {
      if (var_.has(u)) continue;
      const abd = bekle.has(u) || (ilkSatir.get(u).cc === "US");
      if (abd && !kazandi.has(u)) { atla.add(u); if (!bekle.has(u)) ek.push(hedef.prepare("INSERT OR IGNORE INTO jk_bekle (u, zaman) VALUES (?, ?)").bind(u, simdi)); }
      else if (bekle.has(u)) gecmisAl.push(u);      // bekleyen cihaz sayfa geçti: bütün geçmişiyle eklenir
    }
    let satir = l.filter((r) => !atla.has(r.u) && !gecmisAl.includes(r.u));
    for (const u of gecmisAl) {
      satir = satir.concat(await tum(kaynak, "SELECT rowid AS r, t, g, u, v, pf, cc, ev, lv, a, b, c, s FROM jf_ev WHERE u = ? AND rowid <= ? ORDER BY rowid", u, ust));
      ek.push(hedef.prepare("DELETE FROM jk_bekle WHERE u = ?").bind(u));
    }
    satir.sort((a, b) => a.r - b.r);
    // geç gelen satır: Onur'un günlük özetleri (pano_gun_ozet, kesin=1) o günden itibaren yeniden hesaplanır (KS'de bunu oynama_paket tetikleyicisi yapar; bizde oynama'ya doğrudan yazılıyor)
    const enEski = satir.reduce((m, r) => (m === null || r.g < m ? r.g : m), null);
    if (enEski) ek.push(hedef.prepare("UPDATE pano_gun_ozet SET kesin = 0 WHERE kesin = 1 AND gun >= ?").bind(enEski));
    try { await yaz(hedef, [...deyimler(hedef, satir), ...ek]); }
    catch (e) { await hedef.prepare("UPDATE jk_durum SET deger = ? WHERE ad = 'son' AND deger = ?").bind(son, ust).run(); throw e; }      // yazılamadıysa aralığı geri bırak
    son = ust; islenen += l.length;
    if (l.length < K.parti) break;
    if (i === K.enCokParti - 1) birikme = true;      // daha satır var: bir sonraki istek beklemeden sürdürür
  }
  if (islenen) await hedef.batch([
    hedef.prepare("DELETE FROM skor_bolum"),
    hedef.prepare("INSERT INTO skor_bolum (bolum, sayi) SELECT bolum, COUNT(*) FROM skor GROUP BY bolum")]);
  if (birikme) await hedef.prepare("DELETE FROM pano_sonuc").run().catch(() => {});      // geride satır varken saklanan ekran yarım veriyle hesaplanmış olabilir
  if (!birikme) await hedef.prepare("INSERT INTO jk_durum (ad, deger) VALUES ('zaman', ?) ON CONFLICT(ad) DO UPDATE SET deger = excluded.deger").bind(simdi).run();
  const bk = (await tum(hedef, "SELECT COUNT(*) AS n FROM jk_bekle"))[0];
  return { islenen, son, birikme, bekleyen: bk ? bk.n : 0 };
}
