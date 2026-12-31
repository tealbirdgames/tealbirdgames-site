// Ödüllü reklam: yalnız AdMob, yalnız oyuncu isteyince. Açılış reklamı ve zorla çıkan reklam YOKTUR (Onur + EKONOMI.md).
// KABUK.reklam.goster(yer) → 'odul' | 'kapandi' (yarıda kapattı) | 'yok' (reklam gelmedi) | 'sinir' (günlük sınır) | 'mesgul'. Hiçbir durumda oyun donmaz.
// Yerler ve günlük sınırlar uzaktan ayardan: reklam.gunluk {insaat, baskin, donus, tuccar}, reklam.gunlukToplam, reklam.enAzKosk, reklam.kapali [yer]
(function(){'use strict';
const B=window.KABUK;if(!B||!B.yerel)return;
const D=window.DEPO,oku=k=>{try{return JSON.parse(D.getItem(k))}catch{return null}},bekle=ms=>new Promise(r=>setTimeout(r,ms));
// Google'ın herkese açık DENEME birimleri: ayarda birim kimliği yoksa bunlar gösterilir, para kazandırmaz
const DENEME={android:'ca-app-pub-3940256099942544/5224354917',ios:'ca-app-pub-3940256099942544/1712485313'},birim=()=>{const b=String(B.uz('reklam.birim.'+B.platform,'')||'');return/^ca-app-pub-\d+\/\d+$/.test(b)?{id:b,deneme:!!B.uz('reklam.deneme',false)}:{id:DENEME[B.platform],deneme:true}};
const gun=()=>{const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()};
const S=()=>{const s=oku('kb_reklam')||{hepsi:0};if(s.gun!==gun()){s.gun=gun();s.say={};s.toplam=0}return s};
const say=yer=>{const s=S();s.say[yer]=(s.say[yer]||0)+1;s.toplam++;s.hepsi=(s.hepsi||0)+1;D.setItem('kb_reklam',JSON.stringify(s))};
const doldu=yer=>{const s=S();return(s.say[yer]||0)>=B.uz('reklam.gunluk.'+yer,0)||s.toplam>=B.uz('reklam.gunlukToplam',10)};
const acik=()=>B.uz('reklam.acik',true)!==false,reklamsiz=()=>!!(B.magaza&&B.magaza.hak('reklamsiz'));
B.reklamVar=(yer,kosk)=>acik()&&!(B.uz('reklam.kapali',[])||[]).includes(yer)&&kosk>=B.uz('reklam.enAzKosk',3)&&!doldu(yer);
let kuruldu=null,hazirT=0,hazirId='',yukIs=null,suren=false,simdi='';
const O={};let gelen=[];const olay=(ad,v)=>{gelen.push(ad);if(O[ad])O[ad](v)};
async function kur(){if(!await B.izin.reklamOncesi())return false;return kuruldu||(kuruldu=(async()=>{
  try{await B.cagir('KSEk','reklamAglari',{acik:!!B.uz('reklam.aracilik',false)},4000)}catch{}
  for(const[a,e]of[['odul','Reward'],['kapandi','Dismissed'],['gosterilemedi','FailedToShow']])B.dinle('AdMob','onRewardedVideoAd'+e,v=>olay(a,v));
  B.dinle('AdMob','onRewardedVideoAdShowed',()=>{B.olay('reklam',{alt:'odullu_basladi',yer:simdi});olay('goruldu')});
  B.dinle('AdMob','onRewardedVideoAdImpression',v=>{try{const d=+(v.valueMicros??(v.value!=null?v.value*1e6:NaN)),p=String(v.currencyCode||v.currency||'');if(d>0&&p)B.olay('reklam_gelir',{alt:'odullu',yer:simdi,miktar:Math.round(d),para:p,kesinlik:v.precision??v.precisionType??0})}catch{}});
  const r=await B.cagir('AdMob','initialize',{initializeForTesting:birim().deneme,tagForChildDirectedTreatment:false},15000);if(r.yok)throw new Error('eklenti_yok');return true})().catch(e=>{kuruldu=null;B.hata('reklam_kurulum',e&&e.message);return false}))}
// yüklenen reklam 50 dakika geçerli sayılır (AdMob 1 saatte düşürür)
const taze=()=>hazirT&&hazirId===birim().id&&Date.now()-hazirT<3e6;
function yukle(){if(taze())return Promise.resolve(true);return yukIs||(yukIs=(async()=>{const b=birim();try{const r=await B.cagir('AdMob','prepareRewardVideoAd',{adId:b.id,isTesting:b.deneme},20000);if(r.yok)return false;hazirT=Date.now();hazirId=b.id;return true}catch(e){hazirT=0;B.olay('reklam',{alt:'reklam_hata',yer:simdi||'yukleme',neden:String(e&&e.message||e).slice(0,80)});return false}})().finally(()=>{yukIs=null}))}
// gösterir. Ödül ile kapanma olaylarının sırası belli değildir: kapandıktan sonra 1,2 sn ödül beklenir
async function oynat(){gelen=[];hazirT=0;return new Promise(r=>{let bitti=0,odul=0,z=0,ilk=0;const son=v=>{if(bitti)return;bitti=1;clearTimeout(z);clearTimeout(ilk);clearTimeout(ust);for(const k in O)delete O[k];r(v)};
  const ust=setTimeout(()=>son(odul?'odul':'kapandi'),240000);ilk=setTimeout(()=>son('yok'),12000);   // 12 sn'de ekrana gelmediyse vazgeçilir
  O.goruldu=()=>clearTimeout(ilk);O.odul=()=>{odul=1;clearTimeout(ilk);if(gelen.includes('kapandi'))son('odul');else{clearTimeout(z);z=setTimeout(()=>son('odul'),20000)}};O.kapandi=()=>{clearTimeout(ilk);clearTimeout(z);if(odul)son('odul');else z=setTimeout(()=>son('kapandi'),1200)};O.gosterilemedi=()=>son('yok');
  B.cagir('AdMob','showRewardVideoAd').then(v=>{if(v.yok)son('yok');else if(!odul)O.odul()},()=>{if(!odul)son('yok')})})}
async function goster(yer){if(suren)return'mesgul';if(!acik()||doldu(yer))return'sinir';
 if(reklamsiz()){say(yer);B.olay('reklam',{alt:'reklamsiz_odul',yer});return'odul'}
 suren=true;simdi=yer;B.olay('reklam',{alt:'odullu_teklif',yer});let s='yok';
 try{if(await kur()&&await yukle()){B.reklamda=true;if(B.o)B.o.ses(false);s=await oynat();if(s==='yok'&&!gelen.includes('goruldu')&&await yukle())s=await oynat()}}catch(e){B.hata('reklam',e&&e.message)}
 finally{suren=false;if(B.reklamda){B.reklamda=false;if(B.o)B.o.ses(true)}}
 if(s==='odul')say(yer);B.olay('reklam',{alt:{odul:'odullu_tamam',kapandi:'odullu_yarim',yok:'odullu_yok'}[s],yer});if(kuruldu)bekle(1500).then(()=>{if(!suren&&!doldu(yer))yukle()});return s}
B.reklam={goster,get hepsi(){return S().hepsi||0},kalan:yer=>Math.max(0,Math.min(B.uz('reklam.gunluk.'+yer,0)-(S().say[yer]||0),B.uz('reklam.gunlukToplam',10)-S().toplam))};
})();
