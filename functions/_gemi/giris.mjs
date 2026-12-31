// Google (sonra Apple) ile giriş (Onur, 30.12.2026: "isterse girsin, zorunda bırakmayalım"). Giriş gemiyi bir hesaba bağlar, telefon değişince gemi geri gelir.
// Telefon kimlik belirtecini (ID token) yollar, imzası burada sağlayıcının açık anahtarıyla denetlenir. E-posta, ad, resim saklanmaz: yalnız hesap numarasının özeti durur.
//  giris {sag, jeton}          -> {bagli:1} · {baska:{ad,kosk,once}} (hesapta başka gemi var, bir şey değişmez) · {id,jeton,ad,veri} (bu telefonda gemi yoksa hesaptaki gelir)
//  giris {sag, jeton, al:1}    -> {id, jeton, ad, veri}: hesaptaki gemi bu telefona gelir, eski telefonun kimliği biter
//  hesaplar -> {l:['google']} · giriscik {sag} -> bağı koparır, gemi telefonda kalır
//  Apple: giris {sag:'apple', jeton, kod, nonce}. kod: yetki kodu, iptal izni için yenileme belirtecine çevrilir (appleizin). Çıkınca ya da hesap silinince Apple izni iptal edilir
export const SAGLAYICI = {
  google: { iss: ['accounts.google.com', 'https://accounts.google.com'], jwks: 'https://www.googleapis.com/oauth2/v3/certs', aud: ['553641617493-dhn97igqcrfvdn25l8cjbc57dbeurlab.apps.googleusercontent.com', '553641617493-79m8oibq7cb02cbj7td0ant2pptrdmiq.apps.googleusercontent.com'] },
  apple: { iss: ['https://appleid.apple.com'], jwks: 'https://appleid.apple.com/auth/keys', aud: ['com.tealbirdgames.raidship'] },   // iPhone paket kimliği. Apple düğmesi yalnız iPhone uygulamasında çıkar
};
const coz = (s) => { if (!/^[A-Za-z0-9_-]+$/.test(s)) throw 0; const t = s.replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(t + '==='.slice((t.length + 3) % 4)), (c) => c.charCodeAt(0)); };
const metin = (u) => JSON.parse(new TextDecoder().decode(u));
const utf = (s) => new TextEncoder().encode(s), onalti = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const bellek = new Map();
async function anahtar(adres, kid) {
  let k = bellek.get(adres); const t = Date.now(), j0 = k && k.l.find((x) => x.kid === kid);
  // bilinmeyen anahtar adı gelince en çok 5 dakikada bir yeniden indirilir
  if (!k || t - k.t > 3600e3 || !j0 && t - k.t > 300e3) { const r = await fetch(adres, { headers: { accept: 'application/json' } }); if (!r.ok) throw Error('jwks'); const g = await r.json(); k = { t, l: (g.keys || []).filter((x) => x.kty === 'RSA' && x.kid) }; bellek.set(adres, k); }
  const j = k.l.find((x) => x.kid === kid); return j ? crypto.subtle.importKey('jwk', { kty: 'RSA', n: j.n, e: j.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']) : null;
}
// geçerliyse hesap numarası (sub), değilse null
// nonce: telefon ham değeri yollar, Apple belirtecinde özeti durur. Belirteçte varsa tutması şarttır. Google'ın iPhone kitaplığı kendi nonce'unu koyar, orada bakılmaz
export async function jetonBak(sag, jeton, jwks, nonce) {
  const S = Object.hasOwn(SAGLAYICI, sag) ? SAGLAYICI[sag] : null; if (!S || !S.aud.length || typeof jeton !== 'string' || jeton.length > 3500) return null;
  const p = jeton.split('.'); if (p.length !== 3) return null; let b, i, z; try { b = metin(coz(p[0])); i = metin(coz(p[1])); z = coz(p[2]); } catch (e) { return null; }
  if (!b || !i || b.alg !== 'RS256' || typeof b.kid !== 'string') return null;
  const a = await anahtar(jwks || S.jwks, b.kid); if (!a || !(await crypto.subtle.verify({ name: 'RSASSA-PKCS1-v1_5' }, a, z, new TextEncoder().encode(p[0] + '.' + p[1])))) return null;
  const t = Date.now() / 1000;
  if (!S.iss.includes(i.iss) || !S.aud.includes(i.aud) || !(i.exp > t - 60) || !(i.iat > t - 900) || !(i.iat < t + 300) || typeof i.sub !== 'string' || !i.sub || i.sub.length > 255) return null;
  if (sag === 'apple' && i.nonce != null && (typeof nonce !== 'string' || nonce.length > 200 || (await onalti(await crypto.subtle.digest('SHA-256', utf(nonce)))) !== i.nonce)) return null;
  return i.sub;
}
// ---- Apple izni. Gizli bilgiler yalnız ortam değişkeninden: APPLE_TAKIM, APPLE_ANAHTAR_NO, APPLE_ANAHTAR_P8. Biri yoksa bütün bölüm sessizce atlanır
const appleVar = (e) => !!(e && e.APPLE_TAKIM && e.APPLE_ANAHTAR_NO && e.APPLE_ANAHTAR_P8);
const b64u = (u) => btoa(String.fromCharCode(...new Uint8Array(u))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function appleImza(e) {
  // P8 başlıklı, tek satır ya da "\n" yazılı gelebilir
  const p = e.APPLE_ANAHTAR_P8.replace(/-----[^-]+-----/g, '').replace(/\\n|\s/g, ''), a = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(p), (c) => c.charCodeAt(0)), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const t = Math.floor(Date.now() / 1000), j = (x) => b64u(utf(JSON.stringify(x))), g = j({ alg: 'ES256', kid: e.APPLE_ANAHTAR_NO.trim() }) + '.' + j({ iss: e.APPLE_TAKIM.trim(), iat: t, exp: t + 600, aud: 'https://appleid.apple.com', sub: SAGLAYICI.apple.aud[0] });
  return g + '.' + b64u(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, a, utf(g)));
}
const appleIste = async (e, yol, b) => fetch((e.APPLE_ADRES || 'https://appleid.apple.com') + '/auth/' + yol, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, body: new URLSearchParams({ client_id: SAGLAYICI.apple.aud[0], client_secret: await appleImza(e), ...b }).toString(), signal: AbortSignal.timeout(6000) });
// Apple yanıt vermezse iki kez daha denenir. Hesap silindiği için belirteç saklanıp sonraya bırakılmaz
async function appleIptal(e, belirtec) {
  for (const ms of [0, 2000, 5000]) {
    if (ms) await new Promise((r) => setTimeout(r, ms)); let st = 0; try { st = (await appleIste(e, 'revoke', { token: belirtec, token_type_hint: 'refresh_token' })).status; } catch (x) { }
    if (st === 200) return true; if (st >= 400 && st < 500 && st !== 429) { console.error('apple iptal', st); return false; }
  }
  console.error('apple iptal olmadı'); return false;
}
// yanıtı bekletmeden arkada yapılır, hatası oyuncuya yansımaz
const arka = (c, is) => { const p = is().catch((e) => console.error('apple', e && e.message)); if (c && typeof c.waitUntil === 'function') c.waitUntil(p); };

export function girisUc({ dur, rastgele, ozet }) {
  const sil = (db, id) => [db.prepare('DELETE FROM giris WHERE oyuncu=?').bind(id), db.prepare('DELETE FROM appleizin WHERE oyuncu=?').bind(id)];
  // tablo yoksa ilk istekte açılır (canlı veritabanı Cem'in hesabında, elle eklemek gerekmesin). sema.sql ile aynı
  let tablo = false; const hazir = async (db) => { if (tablo) return; await db.batch([db.prepare('CREATE TABLE IF NOT EXISTS giris(sag TEXT NOT NULL, sub TEXT NOT NULL, oyuncu TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY(sag, sub))'), db.prepare('CREATE INDEX IF NOT EXISTS giris_oyuncu ON giris(oyuncu)'), db.prepare('CREATE TABLE IF NOT EXISTS appleizin(oyuncu TEXT PRIMARY KEY, belirtec TEXT NOT NULL, t INTEGER NOT NULL)')]); tablo = true; };
  // hesap özeti: GIRIS_TUZ varsa HMAC. Yoksa eski düz özet
  const tuzlu = async (tuz, s) => onalti(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', utf(tuz), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), utf(s)));
  const izinOku = async (db, id) => { const x = await db.prepare('SELECT belirtec FROM appleizin WHERE oyuncu=?').bind(id).first(); return x ? x.belirtec : null; };
  const izinIptal = (c, belirtec) => { if (belirtec && c && appleVar(c.env)) arka(c, () => appleIptal(c.env, belirtec)); };
  // yetki kodu bir kez ve 5 dakika geçer. Saklanan tek şey yenileme belirteci, tek işi izni iptal etmek
  async function izinSakla(db, e, id, kod, sub) {
    const r = await appleIste(e, 'token', { grant_type: 'authorization_code', code: kod }); if (!r.ok) { console.error('apple kod', r.status); return; } const j = await r.json(); if (typeof j.refresh_token !== 'string' || !j.refresh_token) return;
    let s = null; try { s = metin(coz(j.id_token.split('.')[1])).sub; } catch (x) { } if (s !== sub) { console.error('apple kod başka hesabın'); return; }
    // bu arada hesap silindiyse ya da çıkıldıysa saklanmaz, izin hemen iptal edilir
    const y = await db.prepare("INSERT INTO appleizin(oyuncu,belirtec,t) SELECT ?1,?2,?3 WHERE EXISTS(SELECT 1 FROM giris WHERE oyuncu=?1 AND sag='apple') ON CONFLICT(oyuncu) DO UPDATE SET belirtec=?2,t=?3").bind(id, j.refresh_token, Date.now()).run(); if (!y.meta.changes) await appleIptal(e, j.refresh_token);
  }
  // o: bu telefondaki oyuncu ya da null (yeni telefon, henüz gemi yok)
  async function giris(db, o, b, c) {
    const env = (c && c.env) || {}; let sub; try { sub = await jetonBak(b.sag, b.jeton, env.GIRIS_JWKS, b.nonce); } catch (e) { dur('giris_ag', 503); } if (!sub) dur('giris_olmadi', 401);
    const eski = await ozet(b.sag + ':' + sub), h = env.GIRIS_TUZ ? await tuzlu(env.GIRIS_TUZ, b.sag + ':' + sub) : eski;
    const bul = (x) => db.prepare('SELECT g.oyuncu,o.ad,o.kosk,y.veri,y.t FROM giris g JOIN oyuncu o ON o.id=g.oyuncu LEFT JOIN yedek y ON y.oyuncu=o.id WHERE g.sag=? AND g.sub=?').bind(b.sag, x).first(); let g = await bul(h);
    // tuzdan önce bağlanmış hesap: ilk girişte yeni özete geçer
    if (!g && h !== eski && (g = await bul(eski))) await db.prepare('UPDATE OR REPLACE giris SET sub=? WHERE sag=? AND sub=?').bind(h, b.sag, eski).run();
    const izin = (id) => { if (b.sag === 'apple' && appleVar(env) && typeof b.kod === 'string' && /^[\x21-\x7e]{1,1500}$/.test(b.kod)) arka(c, () => izinSakla(db, env, id, b.kod, sub)); };
    if (g && o && g.oyuncu === o.id) { izin(o.id); return { bagli: 1 }; }
    if (g && g.veri) {
      izin(g.oyuncu);   // kod bir kez geçer: oyuncu "hesaptakini getir" demeden önce de saklanır, aynı Apple hesabının izni
      if (o && b.al !== 1) return { baska: { ad: g.ad, kosk: g.kosk, once: Math.max(0, Math.round((Date.now() - g.t) / 60e3)) } };
      const jeton = rastgele(32); await db.prepare('UPDATE oyuncu SET jeton=?,kod=NULL WHERE id=?').bind(await ozet(jeton), g.oyuncu).run();
      return { id: g.oyuncu, jeton, ad: g.ad, veri: JSON.parse(g.veri) };
    }
    if (!o) dur('giris_bos', 404);
    if (!(await db.prepare('SELECT 1 x FROM yedek WHERE oyuncu=?').bind(o.id).first())) dur('yedek_yok');
    // bir gemi aynı sağlayıcıdan tek hesaba, bir hesap tek gemiye bağlı durur
    const birak = b.sag === 'apple' ? await izinOku(db, o.id) : null;   // gemi başka bir Apple hesabına bağlıydı
    await db.batch([db.prepare('DELETE FROM giris WHERE sag=? AND (oyuncu=? OR sub=? OR sub=?)').bind(b.sag, o.id, h, eski), db.prepare('INSERT INTO giris(sag,sub,oyuncu,t) VALUES(?,?,?,?)').bind(b.sag, h, o.id, Date.now()),
      ...(b.sag === 'apple' ? [db.prepare('DELETE FROM appleizin WHERE oyuncu=?').bind(o.id), ...(g ? [db.prepare('UPDATE appleizin SET oyuncu=? WHERE oyuncu=?').bind(o.id, g.oyuncu)] : [])] : [])]);
    izinIptal(c, birak); izin(o.id); return { bagli: 1 };
  }
  return { giris, sil, hazir, izinOku, izinIptal, uc: {
    async hesaplar(db, o) { return { l: (await db.prepare('SELECT sag FROM giris WHERE oyuncu=?').bind(o.id).all()).results.map((x) => x.sag) }; },
    async giriscik(db, o, b, c) {
      const apple = b.sag === 'apple', izin = apple ? await izinOku(db, o.id) : null; await db.batch([db.prepare('DELETE FROM giris WHERE oyuncu=? AND sag=?').bind(o.id, String(b.sag || '')), ...(apple ? [db.prepare('DELETE FROM appleizin WHERE oyuncu=?').bind(o.id)] : [])]);
      izinIptal(c, izin); return { tamam: true };
    },
  } };
}
