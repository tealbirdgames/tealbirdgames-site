// SIRALAMA-TURNUVA 1 — POST /api/dost-tut  { id, anahtar, tut, is: "iste" | "kabul" | "red" | "iptal" }
// Gizli adlı bir oyuncuya (kalıcı Dünya listesinde 'tut' opak tutamacıyla gelen satır) arkadaşlık isteği. Gerçek kimlik, tam ad ve kod İSTEMCİYE GİTMEZ:
// sunucu tutamacı çözer, hedefin ad#kod'unu KENDİ içinde bulur ve var olan /api/dost kurallarına (engel, sınır, günlük sayaç, "beni engelleyen = bulunamadı") aynen devreder.
// Yanıt: { ok, durum: "bekliyor" | "arkadas", zaten } — hedefin adı YALNIZ karşılıklı olduysa ('arkadas') gelir (kisi). Tutamaç eskirse (6–12 saat) 410 "tut".
import { yarisIsle, YARIS } from "./yaris.mjs";
import { kimlikDogrula } from "./siralama.mjs";
import { dizinKimlikler } from "./dizin.mjs";
import { tutCoz } from "./maske.mjs";
export const TUT_YOLLARI = ["/api/dost-tut"];
const hata = (durum, kod, mesaj) => ({ durum, govde: { ok: false, hata: kod, mesaj } });
export async function tutIsle(istek, db, depo, ayar = {}, simdi = Date.now(), A = YARIS) {
  const y = String(istek.yontem).toUpperCase();
  if (y === "OPTIONS") return { durum: 204, govde: null };
  if (y !== "POST") return hata(405, "yontem", "Yalnız POST.");
  if (!db) return hata(503, "depo", "Bu uç için D1 (VERITABANI) gerekli.");
  const g = istek.govde || {}, is = String(g.is || "iste");
  if (!["iste", "kabul", "red", "iptal"].includes(is)) return hata(400, "is", "is: iste | kabul | red | iptal");
  const d = await kimlikDogrula(depo, g); if (d.hata) return d.hata;
  const hid = await tutCoz(db, g.tut, simdi); if (!hid) return hata(410, "tut", "Bağlantı eskidi. Listeyi yenile.");
  if (hid === d.o.id) return hata(400, "kendin", "Kendini ekleyemezsin.");
  const prof = (await dizinKimlikler(db, "genel", null, [hid]))[0]; if (!prof) return hata(404, "bulunamadi", "Böyle bir oyuncu bulunamadı.");
  const r = await yarisIsle({ yontem: "POST", yol: "/api/dost", govde: { id: g.id, anahtar: g.anahtar, is, ad: prof.ad, kod: String(prof.kod) }, sorgu: {}, baslik: {} }, db, depo, ayar, simdi, A);
  if (r.durum !== 200 || !r.govde || !r.govde.ok) return r;
  const b = r.govde;
  if (is === "iste" || is === "kabul") return { durum: 200, govde: { ok: true, durum: b.durum, zaten: !!b.zaten, ...(b.durum === "arkadas" && b.kisi ? { kisi: b.kisi } : {}) } };
  return { durum: 200, govde: { ok: true, yapildi: !!b.yapildi } };
}
