// Vapura Yetiş / Ferry Tales — arkadaşla meydan okuma API'si (Cloudflare Pages Functions + D1)
// POST /api/ch            {L, nick, pid}                     -> {id}
// GET  /api/ch/:id                                           -> {id, L, by, rows:[...]}
// POST /api/ch/:id/res    {pid, nick, won, sec, used, pct}   -> {id, L, by, rows:[...], me}
// Kaptanlar Tablosu (v1.55): en yüksek bölüm sıralaması
// GET  /api/lb?pid=                                         -> {n, top:[{p,nick,lvl}], me:{rank,lvl,nick}|null, near:[...]}
// POST /api/lb            {pid, nick, lvl, stars, plat}      -> aynı tablo
// POST /api/lb/del        {pid}                              -> {ok}  (oyuncu tablodan çıkmak isterse)
// POST /api/lb/report     {pid, p}                           -> {ok}  (p: şikâyet edilen oyuncunun kısa kimliği; 3 farklı şikâyette takma ad otomatiğe döner)
// v1.58 Pano: POST /api/oynama, /api/oynama-sil (yalnız oynanış verisine izin veren oyuncular) · GET /api/pano-* (x-pano-anahtar; PANO_ANAHTAR gizli ortam değişkeni)
import { panoIsle, PANO_YOLLARI } from '../_pano/pano.mjs';
import { semaKur } from '../_pano/sema.mjs';
import { oynamaYaz, oynamaSil } from '../_pano/oynama.mjs';
import { adGecmisYaz } from '../_pano/adgecmis.mjs';
import { sayacli, kullanimYaz } from '../_pano/sakla.mjs';
import { jetfoldPano, JF_PANO_YOLU } from '../_pano/jetfold.mjs';
import { kaynakPano, KAYNAK_YOLU } from '../_pano/kaynak.mjs';
import { satinIsle } from '../_jk/satin.mjs';      // JETFOLD: Google Play satın almasını mağazadan doğrulama (27 Ara 2026)
import { siraIsle } from '../_jk/sira.mjs';      // JETFOLD GENEL SIRALAMA (27 Ara 2026): adını yazan gerçek oyuncular
import { jfpIsle, jkArka, jfAn, jfAcilis, jfSil, JFP_ON } from '../_jk/jkpano.mjs';      // JETFOLD PANO 2 (19 Ara 2026): Onur'un Knock Shot panosu Jetfold verisiyle (ayrı D1: JFPANO)      // JETFOLD PANO kaynakları (16 Ara 2026): Meta, TikTok, AdMob, App Store Connect, Google Play — yalnız okur      // JETFOLD PANO (8 Ara 2026): yalnız okur      // PANO D1 (28.11): günlük okuma / yazma sayacı

const H = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
  'access-control-allow-headers': 'content-type',
};
const j = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: H });
const bad = (m, s = 400) => j({ error: m }, s);
// the app (capacitor://localhost) reads these answers, so they carry an open CORS header
const jc = (o, st) => { const r = j(o, st); r.headers.set('Access-Control-Allow-Origin', '*'); return r; };
const jcb = (m, st = 400) => jc({ error: m }, st);
const JF_EU = new Set(['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','IS','LI','NO','GB','CH']);

const ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
function newId(n = 8) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  let s = '';
  for (const x of b) s += ABC[x % ABC.length];
  return s;
}
const okId = (s) => typeof s === 'string' && /^[a-z0-9]{6,12}$/.test(s);
const okPid = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{8,40}$/.test(s);
function cleanNick(s) {
  if (typeof s !== 'string') return '';
  return s.replace(/[\u0000-\u001f<>&"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
}
const int = (v, lo, hi) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};
// Düşük skor daha iyi: kazananlar süre + güçlendirici cezası (her biri 10 sn); kaybedenler ilerlemeye göre sona.
const scoreOf = (won, sec, used, pct) => (won ? sec + used * 10 : 1000000 - pct);

async function board(db, id) {
  const ch = await db.prepare('SELECT id, L, by_nick FROM ch WHERE id = ?').bind(id).first();
  if (!ch) return null;
  const { results } = await db
    .prepare('SELECT pid, nick, won, sec, used, pct, tries FROM res WHERE cid = ? ORDER BY score ASC, updated ASC LIMIT 50')
    .bind(id)
    .all();
  return {
    id: ch.id,
    L: ch.L,
    by: ch.by_nick,
    rows: results.map((r) => ({ p: r.pid.slice(0, 6), nick: r.nick, won: !!r.won, sec: r.sec, used: r.used, pct: r.pct, tries: r.tries })),
  };
}

// ---------- Kaptanlar Tablosu ----------
/* Takma ad küfür süzgeci (12 dil). Oyun (index.html) ve sunucu (functions/api) aynı listeyi kullanır.
   S: harf dizisinin herhangi bir yerinde geçerse yasak. W: yalnız tek başına kelime olarak geçerse yasak (kısa / başka kelimenin içinde masum geçen kökler). */
const NB_S=['orospu','orspu','siktir','sikerim','sikeyim','sikis','sikik','siktig','yarrak','dalyarak','amcik','aminako','aminakoy','aminasok','gotveren','gotunu','pezevenk','kahpe','ibne','pust','kaltak','surtuk','yavsak','gavat','ananisik','anasinisik','bacinisik','sikimin',
 'fuck','fuk','shit','bitch','cunt','nigg','faggot','dickhead','cocksuck','asshole','pussy','whore','slut','motherf','porn','penis','vagina','hitler','retard','bastard','wank','twat','jizz','boob','dildo',
 'hurensohn','fotze','arschloch','wichser','schlampe','nutte','scheiss','kanake','schwuchtel','missgeburt','ficken','ficker',
 'merde','putain','salope','connard','connasse','encule','batard','couille','enfoire','niquer','ntm',
 'mierda','cabron','pendejo','joder','culero','chinga','maricon','gilipollas','hijoputa','hijodeputa','malparido',
 'caralho','buceta','cuzao','arrombado','piroca','vagabunda','merda','fodase','foder',
 'cazzo','vaffanculo','fanculo','stronzo','puttana','minchia','coglion','frocio',
 'хуй','хуе','хуя','пизд','ебал','ебан','ебат','еблан','ебл','бля','мудак','мудил','пидор','пидар','гандон','шлюх','залуп','дерьм','говн','blyat','blyad','pizd','pidor','ebat','nahui','nahuy',
 'ちんこ','チンコ','ちんぽ','チンポ','まんこ','マンコ','くそ','クソ','しね','死ね','殺す','ころす','きちがい','キチガイ','うんこ','ウンコ','セックス','ファック','やりまん','ヤリマン',
 '씨발','시발','ㅅㅂ','ㅆㅂ','병신','ㅂㅅ','좆','개새끼','지랄','존나','섹스','보지','자지','니미','엿먹','씹',
 'चूतिया','चुतिया','भेनचोद','बहनचोद','मादरचोद','भोसड','लौड़','लोड़','लौडा','रंडी','गांडू','हरामी','कुत्ती','chutiya','chutia','bhenchod','behenchod','madarchod','bhosd','lauda','randi','gandu','harami',
 'anjing','bangsat','kontol','memek','ngentot','ngewe','bajingan','goblok','tolol','pepek','jancok','jancuk','lonte','pelacur','titit'];
const NB_W=['am','amk','aq','oc','pic','sik','yarak','amina','mk',
 'dick','cock','cum','sex','fag','rape','anal','ass','tits','nazi','nazis','kkk','cunts',
 'hure','fick','pute','bite','nique','pd',
 'puta','puto','putas','hdp','verga','marica','cono','polla','zorra','porra','viado','foda','fdp','troia','figa','bastardo',
 'сука','суки','манда','хер','suka','huy','hui','xyu','xyi',
 'mc','bc','lund','perek','asu','babi'];
function nbNorm(s){return String(s||'').replace(/(^|\s)[\d\s]+(?=\s|$)/g,' ').toLocaleLowerCase('tr').replace(/ı/g,'i').normalize('NFD').replace(/[̀-ͯ]/g,'')
  .replace(/[0@4$5!1|371]/g,c=>({'0':'o','@':'a','4':'a','$':'s','5':'s','!':'i','1':'i','|':'i','3':'e','7':'t'}[c]));}
const NB_SN=NB_S.map(nbNorm),NB_WN=new Set(NB_W.map(nbNorm));
function nickBad(s){const n=nbNorm(s),flat=n.replace(/[^\p{L}\p{M}]/gu,''),dd=flat.replace(/(.)\1+/gu,'$1');
  if(NB_SN.some(w=>flat.includes(w)||dd.includes(w)))return true;
  return n.split(/[^\p{L}\p{M}]+/u).some(t=>t&&(NB_WN.has(t)||NB_WN.has(t.replace(/(.)\1+/gu,'$1'))));}
const BAD = /(^|[^a-zçğıöşü])(amk|aq(?![a-z])|orospu|oç|piç|sik|yarra|göt|amcık|amcik|ibne|kahpe|pezevenk)|fuck|shit|bitch|cunt|nigg|faggot|porn|hitler|nazi/i;
const autoNick = (pid) => 'Kaptan ' + (1000 + (parseInt(pid.slice(-6).replace(/[^0-9a-f]/gi, '0'), 16) % 9000));
// LB_MAX: oyundaki son bölüm + pay (yeni şehir eklenince artır). İlk kayıtta da bunun üstü sayılmaz.
const LB_MAX = 180, LB_FIRST = 150;   // 180: Sidney (151–180) eklendi; ilk kayıt yine 150 ile sınırlı
const REP_LIMIT = 3;
let repReady = false;
async function repInit(db) {
  if (repReady) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS lb_rep (target TEXT NOT NULL, reporter TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (target, reporter))').run();
  repReady = true;
}
async function repCount(db, pid) {
  await repInit(db);
  const r = await db.prepare('SELECT COUNT(*) AS n FROM lb_rep WHERE target = ?').bind(pid).first();
  return r ? r.n : 0;
}
const rowOut = (r) => ({ p: r.pid.slice(0, 6), nick: r.nick, lvl: r.lvl });

async function lbBoard(db, pid) {
  const { results: top } = await db.prepare('SELECT pid, nick, lvl FROM lb ORDER BY lvl DESC, reached ASC LIMIT 50').all();
  const cnt = await db.prepare('SELECT COUNT(*) AS n FROM lb').first();
  const o = { n: cnt ? cnt.n : 0, top: top.map(rowOut), me: null, near: [] };
  if (!pid) return o;
  const me = await db.prepare('SELECT pid, nick, lvl, reached FROM lb WHERE pid = ?').bind(pid).first();
  if (!me) return o;
  const ab = await db.prepare('SELECT COUNT(*) AS n FROM lb WHERE lvl > ? OR (lvl = ? AND reached < ?)').bind(me.lvl, me.lvl, me.reached).first();
  const rank = (ab ? ab.n : 0) + 1;
  o.me = { p: pid.slice(0, 6), rank, lvl: me.lvl, nick: me.nick };
  if (rank > 50) {
    const { results: up } = await db
      .prepare('SELECT pid, nick, lvl FROM lb WHERE lvl > ? OR (lvl = ? AND reached < ?) ORDER BY lvl ASC, reached DESC LIMIT 2')
      .bind(me.lvl, me.lvl, me.reached).all();
    const { results: dn } = await db
      .prepare('SELECT pid, nick, lvl FROM lb WHERE lvl < ? OR (lvl = ? AND reached > ?) ORDER BY lvl DESC, reached ASC LIMIT 2')
      .bind(me.lvl, me.lvl, me.reached).all();
    o.near = [
      ...up.reverse().map((r, k) => ({ ...rowOut(r), rank: rank - up.length + k })),
      { ...rowOut(me), rank },
      ...dn.map((r, k) => ({ ...rowOut(r), rank: rank + 1 + k })),
    ];
  }
  return o;
}

async function lbRoute(db, request, parts) {
  if (parts.length === 1 && request.method === 'GET') {
    const pid = new URL(request.url).searchParams.get('pid');
    return j(await lbBoard(db, okPid(pid) ? pid : null));
  }
  const b = await request.json().catch(() => ({}));
  if (!okPid(b.pid)) return bad('geçersiz');
  if (parts.length === 2 && parts[1] === 'del' && request.method === 'POST') {
    await db.prepare('DELETE FROM lb WHERE pid = ?').bind(b.pid).run();
    return j({ ok: true });
  }
  if (parts.length === 2 && parts[1] === 'report' && request.method === 'POST') {
    const p = typeof b.p === 'string' && /^[A-Za-z0-9_-]{6}$/.test(b.p) ? b.p : null;
    if (!p || b.pid.slice(0, 6) === p) return bad('geçersiz');
    const t = await db.prepare("SELECT pid FROM lb WHERE substr(pid, 1, 6) = ? LIMIT 1").bind(p).first();
    if (!t) return j({ ok: true });
    await repInit(db);
    await db.prepare('INSERT OR IGNORE INTO lb_rep (target, reporter, at) VALUES (?, ?, ?)').bind(t.pid, b.pid, Date.now()).run();
    if ((await repCount(db, t.pid)) >= REP_LIMIT)
      await db.prepare('UPDATE lb SET nick = ? WHERE pid = ?').bind(autoNick(t.pid), t.pid).run();
    return j({ ok: true });
  }
  if (parts.length !== 1 || request.method !== 'POST') return bad('yok', 404);
  let nick = cleanNick(b.nick);
  if (!nick || BAD.test(nick) || nickBad(nick) || (await repCount(db, b.pid)) >= REP_LIMIT) nick = autoNick(b.pid);
  let lvl = int(b.lvl, 0, 100000);
  if (lvl !== null) lvl = Math.min(lvl, LB_MAX);
  const st = int(b.stars, 0, 100000) || 0;
  const plat = ['ios', 'android', 'web'].includes(b.plat) ? b.plat : 'web';
  if (lvl === null) return bad('geçersiz');
  const now = Date.now();
  const old = await db.prepare('SELECT lvl, updated, nick FROM lb WHERE pid = ?').bind(b.pid).first();
  if (old && old.nick !== nick) { try { await semaKur(db); await adGecmisYaz(db, b.pid, old.nick, nick, now); } catch (e) {} }
  if (!old) {
    lvl = Math.min(lvl, LB_FIRST);
    await db
      .prepare('INSERT INTO lb (pid, nick, lvl, stars, plat, created, updated, reached) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(b.pid, nick, lvl, st, plat, now, now, now).run();
  } else {
    // hile koruması: bir bölüm en az ~20 sn sürer; aradaki süreden fazlası sayılmaz
    const cap = old.lvl + 1 + Math.floor((now - old.updated) / 20000);
    lvl = Math.min(lvl, cap);
    if (lvl > old.lvl) {
      await db.prepare('UPDATE lb SET nick = ?, lvl = ?, stars = ?, plat = ?, updated = ?, reached = ? WHERE pid = ?')
        .bind(nick, lvl, st, plat, now, now, b.pid).run();
    } else {
      await db.prepare('UPDATE lb SET nick = ?, stars = ?, plat = ?, updated = ? WHERE pid = ?')
        .bind(nick, st, plat, now, b.pid).run();
    }
  }
  return j(await lbBoard(db, b.pid));
}

// Jetfold: canlı OTA sürümü (pano "güncellemeyi alan" oranı için). 5 dakika bellekte.
const jfDolu = { g: '' };      // günlük üst sınır dolduysa o gün
let jfBellek = { t: 0, v: null };
async function jfGuncel(env, url) {
  const simdi = Date.now(); if (simdi - jfBellek.t < 300000) return jfBellek.v;
  let v = null;
  try { const r = await (env.ASSETS ? env.ASSETS.fetch(new URL('/ota/jetfold/manifest.json', url)) : fetch(new URL('/ota/jetfold/manifest.json', url))); if (r.ok) { const m = await r.json(); if (m && typeof m.version === 'string') v = m.version; } } catch (e) { v = jfBellek.v; }
  jfBellek = { t: simdi, v }; return v;
}
// SÜRÜM 1: canlı OTA sürümü (oyuncunun sürümü buna eşitse "güncel"). Statik dosya; D1 değil, 5 dakika bellekte.
let guncelBellek = { t: 0, v: null };
async function guncelSurum(env, url) {
  const simdi = Date.now(); if (simdi - guncelBellek.t < 300000) return guncelBellek.v;
  let v = null;
  try { const r = await (env.ASSETS ? env.ASSETS.fetch(new URL('/ota/ferrytales/manifest.json', url)) : fetch(new URL('/ota/ferrytales/manifest.json', url))); if (r.ok) { const m = await r.json(); if (m && typeof m.version === 'string') v = m.version; } } catch (e) { v = guncelBellek.v; }
  guncelBellek = { t: simdi, v }; return v;
}

export async function onRequest(ctx) {
  const yanit = await isle(ctx);
  try { if (ctx.request.method === 'POST' && new URL(ctx.request.url).pathname === '/api/jf-ev') ctx.waitUntil(jkArka(ctx.env.DB, ctx.env.JFPANO, ctx.env).catch(() => {})); } catch (e) { /* ölçüm kaydı panoya bağlı değil */ }
  try { ctx.waitUntil(kullanimYaz(ctx.env.DB, Date.now())); } catch (e) { /* yerel deneme */ }
  return yanit;
}

async function isle({ request, env, params }) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: H });
  const db = sayacli(env.DB);
  if (!db) return bad('db yok', 500);
  const parts = Array.isArray(params.path) ? params.path : [params.path].filter(Boolean);
  const yol = '/api/' + parts.join('/');
  if (yol === KAYNAK_YOLU) {      // Jetfold panosu dış kaynaklar: yalnız okur; anahtarlar gizli değişkenlerde
    const PH = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow' };
    const baslik = {}; request.headers.forEach((v, k) => { baslik[k.toLowerCase()] = v; });
    try {
      await semaKur(db);
      const o = await kaynakPano({ yontem: request.method, sorgu: Object.fromEntries(new URL(request.url).searchParams), baslik }, db, { panoAnahtar: env.PANO_ANAHTAR || '', yoneticiAnahtar: '' }, env, Date.now());
      return new Response(JSON.stringify(o.govde), { status: o.durum, headers: PH });
    } catch (e) { return new Response(JSON.stringify({ ok: false, hata: 'sunucu', mesaj: 'Sunucu hatası.' }), { status: 500, headers: PH }); }
  }
  if (yol.startsWith(JFP_ON)) {      // JETFOLD PANO 2: /api/jfp/pano-* → Onur'un panoIsle'si; yalnız pano.mjs'in yazdığı önbellek ve köprü tabloları JFPANO'ya yazılır
    const PH = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow' };
    const baslik = {}; request.headers.forEach((v, k) => { baslik[k.toLowerCase()] = v; });
    try {
      const o = await jfpIsle({ yontem: request.method, yol, sorgu: Object.fromEntries(new URL(request.url).searchParams), baslik }, db, env.JFPANO, { panoAnahtar: env.PANO_ANAHTAR || '', guncel: await jfGuncel(env, request.url), istek: request, env }, Date.now());
      if (o.yanit) return o.yanit;
      return new Response(JSON.stringify(o.govde), { status: o.durum, headers: PH });
    } catch (e) { return new Response(JSON.stringify({ ok: false, hata: 'sunucu', mesaj: 'Sunucu hatası.' }), { status: 500, headers: PH }); }
  }
  if (yol === JF_PANO_YOLU) {      // Jetfold panosu: yalnız okur, aynı kökenden (CORS yok)
    const PH = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow' };
    const baslik = {}; request.headers.forEach((v, k) => { baslik[k.toLowerCase()] = v; });
    try {
      await semaKur(db);
      const o = await jetfoldPano({ yontem: request.method, sorgu: Object.fromEntries(new URL(request.url).searchParams), baslik }, db, { panoAnahtar: env.PANO_ANAHTAR || '', yoneticiAnahtar: '', guncel: await jfGuncel(env, request.url) }, Date.now());
      return new Response(JSON.stringify(o.govde), { status: o.durum, headers: PH });
    } catch (e) { return new Response(JSON.stringify({ ok: false, hata: 'sunucu', mesaj: 'Sunucu hatası.' }), { status: 500, headers: PH }); }
  }
  if (PANO_YOLLARI.includes(yol)) {      // pano: yalnız okur, aynı kökenden çağrılır (CORS yok)
    const PH = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow' };
    const baslik = {}; request.headers.forEach((v, k) => { baslik[k.toLowerCase()] = v; });
    const ayar = { panoAnahtar: env.PANO_ANAHTAR || '', yoneticiAnahtar: '', bolumSayisi: Number(env.BOLUM_SAYISI) || 120, saklamaGun: 180, reklam: { bagli: false, eksik: ['APPLE_ADS_*'] }, guncel: await guncelSurum(env, request.url) };
    try {
      await semaKur(db);
      const o = await panoIsle({ yontem: request.method, yol, sorgu: Object.fromEntries(new URL(request.url).searchParams), baslik }, db, ayar, Date.now());
      return new Response(JSON.stringify(o.govde), { status: o.durum, headers: PH });
    } catch (e) { return new Response(JSON.stringify({ ok: false, hata: 'sunucu', mesaj: 'Sunucu hatası.' }), { status: 500, headers: PH }); }
  }

  try {
    // Jetfold: startup / script errors from the app (no personal data: app version, OS version, level, message)
    if (parts[0] === 'jf-err' && parts.length === 1 && request.method === 'POST') {
      const ct = Number(request.headers.get('content-length') || 0); if (ct > 8000) return bad('büyük', 413);
      const b = await request.text().then((t) => JSON.parse(t)).catch(() => null);
      if (!b || typeof b !== 'object') return bad('geçersiz');
      const s = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
      await db.prepare('CREATE TABLE IF NOT EXISTS jf_err (t INTEGER, v TEXT, os TEXT, plat TEXT, lv INTEGER, kind TEXT, msg TEXT, src TEXT, line INTEGER, col INTEGER, stack TEXT, ulke TEXT)').run();
      const c = await db.prepare('SELECT COUNT(*) AS n FROM jf_err WHERE t > ?').bind(Date.now() - 86400000).first();
      if (c && c.n >= 3000) return j({ ok: true });
      await db.prepare('INSERT INTO jf_err (t, v, os, plat, lv, kind, msg, src, line, col, stack, ulke) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(Date.now(), s(b.v, 16), s(b.os, 40), s(b.plat, 10), int(b.lv, 0, 9999999) || 0, s(b.kind, 16), s(b.msg, 300), s(b.src, 120), int(b.line, 0, 99999999) || 0, int(b.col, 0, 99999999) || 0, s(b.stack, 1200), (request.cf && request.cf.country) || null).run();
      return j({ ok: true });
    }
    // Jetfold: anonymous gameplay counters (7 Dec 2026). No name/e-mail/ad ID: a random install id, app version, OS,
    // country (from Cloudflare), and level events. EEA/UK/CH players are only stored if they turned it on in Settings.
    if (parts[0] === 'jf-ev' && parts.length === 1 && request.method === 'POST') {
      const ct = Number(request.headers.get('content-length') || 0); if (ct > 24000) return jcb('büyük', 413);
      const b = await request.text().then((t) => JSON.parse(t)).catch(() => null);
      if (!b || typeof b !== 'object' || !okPid(b.u) || !Array.isArray(b.e)) return jcb('geçersiz');
      const cc = (request.cf && request.cf.country) || null;
      const eu = !!cc && JF_EU.has(cc);
      if (eu && b.ok !== 1) return jc({ ok: true, eu: true, kaydedilmedi: true });
      const s = (v, n) => (typeof v === 'string' ? v.slice(0, n) : null);
      await db.prepare('CREATE TABLE IF NOT EXISTS jf_ev (t INTEGER, g TEXT, u TEXT, v TEXT, os TEXT, pf TEXT, cc TEXT, ev TEXT, lv INTEGER, a INTEGER, b INTEGER, c INTEGER, s TEXT)').run();
      await db.prepare('CREATE INDEX IF NOT EXISTS jf_ev_g ON jf_ev (g, ev)').run();
      const now = Date.now();
      // 26 Ara 2026: günün satırlarını saymak her istekte bütün günü okutuyordu (günde 3,9 milyon okuma, ücretsiz sınır 5 milyon). Artık istekte bir değil, kabaca 60 istekte bir sayılır.
      if (jfDolu.g === new Date(now + 3 * 3600000).toISOString().slice(0, 10)) return jc({ ok: true, eu });
      if (Math.random() < 1 / 60) {
        const g = new Date(now + 3 * 3600000).toISOString().slice(0, 10), c = await db.prepare('SELECT COUNT(*) AS n FROM jf_ev WHERE g = ?').bind(g).first();
        if (c && c.n >= 60000) { jfDolu.g = g; return jc({ ok: true, eu }); }
      }
      const st = db.prepare('INSERT INTO jf_ev (t, g, u, v, os, pf, cc, ev, lv, a, b, c, s) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      const rows = [];
      for (const e of b.e.slice(0, 60)) {
        if (!Array.isArray(e)) continue;
        const ev = s(e[1], 20); if (!ev || !/^[a-z_]+$/.test(ev)) continue;
        let t = int(e[0], 0, 9e15) || now; if (t > now + 600000 || t < now - 14 * 86400000) t = now;
        const g = new Date(t + 3 * 3600000).toISOString().slice(0, 10);  // İstanbul günü
        const n = (v) => (v == null ? null : int(v, -1e9, 1e9));
        rows.push(st.bind(t, g, b.u, s(b.v, 12), s(b.os, 30), s(b.pf, 8), cc, ev, e[2] == null ? null : int(e[2], 0, 9999999), n(e[3]), n(e[4]), n(e[5]), s(e[6], 40)));
      }
      if (rows.length) {      // jf_oy: oyuncunun ilk günü (pano: yeni oyuncu ve 1. gün dönüşü). Bir oyuncu bir satır; varsa dokunulmaz.
        await db.prepare('CREATE TABLE IF NOT EXISTS jf_oy (u TEXT PRIMARY KEY, ilk TEXT NOT NULL) WITHOUT ROWID').run();
        rows.push(db.prepare('INSERT OR IGNORE INTO jf_oy (u, ilk) VALUES (?, ?)').bind(b.u, new Date(now + 3 * 3600000).toISOString().slice(0, 10)));
      }
      if (Math.random() < 0.01) rows.push(db.prepare('DELETE FROM jf_ev WHERE t < ?').bind(now - 180 * 86400000));  // 180 gün saklama
      if (rows.length) await db.batch(rows);
      return jc({ ok: true, eu, n: rows.length });
    }
    // 26 Ara 2026: "şu an oyunda" işareti (30 sn'de bir, oyuncu başına tek satır) ve kimliksiz ilk açılış sayacı → JFPANO. Avrupa: izin kartına "Olur" diyenler; ilk açılış sayacı Avrupa'da hiç yazılmaz.
    if ((parts[0] === 'jf-an' || parts[0] === 'jf-acilis') && parts.length === 1 && request.method === 'POST') {
      const ct = Number(request.headers.get('content-length') || 0); if (ct > 600) return jcb('büyük', 413);
      const b = await request.text().then((t) => JSON.parse(t)).catch(() => null);
      if (!b || typeof b !== 'object') return jcb('geçersiz');
      const cc = (request.cf && request.cf.country) || null;
      if (parts[0] === 'jf-acilis') { if (cc && JF_EU.has(cc)) return jc({ ok: true }); const o = await jfAcilis(b, cc, env.JFPANO); return jc({ ok: o.durum === 200 }, o.durum); }
      const o = await jfAn(b, request.headers.get('user-agent') || '', env.JFPANO); return jc({ ok: o.durum === 200 }, o.durum);
    }
    if (parts[0] === 'jf-ev-sil' && parts.length === 1 && request.method === 'POST') {
      const b = await request.text().then((t) => JSON.parse(t)).catch(() => null);
      if (!b || !okPid(b.u)) return jcb('geçersiz');
      await db.prepare('CREATE TABLE IF NOT EXISTS jf_ev (t INTEGER, g TEXT, u TEXT, v TEXT, os TEXT, pf TEXT, cc TEXT, ev TEXT, lv INTEGER, a INTEGER, b INTEGER, c INTEGER, s TEXT)').run();
      await db.prepare('DELETE FROM jf_ev WHERE u = ?').bind(b.u).run();
      try { await db.prepare('DELETE FROM jf_oy WHERE u = ?').bind(b.u).run(); } catch (e) { /* tablo henüz yok */ }
      try { await jfSil(b.u, env.JFPANO); } catch (e) { return jc({ ok: false }, 500); }
      return jc({ ok: true });
    }
    // Jetfold: general ranking of the story pages (27 Dec 2026, Cem). Only players who saved a pilot name themselves; see functions/_jk/sira.mjs
    if (parts[0] === 'jf-satin' && parts.length === 1 && request.method === 'POST') {
      const ct = Number(request.headers.get('content-length') || 0); if (ct > 3000) return jcb('büyük', 413);
      const b = await request.text().then((t) => JSON.parse(t)).catch(() => null), o = await satinIsle(b, env.JFPANO, env).catch(() => ({ durum: 200, govde: { ok: false, hata: 'sunucu' } }));
      return jc(o.govde, o.durum);
    }
    if ((parts[0] === 'jf-sira' || parts[0] === 'jf-sira-sil' || parts[0] === 'jf-sira-bildir') && parts.length === 1 && request.method === 'POST') {
      const ct = Number(request.headers.get('content-length') || 0); if (ct > 1000) return jcb('büyük', 413);
      const b = await request.text().then((t) => JSON.parse(t)).catch(() => null);
      const o = await siraIsle(parts[0], b, { db, pano: env.JFPANO, kotu: (s) => BAD.test(s) || nickBad(s), okPid }); return jc(o.govde, o.durum);
    }
    // Jetfold: gift codes (19 Dec 2026, Cem). Codes live in D1 jf_kod; one use per install (jf_kodk); 10 tries per install per hour (jf_kodd).
    // Reward: stamps (pul) and/or a cover id (kap). No personal data: only the random install id.
    if (parts[0] === 'jf-kod' && parts.length === 1 && request.method === 'POST') {
      const ct = Number(request.headers.get('content-length') || 0); if (ct > 2000) return jcb('büyük', 413);
      const b = await request.text().then((t) => JSON.parse(t)).catch(() => null);
      if (!b || !okPid(b.u) || typeof b.k !== 'string') return jcb('geçersiz');
      const k = b.k.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
      if (k.length < 4) return jc({ ok: false, hata: 'yok' });
      await db.batch([
        db.prepare('CREATE TABLE IF NOT EXISTS jf_kod (k TEXT PRIMARY KEY, pul INTEGER NOT NULL DEFAULT 0, kap TEXT, bas INTEGER, bit INTEGER, sinir INTEGER, n INTEGER NOT NULL DEFAULT 0, aciklama TEXT) WITHOUT ROWID'),
        db.prepare('CREATE TABLE IF NOT EXISTS jf_kodk (k TEXT NOT NULL, u TEXT NOT NULL, t INTEGER, PRIMARY KEY (k, u)) WITHOUT ROWID'),
        db.prepare('CREATE TABLE IF NOT EXISTS jf_kodd (u TEXT, t INTEGER)'),
      ]);
      const now = Date.now();
      const tr = await db.prepare('SELECT COUNT(*) AS n FROM jf_kodd WHERE u = ? AND t > ?').bind(b.u, now - 3600000).first();
      if (tr && tr.n >= 10) return jc({ ok: false, hata: 'cok' });
      await db.prepare('INSERT INTO jf_kodd (u, t) VALUES (?, ?)').bind(b.u, now).run();
      if (Math.random() < 0.02) await db.prepare('DELETE FROM jf_kodd WHERE t < ?').bind(now - 86400000).run();
      const r = await db.prepare('SELECT k, pul, kap, bas, bit, sinir, n FROM jf_kod WHERE k = ?').bind(k).first();
      if (!r || (r.bas && now < r.bas) || (r.bit && now > r.bit) || (r.sinir && r.n >= r.sinir)) return jc({ ok: false, hata: 'yok' });
      const ins = await db.prepare('INSERT OR IGNORE INTO jf_kodk (k, u, t) VALUES (?, ?, ?)').bind(k, b.u, now).run();
      if (!ins || !ins.meta || !ins.meta.changes) return jc({ ok: false, hata: 'kullanildi' });
      await db.prepare('UPDATE jf_kod SET n = n + 1 WHERE k = ?').bind(k).run();
      return jc({ ok: true, k, pul: int(r.pul, 0, 100000) || 0, kap: typeof r.kap === 'string' ? r.kap.slice(0, 20) : null });
    }
    if (parts[0] === 'lb') return await lbRoute(db, request, parts);
    if ((parts[0] === 'oynama' || parts[0] === 'oynama-sil') && parts.length === 1 && request.method === 'POST') {
      const ct = Number(request.headers.get('content-length') || 0); if (ct > 16000) return bad('büyük', 413);
      const b = await request.json().catch(() => null);
      await semaKur(db);
      const o = parts[0] === 'oynama' ? await oynamaYaz(db, b, (request.cf && request.cf.country) || null, Date.now()) : await oynamaSil(db, b);
      return j(o.govde, o.durum);
    }

    // POST /api/ch
    if (parts.length === 1 && parts[0] === 'ch' && request.method === 'POST') {
      const b = await request.json().catch(() => ({}));
      const L = int(b.L, 2, 500), nick0 = cleanNick(b.nick), nick = nick0 && !BAD.test(nick0) && !nickBad(nick0) ? nick0 : 'Kaptan';
      if (!L || !nick || !okPid(b.pid)) return bad('geçersiz');
      // aynı oyuncu çok sık oluşturmasın (dakikada 10)
      const since = Date.now() - 60000;
      const c = await db.prepare('SELECT COUNT(*) AS n FROM ch WHERE by_pid = ? AND created > ?').bind(b.pid, since).first();
      if (c && c.n >= 10) return bad('çok sık', 429);
      let id = newId();
      for (let k = 0; k < 3; k++) {
        const ex = await db.prepare('SELECT 1 FROM ch WHERE id = ?').bind(id).first();
        if (!ex) break;
        id = newId();
      }
      await db.prepare('INSERT INTO ch (id, L, by_pid, by_nick, created) VALUES (?, ?, ?, ?, ?)').bind(id, L, b.pid, nick, Date.now()).run();
      return j({ id, L });
    }

    if (parts[0] === 'ch' && okId(parts[1])) {
      const id = parts[1];
      // GET /api/ch/:id
      if (parts.length === 2 && request.method === 'GET') {
        const o = await board(db, id);
        return o ? j(o) : bad('bulunamadı', 404);
      }
      // POST /api/ch/:id/res
      if (parts.length === 3 && parts[2] === 'res' && request.method === 'POST') {
        const b = await request.json().catch(() => ({}));
        const nick0 = cleanNick(b.nick), nick = nick0 && !BAD.test(nick0) && !nickBad(nick0) ? nick0 : 'Kaptan', won = b.won ? 1 : 0;
        const sec = int(b.sec, won ? 3 : 0, 7200), used = int(b.used, 0, 99), pct = int(b.pct, 0, 100);
        if (!nick || !okPid(b.pid) || sec === null || used === null || pct === null) return bad('geçersiz');
        const ch = await db.prepare('SELECT 1 FROM ch WHERE id = ?').bind(id).first();
        if (!ch) return bad('bulunamadı', 404);
        const sc = scoreOf(won, sec, used, won ? 100 : pct), now = Date.now();
        const old = await db.prepare('SELECT score FROM res WHERE cid = ? AND pid = ?').bind(id, b.pid).first();
        if (!old) {
          await db
            .prepare('INSERT INTO res (cid, pid, nick, won, sec, used, pct, score, tries, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)')
            .bind(id, b.pid, nick, won, sec, used, won ? 100 : pct, sc, now)
            .run();
        } else if (sc < old.score) {
          await db
            .prepare('UPDATE res SET nick = ?, won = ?, sec = ?, used = ?, pct = ?, score = ?, tries = tries + 1, updated = ? WHERE cid = ? AND pid = ?')
            .bind(nick, won, sec, used, won ? 100 : pct, sc, now, id, b.pid)
            .run();
        } else {
          await db.prepare('UPDATE res SET nick = ?, tries = tries + 1 WHERE cid = ? AND pid = ?').bind(nick, id, b.pid).run();
        }
        const o = await board(db, id);
        o.me = b.pid.slice(0, 6);
        o.better = !old || sc < old.score;
        return j(o);
      }
    }
    return bad('yok', 404);
  } catch (e) {
    return bad('sunucu hatası', 500);
  }
}
