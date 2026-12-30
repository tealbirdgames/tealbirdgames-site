// Arkadaşlık (Cem, 30.12.2026: "haritada oyunculara tıkladığında arkadaş ekle; normal arkadaş sayfası da olmalı, isim ile aratabilmeli").
//  arkadaslar {}        -> {l:[kart], gelen:[kart], giden:[id]}    kart: {id, ad, yz, kosk, lig, kupa, klan, once, yer?}
//  arkekle {id}         -> {durum: 'giden' | 'dost'}    karşı taraf önce istemişse hemen arkadaş olunur
//  arkcevap {id,kabul}  -> {tamam}      reddedilen, 7 gün yeniden isteyemez (ona söylenmez)
//  arksil {id}          -> {tamam}
//  oyuncuara {ara}      -> {l:[kart]}   adın başı, ikinci kelimenin başı ya da tam oyuncu kodu
// Satır: a, b'yi istedi (durum 0), arkadaş (1, iki yönde iki satır), reddedildi (2).
const EN = 100, BEKLEYEN = 40, GUN = 86400e3;
export const arkUc = ({ dur, kodYap, sade, temiz }) => {
  const ALAN = "o.id,o.ad,o.yuz yz,o.kosk,o.lig,o.kupa,o.gordu,k.ad klan";
  const kart = (t) => (x) => ({ id: x.id, ad: x.ad, yz: x.yz || '', kosk: x.kosk, lig: x.lig, kupa: x.kupa, klan: x.klan || '', once: Math.max(0, Math.round((t - x.gordu) / 60e3)), ...(x.x != null ? { yer: { dunya: x.dunya, x: x.x, y: x.y } } : {}) });
  const say = async (db, id) => (await db.prepare('SELECT COUNT(*) n FROM arkadas WHERE a=? AND durum=1').bind(id).first()).n;
  const bagla = (db, a, b, t) => db.batch([db.prepare('INSERT INTO arkadas(a,b,durum,t) VALUES(?1,?2,1,?3) ON CONFLICT(a,b) DO UPDATE SET durum=1,t=?3').bind(a, b, t), db.prepare('INSERT INTO arkadas(a,b,durum,t) VALUES(?1,?2,1,?3) ON CONFLICT(a,b) DO UPDATE SET durum=1,t=?3').bind(b, a, t)]);
  const kisi = async (db, o, id) => { const k = kodYap(id); if (k === o.id) dur('kendin', 400); return (await db.prepare('SELECT id FROM oyuncu WHERE id=?').bind(k).first()) || dur('oyuncu_yok', 404); };
  return {
    bekleyen: (db, id) => db.prepare('SELECT COUNT(*) n FROM arkadas WHERE b=? AND durum=0').bind(id),
    uc: {
      async arkadaslar(db, o) {
        const t = Date.now(), [L, G, C] = await db.batch([
          db.prepare(`SELECT ${ALAN},p.dunya,p.x,p.y FROM arkadas a JOIN oyuncu o ON o.id=a.b LEFT JOIN klan k ON k.id=o.klan LEFT JOIN konum p ON p.oyuncu=o.id WHERE a.a=? AND a.durum=1 ORDER BY o.gordu DESC LIMIT ${EN}`).bind(o.id),
          db.prepare(`SELECT ${ALAN} FROM arkadas a JOIN oyuncu o ON o.id=a.a LEFT JOIN klan k ON k.id=o.klan WHERE a.b=? AND a.durum=0 ORDER BY a.t DESC LIMIT 50`).bind(o.id),
          db.prepare('SELECT b FROM arkadas WHERE a=? AND durum IN (0,2)').bind(o.id)]);
        return { l: L.results.map(kart(t)), gelen: G.results.map(kart(t)), giden: C.results.map((x) => x.b) };
      },
      async arkekle(db, o, b) {
        const t = Date.now(), u = await kisi(db, o, b.id), [m, n] = (await db.batch([db.prepare('SELECT durum,t FROM arkadas WHERE a=? AND b=?').bind(o.id, u.id), db.prepare('SELECT durum FROM arkadas WHERE a=? AND b=?').bind(u.id, o.id)])).map((x) => x.results[0]);
        if (m && m.durum === 1) return { durum: 'dost' }; if (await say(db, o.id) >= EN) dur('ark_dolu');
        if (n && n.durum === 0) { if (await say(db, u.id) >= EN) dur('ark_dolu'); await bagla(db, o.id, u.id, t); return { durum: 'dost' }; }
        if (m && (m.durum === 0 || t - m.t < 7 * GUN)) return { durum: 'giden' };
        if ((await db.prepare('SELECT COUNT(*) n FROM arkadas WHERE a=? AND durum=0').bind(o.id).first()).n >= BEKLEYEN) dur('ark_cok');
        await db.prepare('INSERT INTO arkadas(a,b,durum,t) VALUES(?1,?2,0,?3) ON CONFLICT(a,b) DO UPDATE SET durum=0,t=?3').bind(o.id, u.id, t).run(); return { durum: 'giden' };
      },
      async arkcevap(db, o, b) {
        const id = kodYap(b.id), t = Date.now(); if (!(await db.prepare('SELECT 1 x FROM arkadas WHERE a=? AND b=? AND durum=0').bind(id, o.id).first())) dur('istek_yok');
        if (b.kabul) { if (await say(db, o.id) >= EN || await say(db, id) >= EN) dur('ark_dolu'); await bagla(db, o.id, id, t); } else await db.prepare('UPDATE arkadas SET durum=2,t=? WHERE a=? AND b=?').bind(t, id, o.id).run();
        return { tamam: true };
      },
      async arksil(db, o, b) { const id = kodYap(b.id); await db.prepare('DELETE FROM arkadas WHERE (a=?1 AND b=?2) OR (a=?2 AND b=?1)').bind(o.id, id).run(); return { tamam: true }; },
      async oyuncuara(db, o, b) {
        const t = Date.now(), s = sade(temiz(b.ara)), kod = kodYap(b.ara); if ([...s].length < 2) dur('ad_kisa', 400); const S = `SELECT ${ALAN} FROM oyuncu o LEFT JOIN klan k ON k.id=o.klan WHERE o.id<>? AND `, V = new Map();
        const R = await db.batch([...(kod.length === 9 ? [db.prepare(S + 'o.id=?').bind(o.id, kod)] : []), db.prepare(S + 'o.ara>=? AND o.ara<? ORDER BY o.ara LIMIT 20').bind(o.id, s, s + '\uffff'), db.prepare(S + 'o.ara2>=? AND o.ara2<? ORDER BY o.ara2 LIMIT 20').bind(o.id, s, s + '\uffff')]);
        for (const r of R) for (const x of r.results) if (V.size < 25) V.set(x.id, kart(t)(x)); return { l: [...V.values()] };
      },
    },
    sil: (db, id) => [db.prepare('DELETE FROM arkadas WHERE a=?1 OR b=?1').bind(id)],
  };
};
