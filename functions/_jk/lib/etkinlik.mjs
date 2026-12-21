// /api/etkinlik — SUNUCU SAATİ + etkinlik takvimi (Cloudflare Pages biçimi: lib/*.mjs, functions/api/[[yol]].js içinden çağrılır).
// Netlify sürümünün (netlify/functions/etkinlik.mjs) karşılığı; çıktı biçimi AYNIDIR, istemci (oyun) değişmez.
// Amaç: oyun, etkinliğin (Yılbaşı) açık olup olmadığını telefon saatine DEĞİL buraya sorar; saat ileri alınsa da etkinlik erken açılmaz.
// Cevap: { ok: true, zaman: <sunucu ms>, etkinlik: { yilbasi: { basla: <ms>, bitis: <ms>, acik: <bool> } } }   (bitis = SON GÜNÜN ERTESİ 00:00, dahil değil)
// Takvim Pages ortam değişkenleriyle değişir (yeni yayın gerekmez): ETK_YILBASI_BASLA, ETK_YILBASI_BITIS (ISO, saat dilimli).
// Varsayılan: Türkiye saati (UTC+3) 15 Aralık 2026 00:00 → 8 Ocak 2027 00:00 (yani 7 Ocak günü dahil). Gizli depo / hesap YOK; kullanıcı verisi okunmaz, yazılmaz,
// IP okunmaz. Depo (KV/D1) gerekmez: depo bağlı olmasa bile yanıt verir. Sıralama çekirdeğine (cekirdek.mjs) dokunulmaz.
export const ETKINLIK_YOLU = "/api/etkinlik";
const VARSAYILAN = { yilbasi: { basla: "2026-12-15T00:00:00+03:00", bitis: "2027-01-08T00:00:00+03:00" } };

export function takvim(simdi = Date.now(), env = {}) {
  const cikti = {};
  for (const [id, v] of Object.entries(VARSAYILAN)) {
    const k = id.toUpperCase();
    let basla = Date.parse((env && env["ETK_" + k + "_BASLA"]) || v.basla), bitis = Date.parse((env && env["ETK_" + k + "_BITIS"]) || v.bitis);
    if (!Number.isFinite(basla) || !Number.isFinite(bitis) || bitis <= basla) { basla = Date.parse(v.basla); bitis = Date.parse(v.bitis); }      // bozuk ayar → varsayılan
    cikti[id] = { basla, bitis, acik: simdi >= basla && simdi < bitis };
  }
  return { ok: true, zaman: simdi, etkinlik: cikti };
}

// → Response. cors: [[yol]].js'in kendi başlıkları (güvenlik başlıkları dahil). simdi: sunucunun "şimdi"si (yerel testte TEST_SAAT_KAYMA_GUN ile kaydırılabilir).
export function etkinlikYanit(yontem, simdi, env, cors) {
  const ortak = { ...(cors || {}), "access-control-allow-origin": "*", "access-control-allow-methods": "GET, OPTIONS", "access-control-allow-headers": "content-type" };
  if (yontem === "OPTIONS") return new Response(null, { status: 204, headers: ortak });
  if (yontem !== "GET") return new Response(JSON.stringify({ ok: false, hata: "yontem" }), { status: 405, headers: { ...ortak, "content-type": "application/json; charset=utf-8", allow: "GET, OPTIONS" } });
  return new Response(JSON.stringify(takvim(simdi, env)), { status: 200, headers: { ...ortak, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
}
