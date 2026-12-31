// "Bizi takip et" hediyesi (oneri-1 EK 2, 31.12.2026). Oyuncu ağın sayfasını açıp oyuna dönünce bir kez inci alır. Takip edip etmediğine bakılmaz.
//  sosyal {ag, no, inci} -> {yeni: 1|0, inci}   inci: telefonun gördüğü sayı, yalnız üst sınırdır. no: telefonun ürettiği istek numarası. Yanıt yolda kaybolursa aynı numarayla yeniden sorulur, hediye kaybolmaz
// Kayıt oyuncu + ağ başına tektir: oyun silinip kurulsa da aynı hesapla ikinci kez alınmaz.
// Asıl sayı panonun ayarından okunur (guvenlik-1, 31.12.2026), telefona güvenilmez. Ağ ayarda yoksa, adresi boşsa ya da ödülü 0 ise 'gecersiz': telefon beklemeyi bırakır.
// Ayar okunamazsa 'sonra' (503): hediye verilmez, telefon saklar ve yeniden dener. RAIDSHIP_AYAR_UC yalnız yerel denemede başka adres vermek için
export const AGLAR = ['instagram', 'facebook', 'tiktok', 'youtube', 'discord'], INCI_EN = 200;
import { hakVer } from './tablo.mjs';
const AYAR_UC = 'https://knockshot.tealbirdgames.com/api/rsp/ayar', TAZE = 60e3, YENI = 5e3, SURE = 4000;
// bellek: son okunan ayar. Yalnız değer saklanır, süren istek paylaşılmaz (Cloudflare'de bir isteğin ağ çağrısı ötekinden beklenemez)
let bellek = { uc: '', t: 0, v: null };
async function ayarOku(c, enEski) {
  const uc = (c && c.env && c.env.RAIDSHIP_AYAR_UC) || AYAR_UC, t = Date.now(); if (bellek.uc === uc && t - bellek.t < enEski) return bellek.v;
  // başarısızlık da kısa süre hatırlanır: pano kapalıyken her istek 4 saniye beklemesin. sosyal alanı olmayan yanıt da okunamamış sayılır
  let v = null; try { const r = await fetch(uc, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(SURE) }), j = r.ok ? await r.json() : null; if (j && j.sosyal && typeof j.sosyal === 'object' && !Array.isArray(j.sosyal)) v = j.sosyal; } catch (e) { }
  bellek = { uc, t: v ? Date.now() : Date.now() - TAZE + YENI, v }; return v;
}
// sayı kuralı kaynak/kabuk-sosyal.js ile aynı: yazılmamışsa 20, en çok 200
const odul = (v, ag) => { const x = Object.hasOwn(v, ag) ? v[ag] : null; if (!x || typeof x.adres !== 'string' || !x.adres.trim()) return 0; const n = x.inci == null || x.inci === '' ? 20 : Math.round(+x.inci); return Number.isFinite(n) ? Math.max(0, Math.min(INCI_EN, n)) : 0; };
export function sosyalUc({ dur }) {
  // canlı veritabanında elle iş gerekmesin: tablo ilk istekte açılır. sema.sql ile aynı
  let tablo = false; const hazir = async (db) => { if (tablo) return; await db.prepare('CREATE TABLE IF NOT EXISTS sosyal(oyuncu TEXT NOT NULL, ag TEXT NOT NULL, no TEXT NOT NULL, inci INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY(oyuncu, ag))').run(); tablo = true; };
  return {
    hazir, sil: (db, id) => [db.prepare('DELETE FROM sosyal WHERE oyuncu=?').bind(id)],
    uc: {
      async sosyal(db, o, b, c) {
        const inci = Number(b.inci); if (!AGLAR.includes(b.ag) || typeof b.no !== 'string' || !/^[A-Za-z0-9]{8,24}$/.test(b.no) || !Number.isInteger(inci) || inci < 1 || inci > INCI_EN) dur('gecersiz', 400);
        const bak = () => db.prepare('SELECT no,inci FROM sosyal WHERE oyuncu=? AND ag=?').bind(o.id, b.ag).first(); let k = await bak();
        if (!k) {   // kaydı olana ayar sorulmaz: yanıtı yolda kaybolan, pano kapalıyken de ya da ödül sonradan değişse de hediyesini alır
          let v = await ayarOku(c, TAZE); if (v && !odul(v, b.ag)) v = await ayarOku(c, YENI);   // ağ panoya yeni eklenmiş olabilir
          if (!v) dur('sonra', 503); const n = Math.min(inci, odul(v, b.ag)); if (!n) dur('gecersiz', 400);
          const y = await db.prepare('INSERT OR IGNORE INTO sosyal(oyuncu,ag,no,inci,t) VALUES(?,?,?,?,?)').bind(o.id, b.ag, b.no, n, Date.now()).run(); if (y.meta.changes) await hakVer(db, o.id, 'sosyal:' + b.ag, n).run(); k = await bak();
        }
        return { yeni: k.no === b.no ? 1 : 0, inci: k.no === b.no ? k.inci : 0 };
      },
    },
  };
}
