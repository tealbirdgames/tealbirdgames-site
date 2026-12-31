// Satın alma. ABONELİK YOK: her şey tek seferlik üründür (Onur, 30.12.2026). Fiyat ve para birimi MAĞAZADAN gelir, burada fiyat yazmaz.
// Ürün listesi uzaktan ayardan: satin.urunler [{kimlik, tur, sira, gorunur, etiket, inci, ustaMesgul, enAzKosk, reklamSonra}].
// Akış: al → makbuz sunucuya (/satin-al) → sunucu onaylarsa "teslim" satırlarını oyuna işle ve kaydet → mağazada tüket/onayla → sunucuya "işledim" (/hak).
// Yarım kalan her açılışta sürer. Sunucu sözleşmesi: pano-1 TAKIP-SOZLESME.md bölüm 7, özeti kabuk/SATIN-ALMA-SOZLESME.md. Uç adresi boşken satış kapalıdır, mağaza hiç çağrılmaz.
(function(){'use strict';
const B=window.KABUK;if(!B||!B.yerel)return;
const D=window.DEPO,P='NativePurchases',iOS=B.platform==='ios',oku=k=>{try{return JSON.parse(D.getItem(k))}catch{return null}},bekle=ms=>new Promise(r=>setTimeout(r,ms));
const uc=()=>String(B.ayar.satinAlmaUcu||B.uz('satin.uc','')||'').replace(/\/?$/,'/').replace(/^\/$/,''),onek=()=>B.uz('satin.onek','com.tealbirdgames.raidship.'),L_=()=>(B.uz('satin.urunler',[])||[]).filter(u=>u&&/^[a-z0-9_]{1,40}$/.test(u.kimlik||'')),tanim=k=>L_().find(u=>u.kimlik===k),yerelAd=m=>String(m||'').startsWith(onek())?String(m).slice(onek().length):'';
// S: {islendi:{teslim no:zaman}, bitti:{işlem:zaman}, hak:{usta,reklamsiz,defterBitis}, bek:{işlem:ürün}, mesgul:1}
let S={islendi:{},bitti:{},hak:{},bek:{}},F={},say=0,yukT=0,yukIs=null,suren='',kuruldu=false;
B.on('depo',()=>{const x=oku('kb_satin')||{};S={...x,islendi:x.islendi||{},bitti:x.bitti||{},hak:x.hak||{},bek:x.bek||{}}});
const kirp=o=>{const v=Object.entries(o);return v.length>400?Object.fromEntries(v.sort((a,b)=>b[1]-a[1]).slice(0,400)):o};
const sakla=()=>{S.islendi=kirp(S.islendi);S.bitti=kirp(S.bitti);D.setItem('kb_satin',JSON.stringify(S));say++;B.yay('magaza')};
const kur=async()=>{if(kuruldu)return;kuruldu=true;try{await B.cagir(P,'configure',{autoFinishTransactions:false},5000)}catch{}if(iOS)B.dinle(P,'transactionUpdated',t=>isle(t).catch(()=>{}))};
// ---- mağazadan ad ve fiyat
function yukle(){if(!uc())return Promise.resolve();if(Object.keys(F).length&&Date.now()-yukT<36e5)return Promise.resolve();return yukIs||(yukIs=(async()=>{await kur();try{const r=await B.cagir(P,'getProducts',{productIdentifiers:L_().map(u=>onek()+u.kimlik),productType:'inapp'},20000);for(const p of r.products||[]){const k=yerelAd(p.identifier);if(k&&p.priceString)F[k]={fiyat:p.priceString,sayi:+p.price||0,para:p.currencyCode||'',ad:p.title||''}}if((r.products||[]).length)yukT=Date.now()}catch(e){B.olay('satin',{alt:'hata',neden:'urun_listesi_'+kod(e)})}say++;B.yay('magaza')})().finally(()=>{yukIs=null}))}
const kod=e=>{const c=String(e&&e.code||''),m=String(e&&e.message||e);return/cancel/i.test(c+m)?'iptal':/ALREADY_OWNED|already own/i.test(c+m)?'sahip':/pending|deferred/i.test(c+m)?'bekliyor':/cannot find product|ITEM_UNAVAILABLE|not found/i.test(c+m)?'urun_yok':/network|SERVICE_|offline|connection|zaman_asimi/i.test(c+m)?'ag':/billing|unavailable|not allowed/i.test(c+m)?'kapali':'bilinmiyor'};
// ---- sunucu. u ve anahtar takip numarasıdır (kabuk-takip.js); gemi, oyunun kendi hesabı: hak ona bağlanır, telefon değişince gelir
// → {d:durum kodu, ...yanıt}. Bağlantı yok, 429 ve 5xx: hata fırlatır (bekletilir, yeniden denenir)
async function sor(yol,g){const k=oku('kale_kimlik'),c=new AbortController(),z=setTimeout(()=>c.abort(),20000);try{const r=await fetch(uc()+yol,{method:'POST',headers:{'content-type':'application/json'},credentials:'omit',body:JSON.stringify({...B.takip.kim,...(k&&k.id?{gemi:k.id+'.'+k.jeton}:{}),...g}),signal:c.signal}),j=await r.json().catch(()=>null);if(j)B.saat.yaz(j.simdi||Date.parse(r.headers.get('date')||''));if(!j||r.status>=500||r.status===429)throw new Error('sunucu_'+r.status);return{...j,d:r.status}}finally{clearTimeout(z)}}
const kimlikAl=async()=>{const k=oku('kale_kimlik');if(k&&k.id)return true;try{await B.o.AG().cagir('durum');return!!oku('kale_kimlik')}catch{return false}};
// oyun ev ekranındayken verilir: savaşın ortasında kayda dokunulmaz
const evde=async()=>{while(!(B.o&&B.o.s&&B.o.s()&&B.o.mod()==='ev'))await bekle(500);return B.o};
function hakYaz(h){if(!h||typeof h!=='object')return;const d=h.kaptandefteri30,y={usta:!!h.usta,reklamsiz:!!h.reklamsizodul,defterBitis:d&&d.acik?+d.bitis||0:0};if(JSON.stringify(y)!==JSON.stringify(S.hak)){S.hak=y;sakla()}}
function hakUygula(){const o=B.o,s=o&&o.s&&o.s();if(!s)return;let y=0;if(S.hak.usta&&s.usta<3){s.usta=3;s.u3=0;y=1}if(S.hak.defterBitis!=null&&o.K.defterHak(s,S.hak.defterBitis))y=1;if(y){say++;o.zorKaydet();o.goster();B.yay('magaza')}}
const kayitta=()=>{const s=B.o&&B.o.s&&B.o.s();return!!(s&&(s.kd||s.satin))};   // silip kurunca telefonun kaydı boştur, geminin kaydında Defter durur
// sunucunun teslim satırları: her "no" telefonda bir kez işlenir. inci eksi olabilir (iade), sıfırın altına inilmez. Sonra sunucuya işlendiği bildirilir
async function yanitIsle(r){hakYaz(r.haklar);const l=(r.teslim||[]).filter(x=>x&&x.no);if(l.length||S.hak.usta||S.hak.defterBitis||kayitta()){const o=await evde(),s=o.s();let v=0;for(const x of l)if(!S.islendi[x.no]){const n=Math.trunc(+x.inci||0),e=s.inci;if(n)o.K.inciKoy(s,n>0?'satin':'iade',Math.max(-s.inci,n),String(x.no));const q=o.K.satinIsle(s,x,S.hak.defterBitis||0,B.saat.simdi()||Date.now());if(q.ustaGeri)o.haber(B.L(`3. ustan zaten vardı: ödediğin ${q.ustaGeri} inci geri verildi`,`You already had a 3rd builder: the ${q.ustaGeri} pearls you paid are back`));S.islendi[x.no]=Date.now();v=1;if(s.inci!==e)B.nedenYaz&&B.nedenYaz(n>0?'satin':'iade')}hakUygula();if(v){sakla();o.zorKaydet();o.goster()}}
 if(l.length)sor('hak',{teslim:l.map(x=>x.no)}).then(q=>{if(q.d===200)hakYaz(q.haklar)},()=>{})}
async function bitir(t,u){const tk=u&&u.tur==='tuketilir';if(iOS)return B.cagir(P,'finishTransaction',{transactionId:String(t.transactionId)},15000);if(tk)return B.cagir(P,'consumePurchase',{purchaseToken:t.purchaseToken},15000);if(t.isAcknowledged!==true)return B.cagir(P,'acknowledgePurchase',{purchaseToken:t.purchaseToken},15000)}
// ---- tek işlem. → 'verildi' | 'zaten' | 'bekliyor' | 'dogrulanamadi' | 'red'. Aynı anda tek işlem işlenir
let sira=Promise.resolve();const red={};
const isle=(t,taze)=>{const f=()=>isle_(t,taze),r=sira.then(f,f);sira=r.catch(()=>{});return r};
const no_=t=>String(iOS?t.transactionId:t.purchaseToken||t.transactionId||'');
async function isle_(t,taze){const k=yerelAd(t&&t.productIdentifier);if(!k)return'red';const u=tanim(k)||{kimlik:k,tur:/^(usta|reklamsizodul)$/.test(k)?'kalici':'tuketilir'},islem=no_(t),birak=()=>{if(S.bek[islem]){delete S.bek[islem];sakla()}};if(!islem)return'red';
 if(!iOS&&String(t.purchaseState)!=='1'){if(String(t.purchaseState)==='2'){if(!S.bek[islem]){S.bek[islem]=k;sakla();B.olay('satin',{alt:'bekliyor',urun:k})}return'bekliyor'}return'red'}
 if(S.bitti[islem]&&u.tur==='tuketilir'){try{await bitir(t,u)}catch{}return'zaten'}
 if(red[islem]&&!taze)return'red';if(!S.bek[islem]){S.bek[islem]=k;sakla()}
 await kimlikAl();let r;try{r=await sor('satin-al',{platform:B.platform,urun:k,...(iOS?{jws:t.jwsRepresentation||t.receipt||''}:{token:t.purchaseToken})})}catch(e){B.olay('satin',{alt:'hata',urun:k,neden:'sunucu',mesaj:String(e&&e.message).slice(0,60)});return'dogrulanamadi'}
 if(r.d!==200||!r.durum){red[islem]=1;birak();B.olay('satin',{alt:'hata',urun:k,neden:'red_'+(r.hata||r.d)});return'red'}   // mağazada kapatılmaz: Play onaylanmayan alımı kendisi iade eder
 if(r.durum==='beklemede')return'bekliyor';
 await yanitIsle(r);birak();
 if(r.durum!=='satin'){try{await bitir(t,u)}catch{}return'red'}   // iptal ya da iade: bir şey verilmez, işlem kapanır
 S.bitti[islem]=Date.now();sakla();try{await bitir(t,u)}catch(e){B.hata('satin_bitmedi',kod(e))}   // bitmezse sonraki açılışta yeniden gelir, sunucu ikinci kez vermez
 if(!r.yeni)return'zaten';const f=F[k]||{};B.olay('satin',{alt:'bitti',urun:k,...(r.test?{test:1}:{})});B.yay('satildi',{urun:k,tur:u.tur,fiyat:f.sayi,para:f.para,islem,test:!!r.test,t});return'verildi'}
// ---- düğme
async function al(k,yer){const u=tanim(k);if(suren||!u||!uc())return'mesgul';suren=k;say++;B.yay('magaza');B.olay('satin',{alt:'basladi',urun:k,yer:yer||'magaza'});
 try{await kur();if(!await kimlikAl()||!B.takip.kim)return'ag';const r=await B.cagir(P,'purchaseProduct',{productIdentifier:onek()+k,productType:'inapp',quantity:1,isConsumable:false,autoAcknowledgePurchases:false});if(r.yok)return'kapali';
  return await isle({...r,productIdentifier:r.productIdentifier||onek()+k},1)}
 catch(e){const n=kod(e);if(n==='sahip'){await esitle(1);return S.hak[k]||k==='reklamsizodul'&&S.hak.reklamsiz?'verildi':'bekliyor'}B.olay('satin',{alt:n==='iptal'?'iptal':n==='bekliyor'?'bekliyor':'hata',urun:k,...(n==='iptal'?{}:{neden:n})});return n}
 finally{suren='';say++;B.yay('magaza')}}
// ---- yarım kalanlar ve haklar: açılışta, öne gelince, internet dönünce
let esIs=null,esT=0;
function esitle(zorla){if(!uc()||!zorla&&Date.now()-esT<60000)return Promise.resolve(0);return esIs||(esIs=(async()=>{esT=Date.now();await kur();let l=[],ek=[],n=0;
  try{if(iOS){const r=await B.cagir(P,'getUnfinishedTransactions',{},15000);l=r.transactions||[];if(zorla){const q=await B.cagir(P,'getPurchases',{productType:'inapp'},15000);ek=(q.purchases||[]).filter(x=>!l.some(y=>y.transactionId===x.transactionId));l=l.concat(ek)}}else l=(await B.cagir(P,'getPurchases',{productType:'inapp'},15000)).purchases||[]}catch(e){if(zorla)throw e}
  // kalıcı ürünler geri yüklemede sunucuya yeniden sorulur: hak gelir, inci ikinci kez gelmez
  for(const t of l){if(!zorla&&S.bitti[no_(t)]&&(iOS?ek.includes(t):t.isAcknowledged===true))continue;if(await isle(t,zorla)==='verildi')n++}
  if(zorla||l.length||kayitta()||Object.keys(S.bitti).length||S.hak.usta||S.hak.reklamsiz||S.hak.defterBitis)try{const r=await sor('hak',{});if(r.d===200)await yanitIsle(r)}catch{}
  return n})().finally(()=>{esIs=null}))}
// "Satın almaları geri yükle" → 'oldu' | 'yok' | 'ag'
async function geriYukle(){B.olay('satin',{alt:'geri_yukle'});try{if(iOS)await B.cagir(P,'restorePurchases',undefined,60000);const n=await esitle(1);return n||S.hak.usta||S.hak.reklamsiz?'oldu':'yok'}catch(e){return kod(e)==='iptal'?'yok':'ag'}}
B.on('hazir',async()=>{await evde();hakUygula();esitle();const f=setInterval(()=>{const o=B.o,s=o.s();if(s&&!S.mesgul&&!s.ders&&s.usta>1&&o.K.mesgul(s)>=s.usta){S.mesgul=1;sakla();clearInterval(f)}else if(S.mesgul)clearInterval(f)},5000)});
setInterval(()=>{if(S.hak.defterBitis&&B.basladi&&!document.hidden)esitle()},6e5);   // uzun oturumda Defter'in bittiğini ve iadeyi sunucudan öğrenir
B.on('on',a=>{if(a&&B.basladi)esitle()});B.on('ag',a=>{if(a&&B.basladi)esitle(Object.keys(S.bek).length?1:0).catch(()=>{})});B.on('uzak',()=>{say++;B.yay('magaza')});
const sahip=k=>k==='usta'?!!S.hak.usta:k==='reklamsizodul'?!!S.hak.reklamsiz:false;
// mağaza ekranında görünen ürünler, sırayla
const urunler=()=>{const o=B.o,s=o&&o.s&&o.s();return L_().filter(u=>u.gorunur!==false&&(sahip(u.kimlik)||!(u.ustaMesgul&&!S.mesgul)&&!(u.kimlik==='usta'&&s&&s.usta>2)&&!(u.enAzKosk&&s&&o.K.kosk(s)<u.enAzKosk)&&!(u.reklamSonra&&B.reklam&&B.reklam.hepsi<u.reklamSonra))).sort((a,b)=>(a.sira||0)-(b.sira||0)).map(u=>({...u,...(F[u.kimlik]||{}),sahip:sahip(u.kimlik),bitis:u.kimlik==='kaptandefteri30'&&s&&o.K.defterAcik(s)?s.kd.bitis:0,bekliyor:Object.values(S.bek).includes(u.kimlik)}))};
B.magaza={get acik(){return!!uc()},get surum(){return say},get suren(){return suren},urunler,yukle,al,geriYukle,esitle,hak:a=>{if(a!=='defter')return!!S.hak[a];const o=B.o,s=o&&o.s&&o.s();return!!s&&o.K.defterAcik(s)},get defterBitis(){return S.hak.defterBitis||0}};
})();
