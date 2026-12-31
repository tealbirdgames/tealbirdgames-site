// Bakım ekranı ve duyuru kutusu (oneri-1, 31.12.2026). İkisi de pano sunucusunun GET …/ayar yanıtından gelir (kabuk-takip.js ayarOku). Uygulamada ve ana adreste çalışır.
//  bakim: {acik, bitis: ISO|null, metin:{dil:yazı}}      duyurular: [{id, bas: ISO, bit: ISO, baslik:{dil:yazı}, metin:{dil:yazı}, link}]
// Yanıt okunamazsa oyun açılır, bakım varsayılmaz. bitis geçince acik true kalsa da oyun açılır: uzayacaksa panoda bitis ileri alınır, belirsizse boş bırakılır.
// Yazılar düz metindir, HTML olarak basılmaz. Duyuru kendiliğinden pencere açmaz: gemideki zarf düğmesinden okunur.
(function(){'use strict';
const B=window.KABUK;if(!B||!B.takip)return;
const D=window.DEPO,L=B.L,ARA=3e5,BAKIMDA=6e4,SITE='https://raidship.tealbirdgames.com';
let bakim=null,liste=[],sonT=-1e9,dus=0,kutu=null,acT=0,z=0,sA=0,sP=0,okundu=null,soruluyor=false;
// saat sunucudan: telefonun saati yanlışsa bakım erken bitmez, duyuru erken görünmez
const simdi=()=>sA?sA+performance.now()-sP:Date.now(),an=x=>{const t=typeof x==='number'?x:Date.parse(x||'');return Number.isFinite(t)?t:null},yazi=x=>typeof x==='string'&&!!x.trim();
const ek=(t,c,p,y)=>{const e=document.createElement(t);if(c)e.className=c;if(y!=null)e.textContent=y;p.append(e);return e};
async function sor(){if(soruluyor||!B.takip.uc())return;soruluyor=true;sonT=performance.now();const j=await B.takip.ayarOku(0);soruluyor=false;
 if(!j){// açık bir bakımın bitişi belli değilse ve ayar üst üste üç kez okunamazsa oyun açılır: oyuncu dışarıda kilitli kalmaz
  if(++dus>2&&bakim&&an(bakim.bitis)==null)bakim=null}
 else{dus=0;const t=an(j.sunucuZamani);if(t>17e11&&t<4e12){sA=t;sP=performance.now()}bakim=j.bakim&&typeof j.bakim==='object'?j.bakim:null;liste=Array.isArray(j.duyurular)?j.duyurular.slice(0,50):[];gT=-1e9}
 bak()}
// ---- bakım
const bakimVar=()=>{if(!bakim||bakim.acik!==true)return false;const t=an(bakim.bitis);return t==null||t>simdi()};
function bak(){if(bakimVar())ekranAc();else if(kutu)ekranKapat()}
function ekranAc(){if(!kutu){const o=B.o;if(o&&o.kaydet)o.kaydet();B.bakimda=Date.now();acT=performance.now();kutu=document.createElement('div');kutu.id='bkm';kutu.setAttribute('role','alertdialog');document.body.append(kutu);z=setInterval(tik,1000);B.olay('bakim',{alt:'gordu'})}yaz()}
let yazK='';function yaz(){const m=bakim.metin||{},t=an(bakim.bitis),k=[DIL.kod,t,m[DIL.kod],m.en].join('|');if(k===yazK&&kutu.firstChild)return;yazK=k;kutu.replaceChildren();
 const rs=ek('img','rs',kutu);rs.alt='';rs.src='g/yukleme.webp';ek('h1','ad',kutu,'Raidship');const c=ek('div','bk',kutu),dm=ek('img','dm',c);dm.alt='';dm.src='g/u_dumen.webp';ek('h2','',c,L('Bakımdayız','Under maintenance'));
 const p=ek('p','',c,yazi(m[DIL.kod])?m[DIL.kod]:yazi(m.en)?m.en:L('Sunucuda kısa bir bakım var.','We’re doing some quick server maintenance.'));p.dir='auto';
 if(t==null)ek('p','sa',c,L('Birazdan döneriz.','We’ll be back soon.'));else{const s=ek('p','sa',c,L('Şu saatte döneriz','We’ll be back at'));ek('b','',s,saatYaz(t))}
 ek('small','',c,L('Gemin güvende. Bakım bitince oyun kendiliğinden açılır.','Your ship is safe. The game opens by itself when we’re done.'))}
const saatYaz=t=>{const d=new Date(t),s={hour:'2-digit',minute:'2-digit'};return d.toDateString()===new Date().toDateString()?d.toLocaleTimeString(DIL.yer(),s):d.toLocaleString(DIL.yer(),{day:'numeric',month:'long',...s})};
function tik(){if(B.o&&B.o.ses)B.o.ses(false);if(!bakimVar()){ekranKapat();return}if(!document.hidden&&performance.now()-sonT>BAKIMDA)sor()}
// oyun açıkken uzun sürdüyse sayfa yenilenir: ustaların bu arada yaptığı iş sayılır, bakımda çıkan yeni sürüm iner. Savaşın ortasındaysa kaldığı yerden sürer
function ekranKapat(){clearInterval(z);kutu.remove();kutu=null;const o=B.o,uzun=performance.now()-acT>2e4;B.olay('bakim',{alt:'bitti',sure:Math.round(performance.now()-acT)});B.bakimda=0;if(o&&uzun&&o.mod()==='ev'){location.reload();return}if(o&&o.ses)o.ses(true)}
// ---- duyurular. Oyuncunun dilinde yazı yoksa İngilizcesi, o da yoksa duyuru görünmez
const linkOlur=u=>{try{const a=new URL(u);return a.origin===SITE&&!a.username&&!a.password?a.href:''}catch{return''}};
const okunan=()=>{if(!okundu){let l=null;try{l=JSON.parse(D.getItem('kb_duyuru'))}catch{}okundu=new Set(Array.isArray(l)?l:[])}return okundu};
let G=[],gT=-1e9;function gorunen(){if(performance.now()-gT<5000)return G;gT=performance.now();const t=simdi();G=[];for(const d of liste){if(!d||d.id==null||d.id==='')continue;const a=an(d.bas),b=an(d.bit),bs=d.baslik||{},m=d.metin||{},k=[DIL.kod,'en'].find(k=>yazi(bs[k])&&yazi(m[k]));if(!k||a!=null&&a>t||b!=null&&b<=t)continue;G.push({id:String(d.id),t:a,baslik:bs[k],metin:m[k],link:linkOlur(d.link)})}return G.sort((x,y)=>(y.t||0)-(x.t||0))}
function linkAc(u){const a=document.createElement('a');a.href=u;a.target='_blank';a.rel='noopener';document.body.append(a);a.click();a.remove()}
function pencere(){const o=B.o,l=gorunen(),ok=okunan();if(!o||!l.length)return;B.yer('duyurular');B.olay('duyuru',{alt:'acti',miktar:l.length});const g=document.createElement('div');g.className='dyl';
 for(const d of l){const yeni=!ok.has(d.id),c=ek('section','dy'+(yeni?' yeni':''),g);if(yeni)ek('em','',c,L('Yeni','New'));if(d.t)ek('small','',c,new Date(d.t).toLocaleDateString(DIL.yer(),{day:'numeric',month:'long'}));const b=ek('b','',c,d.baslik),p=ek('p','',c,d.metin);b.dir=p.dir='auto';if(d.link)c.append(o.dug('y',L('Aç','Open'),()=>{B.olay('duyuru',{alt:'link',no:d.id.slice(0,40)});linkAc(d.link)}))}
 const x=o.dug('x','✕',o.kapat);x.setAttribute('aria-label',L('Kapat','Close'));o.ac(x,o.h1(L('Duyurular','News')),g);document.getElementById('kut').classList.add('gen');
 for(const d of l)ok.add(d.id);D.setItem('kb_duyuru',JSON.stringify([...ok].slice(-200)))}
B.duyuru={get sayi(){return gorunen().length},get yeni(){const ok=okunan();return gorunen().filter(d=>!ok.has(d.id)).length},pencere,sor};
// ---- ne zaman sorulur: açılışta (uygulamada uzaktan ayar gelince), 5 dakikada bir, arka plandan ve internetsizlikten dönünce
let basladi=false;const ilk=async()=>{if(basladi)return;basladi=true;await DIL.yukle();sor();setInterval(()=>{if(!document.hidden&&performance.now()-sonT>=ARA)sor()},1e4)};
B.on(B.yerel?'uzak':'depo',ilk);
B.on('on',a=>{if(a&&basladi&&performance.now()-sonT>BAKIMDA)sor()});B.on('ag',a=>{if(a&&basladi&&(dus||performance.now()-sonT>BAKIMDA))sor()});
// uygulama bakımdayken arka plandan dönünce bekletmeden bak
B.on('on',a=>{if(a&&kutu)bak()});
})();
