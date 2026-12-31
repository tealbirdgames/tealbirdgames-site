// Bildirim ve puan isteme. İzin ilk açılışta DEĞİL, ilk baskından sonra ve önce oyunun kendi penceresiyle sorulur. Puan yalnız mutlu anda, en çok 3 kez.
(function(){'use strict';
const B=window.KABUK;if(!B||!B.yerel)return;
const D=window.DEPO,L=B.L,oku=k=>{try{return JSON.parse(D.getItem(k))}catch{return null}},LN='LocalNotifications',FM='FirebaseMessaging',NO=[7101,7102];
// Z: {soruldu:zaman, izin:0|1, acik:0|1, jeton, puan:[zaman]}
let Z={},istek='',pen=false;B.on('depo',()=>{Z=oku('kb_bildirim')||{}});
const sakla=()=>{D.setItem('kb_bildirim',JSON.stringify(Z));B.yay('bildirim')};
async function izinVer(){let v=false;try{const r=await B.cagir(LN,'requestPermissions',undefined,120000);v=r.display==='granted'}catch{}if(!v)try{const r=await B.cagir(FM,'requestPermissions',undefined,120000);v=r.receive==='granted'}catch{}Z.izin=v?1:0;Z.acik=v?1:0;telIzin=true;bek=0;sakla();B.olay('bildirim',{alt:v?'izin_var':'izin_yok'});if(v){B.cagir(LN,'createChannel',{id:'gemi',name:L('Gemi haberleri','Ship news'),importance:3}).catch(()=>{});jetonAl()}return v}
// uzaktan bildirim jetonu (telefonun bildirim adresi). Olaylara konmaz, yalnız bildirim adresi uçlarına gider (aşağıda)
async function jetonAl(){if(!Z.acik)return;try{const r=await B.cagir(FM,'getToken',undefined,15000);if(r.token&&r.token!==Z.jeton){Z.jeton=r.token;sakla();B.olay('bildirim',{alt:'jeton_var'})}}catch{}adresYolla()}
// ---- BİLDİRİM ADRESİ (oneri-1, guvenlik-1, 31.12.2026)
// Yazma: oyun sunucusuna 'bildirimadres' {u,anahtar,platform,dil,jeton}. Oyuncu numarası gitmez, sunucu onu kimlikten bilir ve panoya iletir (sunucu/_gemi/bildir.mjs).
// Silme: doğrudan panoya POST …/bildirim-adres {u,anahtar,jeton:'',…}. u ve anahtar yeter; hesap silindikten sonra da çalışır.
// Z.adres: sunucunun bildiği son hâl. Jeton, oyuncu, dil ya da numara değişince yeniden gider; bildirim kapanınca (oyunda ya da telefonun ayarında) boş jeton gider
let telIzin=true,yolda=false,yine=false,bek=0,kac=0;
const kendi=()=>{const T=B.takip,k=T&&T.kim,o=oku('kale_kimlik');return k?{...k,platform:B.platform,oyuncu_no:o&&o.id?String(o.id):'',dil:DIL.kod,jeton:Z.acik&&telIzin?Z.jeton||'':''}:null},ayni=(a,b)=>!!a&&!!b&&['u','oyuncu_no','dil','jeton'].every(k=>a[k]===b[k]);
async function adresYolla(){if(yolda){yine=true;return}const T=B.takip,g=kendi();if(!T||!T.uc()||!g||Date.now()<bek)return;const e=Z.adres;let y=g;
 if(!g.oyuncu_no||!g.jeton){if(!e||!e.jeton)return;y={...e,anahtar:e.u===g.u?g.anahtar:e.anahtar,jeton:''}}else if(ayni(e,g))return;
 const N=y.jeton?B.o&&B.o.AG&&B.o.AG():null;if(y.jeton&&!N)return;
 yolda=true;const r=y.jeton?await N.cagir('bildirimadres',{u:y.u,anahtar:y.anahtar,platform:y.platform,dil:y.dil,jeton:y.jeton}).then(()=>({d:200}),e=>({d:e&&e.kod==='gecersiz'?400:0})):await T.post('bildirim-adres',y,10000);yolda=false;
 if(r.d>=200&&r.d<300){kac=0;bek=0;if(y.jeton)Z.adres=y;else delete Z.adres;D.setItem('kb_bildirim',JSON.stringify(Z));if(yine||!y.jeton&&g.jeton){yine=false;adresYolla()}}
 else{yine=false;bek=Date.now()+(r.d&&r.d!==429&&r.d<500?216e5:Math.min(18e5,3e4*2**kac++));if(r.d>=400&&r.d<500&&r.d!==429)B.hata('takip_adres',r.d)}}
// hesap silinirken: silinecek adresin gövdesi. Takip kuyruğu yollar, internet yoksa sonraki açılışta yeniden dener
function birak(){const e=Z.adres;delete Z.adres;D.setItem('kb_bildirim',JSON.stringify(Z));return e&&e.jeton?{...e,jeton:''}:null}
async function telBak(){if(Z.acik)try{const r=await B.cagir(FM,'checkPermissions',undefined,8000);if(r.receive)telIzin=r.receive==='granted'}catch{}adresYolla()}
// önce oyunun kendi penceresi: "hayır" diyene telefonun sorusu hiç çıkmaz, Ayarlar'dan açabilir
function sor(){const o=B.o;pen=true;B.yer('bildirim_sor');Z.soruldu=Date.now();sakla();B.olay('bildirim',{alt:'soruldu'});o.ac(o.h1(L('Haber verelim mi?','Want a heads-up?')),o.p(L('İnşaatın bitince, kalkanın düşmeden önce ve gemine saldırılınca haber veririz. İstediğin zaman Ayarlar’dan kapatırsın.','We’ll tell you when a build is done, before your shield drops and when your ship is raided. Turn it off any time in Settings.')),
 Object.assign(o.dug('y',L('Haber ver','Yes, tell me'),()=>{pen=false;o.kapat();izinVer()}),{id:'kbbil'}),o.dug('',L('Sonra','Later'),()=>{pen=false;o.kapat();B.olay('bildirim',{alt:'sonra'})}))}
// ---- puan: üç yıldızlı baskın ya da köşk seviyesi. Mağaza pencereyi göstermeyebilir, oyun bunu bilemez
async function puan(){const l=Z.puan||[],s=B.o.s(),g=864e5*B.uz('puan.araGun',20);if(l.length>=B.uz('puan.enCok',3)||l.length&&Date.now()-l[l.length-1]<g||B.o.K.kosk(s)<B.uz('puan.enAzKosk',3))return;let r={yok:true};try{r=await B.cagir('KSEk','puanIste',undefined,8000)}catch{}
 // o eklenti yoksa kabuğa sonradan eklenebilecek değerlendirme eklentisi denenir
 if(r.yok)try{r=await B.cagir('InAppReview','requestReview',undefined,8000)}catch{}if(r.yok)return;Z.puan=[...l,Date.now()];sakla();B.olay('puan',{alt:'istendi',no:Z.puan.length})}
B.on('mutlu',()=>{istek=istek||'puan'});B.on('baskinBitti',()=>{if(!Z.soruldu)istek='bildirim'});
const bosta=()=>B.o&&B.o.bosta&&B.o.s()&&B.o.bosta()&&!B.o.s().ders&&!B.reklamda&&!document.hidden;
B.on('hazir',()=>{let n=0;setInterval(()=>{if(!istek||pen){n=0;return}if(!bosta()){n=0;return}if(++n<3)return;n=0;const i=istek;istek='';if(i==='bildirim'){if(B.uz('bildirim.sor',true)!==false)sor()}else puan()},1000);jetonAl();telBak();setInterval(()=>{if(!document.hidden)adresYolla()},15000);B.dinle(FM,'tokenReceived',()=>jetonAl());
 B.dinle(FM,'notificationActionPerformed',()=>B.olay('bildirim',{alt:'dokundu',yer:'uzak'}));B.dinle(LN,'localNotificationActionPerformed',e=>B.olay('bildirim',{alt:'dokundu',yer:e&&e.notification&&e.notification.id===NO[1]?'kalkan':'insaat'}));iptal()});
// ---- yerel bildirim: oyun kapanınca kurulur, açılınca silinir
const iptal=()=>{B.cagir(LN,'cancel',{notifications:NO.map(id=>({id}))}).catch(()=>{})};
function planla(){const o=B.o,s=o&&o.s&&o.s();if(!Z.acik||!s||s.ders)return;const t=Date.now(),l=[],ek=(no,sn,b,y)=>l.push({id:no,title:b,body:y,channelId:'gemi',schedule:{at:new Date(t+sn*1000),allowWhileIdle:true}});
 // oyun kapalıyken gemi en çok 8 saat ilerler (mantik.js yokken): daha uzun iş için "bitti" denmez
 const k=s.isler.map(i=>i.kal).filter(x=>x>120&&x<=8*3600);if(k.length)ek(NO[0],Math.max(...k),L('Ustaların işi bitirdi','Your builders are done'),L('Gemin hazır, sıradaki işi ver!','Your ship is ready for the next job!'));
 if(s.zirh>5400)ek(NO[1],s.zirh-1800,L('Kalkanın düşüyor','Your shield is dropping'),L('30 dakika sonra korsanlar saldırabilir.','Pirates can attack in 30 minutes.'));
 if(l.length)B.cagir(LN,'schedule',{notifications:l}).catch(()=>{})}
B.on('on',a=>{if(!B.basladi)return;if(a){iptal();telBak()}else planla()});B.on('ag',a=>{if(a){bek=0;adresYolla()}});
B.bildirim={get acik(){return!!Z.acik},get jeton(){return Z.jeton||''},birak,async ayarla(v){if(!v){Z.acik=0;sakla();iptal();bek=0;adresYolla();B.olay('bildirim',{alt:'kapatti'});return true}Z.soruldu=Z.soruldu||Date.now();return izinVer()}};
})();
