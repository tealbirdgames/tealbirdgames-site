// Reklam: yalnız AdMob. Bugün açık olan tek tür oyuncunun isteyerek izlediği ödüllü reklamdır.
// Banner, geçiş, ödüllü geçiş ve açılış reklamı da pakettedir ama KAPALIDIR, uzaktan tek tek açılır (Onur, 31.12.2026): dosyanın ikinci yarısı.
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
 finally{suren=false;if(gelen.includes('goruldu'))tamSon();if(B.reklamda){B.reklamda=false;if(B.o)B.o.ses(true)}}
 if(s==='odul')say(yer);B.olay('reklam',{alt:{odul:'odullu_tamam',kapandi:'odullu_yarim',yok:'odullu_yok'}[s],yer});if(kuruldu)bekle(1500).then(()=>{if(!suren&&!doldu(yer))yukle()});return s}
B.reklam={goster,get hepsi(){return S().hepsi||0},kalan:yer=>Math.max(0,Math.min(B.uz('reklam.gunluk.'+yer,0)-(S().say[yer]||0),B.uz('reklam.gunlukToplam',10)-S().toplam))};

// ==== KAPALI GELEN TÜRLER (reklam-1, 31.12.2026): reklam.gecis, reklam.odulluGecis, reklam.acilis, reklam.banner. Ayar tablosu: kabuk/BENIOKU.md
// Bir tür ancak "acik": true VE bu telefonun birim kimliği doluysa çalışır; yoksa yükleme isteği bile atmaz. reklam.acik yalnız ödüllüyü açıp kapatır.
// Hiçbiri derste, savaşta, pencere ve satın alma açıkken, bakımda çıkmaz. Reklamsız Ödül sahibine hiç, Defter sahibine reklam.defterSahibine true değilse çıkmaz.
// Oyuncu hiçbir zaman reklam beklemez: reklam önceden yüklenir, o an hazır değilse geçilir.
// Eklenti 8.3.0 tuzakları: banner varken showBanner'ı ikinci kez çağırmak Android'de hiç yanıt vermez; isTesting iPhone'da Android deneme kimliğini kullanır, bu yüzden hep false gider.
const z_=(tur,k,d)=>B.uz('reklam.'+tur+'.'+k,d),sayi=(v,d)=>{v=+v;return Number.isFinite(v)&&v>=0?v:d},liste=v=>Array.isArray(v)?v:[];
const T={
 gecis:{ad:'gecis',yukle:'prepareInterstitial',goster:'showInterstitial',omur:3e6,ara:300,gunluk:6,kosk:4,o:['interstitialAdShowed','interstitialAdDismissed','interstitialAdFailedToShow','interstitialAdImpression'],deneme:{android:'1033173712',ios:'4411468910'}},
 odulluGecis:{ad:'odullu_gecis',yukle:'prepareRewardInterstitialAd',goster:'showRewardInterstitialAd',omur:3e6,ara:600,gunluk:3,kosk:4,o:['onRewardedInterstitialAdShowed','onRewardedInterstitialAdDismissed','onRewardedInterstitialAdFailedToShow','onRewardedInterstitialAdImpression','onRewardedInterstitialAdReward'],deneme:{android:'5354046379',ios:'6978759866'}},
 acilis:{ad:'acilis',yukle:'loadAppOpen',goster:'showAppOpen',omur:138e5,ara:3600,gunluk:2,kosk:3,o:['appOpenAdOpened','appOpenAdClosed','appOpenAdFailedToShow','appOpenAdImpression'],deneme:{android:'9257395921',ios:'5575463023'}},
 banner:{ad:'banner',kosk:4,deneme:{android:'6300978111',ios:'2934735716'}}};
for(const k in T)Object.assign(T[k],{t:0,is:false,sonra:0,dus:0,bagli:false});
// '' : bu tür kapalı
const birimi=tur=>{const b=String(z_(tur,'birim.'+B.platform,'')||'');return z_(tur,'acik',false)===true&&/^ca-app-pub-\d+\/\d+$/.test(b)?B.uz('reklam.deneme',false)===true?'ca-app-pub-3940256099942544/'+T[tur].deneme[B.platform]:b:''};
// günlük sayaç ve son tam ekran reklamın zamanı. Telefonun saati geri alınırsa bekleme baştan başlar, sonsuza uzamaz
const Z=()=>{const z=oku('kb_zorla')||{};if(z.gun!==gun()){z.gun=gun();z.say={}}if(!(z.son<=Date.now()))z.son=z.son?Date.now():0;return z},zyaz=z=>D.setItem('kb_zorla',JSON.stringify(z));
const acikVar=()=>Object.keys(T).some(birimi),tamSon=()=>{if(acikVar())zyaz({...Z(),son:Date.now()})},zsay=tur=>{const z=Z();z.say[tur]=(z.say[tur]||0)+1;z.son=Date.now();zyaz(z)};
const gemi=()=>B.o&&B.o.s&&B.o.s();
const kisiOlur=()=>{const s=gemi();return!!s&&!s.ders&&!reklamsiz()&&!(B.magaza&&B.magaza.hak('defter')&&B.uz('reklam.defterSahibine',false)!==true)};
const turOlur=tur=>!!birimi(tur)&&kisiOlur()&&B.o.K.kosk(gemi())>=sayi(z_(tur,'enAzKosk'),T[tur].kosk);
const tamOlur=tur=>{if(!turOlur(tur))return false;const z=Z();if((z.say[tur]||0)>=sayi(z_(tur,'gunluk'),T[tur].gunluk)||Object.values(z.say).reduce((a,n)=>a+n,0)>=sayi(B.uz('reklam.zorlaGunluk'),8))return false;
 return tur==='odulluGecis'?odulInci()>0:tur!=='acilis'||(z.acilis||0)>sayi(z_('acilis','ilkAcilisAtla'),5)};
const kalanAra=tur=>Z().son+sayi(z_(tur,'araSn'),T[tur].ara)*1000-Date.now();
const odulInci=()=>Math.min(50,Math.floor(sayi(z_('odulluGecis','odul.inci'),0)));
// oyuncu gemisinde boş duruyor: pencere, savaş, ders, film, düzenleme, satın alma, izin formu, bakım yok; korsan akınına da 10 saniyeden çok var
const satiyor=()=>!!(B.magaza&&B.magaza.suren),uygun=()=>{const o=B.o,s=gemi();return!!s&&!s.ders&&o.bosta()&&(!B.ekranAd||B.ekranAd()==='gemi')&&!(s.akin<=10)&&!B.bakimda&&!B.reklamda&&!suren&&!satiyor()&&!B.izin.bekliyor&&!document.hidden};
const gelir=(tur,v,yer)=>{try{const d=+v.valueMicros,p=String(v.currencyCode||'');if(d>0&&p)B.olay('reklam_gelir',{alt:T[tur].ad,yer,miktar:Math.round(d),para:p,kesinlik:v.precision??0})}catch{}};
const taze2=tur=>T[tur].t&&T[tur].id===birimi(tur)&&Date.now()-T[tur].t<T[tur].omur;
let F={},yer2='';const bagla=tur=>{const x=T[tur];if(x.bagli)return;x.bagli=true;['goruldu','kapandi','hata','gelir','odul'].forEach((n,i)=>{if(x.o[i])B.dinle('AdMob',x.o[i],v=>n==='gelir'?gelir(tur,v||{},yer2):F.tur===tur&&F[n]&&F[n](v))})};
const ertele=x=>{x.sonra=Date.now()+Math.min(9e5,6e4*2**x.dus++)};
// eklenti yüklü açılış reklamını atamıyor: 3 saat 50 dakikada bayatlayan gösterilmez, uygulama yeniden açılınca yenisi iner
async function hazirla(tur){const x=T[tur];if(x.is||taze2(tur)||Date.now()<x.sonra||tur==='acilis'&&x.t&&x.id===birimi(tur))return;x.is=true;
 try{if(!await kur()){ertele(x);return}bagla(tur);const id=birimi(tur);if(!id)return;const r=await B.cagir('AdMob',x.yukle,{adId:id,isTesting:false},30000);if(r.yok)throw new Error('eklenti_yok');x.t=Date.now();x.id=id;x.dus=0}
 catch(e){ertele(x);B.olay('reklam',{alt:'reklam_hata',bicim:x.ad,yer:'yukleme',neden:String(e&&e.message||e).slice(0,80)})}finally{x.is=false}}
// tam ekran gösterir → 'odul' | 'kapandi' | 'yok'. Kapanma haberi hiç gelmezse 4 dakikada bırakılır. KABUK.durdu: oyun reklamın arkasında ilerlemez
async function tam(tur,yer){if(suren)return'yok';const x=T[tur],id=x.id;suren=true;yer2=yer;x.t=0;x.id='';B.reklamda=true;B.durdu=true;if(B.o)B.o.ses(false);let s='yok',t0=0;
 try{s=await new Promise(r=>{let bitti=0,odul=0,z=0;const son=v=>{if(bitti)return;bitti=1;clearTimeout(z);clearTimeout(ilk);clearTimeout(ust);F={};r(v)};
  const ilk=setTimeout(()=>son('yok'),12000),ust=setTimeout(()=>son(odul?'odul':'kapandi'),240000);
  F={tur,goruldu(){clearTimeout(ilk);if(!t0){t0=performance.now();zsay(tur);B.olay('reklam',{alt:x.ad+'_gosterildi',yer})}},odul(){odul=1;if(z)son('odul')},hata:()=>son('yok'),
   // ödül haberi kapanmadan az sonra gelebilir
   kapandi(){clearTimeout(ilk);if(odul||tur!=='odulluGecis')son(odul?'odul':'kapandi');else z=setTimeout(()=>son('kapandi'),1200)}};
  B.cagir('AdMob',x.goster,{adId:id}).then(v=>{if(v.yok)son('yok')},()=>{if(!t0)son('yok')})})}
 catch(e){B.hata('reklam_'+x.ad,e&&e.message)}
 finally{suren=false;B.durdu=false;B.reklamda=false;if(B.o)B.o.ses(true)}
 if(t0){B.olay('reklam',{alt:x.ad+'_kapandi',yer,sure:Math.round(performance.now()-t0)});zyaz({...Z(),son:Date.now()})}else{ertele(x);B.olay('reklam',{alt:x.ad+'_yok',yer,neden:'gosterilemedi'})}
 return s}
// ödüllü geçişten önce AdMob'un istediği ön ekran: ödülü söyler, vazgeçme düğmesi vardır. geriSayim saniye sonra kendiliğinden başlar (0: yalnız düğmeyle)
function onEkran(yer,n){const o=B.o;return new Promise(r=>{let kal=sayi(z_('odulluGecis','geriSayim'),5),z=0,bitti=0;const son=v=>{if(bitti)return;bitti=1;clearInterval(z);if(sy.isConnected)o.kapat();r(v)};
 const sy=o.p(''),yaz=()=>{sy.textContent=kal>0?B.L(`Reklam ${Math.ceil(kal)} saniye sonra başlıyor`,`The ad starts in ${Math.ceil(kal)} seconds`):''},v=o.dug('',B.L('Vazgeç','Cancel'),()=>son('vazgecti')),e=o.dug('y',B.L('Reklamı izle','Watch the ad'),()=>son('izle'));e.id='kbogi';v.id='kbogv';
 const say=kal>0;B.yer('reklam_teklif');B.olay('reklam',{alt:'odullu_gecis_teklif',yer});o.ac(o.h1(B.L('Kısa bir reklam','A short ad')),o.p(B.L(`Sonuna kadar izle, ${n} inci kazan.`,`Watch it to the end and earn ${n} pearls.`)),sy,e,v);yaz();
 z=setInterval(()=>{if(B.bakimda||!sy.isConnected)return son('kesildi');if(!say||document.hidden)return;kal-=.25;if(kal<=0)son('izle');else yaz()},250)})}
async function dene(tur,yer){const x=T[tur];if(!tamOlur(tur)||kalanAra(tur)>0||!uygun())return false;
 if(!taze2(tur)){B.olay('reklam',{alt:x.ad+'_yok',yer,neden:'hazir_degil'});return false}
 if(tur!=='odulluGecis'){await tam(tur,yer);return true}
 const n=odulInci(),c=await onEkran(yer,n);if(c==='vazgecti'){zsay(tur);B.olay('reklam',{alt:'odullu_gecis_vazgecti',yer})}if(c!=='izle'||!taze2(tur))return true;
 const s=gemi(),r=await tam(tur,yer),o=B.o;if(r==='odul'&&gemi()===s&&o.mod()==='ev'){if(B.nedenYaz)B.nedenYaz('reklam_odullu_gecis');o.K.inciKoy(s,'reklam',n,B.saat.gun());o.zorKaydet();o.goster();o.haber(B.L(`Hediyen geldi: ${n} inci`,`Your gift: ${n} pearls`))}else if(r==='kapandi')o.haber(B.L('Reklam yarıda kaldı, ödül verilmedi','Ad closed early, no reward'));return true}
// ---- ne zaman: oyuncu bu ekranlardan gemisine dönünce. Uzaktan "yerler" listesi hangilerinin sayılacağını söyler
const DON={savas_sonucu:'savas_sonu',akin_sonucu:'akin_sonu',tekrar_sonucu:'gezi_donus',gemi_gez:'gezi_donus',kayip_harita:'limana_donus',acik_deniz:'limana_donus',kesif:'limana_donus'};
let ekr='',an=null,soguk=0,arkaT=0,mesgul=false;const yerVar=(tur,y)=>liste(z_(tur,'yerler',[])).includes(y);
async function tik(){if(!B.o||!B.ekranAd||!gemi())return;bannerBak();if(mesgul||!acikVar())return;
 const e=B.ekranAd();if(e!==ekr){const y=e==='gemi'&&DON[ekr];an=y?{y,t:Date.now()}:null;ekr=e}
 if(an&&Date.now()-an.t>5000)an=null;   // araya başka iş girdiyse o an geçmiştir
 if(!uygun())return;mesgul=true;
 try{if(an&&Date.now()-an.t>500){const y=an.y;an=null;for(const tur of['odulluGecis','gecis'])if(yerVar(tur,y)&&await dene(tur,y))break}
  else if(soguk&&taze2('acilis')){soguk=0;await dene('acilis','soguk')}
  else if(!an)for(const tur of['gecis','odulluGecis','acilis'])if(tamOlur(tur)&&kalanAra(tur)<12e4&&(tur==='acilis'||liste(z_(tur,'yerler',[])).length))hazirla(tur);
  if(soguk&&Date.now()>soguk)soguk=0}
 catch(e){B.hata('reklam_zorla',e&&e.message)}finally{mesgul=false}}
B.on('hazir',()=>{if(birimi('acilis')){const z=Z();z.acilis=(z.acilis||0)+1;zyaz(z);if(z_('acilis','soguk',false)===true)soguk=Date.now()+8000}setInterval(tik,300)});
// açılış reklamı: gemisinde boştayken çıkıp arkaplanSn'den uzun kalan oyuncu dönünce. Reklam, satın alma ya da paylaşma penceresinden dönüş sayılmaz
B.on('on',a=>{if(!a){arkaT=birimi('acilis')&&uygunArka()?Date.now():0;return}const t=arkaT;arkaT=0;if(t&&Date.now()-t>=sayi(z_('acilis','arkaplanSn'),60)*1000)setTimeout(()=>dene('acilis','donus'),500)});
const uygunArka=()=>{const o=B.o,s=gemi();return!!s&&!s.ders&&o.bosta()&&!B.bakimda&&!B.reklamda&&!suren&&!satiyor()&&!B.izin.bekliyor};
// ---- banner: altta, telefonun güvenli alanının üstünde. Oyun alanı o kadar kısalır (KABUK.altPay → EKRAN), düğmeler bannerin altında kalmaz
// bn: '' yok, 'yol' yükleniyor, 'var'. Savaş, ders, mağaza ve açılış ekranlarında uzaktan istense de çıkmaz
const YASAK=['saldir','savun','tekrar','magaza','bakim','film','giris','kesif','baslangic','reklam_teklif','bildirim_sor','isim_sor','cikis','duzenle'];
let bn='',bg=false,bh=0,bT=0,bS=0,bBagli=false;const isaret=v=>{try{v?sessionStorage.setItem('kb_bnr','1'):sessionStorage.removeItem('kb_bnr')}catch{}},bcag=(y,v)=>B.cagir('AdMob',y,v,8000).catch(()=>{});
const pay=()=>{const v=bn==='var'&&bh&&B.o&&B.o.mod()==='ev'?Math.ceil(bh/(window.TABLET||1))+sayi(z_('banner','bosluk'),8):0;if(v===(B.altPay||0))return;B.altPay=v;document.documentElement.style.setProperty('--pay',v+'px');dispatchEvent(new Event('resize'))};
const bGizli=()=>{if(bg&&bS&&performance.now()-bS>5000)B.olay('reklam',{alt:'banner_kapandi',yer:ekr||'gemi',sure:Math.round(performance.now()-bS)});bg=false;bS=0},bGor=()=>{bg=true;bS=performance.now()};
const bSil=()=>{bGizli();bn='';bh=0;isaret(0);bcag('removeBanner')};
const bIster=()=>{const e=B.ekranAd();return turOlur('banner')&&!YASAK.includes(e)&&liste(z_('banner','ekranlar',['gemi'])).includes(e)&&B.o.mod()==='ev'&&!B.bakimda&&!B.reklamda&&!satiyor()&&!B.izin.bekliyor};
function bBagla(){if(bBagli)return;bBagli=true;const x=T.banner;
 B.dinle('AdMob','bannerAdSizeChanged',v=>{const h=+(v&&v.height)||0;if(h&&bn){bh=h;pay()}});
 B.dinle('AdMob','bannerAdLoaded',()=>{if(!bn){bcag('removeBanner');return}if(bn==='yol'){bn='var';x.dus=0;bGor();if(!bIster()){bGizli();bcag('hideBanner')}pay()}});
 B.dinle('AdMob','bannerAdFailedToLoad',v=>{if(!bn)return;bGizli();bn='';bh=0;isaret(0);ertele(x);pay();B.olay('reklam',{alt:'banner_yok',yer:ekr||'gemi',neden:String(v&&v.message||'').slice(0,80)})});
 B.dinle('AdMob','bannerAdImpression',()=>B.olay('reklam',{alt:'banner_gosterim',yer:ekr||'gemi'}));B.dinle('AdMob','bannerAdPaid',v=>gelir('banner',v||{},ekr||'gemi'))}
async function bAc(){const x=T.banner;x.is=true;try{if(!await kur()){ertele(x);return}const id=birimi('banner');if(!id||!bIster())return;bBagla();bn='yol';bT=Date.now();isaret(1);const r=await B.cagir('AdMob','showBanner',{adId:id,adSize:'ADAPTIVE_BANNER',position:'BOTTOM_CENTER',margin:0,isTesting:false},15000);if(r.yok)throw new Error('eklenti_yok')}
 catch(e){if(bn==='yol'){bSil();ertele(x);B.olay('reklam',{alt:'banner_yok',yer:ekr||'gemi',neden:String(e&&e.message||e).slice(0,80)})}}finally{x.is=false}}
function bannerBak(){if(bn&&!turOlur('banner')){bSil();pay();return}if(!bn&&!birimi('banner'))return;const i=bIster();
 if(bn==='var'){if(i&&!bg){bGor();bcag('resumeBanner')}else if(!i&&bg){bGizli();bcag('hideBanner')}pay()}
 else if(bn==='yol'){if(Date.now()-bT>6e4){bSil();ertele(T.banner)}}
 else if(i&&!T.banner.is&&Date.now()>=T.banner.sonra&&uygun())bAc()}
// sayfa yenilenince (dil, yeni paket) banner telefonda asılı kalır: önce kaldırılır
try{if(sessionStorage.getItem('kb_bnr')){isaret(0);bcag('removeBanner')}}catch{}
})();
