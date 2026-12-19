// VAPURA — siteden App Store'a tıklama sayacı (Onur'un "tiklama-sayaci-1" çalışmasından uyarlandı, 28.11.2026).
// /git/ios?k=<kaynak>  → gün × hedef × kaynak sayacına +1, sonra 302 ile App Store kampanya bağlantısı (ct=<kaynak>)
// /git/android?k=<kaynak> → aynı sayaç (hedef android), sonra 302 Google Play (referrer utm_campaign=<kaynak>)
// /git/gor?k=<kaynak>  → oyun sayfası görüntüleme sayacı (+1), 204
// Çerez, IP, kimlik TUTULMAZ. Bot ve bağlantı önizlemeleri sayılmaz. Sayım düşse bile yönlendirme çalışır.
export const TIKLAMA = {
  appStore: "https://apps.apple.com/app/apple-store/id6837946675?pt=129844206&mt=8&ct=",
  jetfold: "https://apps.apple.com/app/apple-store/id6842094546?pt=129844206&mt=8&ct=",   // Jetfold (7 Ara 2026 yayında)
  jfandroid: "https://play.google.com/store/apps/details?id=com.tealbirdgames.jetfold&referrer=utm_source%3Dtealbirdgames%26utm_campaign%3D",   // Jetfold Play (19 Ara 2026 yayında)
  android: "https://play.google.com/store/apps/details?id=com.tealbirdgames.ferrytales&referrer=utm_source%3Dtealbirdgames%26utm_campaign%3D",   // Vapura Play (10 Ara 2026 yayında); sona kaynak eklenir
  kaynaklar: ["website", "anasite", "oyunlar", "meta", "meta-lp", "indir", "meta-reels", "facebook", "instagram", "profil", "tiktok", "youtube", "qr", "davet", "oyna", "paylas", "web_bitti", "web_tekrar", "pasaport", "webpasaport", "reddit", "dh", "eksi"],
  gun: 14,
};
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|facebot|meta-externalagent|preview|whatsapp|telegram|discord|twitter|linkedin|embedly|skype|curl|wget|python|headless|lighthouse/i;
export const TABLO = "CREATE TABLE IF NOT EXISTS tiklama (gun TEXT NOT NULL, hedef TEXT NOT NULL, kaynak TEXT NOT NULL, say INTEGER NOT NULL, PRIMARY KEY (gun, hedef, kaynak)) WITHOUT ROWID";
const trGun = (ms) => new Date(ms + 3 * 3600000).toISOString().slice(0, 10);      // Türkiye günü
export const kaynakAl = (k, T = TIKLAMA) => { const s = String(k || "").toLowerCase().slice(0, 32); return T.kaynaklar.includes(s) ? s : "website"; };
export const botMu = (ua) => !ua || BOT.test(ua);

let kuruldu = false;
export async function tiklamaSay(db, hedef, kaynak, simdi) {
  if (!db) return;
  if (!kuruldu) { await db.prepare(TABLO).run(); kuruldu = true; }
  await db.prepare("INSERT INTO tiklama (gun, hedef, kaynak, say) VALUES (?, ?, ?, 1) ON CONFLICT(gun, hedef, kaynak) DO UPDATE SET say = say + 1").bind(trGun(simdi), hedef, kaynak).run();
}

// pano: son 14 gün (Türkiye günü). → { gunler:[{gun, ios, gor, android}], kaynaklar:[{kaynak, ios, gor}], bugun, dun, toplam }
export async function tiklamaUcu(db, simdi, T = TIKLAMA) {
  const bugun = trGun(simdi), bas = trGun(simdi - (T.gun - 1) * 86400000);
  let r = [];
  try { r = (await db.prepare("SELECT gun, hedef, kaynak, say FROM tiklama WHERE gun >= ? AND gun <= ?").bind(bas, bugun).all()).results || []; }
  catch (e) { if (!/no such table/i.test(String(e && e.message))) throw e; }
  const gunler = Array.from({ length: T.gun }, (_, i) => ({ gun: trGun(simdi - (T.gun - 1 - i) * 86400000), ios: 0, gor: 0, android: 0 }));
  const gm = new Map(gunler.map((g) => [g.gun, g])), km = new Map();
  for (const x of r) {
    const g = gm.get(x.gun); if (g && x.hedef in g) g[x.hedef] += x.say;
    let k = km.get(x.kaynak); if (!k) km.set(x.kaynak, k = { kaynak: x.kaynak, ios: 0, gor: 0, android: 0 }); if (x.hedef in k) k[x.hedef] += x.say;
  }
  const top = (f) => gunler.reduce((a, g) => a + g[f], 0);
  const dun = gunler[gunler.length - 2], bg = gunler[gunler.length - 1];
  return { durum: 200, govde: { ok: true, bugunGun: bugun, gunler, kaynaklar: [...km.values()].sort((a, b) => b.ios - a.ios || b.gor - a.gor),
    bugun: { ios: bg.ios, gor: bg.gor, android: bg.android }, dun: { ios: dun.ios, gor: dun.gor, android: dun.android }, toplam: { ios: top("ios"), gor: top("gor"), android: top("android") } } };
}
