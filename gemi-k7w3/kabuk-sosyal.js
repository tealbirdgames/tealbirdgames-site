// "Bizi takip et" düğmeleri ve hediyesi (oneri-1 EK 2, 31.12.2026). Uygulamada ve ana adreste çalışır. Düğmeleri liman.js çizer (Ayarlar ve mağazanın altı).
// Uzaktan ayar (pano, GET …/ayar): sosyal: {instagram:{adres, inci}, facebook:{adres, inci}, tiktok:{adres, inci}, youtube:{…}, discord:{…}}
//  adres boşsa ya da ağın kendi sitesinde değilse düğme görünmez. inci yazılmamışsa 20, 0 ise hediyesiz bağlantı.
// Hediye: oyuncu sayfayı açar, oyuna dönünce ağ başına bir kez verilir. Takip edip etmediğine bakılmaz, hiçbir şey buna bağlı değildir.
// Kayıt sunucuda (sunucu/_gemi/sosyal.mjs). Kaç inci verileceğini sunucu panodan kendisi okur; buradan giden sayı yalnız üst sınırdır.
// Sunucuya ulaşılamazsa ya da sunucu ayarı okuyamazsa (kod 'sonra') s.sos içinde bekler, yeniden denenir. 'gecersiz' gelirse bekleme silinir, hediye yok. s.sos[ağ]: 1 alındı, {no, inci, t} bekliyor
(function(){'use strict';
const B=window.KABUK;if(!B||!B.takip)return;
const AG={instagram:['Instagram',/^(www\.)?instagram\.com$/],facebook:['Facebook',/^((www|m)\.)?facebook\.com$|^fb\.(com|me)$/],tiktok:['TikTok',/^((www|vm|vt)\.)?tiktok\.com$/],youtube:['YouTube',/^((www|m)\.)?youtube\.com$|^youtu\.be$/],discord:['Discord',/^(www\.)?discord\.(gg|com)$/]};
const AB='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789',numara=()=>[...crypto.getRandomValues(new Uint8Array(12))].map(x=>AB[x%AB.length]).join('');
let A={},is=false,sonra=0,dus=0;
const gemi=()=>B.o&&B.o.s(),sos=()=>{const s=gemi();return s?(s.sos=s.sos&&typeof s.sos==='object'?s.sos:{}):{}},sunucu=()=>B.o&&B.o.AG&&B.o.AG();
B.on('ayar',j=>{const g=j.sosyal&&typeof j.sosyal==='object'?j.sosyal:{};A={};for(const k in AG){const x=g[k];if(!x||typeof x.adres!=='string')continue;let u;try{u=new URL(x.adres.trim())}catch{continue}
 if(u.protocol!=='https:'||u.username||u.password||!AG[k][1].test(u.hostname))continue;const n=x.inci==null||x.inci===''?20:Math.round(+x.inci);A[k]={adres:u.href,inci:Number.isFinite(n)?Math.max(0,Math.min(200,n)):0}}});
const bekleyen=k=>{const x=(gemi()||{}).sos;return x&&x[k]&&typeof x[k]==='object'?x[k]:null},alindi=k=>{const x=(gemi()||{}).sos;return!!(x&&x[k]===1)};
B.sosyal={liste:()=>Object.keys(A).map(k=>({ag:k,ad:AG[k][0],bek:!!bekleyen(k),inci:bekleyen(k)?bekleyen(k).inci:alindi(k)||!sunucu()?0:A[k].inci})),
 ac(k){const x=A[k];if(!x)return;B.olay('sosyal_ac',{ag:k});if(x.inci&&sunucu()&&!alindi(k)&&!bekleyen(k)){sos()[k]={no:numara(),inci:x.inci,t:Date.now()};B.o.zorKaydet();sonra=Date.now()+6e4}
  const a=document.createElement('a');a.href=x.adres;a.target='_blank';a.rel='noopener';document.body.append(a);a.click();a.remove()}};
// bekleyen hediyeler: oyuna dönünce, açılışta ve internet gelince. Savaşın ortasında verilmez
async function al(){const s=gemi(),N=sunucu();if(is||!s||!N||B.bakimda||B.o.mod()!=='ev'||document.hidden||!navigator.onLine||Date.now()<sonra)return;const k=Object.keys(s.sos||{}).find(k=>bekleyen(k));if(!k)return;is=true;const x=s.sos[k];
 try{const r=await N.cagir('sosyal',{ag:k,no:x.no,inci:x.inci});dus=0;if(gemi()===s&&s.sos[k]===x){s.sos[k]=1;if(r.yeni){const n=r.inci;if(B.nedenYaz)B.nedenYaz('sosyal');B.o.K.inciKoy(s,'sosyal',n,k);B.olay('sosyal_odul',{ag:k,inci:n});B.o.LIMAN.sosyalGeldi(n)}B.o.zorKaydet()}sonra=0}
 catch(e){if(e&&e.kod==='gecersiz'&&gemi()===s){delete s.sos[k];sonra=0}else sonra=Date.now()+Math.min(3e5,15e3*2**dus++)}
 is=false}
let gitti=false;B.on('on',a=>{if(!a){gitti=true;return}if(gitti){gitti=false;sonra=0;setTimeout(al,700)}});B.on('ag',a=>{if(a){sonra=0;dus=0;setTimeout(al,1500)}});B.on('hazir',()=>{sonra=Date.now()+4000;setInterval(al,2000)});
})();
