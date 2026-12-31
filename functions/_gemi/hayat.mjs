// Klan hayatı (30.12.2026): sohbet, yardım dokunuşu, mercan jetonu, klan dükkânı, ortak araştırma. Oyuncudan oyuncuya altın yoktur.
//  soz {son} -> {l:[{no,kim,ad,rol,m,b,once}]}   yaz {m,b,son}   sozsil {no}   sozsikayet {no}      b: paylaşılan baskının numarası
//  yardimiste {is,kal}   yardimet {} -> {n}      bagisla {konu} -> {mercan}      dukkan {ne} -> {ne}
import { kotuAd } from './suzgec.mjs';
import { hakVer } from './tablo.mjs';
const DK = 60e3, SAAT = 3600e3, GUN = 86400e3, SOZ_EN = 140, MGUN_EN = 60;
export const KONU = ['uret', 'insa', 'egit', 'ganimet'], ARS_EN = 10;
export const arsPuan = (sv) => [200, 400, 800, 1500, 2500, 4000, 6000, 9000, 13000, 18000][sv] || Infinity;
export const BAGIS_EN = 10, BAGIS_ARA = 15 * DK, BAGIS_PUAN = 10;
// dükkân: mercan fiyatı, günde kaç kez
export const DUKKAN = { kese: [20, 3], hiz: [25, 3], ordu: [15, 3], kalkan: [40, 1], inci: [60, 1] };
export const yardimEn = (bina) => 5 + Math.floor(bina / 2);
// sohbet yazısı: satır sonu ve görünmez karakter yok, bağlantı ve uzun numara gizlenir (telefon, kart, link paylaşımı olmasın)
export function sozTemiz(s) {
  if (typeof s !== 'string') return ''; let m = s.normalize('NFC').replace(/[\p{C}\p{Z}\s]+/gu, ' ').replace(/\p{M}{3,}/gu, '').trim(); m = [...m].slice(0, SOZ_EN).join('');
  return m.replace(/(https?:\/\/|www\.)\S+/gi, '***').replace(/\b[\w-]+\.(com|net|org|io|gg|me|tr|ru|co|app|xyz|link|dev)\b\S*/gi, '***').replace(/\+?\d(?:[\s().-]?\d){6,}/g, '***');
}

export const hayatUc = ({ dur, tam, kodYap, klanda, yenile, olay }) => {
  const kazan = (db, id, n, t = Date.now()) => { const g = Math.floor(t / GUN); return db.prepare('UPDATE oyuncu SET mercan=mercan+MIN(?1,MAX(0,?2-CASE WHEN mgun=?3 THEN msay ELSE 0 END)),msay=MIN(?2,(CASE WHEN mgun=?3 THEN msay ELSE 0 END)+?1),mgun=?3 WHERE id=?4').bind(n, MGUN_EN, g, id); };
  const sozler = async (db, o, son) => { const t = Date.now(), l = (await db.prepare('SELECT s.no,s.kim,o.ad,o.rol,s.m,s.b,s.t FROM soz s JOIN oyuncu o ON o.id=s.kim WHERE s.klan=? AND s.no>? AND s.gizli=0 ORDER BY s.no DESC LIMIT 60').bind(o.klan, son).all()).results.reverse(); return { l: l.map((x) => ({ ...x, t: undefined, once: Math.round((t - x.t) / DK) })) }; };
  const hak = (o, t) => Math.max(0, Math.min(BAGIS_EN, Math.floor((t - (o.bagt || 0)) / BAGIS_ARA)));
  return {
    kazan,
    uc: {
      async soz(db, o, b) { klanda(o); return sozler(db, o, tam(b.son, 0, 1e12, 0)); },
      async yaz(db, o, b) {
        klanda(o); const t = Date.now(), m = sozTemiz(b.m), bs = b.b ? kodYap(b.b) : null; if (!m && !bs) dur('soz_bos', 400); if (m && kotuAd(m)) dur('soz_kotu', 400); if (o.sus > t) dur('soz_sus', 403);
        if (bs && !(await db.prepare('SELECT 1 x FROM baskin WHERE no=? AND durum=1 AND (sal=? OR sav=?)').bind(bs, o.id, o.id).first())) dur('izle_yok', 404);
        const n = await db.prepare('SELECT SUM(t>?) a,COUNT(*) c FROM soz WHERE kim=? AND t>?').bind(t - 2e3, o.id, t - 10 * DK).first(); if (n.a > 0 || n.c >= 30) dur('yavas', 429);
        await db.batch([db.prepare('INSERT INTO soz(klan,kim,m,b,t) VALUES(?,?,?,?,?)').bind(o.klan, o.id, m, bs, t), db.prepare('DELETE FROM soz WHERE klan=?1 AND no<(SELECT no FROM soz WHERE klan=?1 ORDER BY no DESC LIMIT 1 OFFSET 120)').bind(o.klan)]);
        return sozler(db, o, tam(b.son, 0, 1e12, 0));
      },
      async sozsil(db, o, b) { klanda(o); const s = await db.prepare('SELECT s.*,o.rol FROM soz s LEFT JOIN oyuncu o ON o.id=s.kim WHERE s.no=? AND s.klan=?').bind(tam(b.no, 0, 1e12, 0), o.klan).first(); if (!s) dur('gecersiz', 404); if (s.kim !== o.id && (o.rol < 2 || (s.rol || 0) >= o.rol)) dur('yetki', 403); await db.prepare("UPDATE soz SET gizli=MAX(gizli,1),m='',b=NULL WHERE no=?").bind(s.no).run(); return { tamam: true }; },
      // iki ayrı kişi şikâyet edince yazı gizlenir. Bir günde 3 yazısı gizlenen 1 gün yazamaz
      async sozsikayet(db, o, b) {
        klanda(o); const s = await db.prepare('SELECT * FROM soz WHERE no=? AND klan=?').bind(tam(b.no, 0, 1e12, 0), o.klan).first(); if (!s || s.kim === o.id) dur('gecersiz', 404); const h = 's' + s.no, t = Date.now();
        await db.prepare('INSERT OR IGNORE INTO sikayet(hedef,eden,t) VALUES(?,?,?)').bind(h, o.id, t).run();
        if ((await db.prepare('SELECT COUNT(*) n FROM sikayet WHERE hedef=?').bind(h).first()).n >= 2) { await db.prepare('UPDATE soz SET gizli=2 WHERE no=?').bind(s.no).run(); if ((await db.prepare('SELECT COUNT(*) n FROM soz WHERE kim=? AND gizli=2 AND t>?').bind(s.kim, t - GUN).first()).n >= 3) await db.prepare('UPDATE oyuncu SET sus=? WHERE id=?').bind(t + GUN, s.kim).run(); }
        return { tamam: true };
      },
      async yardimiste(db, o, b) {
        klanda(o); const t = Date.now(), is = String(b.is || '').replace(/[^a-z0-9_]/gi, '').slice(0, 24), kal = tam(b.kal, 1, 30 * 86400, 0); if (!is || !kal) dur('gecersiz', 400);
        if ((await db.prepare('SELECT COUNT(*) n FROM yardim WHERE oyuncu=? AND bit>?').bind(o.id, t).first()).n >= 6) dur('yavas', 429);
        await db.prepare('INSERT INTO yardim(oyuncu,klan,isi,en,say,t,bit) VALUES(?,?,?,?,0,?,?)').bind(o.id, o.klan, is, yardimEn(o.bina), t, t + kal * 1000).run(); return yenile(db, o.id);
      },
      // tek dokunuş herkese yeter
      async yardimet(db, o) {
        klanda(o); const t = Date.now(), r = await db.prepare('INSERT OR IGNORE INTO yardimeden(no,eden) SELECT no,?1 FROM yardim WHERE klan=?2 AND oyuncu<>?1 AND bit>?3 AND say<en').bind(o.id, o.klan, t).run(), n = r.meta.changes; if (!n) return { n: 0, ...(await yenile(db, o.id)) };
        await db.batch([db.prepare('UPDATE yardim SET say=MIN(en,(SELECT COUNT(*) FROM yardimeden e WHERE e.no=yardim.no)) WHERE klan=? AND bit>?').bind(o.klan, t), kazan(db, o.id, n, t), db.prepare('UPDATE oyuncu SET verdi=verdi+? WHERE id=?').bind(n, o.id), db.prepare('DELETE FROM yardimeden WHERE no IN (SELECT no FROM yardim WHERE bit<? LIMIT 50)').bind(t - GUN), db.prepare('DELETE FROM yardim WHERE bit<?').bind(t - GUN)]);
        return { n, ...(await yenile(db, o.id)) };
      },
      async bagisla(db, o, b) {
        klanda(o); if (!KONU.includes(b.konu)) dur('gecersiz', 400); const t = Date.now(), a = await db.prepare('SELECT * FROM arastir WHERE klan=? AND konu=?').bind(o.klan, b.konu).first(); if (a && a.sv >= ARS_EN) dur('ars_son');
        const r = await db.prepare('UPDATE oyuncu SET bagt=MAX(bagt,?1)+?2 WHERE id=?3 AND bagt<=?4').bind(t - BAGIS_EN * BAGIS_ARA, BAGIS_ARA, o.id, t - BAGIS_ARA).run(); if (!r.meta.changes) dur('bagis_bitti');
        await db.prepare('INSERT INTO arastir(klan,konu,sv,puan) VALUES(?1,?2,0,?3) ON CONFLICT(klan,konu) DO UPDATE SET puan=puan+?3').bind(o.klan, b.konu, BAGIS_PUAN).run();
        const y = await db.prepare('SELECT * FROM arastir WHERE klan=? AND konu=?').bind(o.klan, b.konu).first(), g = arsPuan(y.sv), Y = [kazan(db, o.id, 2, t)];
        if (y.puan >= g) { const u = await db.prepare('UPDATE arastir SET sv=sv+1,puan=puan-? WHERE klan=? AND konu=? AND sv=? AND puan>=?').bind(g, o.klan, b.konu, y.sv, g).run(); if (u.meta.changes) Y.push(olay(db, o.klan, 'ars', o, b.konu, y.sv + 1)); }
        await db.batch(Y); return yenile(db, o.id);
      },
      async dukkan(db, o, b) {
        if (!Object.hasOwn(DUKKAN, b.ne)) dur('gecersiz', 400); klanda(o); const [f, en] = DUKKAN[b.ne], g = Math.floor(Date.now() / GUN);
        const v = await db.prepare('SELECT say FROM alis WHERE oyuncu=? AND gun=? AND ne=?').bind(o.id, g, b.ne).first(); if (v && v.say >= en) dur('stok');
        const r = await db.prepare('UPDATE oyuncu SET mercan=mercan-?1 WHERE id=?2 AND mercan>=?1').bind(f, o.id).run(); if (!r.meta.changes) dur('mercan_yok');
        await db.batch([db.prepare('INSERT INTO alis(oyuncu,gun,ne,say) VALUES(?1,?2,?3,1) ON CONFLICT(oyuncu,gun,ne) DO UPDATE SET say=say+1').bind(o.id, g, b.ne), db.prepare('DELETE FROM alis WHERE oyuncu=? AND gun<?').bind(o.id, g)]); 
        if (b.ne !== 'kese') await hakVer(db, o.id, (b.ne === 'inci' ? 'dukkan:' : 'duk' + b.ne + ':') + g, b.ne === 'inci' ? 5 : 0).run(); return { ne: b.ne, gun: g, ...(await yenile(db, o.id)) };
      },
    },
    // durum yanıtına eklenen kısım
    async bak(db, o) {
      const t = Date.now(), g = Math.floor(t / GUN), [y, k, a, s, l] = await db.batch([
        db.prepare('SELECT y.no,o.ad,y.isi FROM yardim y JOIN oyuncu o ON o.id=y.oyuncu WHERE y.klan=?1 AND y.oyuncu<>?2 AND y.bit>?3 AND y.say<y.en AND NOT EXISTS(SELECT 1 FROM yardimeden e WHERE e.no=y.no AND e.eden=?2) ORDER BY y.no DESC LIMIT 30').bind(o.klan, o.id, t),
        db.prepare('SELECT no,isi,say,en FROM yardim WHERE oyuncu=? AND bit>? ORDER BY no DESC LIMIT 8').bind(o.id, t - GUN), db.prepare('SELECT konu,sv,puan FROM arastir WHERE klan=?').bind(o.klan),
        db.prepare('SELECT MAX(no) n FROM soz WHERE klan=? AND gizli=0').bind(o.klan), db.prepare('SELECT ne,say FROM alis WHERE oyuncu=? AND gun=?').bind(o.id, g)]);
      const h = hak(o, t); return { yardim: y.results, benimYardim: k.results, ars: Object.fromEntries(a.results.map((x) => [x.konu, [x.sv, x.puan]])), sozNo: s.results[0].n || 0, mercan: o.mercan, alis: Object.fromEntries(l.results.map((x) => [x.ne, x.say])), bagis: h, bagisSn: h >= BAGIS_EN ? 0 : Math.ceil((BAGIS_ARA - ((t - (o.bagt || 0)) % BAGIS_ARA)) / 1000) };
    },
    // klandan çıkınca açık yardım isteği kapanır
    cik: (db, id) => [db.prepare('DELETE FROM yardim WHERE oyuncu=?').bind(id)],
    bosKlan: (db, k) => ['soz', 'arastir', 'yardim'].map((x) => db.prepare(`DELETE FROM ${x} WHERE klan=?1 AND NOT EXISTS(SELECT 1 FROM oyuncu WHERE klan=?1)`).bind(k)),
    sil: (db, id) => [db.prepare('DELETE FROM soz WHERE kim=?').bind(id), db.prepare('DELETE FROM yardim WHERE oyuncu=?').bind(id), db.prepare('DELETE FROM yardimeden WHERE eden=?').bind(id), db.prepare('DELETE FROM alis WHERE oyuncu=?').bind(id)],
  };
};
