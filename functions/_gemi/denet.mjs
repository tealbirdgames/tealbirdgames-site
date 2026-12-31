// Hile önlemi (31.12.2026, Cem: "hile önlemini oyunu incelemeye yollamadan muhakkak hatırlat"). Telefon kaydını yollar, sunucu kabul ettiği SON kayda göre denetler.
//  İnci     : asıl bakiye burada (D.inci). Telefonun inci defterindeki (s.ink) her satır tek tek bakılır: kaynağı, miktarı, bir kez alındığı. Uymayan satır sayılmaz.
//  Seviyeler: iki kayıt arasında biten işin süresi, sunucunun saatiyle geçen süreden (ve inciyle öne alınan süreden) uzun olamaz.
//  Kaynak   : gemiye harcanan ile ambardakinin toplamı, o sürede kazanılabilecek olandan fazla artamaz.
//  Ordu     : basılan askerin süresi geçen süreden uzun olamaz.
// Uymayan kayıt alınmaz (red), telefona sunucudaki gemi geri verilir. Saf hesap: veritabanına dokunmaz, klan.mjs çağırır. Denemesi: node sunucu/dene-denet.mjs
import K from './mantik.mjs';
export const PAY_SN = 180;      // bir geminin toplam sapma payı (sn): ağ gecikmesi, telefon saatinin kayması
const T = K.ASKER, tam = Number.isInteger, say = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
const ILK_SN = 7200;            // sunucuya ilk kez yazılan geminin önceden oynamış olabileceği en uzun süre
const SAYAC = { yildiz: [3 / 45, 9], uc: [1 / 45, 3], puskurt: [1 / 60, 5], savun: [1 / 60, 5], enkaz: [1 / 8, 6], destek: [1 / 20, 20] };
class Red extends Error { constructor(neden, ek) { super(neden); this.neden = neden; this.ek = ek; } }
const red = (n, ek) => { throw new Red(n, ek); };

export const defterYeni = (v) => ({ dog: v ? v.dog : undefined, inci: v ? Math.max(0, Math.round(say(v.inci))) : 20, no: v ? v.inkNo || 0 : 0, gorev: v ? v.gorev || 0 : 0, usta: v ? v.usta || 2 : 2, bas: v ? { ...(v.bas || {}) } : {}, say: v ? Object.fromEntries(Object.keys(SAYAC).map((k) => [k, say((v.say || {})[k])])) : {}, tek: {}, gn: {}, fark: 0, talim: 0, gan: v ? 60 : 120, satin: 0 });

// ---- biçim: oyunun izin vermediği hiçbir sayı içeri girmez
function bicim(v) {
  const B = v.bina; if (B[0].tip !== 'kosk' || !tam(B[0].sv) || B[0].sv < 1 || B[0].sv > K.EN) red('bicim', 'kosk'); const k = B[0].sv, n = {}, id = new Set();
  for (const b of B) { if (!b || !Object.hasOwn(K.TIP, b.tip) || b.tip === 'canavar' || !tam(b.id) || id.has(b.id) || !tam(b.sv) || b.sv < 0 || b.sv > k) red('bicim', b && b.tip); id.add(b.id); if ((n[b.tip] = (n[b.tip] || 0) + 1) > K.enK(k, b.tip)) red('bicim', 'adet ' + b.tip); }
  for (const t of K.SIRA) if (!K.TIP[t].tuzak && (n[t] || 0) < K.enK(k - 1, t)) red('bicim', 'eksik ' + t);
  for (const x of ['altin', 'kereste', 'inci', 'kupa', 't']) if (typeof v[x] !== 'number' || !Number.isFinite(v[x]) || v[x] < 0) red('bicim', x);
  if (!tam(v.usta) || v.usta < 2 || v.usta > 5) red('bicim', 'usta'); if (!v.ask || !v.ordu || !v.iksir || !v.kaptan || !Array.isArray(v.isler) || !Array.isArray(v.duvar) || !Array.isArray(v.egitim) || !Array.isArray(v.kaynat)) red('bicim', 'alan');
  const lab = K.tsv(v, 'arastirma'), en = Math.max(1, Math.min(K.EN, lab ? lab + 1 : 1, k)); for (const t in v.ask) if ((!T[t] && !K.BUYU[t]) || !tam(v.ask[t]) || v.ask[t] < 1 || v.ask[t] > en) red('bicim', 'ask ' + t);
  if (!tam(v.kaptan.sv) || v.kaptan.sv < 0 || v.kaptan.sv > K.kapEn(v)) red('bicim', 'kaptan'); if (v.duvar.length > K.duvarSay(k) || v.duvar.some((x) => !tam(x) || x < 0 || x > k)) red('bicim', 'duvar');
  for (const [O, S, yer] of [[v.ordu, T, K.tayfa(v)], [v.iksir, K.BUYU, K.buyuYer(v)]]) { let y = 0; for (const t in O) { if (!O[t]) continue; if (!S[t] || !tam(O[t]) || O[t] < 0) red('bicim', 'ordu'); y += O[t] * S[t].yer; } if (y > yer) red('bicim', 'ordu yeri'); }
  if (v.isler.length > 12 || v.egitim.length > 80 || v.kaynat.length > 30 || v.isler.some((i) => !i || !(i.top > 0) || !(i.kal >= -5))) red('bicim', 'isler');
}

// ---- inci defteri
// jeton(ref, n): sunucunun kendi verdiği haklar (lig, davet, dükkân, satın alma). Varsa bir kez kullanılır, miktarını döndürür
function inci(D, yeni, g, jeton, sat, kredi, reklam) {
  const birKez = (k) => (D.tek[k] ? false : (D.tek[k] = 1)), gunu = (r, geri = 2) => tam(r) && r <= g && r >= g - geri, sez = K.sezNo(g), kosk = K.kosk(yeni), Y = [];
  const KUR = {
    basla: (n) => n <= 5 && birKez('basla'),
    ders: (n) => n === 2 && birKez('ders'),
    gorev(n, r) { const i = K.GOREV.findIndex((q) => q[0] === r); if (i < D.gorev || n !== (K.GOREV[i][3] || 2)) return false; if (!['ordu', 'buyu'].includes(r) && !K.GOREV[i][1](yeni)) return false; D.gorev = i + 1; return true; },
    bas(n, r) { r = String(r); const k = r.slice(0, -1), i = +r.slice(-1), h = (K.BASARI.find((q) => q[0] === k) || [])[1]; if (!h || !(i in h) || n !== K.BAS_INCI[i] || i !== (D.bas[k] || 0) || (k in SAYAC ? D.say[k] || 0 : K.basDeger(yeni, k)) < h[i]) return false; D.bas[k] = i + 1; return true; },
    gun: (n, r) => { const d = Math.floor(r / 10), q = K.GUN_SANDIK[r % 10]; return gunu(d) && !!q && n === q[1] && birKez('g' + r); },
    hediye: (n, r) => n === 1 && gunu(r) && birKez('e' + r),
    hafta: (n, r) => { const h = Math.floor((g + 3) / 7); return n === K.HAFTA_INCI && (r === h - 1 || (r === h && (g + 3) % 7 >= K.HAFTA_N - 1)) && birKez('h' + r); },
    sezon: (n, r) => { const no = Math.floor(r / 100), i = r % 100, o = K.sezOdul(i), gec = no === sez ? 29 - K.sezKalan(g) : 28; return (no === sez || no === sez - 1) && i >= 1 && i <= Math.min(K.SEZ_EN, gec) && n === (o.sus ? 10 : o.inci) && birKez('z' + r); },
    defter: (n, r) => { const i = r % 100, no = Math.floor(r / 100); return D.satin > 0 && (no === sez || no === sez - 1) && i >= 1 && i <= K.SEZ_EN && n === K.defOdul(i).inci && birKez('y' + r); },
    reis: (n, r) => n === 5 && (r === sez || r === sez - 1) && kosk >= 3 && birKez('r' + r),
    ada: (n, r) => { const d = { m18: 0, m28: 1, m38: 2 }[r]; return d != null && n === [4, 6, 10][d] && kosk >= 3 + 3 * d && birKez('a' + r); },
    adasan: (n, r) => { const d = Math.floor(r / 10), k = r % 10; return d >= 0 && d < 3 && n === [5, 8, 12][k] + 3 * d && kosk >= 3 + 3 * d && birKez('s' + r); },
    mal: (n, r) => n === 4 && gunu(r) && kosk >= K.SEFER_AC && K.gununMali(r) === 'inci' && birKez('m' + r),
    dukkan: (n, r) => jeton('dukkan:' + r) === n, lig: (n, r) => jeton('lig:' + r) === n, sosyal: (n, r) => jeton('sosyal:' + r) === n,
    // ödüllü geçiş reklamı (kapalı geliyor): açılınca verilen inci GEMI_REKLAM_INCI ortam değişkenine de yazılır, günde en çok 3
    reklam: (n, r) => n <= reklam && gunu(r) && (birKez('g' + (r * 10 + 7)) || birKez('g' + (r * 10 + 8)) || birKez('g' + (r * 10 + 9))), davet: (n, r) => jeton('davet:' + r) === n,
    satin: (n, r) => { const q = sat('satin:' + r); if (!q || q.n !== n) return false; D.satin++; if (q.ek === 'usta') D.usta = Math.max(3, D.usta); birKez('x' + r); return true; },
    satek: (n, r) => { const [no, x] = String(r).split(':'); return n > 0 && n <= (x === 's' ? 10 : 400) && Object.keys(D.tek).some((k) => k.startsWith('x' + no)) && birKez('k' + r); },
  };
  for (const k of K.SANS) KUR[k] = (n, r) => { if (!gunu(r)) return false; const a = (D.gn[r] || 0) + n; if (a > K.SANS_GUN) return false; D.gn[r] = a; return true; };
  // bedava süre, talim ve kalkan: kasabanın günün malı ya da klan dükkânı
  const bos = (k, r) => (k.startsWith('mal') ? gunu(r) && kosk >= K.SEFER_AC && K.gununMali(r) === k.slice(3) && birKez('m' + r) : jeton(k + ':' + r) != null);
  for (const x of Array.isArray(yeni.ink) ? yeni.ink : []) {
    if (!Array.isArray(x) || !tam(x[0]) || x[0] <= D.no) continue; const [no, k, n, r] = x; if (no > (yeni.inkNo || 0) || typeof k !== 'string') break; D.no = no; let ok = false;
    if (!tam(n)) ok = false;
    else if (n > 0) ok = Object.hasOwn(KUR, k) && !!KUR[k](n, r);
    else if (n === 0) { ok = /^(mal|duk)(hiz|ordu|kalkan)$/.test(k) && bos(k, r); if (ok) { if (k.endsWith('hiz')) kredi.hizPay++; else if (k.endsWith('ordu')) kredi.ordu = true; else kredi.zirh += 14400; } }
    else {   // harcama
      ok = true; const p = -n;
      if (k === 'usta') { ok = r === D.usta + 1 && p === K.USTA[r]; if (ok) D.usta = r; } else if (k === 'hiz') kredi.sn += K.inciSn(p); else if (k === 'egit') kredi.egit += K.talimSn(p);
      else if (k === 'zirh') { ok = !!K.ZIRH[r] && p === K.ZIRH[r][1]; if (ok) kredi.zirh += K.ZIRH[r][0]; } else if (k === 'sus') ok = !!K.SUS[r] && p === K.SUS[r][1];
      else if (k === 'kaynak') { ok = tam(r) && r > 0 && p >= K.kaynakInci(K.kosk(yeni), r); if (ok) kredi.kaynak += r; }
    }
    if (ok) D.inci = k === 'iade' ? Math.max(0, D.inci + n) : D.inci + n; else Y.push(x); if (D.inci < 0) red('inci', x);
  }
  for (const k in D.tek) { const d = +k.slice(1); if (k[0] === 'e' && d < g - 5) delete D.tek[k]; else if (k[0] === 'm' && d < g - 5) delete D.tek[k]; else if (k[0] === 'g' && d < (g - 5) * 10) delete D.tek[k]; else if (k[0] === 'h' && d < g / 7 - 5) delete D.tek[k]; else if ('zy'.includes(k[0]) && d < (sez - 2) * 100) delete D.tek[k]; }
  for (const d in D.gn) if (+d < g - 5) delete D.gn[d];
  return Y;
}

// ---- hikâye haritası: deniz köşkle açılır, bir ada en az 40 saniye ister, en çok 3 yıldız
function ada(a, b, sn) {
  const e = (a.mc && a.mc.y) || {}, y = (b.mc && b.mc.y) || {}, k = K.kosk(b); let n = 0;
  for (const x in y) { const m = /^m([123])([1-8])$/.exec(x); if (!m || !tam(y[x]) || y[x] < 0 || y[x] > 3 || k < 3 * +m[1]) red('ada', x); if (y[x] > 0 && !e[x]) n++; } if (n > 2 + sn / 40) red('ada', n);
}
// ---- iş süresi: a'dan b'ye geçerken yapılan iş (sn), iş başına
const surenPay = (s, id) => { const i = s.isler.find((q) => String(q.id) === String(id)); return i ? Math.max(0, Math.min(1, (i.top - i.kal) / i.top)) : 0; };
function isSuresi(a, b) {
  const U = [], R = [], A = new Map(a.bina.map((q) => [q.id, q])), M = K.insaTaban, S = K.SURE_, is = (t) => Math.max(0, t * M - (K.kosk(b) >= 3 ? K.BEDAVA_SN : 0));   // son 5 dakika bedava biter
  const yap = (L, x, y, px, py, f) => { let n = 0; for (let v = x + 1; v <= y; v++) n += is(f(v)); if (y < x) red('geri_gitti'); n += py * (y < K.EN ? f(y + 1) * M : 0) - px * (x < K.EN ? f(x + 1) * M : 0); if (n > 0) L.push(n); };
  for (const q of b.bina) { const e = A.get(q.id); if (e && e.tip !== q.tip) red('bicim', 'tip'); yap(U, e ? e.sv : 0, q.sv, e ? surenPay(a, q.id) : 0, surenPay(b, q.id), (v) => S(q.tip, v)); }
  yap(U, a.kaptan.sv, b.kaptan.sv, surenPay(a, 'k_'), surenPay(b, 'k_'), (v) => K.kapSure(v));
  let r = 0; for (const t in b.ask) { const L = []; yap(L, a.ask[t] || 1, b.ask[t], surenPay(a, 'a_' + t), surenPay(b, 'a_' + t), (v) => K.askSure(v)); r += L[0] || 0; } if (r) R.push(r);
  return { U, R };
}
// ---- servet: gemiye harcanan ile ambardaki. Asker ve enkaz masrafı sayılmaz (yalnız azaltır)
const top2 = (f) => f[0] + f[1];
export function servet(s) {
  let n = s.altin + s.kereste; const is = (id) => (s.isler.some((q) => String(q.id) === String(id)) ? 1 : 0);
  for (const q of s.bina) for (let v = q.tip === 'kosk' ? 2 : 1; v <= Math.min(K.EN, q.sv + is(q.id)); v++) n += top2(K.fiyat(q.tip, v));
  for (let v = 1; v <= Math.min(K.KAPTAN.en, s.kaptan.sv + is('k_')); v++) n += top2(K.kapFiyat(v));
  for (const t in s.ask) for (let v = 2; v <= Math.min(K.EN, s.ask[t] + is('a_' + t)); v++) n += K.askFiyat(t, v)[0];
  for (const x of s.duvar) for (let v = 1; v <= x; v++) n += top2(K.duvarFiyat(v)); return n;
}
const talimSuresi = (O) => Object.keys(O).reduce((a, t) => a + (O[t] || 0) * K.EGIT[t][1], 0);
export const GAN_DK = 0.3, GAN_EN = 60;   // dakikada en çok kaç "yıldız ödülü" kadar kaynak kazanılabilir, en çok kaç birikir (dene-denet.mjs botla ölçer: gerçekte 4 dakikalık ortalama en çok 1,4)

// eski: kabul edilmiş son kayıt ya da null. D: eski defter. sn: ikisi arasında sunucu saatiyle geçen süre
export function denetle(eski, yeni, D0, { sn, gun, jeton = () => null, sat = () => null, deneme = false, serbest = false, reklam = 0 }) {
  const D = structuredClone(D0 || defterYeni(eski)), kredi = { sn: 0, egit: 0, zirh: 0, kaynak: 0, hizPay: 0, ordu: false }; let Y = [];
  const hizli = D.hz ? K.HIZLI : 1;   // deneme gemisi (yalnız geliştirme adresinde) 60 kat hızlı akar
  try {
    bicim(yeni);
    if (serbest && !eski && !D0) return { D: { ...defterYeni(yeni), ...(yeni.hz && yeni.hz === yeni.dog ? { hz: 1 } : {}) }, veri: yeni, Y, zirh: say(yeni.zirh), yeni: 1 };   // deneme veritabanı boşaldı: telefondaki deneme gemisi olduğu gibi alınır
    if (yeni.dog !== D.dog || !eski) {   // yeni gemi: sıfırdan ya da (yalnız deneme adresinde) ileri köşkten
      if (yeni.hz && yeni.hz === yeni.dog) { if (!deneme) red('deneme'); return { D: { ...defterYeni(yeni), hz: 1 }, veri: yeni, Y, zirh: say(yeni.zirh), yeni: 1 }; }
      const D2 = defterYeni(); D2.dog = yeni.dog; for (const k of ['tek', 'gn']) D2[k] = Object.fromEntries(Object.entries(D[k]).filter(([q]) => !['basla', 'ders'].includes(q) && !'as'.includes(q[0]))); Object.assign(D, D2, { usta: 2 }); eski = K.yeni(); eski.enkaz = []; sn = Math.min(ILK_SN, say(yeni.t) + 60, D0 ? sn + 60 : 1e9);
    }
    if ((yeni.inkNo || 0) < D.no) red('eski_kayit');
    for (const k in SAYAC) D.say[k] = Math.min(say((yeni.say || {})[k]), (D.say[k] || 0) + SAYAC[k][0] * sn + SAYAC[k][1]);
    ada(eski, yeni, sn * (D.hz ? K.HIZLI : 1));
    Y = inci(D, yeni, gun, jeton, sat, kredi, reklam);
    if (yeni.usta > Math.max(D.usta, eski.usta)) red('usta');
    sn *= hizli; const { U, R } = isSuresi(eski, yeni), us = Math.max(eski.usta, yeni.usta), T_ = U.reduce((a, x) => a + x, 0), uzun = Math.max(0, ...yeni.isler.concat(eski.isler).map((i) => i.top));
    const fazla = Math.max(T_ - us * sn, Math.max(0, ...U) - sn, (R[0] || 0) - sn) - kredi.sn * 1.02 - kredi.hizPay * K.dukHiz(uzun); D.fark = Math.max(0, D.fark + fazla); if (D.fark > PAY_SN) red('sure', Math.round(D.fark));
    const tl = Math.max(talimSuresi(yeni.ordu) - talimSuresi(eski.ordu), talimSuresi(yeni.iksir) - talimSuresi(eski.iksir)) * K.talimK(K.kosk(eski)) * 0.78 - sn - kredi.egit - (kredi.ordu ? 1e9 : 0); D.talim = Math.max(0, D.talim + tl); if (D.talim > PAY_SN) red('talim', Math.round(D.talim));
    const o = K.yildizOdul(yeni), ur = yeni.bina.reduce((a, b) => a + (K.TIP[b.tip].u && b.sv ? K.uretim(b) : 0), 0) / 3600, dolu = eski.bina.reduce((a, b) => a + say(b.depo), 0), gor = K.GOREV.slice(eski.gorev || 0, D.gorev).reduce((a, g) => a + 2 * g[2], 0);
    D.gan = Math.min(Math.max(GAN_EN, D.gan), (D.gan || 0) + (GAN_DK * sn) / 60); const art = servet(yeni) - servet(eski) - ur * sn * 1.25 - dolu - gor - kredi.kaynak, bir = Math.max(0, art) / o; if (bir > D.gan + 2) red('kaynak', [Math.round(bir), Math.round(D.gan)]); D.gan = Math.max(0, Math.min(GAN_EN, D.gan - bir));
    const c = K.kapasite(yeni) * 1.02 + 60; for (const x of ['altin', 'kereste']) if (yeni[x] > Math.max(c, eski[x]) + kredi.kaynak) red('ambar', x);
    return { D, veri: { ...yeni, inci: D.inci }, Y, zirh: Math.min(say(yeni.zirh), say(eski.zirh) + kredi.zirh) };
  } catch (e) { if (e instanceof Red) return { red: e.neden, ek: e.ek, Y }; throw e; }
}
