// Takip: oyunun tek gönderme işlevi KABUK.olay(tür, veri) (Onur, 30.12.2026). Tarayıcıda yalnız ana adreste çalışır (KABUK.izle). Olay listesi: kabuk/OLAYLAR.md
// Kuyruk telefonda durur, internet yokken birikir, toplu gider. Uç adresi ayardan (ayar.json "takipUcu" ya da uzaktan "takip.uc"): boşken hiçbir şey gönderilmez, telefonda da saklanmaz.
// IP ve reklam kimliği okunmaz. Reklam izni gereken ülkede oyuncu hayır dediyse hiçbir olay gönderilmez.
(function(){'use strict';
const B=window.KABUK;if(!B||!B.yerel&&!B.izle)return;
const D=window.DEPO,oku=k=>{try{return JSON.parse(D.getItem(k))}catch{return null}},yaz=(k,v)=>D.setItem(k,JSON.stringify(v));
const AB='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789',rast=n=>[...crypto.getRandomValues(new Uint8Array(n))].map(x=>AB[x%AB.length]).join('');
const EN=2000,uc=()=>String(B.ayar.takipUcu||B.uz('takip.uc','')||'').replace(/\/?$/,'/').replace(/^\/$/,''),izin=()=>B.izin?B.izin.takip():undefined;
let K=null,Q=[],paket=null,hazir=false,uzakBitti=false,kirli=false,gidiyor=false,beklet=0,ust=0,ayar={gondermeSn:20,anSn:30,paketOlay:200,govde:60000,kapali:[]},ayarSoruldu=false;
const dinleyen=[];
// K: {u,anahtar,no,ilk,adim:{ad:1},bek:[açılış adımları]}
function kur(){if(hazir)return;K=oku('kb_iz');if(!K||!K.u||!K.anahtar)K={u:rast(20),anahtar:rast(32),no:0,ilk:Date.now(),son:Date.now(),adim:{},bek:[]};const q=oku('kb_kuyruk');hazir=true;if(q){paket=q.p||null;Q=(q.q||[]).concat(Q)}yaz('kb_iz',K)}
const sakla=()=>{if(!hazir||!kirli)return;kirli=false;if(uc()&&(Q.length||paket))yaz('kb_kuyruk',{p:paket,q:Q});else if(D.getItem('kb_kuyruk'))D.removeItem('kb_kuyruk')};
// ---- olay
B.olay=(tur,veri)=>{try{
 const e={...(veri||{}),tur:String(tur),zaman:Date.now()};for(const f of dinleyen)try{f(e)}catch{}
 // o anki kaynaklar, köşk ve ordu her olayda (dinleyenlere, yani Firebase, Meta ve TikTok'a gitmez). ekonomi kendi bakiyesini taşır
 if(e.tur!=='ekonomi'){const d=B.anlik();if(d)e.durum=d}
 if(izin()===0||ayar.kapali.includes(e.tur)||uzakBitti&&!uc())return;
 Q.push(e);if(Q.length>EN)Q.splice(0,Q.length-EN);kirli=true;if(Q.length>=ayar.paketOlay/2)yolla()}catch{}};
B.olayDinle=f=>dinleyen.push(f);
async function post(ad,g,ms){const c=new AbortController(),z=setTimeout(()=>c.abort(),ms||15000);try{const r=await fetch(uc()+ad,{method:'POST',headers:{'content-type':'application/json'},credentials:'omit',body:typeof g==='string'?g:JSON.stringify(g),signal:c.signal,keepalive:ad==='an'});return{d:r.status,j:await r.json().catch(()=>null)}}catch{return{d:0}}finally{clearTimeout(z)}}
// oyunun o anki durumu: kanca (kabuk-kanca.js) doldurur
B.durum=()=>({});B.anlik=()=>null;B.ekranSure=()=>0;B.ekranYeni=()=>{};
const UA=navigator.userAgent,TEL={os:(/Android [\d.]+/.exec(UA)||[(/OS (\d+_\d+)/.exec(UA)||[])[1]&&'iOS '+/OS (\d+_\d+)/.exec(UA)[1].replace('_','.')])[0]||'',model:(/Android [\d.]+; ([^;)]+?)( Build|\))/.exec(UA)||[])[1]||(/iPhone|iPad/.exec(UA)||[''])[0]};
const zarf=()=>{const b=B.bilgi,d=B.durum(),i=izin(),kim=oku('kale_kimlik');return{u:K.u,anahtar:K.anahtar,simdi:Date.now(),platform:B.platform,derleme:b.derleme,surum:b.surum,oyun_paketi:B.ayar.surum,...(i===undefined?{}:{izin:i}),...(kim&&kim.id?{oyuncu_no:kim.id,ad:kim.ad||''}:{}),...(ot?{oturum:ot.id}:{}),...TEL,...d}};
// Aynı paket numarası yanıt gelene kadar değişmez: sunucu aynı paketi iki kez saymaz
async function yolla(){if(!hazir||gidiyor||!uc()||Date.now()<beklet||!B.bilgi.hazir||B.izin&&B.izin.bekliyor)return;if(izin()===0){Q=[];paket=null;kirli=true;sakla();return}
 gidiyor=true;try{await ayarSor();await adimYolla();await silYolla();for(let i=0;i<6;i++){
  if(!paket){if(!Q.length)break;let n=Math.min(Q.length,ayar.paketOlay);while(n>1&&JSON.stringify(Q.slice(0,n)).length>ayar.govde-2000)n=n/2|0;paket={no:++K.no,l:Q.splice(0,n)};yaz('kb_iz',K);kirli=true;sakla()}
  const r=await post('olay',{...zarf(),paket:paket.no,olaylar:paket.l});
  if(r.d>=200&&r.d<300){ust=0;const tekrar=r.j&&r.j.kaynak==='tekrar'&&paket.l.find(e=>e.tur==='kaynak');paket=null;if(tekrar)Q.push(tekrar);kirli=true;sakla();continue}
  if(r.d===413&&paket.l.length>1){Q=paket.l.concat(Q);ayar.paketOlay=Math.max(1,paket.l.length/2|0);paket=null;kirli=true;continue}
  if(r.d===400||r.d===403||r.d===413){B.hata('takip_red',r.j&&r.j.hata||r.d);paket=null;kirli=true;continue}
  ust=Math.min(7,ust+1);beklet=Date.now()+Math.min(18e5,15000*2**ust);break}}finally{gidiyor=false;sakla()}}
// GET …/ayar: takip ayarı buradan, bakım ve duyurular da aynı yanıttan okunur (kabuk-duyuru.js). taze: bu kadar ms'den yeni yanıt varsa yeniden sorulmaz. Okunamazsa null
let ayY=null,ayT=0,ayIs=null;function ayarOku(taze){if(!uc())return Promise.resolve(null);if(ayY&&performance.now()-ayT<taze)return Promise.resolve(ayY);
 return ayIs||(ayIs=(async()=>{const c=new AbortController(),z=setTimeout(()=>c.abort(),6000);try{const r=await fetch(uc()+'ayar',{cache:'no-store',credentials:'omit',signal:c.signal}),j=r.ok?await r.json():null;if(!j||typeof j!=='object'||Array.isArray(j))return null;ayT=performance.now();ayY=j;B.yay('ayar',j);return j}catch{return null}finally{clearTimeout(z);ayIs=null}})())}
async function ayarSor(){if(ayarSoruldu)return;ayarSoruldu=true;try{const j=await ayarOku(6e4);if(j){const s=(v,a,b,d)=>Number.isFinite(+v)&&+v>0?Math.min(b,Math.max(a,+v)):d;ayar={gondermeSn:s(j.gondermeSn,5,600,20),anSn:s(j.anSn,10,600,30),paketOlay:s(j.paketOlay,1,200,200),govde:s(j.govdeEnCok,4000,65536,60000),kapali:Array.isArray(j.kapali)?j.kapali:[]}}}catch{}}
// ---- açılış hunisi: kimliksiz, Kabul'den önce de sayılır. Her adım telefonda bir kez
B.huni=ad=>{kur();if(K.adim[ad]||izin()===0)return;const t=Date.now();K.adim[ad]=t;K.bek.push({adim:ad,t,sure:t-(K.son||K.ilk)});K.son=t;yaz('kb_iz',K);adimYolla()};
let adimda=false;
async function adimYolla(){if(!hazir||adimda||!uc()||!K.bek.length)return;adimda=true;try{for(let i=0;i<40&&!B.bilgi.hazir;i++)await new Promise(r=>setTimeout(r,50));const z=B.bilgi;while(K.bek.length){const a=K.bek[0],i=izin();if(i===0){K.bek=[];break}
  const r=await post('acilis',{platform:B.platform,derleme:z.derleme,adim:a.adim,sure:a.sure,yas:Date.now()-K.ilk,...(i===undefined?{}:{izin:i})});if(r.d===0||r.d===429||r.d>=500)break;K.bek.shift()}yaz('kb_iz',K)}finally{adimda=false}}
// "hesabımı ve gemimi sil": önce bildirim adresi, sonra sunucudaki ölçüm kayıtları silinir, telefon yeni numara alır. İnternet kesilirse sonraki açılışta yeniden denenir
async function silYolla(){while(K.silinecek&&K.silinecek.length){const q=K.silinecek[0];if(q.adres){const a=await post('bildirim-adres',q.adres,8000);if(a.d===0||a.d===429||a.d>=500)return;delete q.adres;yaz('kb_iz',K)}const r=await post('sil',q,8000);if(r.d===0||r.d===429||r.d>=500)return;K.silinecek.shift();yaz('kb_iz',K)}}
async function sil(){if(!K)return;const adres=B.bildirim&&B.bildirim.birak?B.bildirim.birak():null;K={u:rast(20),anahtar:rast(32),no:0,ilk:K.ilk,son:K.son,adim:K.adim,bek:[],silinecek:[...(K.silinecek||[]),{u:K.u,anahtar:K.anahtar,...(adres?{adres}:{})}]};Q=[];paket=null;ot=null;yaz('kb_iz',K);kirli=true;sakla();if(uc())await silYolla()}
// ---- oturum: açılışta başlar, arka planda 5 dakikadan uzun kalınca biter
let ot=null,sureT=0,arka=0;const sure=()=>ot?ot.sure+(arka?0:Date.now()-sureT):0;
// no: bu telefondaki kaçıncı oturum, ara: önceki oturumun sonundan beri geçen saniye ("geri geldi mi")
function basla(){ot={id:rast(12),sure:0};sureT=Date.now();arka=0;K.ot=(K.ot||0)+1;const ara=K.cik?Math.max(0,Math.round((Date.now()-K.cik)/1000)):null;yaz('kb_iz',K);B.olay('oturum_bas',{oturum:ot.id,no:K.ot,...(ara==null?{}:{ara})});B.ekranYeni()}
function bitir(){if(B.bosalt)B.bosalt();ot.sure=sure();arka=Date.now();K.cik=arka;yaz('kb_iz',K);B.olay('oturum_son',{oturum:ot.id,sure:ot.sure,ekran:B.ekran||'',ekran_sure:B.ekranSure(),gorev:B.durum().gorev||''});an(1);kirli=true;sakla();yolla()}
B.takip={get kuyruk(){return Q},get paket(){return paket},get kim(){return K&&{u:K.u,anahtar:K.anahtar}},uc,post,ayarOku,yolla,sil,oturum:()=>ot&&ot.id};
B.on('depo',kur);
B.on('uzak',()=>{uzakBitti=true;if(!uc()){Q=[];paket=null;kirli=true;sakla()}else adimYolla()});
B.on('hazir',()=>{basla();setTimeout(yolla,3000);if(Date.now()-K.ilk>864e5)B.huni('ilk_gun_bitti');addEventListener('pointerdown',()=>B.huni('ilk_dokunus'),{once:true,capture:true});let n=0,sonN=performance.now();setInterval(()=>{n++;const t=performance.now(),d=t-sonN;sonN=t;if(arka)return;if(d>5000&&d<6e4&&!document.hidden)B.olay('hata',{alt:'donma',sure:Math.round(d),yer:B.ekran||''});if(n%5===0)sakla();if(n%ayar.gondermeSn===0)yolla();if(n%ayar.anSn===0)an()},1000)});
const an=(bitti)=>{if(!hazir||!uc()||!ot||izin()===0||!navigator.onLine)return;const d=B.durum();post('an',{...(({u,anahtar,izin})=>({u,anahtar,izin}))(zarf()),oturum:ot.id,sure:sure(),kosk:d.kosk,gorev:d.gorev||'',ekran:bitti?'cikti':B.ekran||'',...(bitti?{son_ekran:B.ekran||''}:{})},5000)};
B.on('on',a=>{if(!B.basladi||!ot&&!arka)return;if(!a){if(!arka)bitir()}
 else if(arka){const uzun=Date.now()-arka>3e5;arka=0;sureT=Date.now();if(uzun)basla()}});
// dil değişince ya da gemi taşınınca oyun sayfayı yeniler: arka plan haberi gelmez, oturum burada kapanır ve kuyruk saklanır
B.yenilenecek=()=>{if(ot&&!arka)bitir()};
B.on('ag',a=>{if(a){beklet=0;yolla();adimYolla()}});
B.on('riza',()=>{if(izin()===0){Q=[];paket=null;kirli=true;if(K){K.bek=[];yaz('kb_iz',K)}sakla()}});
B.on('hata',([n,e])=>{if(/^takip_/.test(n))return;const m=(n+(e==null?'':': '+e)).slice(0,200),g=/^(indir_|parcali_)/.test(n)?'indirme':/^kotu/.test(n)?'acma':n==='eski_surumle_acildi'?'sunucu':'';if(g)B.olay('guncelleme_hata',{alt:g,mesaj:m,...(g==='sunucu'?{acildi:1}:{})});else B.olay('hata',{alt:'hata',mesaj:m})});
addEventListener('error',e=>{if(e.message)B.olay('hata',{alt:'hata',mesaj:String(e.message).slice(0,160),yer:String(e.filename||'').split('/').pop()+':'+(e.lineno||0)+':'+(e.colno||0)})});
addEventListener('unhandledrejection',e=>B.olay('hata',{alt:'hata',mesaj:String(e.reason&&(e.reason.message||e.reason.kod)||e.reason).slice(0,160)}));
})();
