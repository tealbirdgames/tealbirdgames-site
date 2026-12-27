import { adGecmisYaz } from './lib/adgecmis.mjs';
// Jetfold GENEL SIRALAMA (27 Ara 2026, Cem): adını yazan oyuncular hikâyede kaçıncı sırada. Yalnız gerçek oyuncular; bilgisayar pilotu yok.
// Oyuncu ancak adını kendisi kaydedince girer (oyundaki ad kartı görüneceğini söyler) ve istediği an çıkar: satır silinir.
//   POST /api/jf-sira          {u, oku:1}                      → tablo
//   POST /api/jf-sira          {u, c, ad, lv, us, pf}          → kaydet + tablo ({ok:false, hata:'ad'}: ad uygun değil)
//   POST /api/jf-sira-sil      {u}                             → tablodan çık
//   POST /api/jf-sira-bildir   {u, p}                          → adı bildir (3 ayrı oyuncu bildirince "Pilot 1234" görünür)
// u = satırın gizli anahtarı (kurulum numarası; telefon değişse de kayıtla taşınır, kimseye gösterilmez), c = şu anki kurulum (pano adı bununla eşler), p = herkese görünen kısa rastgele numara.
// Tablo: oyunun D1'i (jf_sira, jf_sirab). Bütün oyuncular arasındaki yaklaşık yer: pano D1'indeki skor_bolum (yalnız sayılar).
const K = { enCokLv: 5000, enCokUs: 5000, ust: 100, bildirim: 3, saatteYeni: 600, bellekMs: 15000 };
const AD_RE = /^[\p{L}\p{M}\p{N} _.]+$/u, HARF_RE = /\p{L}/u;
const YASAK = ['admin', 'moderator', 'tealbird', 'jetfold', 'destek', 'support', 'yetkili', 'resmi', 'official'];
const duz = (s) => s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/0/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/[ _.]/g, '');
export function siraAd(s, kotu) {
  if (typeof s !== 'string') return null;
  const ad = s.normalize('NFKC').replace(/\s+/g, ' ').trim(), n = [...ad].length;
  if (n < 3 || n > 16 || !AD_RE.test(ad) || !HARF_RE.test(ad) || kotu(ad) || YASAK.some((w) => duz(ad).includes(w))) return null;
  return ad;
}
const tam = (v, lo, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null; };
const ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
const yeniP = () => { const b = new Uint8Array(8); crypto.getRandomValues(b); let s = ''; for (const x of b) s += ABC[x % ABC.length]; return s; };
const gor = (r) => (r.gizli ? 'Pilot ' + r.no : r.ad);
const sat = (r) => [r.p, gor(r), r.lv, r.us];

let hazir = false;
export async function siraKur(db) {
  if (hazir) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS jf_sira (u TEXT PRIMARY KEY, p TEXT NOT NULL UNIQUE, no INTEGER NOT NULL, ad TEXT NOT NULL, lv INTEGER NOT NULL, us INTEGER NOT NULL DEFAULT 0, pf TEXT, c TEXT, t INTEGER NOT NULL, gun INTEGER NOT NULL, ulas INTEGER NOT NULL, adt INTEGER NOT NULL, gizli INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID'),
    db.prepare('CREATE INDEX IF NOT EXISTS jf_sira_s ON jf_sira (lv DESC, us DESC, ulas ASC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS jf_sira_a ON jf_sira (adt)'),
    db.prepare('CREATE TABLE IF NOT EXISTS jf_sirab (p TEXT NOT NULL, kim TEXT NOT NULL, t INTEGER, PRIMARY KEY (p, kim)) WITHOUT ROWID'),
  ]);
  hazir = true;
}

const bellek = { t: 0, n: 0, ust: [], ht: 0, h: null };
async function hepsi(pano, lv, simdi) {      // bütün oyuncular (adını yazmayanlar dahil): yalnız "hangi bölümde kaç kişi" sayıları
  if (!pano) return null;
  try {
    if (!bellek.h || simdi - bellek.ht > 120000) { bellek.h = (await pano.prepare('SELECT bolum, sayi FROM skor_bolum').all()).results || []; bellek.ht = simdi; }
    let n = 0, ust = 0; for (const r of bellek.h) { n += r.sayi; if (r.bolum > lv) ust += r.sayi; }
    return n >= 30 ? { n, sira: ust + 1 } : null;
  } catch (e) { return null; }
}
export async function siraTablo(db, pano, u, simdi, taze) {
  if (taze || simdi - bellek.t > K.bellekMs) {
    const { results } = await db.prepare('SELECT p, no, ad, lv, us, gizli FROM jf_sira ORDER BY lv DESC, us DESC, ulas ASC LIMIT ?').bind(K.ust).all();
    const c = await db.prepare('SELECT COUNT(*) AS n FROM jf_sira').first();
    bellek.ust = results.map(sat); bellek.n = c ? c.n : 0; bellek.t = simdi;
  }
  const o = { ok: true, n: bellek.n, ust: bellek.ust, ben: null, yakin: [], hepsi: null };
  const b = u ? await db.prepare('SELECT p, no, ad, lv, us, ulas, gizli FROM jf_sira WHERE u = ?').bind(u).first() : null;
  if (!b) return o;
  const ONDE = '(lv > ?1 OR (lv = ?1 AND (us > ?2 OR (us = ?2 AND ulas < ?3))))', GERI = '(lv < ?1 OR (lv = ?1 AND (us < ?2 OR (us = ?2 AND ulas > ?3))))';
  const s = await db.prepare('SELECT COUNT(*) AS n FROM jf_sira WHERE ' + ONDE).bind(b.lv, b.us, b.ulas).first();
  const sira = (s ? s.n : 0) + 1;
  o.ben = { p: b.p, sira, ad: gor(b), lv: b.lv, us: b.us };
  o.hepsi = await hepsi(pano, b.lv, simdi);
  if (sira > K.ust) {
    const y = (await db.prepare('SELECT p, no, ad, lv, us, gizli FROM jf_sira WHERE ' + ONDE + ' ORDER BY lv ASC, us ASC, ulas DESC LIMIT 2').bind(b.lv, b.us, b.ulas).all()).results;
    const a = (await db.prepare('SELECT p, no, ad, lv, us, gizli FROM jf_sira WHERE ' + GERI + ' ORDER BY lv DESC, us DESC, ulas ASC LIMIT 2').bind(b.lv, b.us, b.ulas).all()).results;
    o.yakin = [...y.reverse().map((r, i) => [sira - y.length + i, ...sat(r)]), [sira, ...sat(b)], ...a.map((r, i) => [sira + 1 + i, ...sat(r)])];
  }
  return o;
}

export async function siraIsle(tur, b, { db, pano, kotu, okPid, simdi = Date.now() }) {
  if (!b || typeof b !== 'object' || !okPid(b.u)) return { durum: 400, govde: { ok: false, hata: 'gecersiz' } };
  await siraKur(db);
  if (tur === 'jf-sira-sil') {
    const r = await db.prepare('SELECT p, c FROM jf_sira WHERE u = ?').bind(b.u).first();
    if (r) { await db.batch([db.prepare('DELETE FROM jf_sira WHERE u = ?').bind(b.u), db.prepare('DELETE FROM jf_sirab WHERE p = ? OR kim = ?').bind(r.p, b.u)]); await siraPanoSil(pano, r.c || b.u); }
    bellek.t = 0; return { durum: 200, govde: { ok: true } };
  }
  if (tur === 'jf-sira-bildir') {
    if (typeof b.p !== 'string' || !/^[a-z0-9]{8}$/.test(b.p)) return { durum: 400, govde: { ok: false, hata: 'gecersiz' } };
    const t = await db.prepare('SELECT u, p, gizli FROM jf_sira WHERE p = ?').bind(b.p).first();
    // yalnız tabloda adı olan oyuncu bildirebilir: rastgele numaralarla ad gizletilemesin
    const ben = await db.prepare('SELECT 1 AS v FROM jf_sira WHERE u = ?').bind(b.u).first();
    if (t && ben && t.u !== b.u && !t.gizli) {
      await db.prepare('INSERT OR IGNORE INTO jf_sirab (p, kim, t) VALUES (?, ?, ?)').bind(t.p, b.u, simdi).run();
      const n = await db.prepare('SELECT COUNT(*) AS n FROM jf_sirab WHERE p = ?').bind(t.p).first();
      if (n && n.n >= K.bildirim) { await db.prepare('UPDATE jf_sira SET gizli = 1 WHERE p = ?').bind(t.p).run(); bellek.t = 0; }
    }
    return { durum: 200, govde: { ok: true } };
  }
  if (b.oku) return { durum: 200, govde: await siraTablo(db, pano, b.u, simdi) };
  const ad = siraAd(b.ad, kotu); if (!ad) return { durum: 200, govde: { ok: false, hata: 'ad' } };
  let lv = tam(b.lv, 1, K.enCokLv), us = tam(b.us || 0, 0, K.enCokUs); if (lv === null || us === null) return { durum: 400, govde: { ok: false, hata: 'gecersiz' } };
  const pf = ['ios', 'android', 'web'].includes(b.pf) ? b.pf : null, c = okPid(b.c) ? b.c : b.u;
  const e = await db.prepare('SELECT ad, lv, us, gun, c FROM jf_sira WHERE u = ?').bind(b.u).first();
  if (!e) {
    const y = await db.prepare('SELECT COUNT(*) AS n FROM jf_sira WHERE adt > ?').bind(simdi - 3600000).first();
    if (y && y.n >= K.saatteYeni) return { durum: 200, govde: { ok: false, hata: 'yogun' } };
    await db.prepare('INSERT OR IGNORE INTO jf_sira (u, p, no, ad, lv, us, pf, c, t, gun, ulas, adt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(b.u, yeniP(), 1000 + Math.floor(Math.random() * 9000), ad, lv, us, pf, c, simdi, simdi, simdi, simdi).run();
  } else {
    // bir sayfa birkaç saniyeden kısa sürmez: iki kayıt arasındaki süreden fazla ilerleme sayılmaz
    const pay = 3 + Math.floor((simdi - e.gun) / 5000); lv = Math.min(Math.max(lv, e.lv), e.lv + pay); us = Math.min(Math.max(us, e.us), e.us + pay);
    const ileri = lv > e.lv || us > e.us, yeniAd = ad !== e.ad || c !== e.c;
    await db.prepare('UPDATE jf_sira SET ad = ?, lv = ?, us = ?, pf = COALESCE(?, pf), c = ?, gun = ?, ulas = CASE WHEN ? THEN ? ELSE ulas END, adt = CASE WHEN ? THEN ? ELSE adt END WHERE u = ?')
      .bind(ad, lv, us, pf, c, simdi, ileri ? 1 : 0, simdi, yeniAd ? 1 : 0, simdi, b.u).run();
    if (yeniAd && e.c && e.c !== c) await siraPanoSil(pano, e.c);
  }
  return { durum: 200, govde: await siraTablo(db, pano, b.u, simdi, true) };
}

// ---- PANO: oyuncunun yazdığı ad, "Pilot 1484" yerine görünsün. jk_ad = kurulum → ad; skor satırı sonradan gelirse de ad kaybolmaz.
const PANO_AD = 'UPDATE skor SET ad = (SELECT j.ad FROM jk_ad j WHERE j.id = skor.id) WHERE id IN (SELECT id FROM jk_ad) AND ad <> (SELECT j.ad FROM jk_ad j WHERE j.id = skor.id)';
// 27 Ara 2026: ad değişince "eski → yeni" satırı (Onur'un "isim değiştirenler" kartı ad_gecmis'ten okur). İlk kez ad yazmak değişiklik sayılmaz.
export async function siraPanoYaz(kaynak, hedef) {
  if (!kaynak || !hedef) return 0;
  await siraKur(kaynak); await hedef.prepare('CREATE TABLE IF NOT EXISTS jk_ad (id TEXT PRIMARY KEY, ad TEXT NOT NULL) WITHOUT ROWID').run();
  const d = await hedef.prepare("SELECT deger FROM jk_durum WHERE ad = 'ad_son'").first(), son = d ? d.deger : 0;
  const { results } = await kaynak.prepare('SELECT u, c, ad, adt FROM jf_sira WHERE adt > ? ORDER BY adt LIMIT 400').bind(son).all();
  const eski = results.length ? new Map(((await hedef.prepare('SELECT id, ad FROM jk_ad WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(results.map((r) => r.c || r.u))).all()).results || []).map((r) => [r.id, r.ad])) : new Map();
  for (const r of results) { const id = r.c || r.u; if (eski.has(id) && eski.get(id) !== r.ad) await adGecmisYaz(hedef, id, eski.get(id), r.ad, r.adt).catch(() => 0); }
  const l = results.map((r) => hedef.prepare('INSERT INTO jk_ad (id, ad) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET ad = excluded.ad').bind(r.c || r.u, r.ad));
  if (results.length) l.push(hedef.prepare("INSERT INTO jk_durum (ad, deger) VALUES ('ad_son', ?) ON CONFLICT(ad) DO UPDATE SET deger = excluded.deger").bind(results[results.length - 1].adt));
  l.push(hedef.prepare(PANO_AD)); await hedef.batch(l);
  return results.length;
}
export async function siraPanoSil(hedef, id) {
  if (!hedef) return;
  try { await hedef.batch([hedef.prepare('DELETE FROM jk_ad WHERE id = ?').bind(id), hedef.prepare('DELETE FROM ad_gecmis WHERE id = ?').bind(id), hedef.prepare("UPDATE skor SET ad = COALESCE('Pilot ' || (SELECT kod FROM sira_kod WHERE id = ?1), 'Pilot') WHERE id = ?1").bind(id)]); }
  catch (e) { if (!/no such table/i.test(String(e && e.message))) throw e; }
}
