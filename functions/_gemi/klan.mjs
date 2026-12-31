// Yüzen Kale klan sunucusu (Cem: "klan altyapısını oluşturalım", 29.12.2026). Cloudflare Pages Functions + D1 (bağlama adı GEMI, şema: sunucu/sema.sql)
// Kimlik: ilk kullanımda telefona verilen rastgele jeton. Sunucuda yalnız özeti durur. IP, e-posta, gerçek ad tutulmaz.
// Bütün uçlar POST. Başlık: x-gemi: <id>.<jeton>  (kayit hariç)
//  kayit {ad}                 -> {id, jeton, ad}
//  durum {kosk,kupa,bina,al}  -> {ben, klan|null, gelen:[{no,tip,ad}]}   al: telefona işlenen son bağış numarası
//  ad {ad} · yuz {r,c} (profil resmi, çerçeve) · liste {ara} · kur {ad,bust,acik} · katil {id} · ayril · ayar {bust,acik} · rol {kim,rol} · at {kim}
//  Baskın uçları baskin.mjs, lig uçları lig.mjs, sohbet, yardım ve dükkân hayat.mjs
//  Google/Apple ile giriş giris.mjs, arkadaşlık ve oyuncu arama arkadas.mjs, sosyal sayfa hediyesi sosyal.mjs, telefonun bildirim adresi bildir.mjs
//  iste {tip,yer} · ver {kim,tip} · sikayet {id} · sil
// Gemi yedeği: yedek {veri} · kod (yeni taşıma kodu) · tasi {kod} -> {id, jeton, ad, veri, kod}  (kimliksiz; eski telefonun jetonu biter) · yorum {metin,bilgi}
import K from './mantik.mjs';
import { kotuAd } from './suzgec.mjs';
import { baskinUc } from './baskin.mjs';
import { sosyalUc } from './sosyal.mjs';
import { bildirUc, supheliBildir } from './bildir.mjs';
import { ligUc, haftaNo } from './lig.mjs';
import { hayatUc } from './hayat.mjs';
import { etkUc } from './etkinlik.mjs';
import { girisUc } from './giris.mjs';
import { denizUc } from './deniz.mjs';
import { semaHazir, olayKimli, temizlikBak, hakVer } from './tablo.mjs';
import { denetle } from './denet.mjs';
import { yonetimUc } from './yonetim.mjs';
import { arkUc } from './arkadas.mjs';

// asker yerleri mantik.js ASKER ile aynı olmalı (dene.mjs denetler)
export const YER = { kilic: 1, tufek: 1, tokmak: 3, yagmaci: 1, barutcu: 2, balon: 5, bombaci: 3, hekim: 5, zipkinci: 4, dalgic: 8 };
const EN = 50, ISTEK_BEK = 600e3, BUST = 50, SIKAYET = 3, GUN = 86400e3;
const YEDEK_EN = 48e3, SEZON_HEDEF = 2000, DUNYA_EN = 25;   // bir dünyada en çok 25 klan (Onur'un harita taslağı)
const UYE = 1, YARDIMCI = 2, LIDER = 3;
export const destekYer = (sv) => (sv > 0 ? 3 + Math.floor((sv - 1) * 0.42) : 0);

const H = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST,OPTIONS', 'access-control-allow-headers': 'content-type,x-gemi' };
// simdi: sunucunun saati. Kaptan Defteri'nin süresi ve sezon günü telefonun saatine güvenmesin diye (kaynak/kabuk.js, saat)
const yanit = (o, st = 200) => new Response(JSON.stringify({ simdi: Date.now(), ...o }), { status: st, headers: H });
class Hata extends Error { constructor(kod, st = 409) { super(kod); this.kod = kod; this.st = st; } }
const dur = (kod, st) => { throw new Hata(kod, st); };

const ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';           // 32 harf: 0/O ve 1/I yok, elle yazılırken karışmasın
const rastgele = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => ABC[x & 31]).join('');
const ozet = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((x) => x.toString(16).padStart(2, '0')).join('');
const esit = (a, b) => { if (a.length !== b.length) return false; let f = 0; for (let i = 0; i < a.length; i++) f |= a.charCodeAt(i) ^ b.charCodeAt(i); return f === 0; };
const tam = (v, lo, hi, yok) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : yok; };
// harf, rakam, boşluk ve birkaç işaret kalır: görünmez karakter, yön değiştiren karakter ve HTML işaretleri elenir
const temiz = (s) => (typeof s === 'string' ? [...s.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} .!?_-]/gu, '').replace(/\p{M}{3,}/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('').trim() : '');
const sade = (s) => s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/\p{M}/gu, '');
// aramada ad ve ikinci kelimesi: "Kaptan Cem" hem "kap" hem "cem" yazınca bulunur
const araYap = (ad) => { const s = sade(ad), i = s.indexOf(' '); return [s, i > 0 ? s.slice(i + 1) : s]; };
const kodYap = (s) => String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 12);
const kodYap16 = (s) => String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 20);
const uygunAd = (s, kodu) => { const a = temiz(s); if ([...a].length < 3 || !/\p{L}/u.test(a)) dur(kodu + '_kisa', 400); if (kotuAd(a)) dur(kodu + '_kotu', 400); return a; };

// aynı adresten kısa sürede çok kayıt açılmasın: sayaç yalnız önbellekte durur, veritabanına IP yazılmaz
async function kayitSinir(req, en, ad = '') {
  try {
    const ip = req.headers.get('cf-connecting-ip'); if (!ip || typeof caches === 'undefined') return;
    const a = new Request('https://gemi.sinir/' + (await ozet('gemi' + ad + ip))), c = caches.default, e = await c.match(a), n = e ? +(await e.text()) : 0;
    if (n >= en) dur('yavas', 429);
    await c.put(a, new Response(String(n + 1), { headers: { 'cache-control': 'max-age=3600' } }));
  } catch (e) { if (e instanceof Hata) throw e; }
}

// oyuncu başına dakikalık sınır (arama, arkadaşlık, gezme). Sayaç yalnız önbellekte durur
const DAKIKA = { arkekle: 15, arkcevap: 40, oyuncuara: 30, gez: 30, bak: 40, acik: 40, liste: 30, davetle: 15, yuz: 20 };
async function dakikaSinir(o, yol, c) {
  if (!Object.hasOwn(DAKIKA, yol) || typeof caches === 'undefined') return; const en = +(c && c.env && c.env.GEMI_DAKIKA) || DAKIKA[yol];
  try {
    const a = new Request(`https://gemi.sinir/d/${o.id}/${yol}/${Math.floor(Date.now() / 60e3)}`), e = await caches.default.match(a), n = e ? +(await e.text()) : 0; if (n >= en) dur('yavas', 429);
    await caches.default.put(a, new Response(String(n + 1), { headers: { 'cache-control': 'max-age=90' } }));
  } catch (e) { if (e instanceof Hata) throw e; }
}

async function kimlik(db, req) {
  const m = /^([0-9A-Z]{9})\.([0-9A-Z]{32})$/.exec(req.headers.get('x-gemi') || ''); if (!m) dur('kimlik', 401);
  const o = await db.prepare('SELECT * FROM oyuncu WHERE id=?').bind(m[1]).first();
  if (!o) dur('kimlik', 401); if (!esit(o.jeton, await ozet(m[2]))) dur('tasindi', 401);
  return o;
}
// kim ve kime: oyuncu satırı ({id,ad}) ya da düz yazı. Numara, hesap silinince adı bulup "?" yapmak için durur
const olay = (db, klan, tur, kim = '', kime = '', ek = '') => {
  const ad = (x) => (x && typeof x === 'object' ? x.ad : x), no = (x) => (x && typeof x === 'object' ? x.id : null), d = [klan, tur, ad(kim), ad(kime), String(ek), Date.now()];
  return olayKimli() ? db.prepare('INSERT INTO olay(klan,tur,kim,kime,ek,t,kimid,kimeid) VALUES(?,?,?,?,?,?,?,?)').bind(...d, no(kim), no(kime)) : db.prepare('INSERT INTO olay(klan,tur,kim,kime,ek,t) VALUES(?,?,?,?,?,?)').bind(...d);
};
// silinen oyuncunun adı bütün klan günlüklerinde "?" olur. Numarasız eski satırlar: son klanında adı tutanlar
const olayAdsiz = (db, o) => [...(olayKimli() ? ['kim', 'kime'].map((x) => db.prepare(`UPDATE olay SET ${x}='?',${x}id=NULL WHERE ${x}id=?`).bind(o.id)) : []),
  ...(o.klan ? ['kim', 'kime'].map((x) => db.prepare(`UPDATE olay SET ${x}='?' WHERE klan=? AND ${x}=?${x === 'kime' ? " AND tur<>'ars'" : ''}${olayKimli() ? ` AND ${x}id IS NULL` : ''}`).bind(o.klan, o.ad)) : [])];
// üye sayısı ve kupa her değişiklikte baştan sayılır, kayma olmaz
const say = (db, k) => db.prepare('UPDATE klan SET uye=(SELECT COUNT(*) FROM oyuncu WHERE klan=?1), kupa=(SELECT COALESCE(SUM(kupa),0) FROM oyuncu WHERE klan=?1), son=?2 WHERE id=?1').bind(k, Date.now());
// klan başına son 60 olay durur
const olayKirp = (db, k) => db.prepare('DELETE FROM olay WHERE klan=?1 AND no<(SELECT no FROM olay WHERE klan=?1 ORDER BY no DESC LIMIT 1 OFFSET 60)').bind(k);
const klanda = (o) => { if (!o.klan) dur('klansiz'); };
const kart = (k) => ({ id: k.id, ad: k.ad, bust: k.bust, acik: !!k.acik, uye: k.uye, kupa: k.kupa });

const ARAC = { dur, tam, kodYap, rastgele }, SOS = sosyalUc(ARAC), BIL = bildirUc(ARAC), LIG = ligUc(ARAC), HAYAT = hayatUc({ ...ARAC, klanda: (o) => klanda(o), yenile: (db, id) => yenile(db, id), olay: (...a) => olay(...a) }), ETK = etkUc({ ...ARAC, klanda: (o) => klanda(o), olay: (...a) => olay(...a), kazan: HAYAT.kazan }), DNZ = denizUc({ dur, tam }), BAS = baskinUc(ARAC, LIG, ETK, () => DNZ), GIR = girisUc({ dur, rastgele, ozet }), ARK = arkUc({ dur, kodYap, sade, temiz });
// hile önlemi: 'uygula' (varsayılan) uymayan kaydı geri çevirir, 'izle' yalnız yazar, 'kapali' hiç bakmaz. Ortam değişkeni GEMI_DENET, yanlış alarmda mağaza sürümü istemeden değişir
const denetMod = (c) => (c && c.env && c.env.GEMI_DENET) || 'uygula';
// "Köşk 4, 8, 13" deneme düğmeleri yalnız geliştirme adresinde geçer. Yayında o adresin veritabanı ayrı olmalı (YAYIN-LISTESI.md)
const denemeYeri = (req) => /^(gemi\.tealbirdgames\.com|localhost|127\.0\.0\.1|[\w-]+\.tealbirdgames-site\.pages\.dev)$/.test(new URL(req.url).hostname);
async function durum(db, o, b, c) {
  // köşk, kupa ve klan binası sunucunun kabul ettiği kayıttan gelir; telefonun söylediği yalnız azaltabilir
  const say_ = denetMod(c) === 'uygula', t = Date.now(), kosk = Math.min(say_ ? Math.max(o.kosk, 1) : 13, tam(b.kosk, 1, 13, o.kosk)), kupa = Math.min(say_ ? o.kupa : 99999, tam(b.kupa, 0, 99999, o.kupa)), bina = Math.min(say_ ? o.bina : 13, tam(b.bina, 0, 13, o.bina)), al = tam(b.al, 0, 1e12, 0), Y = [];
  // boşuna yazma: yalnız değişince ya da 5 dakikada bir
  if (kosk !== o.kosk || kupa !== o.kupa || bina !== o.bina || t - o.gordu > 300e3) Y.push(db.prepare('UPDATE oyuncu SET kosk=?,kupa=?,bina=?,gordu=? WHERE id=?').bind(kosk, kupa, bina, t, o.id));
  if (o.klan && kupa !== o.kupa) Y.push(say(db, o.klan));
  if (al) Y.push(db.prepare('DELETE FROM bagis WHERE alan=? AND no<=?').bind(o.id, al));
  if (!o.ara) Y.push(db.prepare('UPDATE oyuncu SET ara=?,ara2=? WHERE id=?').bind(...araYap(o.ad), o.id));
  if (Y.length) await db.batch(Y);
  Object.assign(o, { kosk, kupa, bina });
  const r = await bak(db, o); r.ark = (await ARK.bekleyen(db, o.id).first()).n; if (kosk >= 4) Object.assign(r, await BAS.bak(db, o)); return r;
}
async function bak(db, o) {
  const t = Date.now(), ben = { id: o.id, ad: o.ad, yz: o.yuz || '', klan: o.klan || null, rol: o.rol, bek: Math.max(0, Math.ceil((o.istedi + ISTEK_BEK - t) / 1000)) };
  const G = db.prepare('SELECT no,tip,ad FROM bagis WHERE alan=? ORDER BY no LIMIT 20').bind(o.id);
  if (!o.klan) return { ben, klan: null, gelen: (await G.all()).results };
  const [g, k, u, i, l] = await db.batch([G,
    db.prepare('SELECT * FROM klan WHERE id=?').bind(o.klan),
    db.prepare('SELECT id,ad,yuz yz,rol,kosk,kupa,verdi,aldi,gordu FROM oyuncu WHERE klan=? ORDER BY rol DESC, kupa DESC, katildi LIMIT 50').bind(o.klan),
    db.prepare('SELECT i.oyuncu id,o.ad,i.tip,i.yer,i.dolu,i.t,o.bina FROM istek i JOIN oyuncu o ON o.id=i.oyuncu WHERE i.klan=? AND i.dolu<i.yer AND i.t>? ORDER BY i.t DESC LIMIT 50').bind(o.klan, t - GUN),
    db.prepare('SELECT no,tur,kim,kime,ek,t FROM olay WHERE klan=? ORDER BY no DESC LIMIT 20').bind(o.klan)]);
  const K = k.results[0]; if (!K) return { ben, klan: null, gelen: g.results };
  return { ben, gelen: g.results, klan: { ...(await HAYAT.bak(db, o)), ...(await ETK.bak(db, o)), ...kart(K), uyeler: u.results.map((x) => ({ ...x, once: Math.max(0, Math.round((t - x.gordu) / 60e3)), gordu: undefined })), istekler: i.results.map((x) => ({ ...x, t: undefined, once: Math.round((t - x.t) / 60e3) })), olaylar: l.results.map((x) => ({ ...x, t: undefined, once: Math.round((t - x.t) / 60e3) })) } };
}
const yenile = async (db, id) => bak(db, await db.prepare('SELECT * FROM oyuncu WHERE id=?').bind(id).first());

async function cik(db, o, tur, eden = '') {
  const k = o.klan;
  // yalnız hâlâ o klandaysa çıkar: iki istek üst üste gelirse ikincisi boşa gider
  const r = await db.prepare('UPDATE oyuncu SET klan=NULL,rol=0,verdi=0,aldi=0 WHERE id=? AND klan=?').bind(o.id, k).run(); if (!r.meta.changes) return;
  await db.batch([db.prepare('DELETE FROM istek WHERE oyuncu=?').bind(o.id), db.prepare('DELETE FROM bagis WHERE alan=?').bind(o.id), ...HAYAT.cik(db, o.id), olay(db, k, tur, o, eden),
    // lider gidince: önce yardımcı lider, yoksa en eski üye lider olur
    db.prepare('UPDATE oyuncu SET rol=3 WHERE id=(SELECT id FROM oyuncu WHERE klan=?1 ORDER BY rol DESC, katildi LIMIT 1) AND NOT EXISTS(SELECT 1 FROM oyuncu WHERE klan=?1 AND rol=3)').bind(k),
    say(db, k), ...HAYAT.bosKlan(db, k), ...ETK.bosKlan(db, k), db.prepare('DELETE FROM olay WHERE klan=?1 AND NOT EXISTS(SELECT 1 FROM oyuncu WHERE klan=?1)').bind(k), db.prepare('DELETE FROM klan WHERE id=?1 AND NOT EXISTS(SELECT 1 FROM oyuncu WHERE klan=?1)').bind(k)]);
}
// uygunsuz ad kaldırılır, oyuncu yeni ad seçemez. Üç şikâyette kendiliğinden, yönetim ekranında elle
async function adKaldir(db, id) {
  const k = id.length === 8 ? await db.prepare('SELECT id FROM klan WHERE id=?').bind(id).first() : null, u = k ? null : await db.prepare('SELECT id,ad,klan FROM oyuncu WHERE id=?').bind(id).first(); if (!k && !u) dur('gecersiz', 404);
  if (k) { await db.prepare('UPDATE klan SET ad=?,ara=? WHERE id=?').bind('Klan ' + id.slice(0, 4), 'klan ' + id.slice(0, 4).toLowerCase(), id).run(); return; }
  const y = 'Kaptan ' + id.slice(0, 4); await db.batch([db.prepare('UPDATE oyuncu SET ad=?,kilit=1,ara=?,ara2=? WHERE id=?').bind(y, ...araYap(y), id), db.prepare('UPDATE olay SET kim=?1 WHERE klan=?2 AND kim=?3').bind(y, u.klan || '', u.ad), db.prepare('UPDATE olay SET kime=?1 WHERE klan=?2 AND kime=?3').bind(y, u.klan || '', u.ad), db.prepare('UPDATE bagis SET ad=? WHERE veren=?').bind(y, id)]);
}
const uyeBul = async (db, o, kim) => (await db.prepare('SELECT * FROM oyuncu WHERE id=? AND klan=?').bind(kodYap(kim), o.klan).first()) || dur('uye_yok', 404);

const YON = yonetimUc({ dur, tam, adKaldir: (...a) => adKaldir(...a) });
const UC = {
  durum,
  async ad(db, o, b) { if (o.kilit) dur('ad_kilit'); const a = uygunAd(b.ad, 'ad'); await db.prepare('UPDATE oyuncu SET ad=?,ara=?,ara2=? WHERE id=?').bind(a, ...araYap(a), o.id).run(); return yenile(db, o.id); },
  // profil resmi ve çerçevesi (yalnız görünüş): sayı aralığı denetlenir. Resimler ve koşullar mantik.js PF_R, PF_C
  // resim ve çerçeve gerçekten kazanılmış mı: sunucudaki gemiye, sunucudaki lige bakılır. Klan çerçevesi klandan çıkınca da kalır
  async yuz(db, o, b, cx) {
    const r = tam(b.r, 0, K.PF_R.length - 1, -1), c = tam(b.c, -1, K.PF_C.length - 1, -2); if (r < 0 || c < -1) dur('gecersiz', 400);
    if (denetMod(cx) === 'uygula' && r + '.' + c !== o.yuz) {
      const [Y, L] = await db.batch([db.prepare('SELECT veri FROM yedek WHERE oyuncu=?').bind(o.id), db.prepare('SELECT MAX(MAX(lig),COALESCE(MAX(yeni),0)) n FROM ligde WHERE oyuncu=?').bind(o.id)]), s = Y.results[0] && JSON.parse(Y.results[0].veri), pf = (s && s.pf) || {};
      const hak = (k, l, i) => { const kos = l[i], var_ = Array.isArray(pf[k]) && pf[k].includes(i); return kos[0] === 'basta' ? !!s && (K.PF_BAS.includes(i) || k === 'C' || K.kosk(s) >= kos[1]) : !!s && (kos[0] === 'lig' ? Math.max(o.lig || 0, (L.results[0] || {}).n || 0) >= kos[1] : kos[0] === 'klan' ? !!o.klan || var_ : K.pfOldu({ ...s, pf: { hos: 1 } }, kos)); };
      if (!hak('R', K.PF_R, r) || (c >= 0 && !hak('C', K.PF_C, c))) dur('kazanilmadi');
    }
    const v = r + '.' + c; if (v !== o.yuz) await db.prepare('UPDATE oyuncu SET yuz=? WHERE id=?').bind(v, o.id).run(); return { yz: v }; },
  async liste(db, o, b) {
    const q = temiz(b.ara), kod = kodYap(b.ara);
    if (!q) return { klanlar: (await db.prepare('SELECT * FROM klan WHERE acik=1 AND uye<? ORDER BY son DESC LIMIT 20').bind(EN).all()).results.map(kart) };
    // kapalı klan yalnız kodu tam yazılınca bulunur
    const s = sade(q), r = await db.batch([db.prepare('SELECT * FROM klan WHERE id=?').bind(kod), db.prepare('SELECT * FROM klan WHERE acik=1 AND ara>=? AND ara<? ORDER BY ara LIMIT 20').bind(s, s + '\uffff')]);
    const V = new Map(); for (const x of r) for (const k of x.results) V.set(k.id, kart(k)); return { klanlar: [...V.values()] };
  },
  async kur(db, o, b) {
    if (o.klan) dur('zaten'); const ad = uygunAd(b.ad, 'klan_ad'), id = rastgele(8), t = Date.now();
    const r = await db.prepare('UPDATE oyuncu SET klan=?,rol=3,katildi=?,verdi=0,aldi=0 WHERE id=? AND klan IS NULL').bind(id, t, o.id).run(); if (!r.meta.changes) dur('zaten');
    await db.batch([db.prepare('INSERT INTO klan(id,ad,ara,bust,acik,uye,kupa,son,olustu,dunya) VALUES(?1,?2,?3,?4,?5,1,?6,?7,?7,?8)').bind(id, ad, sade(ad), tam(b.bust, 1, BUST, 1), b.acik === false ? 0 : 1, o.kupa, t, await DNZ.klanDunya(db, DUNYA_EN)), olay(db, id, 'kur', o)]);
    return yenile(db, o.id);
  },
  async katil(db, o, b) {
    if (o.klan) dur('zaten'); const id = kodYap(b.id), k = await db.prepare('SELECT * FROM klan WHERE id=?').bind(id).first(); if (!k) dur('klan_yok', 404);
    // tek cümlede: klan duruyorsa ve yer varsa girer, iki kişi aynı anda son yere giremez
    const r = await db.prepare('UPDATE oyuncu SET klan=?1,rol=1,katildi=?2,verdi=0,aldi=0 WHERE id=?3 AND klan IS NULL AND EXISTS(SELECT 1 FROM klan WHERE id=?1) AND (SELECT COUNT(*) FROM oyuncu WHERE klan=?1)<?4').bind(id, Date.now(), o.id, EN).run();
    if (!r.meta.changes) dur('dolu'); await db.batch([say(db, id), olay(db, id, 'katil', o), olayKirp(db, id)]); return yenile(db, o.id);
  },
  // harita: kendi dünyandaki klan limanları. Klansız oyuncu en yeni dünyayı görür
  async harita(db, o) {
    const k = o.klan ? await db.prepare('SELECT dunya FROM klan WHERE id=?').bind(o.klan).first() : await db.prepare('SELECT MAX(dunya) dunya FROM klan').first(), d = (k && k.dunya) || 1;
    return { dunya: d, klanlar: (await db.prepare('SELECT * FROM klan WHERE dunya=? ORDER BY (id=?) DESC, kupa DESC, olustu LIMIT 25').bind(d, o.klan || '').all()).results.map(kart) };
  },
  // klan arkadaşının gemisine bakma
  // herkesin gemisi gezilir. Klandaş ya da arkadaş değilse tuzakların yeri gösterilmez
  async gez(db, o, b) {
    const id = kodYap(b.kim), g = await db.prepare('SELECT g.veri,o.klan,EXISTS(SELECT 1 FROM arkadas a WHERE a.a=?1 AND a.b=?2 AND a.durum=1) dost FROM gemi g JOIN oyuncu o ON o.id=g.oyuncu WHERE g.oyuncu=?2').bind(o.id, id).first(); if (!g) dur('gemi_yok');
    const r = JSON.parse(g.veri); if (!g.dost && !(o.klan && g.klan === o.klan)) r.bina = r.bina.filter((x) => !(K.TIP[x.tip] || {}).tuzak); return { r };
  },
  // Mor Reis'in filosu: 28 günlük sezonda bütün oyuncuların lig yıldızları
  async sezon(db) { const h = haftaNo(), b = h - ((h - 2974) % 4 + 4) % 4, r = await db.prepare('SELECT COALESCE(SUM(yildiz),0) y FROM ligde WHERE hafta BETWEEN ? AND ?').bind(b, b + 3).first(); return { yildiz: r.y, hedef: SEZON_HEDEF }; },
  // arkadaş daveti: yeni oyuncu bir kez, ilk gününde yazılır. Köşk 4 olunca ikisine de 20 inci, bir kişi en çok 10 davet
  async davetle(db, o, b) {
    const k = kodYap(b.kod); if (k === o.id || Date.now() - o.olustu > GUN) dur('gecersiz', 400); const e = await db.prepare('SELECT id FROM oyuncu WHERE id=? AND olustu<?').bind(k, o.olustu).first(); if (!e) dur('gecersiz', 404);
    const r = await db.prepare('INSERT OR IGNORE INTO davet(yeni,eski,t) SELECT ?1,?2,?3 WHERE (SELECT COUNT(*) FROM davet WHERE eski=?2)<10').bind(o.id, k, Date.now()).run(); if (!r.meta.changes) dur('gecersiz'); return { tamam: true };
  },
  async davetler(db, o) { const l = (await db.prepare('SELECT o.ad,o.kosk,d.eodul al FROM davet d JOIN oyuncu o ON o.id=d.yeni WHERE d.eski=? ORDER BY d.t').bind(o.id).all()).results, y = await db.prepare('SELECT yodul FROM davet WHERE yeni=?').bind(o.id).first(); return { l, hazir: l.filter((x) => x.kosk >= 4 && !x.al).length + (y && !y.yodul && o.kosk >= 4 ? 1 : 0) }; },
  async davetodul(db, o) {
    const [a, b] = await db.batch([db.prepare('UPDATE davet SET eodul=1 WHERE eski=? AND eodul=0 AND (SELECT kosk FROM oyuncu WHERE id=davet.yeni)>=4').bind(o.id), db.prepare('UPDATE davet SET yodul=1 WHERE yeni=? AND yodul=0 AND ?>=4').bind(o.id, o.kosk)]);
    const n = a.meta.changes + b.meta.changes; if (!n) dur('odul_yok'); const ref = Date.now(); await hakVer(db, o.id, 'davet:' + ref, 20 * n).run(); return { inci: 20 * n, ref };
  },
  async ayril(db, o) { klanda(o); await cik(db, o, 'ayril'); return yenile(db, o.id); },
  async ayar(db, o, b) {
    klanda(o); const Y = [];
    if (b.bust !== undefined) { if (o.rol !== LIDER) dur('yetki', 403); Y.push(db.prepare('UPDATE klan SET bust=? WHERE id=?').bind(tam(b.bust, 1, BUST, 1), o.klan), olay(db, o.klan, 'bust', o)); }
    if (b.acik !== undefined) { if (o.rol < YARDIMCI) dur('yetki', 403); Y.push(db.prepare('UPDATE klan SET acik=? WHERE id=?').bind(b.acik ? 1 : 0, o.klan)); }
    if (Y.length) await db.batch(Y); return yenile(db, o.id);
  },
  async rol(db, o, b) {
    klanda(o); if (o.rol !== LIDER) dur('yetki', 403); const u = await uyeBul(db, o, b.kim), r = tam(b.rol, UYE, LIDER, 0); if (!r || u.id === o.id) dur('gecersiz', 400);
    const Y = [db.prepare('UPDATE oyuncu SET rol=? WHERE id=? AND klan=?').bind(r, u.id, o.klan), olay(db, o.klan, r === LIDER ? 'lider' : r > u.rol ? 'terfi' : 'indi', u, o)];
    if (r === LIDER) Y.push(db.prepare('UPDATE oyuncu SET rol=2 WHERE id=? AND klan=?').bind(o.id, o.klan)); await db.batch(Y); return yenile(db, o.id);
  },
  async at(db, o, b) { klanda(o); const u = await uyeBul(db, o, b.kim); if (o.rol < YARDIMCI || u.rol >= o.rol) dur('yetki', 403); await cik(db, u, 'at', o); return yenile(db, o.id); },
  async iste(db, o, b) {
    klanda(o); const t = Date.now(), yer = Math.min(destekYer(o.bina), tam(b.yer, 0, 9, 0)); if (!Object.hasOwn(YER, b.tip) || yer < 1) dur('gecersiz', 400);
    const r = await db.prepare('UPDATE oyuncu SET istedi=? WHERE id=? AND istedi<=?').bind(t, o.id, t - ISTEK_BEK).run(); if (!r.meta.changes) dur('bekle');
    await db.prepare('INSERT INTO istek(oyuncu,klan,tip,yer,dolu,t) VALUES(?1,?2,?3,?4,0,?5) ON CONFLICT(oyuncu) DO UPDATE SET klan=?2,tip=?3,yer=?4,dolu=0,t=?5').bind(o.id, o.klan, b.tip, yer, t).run();
    return yenile(db, o.id);
  },
  async ver(db, o, b) {
    klanda(o); const u = await uyeBul(db, o, b.kim); if (u.id === o.id || !Object.hasOwn(YER, b.tip)) dur('gecersiz', 400);
    // yer ayırma tek cümlede: iki kişi aynı anda gönderirse taşmaz
    const y = YER[b.tip], r = await db.prepare('UPDATE istek SET dolu=dolu+?1 WHERE oyuncu=?2 AND klan=?3 AND dolu+?1<=yer AND t>?4').bind(y, u.id, o.klan, Date.now() - GUN).run(); if (!r.meta.changes) dur('istek_dolu');
    await db.batch([db.prepare('INSERT INTO bagis(alan,veren,ad,tip,t) VALUES(?,?,?,?,?)').bind(u.id, o.id, o.ad, b.tip, Date.now()), db.prepare('UPDATE oyuncu SET verdi=verdi+? WHERE id=?').bind(y, o.id), db.prepare('UPDATE oyuncu SET aldi=aldi+? WHERE id=?').bind(y, u.id), olay(db, o.klan, 'ver', o, u, b.tip), HAYAT.kazan(db, o.id, 2 * y), olayKirp(db, o.klan)]);
    return yenile(db, o.id);
  },
  // üç ayrı oyuncu şikâyet edince ad kendiliğinden kaldırılır
  async sikayet(db, o, b) {
    const id = kodYap(b.id); if (id === o.id) dur('gecersiz', 400);
    const k = id.length === 8 ? await db.prepare('SELECT id FROM klan WHERE id=?').bind(id).first() : null, u = k ? null : await db.prepare('SELECT id,ad,klan FROM oyuncu WHERE id=?').bind(id).first(); if (!k && !u) dur('gecersiz', 404);
    await db.prepare('INSERT OR IGNORE INTO sikayet(hedef,eden,t) VALUES(?,?,?)').bind(id, o.id, Date.now()).run();
    if ((await db.prepare('SELECT COUNT(*) n FROM sikayet WHERE hedef=?').bind(id).first()).n >= SIKAYET) await adKaldir(db, id);
    return { tamam: true };
  },
  async yedek(db, o, b, c) {
    const v = b.veri; if (!v || typeof v !== 'object' || v.surum !== 1 || !Array.isArray(v.bina) || !v.bina.length || v.bina.length > 200) dur('gecersiz', 400);
    const m = JSON.stringify(v); if (m.length > YEDEK_EN) dur('buyuk', 413); if (denetMod(c) !== 'kapali') return denetYaz(db, o, v, b, c); const t = Date.now(), kosk = tam((v.bina.find((x) => x && x.tip === 'kosk') || {}).sv, 1, 13, 1);
    await db.prepare('INSERT INTO yedek(oyuncu,veri,kosk,t) VALUES(?1,?2,?3,?4) ON CONFLICT(oyuncu) DO UPDATE SET veri=?2,kosk=?3,t=?4 WHERE t<?5').bind(o.id, m, kosk, t, t - 5e3).run(); await BAS.gemiYaz(db, o, v); return { tamam: true };
  },
  // 16 harf, 80 bit. Sunucuda özeti durur; yeni kod istenince ya da kullanılınca eskisi geçmez
  async kod(db, o) { if (!(await db.prepare('SELECT 1 x FROM yedek WHERE oyuncu=?').bind(o.id).first())) dur('yedek_yok'); const k = rastgele(16); await db.prepare('UPDATE oyuncu SET kod=? WHERE id=?').bind(await ozet('kod' + k), o.id).run(); return { kod: k }; },
  async yorum(db, o, b) {
    const m = typeof b.metin === 'string' ? [...b.metin.replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim()].slice(0, 800).join('') : ''; if (m.length < 3) dur('gecersiz', 400); const t = Date.now();
    if ((await db.prepare('SELECT COUNT(*) n FROM yorum WHERE oyuncu=? AND t>?').bind(o.id, t - GUN).first()).n >= 5) dur('yavas', 429);
    await db.prepare('INSERT INTO yorum(oyuncu,metin,bilgi,t) VALUES(?,?,?,?)').bind(o.id, m, String(b.bilgi || '').slice(0, 120), t).run(); return { tamam: true };
  },
  async sil(db, o, b, c) { const izin = await GIR.izinOku(db, o.id); if (o.klan) await cik(db, o, 'ayril'); await db.batch([db.prepare('DELETE FROM bagis WHERE alan=?1 OR veren=?1').bind(o.id), db.prepare('DELETE FROM istek WHERE oyuncu=?').bind(o.id), db.prepare('DELETE FROM sikayet WHERE eden=?').bind(o.id), db.prepare('DELETE FROM yedek WHERE oyuncu=?').bind(o.id), db.prepare('DELETE FROM yorum WHERE oyuncu=?').bind(o.id), ...['ornek_kopya', 'denet', 'denetkayit', 'incihak'].map((x) => db.prepare(`DELETE FROM ${x} WHERE oyuncu=?`).bind(o.id)), ...BAS.sil(db, o.id), ...LIG.sil(db, o.id), ...HAYAT.sil(db, o.id), ...ETK.sil(db, o.id), ...DNZ.sil(db, o.id), ...GIR.sil(db, o.id), ...ARK.sil(db, o.id), ...SOS.sil(db, o.id), ...olayAdsiz(db, o), db.prepare('DELETE FROM davet WHERE yeni=?1 OR eski=?1').bind(o.id), db.prepare('DELETE FROM oyuncu WHERE id=?').bind(o.id)]); GIR.izinIptal(c, izin); return { tamam: true }; },
  ...BAS.uc, ...LIG.uc, ...HAYAT.uc, ...ETK.uc, ...GIR.uc, ...DNZ.uc, ...ARK.uc, ...SOS.uc, ...BIL.uc,
};

// ---- kaydı denetleyip yaz (31.12.2026). Uymazsa sunucudaki gemi geri döner: {geri}. Uyarsa asıl inci ve kupa döner: {yd:{inci,no,kupa}}
async function denetYaz(db, o, v, b, c) {
  const t = Date.now(), mod = denetMod(c), [Y, N, H] = await db.batch([db.prepare('SELECT veri,t FROM yedek WHERE oyuncu=?').bind(o.id), db.prepare('SELECT * FROM denet WHERE oyuncu=?').bind(o.id), db.prepare('SELECT ref,n,ek,say FROM incihak WHERE oyuncu=? AND say>0').bind(o.id)]);
  const y = Y.results[0], d = N.results[0], D0 = d ? JSON.parse(d.veri) : null, eski = y ? JSON.parse(y.veri) : null; if (y && t - y.t < (b.hemen ? 0 : 5e3)) return { tamam: true };
  const hak = new Map(H.results.map((x) => [x.ref, x])), kul = new Map(), al = (ref) => { const h = hak.get(ref); if (!h || h.say < 1) return null; h.say--; kul.set(ref, h); return h; };
  const r = denetle(eski, v, D0, { sn: y ? Math.max(0, (t - y.t) / 1000) : 0, gun: Math.floor(t / GUN), jeton: (x) => { const h = al(x); return h ? h.n : null; }, sat: al, reklam: +(c && c.env && c.env.GEMI_REKLAM_INCI) || 0, deneme: !!(c && c.request) && denemeYeri(c.request), serbest: !!(c && c.env && c.env.GEMI_ILK_SERBEST) && !!c.request && denemeYeri(c.request) });
  const yaz = (neden, ek) => db.prepare('INSERT INTO denetkayit(oyuncu,t,neden,ek) VALUES(?,?,?,?)').bind(o.id, t, neden, ek == null ? null : JSON.stringify(ek).slice(0, 300));
  if (r.red) {
    await db.batch([yaz(r.red, r.ek), db.prepare('UPDATE denet SET sapma=sapma+1 WHERE oyuncu=?').bind(o.id)]); supheliBildir(c, o.id, 'kayit: ' + r.red);
    if (mod === 'uygula') { if (!eski) dur('kayit_uymadi'); return { geri: { ...eski, inci: D0 ? D0.inci : eski.inci } }; }
  }
  // kupa: Köşk 4'ten sonra yalnız sunucunun denetlediği baskınlardan (baskin.mjs), öncesinde süreyle sınırlı
  const s = r.red ? v : r.veri, k = K.kosk(s), k0 = eski ? K.kosk(eski) : 1, taban = d && !r.yeni ? d.kupa : eski ? eski.kupa || 0 : 0, sn = y ? (t - y.t) / 1000 : 7200;
  const kupa = Math.min(tam(v.kupa, 0, 99999, 0), r.yeni ? 99999 : k0 < K.BASKIN_AC ? taban + 24 + Math.ceil(sn / 45) * 24 : taban); s.kupa = kupa; if (!r.red) s.zirh = r.zirh;
  const D = r.red ? D0 : r.D, Q = [db.prepare('INSERT INTO yedek(oyuncu,veri,kosk,t) VALUES(?1,?2,?3,?4) ON CONFLICT(oyuncu) DO UPDATE SET veri=?2,kosk=?3,t=?4').bind(o.id, JSON.stringify({ ...s, ink: undefined }), k, t), db.prepare('UPDATE oyuncu SET kosk=?,kupa=?,bina=?,gordu=? WHERE id=?').bind(k, kupa, K.tsv(s, 'klan'), t, o.id)];
  if (D) Q.push(db.prepare('INSERT INTO denet(oyuncu,veri,t,kupa) VALUES(?1,?2,?3,?4) ON CONFLICT(oyuncu) DO UPDATE SET veri=?2,t=?3,kupa=?4').bind(o.id, JSON.stringify(D), t, kupa));
  for (const [ref, h] of kul) Q.push(db.prepare('UPDATE incihak SET say=? WHERE oyuncu=? AND ref=?').bind(h.say, o.id, ref)); if (r.Y && r.Y.length) Q.push(yaz('satir', r.Y.slice(0, 8)), db.prepare('UPDATE denet SET sapma=sapma+1 WHERE oyuncu=?').bind(o.id));
  if (o.klan && kupa !== o.kupa) Q.push(say(db, o.klan)); await db.batch(Q); Object.assign(o, { kosk: k, kupa, bina: K.tsv(s, 'klan') }); await BAS.gemiYaz(db, o, s);
  return { tamam: true, ...(mod === 'uygula' && D ? { yd: { inci: D.inci, no: D.no, kupa } } : {}) };
}
// baskına çıkan ordu telefondan değil, sunucudaki kayıttan alınır. Telefon baskın isteğiyle birlikte son kaydını da yollar
async function orduKaydi(db, o, b, c) {
  if (denetMod(c) !== 'uygula') return null; if (b.veri) { const r = await UC.yedek(db, o, { veri: b.veri, hemen: 1 }, c); if (r.geri) return r; b.yd = r.yd; }
  const y = await db.prepare('SELECT veri FROM yedek WHERE oyuncu=?').bind(o.id).first(); if (!y) dur('yedek_yok'); b.q = K.kurulum(JSON.parse(y.veri)); b.veri = undefined; return null;
}

// Mağaza incelemesi: kodu 'ornek:' ile başlayan gemi hiç taşınmaz, kodu yazan her telefon onun yeni bir kopyasını alır ve klanına girer.
// İncelemeci kodu yeniden kullanabilir, hesabını silebilir; örnek gemi durur. İşareti yalnız ornek-gemi.mjs koyar, oyundan konamaz
const ORNEK = 'ornek:';
async function ornekVer(db, o) {
  const id = rastgele(9), jeton = rastgele(32), kod = rastgele(16), t = Date.now(), veri = JSON.parse(o.veri);
  await db.batch([db.prepare('INSERT INTO oyuncu(id,jeton,ad,kosk,kupa,bina,kod,gordu,olustu) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?8)').bind(id, await ozet(jeton), o.ad, o.kosk, o.kupa, o.bina, await ozet('kod' + kod), t),
    db.prepare('INSERT INTO yedek(oyuncu,veri,kosk,t) VALUES(?,?,?,?)').bind(id, o.veri, o.kosk, t),
    db.prepare('INSERT INTO ornek_kopya(oyuncu,t) VALUES(?,?)').bind(id, t)]);   // satın alma sunucusu bu gemide ücretli ürünleri açık gösterir
  const y = await db.prepare('SELECT * FROM oyuncu WHERE id=?').bind(id).first(); await BAS.gemiYaz(db, y, veri);
  if (o.klan) try { await UC.katil(db, y, { id: o.klan }); } catch (e) { if (!(e instanceof Hata)) throw e; }   // klan dolduysa klansız açılır
  return { id, jeton, ad: o.ad, kod, veri };
}

export async function klanIsle(req, db, yol, c) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: H });
  if (req.method === 'GET' && yol.length === 1 && yol[0] === 'durum') return new Response(null, { status: 204, headers: H }); // oyunun internet yoklaması, veritabanına gitmez
  try {
    if (!db) dur('kapali', 503); if (req.method !== 'POST' || yol.length !== 1) dur('yok', 404);
    const en = ['yedek', 'saldir', 'rakipler'].includes(yol[0]) ? 65536 : yol[0] === 'bitir' ? 32768 : 4096; if (+(req.headers.get('content-length') || 0) > en) dur('buyuk', 413);
    const metin = await req.text(); if (metin.length > en) dur('buyuk', 413); let b = null; try { b = JSON.parse(metin); } catch (e) { }
    if (!b || typeof b !== 'object' || Array.isArray(b)) dur('gecersiz', 400);
    await semaHazir(db); temizlikBak(c, db);
    if (yol[0] === 'kayit') {
      await kayitSinir(req, +(c && c.env && c.env.GEMI_SINIR) || 20); const id = rastgele(9), jeton = rastgele(32); let ad = 'Kaptan ' + (1000 + (crypto.getRandomValues(new Uint16Array(1))[0] % 9000)); if (b.ad) ad = uygunAd(b.ad, 'ad');
      await db.prepare('INSERT INTO oyuncu(id,jeton,ad,gordu,olustu,ara,ara2) VALUES(?,?,?,?,?,?,?)').bind(id, await ozet(jeton), ad, Date.now(), Date.now(), ...araYap(ad)).run(); return yanit({ id, jeton, ad });
    }
    if (yol[0] === 'tasi') {
      await kayitSinir(req, +(c && c.env && c.env.GEMI_SINIR) || 15, 'tasi'); const k = kodYap16(b.kod); if (k.length !== 16) dur('kod_yok', 404);
      const h = await ozet('kod' + k), o = await db.prepare('SELECT o.id,o.ad,o.kosk,o.kupa,o.bina,o.klan,o.kod,y.veri FROM oyuncu o JOIN yedek y ON y.oyuncu=o.id WHERE o.kod IN (?1,?2)').bind(h, ORNEK + h).first(); if (!o) dur('kod_yok', 404);
      if (o.kod === ORNEK + h) return yanit(await ornekVer(db, o));
      const jeton = rastgele(32), yeniKod = rastgele(16), r = await db.prepare('UPDATE oyuncu SET jeton=?,kod=? WHERE id=? AND kod=?').bind(await ozet(jeton), await ozet('kod' + yeniKod), o.id, h).run(); if (!r.meta.changes) dur('kod_yok', 404);
      return yanit({ id: o.id, jeton, ad: o.ad, kod: yeniKod, veri: JSON.parse(o.veri) });
    }
    if (['giris', 'hesaplar', 'giriscik', 'sil'].includes(yol[0])) await GIR.hazir(db);
    if (['sosyal', 'sil'].includes(yol[0])) await SOS.hazir(db);
    // giriş: telefonda gemi yoksa ya da hesaptaki gemi isteniyorsa (al) telefonun kimliğine bakılmaz
    if (yol[0] === 'giris') { await kayitSinir(req, +(c && c.env && c.env.GEMI_SINIR) || 30, 'giris'); return yanit(await GIR.giris(db, b.al !== 1 && req.headers.get('x-gemi') ? await kimlik(db, req) : null, b, c)); }
    if (yol[0] === 'yonetim') return yanit(await YON.yonetim(db, b, c, () => kayitSinir(req, 20, 'yonetim')));
    if (yol[0] === 'izle') return yanit(await UC.izle(db, null, b));   // paylaşılan baskın linki kimliksiz açılır
    if (!Object.hasOwn(UC, yol[0])) dur('yok', 404);
    const o = await kimlik(db, req); await dakikaSinir(o, yol[0], c); if (yol[0] === 'saldir' || yol[0] === 'rakipler') { const g = await orduKaydi(db, o, b, c); if (g) return yanit(g); }
    const r = await UC[yol[0]](db, o, b, c); return yanit(b.yd ? { ...r, yd: b.yd } : r);
  } catch (e) { if (e instanceof Hata) return yanit({ hata: e.kod }, e.st); console.error('gemi', yol.join('/'), e && e.message); return yanit({ hata: 'sunucu' }, 500); }
}
