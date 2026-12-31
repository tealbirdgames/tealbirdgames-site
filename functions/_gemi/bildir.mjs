// Pano sunucusuna iç haber (oneri-1, 31.12.2026): saldırıya uğrayanın telefonuna bildirim, şüpheli hesap. İki sunucu ortak gizli değişkenle tanışır.
//  POST {UC}bildir   {oyuncu_no, tur:'saldiri', veri:{saldiran_ad, yildiz}}     yildiz 0: gemi savundu. Yazıyı pano seçer: sunucu/bildirim-yazi.json
//  POST {UC}supheli  {oyuncu_no, neden}
//  POST {UC}adres    {oyuncu_no, u, anahtar, platform, dil, jeton}     telefonun bildirim adresi (guvenlik-1, 31.12.2026)
// Değişken: RAIDSHIP_IC_ANAHTAR (yoksa hiç çağrı yapılmaz). RAIDSHIP_IC_UC yalnız yerel denemede başka adres vermek için.
// Haberlerde oyuncu beklemez: çağrı yanıttan sonra sürer, hatası yutulur, yeniden denenmez.
const UC = 'https://knockshot.tealbirdgames.com/api/rsp/ic/', SURE = 4000;
async function yolla(env, ad, govde) {   // → panonun yanıt kodu, ulaşılamazsa 0
  try { const r = await fetch((env.RAIDSHIP_IC_UC || UC) + ad, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + env.RAIDSHIP_IC_ANAHTAR }, body: JSON.stringify(govde), signal: AbortSignal.timeout(SURE) }); if (r.body) r.body.cancel().catch(() => {}); return r.status; } catch (e) { return 0; }
}
// c: Cloudflare'in istek nesnesi {env, waitUntil}. → çağrı başladı mı
function icHaber(c, ad, govde) {
  try { if (!c || !c.env || !c.env.RAIDSHIP_IC_ANAHTAR || !govde.oyuncu_no) return false; const is = yolla(c.env, ad, govde); if (c.waitUntil) c.waitUntil(is); return true; } catch (e) { return false; }
}
export const saldiriBildir = (c, oyuncu, ad, yildiz) => icHaber(c, 'bildir', { oyuncu_no: oyuncu, tur: 'saldiri', veri: { saldiran_ad: String(ad || '').slice(0, 24), yildiz: yildiz | 0 } });
// Şüpheli hesap: hile denetimi kaydı geri çevirince çağırır (klan.mjs denetYaz)
export const supheliBildir = (c, oyuncu, neden) => icHaber(c, 'supheli', { oyuncu_no: oyuncu, neden: String(neden || '').slice(0, 200) });
// Oyun ucu: bildirimadres {u, anahtar, platform, dil, jeton} -> {tamam}   Telefon adresini panoya kendisi yazamaz: oyuncu numarası istekten alınmaz, x-gemi kimliğinden gelir.
// Böylece kimse başkasının numarasına kendi telefonunu yazıp onun saldırı bildirimini alamaz. Boş jeton (silme) buraya gelmez: telefon onu u ve anahtarla doğrudan panoya yollar, hesap silindikten sonra da çalışır.
// Panonun yanıtı beklenir. 'gecersiz': pano kabul etmedi. 'sonra' (503): anahtar yok ya da pano yanıt vermedi, telefon yeniden dener. Adres burada saklanmaz, günlüğe yazılmaz
const U = /^[A-Za-z0-9_-]{12,40}$/, ANAHTAR = /^[A-Za-z0-9_-]{24,80}$/, JETON = /^[A-Za-z0-9_:.-]{20,1024}$/, yazi = (v, k) => typeof v === 'string' && k.test(v);
export const bildirUc = ({ dur }) => ({
  uc: {
    async bildirimadres(db, o, b, c) {
      if (!yazi(b.u, U) || !yazi(b.anahtar, ANAHTAR) || !yazi(b.jeton, JETON) || !yazi(b.dil, /^[A-Za-z_-]{2,12}$/) || !['android', 'ios'].includes(b.platform)) dur('gecersiz', 400);
      if (!c || !c.env || !c.env.RAIDSHIP_IC_ANAHTAR) dur('sonra', 503);
      const k = await yolla(c.env, 'adres', { oyuncu_no: o.id, u: b.u, anahtar: b.anahtar, platform: b.platform, dil: b.dil, jeton: b.jeton });
      if (k === 400 || k === 403) dur('gecersiz', 400); if (k !== 200) dur('sonra', 503); return { tamam: true };
    },
  },
});
