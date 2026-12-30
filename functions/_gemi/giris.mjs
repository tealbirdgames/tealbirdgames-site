// Google (sonra Apple) ile giriş (Onur, 30.12.2026: "isterse girsin, zorunda bırakmayalım"). Giriş gemiyi bir hesaba bağlar, telefon değişince gemi geri gelir.
// Telefon kimlik belirtecini (ID token) yollar, imzası burada sağlayıcının açık anahtarıyla denetlenir. E-posta, ad, resim saklanmaz: yalnız hesap numarasının özeti durur.
//  giris {sag, jeton}          -> {bagli:1} · {baska:{ad,kosk,once}} (hesapta başka gemi var, bir şey değişmez) · {id,jeton,ad,veri} (bu telefonda gemi yoksa hesaptaki gelir)
//  giris {sag, jeton, al:1}    -> {id, jeton, ad, veri}: hesaptaki gemi bu telefona gelir, eski telefonun kimliği biter
//  hesaplar -> {l:['google']} · giriscik {sag} -> bağı koparır, gemi telefonda kalır
export const SAGLAYICI = {
  google: { iss: ['accounts.google.com', 'https://accounts.google.com'], jwks: 'https://www.googleapis.com/oauth2/v3/certs', aud: ['339686664782-n2k010lcjhe8k97igr7undk61201cl01.apps.googleusercontent.com'] },
  apple: { iss: ['https://appleid.apple.com'], jwks: 'https://appleid.apple.com/auth/keys', aud: [] },   // Apple kaydı açılınca paket kimliği buraya yazılır
};
const coz = (s) => { if (!/^[A-Za-z0-9_-]+$/.test(s)) throw 0; const t = s.replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(t + '==='.slice((t.length + 3) % 4)), (c) => c.charCodeAt(0)); };
const metin = (u) => JSON.parse(new TextDecoder().decode(u));
const bellek = new Map();
async function anahtar(adres, kid) {
  let k = bellek.get(adres); const t = Date.now(), j0 = k && k.l.find((x) => x.kid === kid);
  // bilinmeyen anahtar adı gelince en çok 5 dakikada bir yeniden indirilir
  if (!k || t - k.t > 3600e3 || !j0 && t - k.t > 300e3) { const r = await fetch(adres, { headers: { accept: 'application/json' } }); if (!r.ok) throw Error('jwks'); const g = await r.json(); k = { t, l: (g.keys || []).filter((x) => x.kty === 'RSA' && x.kid) }; bellek.set(adres, k); }
  const j = k.l.find((x) => x.kid === kid); return j ? crypto.subtle.importKey('jwk', { kty: 'RSA', n: j.n, e: j.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']) : null;
}
// geçerliyse hesap numarası (sub), değilse null
export async function jetonBak(sag, jeton, jwks) {
  const S = Object.hasOwn(SAGLAYICI, sag) ? SAGLAYICI[sag] : null; if (!S || !S.aud.length || typeof jeton !== 'string' || jeton.length > 3500) return null;
  const p = jeton.split('.'); if (p.length !== 3) return null; let b, i, z; try { b = metin(coz(p[0])); i = metin(coz(p[1])); z = coz(p[2]); } catch (e) { return null; }
  if (!b || !i || b.alg !== 'RS256' || typeof b.kid !== 'string') return null;
  const a = await anahtar(jwks || S.jwks, b.kid); if (!a || !(await crypto.subtle.verify({ name: 'RSASSA-PKCS1-v1_5' }, a, z, new TextEncoder().encode(p[0] + '.' + p[1])))) return null;
  const t = Date.now() / 1000;
  if (!S.iss.includes(i.iss) || !S.aud.includes(i.aud) || !(i.exp > t - 60) || !(i.iat > t - 900) || !(i.iat < t + 300) || typeof i.sub !== 'string' || !i.sub || i.sub.length > 255) return null;
  return i.sub;
}
export function girisUc({ dur, rastgele, ozet }) {
  const sil = (db, id) => [db.prepare('DELETE FROM giris WHERE oyuncu=?').bind(id)];
  // tablo yoksa ilk istekte açılır (canlı veritabanı Cem'in hesabında, elle eklemek gerekmesin). sema.sql ile aynı
  let tablo = false; const hazir = async (db) => { if (tablo) return; await db.batch([db.prepare('CREATE TABLE IF NOT EXISTS giris(sag TEXT NOT NULL, sub TEXT NOT NULL, oyuncu TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY(sag, sub))'), db.prepare('CREATE INDEX IF NOT EXISTS giris_oyuncu ON giris(oyuncu)')]); tablo = true; };
  // o: bu telefondaki oyuncu ya da null (yeni telefon, henüz gemi yok)
  async function giris(db, o, b, env) {
    let sub; try { sub = await jetonBak(b.sag, b.jeton, env && env.GIRIS_JWKS); } catch (e) { dur('giris_ag', 503); } if (!sub) dur('giris_olmadi', 401);
    const h = await ozet(b.sag + ':' + sub), g = await db.prepare('SELECT g.oyuncu,o.ad,o.kosk,y.veri,y.t FROM giris g JOIN oyuncu o ON o.id=g.oyuncu LEFT JOIN yedek y ON y.oyuncu=o.id WHERE g.sag=? AND g.sub=?').bind(b.sag, h).first();
    if (g && o && g.oyuncu === o.id) return { bagli: 1 };
    if (g && g.veri) {
      if (o && b.al !== 1) return { baska: { ad: g.ad, kosk: g.kosk, once: Math.max(0, Math.round((Date.now() - g.t) / 60e3)) } };
      const jeton = rastgele(32); await db.prepare('UPDATE oyuncu SET jeton=?,kod=NULL WHERE id=?').bind(await ozet(jeton), g.oyuncu).run();
      return { id: g.oyuncu, jeton, ad: g.ad, veri: JSON.parse(g.veri) };
    }
    if (!o) dur('giris_bos', 404);
    if (!(await db.prepare('SELECT 1 x FROM yedek WHERE oyuncu=?').bind(o.id).first())) dur('yedek_yok');
    // bir gemi aynı sağlayıcıdan tek hesaba, bir hesap tek gemiye bağlı durur
    await db.batch([db.prepare('DELETE FROM giris WHERE sag=? AND (oyuncu=? OR sub=?)').bind(b.sag, o.id, h), db.prepare('INSERT INTO giris(sag,sub,oyuncu,t) VALUES(?,?,?,?)').bind(b.sag, h, o.id, Date.now())]);
    return { bagli: 1 };
  }
  return { giris, sil, hazir, uc: {
    async hesaplar(db, o) { return { l: (await db.prepare('SELECT sag FROM giris WHERE oyuncu=?').bind(o.id).all()).results.map((x) => x.sag) }; },
    async giriscik(db, o, b) { await db.prepare('DELETE FROM giris WHERE oyuncu=? AND sag=?').bind(o.id, String(b.sag || '')).run(); return { tamam: true }; },
  } };
}
