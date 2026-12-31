// Gerçek oyuncunun gemisine baskın (30.12.2026). Kural dosyası oyunun kendi mantik.js'i: sonuç telefondan alınmaz, sunucu baskını kayıttan oynatıp bulur.
//  rakipler {q}            -> {l:[{zor, bot, seed} | {zor, kim, ad, klan, lig, puan, r}], q0}
//  saldir {i,q} | {no,q} | {hedef,q} | {npc,q} (haritadan, deniz.mjs) | {canavar:1,q} | {savas:1,hedef,q}   -> {no, tohum, deniz, r | bot}     no: intikam alınacak baskın
//  bitir {no,log,son}      -> {yildiz, oran, puan, fark}      son: çekilme adımı
//  izle {no}               -> {q,r,log,tohum,deniz,son,...}   paylaşma linkiyle de açılır
//  gordum {t}              -> gelen baskınlar telefona işlendi
import K from './mantik.mjs';
import { saldiriBildir } from './bildir.mjs';
export const GUN = 86400e3, SAAT = 3600e3;
const KILIT = 5 * 60e3, SAKLA = 8 * GUN, INTIKAM = 2 * GUN, ARA = 12 * SAAT, TAZE = 15 * 60e3;
export const gunNo = (t) => Math.floor(t / GUN);
export const oku = (s, y = null) => { try { return JSON.parse(s); } catch (e) { return y; } };
// lig puanı: yıldızla artar, zor gemide fazla, bilgisayar gemisinde yarısı. Yıldızsız baskın 4 düşürür
export const puanSal = (y, fark, bot) => (y ? Math.round(([0, 8, 16, 26][y] + 2 * Math.max(-2, Math.min(2, fark))) * (bot ? 0.5 : 1)) : -4);
export const puanSav = (y) => [5, -4, -7, -10][y];

export const baskinUc = ({ dur, tam, kodYap, rastgele }, lig, etk, acikDeniz) => {
  // yedek gelince savunma kartı yenilenir. Kalkan mağazadan alınmış olabilir: uzun olan geçerli. Köşk 4'e yeni gelene 1 gün kalkan
  async function gemiYaz(db, o, v) {
    const r = K.savunma(v), t = Date.now(); if (!r) return; if (r.sv < K.BASKIN_AC) return;
    const z = t + tam(v.zirh, 0, 4 * 86400, 0) * 1000;
    await db.prepare('INSERT INTO gemi(oyuncu,kosk,veri,kalkan,mesgul,t) VALUES(?1,?2,?3,?4,0,?5) ON CONFLICT(oyuncu) DO UPDATE SET kosk=?2,veri=?3,kalkan=MAX(kalkan,?6),t=?5').bind(o.id, r.sv, JSON.stringify(r), Math.max(z, t + GUN), t, z > t + 1000 ? z : 0).run();
  }
  // yarım kalan baskın (oyun kapandı) yıldızsız sayılır
  const yarim = async (db, o, ist) => { const b = await db.prepare('SELECT * FROM baskin WHERE sal=? AND durum=0').bind(o.id).first(); if (b) await kapat(db, o, b, null, null, null, ist); };
  async function kapat(db, o, b, w, log, son, ist) {
    const t = Date.now(), y = w ? w.yildiz : 0, oran = w ? w.oran : 0, r = oku(b.r), bot = !b.sav, c = w && y ? K.payC(w) : 0, g = bot ? [0, 0] : r.pay.map((x) => Math.round(x * c)), q = oku(b.q);
    // canavar ve klan savaşı vuruşu: lig, ganimet ve kalkan işlemez
    if (b.ek) { const e = oku(b.ek), d = await db.prepare('UPDATE baskin SET durum=1,log=?,son=?,yildiz=?,oran=?,altin=0,kereste=0,pa=0,ps=0,bitti=? WHERE no=? AND durum=0').bind(JSON.stringify(log || []), son == null ? null : son, y, oran, t, b.no).run(); if (!d.meta.changes) dur('bitti'); if (w) await orduDus(db, o, b, w); return { no: b.no, yildiz: y, oran, altin: 0, kereste: 0, ...(await etk.bitir(db, o, b.no, e, w)) }; }
    const pa = puanSal(y, r.sv - q.k, bot), ps = bot ? 0 : puanSav(y);
    const d = await db.prepare('UPDATE baskin SET durum=1,log=?,son=?,yildiz=?,oran=?,altin=?,kereste=?,pa=?,ps=?,bitti=? WHERE no=? AND durum=0').bind(JSON.stringify(log || []), son == null ? null : son, y, oran, g[0], g[1], pa, ps, t, b.no).run();
    if (!d.meta.changes) dur('bitti');
    const Y = []; if (!bot) Y.push(db.prepare('UPDATE gemi SET mesgul=?,kalkan=MAX(kalkan,?) WHERE oyuncu=?').bind(y ? 0 : t + 10 * 60e3, y ? t + K.ZIRH_SAAT[y] * SAAT : 0, b.sav));
    if (Y.length) await db.batch(Y);
    // sunucudaki kayıt baskının sonucunu bilir: dönen asker, kalan büyü ve kupa
    const kp = y ? Math.trunc(((r.kupa || 0) * y) / 3) : -8; await db.prepare('UPDATE denet SET kupa=MAX(0,kupa+?) WHERE oyuncu=?').bind(kp, o.id).run(); if (w) await orduDus(db, o, b, w);
    await lig.puanla(db, o.id, pa, y, o); if (!bot) await lig.puanla(db, b.sav, ps, 0);
    if (!bot && t - b.t < TAZE) saldiriBildir(ist, b.sav, o.ad, y);   // saatler sonra kapanan yarım baskın haber olmaz
    return { no: b.no, yildiz: y, oran, puan: pa, altin: g[0], kereste: g[1] };
  }
  // telefon baskından sonra bir kayıt daha yolladıysa ordu orada zaten düşülmüştür, dokunulmaz
  async function orduDus(db, o, b, w) {
    const y = await db.prepare('SELECT veri,t FROM yedek WHERE oyuncu=? AND t<=?').bind(o.id, b.t).first(); if (!y) return; const v = oku(y.veri); if (!v || !v.ordu) return;
    for (const t in K.ASKER) v.ordu[t] = (w.ordu[t] || 0) + w.asker.filter((a) => a.tip === t && !a.klan && a.hp > 0).length; v.iksir = { ...v.iksir, ...w.iksir };
    await db.prepare('UPDATE yedek SET veri=? WHERE oyuncu=? AND t=?').bind(JSON.stringify(v), o.id, y.t).run();
  }
  const bakGemi = (db, id) => db.prepare('SELECT g.*,o.ad,o.yuz yz,o.klan,o.lig,k.ad kad,k.bust FROM gemi g JOIN oyuncu o ON o.id=g.oyuncu LEFT JOIN klan k ON k.id=o.klan WHERE g.oyuncu=?').bind(id).first();
  const goster = (x) => { const r = oku(x.veri); if (r.destek && !x.klan) r.destek = null; return { kim: x.oyuncu, ad: x.ad, yz: x.yz || '', klan: x.klan ? { ad: x.kad, bust: x.bust } : null, lig: x.lig, r }; };

  return {
    gemiYaz,
    uc: {
      async rakipler(db, o, b) {
        const q = K.kurulumTemiz(b.q), t = Date.now(); if (!q || q.k < K.BASKIN_AC) dur('gecersiz', 400);
        const S = await db.batch([-1, 0, 1].map((z) => db.prepare('SELECT g.*,o.ad,o.yuz yz,o.klan,o.lig,k.ad kad,k.bust FROM gemi g JOIN oyuncu o ON o.id=g.oyuncu LEFT JOIN klan k ON k.id=o.klan WHERE g.kosk=?1 AND g.kalkan<?2 AND g.mesgul<?2 AND g.t>?3 AND g.oyuncu<>?4 AND (o.klan IS NULL OR o.klan<>?5) AND NOT EXISTS(SELECT 1 FROM arkadas f WHERE f.a=?4 AND f.b=g.oyuncu AND f.durum=1) AND NOT EXISTS(SELECT 1 FROM baskin x WHERE x.sal=?4 AND x.sav=g.oyuncu AND x.t>?6) ORDER BY g.t DESC LIMIT 24').bind(Math.max(1, Math.min(K.EN, q.k + z)), t, t - 21 * GUN, o.id, o.klan || '-', t - ARA)));
        const al = new Set(), l = [-1, 0, 1].map((zor, i) => {
          const L = S[i].results.filter((x) => !al.has(x.oyuncu)), x = L[Math.floor(Math.random() * L.length)];
          if (x) { al.add(x.oyuncu); return { zor, ...goster(x) }; } return { zor, bot: 1, seed: crypto.getRandomValues(new Uint32Array(1))[0] >>> 1 };
        });
        const q0 = { k: q.k, ks: q.ks, rv: q.rv, a: q.a };
        await db.prepare('INSERT INTO teklif(oyuncu,l,q0,t) VALUES(?1,?2,?3,?4) ON CONFLICT(oyuncu) DO UPDATE SET l=?2,q0=?3,t=?4').bind(o.id, JSON.stringify(l.map((x) => (x.bot ? x : { zor: x.zor, kim: x.kim }))), JSON.stringify(q0), t).run();
        return { l, q0 };
      },
      async saldir(db, o, b, ist) {
        const q = K.kurulumTemiz(b.q), t = Date.now(); if (!q || q.k < K.BASKIN_AC) dur('gecersiz', 400);
        await yarim(db, o, ist); let r, sav = null, intikam = null, bot = null, oz = null;
        if (b.canavar || b.savas) { oz = await etk.saldir(db, o, b, q); r = oz.r; bot = oz.bot || null; } else if (b.hedef || b.npc) {
          const x = await acikDeniz().saldirYer(db, o, q, b); if (x.sav) sav = x.sav; else { bot = x.bot; r = K.botGemi(bot.q0, bot.zor, bot.seed); r.destek = r.destek || null; }
        } else if (b.no) {
          const e = await db.prepare('SELECT * FROM baskin WHERE no=? AND sav=? AND durum=1').bind(kodYap(b.no), o.id).first(); if (!e || e.intikam || t - e.t > INTIKAM) dur('intikam_yok');
          sav = e.sal; intikam = e.no;
        } else {
          const T = await db.prepare('SELECT * FROM teklif WHERE oyuncu=?').bind(o.id).first(), x = T && t - T.t < 6 * SAAT && oku(T.l, [])[tam(b.i, 0, 2, 0)]; if (!x) dur('teklif_yok');
          if (x.bot) { r = K.botGemi(oku(T.q0), x.zor, x.seed); r.destek = r.destek || null; bot = { q0: oku(T.q0), zor: x.zor, seed: x.seed }; await db.prepare('DELETE FROM teklif WHERE oyuncu=?').bind(o.id).run(); } else sav = x.kim;
        }
        let ek = {};
        if (sav) {
          if (await db.prepare('SELECT 1 x FROM arkadas WHERE a=? AND b=? AND durum=1').bind(o.id, sav).first()) dur('dost');   // arkadaşa saldırılmaz (Cem onayladı 31.12.2026)
          // kilit tek cümlede: aynı gemiye aynı anda iki kişi giremez
          const d = await db.prepare('UPDATE gemi SET mesgul=? WHERE oyuncu=? AND mesgul<? AND kalkan<?').bind(t + KILIT, sav, t, t).run(); const g = await bakGemi(db, sav); if (!g) dur('gemi_yok');
          if (!d.meta.changes) dur(g.kalkan > t ? 'kalkanli' : 'mesgul'); const x = goster(g); r = x.r; ek = { kim: x.kim, ad: x.ad, klan: x.klan, lig: x.lig };
          if (intikam) await db.prepare('UPDATE baskin SET intikam=1 WHERE no=?').bind(intikam).run();
        }
        const no = rastgele(10), tohum = crypto.getRandomValues(new Uint32Array(1))[0] >>> 1, deniz = K.denizGun(gunNo(t));
        await db.batch([db.prepare('INSERT INTO baskin(no,sal,sav,t,durum,q,r,tohum,deniz,bot,ek) VALUES(?,?,?,?,0,?,?,?,?,?,?)').bind(no, o.id, sav, t, JSON.stringify(q), JSON.stringify(r), tohum, deniz, bot ? JSON.stringify(bot) : null, oz ? JSON.stringify(oz.ek) : null),
          ...(oz ? [] : [db.prepare('UPDATE gemi SET kalkan=MAX(0,kalkan-3600000) WHERE oyuncu=?').bind(o.id)]), db.prepare('DELETE FROM baskin WHERE no IN (SELECT no FROM baskin WHERE t<? LIMIT 20)').bind(t - SAKLA)]);
        return { no, tohum, deniz, q, ...ek, ...(oz ? { ad: oz.ad, ozel: oz.ek.tur } : {}), r: bot ? undefined : r, bot };
      },
      async bitir(db, o, b, ist) {
        const e = await db.prepare('SELECT * FROM baskin WHERE no=? AND sal=?').bind(kodYap(b.no), o.id).first(); if (!e) dur('gecersiz', 404); if (e.durum) return { no: e.no, yildiz: e.yildiz, oran: e.oran, puan: e.pa, altin: e.altin, kereste: e.kereste };
        const log = K.logTemiz(b.log), son = b.son == null ? null : tam(b.son, 0, 5400, 0); if (!log) dur('gecersiz', 400);
        const w = K.oynat(oku(e.q), oku(e.r), log, { tohum: e.tohum, deniz: e.deniz, son });
        if ((w.n / 30) * 1000 > Date.now() - e.t + 8e3) dur('erken');   // 90 saniyelik savaş 5 saniyede bitemez
        return kapat(db, o, e, w, log, son == null ? w.n : son, ist);
      },
      async izle(db, o, b) {
        const e = await db.prepare('SELECT b.*,a.ad sad,d.ad dad FROM baskin b LEFT JOIN oyuncu a ON a.id=b.sal LEFT JOIN oyuncu d ON d.id=b.sav WHERE b.no=? AND b.durum=1').bind(kodYap(b.no)).first(); if (!e) dur('izle_yok', 404);
        return { no: e.no, q: oku(e.q), r: oku(e.r), log: oku(e.log, []), tohum: e.tohum, deniz: e.deniz, son: e.son, yildiz: e.yildiz, oran: e.oran, sal: e.sad || '?', sav: e.sav ? e.dad || '?' : null, once: Math.round((Date.now() - e.t) / 60e3) };
      },
      async gordum(db, o, b) { await db.prepare('UPDATE baskin SET gordu=1 WHERE sav=? AND durum=1 AND bitti<=?').bind(o.id, tam(b.t, 0, 1e14, 0)).run(); return { tamam: true }; },
    },
    // durum yanıtına eklenen kısım: kalan kalkan ve daha telefona işlenmemiş baskınlar
    async bak(db, o) {
      const t = Date.now(), [g, b] = await db.batch([db.prepare('SELECT kalkan FROM gemi WHERE oyuncu=?').bind(o.id), db.prepare('SELECT b.no,b.bitti t,b.yildiz,b.oran,b.altin,b.kereste,b.ps,b.q,a.ad FROM baskin b LEFT JOIN oyuncu a ON a.id=b.sal WHERE b.sav=? AND b.durum=1 AND b.gordu=0 ORDER BY b.bitti LIMIT 10').bind(o.id)]);
      const k = g.results[0]; return { kalkan: k ? Math.max(0, Math.round((k.kalkan - t) / 1000)) : 0, saldiri: b.results.map((x) => ({ no: x.no, t: x.t, yildiz: x.yildiz, oran: x.oran, altin: x.altin, kereste: x.kereste, puan: x.ps, ad: x.ad || '?', sv: (oku(x.q) || {}).k || 1 })) };
    },
    sil: (db, id) => [db.prepare('DELETE FROM gemi WHERE oyuncu=?').bind(id), db.prepare('DELETE FROM teklif WHERE oyuncu=?').bind(id), db.prepare('DELETE FROM baskin WHERE sal=?1 OR sav=?1').bind(id)],
  };
};
