// Bildirim ve puan isteme. İzin ilk açılışta DEĞİL, ilk baskından sonra ve önce oyunun kendi penceresiyle sorulur. Puan yalnız mutlu anda, en çok 3 kez.
(function(){'use strict';
const B=window.KABUK;if(!B||!B.yerel)return;
const D=window.DEPO,L=B.L,oku=k=>{try{return JSON.parse(D.getItem(k))}catch{return null}},LN='LocalNotifications',FM='FirebaseMessaging',NO=[7101,7102];
// Z: {soruldu:zaman, izin:0|1, acik:0|1, jeton, puan:[zaman]}
let Z={},istek='',pen=false;B.on('depo',()=>{Z=oku('kb_bildirim')||{}});
const sakla=()=>{D.setItem('kb_bildirim',JSON.stringify(Z));B.yay('bildirim')};
async function izinVer(){let v=false;try{const r=await B.cagir(LN,'requestPermissions',undefined,120000);v=r.display==='granted'}catch{}if(!v)try{const r=await B.cagir(FM,'requestPermissions',undefined,120000);v=r.receive==='granted'}catch{}Z.izin=v?1:0;Z.acik=v?1:0;sakla();B.olay('bildirim',{alt:v?'izin_var':'izin_yok'});if(v){B.cagir(LN,'createChannel',{id:'gemi',name:L('Gemi haberleri','Ship news'),importance:3}).catch(()=>{});jetonAl()}return v}
// uzaktan bildirim jetonu telefonda saklanır. Takip sunucusu jetonu bilerek kabul etmiyor (sözleşme bölüm 6): ayrı uç açılınca KABUK.bildirim.jeton oradan yollanır
async function jetonAl(){if(!Z.acik)return;try{const r=await B.cagir(FM,'getToken',undefined,15000);if(r.token&&r.token!==Z.jeton){Z.jeton=r.token;sakla();B.olay('bildirim',{alt:'jeton_var'})}}catch{}}
// önce oyunun kendi penceresi: "hayır" diyene telefonun sorusu hiç çıkmaz, Ayarlar'dan açabilir
function sor(){const o=B.o;pen=true;Z.soruldu=Date.now();sakla();B.olay('bildirim',{alt:'soruldu'});o.ac(o.h1(L('Haber verelim mi?','Want a heads-up?')),o.p(L('İnşaatın bitince ve kalkanın düşmeden önce haber veririz. İstediğin zaman Ayarlar’dan kapatırsın.','We’ll tell you when a build is done and before your shield drops. Turn it off any time in Settings.')),
 Object.assign(o.dug('y',L('Haber ver','Yes, tell me'),()=>{pen=false;o.kapat();izinVer()}),{id:'kbbil'}),o.dug('',L('Sonra','Later'),()=>{pen=false;o.kapat();B.olay('bildirim',{alt:'sonra'})}))}
// ---- puan: üç yıldızlı baskın ya da köşk seviyesi. Mağaza pencereyi göstermeyebilir, oyun bunu bilemez
async function puan(){const l=Z.puan||[],s=B.o.s(),g=864e5*B.uz('puan.araGun',20);if(l.length>=B.uz('puan.enCok',3)||l.length&&Date.now()-l[l.length-1]<g||B.o.K.kosk(s)<B.uz('puan.enAzKosk',3))return;let r={yok:true};try{r=await B.cagir('KSEk','puanIste',undefined,8000)}catch{}
 // o eklenti yoksa kabuğa sonradan eklenebilecek değerlendirme eklentisi denenir
 if(r.yok)try{r=await B.cagir('InAppReview','requestReview',undefined,8000)}catch{}if(r.yok)return;Z.puan=[...l,Date.now()];sakla();B.olay('puan',{alt:'istendi',no:Z.puan.length})}
B.on('mutlu',()=>{istek=istek||'puan'});B.on('baskinBitti',()=>{if(!Z.soruldu)istek='bildirim'});
const bosta=()=>B.o&&B.o.bosta&&B.o.s()&&B.o.bosta()&&!B.o.s().ders&&!B.reklamda&&!document.hidden;
B.on('hazir',()=>{let n=0;setInterval(()=>{if(!istek||pen){n=0;return}if(!bosta()){n=0;return}if(++n<3)return;n=0;const i=istek;istek='';if(i==='bildirim'){if(B.uz('bildirim.sor',true)!==false)sor()}else puan()},1000);jetonAl();B.dinle(FM,'tokenReceived',()=>jetonAl());
 B.dinle(FM,'notificationActionPerformed',()=>B.olay('bildirim',{alt:'dokundu',yer:'uzak'}));B.dinle(LN,'localNotificationActionPerformed',e=>B.olay('bildirim',{alt:'dokundu',yer:e&&e.notification&&e.notification.id===NO[1]?'kalkan':'insaat'}));iptal()});
// ---- yerel bildirim: oyun kapanınca kurulur, açılınca silinir
const iptal=()=>{B.cagir(LN,'cancel',{notifications:NO.map(id=>({id}))}).catch(()=>{})};
function planla(){const o=B.o,s=o&&o.s&&o.s();if(!Z.acik||!s||s.ders)return;const t=Date.now(),l=[],ek=(no,sn,b,y)=>l.push({id:no,title:b,body:y,channelId:'gemi',schedule:{at:new Date(t+sn*1000),allowWhileIdle:true}});
 // oyun kapalıyken gemi en çok 8 saat ilerler (mantik.js yokken): daha uzun iş için "bitti" denmez
 const k=s.isler.map(i=>i.kal).filter(x=>x>120&&x<=8*3600);if(k.length)ek(NO[0],Math.max(...k),L('Ustaların işi bitirdi','Your builders are done'),L('Gemin hazır, sıradaki işi ver!','Your ship is ready for the next job!'));
 if(s.zirh>5400)ek(NO[1],s.zirh-1800,L('Kalkanın düşüyor','Your shield is dropping'),L('30 dakika sonra korsanlar saldırabilir.','Pirates can attack in 30 minutes.'));
 if(l.length)B.cagir(LN,'schedule',{notifications:l}).catch(()=>{})}
B.on('on',a=>{if(!B.basladi)return;if(a)iptal();else planla()});
B.bildirim={get acik(){return!!Z.acik},get jeton(){return Z.jeton||''},async ayarla(v){if(!v){Z.acik=0;sakla();iptal();B.olay('bildirim',{alt:'kapatti'});return true}Z.soruldu=Z.soruldu||Date.now();return izinVer()}};
})();
