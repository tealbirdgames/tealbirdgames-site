// Haftalık lig ve sıralamalar (30.12.2026). Puan yalnız sunucunun denetlediği baskınlardan gelir, telefondan gelen kupa sayılmaz.
// Hafta pazartesi başlar (dünya saati). Aynı ligden en çok 30 kişilik grup, haftanın ilk baskınında kurulur. Hafta bitince ilk 5 çıkar, son 5 düşer.
//  lig {} -> {no, kalan, lig, grup:[{id,ad,klan,puan,yildiz,kosk}], gecen|null}   ligodul {} -> {inci, kat}
//  sirala {tur: dunya | klanlar | klan} -> {l:[...], benim}
import { hakVer } from './tablo.mjs';
const GUN = 86400e3, EN = 30, HAREKET = 5, LIG_EN = 5;
export const haftaNo = (t = Date.now()) => Math.floor((Math.floor(t / GUN) + 3) / 7);
export const haftaSonu = (h) => ((h + 1) * 7 - 3) * GUN;
// grup küçükse (ilk aylar) ilk üçte bir çıkar, kimse düşmez
export function yeniLig(lig, sira, say, puan) {
  const cik = say >= 15 ? HAREKET : Math.max(1, Math.floor(say / 3)); if (puan >= 20 && sira <= cik) return Math.min(LIG_EN, lig + 1);
  if (say >= 15 && sira > say - HAREKET) return Math.max(0, lig - 1); return lig;
}
// inci yalnız ilk üçe, herkese altın ve kereste (kat: köşkün saatlik üretimiyle çarpılır)
export const odul = (lig, sira, puan) => (puan <= 0 ? { inci: 0, kat: 0 } : { inci: [14, 9, 6][sira - 1] || 0, kat: 2 + lig + (sira <= 3 ? 3 : sira <= 10 ? 2 : 0) });

export const ligUc = ({ dur }) => {
  const sirasi = 'SELECT (SELECT COUNT(*) FROM ligde y WHERE y.grup=x.grup AND (y.puan>x.puan OR (y.puan=x.puan AND y.t<x.t)))+1 sr,(SELECT COUNT(*) FROM ligde y WHERE y.grup=x.grup) sy,x.* FROM ligde x WHERE ';
  // biten haftalar kapanır: sıra bulunur, lig değişir, ödül bekler
  // 26 haftadan eskisi temizlenir (tablo.mjs), grubu eksilmiş haftadan sıra hesaplanmaz
  async function kapat(db, o) {
    const h = haftaNo(), L = (await db.prepare(sirasi + 'x.oyuncu=? AND x.hafta<? AND x.hafta>=? AND x.bitti=0 ORDER BY x.hafta').bind(o.id, h, h - 26).all()).results;
    for (const x of L) { const y = yeniLig(x.lig, x.sr, x.sy, x.puan), d = await db.prepare('UPDATE ligde SET bitti=1,sira=?,say=?,yeni=? WHERE hafta=? AND oyuncu=? AND bitti=0').bind(x.sr, x.sy, y, x.hafta, o.id).run(); if (d.meta.changes) { await db.prepare('UPDATE oyuncu SET lig=? WHERE id=?').bind(y, o.id).run(); o.lig = y; } }
  }
  async function gir(db, o) {
    const h = haftaNo(); if (await db.prepare('SELECT 1 x FROM ligde WHERE hafta=? AND oyuncu=?').bind(h, o.id).first()) return;
    await kapat(db, o); const t = Date.now();
    let g = await db.prepare('UPDATE grup SET say=say+1 WHERE no=(SELECT no FROM grup WHERE hafta=? AND lig=? AND say<? ORDER BY no DESC LIMIT 1) RETURNING no').bind(h, o.lig, EN).first();
    if (!g) g = await db.prepare('INSERT INTO grup(hafta,lig,say) VALUES(?,?,1) RETURNING no').bind(h, o.lig).first();
    await db.prepare('INSERT OR IGNORE INTO ligde(hafta,oyuncu,grup,lig,puan,yildiz,t) VALUES(?,?,?,?,0,0,?)').bind(h, o.id, g.no, o.lig, t).run();
  }
  return {
    gir, kapat,
    async puanla(db, id, puan, yildiz, girsin) {
      if (girsin) await gir(db, girsin);
      await db.prepare('UPDATE ligde SET puan=MAX(0,puan+?),yildiz=yildiz+?,t=? WHERE hafta=? AND oyuncu=?').bind(puan, yildiz, Date.now(), haftaNo(), id).run();
    },
    uc: {
      async lig(db, o) {
        await kapat(db, o); const h = haftaNo(), t = Date.now(), b = await db.prepare('SELECT * FROM ligde WHERE hafta=? AND oyuncu=?').bind(h, o.id).first();
        const [g, e] = await db.batch([db.prepare('SELECT x.oyuncu id,o.ad,o.yuz yz,o.kosk,k.ad klan,k.bust,x.puan,x.yildiz FROM ligde x JOIN oyuncu o ON o.id=x.oyuncu LEFT JOIN klan k ON k.id=o.klan WHERE x.grup=? ORDER BY x.puan DESC,x.t LIMIT 30').bind(b ? b.grup : -1), db.prepare('SELECT * FROM ligde WHERE oyuncu=? AND bitti=1 AND alindi=0 ORDER BY hafta DESC LIMIT 1').bind(o.id)]);
        const x = e.results[0];
        return { no: h, kalan: Math.round((haftaSonu(h) - t) / 1000), lig: o.lig, grup: g.results, gecen: x ? { sira: x.sira, say: x.say, lig: x.lig, yeni: x.yeni, puan: x.puan, ...odul(x.lig, x.sira, x.puan) } : null };
      },
      async ligodul(db, o) {
        const x = await db.prepare('SELECT * FROM ligde WHERE oyuncu=? AND bitti=1 AND alindi=0 ORDER BY hafta DESC LIMIT 1').bind(o.id).first(); if (!x) dur('odul_yok');
        const d = await db.prepare('UPDATE ligde SET alindi=1 WHERE oyuncu=? AND bitti=1 AND alindi=0').bind(o.id).run(); if (!d.meta.changes) dur('odul_yok');
        const r = odul(x.lig, x.sira, x.puan); if (r.inci) await hakVer(db, o.id, 'lig:' + x.hafta, r.inci).run(); return { ...r, ref: x.hafta };
      },
      async sirala(db, o, b) {
        const h = haftaNo();
        if (b.tur === 'klanlar') return { l: (await db.prepare('SELECT k.id,k.ad,k.bust,k.uye,SUM(x.puan) puan FROM ligde x JOIN oyuncu o ON o.id=x.oyuncu JOIN klan k ON k.id=o.klan WHERE x.hafta=? GROUP BY k.id HAVING SUM(x.puan)>0 ORDER BY puan DESC LIMIT 50').bind(h).all()).results, benim: o.klan };
        if (b.tur === 'klan') { if (!o.klan) dur('klansiz'); return { l: (await db.prepare('SELECT o.id,o.ad,o.yuz yz,o.kosk,o.lig,COALESCE(x.puan,0) puan FROM oyuncu o LEFT JOIN ligde x ON x.oyuncu=o.id AND x.hafta=? WHERE o.klan=? ORDER BY puan DESC,o.lig DESC,o.kosk DESC LIMIT 50').bind(h, o.klan).all()).results, benim: o.id }; }
        return { l: (await db.prepare('SELECT o.id,o.ad,o.yuz yz,o.kosk,x.lig,x.puan,k.ad klan,k.bust FROM ligde x JOIN oyuncu o ON o.id=x.oyuncu LEFT JOIN klan k ON k.id=o.klan WHERE x.hafta=? AND x.puan>0 ORDER BY x.lig DESC,x.puan DESC,x.t LIMIT 50').bind(h).all()).results, benim: o.id };
      },
    },
    sil: (db, id) => [db.prepare('DELETE FROM ligde WHERE oyuncu=?').bind(id)],
  };
};
