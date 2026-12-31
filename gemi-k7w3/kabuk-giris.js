// Google ve Apple ile giriş, kabuğun kendi penceresiyle (@capgo/capacitor-social-login). Google kendi web düğmesini uygulama içinde çalıştırmaz.
// Giriş zorunlu değildir (Onur: "isterse girsin"). Sunucuda gerekenler: kabuk/GIRIS-SUNUCU-NOTU.md
(function(){'use strict';
const B=window.KABUK;if(!B||!B.yerel)return;
const iOS=B.platform==='ios',a=(k,d)=>B.ayar.giris&&B.ayar.giris[k]||B.uz('giris.'+k,d);let kuruldu=null;
// iPhone'da Google girişi iPhone istemci kimliği ister; ayarda yoksa düğme çıkmaz. Apple girişi yalnız iPhone'dadır
const olur=s=>s==='google'?!!a('googleWeb','')&&(!iOS||!!a('googleIos','')):s==='apple'?iOS&&a('apple',true)!==false:false;
const kur=()=>kuruldu||(kuruldu=(async()=>{const g={};if(olur('google'))g.google={webClientId:a('googleWeb',''),...(iOS?{iOSClientId:a('googleIos',''),iOSServerClientId:a('googleWeb','')}:{}),mode:'online'};if(olur('apple'))g.apple={};const r=await B.cagir('SocialLogin','initialize',g,10000);if(r.yok)throw new Error('eklenti_yok')})().catch(e=>{kuruldu=null;throw e}));
// Apple belirteci bu isteğe bağlanır: Apple özeti görür, sunucu ham değeri ister. Özet alınamayan telefonda nonce'suz gider, sunucu onu da kabul eder
const onalti=u=>[...new Uint8Array(u)].map(x=>x.toString(16).padStart(2,'0')).join('');
async function tekSefer(){try{const ham=onalti(crypto.getRandomValues(new Uint8Array(16)));return{ham,ozet:onalti(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ham)))}}catch{return null}}
B.giris={olur,
 // → {jeton, ek} ya da null (vazgeçti). Hata: {kod:'giris_yok'}
 async al(s){B.olay('giris',{alt:'basladi',yer:s});try{await kur();const n=s==='apple'?await tekSefer():null,r=await B.cagir('SocialLogin','login',{provider:s,options:s==='google'?{}:{scopes:[],...(n?{nonce:n.ozet}:{})}}),x=r&&r.result||{};if(!x.idToken)throw new Error('jeton_gelmedi');return{jeton:x.idToken,ek:s==='apple'?{...(x.authorizationCode||x.accessToken&&x.accessToken.token?{kod:x.authorizationCode||x.accessToken.token}:{}),...(n?{nonce:n.ham}:{})}:{}}}
  catch(e){const m=String(e&&(e.code||'')+' '+(e.message||e));if(/cancel|1001|dismiss|abort/i.test(m)){B.olay('giris',{alt:'iptal',yer:s});return null}B.hata('giris_'+s,m.slice(0,80));throw{kod:'giris_yok'}}},
 cik(s){B.cagir('SocialLogin','logout',{provider:s},8000).catch(()=>{})}};
})();
