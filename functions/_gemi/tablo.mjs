// Eski şemalı canlı veritabanını kendiliğinden yeniler ve eski kayıtları küçük parçalarla temizler (30.12.2026). Elle veritabanı işi gerekmez.
import { haftaNo } from './lig.mjs';
const GUN = 86400e3;
export const SAKLA_GUN = 180, SAKLA_HAFTA = 26, BASKIN_GUN = 8;
// ---- şema: olay satırına oyuncu numarası (hesap silinince ad "?" olsun diye) ve temizliğin kullandığı iki dizin. sema.sql ile aynı
let hazir = false, kimli = true; export const olayKimli = () => kimli;
const varMi = (db) => db.prepare('SELECT kimid FROM olay LIMIT 1').all().then(() => true, () => false);
export async function semaHazir(db) {
  if (hazir) return;
  if (!(await varMi(db))) {
    // tek işlemde: ya hepsi olur ya hiçbiri. Aynı anda iki sunucu denerse ikincisi hata alır, sonra yeniden bakılır
    try {
      await db.batch([db.prepare('ALTER TABLE olay ADD COLUMN kimid TEXT'), db.prepare('ALTER TABLE olay ADD COLUMN kimeid TEXT'), db.prepare('CREATE INDEX IF NOT EXISTS olay_kimid ON olay(kimid)'), db.prepare('CREATE INDEX IF NOT EXISTS olay_kimeid ON olay(kimeid)'), db.prepare('CREATE INDEX IF NOT EXISTS sikayet_t ON sikayet(t)'), db.prepare('CREATE INDEX IF NOT EXISTS savas_t ON savas(t)'),
        db.prepare("UPDATE soz SET m='',b=NULL WHERE gizli=1")]);   // eskiden silinmiş yazıların metni de gider
    } catch (e) { if (!(await varMi(db))) { kimli = false; console.error('gemi şema', e && e.message); return; } }
  }
  kimli = hazir = true;
}
// ---- temizlik: yanıt gittikten sonra çalışır. Her seferinde eski baskınlar ile sıradaki tek iş, hepsi sayıyla sınırlı ve dizinden okur
const sil = (tablo, kosul, en) => (db, ...x) => db.prepare(`DELETE FROM ${tablo} WHERE rowid IN (SELECT rowid FROM ${tablo} WHERE ${kosul} LIMIT ${en})`).bind(...x).run().then((r) => r.meta.changes >= en);
const baskin = sil('baskin', 't<?', 100), hafta = ['ligde', 'grup', 'vurus', 'cnodul'].map((t) => sil(t, 'hafta<?', 200)), sikayet = sil('sikayet', 't<?', 200);
// savaş üyeleri ve vuruşlarıyla birlikte gider. Eski bir arama geç açılınca savaş yeni başlar: o yüzden bitiş zamanına da bakılır
async function savas(db, t) {
  const L = (await db.prepare('SELECT no FROM savas WHERE t<?1 AND COALESCE(son,t)<?1 LIMIT 5').bind(t).all()).results.map((x) => x.no); if (!L.length) return false; const s = L.map(() => '?').join(',');
  await db.batch(['savasci', 'svurus', 'savasodul'].map((x) => db.prepare(`DELETE FROM ${x} WHERE savas IN (${s})`).bind(...L)).concat(db.prepare(`DELETE FROM savas WHERE no IN (${s})`).bind(...L))); return L.length >= 5;
}
export async function temizle(db, hepsi = false, t = Date.now()) {
  const eski = t - SAKLA_GUN * GUN, h = haftaNo(t) - SAKLA_HAFTA, isler = [...hafta.map((f) => () => f(db, h)), () => sikayet(db, eski), () => savas(db, eski)];
  let dolu = await baskin(db, t - BASKIN_GUN * GUN); for (const f of hepsi ? isler : [isler[(sira = (sira < 0 ? Math.floor(Math.random() * isler.length) : sira + 1) % isler.length)]]) dolu = (await f()) || dolu; return dolu;
}
let sira = -1, son = 0, birikti = false;
// yaklaşık 20 istekte bir. Birikme varsa her istekte, ama bir sunucuda en çok 2 saniyede bir
export function temizlikBak(c, db) {
  const hep = !!(c && c.env && c.env.TEMIZLIK_HEP), t = Date.now(); if (!c || typeof c.waitUntil !== 'function') return; if (!hep && (t - son < 2e3 || (!birikti && Math.random() > 0.05))) return; son = t;
  c.waitUntil(temizle(db, hep).then((d) => { birikti = d; }, (e) => { birikti = false; console.error('gemi temizlik', e && e.message); }));
}
