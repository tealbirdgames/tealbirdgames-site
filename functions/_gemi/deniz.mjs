// Açık deniz (Cem, 30.12.2026): herkesin gemisi tek büyük haritada. Yer sunucuda durur, telefon yalnız gösterir. Kurallar ve yerler mantik.js "açık deniz".
// Dünya gemi sayısıyla büyür (K.dunyaGen): basamak dunya tablosunda durur, küçülmez. Son basamak da dolunca klansız oyuncuya yeni dünya açılır.
//  acik {x,y}     -> {dunya, gen, gemim, gemiler:[...], limanlar:[{no,id,ad,bust}], vuruldu:[npc], kisi}     x,y: bakılan yer (yoksa kendi gemisi)
//  yelken {x,y}   -> {gemim}    gemi oraya doğru yola çıkar. Yoldayken yön değiştirilebilir
//  saldir {hedef|npc, q}  baskin.mjs içinde, denetimi burada (saldirYer)
// Yer: x0,y0 -> x,y, bas ile var arasında düz gider. Telefona saat değil geçen ve toplam süre (g,s, saniye) gider: telefonun saati yanlış olabilir.
import K from './mantik.mjs';
const GUN = 86400e3, ARA = 12 * 3600e3, YARI = 1500;
export const yerAn = (k, t) => { if (t >= k.var || k.var <= k.bas) return [k.x, k.y]; const u = Math.max(0, (t - k.bas) / (k.var - k.bas)); return [k.x0 + (k.x - k.x0) * u, k.y0 + (k.y - k.y0) * u]; };
const yolYaz = (k, t) => (t < k.var ? { x: k.x, y: k.y, x0: k.x0, y0: k.y0, g: (t - k.bas) / 1000, s: (k.var - k.bas) / 1000 } : { x: k.x, y: k.y });

export const denizUc = ({ dur, tam }) => {
  const sayi = () => crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;
  // klanın limanı: dünyasındaki en küçük boş numara. Dağılan klanın yeri boşalır
  async function liman(db, klan, dunya) {
    const v = await db.prepare('SELECT dunya,no FROM liman WHERE klan=?').bind(klan).first(); if (v && v.dunya === dunya) return v.no;
    for (let i = 0; i < 3; i++) {
      const [, d] = await db.batch([db.prepare('DELETE FROM liman WHERE klan=?1 OR (dunya=?2 AND klan NOT IN (SELECT id FROM klan))').bind(klan, dunya), db.prepare('SELECT no FROM liman WHERE dunya=?').bind(dunya)]);
      const S = new Set(d.results.map((x) => x.no)); let no = 0; while (S.has(no)) no++; if (no >= K.DLIMAN.length) return null;
      if ((await db.prepare('INSERT OR IGNORE INTO liman(klan,dunya,no) VALUES(?,?,?)').bind(klan, dunya, no).run()).meta.changes) return no;
    }
    return null;
  }
  const dolular = async (db, dunya, x, y, r, haric) => (await db.prepare('SELECT x,y FROM konum WHERE dunya=? AND x BETWEEN ? AND ? AND y BETWEEN ? AND ? AND oyuncu<>? LIMIT 400').bind(dunya, x - r, x + r, y - r, y + r, haric).all()).results.map((q) => [q.x, q.y]);
  const genBak = async (db, d) => ((await db.prepare('SELECT gen FROM dunya WHERE no=?').bind(d).first()) || { gen: 0 }).gen;
  async function buyut(db, d) { const n = (await db.prepare('SELECT COUNT(*) n FROM konum WHERE dunya=?').bind(d).first()).n, g = K.dunyaGen(n); if (g) await db.prepare('INSERT INTO dunya(no,gen) VALUES(?1,?2) ON CONFLICT(no) DO UPDATE SET gen=MAX(gen,?2)').bind(d, g).run(); }
  // klansız oyuncunun dünyası: yeri olan en eski dünya, hepsi doluysa yenisi
  async function bosDunya(db, klanEn = 0) {
    const [A, B] = (await db.batch([db.prepare('SELECT dunya d,COUNT(*) n FROM konum GROUP BY dunya'), db.prepare('SELECT dunya d,COUNT(*) n FROM klan GROUP BY dunya')])).map((r) => new Map(r.results.map((x) => [x.d, x.n]))), EN = K.dunyaKap(K.DGEN_EN);
    let d = 1; while ((A.get(d) || 0) >= EN || (klanEn && (B.get(d) || 0) >= klanEn)) d++; return d;
  }
  // yeni gemi: klanı varsa limanın çevresine, yoksa Mercan Denizi tarafına demirler
  async function yerlestir(db, id, dunya, no, t) {
    const g = await genBak(db, dunya), tohum = sayi(), a = g ? (tohum % 628) / 100 : 0.7 + tohum % 170 / 100, u = g ? 1100 + (tohum >>> 8) % (1500 + g * K.DGEN) : 1500, m = no != null ? K.DLIMAN[no] : [3000 + Math.round(u * Math.cos(a)), 3000 + Math.round(u * Math.sin(a))], D = await dolular(db, dunya, m[0], m[1], 900, id);
    const y = K.denizYer(m[0], m[1], no != null ? 170 : 60, tohum, D, g) || K.denizYer(3000, 5400, 200, tohum, [], g) || [3000, 5600];
    await db.prepare('INSERT INTO konum(oyuncu,dunya,x0,y0,x,y,bas,var) VALUES(?1,?2,?3,?4,?3,?4,?5,?5) ON CONFLICT(oyuncu) DO UPDATE SET dunya=?2,x0=?3,y0=?4,x=?3,y=?4,bas=?5,var=?5').bind(id, dunya, y[0], y[1], t).run(); await buyut(db, dunya);
    return { oyuncu: id, dunya, x0: y[0], y0: y[1], x: y[0], y: y[1], bas: t, var: t };
  }
  const dunyaKlan = async (db, klan) => { const k = klan && await db.prepare('SELECT dunya FROM klan WHERE id=?').bind(klan).first(); return k ? k.dunya : 0; };
  // klan başka dünyadaysa gemi de oraya geçer
  async function benim(db, o, t) {
    const k = await db.prepare('SELECT * FROM konum WHERE oyuncu=?').bind(o.id).first(), kd = await dunyaKlan(db, o.klan); if (k && (!kd || k.dunya === kd)) return k;
    const d = kd || await bosDunya(db); return yerlestir(db, o.id, d, kd ? await liman(db, o.klan, d) : null, t);
  }
  return {
    klanDunya: bosDunya,
    uc: {
      async acik(db, o, b) {
        const t = Date.now(), k = await benim(db, o, t), y = yerAn(k, t), W = K.DNZ.W, P = K.DGEN * K.DGEN_EN, cx = tam(b.x, -P, W + P, Math.round(y[0])), cy = tam(b.y, -P, W + P, Math.round(y[1]));
        // haritaya hiç girmemiş gemiler de görünsün: her açılışta en çok 8 tanesi yerine konur
        const E = (await db.prepare('SELECT g.oyuncu,o.klan FROM gemi g JOIN oyuncu o ON o.id=g.oyuncu WHERE g.t>? AND NOT EXISTS(SELECT 1 FROM konum k WHERE k.oyuncu=g.oyuncu) LIMIT 8').bind(t - 21 * GUN).all()).results;
        for (const e of E) { const d = await dunyaKlan(db, e.klan) || await bosDunya(db); await yerlestir(db, e.oyuncu, d, e.klan ? await liman(db, e.klan, d) : null, t); }
        // klan limanları: yeni kurulan klan ilk bakışta yerini alır
        const kl = (await db.prepare('SELECT k.id,k.ad,k.bust,l.no,l.dunya ld FROM klan k LEFT JOIN liman l ON l.klan=k.id WHERE k.dunya=? ORDER BY k.olustu LIMIT 25').bind(k.dunya).all()).results;
        for (const q of kl) if (q.no == null || q.ld !== k.dunya) q.no = await liman(db, q.id, k.dunya);
        const g = Math.floor(t / GUN), [S, V, N] = await db.batch([
          db.prepare('SELECT k.*,o.ad,o.yuz yz,o.klan,o.lig,g.kosk,g.kalkan,c.ad kad,c.bust,EXISTS(SELECT 1 FROM baskin z WHERE z.sal=?1 AND z.sav=k.oyuncu AND z.t>?8) vur FROM konum k JOIN gemi g ON g.oyuncu=k.oyuncu JOIN oyuncu o ON o.id=k.oyuncu LEFT JOIN klan c ON c.id=o.klan WHERE k.dunya=?2 AND k.oyuncu<>?1 AND g.t>?3 AND MAX(k.x,k.x0)>=?4 AND MIN(k.x,k.x0)<=?5 AND MAX(k.y,k.y0)>=?6 AND MIN(k.y,k.y0)<=?7 ORDER BY (k.x-?9)*(k.x-?9)+(k.y-?10)*(k.y-?10) LIMIT 150').bind(o.id, k.dunya, t - 21 * GUN, cx - YARI, cx + YARI, cy - YARI, cy + YARI, t - ARA, cx, cy),
          db.prepare('SELECT hucre FROM npcvur WHERE oyuncu=? AND gun=?').bind(o.id, g), db.prepare('SELECT COUNT(*) n FROM konum WHERE dunya=?').bind(k.dunya)]);
        return { dunya: k.dunya, gen: await genBak(db, k.dunya), gun: g, kisi: N.results[0].n, gemim: yolYaz(k, t), cx, cy, vuruldu: V.results.map((x) => x.hucre), limanlar: kl.filter((q) => q.no != null).map((q) => ({ no: q.no, id: q.id, ad: q.ad, bust: q.bust })),
          gemiler: S.results.map((x) => ({ kim: x.oyuncu, ad: x.ad, yz: x.yz || '', kosk: x.kosk, lig: x.lig, klan: x.klan ? { id: x.klan, ad: x.kad, bust: x.bust } : null, z: x.kalkan > t ? Math.round((x.kalkan - t) / 1000) : 0, vur: x.vur ? 1 : 0, ...yolYaz(x, t) })) };
      },
      async yelken(db, o, b) {
        const t = Date.now(), k = await benim(db, o, t), y = yerAn(k, t), P = K.DGEN * K.DGEN_EN, G = await genBak(db, k.dunya), x = tam(b.x, -P, K.DNZ.W + P), z = tam(b.y, -P, K.DNZ.W + P); if (x == null || z == null || !K.denizUygun(x, z, G)) dur('yer_olmaz');
        const h = K.denizYer(x, z, 0, sayi(), await dolular(db, k.dunya, x, z, 700, o.id), G); if (!h || K.denizUzak(h, [x, z]) > 420) dur('yer_olmaz');
        const v = t + K.denizSure(y, h) * 1000, n = { x0: Math.round(y[0]), y0: Math.round(y[1]), x: h[0], y: h[1], bas: t, var: v };
        await db.prepare('UPDATE konum SET x0=?,y0=?,x=?,y=?,bas=?,var=? WHERE oyuncu=?').bind(n.x0, n.y0, n.x, n.y, t, v, o.id).run(); return { gemim: yolYaz(n, t) };
      },
    },
    // haritadan saldırı: aynı deniz, menzil içinde, gemin demirli, güçler yakın. Dönen: {sav} gerçek oyuncu ya da {bot,hucre} bilgisayar gemisi
    async saldirYer(db, o, q, b) {
      const t = Date.now(), k = await benim(db, o, t); if (t < k.var) dur('yolda'); const ben = [k.x, k.y];
      if (b.npc) {
        const m = /^(-?\d{1,2})_(-?\d{1,2})$/.exec(String(b.npc)), g = Math.floor(t / GUN), n = m && K.denizNpc(k.dunya, g, +m[1], +m[2], await genBak(db, k.dunya)); if (!n) dur('gemi_yok'); if (K.denizUzak(ben, [n.x, n.y]) > K.DNZ.MENZIL + 20) dur('uzak');
        const r = await db.batch([db.prepare('INSERT OR IGNORE INTO npcvur(oyuncu,gun,hucre) VALUES(?,?,?)').bind(o.id, g, n.id), db.prepare('DELETE FROM npcvur WHERE oyuncu=? AND gun<?').bind(o.id, g - 1)]); if (!r[0].meta.changes) dur('gemi_yok');
        return { bot: { q0: { k: q.k, ks: q.ks, rv: q.rv, a: q.a }, zor: n.zor, seed: n.seed } };
      }
      const h = await db.prepare('SELECT k.*,o.klan,g.kosk FROM konum k JOIN oyuncu o ON o.id=k.oyuncu JOIN gemi g ON g.oyuncu=k.oyuncu WHERE k.oyuncu=?').bind(String(b.hedef || '').slice(0, 12)).first(); if (!h || h.oyuncu === o.id || h.dunya !== k.dunya) dur('gemi_yok');
      if (h.klan && h.klan === o.klan) dur('klandas'); if (Math.abs(h.kosk - q.k) > K.DNZ.FARK) dur('guc_farki'); if (K.denizUzak(ben, yerAn(h, t)) > K.DNZ.MENZIL + 60) dur('uzak');
      if (await db.prepare('SELECT 1 x FROM baskin WHERE sal=? AND sav=? AND t>? LIMIT 1').bind(o.id, h.oyuncu, t - ARA).first()) dur('ara_ver');
      return { sav: h.oyuncu };
    },
    sil: (db, id) => [db.prepare('DELETE FROM konum WHERE oyuncu=?').bind(id), db.prepare('DELETE FROM npcvur WHERE oyuncu=?').bind(id)],
  };
};
