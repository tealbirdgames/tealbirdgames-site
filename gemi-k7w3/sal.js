// Başlangıç salı: adada kurulur, denizde toplanan tahtalarla büyür, sonra koca gemi onun üstüne yapılır (Onur, 30.12.2026).
// Köşk, yelken, çark ve ördek salın üstünde durur, ada.js ile giris.js aynı çizimi kullanır. Yerler salın ortasına göredir (y aşağı artar).
window.Sal=function(A){
const{K,R,kam,ek,golge,RM}=A,KR=1.3*K.HC,tas=(a,b)=>[KR*(a+b),KR/2*(b-a)],TEMEL=[-1,0,1].flatMap(a=>[1,0,-1].map(b=>[a,b]));
// kosk1 resminde çatının alt kenarı
const ALT=[[0,205],[78,210],[82,290],[102,352],[126,352],[130,338],[220,334],[300,306],[410,262],[470,228],[540,165],[555,140],[620,130]],KW=138,YER={kosk:[-3,15],direk:[17,-27],cark:[-80,22],ordek:[74,-22]};
const geri=t=>{t=Math.min(1,Math.max(0,t));const u=t-1;return 1+2.7*u*u*u+1.7*u*u};
function karo(g,a,b,x,y,al,don,k){const i=R[(a+b)&1?'sal2':'sal1'];if(!i||!i.width||al<=0)return;const z=kam.z*(k||1),[X,Y]=ek(x,y),w=KR*2.05*z,h=w*i.height/i.width;g.save();g.globalAlpha=al;g.translate(X,Y);if(don)g.rotate(don);g.drawImage(i,-w/2,-h*.445,w,h);g.restore()}
// o.duvar 0-1 alttan yükselir, o.cati 0-1 yukarıdan iner (yoksa çizilmez), o.fener 0-1, o.ez basılma, o.al saydamlık. y: resmin alt kenarı
function kosk(g,x,y,w,o){const I=R.kosk1;if(!I||!I.width)return;const s=w/620*kam.z,[X,Y]=ek(x,y),al=o.al==null?1:o.al,dv=o.duvar==null?1:o.duvar,ct=o.cati==null?1:o.cati,fn=o.fener==null?1:o.fener,ez=o.ez||0;if(al<=0||dv<=0)return;golge(x,y-w*.12,w*.36,.26*al*dv);
 g.save();g.translate(X,Y);g.scale(s*(1+ez),s*(1-ez));g.translate(-310,-534);
 const yol=(P,cik)=>{g.beginPath();P.forEach(([a,b],i)=>i?g.lineTo(a,b):g.moveTo(a,b));g.closePath();if(cik)g.rect(528,212,70,98);g.clip('evenodd')};
 g.save();g.globalAlpha=al;yol([...ALT,[620,534],[0,534]],fn<1);if(dv<1){g.beginPath();g.rect(-10,534-374*dv,640,600);g.clip()}g.drawImage(I,0,0);g.restore();
 if(fn>0&&fn<1){const k=geri(fn);g.save();g.globalAlpha=al*Math.min(1,fn*4);g.translate(563,212);g.scale(k,k);g.translate(-563,-212);g.beginPath();g.rect(528,212,70,98);g.clip();g.drawImage(I,0,0);g.restore()}
 if(ct>0){const u=Math.min(1,ct),e=u*u;g.save();g.globalAlpha=al*Math.min(1,u*5);g.translate(310,200);g.translate(90*(1-e),-330*(1-e));g.rotate(.22*(1-e));g.translate(-310,-200);yol([...ALT,[620,0],[0,0]]);g.drawImage(I,0,0);g.restore()}
 g.restore()}
// direk dik 0-1 yerden kalkar, yelken 0-1 açılır. y: direğin dibi
function yelken(g,x,y,h,dik,ac,al){const D=R.saldirek,Q=R.salyelken;if(!D||!D.width||dik<=0||al<=0)return;const s=h/454*kam.z,[X,Y]=ek(x,y),gz=A.gz();golge(x,y,13,.24*al);g.save();g.globalAlpha=al;g.translate(X,Y);g.rotate(-(1-geri(dik))*1.25+(RM?0:Math.sin(gz*1.4)*.012));g.scale(s,s);g.translate(-150,-442);g.drawImage(D,0,0);
 if(ac>0&&Q&&Q.width){const n=12,t=geri(ac),bh=Q.height/n;for(let i=0;i<n;i++){const u=i/n,yy=48+i*bh*1.03*t,dx=RM?0:(Math.sin(gz*2.3-u*2.6)*7+9)*Math.sin(u*3.14)*t;g.drawImage(Q,0,i*bh,Q.width,bh+1,8+dx,yy,290,bh*1.03*t+1.6)}}g.restore()}
function esya(g,ad,x,y,w,al,don,k){const i=R['g_'+ad];if(!i||!i.width||al<=0)return;const z=kam.z*(k||1),[X,Y]=ek(x,y),W=w*z,H=W*i.height/i.width;golge(x,y+w*.36,w*.3,.24*al);g.save();g.globalAlpha=al;g.translate(X,Y);if(don)g.rotate(don);g.drawImage(i,-W/2,-H/2,W,H);g.restore()}
// salın üstündekileri sıralı çizim listesine (Z) koyar. D: {duvar,cati,fener,dik,ac,cark,ordek} 0-1, ky/oy: çark ve ördeğin yeri, al, kos: köşkü çizme
function ust(Z,g,x,y,D){const al=D.al==null?1:D.al,p=(k,q)=>q||YER[k];if(al<=0)return;if(D.dik>0){const[a,b]=p('direk');Z.push([y+b,()=>yelken(g,x+a,y+b,166,D.dik,D.ac,al)])}
 if(D.ordek>0){const[a,b]=p('ordek',D.oy);Z.push([y+b,()=>esya(g,'ordek',x+a,y+b-14,46,al*Math.min(1,D.ordek*4),RM?0:Math.sin(A.gz()*1.6)*.03,geri(D.ordek))])}
 if(D.duvar>0){const[a,b]=p('kosk');Z.push([y+b-10,()=>kosk(g,x+a,y+b,KW,{duvar:D.duvar,cati:D.cati,fener:D.fener,ez:D.ez,al})])}
 if(D.cark>0){const[a,b]=p('cark',D.ky);Z.push([y+b,()=>esya(g,'cark',x+a,y+b-20,58,al*Math.min(1,D.cark*4),RM?0:(D.don||0),geri(D.cark))])}}
return{ust,KR,KW,DH:166,YER,TEMEL,tas,karo,kosk,yelken,esya,geri}};
