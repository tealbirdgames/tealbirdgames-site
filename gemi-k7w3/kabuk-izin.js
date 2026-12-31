// Açılışta Kabul ekranı, Avrupa reklam izni (Google UMP) ve iPhone takip izni (ATT). Onur, 30.12.2026: "kabul etmeden giremez".
// Kabul zorunludur. UMP ve ATT zorunlu DEĞİLDİR: hayır diyen de oynar. Sıra: Kabul → UMP (gereken ülkede) → ATT (ilk reklamdan önce ya da ikinci oturumda, bir kez).
(function(){'use strict';
const B=window.KABUK;if(!B||!B.yerel)return;
const D=window.DEPO,L=B.L,oku=k=>{try{return JSON.parse(D.getItem(k))}catch{return null}},yaz=(k,v)=>D.setItem(k,JSON.stringify(v)),el=(t,m)=>{const e=document.createElement(t);if(m!=null)e.textContent=m;return e},bekle=ms=>new Promise(r=>setTimeout(r,ms));
let R={gerekli:null,alindi:null,secenek:false,att:''},denendi=false;
B.on('depo',()=>{R={...R,...(oku('kb_izin')||{})}});
const sakla=()=>yaz('kb_izin',R);
// ---- Kabul. Metin sürümü: ayar.json "kabulSurumu", uzaktan artarsa yeniden sorulur
const surum=()=>Math.max(+B.ayar.kabulSurumu||1,+B.uz('kabulSurumu',0)||0),kabulVar=()=>((oku('kb_kabul')||{}).surum||0)>=surum();
function kabulEkrani(E){return new Promise(r=>{const n=surum(),eski=(oku('kb_kabul')||{}).surum,b0=el('p',eski?L('Koşullar güncellendi','Our terms have changed'):L('Oyuna başlamadan','Before you play')),a=el('p',L('Raidship’i oynamak için kullanım koşullarını ve gizlilik politikasını kabul etmen gerekir.','To play Raidship you need to accept the terms of use and the privacy policy.')),l=el('div'),ok=el('button',L('Kabul ediyorum','I accept'));
 b0.style.fontSize='24px';a.style.fontWeight='600';ok.className='y';ok.id='kbkabul';l.style.cssText='display:flex;flex-wrap:wrap;justify-content:center;gap:4px 18px;margin:0 0 12px';
 for(const[k,ad]of[['kosullar',L('Kullanım koşulları','Terms of use')],['gizlilik',L('Gizlilik politikası','Privacy policy')]]){const x=el('button',ad);x.id='kb'+k;x.style.cssText='background:none;border:0;box-shadow:none;min-width:0;min-height:48px;padding:6px 8px;color:#ffe27a;text-decoration:underline;text-underline-offset:4px';x.onclick=()=>B.sayfaAc(k);l.append(x)}
 const kapat=E.kutu(b0,a,l,ok);ok.onclick=()=>{ok.onclick=null;yaz('kb_kabul',{surum:n,t:Date.now()});kapat();B.huni('kabul');r()}})}
let suren=null;
B.kabul=E=>suren||(suren=(async()=>{if(!kabulVar())await kabulEkrani(E);if(!denendi&&(R.gerekli==null||R.gerekli&&R.alindi==null)){E.soyle(L('Gemi hazırlanıyor','Preparing your ship'));await umpSor(5000)}else if(!denendi)umpSor(8000)})().finally(()=>{suren=null}));
// ---- UMP. Form yalnız gereken ülkede açılır. Yanıt ne olursa olsun oyun sürer; sunucuya ulaşılamazsa ilk reklamdan önce yeniden denenir
// "alındı mı" KSEk'ten okunur (kabuğun kendi eklentisi, UMP'nin yazdığı seçime bakar). O eklenti yoksa izin alınmamış sayılır
async function rizaOku(bilgi){let e={yok:true};try{e=await B.cagir('KSEk','rizaDurum',undefined,4000)}catch{}
 if(!e.yok&&typeof e.gerekli==='boolean'){R.gerekli=e.gerekli;R.alindi=e.gerekli?e.tercihVar===false?null:!!e.alindi:null}
 else if(bilgi&&bilgi.status){if(bilgi.status==='NOT_REQUIRED'){R.gerekli=false;R.alindi=null}else if(bilgi.status!=='UNKNOWN'){R.gerekli=true;R.alindi=bilgi.status==='OBTAINED'?false:null}}
 if(bilgi&&bilgi.privacyOptionsRequirementStatus)R.secenek=bilgi.privacyOptionsRequirementStatus==='REQUIRED';sakla();B.yay('riza')}
let umpIs=null,reklamOlur=null;
function umpSor(ms){return umpIs||(umpIs=(async()=>{denendi=true;let b=null;try{b=await B.cagir('AdMob','requestConsentInfo',{},ms)}catch(e){B.hata('ump_bilgi',e&&e.message)}
 if(b&&b.yok){reklamOlur=false;return}
 // form açıkken süre sayılmaz: oyuncu okuyor olabilir. Yine de 3 dakikada bırakılır
 if(b&&b.isConsentFormAvailable&&b.status==='REQUIRED'){B.olay('izin',{alt:'ump_goruldu'});try{const f=await B.cagir('AdMob','showConsentForm',undefined,180000);b={...b,...f}}catch(e){B.hata('ump_form',e&&e.message)}}
 if(b)reklamOlur=b.canRequestAds!==false;await rizaOku(b);if(b&&R.gerekli)B.olay('izin',{alt:R.alindi?'ump_evet':'ump_hayir'})})().finally(()=>{umpIs=null}))}
// ---- ATT: yalnız iPhone, bir kez. Yanıt oyunu etkilemez
let attIs=null;
function att(){if(B.platform!=='ios')return Promise.resolve();return attIs||(attIs=(async()=>{try{let s=await B.cagir('AdMob','trackingAuthorizationStatus',undefined,4000);if(s.status==='notDetermined'){B.olay('izin',{alt:'att_soruldu'});await B.cagir('AdMob','requestTrackingAuthorization',undefined,180000);s=await B.cagir('AdMob','trackingAuthorizationStatus',undefined,4000);B.olay('izin',{alt:s.status==='authorized'?'att_evet':'att_hayir'})}if(s.status&&s.status!==R.att){R.att=s.status;sakla();B.yay('riza')}}catch(e){B.hata('att',e&&e.message)}})().finally(()=>{attIs=null}))}
// iPhone takip izni en geç ikinci oturumda, oyuncu boştayken sorulur; hiçbir zaman başka bir izinle üst üste gelmez
B.on('hazir',()=>{R.oturum=(R.oturum||0)+1;sakla();if(B.platform!=='ios'||R.att||R.oturum<2)return;const z=setInterval(()=>{const o=B.o;if(B.izin.bekliyor||B.reklamda||!o||!o.s||!o.s()||!o.bosta()||o.s().ders)return;clearInterval(z);att()},2000)});
B.izin={get bekliyor(){return!denendi||!!umpIs},get durum(){return{...R}},att,
 // takip olaylarının "izin" alanı: 1 var, 0 hayır dedi, undefined bilinmiyor ya da gerekmiyor (ülkeye sunucu bakar)
 takip:()=>R.gerekli?R.alindi==null?undefined:R.alindi?1:0:undefined,
 // Meta ve TikTok: izin gereken ülkede izin yoksa hiç başlamaz. Ülke bilinmiyorsa da başlamaz
 pazarlama:()=>R.gerekli===false||R.gerekli===true&&R.alindi===true,
 // ilk reklamdan önce: UMP (daha sorulamadıysa) sonra ATT. → reklam istenebilir mi
 async reklamOncesi(){if(reklamOlur==null||R.gerekli==null||R.gerekli&&R.alindi==null)await umpSor(6000);await att();return reklamOlur!==false},
 get secenekVar(){return!!R.secenek},
 async secenekAc(){let f;try{f=await B.cagir('AdMob','showPrivacyOptionsForm',undefined,180000)}catch(e){B.hata('ump_secenek',e&&e.message);return false}if(f.yok)return false;let b=null;try{b=await B.cagir('AdMob','requestConsentInfo',{},6000)}catch{}if(b&&!b.yok)reklamOlur=b.canRequestAds!==false;await rizaOku(b&&!b.yok?b:null);B.olay('izin',{alt:R.alindi?'ump_evet':'ump_hayir'});return true}};
})();
