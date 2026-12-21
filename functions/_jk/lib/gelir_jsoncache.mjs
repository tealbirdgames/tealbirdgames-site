import { TTL } from './gelir_ortak.mjs';
// Small derived/GA reports use the same D1 metadata and atomic lease discipline.
export async function jsonCache(db, name, scope, produce, { force = false, now = Date.now(), ttl = TTL } = {}) {
  const read = () => db.prepare('SELECT * FROM pano_gelir_meta WHERE kaynak=?').bind(name).first();
  let m = await read(), wait = 0;
  if (force || m?.kapsam !== scope || !m.son_cekim || now - m.son_cekim >= ttl) {
    const id = crypto.randomUUID();
    const lock = await db.prepare(`INSERT INTO pano_gelir_meta(kaynak,son_deneme,kilit_son,kilit) VALUES(?,?,?,?) ON CONFLICT(kaynak) DO UPDATE SET son_deneme=excluded.son_deneme,kilit_son=excluded.kilit_son,kilit=excluded.kilit WHERE pano_gelir_meta.son_deneme<=? AND pano_gelir_meta.kilit_son<=? RETURNING kaynak`).bind(name, now, now + 300000, id, now - 60000, now).first();
    if (lock) {
      try {
        const data = await produce(id);
        await db.prepare("UPDATE pano_gelir_meta SET son_cekim=?,kapsam=?,bilgi=?,hata=0,kilit='',kilit_son=0 WHERE kaynak=? AND kilit=?").bind(now, scope, JSON.stringify(data), name, id).run();
      } catch (e) {
        await db.prepare("UPDATE pano_gelir_meta SET hata=1,hata_kodu=?,kilit='',kilit_son=0 WHERE kaynak=? AND kilit=?").bind(hataKodu(e), name, id).run();
      }
      m = await read();
    } else { m = await read(); wait = Math.max(1, Math.ceil((Math.max(m.son_deneme + 60000, m.kilit_son) - now) / 1000)); }
  }
  const available = !!m?.son_cekim && m.kapsam === scope;
  return { mevcut: available, veri: available ? JSON.parse(m.bilgi) : null, sonCekim: available ? m.son_cekim : null, eski: available && (!!m.hata || now - m.son_cekim >= ttl), hata: !!m?.hata, bekle: wait };
}

export function hataKodu(e) { const m = String(e && e.message || ''); if (/^[a-z0-9-]{1,40}$/.test(m)) return m; return ((e && e.name) || 'Hata') + ': ' + m.replace(/[^A-Za-z0-9 ._:()'-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100); }
