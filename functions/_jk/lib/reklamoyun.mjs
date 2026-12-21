// KNOCK SHOT — OYUNDAKİ REKLAMLAR (REKLAM KAYDI 1). Oyun, reklam olaylarını OYNAMA KAYDI paketinin içinde ("reklam" alanı) bildirir.
// AYRI DOSYA: lib\cekirdek.mjs değişmez; oynama.mjs yalnız bu dosyayı çağırır. Eski istemci (reklam alanı yok) için hiçbir şey değişmez.
//
// SAKLANAN (sayaç satırı, ham olay YOK): gün (oyuncunun cihaz günü) × oyuncu kimliği × olay × yer × platform × kabuk derlemesi → sayı;
//   satırda ayrıca son web sürüm adı ve son bölüm. Oyuncu başına bir küçük satır (son paket no + günlük sayaç), gün başına bir toplam satırı.
// SAKLANMAYAN: reklam kimliği (IDFA / GAID), IP, cihaz adı, saat. İzin: istemci YALNIZ oynanış kaydı izni veren oyuncudan yollar.
// SAKLAMA: oynama kaydıyla aynı süre (oynamaBakim bunu da siler). "Verimi sil": oynamaSil → reklamSil.
// PANO: /api/pano-reklam-oyun (yalnız okur) + oyuncu kartına özet (reklamOyuncuOzet).

export const REKLAM_OYUN = {
  istekEnCokSatir: 40,       // bir pakette en çok sayaç satırı
  satirEnCokSayi: 100,       // bir satırın sayısı (aynı gün, aynı olay ve yer)
  oyuncuGunluk: 3000,        // oyuncu başına sunucu günü (UTC) başına en çok olay (sayıların toplamı)
  toplamGunluk: 1000000,     // bütün oyuncular, gün başına (sel koruması)
  gunGeri: 14, gunIleri: 1,  // satır günü sunucu gününden en çok bu kadar geride / ileride (çevrim dışı kuyruk; oynama ile aynı)
  bakimDilim: 500,           // saklama bakımında bir seferde en çok
  enCokIzleyen: 30,          // panoda en çok reklam izleyenler
  diziGun: 30,               // panoda günlük dizi
  bellekSn: 240              // pano ucu: aynı çalışma örneğinde 4 dakika bellekten (D1 okuma yükü)
};
export const REKLAM_OLAYLARI = ["gecis_gosterildi", "gecis_yok", "odullu_basladi", "odullu_tamam", "odullu_yarim", "odullu_yok",
  "reklamsiz_teklif_goruldu", "reklamsiz_teklif_kabul", "reklamsiz_teklif_ret",
  "gunluk_hatirlat_goruldu", "gunluk_hatirlat_izle", "gunluk_hatirlat_kapat",
  "ad_ekrani_goruldu", "ad_ekrani_gecildi", "ad_ekrani_atlandi",      // İLK AÇILIŞ DÜZELT 1: ad ekranı hunisi (yer: ilk | sonra | oto)
  "reklam_yuklendi", "reklam_hata", "banner_gosterim",
  "yerel_reklam_gosterildi", "yerel_reklam_tiklandi", "yerel_reklam_yok",
  "gecis_firsat", "gecis_firsat_tekrar",
  "odullu_teklif", "odullu_pasif", "reklam_ayar", "hediye_teklif", "hediye_bedava", "hediye_yok",
  "paket_indir_hata",      // REKLAM ARTIR 1 (Khan vakası): canlı paket indirme / kurma başarısız (yer = neden: indir_ag | indir_zaman | indir_alan | indir_sha | kotu_hazir-gelmedi …)      // REKLAM ARTIR 1: ödüllü düğme ekranda (yer = yer adı) / pasif (yer = <yer>_<kod>) · canlı reklam ayarı sürümü (yer = sürüm) · bölüm hediyesi reklamla teklif / reklamsız bedava / verilemedi (yer = seriHediye | gucTanitim)      // REKLAM ÖNERİ 1: geçiş fırsatı özeti (yer = sonuç / atlanma nedeni: gosterildi, sure_dolmadi, kayip_sonrasi, erken, ilk_firsat, riza_yok, reklamsiz, yuklu_degil, mod, teklif, odullu_gecis, kapali); _tekrar = tekrar oynanan bölümden çıkış      // 1.3.1: yerel reklam (Native; kapalı, canlıdan açılır). Ödüllü geçiş odullu_* ile yer "odulluGecis". Açılış reklamı YOK (16.12 Onur kararı)      // GEÇİŞ DOLULUK 1: yükleme sonucu (yer gecis | odullu | banner; hata: <tür>_<kod>) + banner gösterimi
  /* TUTMA-SATIN 1 (17.12): satın alma hunisi (yer = <kaynak>_<ürün>; kaynak mg | tb | cb | rt | bt | an; magaza_acildi yer = sekme | pencere) ve tutma sayaçları. Pano reklam toplamlarına girmez (ALAN içinde yok). */
  "magaza_acildi", "urun_bakildi", "satin_basla", "satin_iptal", "satin_hata", "satin_bekliyor", "satin_bitti", "teklif_goruldu",
  "reklamsiz_teklif_sonra", "reklamsiz_teklif_vazgec", "tutma_hedef", "tutma_yarin_goruldu", "tutma_yarin_al",
  /* PANO REKLAM GETİRİ 1 (17.12): oturum sayacı (yer = "oyun"; uygulama her öne geldiğinde 1). Oyun sonraki canlı pakette gönderir; pano oyuncu başı oturumu buradan okur. */
  "oturum_basla",
  /* HIRS 1 (18.12): bildirime dokunma (yer = <tür>_<saat>), kurulu bildirim sayısı aralığı (yer = plan_0 | plan_1_5 | plan_6_14 | plan_15 | izin_yok), kazanma penceresi (yer = panel_* | sek_* | adyaz* | meydan* | ovgu* | davet) */
  "bildirim_dokunma", "bildirim_plan", "hirs"];
export const PLATFORMLAR = ["ios", "android", "web"];
// GEÇİŞ DOLULUK 1: teşhis olayları — günlük oyuncu tavanında EN SONA kalır (asıl reklam sayaçları ve gelir olayları önce alınır)
const YUKLEME = new Set(["reklam_yuklendi", "reklam_hata", "banner_gosterim", "paket_indir_hata"]);      // REKLAM ARTIR 1: paket indirme hatası da teşhis
// REKLAM ÖNERİ 1: fırsat özeti de teşhis sayacıdır: günlük tavanda asıl olaylardan SONRA, yükleme olaylarından ÖNCE alınır
const FIRSAT = new Set(["gecis_firsat", "gecis_firsat_tekrar"]);
// REKLAM ARTIR 1: teklif / ayar / hediye sayaçları da teşhis: günlük tavanda fırsat özetiyle aynı sırada (asıl olaylardan sonra, yükleme olaylarından önce)
const TEKLIF = new Set(["odullu_teklif", "odullu_pasif", "reklam_ayar", "hediye_teklif", "hediye_bedava", "hediye_yok", "oturum_basla", "bildirim_dokunma", "bildirim_plan", "hirs"]);      // GETİRİ 1: oturum da teşhis sırasında
export const REKLAM_OYUN_YOLU = "/api/pano-reklam-oyun";
const GUN_RE = /^\d{4}-\d{2}-\d{2}$/, YER_RE = /^[A-Za-z][A-Za-z0-9_]{0,23}$/, SURUM_RE = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,23}$/;
const tam = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
const gunSayi = (a) => { const p = a.split("-"); return Math.floor(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000); };
const gunKaydir = (g, n) => new Date((gunSayi(g) + n) * 86400000).toISOString().slice(0, 10);
const gunGecerli = (g) => typeof g === "string" && GUN_RE.test(g) && !Number.isNaN(gunSayi(g)) && new Date(gunSayi(g) * 86400000).toISOString().slice(0, 10) === g;

// ---------- D1 şeması (yalnız YENİ tablolar). Aynısı: sema\reklamoyun.sql ----------
export const SEMA_REKLAM_OYUN = [
  // birincil anahtar gün ile başlar → panonun gün aralığı okuması dizinden; oyuncu kartı ve silme için (id, gun) dizini
  "CREATE TABLE IF NOT EXISTS reklam_sayac (gun TEXT NOT NULL, id TEXT NOT NULL, olay TEXT NOT NULL, yer TEXT NOT NULL, platform TEXT NOT NULL, derleme INTEGER NOT NULL, surum TEXT NOT NULL, bolum INTEGER NOT NULL, say INTEGER NOT NULL, PRIMARY KEY (gun, id, olay, yer, platform, derleme)) WITHOUT ROWID",
  "CREATE INDEX IF NOT EXISTS reklam_sayac_id ON reklam_sayac (id, gun)",
  // paket: istemcinin her pakette artan numarası (aynı paket iki kez gelirse ikincisi sayılmaz). gun / say: sunucu günü (UTC) ve o gün kabul edilen olay
  "CREATE TABLE IF NOT EXISTS reklam_oyuncu (id TEXT PRIMARY KEY, paket INTEGER NOT NULL, gun TEXT NOT NULL, say INTEGER NOT NULL) WITHOUT ROWID",
  "CREATE INDEX IF NOT EXISTS reklam_oyuncu_gun ON reklam_oyuncu (gun)",      // SORGU YÜKÜ 1: saklama bakımı (gun < eşik) her oyuncunun günün ilk paketinde koşar → tablo taranmasın
  "CREATE TABLE IF NOT EXISTS reklam_gun (gun TEXT PRIMARY KEY, say INTEGER NOT NULL) WITHOUT ROWID"
];
export const SEMA_REKLAM_GELIR = ["CREATE TABLE IF NOT EXISTS reklam_gelir(gun TEXT NOT NULL,id TEXT NOT NULL,yer TEXT NOT NULL,platform TEXT NOT NULL,para TEXT NOT NULL,kesinlik INTEGER NOT NULL CHECK(kesinlik BETWEEN 0 AND 3),micro_toplam INTEGER NOT NULL CHECK(micro_toplam>=0),say INTEGER NOT NULL CHECK(say>0),PRIMARY KEY(gun,id,yer,platform,para,kesinlik)) WITHOUT ROWID", "CREATE INDEX IF NOT EXISTS reklam_gelir_id ON reklam_gelir(id,gun)", "CREATE TABLE IF NOT EXISTS reklam_paket(id TEXT NOT NULL,paket INTEGER NOT NULL,gun TEXT NOT NULL,platform TEXT NOT NULL,derleme INTEGER NOT NULL,surum TEXT NOT NULL,veri TEXT NOT NULL,gelir TEXT NOT NULL,adet INTEGER NOT NULL,PRIMARY KEY(id,paket)) WITHOUT ROWID", "CREATE INDEX IF NOT EXISTS reklam_paket_gun ON reklam_paket(gun)", "CREATE TRIGGER IF NOT EXISTS reklam_paket_kabul AFTER INSERT ON reklam_paket BEGIN\n INSERT INTO reklam_sayac(gun,id,olay,yer,platform,derleme,surum,bolum,say)\n SELECT json_extract(value,'$.gun'),NEW.id,json_extract(value,'$.olay'),json_extract(value,'$.yer'),NEW.platform,NEW.derleme,NEW.surum,json_extract(value,'$.bolum'),json_extract(value,'$.say') FROM json_each(NEW.veri) WHERE 1\n ON CONFLICT(gun,id,olay,yer,platform,derleme) DO UPDATE SET say=reklam_sayac.say+excluded.say,surum=excluded.surum,bolum=CASE WHEN excluded.bolum>0 THEN excluded.bolum ELSE reklam_sayac.bolum END;\n INSERT INTO reklam_gelir(gun,id,yer,platform,para,kesinlik,micro_toplam,say)\n SELECT json_extract(value,'$[0]'),NEW.id,json_extract(value,'$[1]'),NEW.platform,json_extract(value,'$[3]'),json_extract(value,'$[4]'),json_extract(value,'$[2]'),1 FROM json_each(NEW.gelir) WHERE 1\n ON CONFLICT(gun,id,yer,platform,para,kesinlik) DO UPDATE SET micro_toplam=reklam_gelir.micro_toplam+excluded.micro_toplam,say=reklam_gelir.say+1;\n INSERT INTO reklam_oyuncu(id,paket,gun,say) VALUES(NEW.id,NEW.paket,NEW.gun,NEW.adet)\n ON CONFLICT(id) DO UPDATE SET paket=excluded.paket,gun=excluded.gun,say=CASE WHEN reklam_oyuncu.gun=excluded.gun THEN reklam_oyuncu.say+excluded.say ELSE excluded.say END;\n INSERT INTO reklam_gun(gun,say) VALUES(NEW.gun,NEW.adet) ON CONFLICT(gun) DO UPDATE SET say=say+excluded.say;\n END"];
const kurulu = new WeakSet();
export async function reklamOyunHazir(db) { if (kurulu.has(db)) return; await db.batch([...SEMA_REKLAM_OYUN,...SEMA_REKLAM_GELIR].map((s) => db.prepare(s))); kurulu.add(db); }

/* Paketin "reklam" alanını doğrular. SAF işlev. → { ok:true, paket, platform, derleme, surum, satirlar:[{gun,olay,yer,say,bolum}], gecersiz, nedenler } | { ok:false, neden } */
export function reklamDogrula(r, bugun, A = REKLAM_OYUN) {
  if (!r || typeof r !== "object" || Array.isArray(r)) return { ok: false, neden: "reklam nesne değil" };
  if (!tam(r.paket, 1, 2147483647)) return { ok: false, neden: "paket" };
  if (!PLATFORMLAR.includes(r.platform)) return { ok: false, neden: "platform" };
  if (!tam(r.derleme, 0, 99999999)) return { ok: false, neden: "derleme" };
  if (typeof r.surum !== "string" || !SURUM_RE.test(r.surum)) return { ok: false, neden: "surum" };
  if (!Array.isArray(r.satirlar) || (!r.satirlar.length && !(Array.isArray(r.gelir) && r.gelir.length))) return { ok: false, neden: "satirlar" };
  const birlesik = new Map(), nedenler = [], gelir = []; let gecersiz = 0;
  if(r.gelir !== undefined && !Array.isArray(r.gelir)) return {ok:false,neden:'gelir dizisi'};
  (r.gelir||[]).forEach((a,i)=>{
    const ret=n=>{gecersiz++;if(nedenler.length<5)nedenler.push({dizin:i,tur:'gelir',neden:n});};
    if(i>=A.istekEnCokSatir)return ret('satır sınırı');
    if(!Array.isArray(a)||a.length!==5)return ret('gelir [gun,yer,micro,para,kesinlik]');
    const [g,y,m,p,k]=a;
    if(!gunGecerli(g)||gunSayi(g)-gunSayi(bugun)<-A.gunGeri||gunSayi(g)-gunSayi(bugun)>A.gunIleri)return ret('gun');
    if(typeof y!=='string'||!YER_RE.test(y)||!tam(m,0,1000000000)||typeof p!=='string'||!/^[A-Z]{3}$/.test(p)||!tam(k,0,3))return ret('gelir degeri');
    gelir.push([g,y,m,p,k]);
  });
  r.satirlar.forEach((s, i) => {
    const ret = (n) => { gecersiz++; if (nedenler.length < 5) nedenler.push({ dizin: i, neden: n }); };
    if (i + Math.min((r.gelir||[]).length,A.istekEnCokSatir) >= A.istekEnCokSatir) return ret("satır sınırı (" + A.istekEnCokSatir + ")");
    if (!Array.isArray(s) || s.length < 4 || s.length > 5) return ret("satır [gun, olay, yer, sayi, bolum]");
    const [gun, olay, yer, say, bolum] = s;
    if (!gunGecerli(gun)) return ret("gun");
    const f = gunSayi(gun) - gunSayi(bugun); if (f < -A.gunGeri || f > A.gunIleri) return ret("gun (çok eski ya da ileride)");
    if (!REKLAM_OLAYLARI.includes(olay)) return ret("olay");
    if (typeof yer !== "string" || !YER_RE.test(yer)) return ret("yer");
    if (!tam(say, 1, A.satirEnCokSayi)) return ret("sayi");
    if (bolum !== undefined && bolum !== null && !tam(bolum, 0, 9999)) return ret("bolum");
    const k = gun + "|" + olay + "|" + yer, o = birlesik.get(k);
    if (o) { o.say = Math.min(A.satirEnCokSayi, o.say + say); if (bolum) o.bolum = bolum; }
    else birlesik.set(k, { gun, olay, yer, say, bolum: bolum || 0 });
  });
  return { ok: true, paket: r.paket, platform: r.platform, derleme: r.derleme, surum: r.surum, satirlar: [...birlesik.values()], gelir, gecersiz, nedenler };
}

/* Kabul: kimlik ÇAĞIRAN tarafından (oynama.mjs) doğrulanmış olmalı. Hata FIRLATMAZ (oynama kaydını bozmasın): sorun olursa { hata } döner.
   → { kabul, yinelenen, gecersiz, sinirAsan, nedenler? } */
export async function reklamKabul(db, id, r, simdi, A = REKLAM_OYUN) {
  const bugun = new Date(simdi).toISOString().slice(0,10),v=reklamDogrula(r,bugun,A);
  const temel={paket:r?.paket,gecersiz:v.ok?v.gecersiz:1,...(v.ok?v.nedenler.length?{nedenler:v.nedenler}:{}:{nedenler:[{dizin:null,neden:v.neden}]})};
  if(!v.ok||(!v.satirlar.length&&!v.gelir.length))return {kabul:0,gelirKabul:0,yinelenen:false,sinirAsan:0,...temel};
  try {
    await reklamOyunHazir(db);
    for(let dene=0;dene<4;dene++) {
      const o=await db.prepare('SELECT paket,gun,say FROM reklam_oyuncu WHERE id=?').bind(id).first();
      if(o&&v.paket<=o.paket)return {kabul:0,gelirKabul:0,yinelenen:true,sinirAsan:0,...temel};
      const tg=await db.prepare('SELECT say FROM reklam_gun WHERE gun=?').bind(bugun).first();
      const onceki=o?.gun===bugun?o.say:0,gunluk=tg?.say||0;
      let hak=Math.max(0,Math.min(A.oyuncuGunluk-onceki,A.toplamGunluk-gunluk));
      // Gelir olayina oncelik; reklam sayaclari ve gelir birlikte gunluk 400 olay sinirinda.
      const gelir=v.gelir.slice(0,hak),al=[];hak-=gelir.length;
      const sirali=[...v.satirlar.filter(x=>!YUKLEME.has(x.olay)&&!FIRSAT.has(x.olay)&&!TEKLIF.has(x.olay)),...v.satirlar.filter(x=>FIRSAT.has(x.olay)||TEKLIF.has(x.olay)),...v.satirlar.filter(x=>YUKLEME.has(x.olay))];      // GEÇİŞ DOLULUK 1: teşhis olayları en sona (REKLAM ÖNERİ 1: fırsat özeti ondan önce)
      for(const x of sirali){if(hak<=0)break;const say=Math.min(x.say,hak);al.push({...x,say});hak-=say;}
      const kabul=al.reduce((n,x)=>n+x.say,0)+gelir.length,toplam=v.satirlar.reduce((n,x)=>n+x.say,0)+v.gelir.length;
      // Okunan kota arada degistiyse INSERT olmaz, yeniden oku. Tetikleyici tum yazilari atomik yapar.
      const q=await db.prepare(`INSERT OR IGNORE INTO reklam_paket(id,paket,gun,platform,derleme,surum,veri,gelir,adet)
        SELECT ?,?,?,?,?,?,?,?,? WHERE COALESCE((SELECT paket FROM reklam_oyuncu WHERE id=?),0)=?
        AND COALESCE((SELECT say FROM reklam_oyuncu WHERE id=? AND gun=?),0)=?
        AND COALESCE((SELECT say FROM reklam_gun WHERE gun=?),0)=?`).bind(id,v.paket,bugun,v.platform,v.derleme,v.surum,JSON.stringify(al),JSON.stringify(gelir),kabul,id,o?.paket||0,id,bugun,onceki,bugun,gunluk).run();
      if(q.meta?.changes>0)return {kabul,gelirKabul:gelir.length,yinelenen:false,sinirAsan:toplam-kabul,...temel};
    }
    return {kabul:0,gelirKabul:0,yinelenen:false,sinirAsan:0,hata:true,...temel};
  }catch{return {kabul:0,gelirKabul:0,yinelenen:false,sinirAsan:0,hata:true,...temel};}
}

// Sadece precision=3 'kesin'dir. Farkli para birimleri asla toplanmaz.
export async function reklamGelirOyuncu(db,id) {
  const r=await db.prepare('SELECT para,SUM(micro_toplam) AS micro,SUM(say) AS say FROM reklam_gelir WHERE id=? AND kesinlik=3 GROUP BY para ORDER BY para').bind(id).all();
  const l=r.results||[];
  return {reklamGelir:l.length===1?l[0]:null,reklamGelirler:l};
}

/* "Verimi sil" / yönetici silmesi (oynamaSil çağırır). → silinen sayaç satırı */
export async function reklamSil(db, id) {
  if (!db) return 0;
  await reklamOyunHazir(db);
  const n = await db.prepare("SELECT COUNT(*) AS n FROM reklam_sayac WHERE id = ?").bind(id).first();
  await db.batch([db.prepare("DELETE FROM reklam_sayac WHERE id = ?").bind(id), db.prepare("DELETE FROM reklam_oyuncu WHERE id = ?").bind(id),db.prepare("DELETE FROM reklam_gelir WHERE id=?").bind(id),db.prepare("DELETE FROM reklam_paket WHERE id=?").bind(id)]);
  return (n && n.n) || 0;
}
/* Saklama süresi (oynamaBakim çağırır, aynı eşik): eşikten eski satırlar, en çok enCok sayaç satırı. → silinen */
export async function reklamBakimOyun(db, esik, enCok = REKLAM_OYUN.bakimDilim) {
  await reklamOyunHazir(db);
  const r = await db.batch([
    db.prepare("DELETE FROM reklam_sayac WHERE (gun, id, olay, yer, platform, derleme) IN (SELECT gun, id, olay, yer, platform, derleme FROM reklam_sayac WHERE gun < ? ORDER BY gun LIMIT ?)").bind(esik, enCok),
    db.prepare("DELETE FROM reklam_oyuncu WHERE gun < ?").bind(esik),
    db.prepare("DELETE FROM reklam_gun WHERE gun < ?").bind(esik),
    db.prepare("DELETE FROM reklam_gelir WHERE (gun,id,yer,platform,para,kesinlik) IN (SELECT gun,id,yer,platform,para,kesinlik FROM reklam_gelir WHERE gun<? LIMIT ?)").bind(esik,enCok),
    db.prepare("DELETE FROM reklam_paket WHERE (id,paket) IN (SELECT id,paket FROM reklam_paket WHERE gun<? LIMIT ?)").bind(esik,enCok)
  ]);
  return Math.max(...[r[0],r[3],r[4]].map(x=>x?.meta?.changes||0));
}

/* ───────── PANO (yalnız SELECT) ───────── */
const GORDU = new Set(["gecis_gosterildi", "odullu_basladi", "odullu_tamam", "odullu_yarim"]);      // "reklam gören" oyuncu: en az bir reklam ekrana geldi
function bos() { return { gecis: 0, gecisYok: 0, odulluBasladi: 0, odulluTamam: 0, odulluYarim: 0, odulluYok: 0, teklifGoruldu: 0, teklifKabul: 0, teklifRet: 0 }; }
const ALAN = { gecis_gosterildi: "gecis", gecis_yok: "gecisYok", odullu_basladi: "odulluBasladi", odullu_tamam: "odulluTamam", odullu_yarim: "odulluYarim", odullu_yok: "odulluYok",
  reklamsiz_teklif_goruldu: "teklifGoruldu", reklamsiz_teklif_kabul: "teklifKabul", reklamsiz_teklif_ret: "teklifRet" };
const yuzde = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);
function ozetle(t, kisi) {
  const gosterim = t.gecis + t.odulluBasladi;
  return { ...t, gorenOyuncu: kisi, reklamGosterim: gosterim, kisiBasi: kisi ? Math.round((10 * gosterim) / kisi) / 10 : null,
    gecisDolmaYuzde: yuzde(t.gecis, t.gecis + t.gecisYok), odulluDolmaYuzde: yuzde(t.odulluBasladi, t.odulluBasladi + t.odulluYok),
    odulluBitirmeYuzde: yuzde(t.odulluTamam, t.odulluTamam + t.odulluYarim), teklifKabulYuzde: yuzde(t.teklifKabul, t.teklifKabul + t.teklifRet) };
}
const okuTablo = async (db, sql, ...d) => { try { return (await db.prepare(sql).bind(...d).all()).results; } catch (e) { if (/no such table/i.test(String(e && e.message))) return []; throw e; } };

/* GEÇİŞ DOLULUK 1: yükleme dolum oranı (tür başına yüklendi / (yüklendi + hata)), hata nedenleri ve gecis_yok nedenleri (yer). Ekranda gösterilmez (yalnız uç). */
function yukleme(yk, x) {
  if (x.olay === "banner_gosterim") yk.bannerGosterim += x.say;
  else if (x.olay === "reklam_yuklendi") { if (x.yer in yk.yuklendi) yk.yuklendi[x.yer] += x.say; }
  else yk.hata.set(x.yer, (yk.hata.get(x.yer) || 0) + x.say);
}
function yuklemeOzet(yk) {
  const liste = (m) => [...m.entries()].map(([yer, say]) => ({ yer, say })).sort((a, b) => b.say - a.say || (a.yer < b.yer ? -1 : 1));
  const hataTur = { gecis: 0, odullu: 0, banner: 0 }; for (const [y, n] of yk.hata) { const tr = y.split("_")[0]; if (tr in hataTur) hataTur[tr] += n; }
  const dolum = {}; for (const tr of ["gecis", "odullu", "banner"]) dolum[tr] = yuzde(yk.yuklendi[tr], yk.yuklendi[tr] + hataTur[tr]);
  return { yuklendi: yk.yuklendi, hata: liste(yk.hata), dolumYuzde: dolum, gecisYokNeden: liste(yk.gecisYok), bannerGosterim: yk.bannerGosterim,
    gecisFirsat: { yeni: liste(yk.firsat.yeni), tekrar: liste(yk.firsat.tekrar) } };      // REKLAM ÖNERİ 1
}

/* z: { gun: seçili gün, bugun }; aralik: 1 | 7 | 30 (seçili günle biten). opak(id) → panonun opak kimliği. adlar(idler) → Map id → { ad, kod } */
export async function reklamOyunUcu(db, s, z, opak, adlar, A = REKLAM_OYUN) {
  const aralik = s.aralik === undefined || s.aralik === "" ? 1 : Number(s.aralik);
  if (![1, 7, 30].includes(aralik)) return { durum: 400, govde: { ok: false, hata: "aralik", mesaj: "aralik: 1 | 7 | 30" } };
  const gune = z.gune || z.gun, gunden = z.gunden || gunKaydir(gune, -(aralik - 1)), diziBas = gunKaydir(z.bugun, -(A.diziGun - 1));
  const lo = gunden < diziBas ? gunden : diziBas, hi = z.gunden ? z.bugun : gune;
  // TEK okuma: pencere satırları (birincil anahtar gün ile başlar → dizinden). Satır = oyuncu × gün × olay × yer × platform × derleme.
  const r = await okuTablo(db, "SELECT gun, id, olay, yer, platform, derleme, say FROM reklam_sayac r WHERE gun >= ? AND gun <= ? AND (r.bolum > 1 OR EXISTS(SELECT 1 FROM pano_huni_cihaz ph WHERE ph.id=r.id AND ph.oynadi=1))", lo, hi);
  const icinde = (g) => g >= gunden && g <= gune;
  const yk = { yuklendi: { gecis: 0, odullu: 0, banner: 0 }, hata: new Map(), gecisYok: new Map(), bannerGosterim: 0, firsat: { yeni: new Map(), tekrar: new Map() } };
  const tk = new Map();      // REKLAM ARTIR 1: olay → (yer → sayı)
  const t = bos(), kisi = new Set(), gunler = new Map(), plat = new Map(), yerler = new Map(), izleyen = new Map();
  for (const x of r) {
    if (YUKLEME.has(x.olay)) { if (icinde(x.gun)) yukleme(yk, x); continue; }      // GEÇİŞ DOLULUK 1
    if (FIRSAT.has(x.olay)) { if (icinde(x.gun)) { const m = x.olay === "gecis_firsat" ? yk.firsat.yeni : yk.firsat.tekrar; m.set(x.yer, (m.get(x.yer) || 0) + x.say); } continue; }      // REKLAM ÖNERİ 1
    if (TEKLIF.has(x.olay)) { if (icinde(x.gun)) { let m = tk.get(x.olay); if (!m) tk.set(x.olay, m = new Map()); m.set(x.yer, (m.get(x.yer) || 0) + x.say); } continue; }      // REKLAM ARTIR 1
    if (x.olay === "gecis_yok" && icinde(x.gun)) yk.gecisYok.set(x.yer, (yk.gecisYok.get(x.yer) || 0) + x.say);
    const a = ALAN[x.olay]; if (!a) continue;
    let d = gunler.get(x.gun); if (!d) gunler.set(x.gun, d = { t: bos(), kisi: new Set() });
    d.t[a] += x.say; if (GORDU.has(x.olay)) d.kisi.add(x.id);
    if (!icinde(x.gun)) continue;
    t[a] += x.say; if (GORDU.has(x.olay)) kisi.add(x.id);
    const pk = x.platform + "|" + x.derleme; let p = plat.get(pk); if (!p) plat.set(pk, p = { platform: x.platform, derleme: x.derleme, t: bos(), kisi: new Set() });
    p.t[a] += x.say; if (GORDU.has(x.olay)) p.kisi.add(x.id);
    if (x.olay.startsWith("odullu_")) { let y = yerler.get(x.yer); if (!y) yerler.set(x.yer, y = { yer: x.yer, basladi: 0, tamam: 0, yarim: 0, yok: 0 }); y[x.olay.slice(7)] += x.say; }
    if (x.olay === "gecis_gosterildi" || x.olay === "odullu_basladi") { let i = izleyen.get(x.id); if (!i) izleyen.set(x.id, i = { gecis: 0, odullu: 0 }); if (x.olay === "gecis_gosterildi") i.gecis += x.say; else i.odullu += x.say; }
  }
  const dizi = Array.from({ length: A.diziGun }, (_, i) => { const g = gunKaydir(diziBas, i), d = gunler.get(g); return { gun: g, gecis: d ? d.t.gecis : 0, odullu: d ? d.t.odulluTamam : 0, odulluBasladi: d ? d.t.odulluBasladi : 0, gecisYok: d ? d.t.gecisYok : 0, oyuncu: d ? d.kisi.size : 0 }; });
  const enCok = [...izleyen.entries()].map(([id, v]) => ({ id, ...v, toplam: v.gecis + v.odullu })).sort((a, b) => b.toplam - a.toplam || b.odullu - a.odullu || (a.id < b.id ? -1 : 1)).slice(0, A.enCokIzleyen);
  const ad = enCok.length ? await adlar(enCok.map((x) => x.id)) : new Map();
  const gunSayisi = Math.round((Date.parse(gune) - Date.parse(gunden)) / 86400000) + 1;
  return { durum: 200, govde: { ok: true, gun: gune, bugun: z.bugun, aralik: gunSayisi, gunden, gune,
    ozet: ozetle(t, kisi.size),
    dizi,
    platformlar: [...plat.values()].map((p) => ({ platform: p.platform, derleme: p.derleme, ...ozetle(p.t, p.kisi.size) })).sort((a, b) => b.reklamGosterim - a.reklamGosterim || (a.platform < b.platform ? -1 : 1) || b.derleme - a.derleme),
    yukleme: yuklemeOzet(yk),
    yerler: [...yerler.values()].map((y) => ({ ...y, teklif: (tk.get("odullu_teklif") && tk.get("odullu_teklif").get(y.yer)) || 0 })).sort((a, b) => b.basladi - a.basladi || (a.yer < b.yer ? -1 : 1)),
    teklif: Object.fromEntries([...TEKLIF].map((o) => [o, [...(tk.get(o) || new Map()).entries()].map(([yer, say]) => ({ yer, say })).sort((a, b) => b.say - a.say || (a.yer < b.yer ? -1 : 1))])),      // REKLAM ARTIR 1
    enCok: await Promise.all(enCok.map(async (x) => { const a = ad.get(x.id); return { k: await opak(x.id), ad: a ? a.ad : null, kod: a ? a.kod : null, gecis: x.gecis, odullu: x.odullu, toplam: x.toplam }; })) } };
}

/* Oyuncu kartı: bugün / son 7 gün / saklanan toplam (geçiş gösterilen, ödüllü tamamlanan). (id, gun) dizininden. */
/* REKLAM ÖNERİ 1: + firsat = geçiş fırsatları sonuç / atlanma nedenine göre (toplam ve son 7 gün; yeni bölüm ve tekrar ayrı): [{ neden, yeni, tekrar, son7Yeni, son7Tekrar }] çoktan aza */
export async function reklamOyuncuOzet(db, id, bugun) {
  const r = await okuTablo(db, "SELECT gun, olay, yer, SUM(say) AS n FROM reklam_sayac WHERE id = ? AND olay IN ('gecis_gosterildi', 'odullu_tamam', 'gecis_firsat', 'gecis_firsat_tekrar') GROUP BY gun, olay, yer", id);
  const yedi = gunKaydir(bugun, -6), o = { bugun: { gecis: 0, odullu: 0 }, son7: { gecis: 0, odullu: 0 }, toplam: { gecis: 0, odullu: 0 } }, f = new Map();
  for (const x of r) {
    if (FIRSAT.has(x.olay)) {
      let d = f.get(x.yer); if (!d) f.set(x.yer, d = { neden: x.yer, yeni: 0, tekrar: 0, son7Yeni: 0, son7Tekrar: 0 });
      const k = x.olay === "gecis_firsat" ? "yeni" : "tekrar"; d[k] += x.n; if (x.gun >= yedi && x.gun <= bugun) d[k === "yeni" ? "son7Yeni" : "son7Tekrar"] += x.n;
      continue;
    }
    const a = x.olay === "gecis_gosterildi" ? "gecis" : "odullu";
    o.toplam[a] += x.n; if (x.gun >= yedi && x.gun <= bugun) o.son7[a] += x.n; if (x.gun === bugun) o.bugun[a] += x.n;
  }
  o.firsat = [...f.values()].sort((a, b) => (b.yeni + b.tekrar) - (a.yeni + a.tekrar) || (a.neden < b.neden ? -1 : 1));
  return o;
}
