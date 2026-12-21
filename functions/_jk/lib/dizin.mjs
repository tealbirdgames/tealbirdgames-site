// KNOCK SHOT — SIRALAMA DİZİNİ (OYUN 24). Oyuncu kayıtlarının asıl yeri yine çekirdeğin deposu ("oyuncu:<kimlik>"); burası onun SIRALI KOPYASIdır.
// Amaç: hiçbir istek bütün oyuncuları okumasın. Sayfa = dizinden N satır; "kendi sıran" = küçük özet tablolarının toplamı + kendi kovanda kısa tarama.
//
//   skor        (id, ad, avatar, bolum, yildiz, bz, rs, nb, ny)   dizin: (nb, ny, bz, rs)      nb = -bolum, ny = -yildiz → tek yönlü (artan) sıra
//   skor_bolum  (bolum, sayi)            ≤ 76 satır      } tetikleyiciler tutar; sıra hesabında "benden ilerideki bölümlerde kaç kişi var"
//   skor_ozet   (bolum, yildiz, sayi)    bölüm başına ≤ 226 satır   } "aynı bölümde benden çok yıldızlı kaç kişi var"
//   hafta_skor  (tur 'h'|'k', hafta, id, puan, ikincil, zaman, rs, np, ni)   dizin: (tur, hafta, np, ni, zaman, rs)     h = haftalık turnuva, k = kule
//   hafta_ozet  (tur, hafta, puan, sayi)                                      puan ≤ 400 (kat ≤ 300)
// Sıra kuralı çekirdekle aynı: bölüm ↓, yıldız ↓, o bölüme erken ulaşan ↑. Eşitlikte çekirdek kimliğe bakıyordu; burada 'rs' (kayıtta atanan rastgele sayı):
// yalnız aynı milisaniyede aynı skora ulaşanların kendi arasındaki sırayı etkiler ve sayfa imlecinde kimlik taşınmasını gerektirmez.
export const DIZIN = { ofsetEnCok: 2000, kovaTara: 500, kovaTahmin: 2000, kurDilim: 25, otoDilim: 50, otoKilitMs: 30000 };      // OYUN 26: kovaTara 2000 → 500; kova kovaTahmin'den büyükse yalnız sondan taranır, olmazsa kovanın ortası
export const SEMA_DIZIN = [
  "CREATE TABLE IF NOT EXISTS sira_kod (id TEXT PRIMARY KEY, adn TEXT NOT NULL, kod INTEGER NOT NULL, zaman INTEGER NOT NULL, UNIQUE (adn, kod))",   // lib/siralama.mjs ile AYNI tanım (okuma sorguları buna bağlanır)
  "CREATE TABLE IF NOT EXISTS skor (id TEXT PRIMARY KEY, ad TEXT NOT NULL, avatar TEXT, bolum INTEGER NOT NULL, yildiz INTEGER NOT NULL, bz INTEGER NOT NULL, rs INTEGER NOT NULL, nb INTEGER NOT NULL, ny INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS skor_sira ON skor (nb, ny, bz, rs)",
  "CREATE INDEX IF NOT EXISTS skor_bz ON skor (bz)",      // PANO 2: "şu an oyunda" (son dakikalarda kaydolan / bölüm geçen) sayımı taramasın
  "CREATE TABLE IF NOT EXISTS skor_bolum (bolum INTEGER PRIMARY KEY, sayi INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS skor_ozet (bolum INTEGER NOT NULL, yildiz INTEGER NOT NULL, sayi INTEGER NOT NULL, PRIMARY KEY (bolum, yildiz))",
  "CREATE TABLE IF NOT EXISTS hafta_skor (tur TEXT NOT NULL, hafta TEXT NOT NULL, id TEXT NOT NULL, puan INTEGER NOT NULL, ikincil INTEGER NOT NULL, zaman INTEGER NOT NULL, rs INTEGER NOT NULL, np INTEGER NOT NULL, ni INTEGER NOT NULL, PRIMARY KEY (tur, hafta, id))",
  "CREATE INDEX IF NOT EXISTS hafta_sira ON hafta_skor (tur, hafta, np, ni, zaman, rs)",
  "CREATE TABLE IF NOT EXISTS hafta_ozet (tur TEXT NOT NULL, hafta TEXT NOT NULL, puan INTEGER NOT NULL, sayi INTEGER NOT NULL, PRIMARY KEY (tur, hafta, puan))",
  // özet tabloları tetikleyicilerle tutulur: asıl satırla AYNI işlemde değişir (iki istek yarışsa da sayım bozulmaz)
  "CREATE TRIGGER IF NOT EXISTS skor_ekle AFTER INSERT ON skor BEGIN INSERT INTO skor_bolum (bolum, sayi) VALUES (NEW.bolum, 1) ON CONFLICT(bolum) DO UPDATE SET sayi = sayi + 1; INSERT INTO skor_ozet (bolum, yildiz, sayi) VALUES (NEW.bolum, NEW.yildiz, 1) ON CONFLICT(bolum, yildiz) DO UPDATE SET sayi = sayi + 1; END",
  "CREATE TRIGGER IF NOT EXISTS skor_sil AFTER DELETE ON skor BEGIN UPDATE skor_bolum SET sayi = sayi - 1 WHERE bolum = OLD.bolum; UPDATE skor_ozet SET sayi = sayi - 1 WHERE bolum = OLD.bolum AND yildiz = OLD.yildiz; END",
  "CREATE TRIGGER IF NOT EXISTS skor_degis AFTER UPDATE OF bolum, yildiz ON skor WHEN OLD.bolum <> NEW.bolum OR OLD.yildiz <> NEW.yildiz BEGIN UPDATE skor_bolum SET sayi = sayi - 1 WHERE bolum = OLD.bolum; UPDATE skor_ozet SET sayi = sayi - 1 WHERE bolum = OLD.bolum AND yildiz = OLD.yildiz; INSERT INTO skor_bolum (bolum, sayi) VALUES (NEW.bolum, 1) ON CONFLICT(bolum) DO UPDATE SET sayi = sayi + 1; INSERT INTO skor_ozet (bolum, yildiz, sayi) VALUES (NEW.bolum, NEW.yildiz, 1) ON CONFLICT(bolum, yildiz) DO UPDATE SET sayi = sayi + 1; END",
  "CREATE TRIGGER IF NOT EXISTS hafta_ekle AFTER INSERT ON hafta_skor BEGIN INSERT INTO hafta_ozet (tur, hafta, puan, sayi) VALUES (NEW.tur, NEW.hafta, NEW.puan, 1) ON CONFLICT(tur, hafta, puan) DO UPDATE SET sayi = sayi + 1; END",
  "CREATE TRIGGER IF NOT EXISTS hafta_sil AFTER DELETE ON hafta_skor BEGIN UPDATE hafta_ozet SET sayi = sayi - 1 WHERE tur = OLD.tur AND hafta = OLD.hafta AND puan = OLD.puan; END",
  "CREATE TRIGGER IF NOT EXISTS hafta_degis AFTER UPDATE OF puan ON hafta_skor WHEN OLD.puan <> NEW.puan BEGIN UPDATE hafta_ozet SET sayi = sayi - 1 WHERE tur = OLD.tur AND hafta = OLD.hafta AND puan = OLD.puan; INSERT INTO hafta_ozet (tur, hafta, puan, sayi) VALUES (NEW.tur, NEW.hafta, NEW.puan, 1) ON CONFLICT(tur, hafta, puan) DO UPDATE SET sayi = sayi + 1; END",
  // OYUN 27: kendiliğinden kurulumun durumu. ad = 'kur' (sonra: imleç, bitti, kilit: bu ana kadar kilitli, islenen, tur) | 'hafta' (sonra: bakımın son yapıldığı gün)
  "CREATE TABLE IF NOT EXISTS dizin_durum (ad TEXT PRIMARY KEY, sonra TEXT, bitti INTEGER NOT NULL DEFAULT 0, kilit INTEGER NOT NULL DEFAULT 0, islenen INTEGER NOT NULL DEFAULT 0, tur INTEGER NOT NULL DEFAULT 0, zaman INTEGER NOT NULL DEFAULT 0)",
  "INSERT OR IGNORE INTO dizin_durum (ad) VALUES ('kur')",
  "INSERT OR IGNORE INTO dizin_durum (ad) VALUES ('hafta')",
  "INSERT OR IGNORE INTO dizin_durum (ad, tur) VALUES ('no', 1)"                                    // kurulum numarası (KURULUM_NO): artırılırsa dizin silinip baştan kurulur
];
const kurulu = new WeakSet();
export async function dizinHazir(db) { if (kurulu.has(db)) return; await db.batch(SEMA_DIZIN.map((s) => db.prepare(s))); kurulu.add(db); }
const rsUret = () => Math.floor(Math.random() * 9007199254740991);
const avatarYazi = (a) => (a ? JSON.stringify(a.tur === "resim" ? { tur: "hazir", id: "h1" } : a) : null);
const avatarCoz = (s) => { if (!s) return null; try { return JSON.parse(s); } catch { return null; } };

// bir oyuncu kaydını (çekirdeğin deposundaki nesne) dizine işler. Yalnız DEĞİŞEN satır yazılır (D1'de yazma kotası dar).  → yazılan ifade sayısı
export async function dizinYaz(db, o, cikti) {      // cikti (isteğe bağlı): { eskiAd } doldurulur (PANO 2: ad geçmişi; ek okuma yok)
  await dizinHazir(db);
  const eski = await db.batch([
    db.prepare("SELECT ad, avatar, bolum, yildiz, bz FROM skor WHERE id = ?").bind(o.id),
    db.prepare("SELECT tur, hafta, puan, ikincil FROM hafta_skor WHERE id = ? AND tur = 'h' AND hafta = ?").bind(o.id, o.hafta ? o.hafta.id : ""),
    db.prepare("SELECT tur, hafta, puan, ikincil FROM hafta_skor WHERE id = ? AND tur = 'k' AND hafta = ?").bind(o.id, o.kule ? o.kule.id : "")
  ]);
  const s = eski[0].results[0], av = avatarYazi(o.avatar), bz = o.bolumZamani || 0, is = [];
  if (cikti) cikti.eskiAd = s ? s.ad : null;
  if (!s) is.push(db.prepare("INSERT INTO skor (id, ad, avatar, bolum, yildiz, bz, rs, nb, ny) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET ad = excluded.ad, avatar = excluded.avatar, bolum = excluded.bolum, yildiz = excluded.yildiz, bz = excluded.bz, nb = excluded.nb, ny = excluded.ny")
    .bind(o.id, o.ad, av, o.bolum, o.yildiz, bz, rsUret(), -o.bolum, -o.yildiz));
  else if (s.ad !== o.ad || s.avatar !== av || s.bolum !== o.bolum || s.yildiz !== o.yildiz || s.bz !== bz)
    is.push(db.prepare("UPDATE skor SET ad = ?, avatar = ?, bolum = ?, yildiz = ?, bz = ?, nb = ?, ny = ? WHERE id = ?").bind(o.ad, av, o.bolum, o.yildiz, bz, -o.bolum, -o.yildiz, o.id));
  const hafta = (tur, kayit, puan, ikincil, var_) => {
    if (!kayit || !(puan > 0)) return;
    if (!var_) is.push(db.prepare("INSERT INTO hafta_skor (tur, hafta, id, puan, ikincil, zaman, rs, np, ni) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(tur, hafta, id) DO UPDATE SET puan = excluded.puan, ikincil = excluded.ikincil, zaman = excluded.zaman, np = excluded.np, ni = excluded.ni")
      .bind(tur, kayit.id, o.id, puan, ikincil, kayit.zaman || 0, rsUret(), -puan, -ikincil));
    else if (var_.puan !== puan || var_.ikincil !== ikincil) is.push(db.prepare("UPDATE hafta_skor SET puan = ?, ikincil = ?, zaman = ?, np = ?, ni = ? WHERE tur = ? AND hafta = ? AND id = ?").bind(puan, ikincil, kayit.zaman || 0, -puan, -ikincil, tur, kayit.id, o.id));
  };
  hafta("h", o.hafta, o.hafta ? o.hafta.puan : 0, o.bolum, eski[1].results[0]);
  hafta("k", o.kule, o.kule ? o.kule.kat : 0, 0, eski[2].results[0]);
  if (is.length) await db.batch(is);
  return is.length;
}
export async function dizinSil(db, id) { await dizinHazir(db); await db.batch([db.prepare("DELETE FROM skor WHERE id = ?").bind(id), db.prepare("DELETE FROM hafta_skor WHERE id = ?").bind(id)]); }

// ---- okuma ----
const SUTUN = "s.id AS id, s.ad AS ad, s.avatar AS avatar, s.bolum AS bolum, s.yildiz AS yildiz, s.bz AS bz, s.rs AS rs, k.kod AS kod";
const satirYap = (r) => ({ id: r.id, ad: r.ad, kod: r.kod == null ? null : String(r.kod).padStart(4, "0"), bolum: r.bolum, yildiz: r.yildiz, avatar: avatarCoz(r.avatar), ...(r.puan !== undefined ? { puan: r.puan } : {}), _a: r.puan !== undefined ? [-r.puan, -r.ikincil, r.zaman, r.hrs] : [-r.bolum, -r.yildiz, r.bz, r.rs] });
// ÖZET (histogram) — herkese aynı, küçük ve yavaş değişen veri. `bellek(anahtar, uret)` verilirse (uçta 60 sn önbellek; functions/api/[[yol]].js) oradan gelir:
//   bolumler: [[bolum, sayi]…] (≤ 76 satır) · yildizlar(b): [[yildiz, sayi]…] (≤ 226) · puanlar: [[puan, sayi]…]
const dogrudan = (anahtar, uret) => uret();
const ozetBolum = (db, bellek) => (bellek || dogrudan)("genel-bolum", async () => (await db.prepare("SELECT bolum, sayi FROM skor_bolum WHERE sayi > 0").all()).results.map((x) => [x.bolum, x.sayi]));
const ozetYildiz = (db, bolum, bellek) => (bellek || dogrudan)("genel-b" + bolum, async () => (await db.prepare("SELECT yildiz, sayi FROM skor_ozet WHERE bolum = ? AND sayi > 0").bind(bolum).all()).results.map((x) => [x.yildiz, x.sayi]));
const ozetPuan = (db, tur, hafta, bellek) => (bellek || dogrudan)(tur + "-" + hafta, async () => (await db.prepare("SELECT puan, sayi FROM hafta_ozet WHERE tur = ? AND hafta = ? AND sayi > 0").bind(tur, hafta).all()).results.map((x) => [x.puan, x.sayi]));
const topla = (l, kosul) => l.reduce((a, x) => (kosul(x[0]) ? a + x[1] : a), 0);
// olcut: 'genel' | 'hafta' | 'kule'.  → toplam oyuncu sayısı
export async function dizinToplam(db, olcut, hafta, bellek) {
  await dizinHazir(db);
  if (bellek) return topla(olcut === "genel" ? await ozetBolum(db, bellek) : await ozetPuan(db, olcut === "hafta" ? "h" : "k", hafta, bellek), () => true);
  const r = olcut === "genel" ? await db.prepare("SELECT COALESCE(SUM(sayi), 0) AS n FROM skor_bolum").first()
    : await db.prepare("SELECT COALESCE(SUM(sayi), 0) AS n FROM hafta_ozet WHERE tur = ? AND hafta = ?").bind(olcut === "hafta" ? "h" : "k", hafta).first();
  return r.n;
}
// sıralı okuma. { sonra: [a,b,c,d] (bu anahtardan SONRAKİ satırlar) | once: [..] (ÖNCEKİ satırlar, yakından uzağa) | ofset }  → satırlar (sıralı)
export async function dizinOku(db, olcut, hafta, { adet = 50, ofset = 0, sonra = null, once = null } = {}) {
  await dizinHazir(db);
  const an = once || sonra, yon = once ? "<" : ">", sira = once ? "DESC" : "ASC";
  if (olcut === "genel") {
    const r = await db.prepare("SELECT " + SUTUN + " FROM skor s LEFT JOIN sira_kod k ON k.id = s.id " + (an ? "WHERE (s.nb, s.ny, s.bz, s.rs) " + yon + " (?, ?, ?, ?) " : "") +
      `ORDER BY s.nb ${sira}, s.ny ${sira}, s.bz ${sira}, s.rs ${sira} LIMIT ? OFFSET ?`).bind(...(an || []), adet, an ? 0 : ofset).all();
    return r.results.map(satirYap);
  }
  const tur = olcut === "hafta" ? "h" : "k";
  const r = await db.prepare("SELECT " + SUTUN + ", h.puan AS puan, h.ikincil AS ikincil, h.zaman AS zaman, h.rs AS hrs FROM hafta_skor h JOIN skor s ON s.id = h.id LEFT JOIN sira_kod k ON k.id = h.id WHERE h.tur = ? AND h.hafta = ? " +
    (an ? "AND (h.np, h.ni, h.zaman, h.rs) " + yon + " (?, ?, ?, ?) " : "") + `ORDER BY h.np ${sira}, h.ni ${sira}, h.zaman ${sira}, h.rs ${sira} LIMIT ? OFFSET ?`).bind(tur, hafta, ...(an || []), adet, an ? 0 : ofset).all();
  return r.results.map(satirYap);
}
// belirli kimliklerin satırları (arkadaş listesi; en çok ~100 kimlik) → sıralı
export async function dizinKimlikler(db, olcut, hafta, idler) {
  await dizinHazir(db); const l = [];
  for (let i = 0; i < idler.length; i += 90) { const d = idler.slice(i, i + 90), soru = d.map(() => "?").join(",");
    const r = olcut === "genel" ? await db.prepare("SELECT " + SUTUN + " FROM skor s LEFT JOIN sira_kod k ON k.id = s.id WHERE s.id IN (" + soru + ")").bind(...d).all()
      : await db.prepare("SELECT " + SUTUN + ", h.puan AS puan, h.ikincil AS ikincil, h.zaman AS zaman, h.rs AS hrs FROM hafta_skor h JOIN skor s ON s.id = h.id LEFT JOIN sira_kod k ON k.id = h.id WHERE h.tur = ? AND h.hafta = ? AND h.id IN (" + soru + ")").bind(olcut === "hafta" ? "h" : "k", hafta, ...d).all();
    l.push(...r.results.map(satirYap)); }
  return l.sort((a, b) => { for (let i = 0; i < 4; i++) if (a._a[i] !== b._a[i]) return a._a[i] - b._a[i]; return 0; });
}
// bir oyuncunun sırası. → { satir, sira, yaklasik } | null.
// Kendi satırı HER ZAMAN taze okunur. Önündeki oyuncu sayısı özetten (bellek varsa en çok 60 sn bayat → sıra birkaç kişi oynayabilir; skor/bölüm değerleri etkilenmez).
// Kova (aynı bölüm + yıldız / aynı puan) içindeki yer: önce kovanın SONUNDAN en çok kovaTara satır sayılır (kovaya yeni giren oyuncu sondadır → ucuz ve tam).
// Sonda değilse: kova ≤ kovaTahmin ise baştan da sayılır; daha kalabalıksa (ör. herkes 1. bölümde, 0 yıldız) sayılmaz, kovanın ORTASI verilir → 'yaklasik' (hata ≤ kova / 2).
export async function dizinSira(db, olcut, hafta, id, A = DIZIN, bellek) {
  const [ben] = await dizinKimlikler(db, olcut, hafta, [id]); if (!ben) return null;
  const KT = A.kovaTahmin === undefined ? Infinity : A.kovaTahmin;
  let ileride, kova, once, sonra;
  const say = async (sql, ...d) => (await db.prepare("SELECT COUNT(*) AS n FROM (" + sql + " LIMIT " + (A.kovaTara + 1) + ")").bind(...d).first()).n;
  if (olcut === "genel") {
    if (bellek) { const [bl, yl] = [await ozetBolum(db, bellek), await ozetYildiz(db, ben.bolum, bellek)];
      ileride = topla(bl, (b) => b > ben.bolum) + topla(yl, (y) => y > ben.yildiz); kova = Math.max(1, topla(yl, (y) => y === ben.yildiz));
    } else { const r = await db.batch([db.prepare("SELECT COALESCE(SUM(sayi), 0) AS n FROM skor_bolum WHERE bolum > ?").bind(ben.bolum),
        db.prepare("SELECT COALESCE(SUM(sayi), 0) AS n FROM skor_ozet WHERE bolum = ? AND yildiz > ?").bind(ben.bolum, ben.yildiz),
        db.prepare("SELECT sayi AS n FROM skor_ozet WHERE bolum = ? AND yildiz = ?").bind(ben.bolum, ben.yildiz)]);
      ileride = r[0].results[0].n + r[1].results[0].n; kova = r[2].results[0] ? r[2].results[0].n : 1; }
    const orta = () => ({ satir: ben, sira: ileride + Math.round(kova / 2), yaklasik: true });
    sonra = await say("SELECT 1 FROM skor WHERE nb = ? AND ny = ? AND (bz, rs) > (?, ?)", ...ben._a);
    if (sonra <= A.kovaTara) return { satir: ben, sira: ileride + Math.max(kova, sonra + 1) - sonra, yaklasik: false };
    if (kova > KT) return orta();
    once = await say("SELECT 1 FROM skor WHERE nb = ? AND ny = ? AND (bz, rs) < (?, ?)", ...ben._a);
    if (once <= A.kovaTara) return { satir: ben, sira: ileride + once + 1, yaklasik: false };
    return orta();
  }
  const tur = olcut === "hafta" ? "h" : "k";
  if (bellek) { const pl = await ozetPuan(db, tur, hafta, bellek); ileride = topla(pl, (x) => x > ben.puan); kova = Math.max(1, topla(pl, (x) => x === ben.puan)); }
  else { const r = await db.batch([db.prepare("SELECT COALESCE(SUM(sayi), 0) AS n FROM hafta_ozet WHERE tur = ? AND hafta = ? AND puan > ?").bind(tur, hafta, ben.puan),
      db.prepare("SELECT sayi AS n FROM hafta_ozet WHERE tur = ? AND hafta = ? AND puan = ?").bind(tur, hafta, ben.puan)]);
    ileride = r[0].results[0].n; kova = r[1].results[0] ? r[1].results[0].n : 1; }
  sonra = await say("SELECT 1 FROM hafta_skor WHERE tur = ? AND hafta = ? AND np = ? AND (ni, zaman, rs) > (?, ?, ?)", tur, hafta, ...ben._a);
  if (sonra <= A.kovaTara) return { satir: ben, sira: ileride + Math.max(kova, sonra + 1) - sonra, yaklasik: false };
  if (kova > KT) return { satir: ben, sira: ileride + Math.round(kova / 2), yaklasik: true };
  once = await say("SELECT 1 FROM hafta_skor WHERE tur = ? AND hafta = ? AND np = ? AND (ni, zaman, rs) < (?, ?, ?)", tur, hafta, ...ben._a);
  if (once <= A.kovaTara) return { satir: ben, sira: ileride + once + 1, yaklasik: false };
  return { satir: ben, sira: ileride + Math.round(kova / 2), yaklasik: true };
}

// ---- kurulum / onarım (yönetici): depodaki oyuncu kayıtlarını dilim dilim dizine işler. Canlıda bir kez, yayından ÖNCE çalıştırılır. ----
// kodVer: lib/siralama.mjs'den verilir (döngüsel içe aktarma olmasın).  → { islenen, sonra: sıradaki imleç | null }
export async function dizinKur(db, sonra, kodVer, simdi = Date.now(), A = DIZIN) {
  await dizinHazir(db);
  let r; try { r = await db.prepare("SELECT k, v FROM depo WHERE k > ? AND k < 'oyuncu;' ORDER BY k LIMIT ?").bind(sonra && sonra > "oyuncu:" ? sonra : "oyuncu:", A.kurDilim).all(); } catch (e) { return { islenen: 0, sonra: null, hata: "depo tablosu yok" }; }
  let son = null, n = 0;
  for (const x of r.results) { son = x.k; let o = null; try { o = JSON.parse(x.v); } catch {} if (!o || !o.id || !o.ad) continue; await kodVer(db, o.id, o.ad, simdi); await dizinYaz(db, o); n++; }
  return { islenen: n, sonra: r.results.length === A.kurDilim ? son : null };
}
// ---- KENDİLİĞİNDEN KURULUM (OYUN 27): yönetici anahtarı gerekmez; her istek arkasında bir parti. ----
// Durum: dizin_durum > 'kur'. → { bitti, sonra, islenen, tur }
const bittiBellek = new WeakSet();                            // aynı db nesnesi için "bitti" bir kez görülünce bir daha sorulmaz
export async function dizinDurum(db, no) {                    // no: istenen kurulum numarası (verilmezse bakılmaz)
  if (bittiBellek.has(db) && !(no > 1)) return { bitti: true };
  await dizinHazir(db);
  const oku = async () => { const l = (await db.prepare("SELECT ad, sonra, bitti, islenen, tur FROM dizin_durum WHERE ad IN ('kur', 'no')").all()).results, r = l.find((x) => x.ad === "kur"), n = l.find((x) => x.ad === "no");
    return { bitti: !!(r && r.bitti), sonra: r ? r.sonra : null, islenen: r ? r.islenen : 0, tur: r ? r.tur : 0, no: n ? n.tur : 1 }; };
  let d = await oku();
  if (no > d.no && Number.isInteger(no) && no < 1e9) {         // numara artırılmış: dizin baştan. Koşullu UPDATE işi yalnız bir isteğe verir.
    const al = await db.prepare("UPDATE dizin_durum SET tur = ? WHERE ad = 'no' AND tur < ?").bind(no, no).run();
    if (al.meta.changes === 1) { bittiBellek.delete(db);
      await db.batch([db.prepare("UPDATE dizin_durum SET sonra = NULL, bitti = 0, kilit = 0, islenen = 0 WHERE ad = 'kur'"),      // önce "bitmedi" (liste hemen eski yola döner), sonra tablolar boşaltılır
        db.prepare("DELETE FROM skor"), db.prepare("DELETE FROM hafta_skor"), db.prepare("DELETE FROM skor_bolum"), db.prepare("DELETE FROM skor_ozet"), db.prepare("DELETE FROM hafta_ozet")]); }
    d = await oku();
  }
  if (d.bitti && !(no > d.no)) bittiBellek.add(db); else bittiBellek.delete(db);
  return d;
}
// Bir parti (A.otoDilim oyuncu) işler. → { durum: 'bitti' | 'mesgul' | 'islendi' | 'hata', islenen, sonra }
// KİLİT: koşullu UPDATE (kilit < şimdi) yalnız bir isteğe 1 satır döndürür; kilit otoKilitMs sonra kendiliğinden düşer (yarıda kesilen parti yeniden işlenir).
// ÇİFT İŞLEME ZARARSIZ: bütün eklemeler "yoksa ekle" (ON CONFLICT DO NOTHING / OR IGNORE). Dizinde zaten olan oyuncu (kurulum sırasında skor yazmış,
//   yazma kancası eklemiş) EZİLMEZ → kurulumun okuduğu eski değer, oyuncunun yeni skorunun üstüne yazılamaz.
// Sorgu sayısı oyuncu sayısından bağımsız: 1 kilit + 1 imleç + 1 depo okuma + 1 toplu yazma (9 deyim) + 1 kod denetimi + 1 durum = 6 çağrı.
export async function dizinOtoKur(db, yardim, simdi = Date.now(), A = DIZIN) {
  await dizinHazir(db);
  if (bittiBellek.has(db)) return { durum: "bitti", islenen: 0 };
  const kilit = simdi + A.otoKilitMs + Math.floor(Math.random() * 1000);
  const al = await db.prepare("UPDATE dizin_durum SET kilit = ? WHERE ad = 'kur' AND bitti = 0 AND kilit < ?").bind(kilit, simdi).run();
  if (al.meta.changes !== 1) { const d = await dizinDurum(db); return { durum: d.bitti ? "bitti" : "mesgul", islenen: 0 }; }
  try {
    const d = await db.prepare("SELECT sonra FROM dizin_durum WHERE ad = 'kur'").first();
    let satirlar;
    try { satirlar = (await db.prepare("SELECT k, v FROM depo WHERE k > ? AND k < 'oyuncu;' ORDER BY k LIMIT ?").bind(d && d.sonra && d.sonra > "oyuncu:" ? d.sonra : "oyuncu:", A.otoDilim).all()).results; }
    catch (e) { if (/no such table/i.test(String(e && e.message))) satirlar = []; else throw e; }      // depo tablosu yok = hiç oyuncu yok
    const oy = [];
    for (const x of satirlar) { let o = null; try { o = JSON.parse(x.v); } catch {} if (o && o.id && o.ad) oy.push(o); }
    if (oy.length) {
      const adaylar = await Promise.all(oy.map((o) => yardim.kodAdaylari(o.id)));
      const skor = oy.map((o) => [o.id, o.ad, avatarYazi(o.avatar), o.bolum | 0, o.yildiz | 0, o.bolumZamani || 0, rsUret()]);
      const hafta = [];
      for (const o of oy) {
        if (o.hafta && o.hafta.id && o.hafta.puan > 0) hafta.push(["h", String(o.hafta.id), o.id, o.hafta.puan | 0, o.bolum | 0, o.hafta.zaman || 0, rsUret()]);
        if (o.kule && o.kule.id && o.kule.kat > 0) hafta.push(["k", String(o.kule.id), o.id, o.kule.kat | 0, 0, o.kule.zaman || 0, rsUret()]);
      }
      const kimlikler = JSON.stringify(oy.map((o) => o.id)), J = (i) => "json_extract(value, '$[" + i + "]')";
      const is = [db.prepare("INSERT INTO skor (id, ad, avatar, bolum, yildiz, bz, rs, nb, ny) SELECT " + [0, 1, 2, 3, 4, 5, 6].map(J).join(", ") + ", -" + J(3) + ", -" + J(4) + " FROM json_each(?) WHERE true ON CONFLICT(id) DO NOTHING").bind(JSON.stringify(skor))];
      if (hafta.length) is.push(db.prepare("INSERT INTO hafta_skor (tur, hafta, id, puan, ikincil, zaman, rs, np, ni) SELECT " + [0, 1, 2, 3, 4, 5, 6].map(J).join(", ") + ", -" + J(3) + ", -" + J(4) + " FROM json_each(?) WHERE true ON CONFLICT(tur, hafta, id) DO NOTHING").bind(JSON.stringify(hafta)));
      for (let t = 0; t < 4; t++)                             // kod: her oyuncunun t. adayı; (ad, kod) doluysa ya da oyuncunun kodu zaten varsa satır atlanır
        is.push(db.prepare("INSERT OR IGNORE INTO sira_kod (id, adn, kod, zaman) SELECT " + [0, 1, 2].map(J).join(", ") + ", ? FROM json_each(?)").bind(simdi, JSON.stringify(oy.map((o, i) => [o.id, yardim.adAnahtar(o.ad), adaylar[i][t]]))));
      // parti okunduktan sonra silinmiş oyuncu (verimi sil) dizinde hayalet kalmasın
      const yok = " IN (SELECT value FROM json_each(?)) AND NOT EXISTS (SELECT 1 FROM depo WHERE k = 'oyuncu:' || id)";
      is.push(db.prepare("DELETE FROM skor WHERE id" + yok).bind(kimlikler), db.prepare("DELETE FROM hafta_skor WHERE id" + yok).bind(kimlikler), db.prepare("DELETE FROM sira_kod WHERE id" + yok).bind(kimlikler));
      await db.batch(is);
      const kodlu = new Set((await db.prepare("SELECT id FROM sira_kod WHERE id IN (SELECT value FROM json_each(?))").bind(kimlikler).all()).results.map((x) => x.id));
      let ek = 0; for (const o of oy) if (!kodlu.has(o.id) && ek++ < 5 && (await db.prepare("SELECT 1 AS v FROM skor WHERE id = ?").bind(o.id).first())) await yardim.kodVer(db, o.id, o.ad, simdi);      // dört adayı da dolu çıkan (çok nadir): tek tek, en çok 5
    }
    const bitti = satirlar.length < A.otoDilim, son = satirlar.length ? satirlar[satirlar.length - 1].k : (d ? d.sonra : null);
    const yz = await db.prepare("UPDATE dizin_durum SET sonra = ?, bitti = ?, kilit = 0, islenen = islenen + ?, tur = tur + 1, zaman = ? WHERE ad = 'kur' AND kilit = ?").bind(son, bitti ? 1 : 0, oy.length, simdi, kilit).run();
    if (bitti && yz.meta.changes === 1) bittiBellek.add(db);
    return { durum: "islendi", islenen: oy.length, sonra: bitti ? null : son, bitti };
  } catch (e) {
    try { await db.prepare("UPDATE dizin_durum SET kilit = 0 WHERE ad = 'kur' AND kilit = ?").bind(kilit).run(); } catch (e2) {}
    return { durum: "hata", islenen: 0, hata: String(e && e.message || e).slice(0, 200) };
  }
}
// Haftalık bakım, anahtarsız: günde (UTC) en çok bir kez. Koşullu UPDATE günü yalnız bir isteğe verir. → silinen satır | null (bugün yapılmış)
export async function dizinOtoHafta(db, gun, esikHafta) {
  await dizinHazir(db);
  const al = await db.prepare("UPDATE dizin_durum SET sonra = ?, tur = tur + 1 WHERE ad = 'hafta' AND (sonra IS NULL OR sonra < ?)").bind(gun, gun).run();
  if (al.meta.changes !== 1) return null;
  const n = await dizinHaftaBakim(db, esikHafta, 2000);
  await db.prepare("UPDATE dizin_durum SET islenen = islenen + ? WHERE ad = 'hafta'").bind(n).run();
  return n;
}
// kurulumu baştan başlatır (yönetici; olağan akışta gerekmez)
export async function dizinOtoSifirla(db) { await dizinHazir(db); bittiBellek.delete(db); await db.prepare("UPDATE dizin_durum SET sonra = NULL, bitti = 0, kilit = 0 WHERE ad = 'kur'").run(); }
// özet tablolarını asıl tablolardan yeniden sayar (şüphe halinde; bütün satırları okur → yalnız yönetici, seyrek)
export async function dizinOzetOnar(db) {
  await dizinHazir(db);
  await db.batch([db.prepare("DELETE FROM skor_bolum"), db.prepare("DELETE FROM skor_ozet"), db.prepare("DELETE FROM hafta_ozet"),
    db.prepare("INSERT INTO skor_bolum (bolum, sayi) SELECT bolum, COUNT(*) FROM skor GROUP BY bolum"),
    db.prepare("INSERT INTO skor_ozet (bolum, yildiz, sayi) SELECT bolum, yildiz, COUNT(*) FROM skor GROUP BY bolum, yildiz"),
    db.prepare("INSERT INTO hafta_ozet (tur, hafta, puan, sayi) SELECT tur, hafta, puan, COUNT(*) FROM hafta_skor GROUP BY tur, hafta, puan")]);
}
// eski haftaların satırları (sıralama yalnız ±8 günlük haftayı gösterir): yönetici bakımı, dilimle
export async function dizinHaftaBakim(db, esikHafta, enCok = 5000) {
  await dizinHazir(db);
  const r = await db.prepare("DELETE FROM hafta_skor WHERE rowid IN (SELECT rowid FROM hafta_skor WHERE hafta < ? LIMIT ?)").bind(esikHafta, enCok).run();
  await db.prepare("DELETE FROM hafta_ozet WHERE hafta < ? AND sayi <= 0").bind(esikHafta).run();
  return r.meta.changes;
}
