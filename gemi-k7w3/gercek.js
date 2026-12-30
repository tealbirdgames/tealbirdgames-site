// Gerçek oyuncuya baskın (30.12.2026): rakip listesi, saldırı, sonucu sunucuya yollama, gelen baskınlar, intikam, tekrar izleme, paylaşma.
// Köşk 4'te açılır. İnternet yoksa oyun eskisi gibi bilgisayar gemileriyle oynanır. Kurallar mantik.js, sunucu ../sunucu/_gemi/baskin.mjs.
window.Gercek=function(A){
const {K,L,TR,el,dug,ac,h1,p,kapat,im,cal,haber,KUT,say,AL,KE,AG}=A,$=i=>document.getElementById(i),s=()=>A.s(),kacis=t=>String(t==null?'':t).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const acik=()=>!!AG&&!s().ders&&K.kosk(s())>=K.BASKIN_AC,LIG=[L('Tahta lig','Driftwood'),L('Bronz lig','Bronze'),L('Gümüş lig','Silver'),L('Altın lig','Gold'),L('Mercan lig','Coral'),L('Efsane lig','Legend')];
const ZR=[L('Kolay','Easy'),L('Dengi','Even'),L('Zor','Hard')],arti=n=>(n>0?'+':'')+n;
let T=null,mesgul=false,tT=0;
const ordum=()=>{const q=s();if(K.orduYer(q)||K.kapHazir(q))return true;A.ordu();haber(L('Önce asker bas','Train troops first'));return false};
// ---- rakip listesi: gerçek kaptanın adı, klanı ve ligi yazar, bilgisayar gemisi açıkça "Bilgisayar" diye görünür
function satir(x,i){const r=x.bot?K.botGemi(T.q0,x.zor,x.seed):x.r;x.gemi=r;const ek=x.bot?`<small class="blg">${L('Bilgisayar gemisi','Computer ship')}</small>`:`<small class="grc"><img src="g/l_${x.lig+1}.webp" alt="${LIG[x.lig]}">${x.klan?kacis(x.klan.ad):L('Klansız kaptan','No clan')}</small>`;
 return A.rkSat(r,i,{ad:x.bot?r.ad[TR?0:1]:kacis(x.ad),et:ZR[x.zor+1],z:x.zor+1,ek,puan:x.bot?L('Lig puanı yarım','Half league points'):'',cls:x.bot?'':'gercek'},b=>saldir({i},x,b))}
async function harita(taze){if(!ordum())return;const yer=el('div','rkl'),X=dug('x','✕',kapat),don=dug('',L('Başka gemi ara','Find others'),()=>harita(1));X.setAttribute('aria-label',L('Kapat','Close'));don.id='baskaGemi';ac(X,h1(L('Baskın','Raid')),A.hava(),A.orduKart(),yer,don);$('kut').classList.add('gen');
 const eskidi=!T||T.k!==K.kosk(s())||Date.now()-tT>6e5;if(taze||eskidi){yer.append(p(L('Denizde gemi aranıyor…','Scanning the sea…'),'arn'));don.disabled=true;try{const r=await AG.cagir('rakipler',{q:K.kurulum(s())});T={...r,k:K.kosk(s())};tT=Date.now()}catch(e){if(!yer.isConnected)return;T=null;if(e.kod==='ag'){A.yerel();return}yer.replaceChildren(p(AG.hata(e.kod)));don.disabled=false;return}}
 if(!yer.isConnected)return;don.disabled=false;yer.replaceChildren(...T.l.map(satir))}
async function saldir(b,x,dugme){if(mesgul||!ordum())return;mesgul=true;if(dugme)dugme.classList.add('bekliyor');cal('tik');
 try{const c=await AG.cagir('saldir',{...b,q:K.kurulum(s())});T=null;const r=c.bot?K.botGemi(c.bot.q0,c.bot.zor,c.bot.seed):{...c.r,ad:[c.ad,c.ad],bust:c.klan?c.klan.bust:0};r.lig=c.lig;kapat();A.baskin(r,{no:c.no,tohum:c.tohum,deniz:c.deniz,gercek:!c.bot})}
 catch(e){if(dugme)dugme.classList.remove('bekliyor');const t=AG.hata(e.kod);if($('per').hidden)haber(t);else{const d=el('p','kdur kotu',t);$('kut').querySelectorAll('.kdur').forEach(q=>q.remove());$('kut').querySelector('.ic').prepend(d)}if(['kalkanli','mesgul','teklif_yok','gemi_yok'].includes(e.kod))T=null}mesgul=false}
// ---- sonuç: kayıt sunucuya gider. İnternet yoksa telefonda bekler, bağlantı gelince yollanır
const BEK='kale_baskin',bekOku=()=>{try{return JSON.parse(localStorage.getItem(BEK))}catch{return null}},bekYaz=v=>{try{v?localStorage.setItem(BEK,JSON.stringify(v)):localStorage.removeItem(BEK)}catch{}};let gidiyor=false,bekT=0;
async function yolla(){const v=bekOku();if(!v||gidiyor)return null;gidiyor=true;try{const r=await AG.cagir('bitir',v);bekYaz(null);return r}catch(e){if(e.kod==='erken'){bekT=12}else if(e.kod!=='ag'&&e.kod!=='sunucu')bekYaz(null);else bekT=20;throw e}finally{gidiyor=false}}
// sonuç penceresine lig satırı. Savaş biter bitmez çağrılır
function bitti(w,defter){if(!w.ekl||!w.ekl.no)return null;const no=w.ekl.no;defter.no=no;defter.gc=w.ekl.gercek?1:0;bekYaz({no,log:w.log,son:w.n});const d=el('div','lgs',`<img src="g/s_kupa.webp" alt=""><span>${L('Lig puanı sayılıyor…','Counting league points…')}</span>`);
 yolla().then(r=>{if(!r)return;defter.p=r.puan;A.kaydet();d.innerHTML=`<img src="g/s_kupa.webp" alt=""><span>${L('Lig puanı','League points')} <b>${arti(r.puan)}</b></span>`;if(r.yildiz>0&&!A.RM)d.animate([{transform:'scale(1)'},{transform:'scale(1.12)'},{transform:'scale(1)'}],{duration:320});A.ligTaze()},()=>{d.innerHTML=`<span>${L('Puanın birazdan eklenecek.','Your points will be added shortly.')}</span>`});return d}
// ---- gelen baskınlar: kayıp bir kez düşülür, kalkan sunucudan gelir
let haberde=[];
function gelen(r){const q=s();if(r.kalkan!=null&&r.kalkan>(q.zirh||0))q.zirh=r.kalkan;const Y=(r.saldiri||[]).filter(x=>x.t>(q.sonSal||0));if(!r.saldiri||!r.saldiri.length)return;
 for(const x of Y){const a=Math.min(q.altin,x.altin||0),k=Math.min(q.kereste,x.kereste||0);q.altin-=a;q.kereste-=k;q.sonSal=x.t;const d={t:x.t,tur:'s',no:x.no,ad:[x.ad,x.ad],sv:x.sv,y:x.yildiz,o:x.oran,g:-Math.round(a),k:-Math.round(k),kp:0,p:x.puan};K.defterYaz(q,d);haberde.push(d)}
 A.kaydet();AG.cagir('gordum',{t:r.saldiri[r.saldiri.length-1].t}).catch(()=>{})}
const intikamVar=k=>k.tur==='s'&&!k.al&&Date.now()-k.t<1728e5;
function eylem(k){const a=el('div','sr dey');if(k.no&&Date.now()-k.t<6048e5){const b=dug('s',`<img src="g/s_izle.webp" alt="">${L('İzle','Watch')}`,()=>izleNo(k.no,b));b.dataset.izle=k.no;a.append(b)}if(k.no&&k.tur==='b'&&k.y>0){const b=dug('',`<img src="g/s_marti.webp" alt="">${L('Paylaş','Share')}`,()=>paylas(k));a.append(b)}
 if(intikamVar(k)){const b=dug('k',`<img src="g/s_intikam.webp" alt="">${L('İntikam','Revenge')}`,()=>{if(mesgul)return;saldir({no:k.no},null,b).then(()=>{if($('per').hidden){k.al=1;A.kaydet()}})});b.dataset.intikam=k.no;a.append(b)}return a.children.length?a:null}
function senYokken(){const L_=haberde.splice(0).reverse(),g=L_.reduce((a,x)=>a-x.g,0),k=L_.reduce((a,x)=>a-x.k,0),v=el('div','kist');for(const x of L_)v.append(A.defterSat(x));cal('kotu');
 ac(h1(L('Gemine saldırdılar!','Your ship was raided!')),p(g+k>0?`<span class="fi">${L('Kaybın','You lost')}: <b>${say(g)}</b> ${AL} <b>${say(k)}</b> ${KE}</span>`:L('Güverteni iyi savundun, kaybın yok.','Your defence held, nothing was lost.')),v,s().zirh>0?p(L('Kalkanın açık, dinlen. Baskına çıkarsan 1 saat kısalır.','Your shield is up. Each raid you start takes 1 hour off it.'),'not'):null,dug('y',L('Tamam','OK'),kapat));$('kut').classList.add('gen')}
// ---- tekrar ve paylaşma
async function izleNo(no,b,don){if(mesgul)return;mesgul=true;if(b)b.classList.add('bekliyor');try{const r=await AG.herkese('izle',{no});mesgul=false;kapat();A.izle(r,don);return true}catch(e){mesgul=false;if(b)b.classList.remove('bekliyor');haber(AG.hata(e.kod));return false}}
async function paylas(k){const url=location.origin+location.pathname+'?izle='+k.no,m=L(`Yüzen Kale'de ${k.ad[0]} gemisine baskınım: ${k.y} yıldız, %${Math.round(k.o*100)}. İzle, sen de dene!\n${url}`,`My raid on ${k.ad[1]} in Floating Keep: ${k.y} stars, ${Math.round(k.o*100)}%. Watch it, then beat it!\n${url}`);try{if(navigator.share){await navigator.share({text:m});return}}catch(e){if(e&&e.name==='AbortError')return}try{await navigator.clipboard.writeText(m);haber(L('Link kopyalandı','Link copied'))}catch{haber(url)}}
function tik(dt){if(!AG)return;if(bekT>0)bekT-=dt;else if(!gidiyor&&bekOku()&&A.bosta()){bekT=20;yolla().then(()=>A.ligTaze(),()=>{})}if(haberde.length&&A.bosta())senYokken()}
return{acik,harita,saldir,bitti,gelen,tik,eylem,izleNo,paylas,intikamVar,LIG,arti,get T(){return T}}};
