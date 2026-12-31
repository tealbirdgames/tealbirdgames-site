// Günün denizi: hava her gün herkes için aynı değişir (mantik.js denizGun). Yalnız baskında işler, iki tarafa da görünür.
window.Hava=function(A){
const {K,L,RM}=A;
const AD={sakin:[L('Sakin deniz','Calm sea'),L('Ganimet %20 fazla','20% more loot')],sis:[L('Sis','Fog'),L('Gemi silahları %15 daha yakını görür','Ship weapons see 15% less far')],lodos:[L('Lodos','Tailwind'),L('Askerler %12 hızlı koşar','Troops run 12% faster')],firtina:[L('Fırtına','Storm'),L('Her beş atıştan biri ıskalar','One shot in five misses')],dolunay:[L('Dolunay','Full moon'),L('Büyüler %20 daha geniş','Spells reach 20% wider')]};
const gunNo=t=>t?Math.floor(t/864e5):KABUK.saat.gun(),bugun=()=>K.denizGun(gunNo()),yarin=()=>K.denizGun(gunNo()+1);
const kart=()=>{const d=bugun(),y=yarin(),e=document.createElement('div');e.className='hvk';e.id='hava';e.innerHTML=`<img src="g/d_${d}.webp" alt=""><div><b>${L('Bugün','Today')}: ${AD[d][0]}</b><small>${AD[d][1]}</small></div><span><img src="g/d_${y}.webp" alt=""><small>${L('Yarın','Next')}</small></span>`;return e};
const D=[...Array(46)].map((_,i)=>[(i*733%1000)/1000,(i*397%1000)/1000,.6+(i*7%10)/12]);let sim=0;
function ciz(g,d,dt){if(!d)return;const W=A.W(),H=A.H(),t=RM?0:A.gz();g.save();
 if(d==='sis'){for(let i=0;i<5;i++){const x=((i*.37+t*.012*(i%2?1:-1))%1.4+1.4)%1.4-.2,y=[.1,.3,.52,.74,.93][i],r=W*(.55+.1*(i%3)),q=g.createRadialGradient(x*W,y*H,0,x*W,y*H,r);q.addColorStop(0,'rgba(226,240,240,.34)');q.addColorStop(1,'rgba(226,240,240,0)');g.fillStyle=q;g.fillRect(0,y*H-r,W,r*2)}}
 else if(d==='firtina'){g.fillStyle='rgba(18,26,58,.24)';g.fillRect(0,0,W,H);g.strokeStyle='rgba(205,230,255,.34)';g.lineWidth=1.4;g.beginPath();for(const[a,b,v]of D){const y=((b+t*v*1.5)%1.1)*H-20,x=((a-t*v*.22)%1.2+1.2)%1.2*W;g.moveTo(x,y);g.lineTo(x-5,y+17*v)}g.stroke();const f=(t+3)%9;if(!RM&&f<.12){g.fillStyle=`rgba(225,235,255,${.22*(1-f/.12)})`;g.fillRect(0,0,W,H)}}
 else if(d==='lodos'){g.lineCap='round';for(let i=0;i<9;i++){const[a,b,v]=D[i],u=(a+t*.32*v)%1.5-.25,y=b*H,x=u*W;g.strokeStyle=`rgba(255,250,226,${.36*Math.max(0,1-Math.abs(u-.5)*1.7)})`;g.lineWidth=2;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+34,y-9,x+74,y);g.stroke()}}
 else if(d==='dolunay'){g.fillStyle='rgba(20,18,72,.26)';g.fillRect(0,0,W,H);const q=g.createRadialGradient(W*.82,H*.12,0,W*.82,H*.12,W*.8);q.addColorStop(0,'rgba(255,248,205,.3)');q.addColorStop(1,'rgba(255,248,205,0)');g.fillStyle=q;g.fillRect(0,0,W,H)}
 else{const q=g.createLinearGradient(0,0,W,H*.6);q.addColorStop(0,'rgba(255,236,170,.2)');q.addColorStop(1,'rgba(255,236,170,0)');g.fillStyle=q;g.fillRect(0,0,W,H)}
 g.restore()}
return{AD,bugun,yarin,gunNo,kart,ciz}};
