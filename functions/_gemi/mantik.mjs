// kaynak/mantik.js dosyasından kendiliğinden yapılır, elle değiştirme
const module={exports:{}};
// Yüzen Kale: kurallar ve sayılar. Ekrandan bağımsız (node bot.js ile oynanır). Koordinatlar gemi resminin pikselleri (1456x820), güvertenin ortası (743,400).
(function(K){
// ---- savaş her telefonda ve sunucuda birebir aynı sonucu versin (sunucu baskını baştan oynatıp denetler, 30.12.2026):
// sin, cos, us ve kök yalnız dört işlem ve kökle hesaplanır (bunlar her cihazda aynı), rastgele sayı savaşın tohumundan gelir, adım sabittir
const JM=globalThis.Math,LN2=.6931471805599453,PI2=6.283185307179586;let RS=JM.random;
const lnD=x=>{let k=0;while(x>1.5){x/=2;k++}while(x<.75){x*=2;k--}const z=(x-1)/(x+1),q=z*z;let t=z,s=0;for(let i=1;i<40;i+=2){s+=t/i;t*=q}return 2*s+k*LN2},expD=x=>{const k=JM.round(x/LN2),r=x-k*LN2;let t=1,s=1;for(let i=1;i<22;i++){t*=r/i;s+=t}for(let i=0;i<k;i++)s*=2;for(let i=0;i>k;i--)s/=2;return s};
const powD=(a,b)=>{if(b===JM.round(b)&&b>-400&&b<400){let n=JM.abs(b),r=1,q=a;while(n>0){if(n%2)r*=q;q*=q;n=JM.floor(n/2)}return b<0?1/r:r}return a<=0?0:expD(b*lnD(a))};
const sinD=x=>{x-=JM.floor(x/PI2+.5)*PI2;const q=x*x;let t=x,s=x;for(let i=2;i<26;i+=2){t*=-q/(i*(i+1));s+=t}return s};
const Math={floor:JM.floor,ceil:JM.ceil,round:JM.round,abs:JM.abs,min:JM.min,max:JM.max,sqrt:JM.sqrt,hypot:(x,y)=>JM.sqrt(x*x+y*y),pow:powD,sin:sinD,cos:x=>sinD(x+PI2/4),random:()=>RS()};
const tohumla=t=>{let a=t|0;return()=>{a=(a+0x6D2B79F5)|0;let q=JM.imul(a^a>>>15,1|a);q=q+JM.imul(q^q>>>7,61|q)^q;return((q^q>>>14)>>>0)/4294967296}},rastla=(r,f)=>{const e=RS;RS=r;try{return f()}finally{RS=e}};
const kis=(x,a,b)=>Math.max(a,Math.min(b,x)),uz=(a,b)=>Math.hypot(a.x-b.x,(a.y-b.y)*1.5);
// ---- kare ızgara: güverte küçük karelere bölünür, her şey karelere oturur. (a,b) kare koordinatı, köşkün ortası (0,0)
const HC=24,HX=743,HY=392,BOY={kosk:4,canavar:5,top:2,havan:2,zipkin:2,tfici:1,tkatran:1,tag:1,enkaz:2},boy=t=>BOY[t]||3;
const kare=(x,y)=>{const u=(x-HX)/HC,v=2*(y-HY)/HC;return[(u-v)/2,(u+v)/2]},dunyaN=(a,b)=>[HX+HC*(a+b),HY+HC/2*(b-a)];
const yasla=(x,y,T)=>{const[a,b]=kare(x,y),o=boy(T)%2/2;return dunyaN(Math.round(a-o)+o,Math.round(b-o)+o)};
const RES={k:1,x:743,y:400,w:1456,h:820},KENAR=[[240,480],[314,422],[318,322],[413,254],[628,147],[763,124],[993,157],[1178,260],[1210,377],[1038,484],[868,590],[673,664],[468,672]];
// Güverte köy alanı gibidir: gemi her köşk seviyesinde büyür, binalar yerinde kalır, kenarlarda yeni yer açılır. Resim 3 ve 8'de değişir.
const EN=13,KENAR0=KENAR.map(p=>[...p]),asama=k=>k<3?1:k<8?2:k<11?3:4,BUY=1.5,olc=k=>BUY*(.68+.052*(k-1)),duvarSay=k=>k<7?13:26;
function kenar(o,n){const L=KENAR0.map(([x,y])=>[743+(x-743)*o,400+(y-400)*o]);return n>13?L.flatMap((a,i)=>{const b=L[(i+1)%13];return[a,[(a[0]+b[0])/2,(a[1]+b[1])/2]]}):L}
function olcekle(o,n){KENAR.length=0;KENAR.push(...kenar(o,n||13))}
// g: altın, k: kereste
const TIP={
 kosk:{hp:900},
 dokum:{hp:260,f:[[0,0],[0,40]],u:'altin',h:44},
 bicki:{hp:260,f:[[0,0],[40,0]],u:'kereste',h:44},
 kisla:{hp:320,f:[[0,0],[0,70]]},
 depo:{hp:380,f:[[0,0],[30,60]]},
 top:{hp:340,f:[[0,0],[80,30]],atis:{d:17,ara:.95,r:270}},
 havan:{hp:300,f:[[0,0],[150,90]],atis:{d:23,ara:2.7,r:380,min:80,alan:66}},
 zipkin:{hp:310,f:[[0,0],[210,190]],atis:{d:66,ara:1.9,r:330,hava:1.5,iri:1.65}},
 arastirma:{hp:300,f:[[0,0],[260,200]]},
 revir:{hp:300,f:[[0,0],[700,600]]},
 klan:{hp:420,f:[[0,0],[160,160]]},
 simya:{hp:300,f:[[0,0],[620,520]]},
 // klanca vurulan deniz canavarı: ele geçirilmiş bir geminin güvertesinden çıkar, köşkün yerinde durur
 canavar:{hp:19000,atis:{d:52,ara:1.7,r:300,alan:62,hava:.8}},
 // tuzaklar: savaşta hedef olmaz, üstüne basılınca bir kez çalışır, savaş bitince kendiliğinden kurulur
 tfici:{hp:1,f:[[0,0],[60,40]],tuzak:{alan:95,d:75}},
 tkatran:{hp:1,f:[[0,0],[190,160]],tuzak:{alan:115,yavas:4.5}},
 tag:{hp:1,f:[[0,0],[300,260]],tuzak:{alan:85,tut:3}}};
// kaptan: baskında bir kez iner, akında gemiyi korur. Düşerse dinlenir.
// denge ayarı: rakip geminin silah gücü, köşk seviyesine göre (node denge.js ile ölçülür)
const AYAR={guc:[1,1,1,.78,.82,.98,.86,1,1.12,1.12,1.28,1.25,1.25,1.12]};
const KAPTAN={ac:4,en:10,yer:0,hp:520,d:44,ara:.8,r:54,v:78};
// hangi köşkte kaçıncısı kurulur
const ADET={kosk:[1],dokum:[1,4,8],bicki:[1,5,9],kisla:[1],arastirma:[3],klan:[3],simya:[5],revir:[6],depo:[2,7,12],top:[1,3,5,7,9,11,13],havan:[2,6,10,13],zipkin:[3,6,11,13],tfici:[3,5,8,11],tkatran:[6,10],tag:[7,12]},DUVAR_AC=2;
// ---- gerçek ekonomi (31.12.2026, EKONOMI.md ve ekonomi.js'ten; Cem onayladı). Süreler sn, üretim ocak başına saatte. Denemesi: node oyuncu.js
const KOSK_S=[0,0,60,600,3600,14400,36000,72000,129600,216000,345600,475200,604800,777600],URET=[0,60,90,135,200,300,440,640,930,1350,1900,2650,3600,4800],DEPO_SAAT=10,HEDEF=[0,.04,.1,.45,1.1,2.1,3.6,6,9.5,14,19,25,32,42],GAN_PAY=.32,TAM_BASKIN=5,FAZLA_PAY=.35,MALIYET=.8;
// iş türü: [süresi köşkün kaçta kaçı, masraf ağırlığı, altın payı]
const ISTUR={kosk:[1,6,.5],dokum:[.48,1.2,0],bicki:[.48,1.2,1],kisla:[.96,2.6,.2],arastirma:[.88,2.2,.6],klan:[.48,1.2,.5],simya:[.8,1.8,.7],revir:[.72,1.6,.4],depo:[.4,1.1,.5],top:[.672,1.7,.75],havan:[.8,2.1,.7],zipkin:[.88,2.3,.6],tfici:[.19,.5,.7],tkatran:[.22,.6,.5],tag:[.26,.7,.5],kaptan:[.8,2.4,.6],asker:[.96,1.9,1]};
const isSn=(t,L)=>t==='kosk'?KOSK_S[L]:Math.max(5,Math.round(KOSK_S[L]*ISTUR[t][0]/60)*60||20),adetK=(t,k)=>ADET[t].filter(a=>a<=k).length,gunUret=k=>24*URET[k]*(adetK('dokum',k)+adetK('bicki',k)),ganBaz=k=>gunUret(k)*GAN_PAY/2;   // ganBaz: tam yağmalanan geminin altını (kerestesi de o kadar)
const agirK=k=>{let w=k<13?6:0;for(const t in ADET)if(t!=='kosk'){const n=adetK(t,k);w+=ISTUR[t][1]*(n+.35*(n-adetK(t,k-1)))}return w+(k>=4?2.4:0)+(k>=3?5.7:0)+.16*(k<2?0:k<7?13:26)},birimK=Array.from({length:14},(_,k)=>k?gunUret(k)*(1+TAM_BASKIN*GAN_PAY*.75)*HEDEF[k]*MALIYET/agirK(k):0),yuvK=n=>{if(n<20)return Math.max(5,Math.round(n/5)*5);const u=Math.pow(10,String(Math.floor(n)).length-2);return Math.round(n/u)*u};
const isPara=(t,L)=>{const b=birimK[t==='kosk'?L-1:L]*ISTUR[t][1],a=ISTUR[t][2];return[a?yuvK(b*a):0,a<1?yuvK(b*(1-a)):0]};
// ambar her zaman o köşkün en pahalı işini alır. Ambar binası büyüdükçe 1,6 katına çıkar
const ambarK=Array.from({length:14},(_,k)=>{if(!k)return 0;let m=Math.max(1200,gunUret(k)*.6);for(const t in ISTUR)if(t!=='kosk')m=Math.max(m,1.25*Math.max(...isPara(t,k)));return k<13?Math.max(m,1.25*isPara('kosk',k+1)[0]):m});
const SIRA=['dokum','bicki','kisla','top','depo','havan','zipkin','arastirma','klan','simya','revir','tfici','tkatran','tag'];
// k: hangi kışla seviyesinde açılır. uzak: mermi atar, ucar: ağ ve tuzağa takılmaz, yalnız zıpkın kulesi vurur, kat: sevdiği hedefe hasar katı, patlar: patlayıp gider (alan)
const ASKER={
 kilic:{yer:1,hp:95,d:18,ara:.8,r:46,v:74,k:1},
 tufek:{yer:1,hp:64,d:21,ara:1,r:175,v:66,k:2,uzak:'kursun'},
 tokmak:{yer:3,hp:325,d:38,ara:1.25,r:52,v:50,k:3,hedef:'savunma'},
 yagmaci:{yer:1,hp:62,d:16,ara:.7,r:46,v:122,k:4,hedef:'kaynak',kat:2.2},
 barutcu:{yer:2,hp:90,d:120,ara:.45,r:46,v:96,k:5,patlar:105},
 balon:{yer:5,hp:315,d:94,ara:2.3,r:30,v:46,k:6,hedef:'savunma',ucar:1},
 bombaci:{yer:3,hp:185,d:52,ara:1.5,r:150,v:62,k:7,uzak:'bomba',alan:62},
 hekim:{yer:5,hp:300,d:0,ara:.5,r:135,v:66,k:8,iyi:21},
 zipkinci:{yer:4,hp:205,d:70,ara:2,r:228,v:58,k:9,uzak:'zipkin2',hedef:'savunma'},
 dalgic:{yer:8,hp:680,d:115,ara:1.6,r:54,v:42,k:10}};
const HAYALET={yer:0,hp:70,d:24,ara:.7,r:46,v:104};
// ---- büyüler: Simya evinde hazırlanır, baskında dokunulan yere atılır. k: Simya evi seviyesi, sn: süre
const BUYU={yildirim:{yer:1,k:1,alan:78,d:135},sifa:{yer:2,k:2,alan:135,sn:10},ofke:{yer:2,k:4,alan:135,sn:10},buz:{yer:1,k:6,alan:120,sn:4},sis:{yer:1,k:7,alan:130,sn:4},dalga:{yer:1,k:9,alan:200,d:330},hayalet:{yer:2,k:11,alan:70,n:4}};
const buyuEn=sv=>sv?2+(sv>>1):0,buyuYer=s=>s.bina.reduce((a,b)=>a+(b.tip==='simya'?buyuEn(b.sv):0),0),buyuDolu=s=>Object.keys(BUYU).reduce((a,t)=>a+(s.iksir[t]||0)*BUYU[t].yer,0),buyuSira=s=>s.kaynat.reduce((a,e)=>a+BUYU[e.t].yer,0);
// görünüş: 13 seviyede 10 ayrı kılık (Clash of Clans barbarı gibi, ilk seviyelerde iki seviyede bir, sonra her seviyede)
const GORUNUS=v=>v<3?1:v<5?2:v<7?3:Math.min(10,v-3);
// ---- ordu: asker kışlada basılır, baskından sağ dönen kalır. [kereste, saniye]
const EGIT={kilic:[3,2],tufek:[4,3],tokmak:[12,7],yagmaci:[5,3],barutcu:[9,5],balon:[24,12],bombaci:[16,8],hekim:[28,12],zipkinci:[24,10],dalgic:[52,18],yildirim:[45,14],sifa:[70,20],ofke:[80,20],buz:[55,14],sis:[55,14],dalga:[60,14],hayalet:[95,24]};
const kuy=(s,t)=>BUYU[t]?s.kaynat:s.egitim,elde=(s,t)=>(BUYU[t]?s.iksir:s.ordu)[t]||0,para_=t=>BUYU[t]?'altin':'kereste';
const orduYer=s=>Object.keys(ASKER).reduce((a,t)=>a+(s.ordu[t]||0)*ASKER[t].yer,0),sirada=s=>s.egitim.reduce((a,e)=>a+ASKER[e.t].yer,0),egitFiyat=(s,t)=>Math.round(EGIT[t][0]*Math.pow(1.55,(s.ask[t]||1)-1)),talimK=k=>Math.min(10,Math.max(1,(k-1)*1.5)),talim=(s,t)=>EGIT[t][1]*talimK(kosk(s)),egitKal=(s,b)=>(b?s.kaynat:s.egitim).reduce((a,e)=>a+e.kal,0);
const acikMi=(s,t)=>BUYU[t]?tsv(s,'simya')>=BUYU[t].k:tsv(s,'kisla')>=ASKER[t].k;
function egitEngel(s,t){if(!acikMi(s,t))return BUYU[t]?'simya':'kisla';if(BUYU[t]?buyuDolu(s)+buyuSira(s)+BUYU[t].yer>buyuYer(s):orduYer(s)+sirada(s)+ASKER[t].yer>tayfa(s))return'dolu';return s[para_(t)]>=egitFiyat(s,t)?'':'para'}
function egit(s,t){if(egitEngel(s,t))return false;s[para_(t)]-=egitFiyat(s,t);const n=s.ders?.35:talim(s,t)*(1-.02*kgv(s,'egit'));kuy(s,t).push({t,kal:n,top:n});return true}
function egitSil(s,t){const Q=kuy(s,t);for(let i=Q.length-1;i>=0;i--)if(Q[i].t===t){Q.splice(i,1);ekle(s,para_(t),egitFiyat(s,t));return true}return false}
// hazır askeri ya da büyüyü bırak: yer açılır, para dönmez
function birakHazir(s,t){const O=BUYU[t]?s.iksir:s.ordu;if(!O[t])return false;O[t]--;return true}
const egitInci=(s,b)=>Math.max(1,Math.ceil(egitKal(s,b)/120));
function egitBitir(s,b){const f=egitInci(s,b),Q=b?s.kaynat:s.egitim;if(!Q.length||s.inci<f)return false;inciKoy(s,'egit',-f,b?1:0);for(const e of Q)e.kal=0;return true}
// son baskının ordusunu, yoksa kalan yeri kılıççıyla doldur
function doldur(s,b){let n=0;if(b){const L=s.sonBuyu?Object.keys(BUYU):[];for(const t of L)while(elde(s,t)+s.kaynat.filter(e=>e.t===t).length<(s.sonBuyu[t]||0)&&egit(s,t))n++;while(!egitEngel(s,'yildirim')&&egit(s,'yildirim'))n++;return n}
 for(const t of Object.keys(ASKER).reverse()){const h=(s.sonOrdu&&s.sonOrdu[t])||0;while((s.ordu[t]||0)+s.egitim.filter(e=>e.t===t).length<h&&egit(s,t))n++}while(egit(s,'kilic'))n++;return n}
// ---- klan: klanın büstünü yalnız lideri seçer, üyelerin gemisine kendiliğinden gelir (Cem, 29.12.2026).
// Sunucu gelene kadar klan bu telefonda durur. s.klan: {ad, bust 1-50, rol 'lider'|'uye', no: örnek klanın sırası}. Üyenin büstü kendi kaydından değil klanın kaydından okunur
const BUST=50,KLAN=[{ad:['Kara Yelkenler','Black Sails'],bust:14,uye:23,kupa:4120},{ad:['Gece Feneri','Night Lantern'],bust:35,uye:17,kupa:3380},{ad:['Yedi Deniz','Seven Seas'],bust:42,uye:31,kupa:5260},{ad:['Tuzlu Bıyıklar','Salty Whiskers'],bust:3,uye:12,kupa:1940},{ad:['Altın Kanca','Golden Hook'],bust:48,uye:28,kupa:6010},{ad:['Fırtına Kuşları','Storm Birds'],bust:21,uye:19,kupa:2750}];
// Kurmak altınla (Clash'te 40.000 altın), katılmak bedava. Klan en çok 50 kişi, bina seviyesi destek yerini büyütür
const KLAN_F=1500,KLAN_EN=50,klanAd=t=>String(t||'').replace(/[<>&"'`]/g,'').replace(/\s+/g,' ').trim().slice(0,16),bustNo=n=>kis(Math.round(+n)||1,1,BUST);
const klanBust=s=>!s.klan?0:s.klan.canli?bustNo(s.klan.bust):s.klan.rol==='lider'?s.klan.bust:KLAN[s.klan.no]?KLAN[s.klan.no].bust:0;
function klanKur(s,ad,bust){ad=klanAd(ad);if(s.klan||!tsv(s,'klan')||ad.length<3||s.altin<KLAN_F)return false;s.altin-=KLAN_F;s.klan={ad,bust:bustNo(bust),rol:'lider'};return true}
function klanKatil(s,no){if(s.klan||!tsv(s,'klan')||!KLAN[no])return false;s.klan={no,rol:'uye'};return true}
function klanAyril(s){if(!s.klan)return false;s.klan=null;s.destek=bosDestek();return true}
function bustSec(s,n){if(!s.klan||s.klan.rol!=='lider')return false;s.klan.bust=bustNo(n);return true}
// ---- destek askeri: istenir, klan arkadaşları gönderir, klan binasında bekler. Baskında klan kartıyla hepsi birden iner ve biter,
// akında düşman yaklaşınca binadan çıkıp gemiyi korur, sağ kalan geri girer. Seviyesi klan binasının seviyesi. Sunucu gelince yalnız `gelen` kısmı değişir
const DESTEK_BEK=600,bosDestek=()=>({o:{},bek:0,gelen:null}),destekYer=sv=>sv?3+Math.floor((sv-1)*.42):0,destekSv=s=>Math.max(1,tsv(s,'klan')),destekDolu=s=>Object.keys(s.destek.o).reduce((a,t)=>a+s.destek.o[t]*ASKER[t].yer,0);
const destekTip=s=>Object.keys(ASKER).filter(t=>acikMi(s,t)&&ASKER[t].yer<=destekYer(tsv(s,'klan')));
const destekEngel=s=>!tsv(s,'klan')?'bina':!s.klan?'klan':s.destek.gelen?'yolda':destekDolu(s)>=destekYer(tsv(s,'klan'))?'dolu':s.destek.bek>0?'bek':'';
function destekIste(s,t){if(destekEngel(s)||!destekTip(s).includes(t))return false;s.destek.gelen={t,kal:5+Math.random()*5};s.destek.bek=DESTEK_BEK;return true}
function destekIlerle(s,dt,o){const D=s.destek;if(D.bek>0)D.bek=Math.max(0,D.bek-dt);if(!D.gelen)return;D.gelen.kal-=dt;while(D.gelen&&D.gelen.kal<=0){const b=destekYer(tsv(s,'klan'))-destekDolu(s),t=ASKER[D.gelen.t].yer<=b?D.gelen.t:b>0?'kilic':null;if(!t||!s.klan){D.gelen=null;break}D.o[t]=(D.o[t]||0)+1;o.push({destek:t,kim:Math.random()*5|0});if(ASKER[t].yer>=b)D.gelen=null;else D.gelen.kal+=4+Math.random()*6}}
function destekBirak(s,w,x,y){if(!w.destekVar||w.bitti)return null;w.basladi=true;w.destekVar=false;const kg=K_G(tsv(s,'kisla')),sv=destekSv(s);let ilk=null;for(const t in s.destek.o)for(let i=0;i<s.destek.o[t];i++){const a=indir(w,t,x,y,sv);a.hp*=kg;a.max*=kg;a.d*=kg;a.klan=1;ilk=ilk||a}s.destek.o={};return ilk}
// klan binasında bekleyen savunmacılar: patlayan, uçan ve hekim dışarı çıkmaz
function bekciYap(bina,O,sv,kg){const q=bina.find(b=>b.tip==='klan'&&b.sv>0),L=[];if(!q||!O)return L;for(const t in O){const A=ASKER[t];if(!A||A.patlar||A.ucar||A.iyi)continue;for(let i=0;i<O[t];i++){const n=L.length,c=Math.pow(1.22,sv-1)*kg,a=n*2.4;L.push({tip:t,sv,x:q.x,y:q.y+30,ex:q.x+Math.cos(a)*62,ey:q.y+34+Math.sin(a)*30,hp:A.hp*c,max:A.hp*c,d:A.d*c,bek:.25+n*.28,vur:0,yon:1,f:n,atla:1,icerde:1,bekci:1})}}return L}
const bekciler=w=>[w.muhafiz,...w.bekci].filter(M=>M&&M.hp>0&&!M.icerde),yakinBekci=(w,a)=>{let e=null,m=1e9;for(const M of bekciler(w)){const u=uz(a,M);if(u<m){m=u;e=M}}return e};
// ---- klan sandığı (Clash'in hazinesi): günde bir kez 5 yıldız toplayınca ödül buraya düşer, akında çalınmaz
const YILDIZ_N=5,GUN=86400,yildizOdul=s=>Math.round(ganBaz(kosk(s))*.4),sandikYer=s=>yildizOdul(s)*5;
function yildizEkle(s,n){if(!tsv(s,'klan')||s.yb.t>0||!n)return null;s.yb.n=Math.min(YILDIZ_N,s.yb.n+n);if(s.yb.n<YILDIZ_N)return{n:s.yb.n};const o=yildizOdul(s),c=sandikYer(s);for(const t of['altin','kereste'])s.sandik[t]=Math.min(Math.max(c,s.sandik[t]),s.sandik[t]+o);s.yb={n:0,t:GUN};return{n:YILDIZ_N,odul:o}}
function sandikAl(s){const r={altin:0,kereste:0};for(const t of['altin','kereste']){r[t]=ekle(s,t,Math.floor(s.sandik[t]));s.sandik[t]-=r[t]}return r}
// ---- liman: günlük görevler, başarılar, günün hediyesi, inciyle kaynak ve kalkan (Cem: "ayarlar sekmemiz yok mağazamız yok", 29.12.2026)
// günlük bedava inci ekonomi.js'teki sınırı (düzenli oyuncu 12) aşmasın: sandıklar 9, hediye 1
const sayac=(s,k,n=1)=>{if(!n)return;s.say[k]=(s.say[k]||0)+n;if(s.gun)s.gun.say[k]=(s.gun.say[k]||0)+n};
const GUNLUK=[['topla',6,10],['asker',15,15],['yuksel',1,15],['puskurt',2,15],['baskin',3,20],['yildiz',5,25]],GUN_SANDIK=[[30,2,.2],[60,3,.35],[100,4,.6]],bosGun=no=>({no,say:{},al:[0,0,0],hediye:0});
const limanAcik=s=>!s.ders&&kosk(s)>1;
function gunBak(s,no){if(!s.gun||s.gun.no!==no){s.gun=bosGun(no);return true}return false}
const gunN=(s,k)=>Math.min(GUNLUK.find(g=>g[0]===k)[1],s.gun.say[k]||0),gunPuan=s=>GUNLUK.reduce((a,[k,n,p])=>a+(gunN(s,k)>=n?p:0),0);
const odulVer=(s,inci,pay,k,r)=>{const n=Math.round(yildizOdul(s)*pay);if(inci)inciKoy(s,k,inci,r);return{inci,altin:ekle(s,'altin',n),kereste:ekle(s,'kereste',n)}};
function gunAl(s,i){const g=GUN_SANDIK[i];if(!g||s.gun.al[i]||gunPuan(s)<g[0])return null;s.gun.al[i]=1;return odulVer(s,g[1],g[2],'gun',s.gun.no*10+i)}
// haftalık sandık: günlük görevde 60 puanı tutturduğun gün bir damga. 5 damga sandığı açar (günde ~2 inci)
const HAFTA_N=5,HAFTA_PUAN=60,HAFTA_INCI=10,haftaNo=g=>JM.floor((g+3)/7);
function haftaBak(s){const h=haftaNo(s.gun.no);if(!s.haf||s.haf.no!==h)s.haf={no:h,g:[],al:0};if(gunPuan(s)>=HAFTA_PUAN&&!s.haf.g.includes(s.gun.no))s.haf.g.push(s.gun.no);return s.haf}
function haftaAl(s){const h=haftaBak(s);if(h.al||h.g.length<HAFTA_N)return null;h.al=1;return odulVer(s,HAFTA_INCI,2,'hafta',h.no)}
function hediyeAl(s){if(s.gun.hediye)return null;s.gun.hediye=1;return odulVer(s,1,.15,'hediye',s.gun.no)}
const BASARI=[['yagma',[1e4,1e6,3e7]],['yildiz',[10,100,1000]],['uc',[3,30,200]],['puskurt',[5,50,300]],['kosk',[3,6,10]],['kupaEn',[200,800,2000]],['asker',[50,1000,10000]],['yuksel',[15,80,250]],['enkaz',[5,25,100]],['destek',[5,50,500]],['usta',[3,4,5]]],BAS_INCI=[3,7,15];
const basDeger=(s,k)=>k==='kosk'?kosk(s):k==='usta'?s.usta:k==='kupaEn'?Math.max(s.kupa,s.say.kupaEn||0):s.say[k]||0;
const basHazir=(s,k)=>{const h=BASARI.find(b=>b[0]===k)[1],n=s.bas[k]||0;return n<3&&basDeger(s,k)>=h[n]};
function basAl(s,k){if(!basHazir(s,k))return 0;const n=s.bas[k]||0;s.bas[k]=n+1;return inciKoy(s,'bas',BAS_INCI[n],k+n)}
const limanBekleyen=s=>!limanAcik(s)||!s.gun?0:(h=>!h.al&&h.g.length>=HAFTA_N?1:0)(haftaBak(s))+GUN_SANDIK.filter((g,i)=>!s.gun.al[i]&&gunPuan(s)>=g[0]).length+BASARI.filter(b=>basHazir(s,b[0])).length+(kumSigar(s)?1:0);
// inciyle kaynak: dolu bir ambar 76 inci (ekonomi.js'te bir günlük üretim 170, ambar 10 saatlik). Alınan miktar ambara sığmalı
function kaynakTeklif(s,t,pay){const c=kapasite(s),n=pay>=1?Math.floor(c-s[t]):Math.round(c*pay);return{n,f:n>0?kaynakInci(kosk(s),n):0,ok:n>0&&n<=c-s[t]+1}}
function kaynakAl(s,t,pay){const q=kaynakTeklif(s,t,pay);if(!q.ok||s.inci<q.f)return 0;inciKoy(s,'kaynak',-q.f,q.n);return ekle(s,t,q.n)}
const ZIRH=[[4*3600,15],[86400,60],[3*86400,150]],ZIRH_EN=4*86400;
function zirhAl(s,i){const z=ZIRH[i];if(!z||s.inci<z[1]||(s.zirh||0)+z[0]>ZIRH_EN)return false;inciKoy(s,'zirh',-z[1],i);s.zirh=(s.zirh||0)+z[0];return true}
function defterYaz(s,k){s.defter.unshift(k);s.defter.length=Math.min(20,s.defter.length)}
const sifirla=T=>Object.fromEntries(Object.keys(T).map(t=>[t,0])),bosAsk=()=>Object.fromEntries([...Object.keys(ASKER),...Object.keys(BUYU)].map(t=>[t,1]));
const damga=()=>1+JM.floor(JM.random()*2147483646),yeni=()=>({surum:1,gsr:1,dog:damga(),altin:120,kereste:120,inci:20,kupa:0,usta:2,t:0,bina:[{id:1,tip:'kosk',sv:1,x:743,y:392,hp:1,depo:0},{id:2,tip:'dokum',sv:1,x:623,y:464,hp:1,depo:12}],sid:3,isler:[],ask:bosAsk(),kaptan:{sv:0,yorgun:0},izgara:1,dar:1,enkaz:[{id:1,x:887,y:416,t:0}],enkazT:60,duvar:Array(13).fill(0),gorev:0,say:{topla:0,savun:0,baskin:0,yildiz:0},akin:70,dalga:0,kalkan:0,rakip:null,ordu:sifirla(ASKER),egitim:[],sonOrdu:null,iksir:sifirla(BUYU),kaynat:[],sonBuyu:null,klan:null,destek:bosDestek(),sandik:{altin:0,kereste:0},yb:{n:0,t:0},gun:null,bas:{},zirh:0,defter:[],haf:null});
const kosk=s=>s.bina[0].sv,bul=(s,id)=>s.bina.find(b=>b.id===id),kac=(s,t)=>s.bina.filter(b=>b.tip===t).length,tsv=(s,t)=>Math.max(0,...s.bina.filter(b=>b.tip===t).map(b=>b.sv));
const isi=(s,id)=>s.isler.find(i=>i.id===id);
// ustalar ve araştırma ayrı kuyruk: araştırma ustayı tutmaz (iş kimliği 'a_kilic')
const mesgul=s=>s.isler.filter(i=>!String(i.id).startsWith('a_')).length,USTA=[0,0,0,400,900,1800],USTA_ESKI=60;   // EKONOMI.md; 30.12.2026'ya kadar 3. usta 60 inciydi
function ustaAl(s){const f=USTA[s.usta+1];if(!f||s.inci<f)return false;inciKoy(s,'usta',-f,s.usta+1);if(s.usta===2)s.u3=f;s.usta++;return true}
// ---- araştırma evi: her asker türü ayrı yükselir
const askEn=s=>{const v=tsv(s,'arastirma');return v?Math.min(EN,v+1,kosk(s)):1},askFiyat=(t,v)=>[Math.max(150,yuvK(isPara('asker',Math.min(EN,v))[0]*(BUYU[t]?1:.55+.045*Math.min(10,ASKER[t].k)))),0],askSure=v=>isSn('asker',Math.max(2,Math.min(EN,v)));
function askEngel(s,t){const v=s.ask[t];if(s.isler.some(i=>String(i.id).startsWith('a_')))return'mesgul';if(v>=EN)return'son';if(!acikMi(s,t))return BUYU[t]?'simya':'kisla';if(v>=askEn(s))return'lab';return s.altin>=askFiyat(t,v+1)[0]?'':'para'}
function askYap(s,t){if(askEngel(s,t))return false;const v=s.ask[t]+1,k=arSure(s,v);ode(s,askFiyat(t,v));s.isler.push({id:'a_'+t,kal:k,top:k});return true}
// ---- kaptan
const kapEn=s=>Math.max(0,Math.min(KAPTAN.en,kosk(s)-KAPTAN.ac+1)),kapFiyat=v=>isPara('kaptan',Math.min(EN,v+3)),kapSure=v=>v<2?300:isSn('kaptan',Math.min(EN,v+3)),kapGuc=v=>Math.pow(1.27,v-1),kapHazir=s=>s.kaptan.sv>0&&s.kaptan.yorgun<=0;
function kapEngel(s){const v=s.kaptan.sv;if(isi(s,'k_'))return'suruyor';if(!kapEn(s))return'kilit';if(v>=KAPTAN.en)return'son';if(v>=kapEn(s))return'kosk';if(mesgul(s)>=s.usta)return'usta';return yeter(s,kapFiyat(v+1))?'':'para'}
function kapYap(s){if(kapEngel(s))return false;const v=s.kaptan.sv+1,t=kapSure(v);ode(s,kapFiyat(v));s.isler.push({id:'k_',kal:t,top:t});return true}
const kapDus=s=>{s.kaptan.yorgun=Math.round(1200*(1-.06*tsv(s,'revir')))};
// ---- enkaz: fırtınanın güverteye attığı yığınlar, temizleyen inci bulur
const ENKAZ_ARA=10800,enkazOdul=e=>1+e.id*7%4,enkazFiyat=s=>[0,Math.round(15*Math.pow(1.6,kosk(s)-1))];
function enkazAt(s){if(s.enkaz.length>=4)return null;const o=olc(kosk(s));for(let i=0;i<60;i++){const[x,y]=yasla(743+(Math.random()*940-520)*o,400+(Math.random()*470-220)*o,'enkaz');if(uygun(s.bina,kosk(s),0,x,y,s.enkaz,'enkaz')){const e={id:s.sid++,x,y,t:Math.random()*2|0};s.enkaz.push(e);return e}}return null}
function enkazSil(s,id){const e=s.enkaz.find(e=>e.id===id);if(!e||isi(s,'e_'+id)||mesgul(s)>=s.usta||!yeter(s,enkazFiyat(s)))return false;ode(s,enkazFiyat(s));s.isler.push({id:'e_'+id,kal:6,top:6});return true}
const enK=(k,t)=>ADET[t].filter(a=>a<=k).length,enT=(s,t)=>enK(kosk(s),t);
const acilan=k=>({bina:SIRA.filter(t=>enK(k,t)>enK(k-1,t)).map(t=>[t,enK(k,t)]),kaptan:k===KAPTAN.ac,duvar:k===DUVAR_AC,duvar2:duvarSay(k)>duvarSay(k-1),gemi:asama(k)>asama(k-1)});
// ---- yerleşim
// binaların arasında en az ARA kare boşluk kalır, arkadaki seçilsin (Onur, 29.12.2026). Tuzak ve enkaz dibe konabilir
const ARA=1,ara=(T,S)=>[T,S].some(t=>t==='enkaz'||TIP[t]&&TIP[t].tuzak)?0:ARA;
const cakis=(p,T,q,S)=>{const[a,b]=kare(p.x,p.y),[c,d]=kare(q.x,q.y),m=(boy(T)+boy(S))/2+ara(T,S)-.01;return Math.abs(a-c)<m&&Math.abs(b-d)<m};
// köşkün resminin örttüğü yer: yasak değil, yalnız otomatik yerleştirme oraya en son koyar
const golgede=(q,x,y,T)=>y<q.y-20&&y>q.y-235&&Math.abs(x-q.x)<(boy(T)<3?80:97);
// önde duran bina arkadakinin ne kadarını örter (0-1). Kendiliğinden seçilen yer bunu az tutar
const BOYU=t=>t==='kosk'?235:boy(t)<3?96:128;
const ort=(q,x,y,T)=>{if(TIP[q.tip]&&TIP[q.tip].tuzak||Math.abs(x-q.x)>=(boy(T)+boy(q.tip))*HC*.42)return 0;const d=q.y-y,h=BOYU(d>0?q.tip:T);return Math.max(0,1-Math.abs(d)/h)};
// Güverte kenarında duvar için boş şerit: binalar kenara PAY kadar yaklaşabilir (yerdeki ölçü, 1 kare = 34). Onur, 29.12.2026
const PAY=116,kenarUz=(x,y)=>{let m=1e9;for(let i=0;i<KENAR0.length;i++){const[a,b]=KENAR0[i],[c,e]=KENAR0[(i+1)%KENAR0.length],dx=c-a,dy=2*(e-b),px=x-a,py=2*(y-b),t=kis((px*dx+py*dy)/(dx*dx+dy*dy),0,1);m=Math.min(m,Math.hypot(px-t*dx,py-t*dy))}return m};
// şeridin iç çizgisi, dünya noktaları olarak
const icKenar=(k,pay)=>{const o=olc(k),P=KENAR0.map(([x,y])=>[743+(x-743)*o,2*(400+(y-400)*o)]),n=P.length;let A=0;for(let i=0;i<n;i++){const p=P[i],q=P[(i+1)%n];A+=p[0]*q[1]-q[0]*p[1]}const s=A>0?1:-1,L=P.map((p,i)=>{const q=P[(i+1)%n],u=Math.hypot(q[0]-p[0],q[1]-p[1]),nx=-(q[1]-p[1])/u*s,ny=(q[0]-p[0])/u*s;return[p[0]+nx*pay,p[1]+ny*pay,(q[0]-p[0])/u,(q[1]-p[1])/u]});return L.map((b,i)=>{const a=L[(i+n-1)%n],z=a[2]*b[3]-a[3]*b[2];if(Math.abs(z)<.05)return[b[0],b[1]/2];const t=((b[0]-a[0])*b[3]-(b[1]-a[1])*b[2])/z;return[a[0]+a[2]*t,(a[1]+a[3]*t)/2]})};
// bir binaya en yakın uygun yer
function yakinYer(bina,k,b){let e=null,m=1e9;const o=olc(k),f=boy(b.tip)%2/2,n=Math.ceil(26*o),L=[];for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++){const[x,y]=dunyaN(i+f,j+f),u=Math.hypot(b.x-x,2*(b.y-y));if(u<700)L.push([u,x,y])}L.sort((p,q)=>p[0]-q[0]);for(const[,x,y]of L)if(uygun(bina,k,0,x,y,null,b.tip))return[x,y];return null}
function uygun(bina,k,id,x,y,E,T){if(!T){const q=bina.find(b=>b.id===id);T=q?q.tip:'top'}const o=olc(k),h=boy(T)*HC*.86;
 for(const[dx,dy]of[[h,0],[-h,0],[0,h/2],[0,-h/2]]){const X=HX+(x+dx-743)/o,Y=400+(y+dy-400)/o;if(!icinde(X,Y,KENAR0)||kenarUz(X,Y)*o<PAY)return false}
 const p={x,y};if(E&&E.some(e=>cakis(p,T,e,'enkaz')))return false;return bina.every(b=>b.id===id||!cakis(p,T,b,b.tip))}
function bosYer(s,L,T,rast,kk){T=T||'top';const K0=s.bina.find(b=>b.tip==='kosk'),k=kk||kosk(s),o=olc(k),E=s.enkaz,f=boy(T)%2/2,A=[];const n=Math.ceil(26*o);for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++){const[x,y]=dunyaN(i+f,j+f);if(y<400-250*o||y>400+280*o||Math.abs(x-743)>560*o)continue;const m=s.bina.length?Math.min(...s.bina.map(b=>uz(b,{x,y}))):132;A.push([(TIP[T]&&TIP[T].tuzak?0:s.bina.reduce((t,b)=>t+ort(b,x,y,T),0)*340)+Math.abs(m-(TIP[T]&&TIP[T].tuzak?84:(rast?TIP[T]&&TIP[T].atis?136:132:138)+(o/BUY-.68)*30))*1.6+uz({x,y},{x:743,y:415})*.45+(K0&&golgede(K0,x,y,T)?900:0)+(rast?Math.random()*rast:0),x,y])}A.sort((a,b)=>a[0]-b[0]);for(const[,x,y]of A)if(uygun(s.bina,k,0,x,y,E,T))return[x,y];return null}
// ---- duvar: güverte kenarının 13 parçası, her biri ayrı yükselir
const duvarFiyat=sv=>{const n=yuvK(birimK[Math.max(2,sv)]*.16);return sv>6?[Math.round(n*.3),Math.round(n*.7)]:[0,n]},duvarHp=sv=>sv?Math.round(240*Math.pow(1.32,sv-1)):0;
function duvarEngel(s,i){const v=s.duvar[i];if(kosk(s)<DUVAR_AC)return'kilit';if(v>=EN)return'son';if(v>=kosk(s))return'kosk';return yeter(s,duvarFiyat(v+1))?'':'para'}
function duvarYap(s,i){if(duvarEngel(s,i))return false;ode(s,duvarFiyat(s.duvar[i]+1));s.duvar[i]++;return true}
const kapasite=s=>{const k=kosk(s),n=enK(k,'depo'),d=n?s.bina.reduce((a,b)=>a+(b.tip==='depo'?b.sv:0),0)/(n*k):0;return Math.round(ambarK[k]*(1+.6*Math.min(1,d)))};
const carp=sv=>Math.pow(1.32,sv-1);
const uretim=(b,sv)=>URET[sv||b.sv],bdepo=b=>uretim(b)*DEPO_SAAT;   // uretim: saatte
// az asker, ama kışla yükseldikçe her biri güçlenir: kalabalık ekranda seçilmiyordu
const K_T=sv=>Math.round(10+2.35*sv),K_G=sv=>sv?Math.max(1,.9*(7+3.4*sv+.16*sv*sv)/(10+2.35*sv)):1;
const tayfa=s=>s.bina.reduce((a,b)=>a+(b.tip==='kisla'&&b.sv?K_T(b.sv):0),0);
const fiyat=(tip,sv)=>sv===1?TIP[tip].f[1]:isPara(tip,sv);
const sure=(tip,sv)=>isSn(tip,sv);
const yeter=(s,f)=>s.altin>=f[0]&&s.kereste>=f[1];
// köşk ancak o seviyenin bütün binaları kurulunca yükselir (tuzaklar hariç)
const eksik=s=>SIRA.filter(t=>!TIP[t].tuzak&&(kac(s,t)<enT(s,t)||s.bina.some(b=>b.tip===t&&!b.sv)));
// sıradaki işler: önce kurulmamış binalar, sonra geride kalan yükseltmeler, sonra köşk
const ONCE=['kisla','top','havan','zipkin','arastirma','simya','dokum','bicki','depo','revir','klan','tfici','tkatran','tag'];
function oneri(s){const o=[],k=kosk(s);for(const t of SIRA)if(kac(s,t)<enT(s,t))o.push({tur:'kur',tip:t,f:fiyat(t,1)});
 if(!eksik(s).length&&k<EN&&!isi(s,1))o.push({tur:'yuk',id:1,tip:'kosk',sv:k+1,f:fiyat('kosk',k+1)});
 for(const b of s.bina.filter(b=>b.id!==1&&b.sv&&b.sv<k&&!isi(s,b.id)).sort((p,q)=>p.sv-q.sv||ONCE.indexOf(p.tip)-ONCE.indexOf(q.tip)))o.push({tur:'yuk',id:b.id,tip:b.tip,sv:b.sv+1,f:fiyat(b.tip,b.sv+1)});return o}
function engel(s,id){const b=bul(s,id);if(isi(s,id))return'suruyor';if(b.sv>=EN)return'son';if(b.tip==='kosk'&&eksik(s).length)return'eksik';if(b.tip!=='kosk'&&b.sv>=kosk(s))return'kosk';if(b.hp<1)return'hasar';if(mesgul(s)>=s.usta)return'usta';return yeter(s,fiyat(b.tip,b.sv+1))?'':'para'}
const ode=(s,f)=>{s.altin-=f[0];s.kereste-=f[1]};
function yukselt(s,id){if(engel(s,id))return false;const b=bul(s,id);ode(s,fiyat(b.tip,b.sv+1));const t=insaSure(s,b.tip,b.sv+1);s.isler.push({id,kal:t,top:t});return true}
// oyuncunun verdiği yön (0-7, her adım 45 derece). Yalnız görünüş: savaşa, ayak izine etkisi yok. Önden duran binada alan hiç yazılmaz
const cevirAl=c=>(c=JM.round(+c),c>0&&c<8?{cevir:c}:{});
function kur(s,tip,x,y,cv){if(kac(s,tip)>=enT(s,tip)||mesgul(s)>=s.usta||!yeter(s,fiyat(tip,1)))return null;const q=x==null?bosYer(s,null,tip):uygun(s.bina,kosk(s),0,x,y,s.enkaz,tip)?[x,y]:null;if(!q)return null;ode(s,fiyat(tip,1));const sr=kisalt(s,4),b={id:s.sid++,tip,sv:0,x:q[0],y:q[1],hp:1,depo:0,...cevirAl(cv)};s.bina.push(b);s.isler.push({id:b.id,kal:sr,top:sr});if(tip==='top'&&!s.say.savun)s.akin=14;return b}
function tasi(s,id,x,y){if(!uygun(s.bina,kosk(s),id,x,y,s.enkaz))return false;const b=bul(s,id);b.x=x;b.y=y;return true}
function ekle(s,k,n){const c=kapasite(s),e=s[k];s[k]=Math.max(e,Math.min(c,e+n));return Math.round(s[k]-e)}
function topla(s,id){const b=bul(s,id),u=TIP[b.tip].u;if(!u||b.depo<1)return 0;const n=ekle(s,u,Math.floor(b.depo));b.depo-=n;if(n)sayac(s,'topla');return n}
// ---- inci defteri (31.12.2026, hile önlemi): incinin her artışı ve azalışı bir satırdır, s.ink=[[no,neden,miktar,ref]]. Sunucu satırları kendi kaydına göre
// kabul eder (sunucu/_gemi/denet.mjs), asıl inci oradadır. s.inci'ye başka hiçbir yerde dokunulmaz (test/inci.js denetler). Miktarı 0 olan satır bedava süre ya da kalkandır
const INK_EN=400;function inciKoy(s,k,n,r){s.inci+=n;const no=s.inkNo=(s.inkNo||0)+1,L=s.ink||(s.ink=[]);L.push(r==null?[no,k,n]:[no,k,n,r]);if(L.length>INK_EN)L.shift();return n}
// tesadüfi inciler (enkaz, denizden gelen, üç yıldız, ahtapot) günde toplam SANS_GUN. Günlük bedava inci 12 dolayında kalsın diye (EKONOMI.md)
const SANS=['enkaz','yuz','uc','kol'],SANS_GUN=3;function sansInci(s,k,n){const g=SAAT.gun();if(!s.sns||s.sns.g!==g)s.sns={g,n:0};n=JM.min(n,SANS_GUN-s.sns.n);if(n<=0)return 0;s.sns.n+=n;return inciKoy(s,k,n,g)}
// uzun bekleyişi bitirmek saat başına ucuzlar: 1 saat 18, 1 gün 240, 1 hafta 1.050 inci. Köşk 3'ten sonra bitmesine 5 dakika kalan iş bedava biter
const INCI_S=[[0,0],[60,1],[3600,18],[86400,240],[604800,1050]],BEDAVA_SN=300,sureInci=k=>{if(k<=0)return 0;for(let i=1;i<5;i++)if(k<=INCI_S[i][0]||i===4){const[a,b]=INCI_S[i-1],[c,e]=INCI_S[i];return Math.max(1,Math.ceil(b+(e-b)*(k-a)/(c-a)))}},inciFiyat=(k,s)=>s&&kosk(s)>=3&&k<=BEDAVA_SN?0:sureInci(k),inciSn=n=>{for(let i=1;i<5;i++)if(n<=INCI_S[i][1]||i===4){const[a,b]=INCI_S[i-1],[c,e]=INCI_S[i];return a+(c-a)*(n-b)/(e-b)}},talimSn=n=>n*120;
const kaynakInci=(k,n)=>Math.max(1,Math.ceil(170*Math.pow(n/gunUret(k),.92)));   // inciSn, talimSn: sunucu denetimi için ters hesap
function bitir(s,id){const i=isi(s,id),f=inciFiyat(i.kal,s);if(s.inci<f)return false;if(f)inciKoy(s,'hiz',-f,JM.ceil(i.kal));i.kal=0;return true}
const GOREV=[['topla',s=>s.say.topla>0,30],['bicki',s=>tsv(s,'bicki')>0,40],['top',s=>tsv(s,'top')>0,40],['savun',s=>s.say.savun>0,60],['kisla',s=>tsv(s,'kisla')>0,60],['ordu',s=>orduYer(s)>=Math.min(8,tayfa(s))&&tayfa(s)>0,50],['baskin',s=>s.say.baskin>0,80],['enkaz',s=>s.say.enkaz>0,60],['kosk2',s=>kosk(s)>1,100],['duvar',s=>s.duvar.filter(v=>v).length>2,110],['havan',s=>tsv(s,'havan')>0,120],['yildiz5',s=>s.say.yildiz>=5,180],['kosk3',s=>kosk(s)>2,260],['arastirma',s=>tsv(s,'arastirma')>0,280],['asker2',s=>Object.values(s.ask).some(v=>v>1),300],['zipkin',s=>tsv(s,'zipkin')>0,300],['kisla3',s=>tsv(s,'kisla')>2,350],['yildiz12',s=>s.say.yildiz>=12,500],['kosk4',s=>kosk(s)>3,900,100],['kaptan',s=>s.kaptan.sv>0,900],['tuzak',s=>s.bina.some(b=>TIP[b.tip].tuzak&&b.sv),700],['kosk5',s=>kosk(s)>4,1500],['simya',s=>tsv(s,'simya')>0,1800],['buyu',s=>s.ders===0&&buyuDolu(s)>0||(s.say.buyu||0)>0,1800],['kosk6',s=>kosk(s)>5,3000],['revir',s=>tsv(s,'revir')>0,3500],['kosk8',s=>kosk(s)>7,9000],['kosk10',s=>kosk(s)>9,30000],['kosk13',s=>kosk(s)>12,200000]];
const G_IL={duvar:s=>[s.duvar.filter(v=>v).length,3],yildiz5:s=>[s.say.yildiz||0,5],yildiz12:s=>[s.say.yildiz||0,12],ordu:s=>[orduYer(s),Math.max(1,Math.min(8,tayfa(s)))],kisla3:s=>[tsv(s,'kisla'),3]};
function gorevIl(s){const g=GOREV[s.gorev];if(!g)return null;const ok=g[1](s),m=/^kosk(\d+)$/.exec(g[0]),q=G_IL[g[0]]?G_IL[g[0]](s):m?[kosk(s),+m[1]]:[0,1];return ok?[q[1],q[1]]:[Math.min(q[0],q[1]-(q[0]>=q[1]?1:0)),q[1]]}
function gorevAl(s){const g=GOREV[s.gorev];if(!g||!g[1](s))return 0;ekle(s,'altin',g[2]);ekle(s,'kereste',g[2]);inciKoy(s,'gorev',g[3]||2,g[0]);s.gorev++;return g[2]}
const HIZLI=60;function ilerle(s,dt){const o=[];s.t+=dt;const hd=s.hz?dt*HIZLI:dt;destekIlerle(s,dt,o);if(s.yb.t>0)s.yb.t=Math.max(0,s.yb.t-dt);for(const b of s.bina){if(TIP[b.tip].u&&b.sv&&b.hp>=1){const c=bdepo(b);if(b.depo<c)b.depo=Math.min(c,b.depo+uretim(b)*(1+.01*kgv(s,'uret'))/3600*hd)}if(b.hp<1)b.hp=Math.min(1,b.hp+dt/12)}
 for(const i of s.isler)i.kal-=hd;for(const i of s.isler)if(i.kal<=0){const J=String(i.id);if(J.startsWith('a_')){const t=J.slice(2);s.ask[t]++;o.push({ask:t,sv:s.ask[t]});continue}if(J==='k_'){s.kaptan.sv++;o.push({kaptan:1,sv:s.kaptan.sv});continue}if(J.startsWith('e_')){const e=s.enkaz.find(e=>e.id===+J.slice(2));s.enkaz=s.enkaz.filter(q=>q!==e);const n=sansInci(s,'enkaz',enkazOdul(e)),a=n?0:ekle(s,'altin',enkazFiyat(s)[1]*2);sayac(s,'enkaz');o.push({enkaz:e,n,altin:a});continue}const b=bul(s,i.id);b.sv++;b.hp=1;sayac(s,'yuksel');if(b.id===1){while(s.duvar.length<duvarSay(b.sv))s.duvar=s.duvar.flatMap(v=>[v,v]);enkazAt(s);enkazAt(s)}o.push(b)}s.isler=s.isler.filter(i=>i.kal>0);
 if(s.egitim.length&&tsv(s,'kisla')){let k=hd;while(s.egitim.length&&k>=0){const e=s.egitim[0];if(e.kal>k){e.kal-=k;break}k-=e.kal;s.egitim.shift();s.ordu[e.t]++;sayac(s,'asker');o.push({egitti:e.t})}}
 if(s.kaynat.length&&tsv(s,'simya')){let k=hd;while(s.kaynat.length&&k>=0){const e=s.kaynat[0];if(e.kal>k){e.kal-=k;break}k-=e.kal;s.kaynat.shift();s.iksir[e.t]++;o.push({egitti:e.t,buyu:1})}}
 if(tsv(s,'top')){if(!(s.zirh>0))s.akin-=dt;if(s.akin<akinAra(s))s.kalkan=0}if(s.zirh>0)s.zirh=Math.max(0,s.zirh-dt);if(s.kaptan.yorgun>0)s.kaptan.yorgun=Math.max(0,s.kaptan.yorgun-dt);s.enkazT-=dt;for(let i=0;s.enkazT<0&&i<4;i++){s.enkazT+=ENKAZ_ARA;enkazAt(s)}if(s.enkazT<0)s.enkazT=ENKAZ_ARA;return o}
// oyun kapalıyken de her şey sunucu saatiyle ilerler. Üretim zaten 10 saatte dolar. Korsan akını oyuncu yokken gelmez
function yokken(s,sn){sn=Math.min(sn,90*86400);const a=s.akin,o=ilerle(s,sn);s.akin=Math.max(a,30);return o}
// eski kaydı yeni kurallara taşı
// gsr 1: "3. ustayı tut" görevi (21. sıra) listeden çıktı, sonrası bir kaydı (31.12.2026)
function tasiKayit(s){if(!s.iksir&&s.gorev>(s.gsr?21:22))s.gorev+=2;if(!s.gsr){if(s.gorev>21)s.gorev--;s.gsr=1}if(s.ask&&s.ordu){s.ask=Object.assign(bosAsk(),s.ask);s.ordu=Object.assign(sifirla(ASKER),s.ordu)}s.iksir=Object.assign(sifirla(BUYU),s.iksir);s.kaynat=s.kaynat||[];s.klan=s.klan||null;s.destek=s.destek||bosDestek();s.sandik=s.sandik||{altin:0,kereste:0};s.yb=s.yb||{n:0,t:0};s.bas=s.bas||{};s.zirh=s.zirh||0;s.defter=s.defter||[];s.gun=s.gun||null;if(s.sonBuyu===undefined)s.sonBuyu=null;if(!s.ordu){s.ordu=sifirla(ASKER);s.egitim=[];s.sonOrdu=null;if(s.ask&&s.bina[0].yer==null){for(let i=tayfa(s);i>0;i--)s.ordu.kilic++;if(s.gorev>=5)s.gorev++}}if(!s.ask){const o=.84+.035*(kosk(s)-1),v=Math.max(1,Math.min(kosk(s),tsv(s,'kisla')));
 for(const b of s.bina){if(b.yer!=null){const q=b.yer?[[553,484],[943,302],[675,264],[822,514],[546,322],[1046,366],[846,232],[660,566],[447,414],[945,450]][b.yer-1]:[743,392];b.x=q[0];b.y=q[1];delete b.yer}if(b.id!==1){b.x=Math.round(743+(b.x-743)*o);b.y=Math.round(400+(b.y-400)*o)}}
 s.ask=Object.assign(bosAsk(),{kilic:v,tufek:v,tokmak:v});s.enkaz=[];s.enkazT=20;delete s.oda;s.isler=s.isler.filter(i=>typeof i.id==='number');s.duvar=s.duvar||Array(13).fill(0);while(s.duvar.length<duvarSay(kosk(s)))s.duvar=s.duvar.flatMap(v=>[v,v]);s.gorev=0;s.kaptan={sv:0,yorgun:0};while(GOREV[s.gorev]&&GOREV[s.gorev][1](s))s.gorev++}if(!s.kaptan){s.kaptan={sv:0,yorgun:0};s.gorev=0;while(GOREV[s.gorev]&&GOREV[s.gorev][1](s))s.gorev++}
 if(!s.izgara){s.izgara=1;const B=s.bina;s.bina=[B[0]];B[0].x=HX;B[0].y=HY;s.enkaz=[];for(const b of B.slice(1)){let q=yasla(b.x,b.y,b.tip);if(!uygun(s.bina,kosk(s),0,...q,null,b.tip)){q=null;let m=1e9;const o=olc(kosk(s)),f=boy(b.tip)%2/2,n=Math.ceil(26*o);for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++){const[x,y]=dunyaN(i+f,j+f),d=uz(b,{x,y});if(d<m&&uygun(s.bina,kosk(s),0,x,y,null,b.tip)){m=d;q=[x,y]}}}if(q){b.x=q[0];b.y=q[1]}s.bina.push(b)}}
 // 29.12.2026: güverte binalara göre küçüldü. Eski yerleşim sığmaz, binalar önemine göre baştan dizilir
 if(!s.dar){s.dar=1;const B=s.bina;s.bina=[B[0]];s.enkaz=[];for(const b of B.slice(1).sort((p,q)=>(TIP[p.tip].tuzak?1:0)-(TIP[q.tip].tuzak?1:0)||SIRA.indexOf(p.tip)-SIRA.indexOf(q.tip))){const q=bosYer(s,null,b.tip);if(q)[b.x,b.y]=q;s.bina.push(b)}}
 // 29.12.2026: silahlar 2x2, tuzaklar 1x1 kareye indi, yeni ölçüde en yakın kareye oturur
 for(const b of s.bina.slice(1))[b.x,b.y]=yasla(b.x,b.y,b.tip);
 for(const b of[...s.bina].slice(1))if(!uygun(s.bina,kosk(s),b.id,b.x,b.y,null,b.tip)){const B=s.bina.filter(c=>c!==b),q=yakinYer(B,kosk(s),b)||bosYer({bina:B,enkaz:[]},null,b.tip,0,kosk(s));if(q)[b.x,b.y]=q}
 s.enkaz=(s.enkaz||[]).filter(e=>uygun(s.bina,kosk(s),0,e.x,e.y,null,'enkaz'))
 return s}
// deneme kolaylığı: k. köşkten başla
function ileriKur(k){const s=yeni();s.hz=s.dog;s.bina=[{id:1,tip:'kosk',sv:k,x:743,y:392,hp:1,depo:0}];s.sid=2;s.enkaz=[];const L=SIRA.flatMap(t=>Array.from({length:enK(k,t)},(_,i)=>[t,i])).sort((a,b)=>a[1]-b[1]);for(const[t,i]of L){const q=bosYer(s,null,t);if(q)s.bina.push({id:s.sid++,tip:t,sv:Math.max(1,k-1-i),x:q[0],y:q[1],hp:1,depo:TIP[t].u?20:0})}s.duvar=Array.from({length:duvarSay(k)},(_,i)=>Math.max(1,k-1-i%3));for(const t in s.ask)s.ask[t]=acikMi(s,t)?Math.max(1,k-1):1;s.kaptan.sv=Math.max(0,Math.min(10,k-4));if(k>4)s.usta=3;if(k>9)s.usta=4;enkazAt(s);enkazAt(s);const c=kapasite(s);Object.assign(s,{altin:Math.round(c*.8),kereste:Math.round(c*.75),inci:60,kupa:40*k,dalga:k+2,akin:150});{let y=tayfa(s);const koy=(t,o)=>{if(!acikMi(s,t))return;const n=Math.floor(Math.max(ASKER[t].yer,tayfa(s)*o)/ASKER[t].yer);if(n*ASKER[t].yer<=y){s.ordu[t]=n;y-=n*ASKER[t].yer}};koy('dalgic',.2);koy('tokmak',.2);koy('hekim',.1);koy('zipkinci',.1);koy('bombaci',.1);koy('barutcu',.05);koy('yagmaci',.08);koy('tufek',.3);s.ordu.kilic=y;let q=buyuYer(s);for(const t of['ofke','sifa','buz','yildirim','yildirim','yildirim','yildirim'])if(acikMi(s,t)&&q>=BUYU[t].yer){s.iksir[t]++;q-=BUYU[t].yer}}Object.assign(s.say,{topla:9,savun:6,baskin:5,yildiz:12,enkaz:1});while(GOREV[s.gorev]&&GOREV[s.gorev][1](s))s.gorev++;return s}
// ---- rakip gemi (bilgisayar)
const AD=['Kızıl Martı','Demir Yunus','Kara Mercan','Fırtına Hatun','Paslı Çapa','Tuzlu Kaptan','Mor Ahtapot','Gümüş Kanca'],ADE=['Red Gull','Iron Dolphin','Black Coral','Lady Tempest','Rusty Anchor','Salty Captain','Purple Squid','Silver Hook'];
// ordunun seviyesi: kışla ile en iyi üç askerin araştırması. Rakip geminin silahları buna göre seçilir, köşkü yeni yükselten tam gelişmiş gemiyle eşleşmez
const orduGuc=s=>{const L=Object.keys(ASKER).filter(t=>acikMi(s,t)).map(t=>s.ask[t]).sort((a,b)=>b-a).slice(0,3);return L.length?tsv(s,'kisla')*.45+L.reduce((a,b)=>a+b,0)/L.length*.55:1};
function rakip(s,zor){const k=kis(kosk(s)+(zor||0),1,EN),i=Math.floor(Math.random()*AD.length),G=kis(orduGuc(s)+(zor||0),Math.max(1,k-4),k),l=()=>kis(Math.round(G-.15+Math.random()*1.1),1,k),r={bina:[{id:1,tip:'kosk',sv:k,x:743,y:392}]};
 const T=['top','havan','zipkin','dokum','bicki','depo','kisla','arastirma','simya','revir','klan','tfici','tkatran','tag'].flatMap(t=>Array.from({length:enK(k,t)},(_,i)=>[t,i+Math.random()])).sort((a,b)=>a[1]-b[1]);
 for(const[t]of T){if(k===3&&TIP[t].atis&&r.bina.filter(b=>TIP[b.tip].atis).length>2)continue;const q=bosYer(r,null,t,TIP[t].tuzak?420:190);if(q)r.bina.push({id:r.bina.length+1,tip:t,sv:l(),x:q[0],y:q[1]})}
 const zayif=Math.floor(Math.random()*13),dn=duvarSay(k),duvar=Array.from({length:dn},(_,j)=>k<DUVAR_AC?0:Math.max(0,Math.min(k,Math.ceil(G+.2))-Math.floor(Math.random()*2)-(Math.min((j-zayif+dn)%dn,(zayif-j+dn)%dn)<dn/8?Math.ceil(k/3)+1:0)));   // her gemide zayıf bir kenar var
 const g=Math.round(ganBaz(k)*(.8+Math.random()*.35));const kln=k<3||Math.random()<.2?-1:Math.floor(Math.random()*KLAN.length),kb=r.bina.find(b=>b.tip==='klan'),des={};
 // klanı olan rakibin binasında destek askeri bekler
 if(kln>=0&&kb){let y=destekYer(kb.sv);const T=['kilic','tufek','tokmak','bombaci','zipkinci'].filter(t=>ASKER[t].k<=kb.sv);while(y>0){const L=T.filter(t=>ASKER[t].yer<=y),t=L[Math.floor(Math.random()*L.length)];des[t]=(des[t]||0)+1;y-=ASKER[t].yer}}
 return{ad:[AD[i],ADE[i]],klan:kln,destek:kln>=0&&kb?{o:des,sv:kb.sv}:null,sv:k,bina:r.bina,duvar,kap:k<4?0:kis(Math.ceil(G)-3-(Math.random()<.4?1:0),0,10),hz:k<2?0:Math.min(.45,.15+.04*k),altin:g,kereste:Math.round(g*(.7+Math.random()*.5)),kupa:18+6*(zor||0)}}
// ---- savaş: taraf 'saldir' (rakibe) ya da 'savun' (kendi gemimize)
const nokta=(x,y,G=KENAR)=>{let e=null,m=1e9;for(let i=0;i<G.length;i++){const[a,b]=G[i],[c,d]=G[(i+1)%G.length],t=kis(((x-a)*(c-a)+(y-b)*(d-b))/((c-a)*(c-a)+(d-b)*(d-b)),0,1),p={i,x:a+t*(c-a),y:b+t*(d-b)},q=Math.hypot(p.x-x,p.y-y);if(q<m){m=q;e=p}}e.uz=m;return e};
const icinde=(x,y,G=KENAR)=>{let c=false;for(let i=0,j=G.length-1;i<G.length;j=i++){const[a,b]=G[i],[e,d]=G[j];if(b>y!==d>y&&x<(e-a)*(y-b)/(d-b)+a)c=!c}return c};
// ---- günün denizi: hava her gün herkes için değişir, yalnız baskında işler. İki hafta içinde her hava gelir, arka arkaya aynısı gelmez
const DENIZ=['sakin','sis','lodos','firtina','dolunay'],denizGun=no=>{const h=JM.floor(no/5),L=[...DENIZ],r=tohumla(h*7919+13);for(let i=4;i>0;i--){const j=JM.floor(r()*(i+1));[L[i],L[j]]=[L[j],L[i]]}if(h>0){const o=no%5===0?denizGun(no-1):null;if(o===L[0])return L[1];if(no%5===1&&denizGun(no-1)===L[1])return L[0]}return L[no%5]};
function savas(bina,taraf,ek){const t=ek&&ek.tohum!=null?ek.tohum:JM.floor(JM.random()*2147483647),r=tohumla(t);return rastla(r,()=>{const w=savas0(bina,taraf,ek);w.tohum=t;w.rs=r;w.n=0;w.ak=0;w.log=[];return w})}
const ADIM=1/30,savasIlerle=(w,dt)=>rastla(w.rs,()=>savasIlerle0(w,dt));
// ekran her karede çağırır, savaş hep 1/30 saniyelik adımlarla ilerler
function savasAdim(w,dt){const o=[],T=w.oto;w.ak+=dt;while(w.ak>=ADIM-1e-9){w.ak-=ADIM;if(T){while(T.i<T.log.length&&T.log[T.i][0]<=w.n){const h=T.log[T.i++],a=hamle(T.s,w,h[1],h[2],h[3],h[4]);if(a&&a.sx!=null)o.push({o:'indi',a})}if(T.son!=null&&w.n>=T.son){w.bitti=true;w.ak=0;break}}for(const q of[...w.asker,...w.bekci,w.muhafiz])if(q){q.ox=q.x;q.oy=q.y}w.n++;o.push(...savasIlerle(w,ADIM));if(w.bitti){w.ak=0;break}}return o}
// oyuncunun baskındaki her hareketi: b asker, k kaptan, d klan desteği, y büyü, n nara. Kayda geçer
function hamle(s,w,h,t,x,y){x=JM.round(x||0);y=JM.round(y||0);const r=rastla(w.rs,()=>h==='b'?birak(s,w,t,x,y):h==='k'?kapBirak(s,w,x,y):h==='d'?destekBirak(s,w,x,y):h==='y'?buyuAt(s,w,t,x,y):h==='n'?nara(w):null);if(r)w.log.push(t?[w.n,h,t,x,y]:h==='n'?[w.n,h]:[w.n,h,0,x,y]);return r}
// saldıranın o anki gücü: sunucuya bu gider, baskın bundan yeniden kurulur
const kurulum=s=>({k:kosk(s),ks:tsv(s,'kisla'),rv:tsv(s,'revir'),o:{...s.ordu},b:{...s.iksir},a:{...s.ask},kp:kapHazir(s)?s.kaptan.sv:0,kl:s.klan&&destekDolu(s)?{sv:tsv(s,'klan'),o:{...s.destek.o}}:0});
function kurulumdan(q){const s=yeni(),B=(t,sv)=>sv&&s.bina.push({id:s.bina.length+90,tip:t,sv,x:0,y:0,hp:1,depo:0});s.bina=s.bina.filter(b=>b.tip==='kosk');s.bina[0].sv=q.k;B('kisla',q.ks);B('revir',q.rv);s.ders=0;Object.assign(s.ordu,q.o);Object.assign(s.iksir,q.b);Object.assign(s.ask,q.a);s.kaptan={...s.kaptan,sv:q.kp};if(q.kl){B('klan',q.kl.sv);s.klan={};s.destek={...bosDestek(),o:{...q.kl.o}}}return s}
// baskını kayıttan oynat: her=(w,olaylar) verilirse her adımda çağrılır (tekrar izleme). son: çekilme adımı
function oynat(q,r,log,ek){const s=kurulumdan(q),w=saldir(s,r,ek);let i=0;const en=ek&&ek.son!=null?ek.son:5400;while(!w.bitti&&w.n<en){while(i<log.length&&log[i][0]<=w.n){const h=log[i++];hamle(s,w,h[1],h[2],h[3],h[4])}w.n++;savasIlerle(w,ADIM)}while(!w.bitti&&i<log.length&&log[i][0]<=w.n){const h=log[i++];hamle(s,w,h[1],h[2],h[3],h[4])}return w}
function savas0(bina,taraf,ek){const tuzak=bina.filter(b=>b.sv>0&&TIP[b.tip].tuzak).map(b=>({tip:b.tip,sv:b.sv,x:b.x,y:b.y,dolu:true}));const B=bina.filter(b=>b.sv>0&&!TIP[b.tip].tuzak).map(b=>{const h=TIP[b.tip].hp*carp(b.sv);return{id:b.id,tip:b.tip,sv:b.sv,x:b.x,y:b.y,hp:h*(b.hp||1),max:h,bek:Math.random(),...cevirAl(b.cevir)}});
 const duvar=((ek&&ek.duvarlar)||[]).map((sv,i)=>{const A=KENAR[i],C=KENAR[(i+1)%KENAR.length],h=duvarHp(sv);return{i,sv,hp:h,max:h,x:(A[0]+C[0])/2,y:(A[1]+C[1])/2}});
 const kap=(ek&&ek.muhSv)||0,muhafiz=kap?(h=>({tip:'kaptan',x:bina[0].x,y:bina[0].y+100,ex:bina[0].x,ey:bina[0].y+100,hp:h,max:h,d:KAPTAN.d*kapGuc(kap),bek:0,vur:0,yon:1,f:0,atla:1}))(KAPTAN.hp*kapGuc(kap)*1.25):null;
 return Object.assign({taraf,bina:B,duvar,tuzak,muhafiz,bekci:[],nara:0,guc:1,asker:[],alanlar:[],ek:[],hazir:0,basladi:true,mermi:[],sure:taraf==='saldir'?120:90,t:0,bitti:false,yildiz:0,oran:0,ates:0,bekle:[]},ek)}
const BIR=t=>ASKER[t]||(t==='hayalet'?HAYALET:KAPTAN);
// kenarda yan yana dizil: aynı parçaya çıkanlar kenar boyunca açılır
function kenarYeri(w,p,ag){const A=KENAR[p.i],B=KENAR[(p.i+1)%KENAR.length],L=Math.hypot(B[0]-A[0],B[1]-A[1]),ux=(B[0]-A[0])/L,uy=(B[1]-A[1])/L,en=Math.max(1,Math.floor(Math.max(L*(ag?.7:.5),58)/23));
 const n=w.asker.filter(a=>a.hp>0&&a.k===p.i&&(ag||w.t-a.dt<2.2)).length,sira=Math.floor(n/(2*en+1)),m=n%(2*en+1),o=(m%2?1:-1)*Math.ceil(m/2)*23+(sira%2?11:0);return{x:p.x+ux*o,y:p.y+uy*o,sira:Math.min(sira,3)}}
// hedefin çevresinde boş bir yer seç: yakın dövüşen iki halka, tüfekçi uzak halka
const IRI={tokmak:1,dalgic:1,balon:1};
function yerSec(w,a,A){const h=a.h,R0=(h.tip==='kosk'?86:58)+(IRI[a.tip]?6:0),A_r=BIR(a.tip),H=A_r.uzak?[A_r.r*.8,A_r.r*.95]:A_r.ucar?[6,30,54]:[R0,R0+27,R0+54],ar=IRI[a.tip]||a.tip==='kaptan'?38:27,dolu=w.asker.filter(b=>b!==a&&b.hp>0&&b.h===h&&b.px!=null);let e=null,m=1e9;
 H.forEach((r,i)=>{const n=Math.floor(6.283*r/ar);for(let k=0;k<n;k++){const q=k/n*6.283+i*.2,x=h.x+Math.cos(q)*r,y=h.y+Math.sin(q)*r/1.5;if(dolu.some(b=>uz({x:b.px,y:b.py},{x,y})<ar*.86))continue;const c=uz(a,{x,y})+i*70+(icinde(x,y)?0:500);if(c<m){m=c;e=[x,y]}}});
 [a.px,a.py]=e||[h.x+(Math.random()-.5)*150,h.y+(Math.random()-.5)*90];a.vardi=false}
function indir(w,tip,x,y,sv){const dx=x,dy=y;const p=nokta(x,y),A=BIR(tip),c=tip==='kaptan'?kapGuc(sv):Math.pow(1.22,(sv||1)-1),m={x:743,y:400},u=Math.hypot(p.x-m.x,p.y-m.y);const a={tip,x:p.x,y:p.y,hp:A.hp*c,max:A.hp*c,d:A.d*c,bek:.2,atla:0,sx:p.x+(p.x-m.x)/u*82,sy:p.y+(p.y-m.y)/u*70+18,yon:p.x<743?1:-1,vur:0,f:Math.random()*6};a.k=p.i;a.dt=w.t;const D=w.duvar[p.i],ag=!!(D&&D.hp>0),q=kenarYeri(w,p,ag),o=ag?13+q.sira*15:-q.sira*16;a.x=q.x+(p.x-m.x)/u*o;a.y=q.y+(p.y-m.y)/u*o*.8;a.sv=sv||1;
 // ağ yoksa ya da kesildiyse (uçan için hep) güvertenin içine de inilir: binaların dibine değil
 if(w.taraf==='saldir'&&(!ag||A.ucar)&&icinde(dx,dy)&&p.uz>12){for(let q=Math.min(p.uz,150);q>0;q-=8){const X=p.x+(dx-p.x)/p.uz*q,Y=p.y+(dy-p.y)/p.uz*q;if(!w.bina.some(b=>b.hp>0&&uz(b,{x:X,y:Y})<(b.tip==='kosk'?120:88))){a.x=X+Math.random()*16-8;a.y=Y+Math.random()*10-5;break}}}
 w.asker.push(a);return a}
function savasIlerle0(w,dt){const o=w.ek,DZ=w.deniz;w.ek=[];if(w.bitti)return o;if(!w.basladi){w.hazir-=dt;if(w.hazir>0)return o;w.basladi=true}w.t+=dt;w.sure-=dt;w.ates=Math.max(0,w.ates-dt);w.nara=Math.max(0,w.nara-dt);const NR=w.nara>0?1.5:1;
 w.bekle=w.bekle.filter(b=>{if(b.t>w.t)return true;indir(w,b.tip,b.x,b.y,b.sv);return false});
 const sag=w.bina.filter(b=>b.hp>0);
 // büyü alanları: içindekine her adımda işler
 for(const z of w.alanlar){z.t-=dt;for(const a of w.asker)if(a.hp>0&&uz(a,z)<z.alan){if(z.tip==='sifa')a.hp=Math.min(a.max,a.hp+(a.max*.075+12*z.g)*dt);else if(z.tip==='ofke')a.ofke=.25;else if(z.tip==='sis')a.sis=.25}}w.alanlar=w.alanlar.filter(z=>z.t>0);
 for(const a of w.asker){if(a.hp<=0)continue;if(a.atla<1){a.atla=Math.min(1,a.atla+dt/.5);continue}const A=BIR(a.tip);if(a.omur!=null&&(a.omur-=dt)<=0){a.hp=0;a.dustu=1;o.push({o:'dus',x:a.x,y:a.y-20});continue}a.ofke=Math.max(0,(a.ofke||0)-dt);a.sis=Math.max(0,(a.sis||0)-dt);const OF=a.ofke>0,GU=a.d*NR*(OF?1.6:1),HI=A.v*(a.yavas>0?.38:1)*(OF?1.35:1)*(DZ==='lodos'?1.12:1);
  if(a.tut>0){a.tut-=dt;a.yur=false;continue}if(a.yavas>0)a.yavas-=dt;a.bek-=dt*(OF?1.2:1);a.vur=Math.max(0,a.vur-dt);if(a.iyi&&a.hp<a.max)a.hp=Math.min(a.max,a.hp+a.max*a.iyi*dt);
  // hekim: en yaralı arkadaşa gider, çevresindekileri iyileştirir
  if(A.iyi){const L=w.asker.filter(b=>b!==a&&b.hp>0&&b.atla>=1&&b.tip!=='hekim');if(!L.length){a.yur=false;continue}const h=L.sort((p,q)=>(p.hp/p.max)*160+uz(a,p)*.5-(q.hp/q.max)*160-uz(a,q)*.5)[0],u=uz(a,h);if(Math.abs(h.x-a.x)>4)a.yon=h.x>a.x?1:-1;if(u>78){const d=Math.hypot(h.x-a.x,h.y-a.y)||1;a.x+=(h.x-a.x)/d*HI*dt;a.y+=(h.y-a.y)/d*HI*dt;a.yur=true}else a.yur=false;const c=a.max/A.hp;let n=0;for(const b of L)if(b.hp<b.max&&uz(a,b)<A.r){b.hp=Math.min(b.max,b.hp+A.iyi*c*dt);n++}if(n&&a.bek<=0){a.bek=1.1;a.vur=.4;o.push({o:'iyi',x:h.x,y:h.y})}continue}
  const M=yakinBekci(w,a);if(M&&!A.ucar&&!A.patlar&&uz(a,M)<Math.max(A.r+16,66)){a.yon=M.x>a.x?1:-1;a.yur=false;if(a.bek<=0){a.bek=A.ara;a.vur=.28;vurA(M,GU,o);o.push({o:'vur',tip:a.tip,x:M.x,y:M.y-20})}continue}
  if(!a.h||a.h.hp<=0){let L=A.hedef==='savunma'?sag.filter(b=>TIP[b.tip].atis&&b.hp>0):A.hedef==='kaynak'?sag.filter(b=>(TIP[b.tip].u||b.tip==='depo')&&b.hp>0):[];if(!L.length)L=sag.filter(b=>b.hp>0);a.h=L.sort((p,q)=>uz(a,p)-uz(a,q))[0];if(!a.h)continue;a.px=null}
  const h=a.h,u=uz(a,h),men=A.r+(h.tip==='kosk'?52:h.tip==='canavar'?70:22);if(Math.abs(h.x-a.x)>4)a.yon=h.x>a.x?1:-1;
  const D=A.ucar?null:w.duvar[a.k];if(D&&D.hp>0&&!a.ic&&!(A.uzak&&u<=men)){a.yur=false;if(a.bek<=0){a.bek=A.ara;a.vur=.28;if(A.patlar){patla(w,a,A,o,D);continue}const d=GU*(a.tip==='tokmak'?3:a.tip==='dalgic'?1.6:a.tip==='kaptan'?2:1);D.hp=Math.max(0,D.hp-d);D.sars=.2;o.push({o:'vur',tip:A.uzak?'kilic':a.tip,x:a.x,y:a.y-12});if(!D.hp)o.push({o:'duvar',x:D.x,y:D.y})}continue}
  if(a.px==null)yerSec(w,a,A);const yd=uz(a,{x:a.px,y:a.py});if(yd<9)a.vardi=true;else if(yd>30)a.vardi=false;
  if(!a.vardi){const d=Math.hypot(a.px-a.x,a.py-a.y)||1;let vx=(a.px-a.x)/d,vy=(a.py-a.y)/d;for(const b of w.asker)if(b!==a&&b.hp>0&&b.atla>=1){const q=Math.hypot(a.x-b.x,a.y-b.y);if(q<26&&q>.1&&!b.vardi){vx+=(a.x-b.x)/q*.6;vy+=(a.y-b.y)/q*.6}}const vh=Math.hypot(vx,vy)||1;if(vh>1.25){vx/=vh/1.25;vy/=vh/1.25}a.x+=vx*HI*dt;a.y+=vy*HI*dt;a.yur=true}
  else{a.yur=false;if(a.bek<=0){a.bek=A.ara;a.vur=.28;if(A.patlar){patla(w,a,A,o);continue}const kt=A.kat&&(TIP[h.tip].u||h.tip==='depo')?A.kat:1;if(A.uzak)w.mermi.push({k:A.uzak,x:a.x+a.yon*16,y:a.y-26,h,d:GU,alanB:A.alan,t:0,s:A.uzak==='bomba'?.55:u/620});else vurB(w,h,GU*kt,o);o.push(A.ucar?{o:'patla',x:h.x,y:h.y-20,b:1,k:1}:{o:'vur',tip:a.tip,x:h.x,y:h.y})}}}
 // üst üste binenleri hafifçe ayır
 {const L=w.asker.filter(a=>a.hp>0&&a.atla>=1&&!(w.duvar[a.k]&&w.duvar[a.k].hp>0)&&!(a.tut>0));for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const a=L[i],b=L[j];if((a.tip==='balon')!==(b.tip==='balon'))continue;const dx=a.x-b.x,dy=(a.y-b.y)*1.5,r=IRI[a.tip]||IRI[b.tip]?28:21;if(Math.abs(dx)>r||Math.abs(dy)>r)continue;const q=Math.hypot(dx,dy);if(q>=r)continue;const g=(r-q)*Math.min(.5,dt*5),ux=q>.1?dx/q:Math.cos(i*2.4),uy=q>.1?dy/q:Math.sin(i*2.4);a.x+=ux*g;a.y+=uy*g/1.5;b.x-=ux*g;b.y-=uy*g/1.5}}
 for(const t of w.tuzak){if(!t.dolu)continue;const b=w.asker.find(a=>a.hp>0&&a.atla>=1&&a.yur&&!BIR(a.tip).ucar&&uz(a,t)<42);if(!b)continue;t.dolu=false;const T=TIP[t.tip].tuzak,L=w.asker.filter(a=>a.hp>0&&a.atla>=1&&!BIR(a.tip).ucar&&uz(a,t)<T.alan).sort((p,q)=>uz(p,t)-uz(q,t));
  if(T.d)for(const a of L)vurA(a,T.d*Math.pow(1.27,t.sv-1),o);if(T.yavas)for(const a of L)a.yavas=T.yavas+t.sv*.25;if(T.tut)for(const a of L.slice(0,3+Math.floor(t.sv*.7)))a.tut=T.tut+t.sv*.15;o.push({o:'tuzak',tip:t.tip,x:t.x,y:t.y,alan:T.alan})}
 for(const M of[w.muhafiz,...w.bekci]){if(!M||M.hp<=0)continue;if(M.icerde){if(!w.alarm&&w.asker.some(a=>a.hp>0&&a.atla>=1&&!(a.sis>0)&&uz(a,M)<300)){w.alarm=1;o.push({o:'bekci',x:M.x,y:M.y})}if(w.alarm&&(M.bek-=dt)<=0){M.icerde=0;M.bek=.4;o.push({o:'cikti',x:M.x,y:M.y})}continue}const MA=M.tip==='kaptan'?KAPTAN:ASKER[M.tip],MR=MA.uzak?MA.r*.85:50;if(M.don>0)M.don-=dt;else{M.bek-=dt;M.vur=Math.max(0,M.vur-dt);const H=w.asker.filter(a=>a.hp>0&&a.atla>=1&&!(a.sis>0)&&!BIR(a.tip).ucar&&uz(a,M)<300&&uz(a,{x:M.ex,y:M.ey})<380).sort((p,q)=>uz(p,M)-uz(q,M))[0],hx=H?H.x:M.ex,hy=H?H.y:M.ey,u=uz(M,{x:hx,y:hy});if(Math.abs(hx-M.x)>4)M.yon=hx>M.x?1:-1;if(u>(H?MR:8)){const d=Math.hypot(hx-M.x,hy-M.y);M.x+=(hx-M.x)/d*MA.v*dt;M.y+=(hy-M.y)/d*MA.v*dt;M.yur=true}else{M.yur=false;if(H&&M.bek<=0){M.bek=MA.ara;M.vur=.28;vurA(H,M.d,o);o.push(MA.uzak?{o:'isabet',x:H.x,y:H.y-22}:{o:'vur',tip:M.tip,x:H.x,y:H.y-20})}}}}
 for(const b of sag){const S=TIP[b.tip].atis,SR=S?S.r*(DZ==='sis'?.85:1):0;if(b.don>0){b.don-=dt;continue}if(!S||b.hp<=0)continue;b.bek-=dt;if(b.bek>0)continue;const L=w.asker.filter(a=>a.hp>0&&a.atla>=1&&!(a.sis>0)&&(S.hava||!BIR(a.tip).ucar)&&uz(a,b)<SR&&uz(a,b)>=(S.min||0)).sort((p,q)=>uz(p,b)-uz(q,b));if(!L.length)continue;b.bek=S.ara;const h0=L[0],iska=DZ==='firtina'&&(b.at_=(b.at_||b.id%5)+1)%5===0,h=iska?{x:h0.x+46,y:h0.y+30,tip:h0.tip}:h0,u=uz(h,b);b.at=.25;b.yon=h.x>b.x?1:-1;
  w.mermi.push({k:b.tip,x:b.x+b.yon*26,y:b.y-(b.tip==='zipkin'?64:32),h:S.alan?{x:h.x,y:h.y}:h,d:S.d*Math.pow(1.27,b.sv-1)*w.guc*(BIR(h.tip).ucar?S.hava||1:IRI[h.tip]?S.iri||1:1),alan:S.alan,iska,t:0,s:b.tip==='havan'?1:u/520+.05});o.push({o:'ates',tip:b.tip,x:b.x+b.yon*36,y:b.y-(b.tip==='zipkin'?64:34)})}
 for(const m of w.mermi){m.t+=dt/m.s;if(m.t<1)continue;if(m.iska){o.push({o:'iska',x:m.h.x,y:m.h.y});continue}if(m.k==='kursun')vurB(w,m.h,m.d,o);else if(m.k==='zipkin2'){vurB(w,m.h,m.d,o);o.push({o:'isabet',x:m.h.x,y:m.h.y-22})}else if(m.k==='bomba'){for(const b of w.bina)if(b.hp>0&&(b===m.h||uz(b,m.h)<m.alanB+34))vurB(w,b,m.d*(b===m.h?1:.6),o);o.push({o:'patla',x:m.h.x,y:m.h.y-10,b:1,k:1})}else if(m.alan){for(const a of w.asker)if(a.hp>0&&a.atla>=1&&uz(a,m.h)<m.alan)vurA(a,m.d,o);o.push({o:'patla',x:m.h.x,y:m.h.y,b:1})}else{vurA(m.h,m.d,o);o.push({o:'isabet',x:m.h.x,y:m.h.y-22})}}
 w.mermi=w.mermi.filter(m=>m.t<1);for(const b of w.bina)if(b.at)b.at=Math.max(0,b.at-dt);
 const SB=w.bina,top=SB.reduce((a,b)=>a+b.max,0),kal=SB.reduce((a,b)=>a+Math.max(0,b.hp),0),yik=SB.filter(b=>b.hp<=0).length;w.oran=1-kal/top;const kosku=w.bina[0].hp<=0,y=(w.oran>=.5?1:0)+(kosku?1:0)+(yik===SB.length?1:0);if(y>w.yildiz){w.yildiz=y;o.push({o:'yildiz',y})}
 const canli=w.asker.some(a=>a.hp>0&&a.tip!=='hekim')||w.bekle.length;
 if(w.taraf==='saldir'){if(w.bina.every(b=>b.hp<=0)||w.sure<=0||(w.kalan<=0&&!canli&&!w.kapVar&&!w.destekVar))w.bitti=true}else if(!canli||w.sure<=0||kosku)w.bitti=true;
 if(w.bitti)o.push({o:'son'});return o}
function vurB(w,b,d,o){if(b.hp<=0)return;b.hp-=d;b.sars=.2;if(b.hp<=0){b.hp=0;o.push({o:'yikil',x:b.x,y:b.y-30,tip:b.tip})}}
function vurA(a,d,o){if(a.hp<=0)return;a.hp-=d;a.kiz=.15;if(a.hp<=0){a.hp=0;o.push({o:'dus',x:a.x,y:a.y-20})}}
// barutçu: ağın dibinde ya da binanın yanında patlar. Ağa çok ağır, binaya hafif
function patla(w,a,A,o,D){const c=a.d;a.hp=0;a.dustu=1;for(const d of w.duvar)if(d.hp>0&&(d===D||uz(d,a)<A.patlar)){d.hp=Math.max(0,d.hp-c*(d===D?6:3));d.sars=.25;if(!d.hp)o.push({o:'duvar',x:d.x,y:d.y})}for(const b of w.bina)if(b.hp>0&&uz(b,a)<A.patlar)vurB(w,b,c,o);o.push({o:'patla',x:a.x,y:a.y-10,b:1})}
// büyü: w.iksir'den düşer, dokunulan yere iner
function buyuAt(s,w,t,x,y){if(!BUYU[t]||w.bitti||!(w.iksir&&w.iksir[t]>0))return false;w.iksir[t]--;w.basladi=true;s.say.buyu=(s.say.buyu||0)+1;buyuEt(w,t,x,y,s.ask[t]);return true}
function buyuEt(w,t,x,y,sv){const B=w.deniz==='dolunay'?{...BUYU[t],alan:Math.round(BUYU[t].alan*1.2)}:BUYU[t],g=Math.pow(1.22,sv-1),o=w.ek,Y={x,y};o.push({o:'buyu',tip:t,x,y,alan:B.alan});
 if(t==='yildirim'){for(const b of w.bina)if(b.hp>0&&uz(b,Y)<B.alan+22){b.don=Math.max(b.don||0,1);vurB(w,b,B.d*carp(sv)*(b.tip==='kosk'?.55:1),o)}for(const M of bekciler(w))if(uz(M,Y)<B.alan+30)vurA(M,B.d*1.3*carp(sv),o)}
 else if(t==='buz'){const n=B.sn+.22*sv;for(const b of w.bina)if(b.hp>0&&uz(b,Y)<B.alan+22)b.don=n;for(const M of bekciler(w))if(uz(M,Y)<B.alan+30)M.don=n;w.alanlar.push({tip:t,x,y,t:n,top:n,alan:B.alan,g})}
 else if(t==='dalga'){for(const d of w.duvar)if(d.hp>0&&uz(d,Y)<B.alan){d.hp=Math.max(0,d.hp-B.d*carp(sv));d.sars=.3;if(!d.hp)o.push({o:'duvar',x:d.x,y:d.y})}for(const q of w.tuzak)if(q.dolu&&uz(q,Y)<B.alan)q.dolu=false}
 else if(t==='hayalet'){const n=B.n+Math.floor(sv/3);for(let i=0;i<n;i++){const u=i/n*6.283,c=g;w.asker.push({tip:t,sv,x:x+Math.cos(u)*34,y:y+Math.sin(u)*20,hp:HAYALET.hp*c,max:HAYALET.hp*c,d:HAYALET.d*c,bek:.3+Math.random()*.3,atla:1,yon:1,vur:0,f:Math.random()*6,k:-1,dt:w.t,omur:13+sv*.4})}}
 else{const n=B.sn+(t==='sis'?.2*sv:.15*sv);w.alanlar.push({tip:t,x,y,t:n,top:n,alan:B.alan,g})}}
// oyuncunun kendi atışı (savunmada): dokunulan yere gülle
const kirik=w=>{const L=w.bina.filter(b=>b.tip==='depo');return L.length?L.filter(b=>b.hp<=0).length/L.length:0};   // ambarların kaçta kaçı kırıldı
function kaptan(w,x,y,sv){if(w.ates>0||w.bitti)return false;w.ates=1.05;w.mermi.push({k:'havan',x:w.bina[0].x,y:w.bina[0].y-150,h:{x,y},d:25*Math.pow(1.3,sv-1),alan:75,t:0,s:.36});return true}
function akinKur(s){olcekle(olc(kosk(s)),s.duvar.length);const w=savas(s.bina,'savun',{bekci:s.klan?bekciYap(s.bina,s.destek.o,destekSv(s),K_G(tsv(s,'kisla'))):[],duvarlar:s.duvar,muhSv:kapHazir(s)?s.kaptan.sv:0}),n=s.dalga,k=kosk(s),say=Math.min(6+2*k,3+Math.floor(n*.6)+(k-1));const p=KENAR.map((_,i)=>i).sort(()=>Math.random()-.5);let t=1;for(let i=0;i<say;i++){const e=KENAR[p[Math.floor(i/4)%p.length]];const tip=k>=11&&i%17===16?'dalgic':k>=5&&i%8===0?'barutcu':k>=3&&i%6===5?'tokmak':k>=7&&i%7===3?'bombaci':k>=4&&i%5===1?'yagmaci':k>=9&&i%14===9?'zipkinci':k>=2&&i%3===2?'tufek':'kilic';w.bekle.push({t:t+=i%4===3?3.2:.55,tip,x:e[0]+Math.random()*30-15,y:e[1]+Math.random()*20-10,sv:Math.max(1,k-1+(k>5)+(k>11)-(tip==='zipkinci'||tip==='dalgic'?3:0))})}w.say=say;return w}
const akinAra=s=>kosk(s)<3?240:1200;   // korsan akını oyun açıkken kaç saniyede bir
function akinSon(s,w){for(const M of w.bekci)if(M.hp<=0&&s.destek.o[M.tip]>0&&!--s.destek.o[M.tip])delete s.destek.o[M.tip];for(const b of w.bina){const q=bul(s,b.id);if(q)q.hp=kis(b.hp/b.max,.02,1)}s.dalga++;sayac(s,'savun');if(w.bina[0].hp>0&&w.oran<.4)sayac(s,'puskurt');s.akin=akinAra(s);s.kalkan=0;if(w.muhafiz&&w.muhafiz.hp<=0)kapDus(s);const iyi=w.bina[0].hp>0&&w.oran<.4,n=Math.round(ganBaz(kosk(s))*(iyi?.12:.03)),r={iyi,altin:0,kereste:0};r.altin=ekle(s,'altin',n);r.kereste=ekle(s,'kereste',n);if(!iyi){const c=Math.round(s.altin*.05);s.altin-=c;r.kayip=c}if(kirik(w)){const c=Math.round(s.altin*.04*kirik(w));s.altin-=c;r.hazine=c}if(!iyi){s.akin=akinAra(s)+1800;s.kalkan=1}return r}
function saldir(s,r,ek){if(s.zirh>0)s.zirh=Math.max(0,s.zirh-3600);if(s.kalkan){s.kalkan=0;s.akin=Math.min(s.akin,90)}olcekle(olc(r.sv),r.duvar.length);s.sonOrdu={...s.ordu};if(buyuDolu(s))s.sonBuyu={...s.iksir};return savas(r.bina,'saldir',{r,deniz:ek&&ek.deniz||null,tohum:ek?ek.tohum:null,bekci:r.destek?bekciYap(r.bina,r.destek.o,r.destek.sv,K_G(r.destek.sv)):[],destekVar:!!s.klan&&destekDolu(s)>0,destekN:destekDolu(s),guc:AYAR.guc[r.sv],duvarlar:r.duvar,muhSv:r.kap,kapVar:kapHazir(s),hazir:30,basladi:false,iksir:{...s.iksir},ordu:{...s.ordu},kalan:orduYer(s),hepsi:orduYer(s)})}
// bir dokunuş bir kayık: kalabalık tayfada kayığa birkaç kişi biner
const kayik=(w,tip)=>ASKER[tip].yer>1?1:Math.max(1,Math.ceil(w.hepsi/16));
function birak(s,w,tip,x,y){const A=ASKER[tip],ks=tsv(s,'kisla');if(ks<A.k||!w.ordu[tip]||w.bitti)return null;w.basladi=true;const iyi=tsv(s,'revir')/100;let ilk=null;for(let n=kayik(w,tip);n>0&&w.ordu[tip]>0;n--){w.ordu[tip]--;w.kalan-=A.yer;const a=indir(w,tip,x,y,s.ask[tip]);const kg=K_G(ks);a.hp*=kg;a.max*=kg;a.d*=kg;a.iyi=iyi;ilk=ilk||a}return ilk}
function kapBirak(s,w,x,y){if(!w.kapVar||w.bitti)return null;w.basladi=true;w.kapVar=false;const a=indir(w,'kaptan',x,y,s.kaptan.sv);a.iyi=tsv(s,'revir')/100;w.kap=a;w.naraVar=true;return a}
function nara(w){if(!w.naraVar||!w.kap||w.kap.hp<=0||w.kap.atla<1||w.bitti)return false;w.naraVar=false;w.nara=6;w.kap.hp=Math.min(w.kap.max,w.kap.hp+w.kap.max*.4);return true}
// günün ilk 5 baskını tam ganimet, sonrası %35. Oynamak yasaklanmaz ama kaynak da şişmez. Köşk 3'ten önce sınır yok
const baskinKalan=s=>{const g=SAAT.gun();return kosk(s)<3?99:TAM_BASKIN-(s.gb&&s.gb.g===g?s.gb.n:0)};function baskinPay(s,w){if(w.r.ozel||w.ekl&&w.ekl.antren)return 1;const n=baskinKalan(s),g=SAAT.gun();if(w.yildiz)s.gb={g,n:s.gb&&s.gb.g===g?s.gb.n+1:1};return n>0?1:FAZLA_PAY}
function saldirSon(s,w){s.iksir=Object.assign(sifirla(BUYU),w.iksir);if(w.kap&&w.kap.hp<=0)kapDus(s);olcekle(olc(kosk(s)),s.duvar.length);const tam=baskinPay(s,w),c=tam*Math.min(1,w.oran*.7+w.yildiz*.1)*(w.deniz==='sakin'?1.2:1)*(1+.01*kgv(s,'ganimet')),r={yildiz:w.yildiz,oran:w.oran,donen:0,giden:0,tam};for(const t in ASKER){const D=w.asker.filter(a=>a.tip===t&&!a.klan),c=D.filter(a=>a.hp>0).length;s.ordu[t]=(w.ordu[t]||0)+c;r.donen+=c;r.giden+=D.length-c}r.g=Math.round(w.r.altin*c);r.k=Math.round(w.r.kereste*c);if(kirik(w)&&w.r.hz){r.hazine=Math.round(w.r.altin*w.r.hz*kirik(w)*tam);r.g+=r.hazine}r.altin=ekle(s,'altin',r.g);r.kereste=ekle(s,'kereste',r.k);kumKoy(s,r,w);r.kupa=w.r.ozel?0:w.yildiz?w.r.kupa*w.yildiz/3|0:-Math.min(s.kupa,8);s.kupa+=r.kupa;r.inci=w.yildiz===3&&!w.r.ozel?sansInci(s,'uc',3):0;sayac(s,'baskin');sayac(s,'yildiz',w.yildiz);sayac(s,'yagma',r.altin+r.kereste);if(w.yildiz===3)sayac(s,'uc');s.say.kupaEn=Math.max(s.say.kupaEn||0,s.kupa);r.yb=yildizEkle(s,w.yildiz);s.rakip=null;return r}
// ---- klan hayatı: ortak araştırma (s.kg), yardım dokunuşu, dükkân. Savaşın içine hiçbiri girmez
function kgv(s,k){return s.kg&&s.klan?JM.min(10,s.kg[k]||0):0}
const SURE_=(t,v)=>v<2?4:sure(t,v),insaTaban=.5;   // sunucu bir işin en az bu payı kadar sürdüğünü bekler: Defter, klan araştırması ve yardım birlikte en çok bu kadar kısaltır
const insaSure=(s,t,v)=>kisalt(s,JM.max(1,JM.round(sure(t,v)*(1-.01*kgv(s,'insa'))))),bagisFiyat=s=>JM.round(yildizOdul(s)*.05);
// gelen yardım sayısı işe bir kez işlenir: her yardım işin %2'si, en az 5 saniye
function yardimIsle(s,L){let n=0;for(const y of L){const i=s.isler.find(i=>String(i.id)===y.isi&&i.yi);if(!i||i.yno&&y.no<i.yno)continue;if(i.yno!==y.no){i.yno=y.no;i.ys=0}const d=y.say-(i.ys||0);if(d>0){i.ys=y.say;i.kal=JM.max(1,i.kal-d*JM.max(5,i.top*.02));n+=d}}return n}
const dukHiz=top=>JM.max(30,JM.min(7200,top*.25));function dukkanVer(s,ne,mal,gn){const g=gn==null?SAAT.gun():gn;if(ne==='kese')return odulVer(s,0,.6);if(ne==='inci')return odulVer(s,5,0,'dukkan',g);if(ne==='kalkan'){inciKoy(s,(mal?'mal':'duk')+'kalkan',0,g);s.zirh=JM.min(ZIRH_EN,(s.zirh||0)+14400);return{}}if(ne==='ordu'){inciKoy(s,(mal?'mal':'duk')+'ordu',0,g);for(const e of s.egitim)e.kal=0;return{}}if(ne==='hiz'){inciKoy(s,(mal?'mal':'duk')+'hiz',0,g);const i=s.isler.filter(i=>!String(i.id).startsWith('e_')).sort((a,b)=>b.kal-a.kal)[0];if(i)i.kal=JM.max(1,i.kal-dukHiz(i.top));return{}}return{}}
// ---- deniz yolu (Köşk 5): ticaret kasabasına manga ya da gemi yollanır. Fiyat her gün herkes için aynı değişir, yoldaki olay seferin tohumundan gelir
// hikâye adasına yollanan tayfanın süresi: d deniz (0-2), j sıra (0-7). 30 dakikadan 5 saate
const adaSure=(d,j)=>[1800,7200,12600][d]+j*600;
const SEFER_AC=5,SEFER_GUN=3,YOL={guvenli:{sure:5400,olay:.35},kestirme:{sure:2700,olay:.95}},SEFER={manga:{yuk:1,sure:1,yer:12},gemi:{yuk:3,sure:2.2,yer:99}};
// 1 altın kaç kereste eder: .7 ile 1.45 arası. İki günden biri bir yana, öteki öbür yana yatkın
const kasabaFiyat=g=>{const r=tohumla(g*6113+29),u=r();return JM.round(100*(g%2?.7+.3*u:1.08+.37*u))/100},MALLAR=['inci','hiz','ordu','kalkan'],gununMali=g=>MALLAR[JM.floor(tohumla(g*271+5)()*4)],malFiyat=(s,m)=>JM.round(yildizOdul(s)*({inci:1.6,hiz:.9,ordu:.7,kalkan:1.1}[m]));
const yukEn=(s,t)=>JM.round(yildizOdul(s)*1.2*SEFER[t].yuk),seferKalan=s=>{const g=JM.floor(Date.now()/864e5);return s.sfg&&s.sfg.g===g?JM.max(0,SEFER_GUN-s.sfg.n):SEFER_GUN};
// manganın askerleri: ordudan en güçlü 12 yer. Gemi giderse bütün ordu
function mangaSec(s,t){const o={};let y=SEFER[t].yer;for(const q of Object.keys(ASKER).filter(q=>s.ordu[q]>0).sort((a,b)=>ASKER[b].yer-ASKER[a].yer))for(let i=s.ordu[q];i>0&&ASKER[q].yer<=y;i--){o[q]=(o[q]||0)+1;y-=ASKER[q].yer}return o}
function seferEngel(s,t,mal,yuk){if(kosk(s)<SEFER_AC)return'kosk';if(s.sefer)return'yolda';if(!seferKalan(s))return'gun';if(!Object.keys(mangaSec(s,t)).length)return'ordu';if(!(yuk>0)||s[mal]<yuk||yuk>yukEn(s,t))return'yuk';return''}
function seferYolla(s,t,yol,mal,yuk,tohum,deniz){if(seferEngel(s,t,mal,yuk))return false;const r=tohumla(tohum),Y=YOL[yol],g=JM.floor(Date.now()/864e5),sr=JM.round(Y.sure*SEFER[t].sure*(deniz==='lodos'?.85:1)/(s.hz?HIZLI:1)),ol=r()<Y.olay+(deniz==='firtina'?.15:0)?{at:.3+.4*r(),tip:r()<(yol==='kestirme'?.62:.3)?'korsan':r()<(deniz==='firtina'?.8:.45)?'firtina':r()<.5?'sandik':'batik',s:r()}:null;s[mal]-=yuk;s.sfg={g,n:s.sfg&&s.sfg.g===g?s.sfg.n+1:1};s.sefer={tur:t,yol,mal,yuk,ilk:yuk,t:0,sure:sr,olay:ol,durum:'yol',o:mangaSec(s,t),tohum};return true}
// zaman ilerler: olay yerine gelince durur. Oyuncu bakmazsa bir dakika sonra (oyun kapalıyken de) tayfa kendi başının çaresine bakar
function seferIlerle(s,dt){const q=s.sefer;if(!q)return null;if(q.durum==='yol'){const e=q.olay&&!q.olay.bit?q.olay.at*q.sure:1e9;q.t+=dt;if(q.t>=e){q.bek=q.t-e;q.t=e;q.durum='olay';if(q.bek<60)return{tip:'olay',olay:q.olay.tip};}else if(q.t>=q.sure){q.t=q.sure;q.durum='kasaba';return{tip:'kasaba'}}else return null}
 if(q.durum==='olay'){q.bek+=dt;if(q.bek>=60){const k=q.bek-60,r=seferSec(s,'oto');if(k>0){const z=seferIlerle(s,k);if(z)z.oto=r;return z||{tip:'oto',r}}return{tip:'oto',r}}}return null}
// olayda seçim. korsan: haraç, kaç, savaş (sonucu ekran verir). fırtına: yükü at, dayan. sandık ve batık: al ya da geç
function seferSec(s,ne,kazandi){const q=s.sefer;if(!q||q.durum!=='olay')return null;const o=q.olay,u=o.s,once=q.yuk,r={tip:o.tip,ne};const kes=p=>{q.yuk=JM.round(q.yuk*(1-p))};
 if(o.tip==='korsan'){if(ne==='harac')kes(.3);else if(ne==='kac'){r.iyi=u<.55;if(!r.iyi)kes(.45)}else if(ne==='savas'){r.iyi=!!kazandi;if(kazandi)q.yuk=JM.round(q.yuk+q.ilk*.25);else kes(.5)}else{r.iyi=u<.5;kes(r.iyi?.1:.35)}}
 else if(o.tip==='firtina'){if(ne==='at')kes(.2);else{r.iyi=u<(ne==='dayan'?.55:.5);if(!r.iyi)kes(.4)}}
 else if(o.tip==='sandik'){r.iyi=ne!=='gec';if(r.iyi)q.yuk=JM.round(q.yuk+q.ilk*.2)}else{r.iyi=ne!=='gec'&&u<.7;if(ne!=='gec'){if(r.iyi){q.yuk=JM.round(q.yuk+q.ilk*.35)}else q.sure+=30}}
 r.fark=q.yuk-once;o.bit=1;q.durum='yol';q.bek=0;return r}
// kasabada: yükü öteki mala çevir ya da olduğu gibi geri getir. Dönüş konvoyla, güvenli
function seferSat(s,cevir,g){const q=s.sefer;if(!q||q.durum!=='kasaba')return null;const f=kasabaFiyat(g),m=cevir?(q.mal==='altin'?'kereste':'altin'):q.mal,n=JM.round(cevir?(q.mal==='altin'?q.yuk*f:q.yuk/f):q.yuk);s.sefer=null;return{mal:m,n,al:ekle(s,m,n)}}
const korsanGemi=(k,t)=>{const v=JM.max(2,k-2),r=rastla(tohumla(t),()=>rakip(kurulumdan({k:v,ks:v,rv:0,o:{},b:{},a:Object.fromEntries(Object.keys(ASKER).map(q=>[q,JM.max(1,v-1)])),kp:0,kl:0}),0)),n={top:0,zipkin:0};r.bina=r.bina.filter(b=>b.tip==='kosk'||n[b.tip]!=null&&++n[b.tip]<=(b.tip==='top'?2:1)).map((b,i)=>({...b,id:i+1,sv:JM.max(1,b.sv-1)}));return{...r,ad:['Korsan gemisi','Pirate ship'],klan:-1,destek:null,kap:0,hz:0,altin:0,kereste:0,kupa:0,duvar:r.duvar.map(()=>0),ozel:'pusu'}};
// ---- gemi süsleri ve hayvanlar: güç vermez. İnciyle ya da sezon yolundan gelir. Hayvan 4 saatte bir küçük hediye bulur
const SUS={papagan:['hayvan',120],maymun:['hayvan',160],kedi:['hayvan',120],yunus:['burun',90],aslan:['burun',220],fenerler:['isik',80],flama:['bayrak',60]},HEDIYE_ARA=14400,susVar=(s,k)=>!!(s.sus&&s.sus.var[k]),susTakili=(s,y)=>s.sus?s.sus.tak[y]||null:null;
function susVer(s,k){s.sus=s.sus||{var:{},tak:{},hed:0};s.sus.var[k]=1;s.sus.tak[SUS[k][0]]=k}
function susAl(s,k){if(!SUS[k]||susVar(s,k)||s.inci<SUS[k][1])return false;inciKoy(s,'sus',-SUS[k][1],k);susVer(s,k);return true}
function susTak(s,k){if(!susVar(s,k))return false;const y=SUS[k][0];s.sus.tak[y]=s.sus.tak[y]===k?null:k;return true}
const hayvanHazir=s=>!!susTakili(s,'hayvan')&&Date.now()/1000-(s.sus.hed||0)>HEDIYE_ARA;function hayvanAl(s){if(!hayvanHazir(s))return null;s.sus.hed=Date.now()/1000;return odulVer(s,0,.12)}
// ---- Mor Reis sezonu: 28 gün. Günlük görev puanı sezon yolunda birikir, 100 puan bir basamak. Son hafta Mor Reis'in gemisi gelir
const SEZ_GUN=28,SEZ_BAS=20815,SEZ_EN=20,sezNo=g=>JM.floor((g-SEZ_BAS)/SEZ_GUN),sezKalan=g=>SEZ_GUN-((g-SEZ_BAS)%SEZ_GUN+SEZ_GUN)%SEZ_GUN;
const sezOdul=i=>i===5?{sus:'fenerler'}:i===10?{sus:'yunus'}:i===15?{sus:'flama'}:i===20?{sus:'papagan'}:i%4===0?{inci:3}:{kat:.35+.05*i};
function sezBak(s,g){const n=sezNo(g);if(!s.sez||s.sez.no!==n)s.sez={no:n,puan:0,g:-1,gp:0,al:0,reis:0};if(!s.gun)return s.sez;const z=s.sez,p=gunPuan(s);if(z.g!==s.gun.no){z.g=s.gun.no;z.gp=0}if(p>z.gp){z.puan+=p-z.gp;z.gp=p}if(defterAcik(s))z.dsv=JM.max(z.dsv||0,sezSv(s));return z}
const sezSv=s=>s.sez?JM.min(SEZ_EN,JM.floor(s.sez.puan/100)):0;
// sıradaki basamağın ödülü. Süs zaten varsa yerine 10 inci
function sezAl(s){const z=s.sez;if(!z||z.al>=sezSv(s))return null;const i=++z.al,o=sezOdul(i);if(o.sus){if(susVar(s,o.sus)){inciKoy(s,'sezon',10,z.no*100+i);return{i,inci:10}}susVer(s,o.sus);return{i,sus:o.sus}}return{i,...odulVer(s,o.inci||0,o.kat||0,'sezon',z.no*100+i)}}
// ---- Kaptan Defteri (defter-1, 30.12.2026): 30 gün, tek ödeme. Bütün sayılar burada; uzaktan ayardaki "defter" bölümü ezer (oyun-ayar.json).
// gun ve hemen yalnız yazı ve ay hesabı içindir: 30 günü ve 100 inciyi satın alma sunucusu verir, ikisi birlikte değişmeli.
// suslar: 12 ay (ocak = ilk). Ayın süsü oyuncuda varsa listede sıradaki, hepsi varsa susYerine kadar inci.
const DEFTER0={gun:30,hiz:15,kumbara:10,hemen:100,sezInci:150,susYerine:10,suslar:['aslan','kedi','yunus','maymun','flama','papagan','fenerler','aslan','kedi','yunus','maymun','flama']},DEFTER={...DEFTER0},DEF_PAY=[5,5,10,10,10,15,15,20,20,40],DEF_ENCOK={gun:366,hiz:90,kumbara:100,hemen:1e4,sezInci:1e4,susYerine:1e3};
function defterAyar(o){Object.assign(DEFTER,DEFTER0);if(!o||typeof o!=='object')return DEFTER;for(const k in DEF_ENCOK){const v=o[k];if(Number.isInteger(v)&&v>=0&&v<=DEF_ENCOK[k])DEFTER[k]=v}if(Array.isArray(o.suslar)&&o.suslar.length===12)DEFTER.suslar=o.suslar.map((k,i)=>typeof k==='string'&&Object.hasOwn(SUS,k)?k:DEFTER0.suslar[i]);return DEFTER}
// saat dışarıdan gelir (oyun.js → KABUK.saat): simdi() sunucunun saati ya da bilinmiyorsa null, gun() gün numarası
let SAAT={simdi:()=>null,gun:()=>JM.floor(Date.now()/864e5)};const saatKur=o=>{SAAT=o};
// s.kd {bitis, acik, kum:{no,altin,kereste}, hazir:{altin,kereste}}. Sunucu saati bilinmiyorsa telefonun saatine bakılmaz, sunucunun son yanıtı (acik) geçerlidir
const kdAl=s=>s.kd||(s.kd={bitis:0,acik:0,kum:null,hazir:{altin:0,kereste:0}});
function defterAcik(s){const d=s.kd;if(!d||!d.acik||!d.bitis)return false;const t=SAAT.simdi();return t==null||t<d.bitis}
// sunucunun "haklar" yanıtı. bitis 0: kapalı
function defterHak(s,bitis){if(!bitis&&!s.kd)return false;const d=kdAl(s),e=d.bitis+'|'+d.acik;d.bitis=bitis||0;d.acik=bitis?1:0;return e!==d.bitis+'|'+d.acik}
// inşaat ve araştırma yalnız başlarken kısalır: süren işe ve bitmiş Defter'e dokunmaz
function kisalt(s,t){return defterAcik(s)?JM.max(1,JM.round(t*(100-DEFTER.hiz)/10)/10):t}
function arSure(s,v){return kisalt(s,askSure(v))}
// ücretli sıra: çift basamakta inci (toplam tam sezInci), tek basamakta bedava sıranın ölçeğinde altın ve kereste
const defOdul=i=>{if(i%2)return{kat:.35+.05*i};const b=n=>JM.round(DEFTER.sezInci*DEF_PAY.slice(0,n).reduce((a,x)=>a+x,0)/150);return{inci:b(i/2)-b(i/2-1)}};
// Defter açıkken geçilen basamak, Defter bitse de o sezon alınabilir (z.dsv). z.dal: alınan ücretli basamak
const defSv=s=>!s.sez?0:defterAcik(s)?sezSv(s):JM.min(s.sez.dsv||0,sezSv(s)),defBekler=s=>JM.max(0,defSv(s)-(s.sez&&s.sez.dal||0)),sonDefter=s=>(s.satin||[]).filter(e=>e.u==='kaptandefteri30'&&!e.iade).pop();
const inciVer=(s,n,i)=>{inciKoy(s,'defter',n,s.sez.no*100+i);const e=sonDefter(s);if(e)e.ek+=n};   // Defter'den gelen inci alıma yazılır ki iadede geri alınabilsin
function defAl(s){if(!defBekler(s))return null;const z=s.sez,i=z.dal=(z.dal||0)+1,o=defOdul(i);if(o.inci!=null){inciVer(s,o.inci,i);return{i,inci:o.inci}}const n=JM.round(yildizOdul(s)*o.kat),h=kdAl(s).hazir,r={i,altin:ekle(s,'altin',n),kereste:ekle(s,'kereste',n)};r.kalan=n-r.altin+n-r.kereste;h.altin+=n-r.altin;h.kereste+=n-r.kereste;return r}
// yağma kumbarası: ganimetten kesilmez, üstüne birikir. Sezon değişince "hazir" olur, ambara sığmayan orada bekler
function kumBak(s){const d=s.kd;if(!d||!d.kum||d.kum.no===sezNo(SAAT.gun()))return false;d.hazir.altin+=d.kum.altin;d.hazir.kereste+=d.kum.kereste;d.kum=null;return true}
function kumKoy(s,r,w){if(!defterAcik(s)||w.ekl&&w.ekl.antren)return;const a=JM.round(r.g*DEFTER.kumbara/100),k=JM.round(r.k*DEFTER.kumbara/100);if(a+k<1)return;kumBak(s);const d=kdAl(s),q=d.kum||(d.kum={no:sezNo(SAAT.gun()),altin:0,kereste:0});q.altin+=a;q.kereste+=k;r.kum=[a,k]}
function kumVar(s){const h=s.kd&&s.kd.hazir;return!!h&&(h.altin>=1||h.kereste>=1)}
function kumSigar(s){const c=kapasite(s),h=s.kd&&s.kd.hazir;return!!h&&['altin','kereste'].some(k=>h[k]>=1&&c-s[k]>=1)}
function kumAl(s){kumBak(s);if(!kumVar(s))return null;const h=s.kd.hazir,r={};for(const k of['altin','kereste']){const e=s[k];ekle(s,k,h[k]);const n=s[k]-e;h[k]=h[k]-n<.5?0:h[k]-n;r[k]=JM.round(n)}r.kalan=JM.round(h.altin+h.kereste);return r}
// ayın süsü: ay UTC. null: hepsi oyuncuda
const aySus=(s,t)=>{const m=new Date(t).getUTCMonth();for(let i=0;i<12;i++){const k=DEFTER.suslar[(m+i)%12];if(!susVar(s,k))return k}return null};
// pencerede yazan süs: Defter açıkken o alımın verdiği, değilken şimdi alınırsa gelecek olan
const defSus=(s,t)=>{const e=defterAcik(s)&&sonDefter(s);return e?e.sus||null:aySus(s,t)};
// satın alma sunucusunun teslim satırı, inci işlendikten SONRA çağrılır (kabuk-magaza.js). bitis: Defter'in yeni sonu, t: şimdi.
// "iade" satırının numarası alımla aynı kökten gelir (X-1 alım, X-2 iade): iadede o alımdan sonradan kazanılan inci de geri gider, sıfırın altına inilmez
function satinIsle(s,x,bitis,t){const no=String(x.no).replace(/-\d+$/,''),L=s.satin||(s.satin=[]),e=L.find(q=>q.no===no),r={};
 if(x.neden==='iade'){if(e&&!e.iade){e.iade=1;e.geri=JM.min(s.inci,e.ek);inciKoy(s,'iade',-e.geri,no);r.geri=e.geri;if(e.u==='kaptandefteri30'&&s.sez&&!bitis)s.sez.dsv=0}return r}
 if(x.neden==='iade_geri'){if(e&&e.iade){e.iade=0;if(e.geri)inciKoy(s,'satek',e.geri,no+':g')}return r}
 if(e||!['usta','kaptandefteri30'].includes(x.neden)||!(x.inci>=0))return r;const y={no,u:x.neden,ek:0};L.push(y);if(L.length>24)L.shift();
 // Usta Sözleşmesi, 3. usta zaten varken geldiyse o usta için ödenen inci geri verilir
 if(y.u==='usta'){if(s.usta>2){y.ek=s.u3==null?USTA_ESKI:s.u3;inciKoy(s,'satek',y.ek,no+':u');s.u3=0;r.ustaGeri=y.ek}return r}
 // alım anı: yeni alımda bitiş eksi 30 gün. Süren Defter'in üstüne alındıysa eski alım ile eski bitiş arasında bir an; o aralıkta şimdiye bakılır
 const g=DEFTER.gun*864e5,ust=bitis?bitis-g:t,eski=s.kd&&s.kd.bitis||0,alt=eski&&JM.abs(ust-eski)<6e4?eski-g:ust;y.t=JM.min(ust,JM.max(alt,t));
 const k=aySus(s,y.t);if(k){susVer(s,k);y.sus=r.sus=k}else{y.ek+=DEFTER.susYerine;inciKoy(s,'satek',DEFTER.susYerine,no+':s');r.susInci=DEFTER.susYerine}return r}
const maceraGemi=(s,t,zor,kap)=>({...rastla(tohumla(t*17+kosk(s)),()=>rakip(s,zor)),kap,klan:-1,destek:null,altin:0,kereste:0,kupa:0,ozel:'macera'});   // hikâye haritasındaki kaleler (macera.js)
const reisAcik=(s,g)=>kosk(s)>=3&&sezKalan(g)<=7&&!(s.sez&&s.sez.reis),reisGemi=(s,g)=>{const r=rastla(tohumla(sezNo(g)*31+kosk(s)),()=>rakip(s,0));return{...r,ad:['Mor Reis','Captain Violet'],kap:JM.max(1,JM.min(10,kosk(s)-2)),klan:32,altin:0,kereste:0,kupa:0,ozel:'reis'}};
// batık dalışı: günde bir, 12 kum yığınından 5'i açılır. Yalnız altın ve kereste çıkar
const dalisKur=t=>{const r=tohumla(t),L=['altin','altin','altin','kereste','kereste','kereste','sandik','yengec','yengec','bos','bos','hava'];for(let i=11;i>0;i--){const j=JM.floor(r()*(i+1));[L[i],L[j]]=[L[j],L[i]]}return L};
// ---- gerçek oyuncuya baskın (30.12.2026): sunucu yedekteki gemiden savunmayı kendisi kurar, baskını kayıttan oynatıp sonucu kendisi bulur
const BASKIN_AC=4,ZIRH_SAAT=[0,8,12,16],tamS=(v,a,b)=>{v=JM.round(+v);return v>=a&&v<=b?v:v>b?b:a};
function savunma(v){if(!v||!Array.isArray(v.bina))return null;const kb=v.bina.find(b=>b&&b.tip==='kosk'),k=tamS(kb&&kb.sv,1,EN),n=duvarSay(k),duvar=Array.from({length:n},(_,i)=>k<DUVAR_AC?0:tamS(v.duvar&&v.duvar[v.duvar.length===n?i:i*(v.duvar.length||1)/n|0],0,k)),bina=[{id:1,tip:'kosk',sv:k,x:743,y:392,...cevirAl(kb&&kb.cevir)}],say={};olcekle(olc(k),n);
 for(const b of v.bina){if(!b||b.tip==='kosk'||!Object.hasOwn(TIP,b.tip)||!(b.sv>0))continue;const x=JM.round(+b.x),y=JM.round(+b.y);if(!(JM.abs(x)<4e3&&JM.abs(y)<4e3)||!icinde(x,y))continue;if((say[b.tip]=(say[b.tip]||0)+1)>enK(k,b.tip))continue;bina.push({id:bina.length+1,tip:b.tip,sv:tamS(b.sv,1,k),x,y,...cevirAl(b.cevir)})}
 const kl=bina.find(b=>b.tip==='klan'),des={};let y=kl?destekYer(kl.sv):0;if(kl&&v.destek&&v.destek.o)for(const t in ASKER)for(let i=tamS(v.destek.o[t],0,9);i>0&&ASKER[t].yer<=y;i--){des[t]=(des[t]||0)+1;y-=ASKER[t].yer}
 const g=ganBaz(k),pay=u=>JM.round(JM.min(g*.9,.16*JM.max(0,+v[u]||0))),pa=[pay('altin'),pay('kereste')];
 return{klan:-1,destek:Object.keys(des).length?{o:des,sv:kl.sv}:null,sv:k,bina,duvar,kap:k<KAPTAN.ac?0:tamS(v.kaptan&&v.kaptan.sv,0,JM.max(0,k-KAPTAN.ac+1)),hz:bina.some(b=>b.tip==='depo')?JM.min(.45,.15+.04*k):0,altin:JM.round(g*.5)+pa[0],kereste:JM.round(g*.45)+pa[1],pay:pa,kupa:20}}
// saldıranın yolladığı güç oyunun izin verdiğini aşıyorsa kırpılır
function kurulumTemiz(q){if(!q||typeof q!=='object')return null;const k=tamS(q.k,1,EN),r={k,ks:tamS(q.ks,0,k),rv:tamS(q.rv,0,k),o:{},b:{},a:{},kp:tamS(q.kp,0,JM.max(0,k-KAPTAN.ac+1)),kl:0};let y=enK(k,'kisla')*K_T(r.ks),b=enK(k,'simya')*buyuEn(k);
 for(const t in ASKER){r.a[t]=tamS(q.a&&q.a[t],1,k);const n=tamS(q.o&&q.o[t],0,99);r.o[t]=JM.min(n,JM.floor(y/ASKER[t].yer));y-=r.o[t]*ASKER[t].yer}for(const t in BUYU){r.a[t]=tamS(q.a&&q.a[t],1,k);r.b[t]=JM.min(tamS(q.b&&q.b[t],0,9),JM.floor(b/BUYU[t].yer));b-=r.b[t]*BUYU[t].yer}
 if(q.kl&&q.kl.o){const sv=tamS(q.kl.sv,1,k),o={};let d=destekYer(sv);for(const t in ASKER){const n=JM.min(tamS(q.kl.o[t],0,9),JM.floor(d/ASKER[t].yer));if(n){o[t]=n;d-=n*ASKER[t].yer}}if(Object.keys(o).length)r.kl={sv,o}}return r}
function logTemiz(l){if(!Array.isArray(l)||l.length>500)return null;let n=0;for(const h of l){if(!Array.isArray(h)||h.length<2||h.length>5||!Number.isInteger(h[0])||h[0]<n||h[0]>5400||!'bkdyn'.includes(h[1])||h[1].length!==1)return null;n=h[0];if(h[1]==='b'&&!Object.hasOwn(ASKER,h[2])||h[1]==='y'&&!Object.hasOwn(BUYU,h[2]))return null;if(h[1]!=='n'&&!(JM.abs(h[3])<6e3&&JM.abs(h[4])<6e3))return null}return l}
// deniz canavarı: köşke göre güçlenir, puanı köşkten bağımsız kalır (herkesin vuruşu klana benzer katkı verir)
const CANAVAR=['ahtapot','yilan','yengec'],canavarGemi=(k,tur,t)=>{const r=rastla(tohumla(t),()=>rakip(kurulumdan({k,ks:k,rv:0,o:{},b:{},a:Object.fromEntries(Object.keys(ASKER).map(t=>[t,k])),kp:0,kl:0}),0)),n={top:0,havan:0,zipkin:0};
 r.bina=r.bina.filter(b=>b.tip==='kosk'||n[b.tip]!=null&&++n[b.tip]<=(b.tip==='top'?3:1)).map((b,i)=>({...b,id:i+1,tip:i?b.tip:'canavar',sv:i?JM.max(1,k-1):k}));return{...r,ad:[['Koca Ahtapot','Deniz Yılanı','Dev Yengeç'][tur],['Giant Octopus','Sea Serpent','Giant Crab'][tur]],klan:-1,destek:null,kap:0,hz:0,altin:0,kereste:0,kupa:0,duvar:r.duvar.map(()=>0),ozel:'canavar',canavar:tur}},canavarPuan=w=>JM.round(2000*(1-JM.max(0,w.bina[0].hp)/w.bina[0].max))+w.bina.slice(1).filter(b=>b.hp<=0).length*40;
// bilgisayar gemisi: aynı tohum her yerde aynı gemiyi kurar
const botGemi=(q,zor,t)=>rastla(tohumla(t),()=>rakip(kurulumdan(q),zor)),payC=w=>JM.min(1,w.oran*.7+w.yildiz*.1);
// ---- açık deniz (Cem, 30.12.2026: Rise of Kingdoms gibi büyük harita, herkesin gemisi görünür, hedef haritadan seçilir). Yerler telefonda ve sunucuda aynı hesaplanır
// DNZ.W dünyanın kenarı. Ortada kasaba, çevresi güvenli su: demir atılmaz, saldırılmaz. MENZIL içindeki gemiye saldırılır, uzaktakine önce yelken açılır. HIZ saniyede kaç birim: menzil dışındaki gemiye 2-5 dakikada, haritanın öbür ucuna 25 dakikada varılır
const DNZ={W:6000,KAS:[3000,3000],GUVEN:430,MENZIL:560,HIZ:4,HUC:300,FARK:2,KENAR:170},kare_=(a,b,c,d)=>(a-c)*(a-c)+(b-d)*(b-d);
// 24 ada tek yol üstünde: Mercan güneyden kasabaya, Buz kasabadan kuzeybatıya, Gün Batımı kuzeydoğudan kasabaya
const DADA=(()=>{const L=[];for(let d=0;d<3;d++)for(let j=0;j<8;j++){const u=j/7,r=d===1?800+1680*u:2480-1680*u,o=[90,208+24*u,302+36*u][d],a=(o+(j===(d===1?0:7)?0:(j%2?1:-1)*(9+7000/r)))*PI2/360;L.push([JM.round(3000+r*JM.cos(a)),JM.round(3000+r*JM.sin(a))])}return L})();
// 25 klan limanı: altın açıyla dışarı doğru serpilir, adalara ve birbirine yaklaşan yer atlanır
const DLIMAN=(()=>{const L=[];for(let ar=620;L.length<25&&ar>300;ar-=40){L.length=0;for(let i=0;i<900&&L.length<25;i++){const r=1000+1.9*i,a=i*2.399963,x=JM.round(3000+r*JM.cos(a)),y=JM.round(3000+r*JM.sin(a));if(x<420||y<420||x>5580||y>5580||DADA.some(q=>kare_(x,y,q[0],q[1])<330*330)||L.some(q=>kare_(x,y,q[0],q[1])<ar*ar))continue;L.push([x,y])}}return L})();
const DYER={kasaba:[3000,3000],batik:[3560,5080],sise:[3170,5560]};
// buraya demir atılır mı
// Dünya gemi sayısıyla dışarı doğru büyür (Cem, 30.12.2026): her basamak dört yana DGEN birim ekler, eski yerler değişmez. g: basamak. Son basamak da dolunca yeni dünya açılır
const DGEN=900,DGEN_EN=5,dunyaKap=g=>JM.round(400*JM.pow((DNZ.W+2*g*DGEN)/DNZ.W,2)),dunyaGen=n=>{let g=0;while(g<DGEN_EN&&n>dunyaKap(g))g++;return g},hBas=k=>k<3?0:k<5?1:k<7?2:k<9?3:k<12?4:5;
const denizUygun=(x,y,g=0)=>x>=DNZ.KENAR-g*DGEN&&y>=DNZ.KENAR-g*DGEN&&x<=DNZ.W-DNZ.KENAR+g*DGEN&&y<=DNZ.W-DNZ.KENAR+g*DGEN&&kare_(x,y,3000,3000)>=DNZ.GUVEN*DNZ.GUVEN&&!DADA.some(q=>kare_(x,y,q[0],q[1])<150*150)&&!DLIMAN.some(q=>kare_(x,y,q[0],q[1])<125*125)&&kare_(x,y,...DYER.batik)>=110*110&&kare_(x,y,...DYER.sise)>=90*90;
// (cx,cy) çevresinde boş yer: önce tam orası, sonra genişleyen halka. dolu: başka gemilerin yerleri
const denizYer=(cx,cy,r0,t,dolu,g=0)=>{const r=tohumla(t);for(let i=0;i<160;i++){const q=i?r0+i*9*r():0,a=PI2*r(),x=JM.round(cx+(r0||i?q*JM.cos(a):0)),y=JM.round(cy+(r0||i?q*JM.sin(a):0));if(denizUygun(x,y,g)&&!dolu.some(d=>kare_(x,y,d[0],d[1])<135*135))return[x,y]}return null};
// bilgisayar gemileri: her karede en çok bir tane, her gün yenilenir. Kasabaya yaklaştıkça zorlaşır
const denizNpc=(dunya,gun,i,j,g=0)=>{const n=DNZ.W/DNZ.HUC,e=g*DGEN/DNZ.HUC;if(!(i>=-e&&j>=-e&&i<n+e&&j<n+e)||i!==JM.floor(i)||j!==JM.floor(j))return null;const r=tohumla(JM.imul(dunya*7919+gun*104729+i*613+j*31,2654435761)),v=r(),x=JM.round((i+.2+.6*r())*DNZ.HUC),y=JM.round((j+.2+.6*r())*DNZ.HUC),u=r(),t=r()*2147483647|0;if(v>.52||!denizUygun(x,y,g))return null;const yk=JM.min(1.2,JM.sqrt(kare_(x,y,3000,3000))/3000),zor=u<.15+.45*yk?-1:u<.62+.25*yk?0:1;return{id:i+'_'+j,x,y,zor,seed:t}};
const denizUzak=(a,b)=>JM.sqrt(kare_(a[0],a[1],b[0],b[1])),denizSure=(a,b)=>JM.max(3,JM.round(denizUzak(a,b)/DNZ.HIZ));
// ---- profil (Cem, 30.12.2026): resim ve çerçeve. Açılan geri gitmez (s.pf.R, s.pf.C). Yalnız görünüş, güç vermez
// koşul: basta n (hediye olarak seçilmediyse köşk n), asker, kosk n, reis, sus ad, ada n, yildiz n, baskin n, lig n, klan
const PF_BAS=[0,10,12],PF_R=[['basta',3],...Object.keys(ASKER).slice(1).map(t=>['asker',t]),['basta',4],['reis'],['basta',5],['sus','papagan'],['sus','maymun'],['sus','kedi'],['ada',8],['yildiz',100],['ada',16],['ada',24]],
 PF_C=[['basta',0],['baskin',10],['lig',1],['lig',2],['lig',3],['lig',4],['kosk',7],['kosk',10],['klan'],['kosk',13]];
const pfYeni=()=>({ad:'',r:-1,c:-1,R:[],C:[],hos:0,yeni:0});
const pfOldu=(s,[t,n])=>t==='basta'?s.pf.hos>0&&kosk(s)>=n:t==='asker'?acikMi(s,n):t==='kosk'?kosk(s)>=n:t==='reis'?!!(s.sez&&s.sez.reis):t==='sus'?susVar(s,n):t==='ada'?!!(s.mc&&Object.keys(s.mc.y||{}).filter(k=>s.mc.y[k]>0).length>=n):t==='yildiz'?(s.say.yildiz||0)>=n:t==='baskin'?(s.say.baskin||0)>=n:t==='lig'?(s.lig||0)>=n:!!s.klan;
// yeni açılanları deftere yazar, listesini döndürür: [['r',no],['c',no]]
function pfBak(s){const q=s.pf,Y=[];if(!q||s.ders)return Y;PF_R.forEach((k,i)=>{if(!q.R.includes(i)&&pfOldu(s,k)){q.R.push(i);Y.push(['r',i])}});PF_C.forEach((k,i)=>{if(!q.C.includes(i)&&pfOldu(s,k)){q.C.push(i);Y.push(['c',i])}});return Y}
function pfHos(s,r){const q=s.pf;if(q.hos||!PF_BAS.includes(r))return false;q.hos=1;q.r=r;q.c=0;if(!q.R.includes(r))q.R.push(r);if(!q.C.includes(0))q.C.push(0);return true}
Object.assign(K,{pfOldu,baskinKalan,TAM_BASKIN,ganimetPay:s=>baskinKalan(s)>0?1:FAZLA_PAY,adaSure,ISTUR,KOSK_S,URET,gunUret,ganBaz,isPara,ambarK,sureInci,kaynakInci,BEDAVA_SN,talim,talimK,akinAra,baskinKalan,TAM_BASKIN,FAZLA_PAY,HIZLI,ENKAZ_ARA,dukHiz,inciKoy,inciSn,talimSn,enK,sansInci,SANS,SANS_GUN,INK_EN,SURE_,kapSure,insaTaban,hBas,DGEN,DGEN_EN,dunyaKap,dunyaGen,PF_BAS,PF_R,PF_C,pfYeni,pfBak,pfHos,gorevIl,DNZ,DADA,DLIMAN,DYER,denizUygun,denizYer,denizNpc,denizUzak,denizSure,DEFTER,defterAyar,saatKur,defterAcik,defterHak,arSure,defOdul,defSv,defBekler,defAl,kumBak,kumVar,kumSigar,kumAl,aySus,defSus,satinIsle,maceraGemi,SUS,susVar,susTakili,susVer,susAl,susTak,hayvanHazir,hayvanAl,SEZ_EN,sezNo,sezKalan,sezOdul,sezBak,sezSv,sezAl,reisAcik,reisGemi,dalisKur,SEFER_AC,SEFER_GUN,YOL,SEFER,kasabaFiyat,gununMali,malFiyat,yukEn,seferKalan,mangaSec,seferEngel,seferYolla,seferIlerle,seferSec,seferSat,korsanGemi,CANAVAR,canavarGemi,canavarPuan,kgv,insaSure,bagisFiyat,yardimIsle,dukkanVer,odulVer,DENIZ,BASKIN_AC,ZIRH_SAAT,savunma,kurulumTemiz,logTemiz,botGemi,payC,denizGun,savasAdim,ADIM,hamle,kurulum,kurulumdan,oynat,tohumla,rastla,HAFTA_N,HAFTA_PUAN,HAFTA_INCI,haftaBak,haftaAl,sayac,GUNLUK,GUN_SANDIK,gunBak,gunN,gunPuan,gunAl,hediyeAl,BASARI,BAS_INCI,basDeger,basHazir,basAl,limanBekleyen,limanAcik,kaynakTeklif,kaynakAl,ZIRH,ZIRH_EN,zirhAl,defterYaz,bosDestek,BUST,KLAN,KLAN_F,KLAN_EN,DESTEK_BEK,destekYer,destekSv,destekDolu,destekTip,destekEngel,destekIste,destekBirak,bekciler,YILDIZ_N,yildizOdul,sandikYer,yildizEkle,sandikAl,klanAd,klanBust,klanKur,klanKatil,klanAyril,bustSec,PAY,icKenar,AYAR,orduGuc,RES,EGIT,BUYU,HAYALET,BIR,GORUNUS,buyuEn,buyuYer,buyuDolu,buyuSira,buyuAt,buyuEt,elde,kuy,acikMi,birakHazir,orduYer,sirada,egitFiyat,egitKal,egitEngel,egit,egitSil,egitInci,egitBitir,doldur,eksik,oneri,carp,K_G,KAPTAN,kapEn,kapFiyat,kapSure,kapGuc,kapHazir,kapEngel,kapYap,kapBirak,nara,K_T,kayik,bosYer,HC,HX,HY,boy,kare,dunyaN,yasla,golgede,KENAR0,olc,duvarSay,mesgul,USTA,ustaAl,askEn,askFiyat,askSure,askEngel,askYap,enkazOdul,enkazFiyat,enkazAt,enkazSil,enK,acilan,uygun,duvarFiyat,duvarHp,duvarEngel,duvarYap,DUVAR_AC,tasiKayit,ileriKur,kirik,asama,olcekle,kis,KENAR,TIP,SIRA,ASKER,EN,GOREV,yeni,kosk,bul,kac,tsv,isi,enT,kapasite,uretim,bdepo,tayfa,fiyat,sure,yeter,engel,yukselt,bosYer,kur,tasi,ekle,topla,inciFiyat,bitir,gorevAl,ilerle,yokken,rakip,nokta,icinde,savas,indir,savasIlerle,kaptan,akinKur,akinSon,saldir,birak,saldirSon});
})(typeof module!=='undefined'?module.exports:(window.Kale={}));

export default module.exports;
