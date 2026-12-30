// Klan etkinlikleri (30.12.2026): hafta sonu deniz canavarı ve klan savaşı. Köşk 6. Vuruşlar baskin.mjs'ten geçer, sonucu sunucu bulur.
//  canavar {} -> durum   canavarodul {} -> {n, mercan, kat}         vuruş: saldir {canavar:1,q}
//  savas {} -> durum     savasara {uye:[id…]}   savasiptal {}   savasodul {}       vuruş: saldir {savas:1,hedef:sıra,q}
import K from './mantik.mjs';
import { haftaNo, haftaSonu } from './lig.mjs';
const GUN = 86400e3, SAAT = 3600e3;
export const ETK_AC = 6, CN_HAK = 2, CN_ESIK = [1500, 3700, 6900, 11500, 18000, 27700, 41700, 62000, 91000, 133000];
// canavar cuma, cumartesi ve pazar günü gelir (dünya saati)
export const cnAcik = (t) => haftaSonu(haftaNo(t)) - t <= 3 * GUN;
// savaş: rakip aranır (en çok 30 dakika, bulunmazsa bilgisayar klanı gelir), 1 saat hazırlık, 1 gün savaş. Kişi başı 2 vuruş, ikisi ayrı gemiye
export const SV_ARA = 30 * 60e3, SV_HAZIR = SAAT, SV_SURE = 24 * SAAT, SV_HAK = 2, SV_EN = 15;
const oku = (s, y = null) => { try { return JSON.parse(s); } catch (e) { return y; } };
const BKLAN = ['Kızıl Pençeler', 'Paslı Çapalar', 'Kara Dalga', 'Mercan Kurtları', 'Sis Avcıları'], BAD = ['Tek Kulak', 'Pas Tutan', 'Kum Fırtınası', 'Demir Diş', 'Yosun Baba', 'Kör Fener', 'Tuz Kazanı', 'Kırık Pusula', 'Gece Kuşu', 'Boz Yelken', 'Taş Yumruk', 'Uzun Kepçe', 'Sakar Dümen', 'Kuru Kafa', 'Mor Bıyık'];

export const etkUc = ({ dur, tam, rastgele, klanda, olay, kazan }) => {
  // ---- canavar
  async function cnDurum(db, o) {
    const t = Date.now(), h = haftaNo(t), g = Math.floor(t / GUN); klanda(o);
    const [p, l, b, a] = await db.batch([db.prepare('SELECT COALESCE(SUM(puan),0) p,COUNT(*) n FROM vurus WHERE hafta=? AND klan=?').bind(h, o.klan), db.prepare('SELECT o.id,o.ad,SUM(v.puan) puan,COUNT(*) n FROM vurus v JOIN oyuncu o ON o.id=v.oyuncu WHERE v.hafta=? AND v.klan=? GROUP BY o.id ORDER BY puan DESC LIMIT 50').bind(h, o.klan),
      db.prepare('SELECT SUM(gun=?) bugun,COUNT(*) n FROM vurus WHERE hafta=? AND oyuncu=? AND klan=?').bind(g, h, o.id, o.klan), db.prepare('SELECT sv FROM cnodul WHERE hafta=? AND oyuncu=?').bind(h, o.id)]);
    const puan = p.results[0].p, sv = CN_ESIK.filter((x) => puan >= x).length, al = a.results[0] ? a.results[0].sv : 0, bn = b.results[0];
    return { tur: h % 3, hafta: h, acik: cnAcik(t), kalan: Math.round(((cnAcik(t) ? haftaSonu(h) : haftaSonu(h) - 3 * GUN) - t) / 1000), puan, sv, esik: CN_ESIK, hak: cnAcik(t) ? Math.max(0, CN_HAK - (bn.bugun || 0)) : 0, liste: l.results, odul: bn.n > 0 ? Math.max(0, sv - al) : 0 };
  }
  // ---- savaş
  const svBul = (db, k) => db.prepare('SELECT * FROM savas WHERE (ka=?1 OR kb=?1) ORDER BY no DESC LIMIT 1').bind(k).first();
  const bot = (kosk, tohum) => { const v = Math.max(1, kosk - 1), a = {}; for (const t in K.ASKER) a[t] = v; for (const t in K.BUYU) a[t] = v; return { q0: { k: kosk, ks: v, rv: v, a }, zor: 0, seed: tohum }; };
  async function botKlan(db, s) {
    const t = Date.now(), r = await db.prepare("UPDATE savas SET bot=1,kbad=?,kbbust=?,bas=?,son=? WHERE no=? AND bas IS NULL").bind(BKLAN[s.no % BKLAN.length], 1 + (s.no * 7) % 50, t + SV_HAZIR, t + SV_HAZIR + SV_SURE, s.no).run(); if (!r.meta.changes) return;
    const L = (await db.prepare('SELECT * FROM savasci WHERE savas=? AND taraf=0 ORDER BY sira').bind(s.no).all()).results;
    await db.batch(L.map((x) => { const sd = crypto.getRandomValues(new Uint32Array(1))[0] >>> 1; return db.prepare('INSERT INTO savasci(savas,taraf,sira,oyuncu,ad,kosk,veri) VALUES(?,1,?,NULL,?,?,?)').bind(s.no, x.sira, BAD[(s.no + x.sira) % BAD.length], x.kosk, JSON.stringify({ bot: bot(x.kosk, sd) })); }));
  }
  // bilgisayar klanının vuruşları tohumdan gelir ve gün içine yayılır, sonradan değişmez
  function botVurus(s, n) { const r = K.tohumla(s.no * 9973 + 17), L = []; for (let i = 1; i <= n; i++) { const h = new Set(); for (let j = 0; j < Math.min(SV_HAK, n); j++) { let x; do x = 1 + Math.floor(r() * n); while (h.has(x)); h.add(x); const u = r(), y = u < 0.2 ? 0 : u < 0.55 ? 1 : u < 0.87 ? 2 : 3, t = s.bas + (0.05 + 0.85 * r()) * (s.son - s.bas); L.push({ kim: i, taraf: 1, hedef: x, yildiz: y, oran: y === 3 ? 1 : y === 2 ? 0.55 + 0.4 * r() : y === 1 ? 0.5 + 0.2 * r() : 0.15 + 0.3 * r(), t }); } } return L; }
  async function svVurus(db, s, n, t = Date.now()) { const L = (await db.prepare('SELECT v.*,c.sira kim FROM svurus v JOIN savasci c ON c.savas=v.savas AND c.oyuncu=v.oyuncu WHERE v.savas=? ORDER BY v.t').bind(s.no).all()).results; return s.bot ? L.concat(botVurus(s, n).filter((x) => x.t <= t)).sort((a, b) => a.t - b.t) : L; }
  // hedef başına en iyi vuruş sayılır. Yıldız eşitse yıkım yüzdesi
  const topla = (V, taraf) => { const B = {}; for (const v of V) if (v.taraf === taraf) { const e = B[v.hedef]; if (!e || v.yildiz > e.yildiz || (v.yildiz === e.yildiz && v.oran > e.oran)) B[v.hedef] = v; } const l = Object.values(B); return { y: l.reduce((a, x) => a + x.yildiz, 0), o: l.reduce((a, x) => a + x.oran, 0), B }; };
  async function ilerlet(db, s) {
    const t = Date.now(); if (!s || s.bitti) return s;
    if (!s.bas && t - s.t > SV_ARA) { await botKlan(db, s); s = await db.prepare('SELECT * FROM savas WHERE no=?').bind(s.no).first(); }
    // savaş başlarken gemilerin o anki hâli donar: herkes aynı gemiye vurur
    if (s.bas && t >= s.bas && !s.dondu) { await db.batch([db.prepare('UPDATE savasci SET veri=COALESCE((SELECT g.veri FROM gemi g WHERE g.oyuncu=savasci.oyuncu),veri),kosk=COALESCE((SELECT g.kosk FROM gemi g WHERE g.oyuncu=savasci.oyuncu),kosk) WHERE savas=? AND oyuncu IS NOT NULL').bind(s.no), db.prepare('UPDATE savas SET dondu=1 WHERE no=?').bind(s.no)]); s.dondu = 1; }
    if (s.son && t >= s.son) {
      const V = await svVurus(db, s, s.n, s.son), A = topla(V, 0), B = topla(V, 1), kz = A.y > B.y || (A.y === B.y && A.o > B.o + 1e-9) ? 0 : A.y === B.y && Math.abs(A.o - B.o) < 1e-9 ? 2 : 1;
      const r = await db.prepare('UPDATE savas SET bitti=1,kazanan=?,ay=?,byi=?,ao=?,bo=? WHERE no=? AND bitti=0').bind(kz, A.y, B.y, A.o, B.o, s.no).run(); if (r.meta.changes) await db.batch([olay(db, s.ka, 'svs', '', '', kz === 0 ? 1 : kz === 2 ? 2 : 0), ...(s.kb ? [olay(db, s.kb, 'svs', '', '', kz === 1 ? 1 : kz === 2 ? 2 : 0)] : [])]); s = await db.prepare('SELECT * FROM savas WHERE no=?').bind(s.no).first();
    }
    return s;
  }
  async function svDurum(db, o) {
    klanda(o); const s = await ilerlet(db, await svBul(db, o.klan)), t = Date.now(); if (!s) return { asama: 'yok' };
    const taraf = s.ka === o.klan ? 0 : 1, [c, k, a] = await db.batch([db.prepare('SELECT taraf,sira,oyuncu,ad,kosk FROM savasci WHERE savas=? ORDER BY sira').bind(s.no), db.prepare('SELECT id,ad,bust FROM klan WHERE id IN (?,?)').bind(s.ka, s.kb || ''), db.prepare('SELECT 1 x FROM savasodul WHERE savas=? AND oyuncu=?').bind(s.no, o.id)]);
    const ben = c.results.find((x) => x.oyuncu === o.id), kl = (id) => k.results.find((x) => x.id === id) || {}, V = s.bas && t >= s.bas ? await svVurus(db, s, s.n) : [], biz = topla(V, taraf), on = topla(V, 1 - taraf), rk = taraf === 0 && s.bot ? { ad: s.kbad, bust: s.kbbust } : kl(taraf === 0 ? s.kb : s.ka);
    const liste = (tr, X) => c.results.filter((x) => x.taraf === tr).map((x) => ({ sira: x.sira, id: x.oyuncu, ad: x.ad, kosk: x.kosk, y: X.B[x.sira] ? X.B[x.sira].yildiz : null, o: X.B[x.sira] ? X.B[x.sira].oran : 0, no: X.B[x.sira] ? X.B[x.sira].no || null : null, vur: V.filter((v) => v.taraf === tr && v.kim === x.sira).length }));
    return { asama: s.bitti ? 'bitti' : !s.bas ? 'ara' : t < s.bas ? 'hazir' : 'savas', kalan: Math.max(0, Math.round(((s.bitti ? t : !s.bas ? s.t + SV_ARA : t < s.bas ? s.bas : s.son) - t) / 1000)), n: s.n, bot: s.bot, rakip: { ad: rk.ad || '?', bust: rk.bust || 1 }, biz: { y: biz.y, o: biz.o, l: liste(taraf, on) }, on: { y: on.y, o: on.o, l: liste(1 - taraf, biz) }, benSira: ben ? ben.sira : 0, vurdugum: ben ? V.filter((v) => v.taraf === taraf && v.kim === ben.sira).map((v) => v.hedef) : [], sonuc: s.bitti ? (s.kazanan === 2 ? 'esit' : s.kazanan === taraf ? 'kazandi' : 'kaybetti') : null, odul: !!(s.bitti && ben && !a.results.length && V.some((v) => v.taraf === taraf && v.kim === ben.sira)) };
  }
  return {
    uc: {
      canavar: (db, o) => cnDurum(db, o),
      async canavarodul(db, o) {
        const d = await cnDurum(db, o); if (!d.odul) dur('odul_yok'); const r = await db.prepare('INSERT INTO cnodul(hafta,oyuncu,sv) VALUES(?1,?2,?3) ON CONFLICT(hafta,oyuncu) DO UPDATE SET sv=?3 WHERE sv<?3').bind(d.hafta, o.id, d.sv).run(); if (!r.meta.changes) dur('odul_yok');
        await db.prepare('UPDATE oyuncu SET mercan=mercan+? WHERE id=?').bind(10 * d.odul, o.id).run(); return { n: d.odul, mercan: 10 * d.odul, kat: 0.6 * d.odul, d: await cnDurum(db, o) };
      },
      savas: (db, o) => svDurum(db, o),
      async savasara(db, o, b) {
        klanda(o); if (o.rol < 2) dur('yetki', 403); const e = await ilerlet(db, await svBul(db, o.klan)); if (e && !e.bitti) dur('savas_var');
        const ids = [...new Set(Array.isArray(b.uye) ? b.uye.map(String) : [])].slice(0, SV_EN); if (ids.length < 2) dur('savas_az', 400);
        const U = (await db.prepare(`SELECT o.id,o.ad,g.kosk,g.veri FROM oyuncu o JOIN gemi g ON g.oyuncu=o.id WHERE o.klan=? AND g.kosk>=${ETK_AC} AND o.id IN (${ids.map(() => '?').join(',')}) ORDER BY g.kosk DESC`).bind(o.klan, ...ids).all()).results; if (U.length < 2) dur('savas_az', 400);
        const t = Date.now(), ort = U.reduce((a, x) => a + x.kosk, 0) / U.length;
        const yaz = (no, taraf) => db.batch(U.map((x, i) => db.prepare('INSERT INTO savasci(savas,taraf,sira,oyuncu,ad,kosk,veri) VALUES(?,?,?,?,?,?,?)').bind(no, taraf, i + 1, x.id, x.ad, x.kosk, x.veri)));
        // bekleyen, aynı sayıda ve yakın güçte bir klan varsa ona karşı. Tek cümlede kapılır
        const r = await db.prepare('UPDATE savas SET kb=?1,bas=?2,son=?3 WHERE no=(SELECT no FROM savas WHERE bas IS NULL AND bitti=0 AND n=?4 AND ka<>?1 AND ABS(ort-?5)<=1.5 AND t>?6 ORDER BY no LIMIT 1) RETURNING no,ka').bind(o.klan, t + SV_HAZIR, t + SV_HAZIR + SV_SURE, U.length, ort, t - SV_ARA).first();
        if (r) { await yaz(r.no, 1); await db.batch([olay(db, o.klan, 'svb', o.ad), olay(db, r.ka, 'svb', '')]); } else { const y = await db.prepare('INSERT INTO savas(ka,n,ort,t) VALUES(?,?,?,?) RETURNING no').bind(o.klan, U.length, ort, t).first(); await yaz(y.no, 0); await olay(db, o.klan, 'sva', o.ad).run(); }
        return svDurum(db, o);
      },
      async savasiptal(db, o) { klanda(o); if (o.rol < 2) dur('yetki', 403); const s = await svBul(db, o.klan); if (!s || s.bas) dur('savas_var'); const r = await db.prepare('DELETE FROM savas WHERE no=? AND bas IS NULL').bind(s.no).run(); if (!r.meta.changes) dur('savas_var'); await db.prepare('DELETE FROM savasci WHERE savas=?').bind(s.no).run(); return svDurum(db, o); },
      async savasodul(db, o) {
        const d = await svDurum(db, o); if (!d.odul) dur('odul_yok'); const s = await svBul(db, o.klan), r = await db.prepare('INSERT OR IGNORE INTO savasodul(savas,oyuncu) VALUES(?,?)').bind(s.no, o.id).run(); if (!r.meta.changes) dur('odul_yok');
        const O = { kazandi: [50, 5], esit: [30, 3], kaybetti: [20, 2] }[d.sonuc]; await db.prepare('UPDATE oyuncu SET mercan=mercan+? WHERE id=?').bind(O[0], o.id).run(); return { sonuc: d.sonuc, mercan: O[0], kat: O[1] };
      },
    },
    // baskin.mjs'in saldir ve bitir uçlarından çağrılır
    async saldir(db, o, b, q) {
      const t = Date.now(); klanda(o); if (q.k < ETK_AC) dur('gecersiz', 400);
      if (b.canavar) { const d = await cnDurum(db, o); if (!d.acik) dur('canavar_yok'); if (!d.hak) dur('hak_bitti'); const seed = crypto.getRandomValues(new Uint32Array(1))[0] >>> 1; return { r: K.canavarGemi(q.k, d.tur, seed), bot: { canavar: 1, k: q.k, tur: d.tur, seed }, ek: { tur: 'canavar', hafta: d.hafta } }; }
      const s = await ilerlet(db, await svBul(db, o.klan)); if (!s || !s.bas || t < s.bas || s.bitti) dur('savas_kapali'); const taraf = s.ka === o.klan ? 0 : 1, ben = await db.prepare('SELECT * FROM savasci WHERE savas=? AND taraf=? AND oyuncu=?').bind(s.no, taraf, o.id).first(); if (!ben) dur('savas_disi', 403);
      const V = (await db.prepare('SELECT hedef FROM svurus WHERE savas=? AND oyuncu=?').bind(s.no, o.id).all()).results; if (V.length >= SV_HAK) dur('hak_bitti'); const h = tam(b.hedef, 1, 99, 0); if (V.some((v) => v.hedef === h)) dur('ayni_hedef'); const x = await db.prepare('SELECT * FROM savasci WHERE savas=? AND taraf=? AND sira=?').bind(s.no, 1 - taraf, h).first(); if (!x) dur('gecersiz', 400);
      const v = oku(x.veri), B = v && v.bot, r = { ...(B ? K.botGemi(B.q0, B.zor, B.seed) : v), altin: 0, kereste: 0, kupa: 0, ozel: 'savas' }; delete r.pay; return { r, ek: { tur: 'savas', savas: s.no, taraf, hedef: h }, ad: x.ad };
    },
    // yarım kalan vuruş da haktan düşer
    async bitir(db, o, no, ek, w) {
      const t = Date.now(), y = w ? w.yildiz : 0, oran = w ? w.oran : 0;
      if (ek.tur === 'canavar') { const p = w ? K.canavarPuan(w) : 0; if (o.klan) await db.batch([db.prepare('INSERT OR IGNORE INTO vurus(no,hafta,gun,oyuncu,klan,puan) VALUES(?,?,?,?,?,?)').bind(no, ek.hafta, Math.floor(t / GUN), o.id, o.klan, p), kazan(db, o.id, 5, t)]); return { puan: p, tur: 'canavar' }; }
      await db.prepare('INSERT OR IGNORE INTO svurus(no,savas,taraf,oyuncu,hedef,yildiz,oran,t) VALUES(?,?,?,?,?,?,?,?)').bind(no, ek.savas, ek.taraf, o.id, ek.hedef, y, oran, t).run(); return { puan: y, tur: 'savas' };
    },
    // klan binasındaki işaret: canavar açık mı ve hakkın var mı, savaş sürüyor mu
    async bak(db, o) {
      if (o.kosk < ETK_AC) return {}; const t = Date.now(), [b, s] = await db.batch([db.prepare('SELECT COUNT(*) n FROM vurus WHERE hafta=? AND gun=? AND oyuncu=?').bind(haftaNo(t), Math.floor(t / GUN), o.id), db.prepare('SELECT s.*,(SELECT COUNT(*) FROM svurus v WHERE v.savas=s.no AND v.oyuncu=?2) v,(SELECT COUNT(*) FROM savasci c WHERE c.savas=s.no AND c.oyuncu=?2) c,(SELECT COUNT(*) FROM savasodul d WHERE d.savas=s.no AND d.oyuncu=?2) d FROM savas s WHERE ka=?1 OR kb=?1 ORDER BY no DESC LIMIT 1').bind(o.klan, o.id)]);
      const x = s.results[0], bt = x && x.son && t >= x.son; return { cn: { acik: cnAcik(t), tur: haftaNo(t) % 3, hak: cnAcik(t) ? Math.max(0, CN_HAK - b.results[0].n) : 0, kalan: Math.round(((cnAcik(t) ? haftaSonu(haftaNo(t)) : haftaSonu(haftaNo(t)) - 3 * GUN) - t) / 1000) }, sv: x ? { asama: bt ? (x.c && x.v && !x.d ? 'odul' : 'bitti') : !x.bas ? 'ara' : t < x.bas ? 'hazir' : 'savas', kalan: Math.max(0, Math.round(((bt ? t : !x.bas ? x.t + SV_ARA : t < x.bas ? x.bas : x.son) - t) / 1000)), hak: x.c ? SV_HAK - x.v : 0 } : null };
    },
    bosKlan: (db, k) => [db.prepare('DELETE FROM savas WHERE ka=?1 AND bas IS NULL AND NOT EXISTS(SELECT 1 FROM oyuncu WHERE klan=?1)').bind(k)],
    sil: (db, id) => [db.prepare('DELETE FROM vurus WHERE oyuncu=?').bind(id), db.prepare('DELETE FROM svurus WHERE oyuncu=?').bind(id), db.prepare("UPDATE savasci SET ad='?',oyuncu=NULL WHERE oyuncu=?").bind(id), db.prepare('DELETE FROM cnodul WHERE oyuncu=?').bind(id), db.prepare('DELETE FROM savasodul WHERE oyuncu=?').bind(id)],
  };
};
