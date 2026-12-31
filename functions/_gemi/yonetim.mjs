// Yönetim ekranının uçları (31.12.2026): sohbet ve ad şikâyetleri, oyuncu mesajları, geri çevrilen kayıtlar. Ekranı sunucu/yonetim.html.
// Apple, oyuncu yazısı olan oyunda şikâyete 24 saat içinde bakılmasını ister. Anahtar: GEMI_YONETIM ortam değişkeni (gizli, en az 24 harf). Yoksa uç hiç yokmuş gibi davranır.
//  yonetim {anahtar}                    -> {soz, ad, yorum, supheli}
//  yonetim {anahtar, is, id, gun}       is: soz_kalsin · soz_sil · sustur (gun) · ad_kalsin · ad_kaldir · yorum_tamam · supheli_tamam
import { hesapOzet } from './tablo.mjs';
const GUN = 86400e3;
export const yonetimUc = ({ dur, tam, adKaldir }) => {
  let tablo = false; const hazir = async (db) => { if (tablo) return; await db.prepare('CREATE TABLE IF NOT EXISTS yonetimis(anahtar TEXT PRIMARY KEY, karar TEXT NOT NULL, t INTEGER NOT NULL)').run(); tablo = true; };
  const karar = (db, a, k) => db.prepare('INSERT INTO yonetimis(anahtar,karar,t) VALUES(?1,?2,?3) ON CONFLICT(anahtar) DO UPDATE SET karar=?2,t=?3').bind(a, k, Date.now());
  async function liste(db) {
    const [s, a, y, d] = await db.batch([
      db.prepare("SELECT s.no,s.kim,o.ad,o.sus,s.m,s.gizli,s.t,k.ad klan,COUNT(x.eden) say,MIN(x.t) ilk FROM sikayet x JOIN soz s ON x.hedef='s'||s.no LEFT JOIN oyuncu o ON o.id=s.kim LEFT JOIN klan k ON k.id=s.klan WHERE s.gizli<>1 AND NOT EXISTS(SELECT 1 FROM yonetimis i WHERE i.anahtar=x.hedef AND i.t>=x.t) GROUP BY s.no ORDER BY ilk LIMIT 100"),
      db.prepare("SELECT x.hedef id,COALESCE(o.ad,k.ad) ad,CASE WHEN k.id IS NULL THEN 'oyuncu' ELSE 'klan' END tur,COALESCE(o.kilit,0) kilit,COUNT(*) say,MIN(x.t) ilk FROM sikayet x LEFT JOIN oyuncu o ON o.id=x.hedef LEFT JOIN klan k ON k.id=x.hedef WHERE (o.id IS NOT NULL OR k.id IS NOT NULL) AND NOT EXISTS(SELECT 1 FROM yonetimis i WHERE i.anahtar=x.hedef AND i.t>=x.t) GROUP BY x.hedef ORDER BY ilk LIMIT 100"),
      db.prepare("SELECT y.no,y.oyuncu,o.ad,o.kosk,y.metin,y.bilgi,y.t FROM yorum y LEFT JOIN oyuncu o ON o.id=y.oyuncu WHERE NOT EXISTS(SELECT 1 FROM yonetimis i WHERE i.anahtar='y'||y.no) ORDER BY y.t DESC LIMIT 100"),
      db.prepare("SELECT d.oyuncu id,o.ad,o.kosk,COUNT(*) say,MAX(d.t) son,GROUP_CONCAT(DISTINCT d.neden) neden FROM denetkayit d LEFT JOIN oyuncu o ON o.id=d.oyuncu WHERE d.t>? AND NOT EXISTS(SELECT 1 FROM yonetimis i WHERE i.anahtar='d'||d.oyuncu AND i.t>=d.t) GROUP BY d.oyuncu ORDER BY say DESC,son DESC LIMIT 100").bind(Date.now() - 14 * GUN)]);
    return { soz: s.results, ad: a.results, yorum: y.results, supheli: d.results };
  }
  const IS = {
    async soz_kalsin(db, id) { const n = tam(id, 1, 1e12, 0); await db.batch([db.prepare('UPDATE soz SET gizli=0 WHERE no=? AND gizli=2').bind(n), db.prepare('DELETE FROM sikayet WHERE hedef=?').bind('s' + n), karar(db, 's' + n, 'kaldi')]); },
    async soz_sil(db, id) { const n = tam(id, 1, 1e12, 0); await db.batch([db.prepare("UPDATE soz SET gizli=1,m='',b=NULL WHERE no=?").bind(n), karar(db, 's' + n, 'silindi')]); },
    // yazıyı siler, yazanı susturur
    async sustur(db, id, b) { const n = tam(id, 1, 1e12, 0), g = tam(b.gun, 1, 3650, 1), s = await db.prepare('SELECT kim FROM soz WHERE no=?').bind(n).first(); if (!s) dur('gecersiz', 404); await db.batch([db.prepare('UPDATE oyuncu SET sus=? WHERE id=?').bind(Date.now() + g * GUN, s.kim), db.prepare("UPDATE soz SET gizli=1,m='',b=NULL WHERE no=?").bind(n), karar(db, 's' + n, 'sustu ' + g)]); },
    async ad_kalsin(db, id) { await db.batch([db.prepare('DELETE FROM sikayet WHERE hedef=?').bind(String(id)), karar(db, String(id), 'kaldi')]); },
    async ad_kaldir(db, id) { await adKaldir(db, String(id)); await karar(db, String(id), 'kalkti').run(); },
    async yorum_tamam(db, id) { await karar(db, 'y' + tam(id, 1, 1e12, 0), 'okundu').run(); }, async supheli_tamam(db, id) { await karar(db, 'd' + String(id).slice(0, 12), 'bakildi').run(); },
  };
  return {
    // yanlış anahtar ile kapalı uç aynı yanıtı verir
    async yonetim(db, b, c, sinir) {
      const a = c && c.env && c.env.GEMI_YONETIM; if (!a || a.length < 24 || typeof b.anahtar !== 'string') dur('yok', 404); if ((await hesapOzet(b.anahtar)) !== (await hesapOzet(a))) { await sinir(); dur('yok', 404); }
      await hazir(db); if (b.is) { if (!Object.hasOwn(IS, b.is)) dur('gecersiz', 400); await IS[b.is](db, b.id, b); } return liste(db);
    },
  };
};
