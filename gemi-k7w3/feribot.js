// Baskına çıkış (Cem, 30.12.2026: "küçük feribotlar oluşsun, askerlerimiz ona binip görüntüden çıksınlar").
// Sıra: kamera bordaya iner → feribotlar suya düşer → askerler sırayla atlar → düdük, feribotlar hızlanıp çıkar → köpük perdesi → rakip gemi.
// Yaklaşık 2,5 sn. Ekrana dokununca geçilir, azaltılmış harekette hiç oynamaz.
window.Feribot=function(A){
const {K,R,ek,kam,birlik,PH,kopuk,duman,golge,kop,cal,RM,olcXY}=A,kis=K.kis;
// feribot resmi (sağ alta gider): en, boy, su çizgisinin ortası, güvertedeki yerler, ön korkuluğun üst çizgisi
const F={w:520,h:481,ax:.5,ay:.8,baca:[.22,0],yer:[[.5,.545],[.62,.58],[.42,.595],[.74,.615],[.53,.64],[.65,.665],[.83,.62]],on:[[.28,.575],[.36,.63],[.42,.685],[.47,.72],[.51,.7],[.54,.675],[.68,.69],[.8,.68],[.92,.645],[.9,.61],[.98,.59],[1,.6],[1,1],[0,1],[0,.62],[.2,.62]]},EN=265;
// köpük parçaları gemi ölçeğiyle yer değiştirir (oyun.js), burada tersini veririz
const kopK=(x,y,n,r,v)=>{const o=A.olc();kop(743+(x-743)/o,400+(y-400)/o,n,r,'kopuk',v)};
let S=null,perde=0,pKap=false;
const yum=u=>u<0?0:u>1?1:u*u*(3-2*u),cik=u=>u<=0?0:u>=1?1:1-Math.pow(1-u,3);
const BIN=.42,ATLA=.34,DUDUK=.24,GIT=.95;
// ordudan en çok 14 temsilci: her türden payına göre, kaptan en önde
function temsil(){const s=A.s(),L=[],top=Object.values(s.ordu).reduce((a,b)=>a+b,0),en=Math.min(top,13);for(const t in s.ordu)if(s.ordu[t]>0){const n=Math.max(1,Math.round(s.ordu[t]/top*en));for(let i=0;i<n&&i<s.ordu[t];i++)L.push({t,v:s.ask[t]})}const kar=L.map((q,i)=>[(i*7)%L.length+i*.01,q]).sort((a,b)=>a[0]-b[0]).map(q=>q[1]).slice(0,13);if(K.kapHazir(s))kar.unshift({t:'kaptan',v:s.kaptan.sv});return kar}
function basla(bitti){const L=temsil(),i=R.feribot;if(RM||!L.length||!i||!i.naturalWidth){bitti();return}
 const N=F.yer.length||5,o=A.olc(),alt_=x=>{let m=-1e9;K.KENAR.forEach(([a,b],i,G)=>{const[c,d]=G[(i+1)%G.length];if((a<=x)!==(c<=x))m=Math.max(m,b+(d-b)*(x-a)/(c-a))});return m},x0=743+70*o/K.olc(8),E=[x0,x0-280,x0+110].map(x=>[x,alt_(x)-6]),n=kis(Math.ceil(L.length/N),1,3),B=[...Array(n)].map((_,j)=>{const[x,y]=[E[j][0]+[8,4,70][j],E[j][1]+[60,60,150][j]+80*o];return{x,y,t0:.12+j*.1,sira:j,sicra:0,L:[]}});
 L.forEach((q,j)=>{const b=B[j%n],k=b.L.length;if(k>=N)return;const[px,py]=F.yer[k],e=EN/F.w,hx=b.x+(px-F.ax)*F.w*e,hy=b.y+(py-F.ay)*F.h*e,[bx,by]=E[b.sira];b.L.push({...q,sx:bx+(k-2)*16,sy:by-(k%2)*8,hx,hy,t0:BIN+b.sira*.08+k*.07,ind:0})});
 const son=Math.max(...B.flatMap(b=>b.L.map(a=>a.t0)))+ATLA+.12;S={t:0,B,son,bitti,d:0,k0:{...kam},k1:[(E[0][0]+E[1][0])/2+50,(E[0][1]+E[1][1])/2+95]};document.getElementById('o').classList.add('sahne');cal('su')}
function gec(){if(S&&!pKap){S.t=Math.max(S.t,S.son+DUDUK+GIT*.72)}}
function tik(dt){if(perde>0&&!S){perde=Math.max(0,perde-dt/.32)}if(!S)return;const q=S;q.t+=dt;const u=yum(q.t/.42),W=A.W(),H=A.H(),z=W/620;kam.x=q.k0.x+(q.k1[0]-q.k0.x)*u;kam.y=q.k0.y+(q.k1[1]-q.k0.y)*u;kam.z=q.k0.z+(z-q.k0.z)*u;
 const g0=q.son+DUDUK;if(!q.d&&q.t>q.son){q.d=1;cal('duduk')}
 if(q.t>g0+GIT*.68){pKap=true;perde=Math.min(1,perde+dt/.24)}
 if(perde>=1){const f=q.bitti;S=null;pKap=false;document.getElementById('o').classList.remove('sahne');f()}}
// bir feribotun o anki yeri: düşüş, suda oturma, düdükte geri yaslanma, çıkış
function yer(b){const t=S.t,d=t-b.t0;if(d<0)return null;let x=b.x,y=b.y,al=1,h=0,don=0,ez=0;if(d<.26){const u=d/.26;h=120*(1-u*u);al=Math.min(1,u*2.5)}else{const v=d-.26;h=-7*Math.exp(-v*5)*Math.cos(v*16);ez=.05*Math.exp(-v*9)*Math.cos(v*18);if(!b.ind){b.ind=1;kopK(x,y+16,16,9,150);cal('su')}}
 for(const a of b.L){const v=t-a.t0-ATLA;if(v>0&&v<.3)h-=4*Math.sin(v/.3*3.14)}
 const g0=S.son+DUDUK+b.sira*.07,g=t-g0;if(g>-.2&&g<=0){const u=yum((g+.2)/.2);x-=13*u;y-=8*u;don=-.02*u}else if(g>0){const u=g/GIT,k=-13+980*Math.pow(u,2.1);x+=k;y+=k*.56;don=-.045*Math.min(1,g*5)}
 don+=Math.sin(t*3.1+b.sira*2)*.012;return{x,y:y-h,h,al,don,ez,g}}
function cizFeribot(g,b,dt){const P=yer(b);if(!P)return;const i=R.feribot,c=EN/F.w*kam.z,[X,Y]=ek(P.x,P.y),w=F.w*c,h=F.h*c,t=S.t;
 {const[X0,Y0]=ek(P.x,P.y+Math.max(0,P.h));g.save();g.globalAlpha=.3*P.al*(1-Math.min(.6,Math.max(0,P.h)/200));g.fillStyle='#0a3c4a';g.beginPath();g.ellipse(X0+6*kam.z,Y0+14*kam.z,w*.44,w*.2,.42,0,6.3);g.fill();g.restore();if(P.h<5){const e=Math.sin(t*4+b.sira);g.save();g.strokeStyle='rgba(240,255,252,.6)';g.lineWidth=4*kam.z;g.beginPath();g.ellipse(X0,Y0+12*kam.z,w*(.44+.02*e),w*(.2+.012*e),.42,0,6.3);g.stroke();g.restore()}}
 if(P.g>0&&Math.random()<dt*70)kopK(P.x-90,P.y-20,2,11,40);if((P.g>-.25&&P.g<.12||P.g>0&&Math.random()<.3)&&Math.random()<dt*50)kop(P.x+(F.baca?F.baca[0]-F.ax:-.3)*EN,P.y+(F.baca?F.baca[1]-F.ay:-.5)*F.h*EN/F.w,1,8,'duman',30);
 const ciz=yol=>{g.save();g.globalAlpha=P.al;g.translate(X,Y);g.rotate(P.don);g.scale(1+P.ez,1-P.ez);if(yol){g.beginPath();yol.forEach(([a,b2],j)=>j?g.lineTo((a-F.ax)*w,(b2-F.ay)*h):g.moveTo((a-F.ax)*w,(b2-F.ay)*h));g.closePath();g.clip()}g.drawImage(i,-F.ax*w,-F.ay*h,w,h);g.restore()};
 ciz();const dx=P.x-b.x,dy=P.y-b.y;for(const a of b.L.filter(a=>t>=a.t0+ATLA).sort((p,q)=>p.hy-q.hy)){if(!a.ind){a.ind=1;cal('tik')}const v=t-a.t0-ATLA,ez=v<.2?.16*Math.sin(v/.2*3.14):0;birlik(a.t,'a',a.v,P.g>0&&P.g<.5?2:0,a.hx+dx,a.hy+dy,(PH[a.t]||42)*.92,1,P.al,0,ez,1)}
 if(F.on)ciz(F.on);
 for(const a of b.L){const u=(t-a.t0)/ATLA;if(u<0||u>=1)continue;const x=a.sx+(a.hx-a.sx)*u,y=a.sy+(a.hy-a.sy)*u-Math.sin(u*3.14)*58;birlik(a.t,'a',a.v,u<.75?2:0,x,y,(PH[a.t]||42)*.92,1,1,.12*Math.sin(u*6.28),0,1)}
 // sırasını bekleyenler bordada
 for(const a of b.L)if(t<a.t0&&t>.1)birlik(a.t,'a',a.v,0,a.sx,a.sy,(PH[a.t]||42)*.92,1,Math.min(1,(t-.1)*6),0,t>a.t0-.1?.1:0,1)}
function ekle(Z,g,dt){if(!S)return;[...S.B].sort((a,b)=>a.y-b.y).forEach((b,i)=>Z.push([1800+i,()=>cizFeribot(g,b,dt)]))}
// köpük perdesi: sağ alttan süpürerek kapanır, rakip denizinde açılır
function ust(g){if(perde<=0)return;const W=A.W(),H=A.H(),u=yum(perde),d=(W+H)*1.15;g.save();g.translate(W,H);g.rotate(-.6);g.translate(-W,-H);const y=S?H*1.9-d*1.5*u:null;g.restore();g.save();g.globalAlpha=1;const r=Math.hypot(W,H)*1.05*u;
 for(const[c,k]of[['#f3fffc',1],['#aef0e8',.94],['#1f97a8',.87]]){g.fillStyle=c;g.beginPath();for(let i=0;i<=40;i++){const a=i/40*6.2832,q=r*k*(1+.035*Math.sin(a*9+perde*7)),x=(S?W*.86:W*.5)+Math.cos(a)*q*1.15,yy=(S?H*.8:H*.45)+Math.sin(a)*q*1.15;i?g.lineTo(x,yy):g.moveTo(x,yy)}g.fill()}g.restore()}
return{basla,gec,tik,ekle,ust,get acik(){return!!S},get t(){return S?S.t:null}}};
