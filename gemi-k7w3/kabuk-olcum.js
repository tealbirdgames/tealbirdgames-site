// Reklam ölçümü: Firebase Analytics, Meta ve TikTok. Oyun yalnız KABUK.olay bilir; bu dosya o olayları dinleyip birkaçını bu servislere çevirir.
// Meta ve TikTok, izin gereken ülkede izin yoksa HİÇ başlamaz. Ülke bilinmiyorsa da başlamaz. İzin geri alınırsa kapanır.
// Çift sayım: Meta satın almayı ve kurulumu, Firebase Android satın almasını kendisi yazar; onlara elle gönderilmez.
(function(){'use strict';
const B=window.KABUK;if(!B||!B.yerel)return;
const FA='FirebaseAnalytics',iOS=B.platform==='ios',D=window.DEPO,sus=p=>p.catch(()=>{}),acik=k=>B.uz('olcum.'+k,true)!==false;
const M={KSMeta:{d:'',q:[],kalici:0},KSTikTok:{d:'',q:[],kalici:0}};let fb='';
async function baslat(ad){const m=M[ad];if(m.d||m.kalici)return;m.d='bekliyor';try{const r=await B.cagir(ad,'baslat',{},15000);if(r.yok||r.tamam===false){m.d='';if(r.yok||/jeton-yok|kimlik-yok/.test(r.neden||''))m.kalici=1;m.q=[];return}m.d='acik';for(const o of m.q.splice(0))sus(B.cagir(ad,'olay',o))}catch{m.d=''}}
const at=(ad,o)=>{const m=M[ad];if(m.d==='acik')sus(B.cagir(ad,'olay',o));else if(!m.kalici&&m.q.length<20&&B.izin.durum.gerekli!==true)m.q.push(o)};
async function bak(){if(!B.basladi||B.izin.bekliyor)return;const i=B.izin.pazarlama(),e=B.izin.takip()!==0;
 if(acik('firebase')){const y=(e?1:0)+'_'+(i?1:0);if(fb!==y){fb=y;for(const type of['AD_STORAGE','AD_USER_DATA','AD_PERSONALIZATION'])sus(B.cagir(FA,'setConsent',{type,status:i?'GRANTED':'DENIED'}));sus(B.cagir(FA,'setConsent',{type:'ANALYTICS_STORAGE',status:e?'GRANTED':'DENIED'}));sus(B.cagir(FA,'setEnabled',{enabled:e}));sus(B.cagir('FirebaseCrashlytics','setEnabled',{enabled:e}))}}
 for(const[ad,k]of[['KSMeta','meta'],['KSTikTok','tiktok']]){if(i&&acik(k))baslat(ad);else{const m=M[ad];m.q=[];if(m.d==='acik'){m.d='';sus(B.cagir(ad,'kapat'))}}}}
B.on('hazir',()=>{bak();kaynak()});B.on('riza',bak);B.on('uzak',bak);B.on('ag',a=>{if(a)bak()});
const ga=(name,params)=>{if(fb[0]==='1')sus(B.cagir(FA,'logEvent',{name,params}))};
B.olayDinle(e=>{
 if(e.tur==='ogretici'&&e.son){ga('tutorial_complete',{});at('KSMeta',{ad:'fb_mobile_tutorial_completion'});at('KSTikTok',{ad:'CompleteTutorial'})}
 else if(e.tur==='kosk'){ga('level_up',{level:e.seviye,character:'kosk'});at('KSMeta',{ad:'fb_mobile_level_achieved',parametreler:{fb_level:String(e.seviye)}});at('KSTikTok',{ad:'AchieveLevel',icerikId:'kosk_'+e.seviye,icerikTuru:'kosk'})}
 else if(e.tur==='baskin')ga('level_end',{level_name:'baskin',success:e.sonuc==='kazandi'?1:0,yildiz:e.yildiz});
 else if(e.tur==='reklam'&&e.alt==='odullu_tamam')ga('odullu_reklam',{yer:e.yer});
 // reklam geliri: AdMob, Firebase hesabına bağlıysa ad_impression'ı kendisi yazar. Firebase'e elle göndermek uzaktan açılır (olcum.firebaseReklamGeliri)
 else if(e.tur==='reklam_gelir'){const deger=e.miktar/1e6,bicim={gecis:'interstitial',odullu_gecis:'rewarded_interstitial',acilis:'app_open',banner:'banner'}[e.alt]||'rewarded';if(B.uz('olcum.firebaseReklamGeliri',false)===true)ga('ad_impression',{ad_platform:'AdMob',ad_format:bicim,value:deger,currency:e.para});at('KSMeta',{ad:'AdImpression',deger,parametreler:{fb_currency:e.para,ad_type:bicim}});at('KSTikTok',{ad:'ImpressionLevelAdRevenue',deger,paraBirimi:e.para,icerikTuru:bicim})}});
B.on('satildi',x=>{if(x.test)return;if(iOS&&fb[0]==='1')sus(B.cagir(FA,'logTransaction',{transactionId:String(x.t.transactionId)}));if(x.fiyat&&x.para)at('KSTikTok',{ad:'Purchase',deger:x.fiyat,paraBirimi:x.para,icerikId:x.urun,icerikTuru:'product'})});
// kurulum kaynağı: bir kez. Android kurulum bağlantısı, iPhone Apple reklam jetonu (yalnız izinle)
async function kaynak(){if(D.getItem('kb_kaynak'))return;for(let i=0;i<60&&B.izin.bekliyor;i++)await new Promise(r=>setTimeout(r,1000));if(B.izin.takip()===0)return;try{if(iOS){if(!B.izin.pazarlama())return;const r=await B.cagir('KSEk','appleReklamJetonu',undefined,15000);if(!r.jeton)return;B.olay('kaynak',{appleJeton:r.jeton})}else{const r=await B.cagir('KSEk','kurulumKaynagi',undefined,15000);if(r.yok||!r.kaynak)return;B.olay('kaynak',{referrer:String(r.kaynak).slice(0,800)})}D.setItem('kb_kaynak','1')}catch{}}
})();
