import {panoYetki} from '../lib/pano.mjs';
import {PLAY_FIELDS,playOptions,playReport} from '../lib/gelir_play.mjs';

const reply=(body,status=200)=>Response.json(body,{status,headers:{
  'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',Vary:'x-pano-anahtar, x-yonetici-anahtar'
}});

export async function onRequest({request,env}){
  const headers=Object.fromEntries(request.headers);
  const auth=panoYetki(headers,{panoAnahtar:env.PANO_ANAHTAR,yoneticiAnahtar:env.YONETICI_ANAHTAR});
  if(auth)return reply(auth.govde,auth.durum);
  if(!['GET','POST'].includes(request.method))return reply({ok:false,mesaj:'Yöntem desteklenmiyor.'},405);
  const url=new URL(request.url);
  if(request.method==='POST'&&headers.origin&&headers.origin!==url.origin)return reply({ok:false,mesaj:'Kaynak geçersiz.'},403);
  const section=url.searchParams.get('bolum')||'ozet', span=url.searchParams.get('aralik')||'30';
  if(!['ozet','gelir','sistem'].includes(section)||!['1','7','30'].includes(span))return reply({ok:false,mesaj:'Bölüm veya dönem geçersiz.'},400);
  const missing=PLAY_FIELDS.filter(key=>!String(env[key]??'').trim());
  if(missing.length)return reply({ok:true,bagli:false,mesaj:'Eksik ayarlar '+missing.join(', ')});
  try{playOptions(env);}catch{return reply({ok:true,bagli:false,mesaj:'Play rapor kovası veya paket adı geçersiz.'});}
  if(!env.VERITABANI)return reply({ok:false,mesaj:'Veritabanı bağlantısı bulunamadı.'},503);
  try{
    const rapor=await playReport(env.VERITABANI,env,{section,days:Number(span),force:request.method==='POST'});
    return reply({ok:true,bagli:true,rapor});
  }catch{return reply({ok:false,mesaj:'Play raporu okunamadı. D1 şemasını ve bağlantısını kontrol edin.'},503);}
}
