import { panoYetki } from '../lib/pano.mjs';
import { metaCek, metaEslesmeYaz, metaHesap, metaOnbellek, metaRapor } from '../lib/gelir_meta.mjs';

const reply = (body,status=200) => Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',Vary:'x-pano-anahtar, x-yonetici-anahtar'}});

export async function onRequest({request,env}){
  const headers=Object.fromEntries(request.headers);
  const auth={panoAnahtar:env.PANO_ANAHTAR,yoneticiAnahtar:env.YONETICI_ANAHTAR};
  const refused=panoYetki(headers,auth);
  if(refused)return reply(refused.govde,refused.durum);
  if(!['GET','POST'].includes(request.method))return reply({ok:false,mesaj:'Yöntem desteklenmiyor.'},405);
  const url=new URL(request.url);
  if(request.method==='POST'&&headers.origin&&headers.origin!==url.origin)return reply({ok:false,mesaj:'Kaynak geçersiz.'},403);
  const rawDays=url.searchParams.get('aralik')||'30';
  if(!['1','7','30'].includes(rawDays))return reply({ok:false,mesaj:'Tarih aralığı geçersiz.'},400);
  // PANO REKLAM KIRILIM 1: kartın kendi tarihi (bas/son YYYY-AA-GG); verilirse aralik yerine bu kullanılır
  const bas=url.searchParams.get('bas'), son=url.searchParams.get('son'), gunMu=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')&&!isNaN(Date.parse(v+'T00:00:00Z'));
  if((bas||son)&&!(gunMu(bas)&&gunMu(son)&&bas<=son))return reply({ok:false,mesaj:'Tarih aralığı geçersiz.'},400);
  const canEdit=!panoYetki({'x-yonetici-anahtar':headers['x-yonetici-anahtar']||headers['x-pano-anahtar']},auth);
  const account=metaHesap(env.META_REKLAM_HESABI);
  const db=env.VERITABANI;
  if(!account||!String(env.META_JETON||'').trim())return reply({ok:true,bagli:false,mesaj:'META_JETON ve act_ biçimindeki META_REKLAM_HESABI ayarlanmalı.'});
  if(!db)return reply({ok:false,mesaj:'Veritabanı bağlantısı bulunamadı.'},503);
  try{
    if(request.method==='POST'&&url.searchParams.get('islem')==='eslesme'){
      if(!canEdit)return reply({ok:false,mesaj:'Eşleşmeyi düzenlemek için yönetici anahtarı gerekir.'},403);
      let body;
      try{const raw=await request.text();if(raw.length>1000)return reply({ok:false,mesaj:'İstek çok büyük.'},413);body=JSON.parse(raw);}catch{return reply({ok:false,mesaj:'Eşleşme verisi geçersiz.'},400);}
      if(!body||typeof body!=='object')return reply({ok:false,mesaj:'Eşleşme verisi geçersiz.'},400);
      const cur=await db.prepare('SELECT veri FROM pano_meta_onbellek WHERE hesap=? AND son_cekim>0').bind(account).first();
      const data=cur?JSON.parse(cur.veri):null;
      if(body.kaynak!==''&&!data?.kampanyalar.some(c=>c.id===body.kampanya)&&!data?.gunluk.some(c=>c.kampanya===body.kampanya))return reply({ok:false,mesaj:'Kampanya raporda bulunamadı.'},404);
      const error=await metaEslesmeYaz(db,account,body.kampanya,body.kaynak);
      if(error)return reply({ok:false,mesaj:error==='kaynak-kullanimda'?'Bu kaynak başka bir kampanyaya bağlı.':'Eşleşme geçersiz.'},error==='kaynak-kullanimda'?409:400);
      return reply({ok:true});
    }
    const cache=await metaOnbellek(db,account,()=>metaCek(env),{force:request.method==='POST'});
    if(!cache.veri)return reply({ok:true,bagli:true,mevcut:false,bekle:cache.bekle,hata:cache.hata});
    const day=new Date(Date.now()+10800000).toISOString().slice(0,10);
    const rapor=await metaRapor(db,account,cache.veri,Number(rawDays),day,bas?{lo:bas,hi:son}:null);
    return reply({ok:true,bagli:true,mevcut:true,duzenleyebilir:canEdit,rapor,eski:cache.eski,sonCekim:cache.sonCekim,bekle:cache.bekle});
  }catch{return reply({ok:false,mesaj:'Meta raporu okunamadı. D1 şemasını ve bağlantısını kontrol edin.'},503);}
}
