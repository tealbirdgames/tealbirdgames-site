// Rehber Mira'nın konuşma balonu ve açılış filmi. Hikâye: PLAN.md "Hikâye"
window.Mira=function(A){
const localStorage=window.DEPO;   // kayıt tek katmandan geçer: kabuk.js (tarayıcıda localStorage'ın kendisi)
const{L,cal,RM}=A,$=i=>document.getElementById(i),AD={mira:DIL.tr()?'Mira':DIL.en('Mira'),mor:L('Mor Reis','Captain Violet')};
let sira=null,n=0,son=0,bit=null;
function ciz(){const s=sira[n],mor=s.r==='mor',k=$('soz');k.hidden=false;k.className=mor?'mor':'';$('o').classList.add('sozde');$('sozr').src=`g/${s.r}.webp`;$('soza').textContent=mor?AD.mor:AD.mira;$('sozt').textContent=s.t;son=performance.now();if(s.ses)cal(s.ses);if(!RM){$('sozr').animate([{transform:`translate(${mor?40:-40}px,14px)`,opacity:.3},{transform:'none',opacity:1}],{duration:150,easing:'cubic-bezier(.2,.9,.3,1.15)'});$('sozb').animate([{transform:'scale(.92)',opacity:0},{transform:'none',opacity:1}],{duration:110,easing:'ease-out'})}}
function konus(l,f){sira=l;n=0;bit=f||null;A.dur();ciz()}
function ileri(){if(!sira||performance.now()-son<160)return;cal('tik');if(++n<sira.length)return ciz();const f=bit;sira=bit=null;$('soz').hidden=true;$('o').classList.remove('sozde');son=0;if(f)f()}
$('soz').addEventListener('click',ileri);
// ---- açılış filmi: altı resim, kamera gezer. x: bakılan yer (soldan sağa 0-1), y: yukarıdan aşağı, b: büyütme
const F=[
 {r:'f1',x:[.34,.6],y:.45,b:[1,1.08],s:3.8,t:L('Denizlerin en güçlü kalesi seninkiydi, Kaptan.','Yours was the strongest fortress at sea, Captain.')},
 {r:'f2',x:[.62,.44],y:.35,b:[1.16,1.02],s:3.6,ses:'boru',t:L('Ta ki Mor Reis kızıl filosuyla gelene kadar.','Until Captain Violet came with his red fleet.')},
 {r:'f3',x:[.12,.56],y:.4,b:[1.05,1.22],s:3.6,ses:'patla',sars:1,top:1,t:L('O gece kaleni denize gömdü.','That night, he sank it beneath the waves.')},
 {r:'f4',x:[.3,.5],y:.45,b:[1.02,1.14],s:3.6,ses:'firtina',sars:1,t:L('Yanında yalnız rotacın Mira kaldı.','Only Mira, your navigator, stayed by your side.')},
 {r:'f5',x:[.44,.52],y:.5,b:[1.24,1.02],s:3.8,ses:'su',t:L('Dalgalar ikinizi ıssız bir adaya sürükledi.','The waves carried you both to a lonely island.')},
 {r:'f6',x:[.4,.66],y:.4,b:[1,1.2],s:3.8,t:L('Ama adada yalnız değildiniz…','But you were not alone there…')}];
function film(bitti){const k=$('film'),S=$('fsah');k.hidden=false;S.replaceChildren();$('fnok').innerHTML=F.map(()=>'<i></i>').join('');let i=-1,son=null,z=[],kapali=false;
 const kapat=()=>{if(kapali)return;kapali=true;z.forEach(clearTimeout);bitti();if(RM){k.hidden=true;return}k.animate([{opacity:1},{opacity:0}],{duration:450}).onfinish=()=>{k.hidden=true;S.replaceChildren()}};
 const sahne=()=>{z.forEach(clearTimeout);z=[];if(++i>=F.length)return kapat();const f={...F[i]};f.s=2.4+f.t.length*.062;const[W,H]=EKRAN(),d=document.createElement('div'),m=new Image();d.className='fs';m.src=`g/${f.r}.webp`;m.alt='';d.append(m);S.append(d);
  const o=1428/804,yer=(x,b)=>{const h=Math.max(H,W/o)*b,w=h*o;return`translate(${-Math.max(0,Math.min(w-W,x*w-W/2))}px,${-(h-H)*f.y}px) scale(${b})`},h=Math.max(H,W/o);m.style.height=h+'px';m.style.width=h*o+'px';m.style.transform=yer(f.x[1],f.b[1]);
  if(!RM){m.animate([{transform:yer(f.x[0],f.b[0])},{transform:yer(f.x[1],f.b[1])}],{duration:f.s*1000+700,easing:'cubic-bezier(.35,.1,.45,1)',fill:'both'});d.animate([{filter:'brightness(2.2)'},{filter:'brightness(1)'}],{duration:220,easing:'ease-out'});if(f.sars)for(const t of[250,1500,2500])z.push(setTimeout(()=>{S.animate([0,-7,6,-4,2,0].map(x=>({transform:`translate(${x}px,${-x*.7}px)`})),{duration:380});const q=document.createElement('div');q.className='fsim';d.append(q);q.animate([{opacity:.75},{opacity:.1,offset:.25},{opacity:.5,offset:.35},{opacity:0}],{duration:420}).onfinish=()=>q.remove();cal(f.top?'top':'su')},t))}
  const es=son;son=d;if(es)es.remove();if(f.ses)cal(f.ses);const y=$('fyaz');y.textContent=f.t;[...$('fnok').children].forEach((q,n)=>q.className=n<=i?'d':'');if(!RM)y.animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:200,delay:120,fill:'backwards'});z.push(setTimeout(sahne,f.s*1000))};
 S.onclick=()=>{if(!kapali)sahne()};$('fgec').onclick=e=>{e.stopPropagation();cal('tik');kapat()};sahne()}
let yeni=1;try{yeni=!localStorage.getItem('kale1')}catch{}   // film yalnız yeni oyuncuya önden iner
for(const f of[...(yeni?F.map(f=>f.r):[]),'mira1','mira2','mira3','mira4','mira5','mor'])new Image().src=`g/${f}.webp`;
return{konus,film,ileri,get acik(){return!!sira},get simdi(){return sira&&sira[n]}}};
