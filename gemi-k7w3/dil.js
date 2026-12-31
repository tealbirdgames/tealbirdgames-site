// Dil katmanı (Onur, 30.12.2026: "oyun 12 dilde olacak"). Oyunda yazı yine L('türkçe','english') diye yazılır, başka bir şey gerekmez.
// Türkçe ve İngilizce kodun içinden gelir. Öteki dillerde İngilizce yazı anahtardır, karşılığı dil/<kod>.json dosyasında; yoksa İngilizcesi görünür.
// Anahtarda değişen yerler {0} {1} diye durur: L(`${n} asker`,`${n} troops`) → "{0} troops". Çıkaran ve denetleyen: node araclar/dil-cikar.mjs
// Sözlük yalnız o dilde oynayana iner. Uygulamada kabuk.js oyunu başlatmadan önce DIL.yukle() ile bekler, tarayıcıda ilk L çağrısı kendisi okur.
(function(){
'use strict';
const DILLER=[['tr','Türkçe'],['en','English'],['de','Deutsch'],['es','Español (España)'],['es-MX','Español (Latinoamérica)'],['fr','Français'],['pt-BR','Português (Brasil)'],['hi','हिन्दी'],['it','Italiano'],['fil','Filipino'],['th','ไทย'],['ar','العربية']];
const YER={tr:'tr-TR',en:'en-US',ar:'ar-u-nu-latn',hi:'hi-IN-u-nu-latn',th:'th-TH-u-nu-latn',fil:'en-US'};
const cevir=d=>{d=String(d||'').replace('_','-').toLowerCase();const[a,b]=d.split('-');if(!a)return'';if(a==='es')return!b||b==='es'?'es':'es-MX';if(a==='pt')return'pt-BR';if(a==='tl')return'fil';return DILLER.some(x=>x[0]===a)?a:''};
const secili=()=>{let d='';try{d=new URLSearchParams(location.search).get('dil')||''}catch{}if(!d)try{d=JSON.parse(window.DEPO.getItem('kale_ayar')).dil||''}catch{}
 if(d)return cevir(d)||'en';return cevir(navigator.language)||'en'};
let S=null,SK='',KAL=[],bel=new Map(),denendi='';
const kacis=t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function kur(k,o){S=o;SK=k;bel=new Map();KAL=Object.keys(o).filter(a=>/\{\d\}/.test(a)).map(a=>{const sira=[],r=a.split(/(\{\d\})/).map(p=>/^\{\d\}$/.test(p)?(sira.push(p),'([\\s\\S]*?)'):kacis(p)).join('');return{r:new RegExp('^'+r+'$'),sira,c:o[a],n:a.replace(/\{\d\}/g,'').length}}).sort((x,y)=>y.n-x.n)}
const yol=k=>'dil/'+k+'.json';
async function yukle(){const k=secili();if(k==='tr'||k==='en'||SK===k)return;try{const r=await fetch(yol(k));if(r.ok)kur(k,await r.json())}catch{}denendi=k}
// tarayıcıda: betikler sırayla çalışırken sözlük hazır olsun diye bir kez beklenerek okunur
function hemen(k){denendi=k;if(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform())return;try{const x=new XMLHttpRequest();x.open('GET',yol(k),false);x.send();if(x.status===200||x.status===0&&x.responseText)kur(k,JSON.parse(x.responseText))}catch{}}
function bul(e){const t=S[e];if(typeof t==='string')return t||e;const b=bel.get(e);if(b!=null)return b;let c=e;for(const p of KAL){const m=p.r.exec(e);if(m){const d={};p.sira.forEach((a,i)=>{d[a]=m[i+1]});c=p.c.replace(/\{\d\}/g,a=>a in d?d[a]:a);break}}if(bel.size>3000)bel.clear();bel.set(e,c);return c}
// ilk soruda okunur: dil.js kabuk.js'ten önce yüklenir, kayıt katmanı (DEPO) o sırada yoktur
let kod_='';const kod=()=>kod_||(kod_=secili());
const DIL=window.DIL={DILLER,yukle,get kod(){return kod()},tr:()=>kod()==='tr',get sag(){return kod()==='ar'},yer:()=>YER[kod()]||kod(),
 // iki yazı aynıysa (gerçek oyuncunun adı gibi) dokunulmaz
 L(t,e){const k=kod();if(k==='tr')return t;if(k==='en'||typeof e!=='string'||t===e)return e;if(SK!==k&&denendi!==k)hemen(k);return SK===k?bul(e):e},
 // yalnız İngilizcesi elde olan yazı (listeler)
 en:e=>DIL.L('',e),
 // Arapça: parça parça kurulan yazıda ok ters çizilir, işaretli sayı (+12, −30) bir arada tutulur. Etiketlerin içine dokunmaz
 sagYaz:h=>String(h).replace(/<[^>]*>|[^<]+/g,p=>p[0]==='<'?p:p.replace(/→/g,'←').replace(/[+\-−]\d[\d.,]*%?/g,'\u2066$&\u2069')),
 yenile(){const k=kod_=secili(),h=document.documentElement;h.lang=k;h.classList.toggle('sag',k==='ar');h.classList.toggle('cev',k!=='tr'&&k!=='en')}};
// Çevrilen yazı düğmeye, karta ya da başlığa sığmazsa harfi küçülür; kart yazısı kartın ortasına alınır. Türkçe ve İngilizcede hiç çalışmaz.
const SIG='button,h1,.ka span,.ka .f',bekleyen=new Set();let sira=0;
function sigdir(){sira=0;const l=new Set();for(const n of bekleyen){if(!n.isConnected)continue;const k=n.closest(SIG);if(k)l.add(k);for(const e of n.querySelectorAll(SIG))l.add(e)}bekleyen.clear();const r=document.createRange(),is=[];
 for(const e of l){const kart=e.closest('.ka'),k=(kart&&e!==kart?kart:e).getBoundingClientRect();if(!k.width||kart===e)continue;r.selectNodeContents(e);const g=r.getBoundingClientRect().width,y=k.width*(e.tagName==='BUTTON'?.9:.97);if(g>y+.5)is.push([e,y/g])}
 for(const[e,o]of is)e.style.setProperty('font-size',Math.max(9,parseFloat(getComputedStyle(e).fontSize)*o).toFixed(1)+'px','important');
 for(const e of l){const k=e.closest('.ka');if(!k||e===k)continue;e.style.translate='';const a=e.getBoundingClientRect(),b=k.getBoundingClientRect();if(b.width)e.style.translate=(b.left+b.width/2-a.left-a.width/2).toFixed(1)+'px'}}
document.addEventListener('DOMContentLoaded',()=>{const g=new MutationObserver(l=>{const k=kod();if(k==='tr'||k==='en')return g.disconnect();for(const m of l)bekleyen.add(m.target.nodeType===1?m.target:m.target.parentElement||document.body);if(!sira)sira=requestAnimationFrame(sigdir)});for(const i of['kut','alt'])g.observe(document.getElementById(i),{childList:true,subtree:true,characterData:true})});
})();
