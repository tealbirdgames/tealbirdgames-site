// Keşif adasının zemini (Cem, 29.12.2026): kıvrılan bir patika ve yan koylar. Kodla çizilir, yakınlaşınca bulanıklaşmaz.
// Renkler eski ada resminden (ada_zemin.webp) alındı. Ada.js yalnız buradaki uzaklığı (kd) ve yolu (yol) bilir.
// Her ada kendi yolu, koyları ve renkleriyle kurulur (30.12.2026: haritadaki adalar da bunu kullanır, bkz. kesif.js).
window.AdaYerKur=(YOL,KOY,T={})=>{
T={su3:'rgba(150,250,240,.34)',su2:'rgba(205,255,246,.46)',alt:['#a06a33','#dba765'],kiyi:'#f3cb8c',boya:'rgba(255,244,205,.34)',cim:['#7fb53a','#d4f07c','#9ad14a'],ot:['#3f7a22','#e2f889','#a9d650','#5a9a30'],iz:['rgba(238,196,124,.4)','rgba(248,212,146,.5)'],ayak:'rgba(170,112,54,.3)',golge:[150,84,30],...T};
const EG=1.2,X0=-820,Y0=-1340,AR=14,NX=118,NY=192;
const parca=(x,y,a,b)=>{const dx=b[0]-a[0],dy=(b[1]-a[1])*EG,px=x-a[0],py=(y-a[1])*EG,t=Math.max(0,Math.min(1,(px*dx+py*dy)/(dx*dx+dy*dy)));return Math.hypot(px-dx*t,py-dy*t)-(a[2]+(b[2]-a[2])*t)};
const smin=(a,b,k)=>{const h=Math.max(0,k-Math.abs(a-b))/k;return Math.min(a,b)-h*h*k*.25};
const ham=(x,y)=>{let d=1e9;for(let i=1;i<YOL.length;i++)d=smin(d,parca(x,y,YOL[i-1],YOL[i]),70);for(const[a,b]of KOY)d=smin(d,parca(x,y,a,b),80);return d+8*Math.sin(x*.021+y*.013)+7*Math.sin(y*.031-x*.017+2)+4*Math.sin((x+y)*.047)};
const F=new Float32Array(NX*NY);for(let j=0;j<NY;j++)for(let i=0;i<NX;i++)F[j*NX+i]=ham(X0+i*AR,Y0+j*AR);
// kıyıya uzaklık: eksi içeride, artı suda
const kd=(x,y)=>{const u=Math.max(0,Math.min(NX-1.01,(x-X0)/AR)),v=Math.max(0,Math.min(NY-1.01,(y-Y0)/AR)),i=u|0,j=v|0,a=u-i,b=v-j,k=j*NX+i;return(F[k]*(1-a)+F[k+1]*a)*(1-b)+(F[k+NX]*(1-a)+F[k+NX+1]*a)*b};
const egim=(x,y)=>{const a=kd(x+8,y)-kd(x-8,y),b=kd(x,y+8)-kd(x,y-8),u=Math.hypot(a,b)||1;return[a/u,b/u]};
// bir noktadan verilen yönde kıyıya kadar yürü, k: kıyıdan ne kadar açıkta dursun
const kiyi=(x,y,dx,dy,k)=>{const u=Math.hypot(dx,dy);dx/=u;dy/=u;for(let i=0;i<160&&kd(x,y)<k;i++){x+=dx*6;y+=dy*6}return[x,y]};
// seviye çizgileri (yürüyen kareler)
function cizgi(sv){const K=new Map(),ekle=(a,b,p,q)=>{for(const[u,v,w]of[[a,b,p],[b,a,q]]){let e=K.get(u);if(!e)K.set(u,e={p:w,k:[]});e.k.push(v)}};
 for(let j=0;j<NY-1;j++)for(let i=0;i<NX-1;i++){const k=j*NX+i,a=F[k]-sv,b=F[k+1]-sv,c=F[k+NX+1]-sv,d=F[k+NX]-sv,n=(a<0)|(b<0)<<1|(c<0)<<2|(d<0)<<3;if(!n||n===15)continue;const x=X0+i*AR,y=Y0+j*AR,U=['h'+k,[x+AR*a/(a-b),y]],S=['v'+(k+1),[x+AR,y+AR*b/(b-c)]],A=['h'+(k+NX),[x+AR*d/(d-c),y+AR]],T=['v'+k,[x,y+AR*a/(a-d)]];
  for(const[p,q]of{1:[[T,U]],2:[[U,S]],3:[[T,S]],4:[[S,A]],5:[[T,U],[S,A]],6:[[U,A]],7:[[T,A]],8:[[A,T]],9:[[A,U]],10:[[U,S],[A,T]],11:[[A,S]],12:[[S,T]],13:[[S,U]],14:[[U,T]]}[n])ekle(p[0],q[0],p[1],q[1])}
 const L=[];while(K.size){let u=K.keys().next().value,o=null;const l=[];while(u!=null){const e=K.get(u);if(!e)break;K.delete(u);l.push(e.p);const n=e.k.find(v=>v!==o&&K.has(v));o=u;u=n}if(l.length>6)L.push(l)}return L}
const yolYap=L=>{const p=new Path2D();for(const l of L){const n=l.length,o=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2],m=o(l[n-1],l[0]);p.moveTo(m[0],m[1]);for(let i=0;i<n;i++){const q=o(l[i],l[(i+1)%n]);p.quadraticCurveTo(l[i][0],l[i][1],q[0],q[1])}p.closePath()}return p};
const C0=cizgi(0),P={su3:yolYap(cizgi(64)),su2:yolYap(cizgi(36)),k:yolYap(C0),ic:yolYap(cizgi(-20))};
// patikanın orta çizgisi: yumuşatılmış, eşit aralıklı
const ORTA=(()=>{const L=[],n=YOL.length,g=i=>YOL[Math.max(0,Math.min(n-1,i))];for(let i=0;i<n-1;i++)for(let k=0;k<24;k++){const t=k/24,a=g(i-1),b=g(i),c=g(i+1),d=g(i+2),f=j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t*t*t);L.push([f(0),f(1)])}L.push(YOL[n-1].slice(0,2));let s=0;return L.map((p,i)=>{if(i)s+=Math.hypot(p[0]-L[i-1][0],p[1]-L[i-1][1]);return[p[0],p[1],s]})})(),BOY=ORTA[ORTA.length-1][2];
const yolda=s=>{let i=1;while(i<ORTA.length-1&&ORTA[i][2]<s)i++;const a=ORTA[i-1],b=ORTA[i],t=Math.max(0,Math.min(1,(s-a[2])/(b[2]-a[2]||1)));return[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]};
const neresi=(x,y)=>{let m=1e9,s=0;for(const p of ORTA){const u=(p[0]-x)**2+(p[1]-y)**2;if(u<m){m=u;s=p[2]}}return s};
const izle=(b,e)=>{const p=new Path2D();ORTA.forEach(([x,y,s],i)=>{if(s<b||s>e)return;p.lineTo(x,y)});return p},IZ=izle(60,BOY-90),IZK=KOY.map(([a,b])=>{const p=new Path2D(),s=yolda(neresi(a[0],a[1]));p.moveTo(s[0],s[1]);p.quadraticCurveTo(a[0],a[1],b[0]-(b[0]-a[0])*.18,b[1]-(b[1]-a[1])*.18);return p});
// rastgele ama hep aynı süsler
let to=11;const r=()=>(to=to*16807%2147483647)/2147483647;
const ayak=[];for(let s=70;s<BOY-60;s+=27){const a=yolda(s),b=yolda(s+6),u=Math.hypot(b[0]-a[0],b[1]-a[1])||1,k=(ayak.length&1?1:-1)*9,q=(r()-.5)*16;ayak.push([a[0]-(b[1]-a[1])/u*(k+q),a[1]+(b[0]-a[0])/u*(k+q)*.7,Math.atan2(b[1]-a[1],b[0]-a[0])])}
const OT=[],TAS=[],CIM=[];for(const l of C0)for(let i=0;i<l.length;i+=1){const[x,y]=l[i],[ex,ey]=egim(x,y);if(ey<-.35&&r()<.32){const b=26+r()*44;CIM.push([x-ex*(b*.55),y-ey*(b*.35),b,b*.42,r()*.5-.25]);const n=1+(r()*2.4|0);for(let k=0;k<n;k++)OT.push([x-ex*18+(r()-.5)*b*1.3,y-ey*14+r()*10,20+r()*16,r()*3|0])}else if(r()<.07)TAS.push([x-ex*(34+r()*40),y-ey*(30+r()*30),5+r()*9])}
for(let i=0;i<1500&&OT.length<190;i++){const x=X0+r()*NX*AR,y=Y0+r()*NY*AR,s=yolda(neresi(x,y));if(kd(x,y)<-34&&Math.hypot(x-s[0],y-s[1])>86)OT.push([x,y,17+r()*13,r()*3|0])}
OT.sort((a,b)=>a[1]-b[1]);
const tuval=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);return c};
const OTR=[[[-22,-26,8],[-9,-44,9],[4,-54,10],[17,-38,9],[27,-20,7]],[[-15,-38,9],[0,-28,8],[14,-50,10],[26,-26,7]],[[-24,-34,8],[-6,-52,10],[10,-34,9],[22,-42,8]]].map(L=>tuval(96,84,q=>{q.translate(48,74);q.lineJoin='round';q.fillStyle='rgba(96,66,24,.2)';q.beginPath();q.ellipse(0,1,30,7,0,0,7);q.fill();for(const[x,y,w]of L){q.beginPath();q.moveTo(x*.42-w*.6,2);q.quadraticCurveTo(x*.5-w*.4,y*.55,x,y);q.quadraticCurveTo(x*.62+w*.55,y*.5,x*.42+w*.7,2);q.closePath();q.lineWidth=2.4;q.strokeStyle=T.ot[0];q.stroke();const d=q.createLinearGradient(0,y,0,2);d.addColorStop(0,T.ot[1]);d.addColorStop(.45,T.ot[2]);d.addColorStop(1,T.ot[3]);q.fillStyle=d;q.fill();q.beginPath();q.moveTo(x*.44-w*.1,-3);q.quadraticCurveTo(x*.54,y*.54,x-.6,y+3);q.lineWidth=1.5;q.strokeStyle='rgba(240,255,180,.55)';q.stroke()}}));
// ışık katmanı: kıyıya inen yamaç, küçük kum tepeleri ve çiğnenmiş patika bir yükseklik haritası olur, güneş sol üstten vurur. Bir kez hesaplanır, yumuşak olduğu için yakınlaşınca bozulmaz
const gurultu=(x,y)=>{const f=(i,j)=>{let h=i*374761393+j*668265263;h=(h^h>>>13)*1274126177;return((h^h>>>16)>>>0)/4294967295},i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,u=a*a*(3-2*a),v=b*b*(3-2*b);return(f(i,j)*(1-u)+f(i+1,j)*u)*(1-v)+(f(i,j+1)*(1-u)+f(i+1,j+1)*u)*v};
let ISK=null;const iskYap=()=>{const H=new Float32Array(NX*NY),O=ORTA.filter((_,i)=>i%5===0);for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){const x=X0+i*AR,y=Y0+j*AR,k=F[j*NX+i],t=Math.max(0,Math.min(1,-k/95));let m=1e9;if(k<0)for(const p of O){const u=(p[0]-x)**2+(p[1]-y)**2;if(u<m)m=u}
  H[j*NX+i]=t*t*(3-2*t)*46+(gurultu(x/150,y/120)*26+gurultu(x/62+9,y/50)*11)*Math.min(1,-Math.min(0,k)/40)-9*Math.exp(-m/2400)}
 return tuval(NX,NY,(q)=>{const im=q.createImageData(NX,NY),d=im.data;for(let j=1;j<NY-1;j++)for(let i=1;i<NX-1;i++){const k=j*NX+i,gx=(H[k+1]-H[k-1])/(2*AR),gy=(H[k+NX]-H[k-NX])/(2*AR),n=1/Math.hypot(gx,gy,.62),s=(gx*.52+gy*.62)*-1*n+.0,ic=Math.max(0,1+F[k]/26),v=s*1.15-(F[k]<0?ic*.10:0),o=k*4;
   if(v<0){[d[o],d[o+1],d[o+2]]=T.golge;d[o+3]=Math.min(118,-v*205)}else{d[o]=255;d[o+1]=248;d[o+2]=214;d[o+3]=Math.min(120,v*185)}}q.putImageData(im,0,0)})};
let TAN=null;const tanYap=g=>g.createPattern(tuval(256,256,q=>{let t=77;const f=()=>(t=t*16807%2147483647)/2147483647;for(let i=0;i<1500;i++){const a=f()*256,b=f()*256,c=f()<.6;q.fillStyle=c?`rgba(150,96,44,${.10+f()*.16})`:`rgba(255,252,232,${.16+f()*.26})`;q.beginPath();q.ellipse(a,b,.7+f()*1.1,.5+f()*.7,0,0,6.3);q.fill()}
 q.lineCap='round';for(let i=0;i<9;i++){const a=f()*256,b=f()*256,w=26+f()*40;for(const[y,c]of[[0,'rgba(168,112,54,.13)'],[1.8,'rgba(255,250,226,.22)']]){q.strokeStyle=c;q.lineWidth=1.7;q.beginPath();q.moveTo(a,b+y);q.quadraticCurveTo(a+w*.5,b-5+y,a+w,b+y);q.stroke()}}}),'repeat');
const CAK=[0,1,2].map(n=>tuval(64,48,q=>{const T=[['#f6e2bd','#c39a66','#8c6338'],['#dfe1dc','#9ba09a','#63675f'],['#f3d3a4','#b98a55','#7d5630']][n];q.fillStyle='rgba(90,56,22,.32)';q.beginPath();q.ellipse(36,33,25,10,0,0,6.3);q.fill();const d=q.createRadialGradient(22,14,2,30,24,28);d.addColorStop(0,T[0]);d.addColorStop(.6,T[1]);d.addColorStop(1,T[2]);q.fillStyle=d;q.beginPath();q.ellipse(31,24,23,15,-.15,0,6.3);q.fill();q.fillStyle='rgba(255,255,255,.4)';q.beginPath();q.ellipse(23,16,7,3.4,-.4,0,6.3);q.fill()}));
const CIMR=tuval(176,96,q=>{q.translate(88,45);const e=(x,y,k,c)=>{q.fillStyle=c;q.beginPath();q.ellipse(x,y,80*k,40*k,0,0,6.3);q.fill()};e(3,6,1.02,'rgba(84,72,24,.28)');e(0,3,1,T.cim[0]);const d=q.createLinearGradient(-40,-40,34,40);d.addColorStop(0,T.cim[1]);d.addColorStop(1,T.cim[2]);e(0,0,.96,d)});
let KUM=null;const kumYap=(g,i)=>{const w=440,h=250;const c=tuval(w*2,h*2,q=>{for(const[a,b]of[[0,0],[1,0],[0,1],[1,1]]){q.save();q.translate(a?w*2:0,b?h*2:0);q.scale(a?-1:1,b?-1:1);q.drawImage(i,470,310,w,h,0,0,w,h);q.restore()}q.fillStyle=T.boya;q.fillRect(0,0,w*2,h*2)});return g.createPattern(c,'repeat')};
// zemin: dünya biriminde çizilir, tuval kameraya göre taşınır
function ciz(g,resim,X,Y,z,gz,RM,B){if(!KUM&&resim&&resim.width)KUM=kumYap(g,resim);const n=RM?0:Math.sin(gz*.9),gor=(x,y,m)=>x>B[0]-m&&x<B[2]+m&&y>B[1]-m&&y<B[3]+m;g.save();g.translate(X,Y);g.scale(z,z);g.lineJoin='round';
 g.fillStyle=T.su3;g.fill(P.su3);g.fillStyle=T.su2;g.fill(P.su2);g.strokeStyle=`rgba(244,255,252,${.4+.2*n})`;g.lineWidth=36+14*n;g.stroke(P.k);g.strokeStyle='rgba(248,255,252,.85)';g.lineWidth=13+4*n;g.save();g.translate(0,9);g.stroke(P.k);g.restore();
 // alt kenarda ıslak kum kalınlığı, sonra adanın kendisi
 for(const[y,c]of[[16,T.alt[0]],[8,T.alt[1]]]){g.save();g.translate(0,y);g.fillStyle=c;g.fill(P.k);g.restore()}g.fillStyle=T.kiyi;g.fill(P.k);g.strokeStyle='rgba(255,232,186,.55)';g.lineWidth=2.4;g.stroke(P.k);
 g.save();g.translate(0,-7);g.fillStyle=KUM||'#f9e3b1';g.fill(P.ic);g.restore();g.save();g.clip(P.k);
 for(const[x,y,a,b,t]of CIM)if(gor(x,y,90)){g.save();g.translate(x,y);g.rotate(t);g.drawImage(CIMR,-a*1.1,-b*1.12,a*2.2,b*2.4);g.restore()}
 g.lineCap='round';for(const[p,w]of[[IZ,86],...IZK.map(p=>[p,46])]){g.strokeStyle=T.iz[0];g.lineWidth=w;g.stroke(p);g.strokeStyle=T.iz[1];g.lineWidth=w*.62;g.stroke(p)}
 g.fillStyle=T.ayak;for(const[x,y,a]of ayak)if(gor(x,y,20)){g.beginPath();g.ellipse(x,y,7.5,4,a,0,6.3);g.fill()}
 if(!ISK){ISK=iskYap();TAN=tanYap(g)}if(z>.55){g.fillStyle=TAN;g.fillRect(Math.max(X0,B[0]-20),Math.max(Y0,B[1]-20),Math.min(NX*AR,B[2]-B[0]+40),Math.min(NY*AR,B[3]-B[1]+40))}g.drawImage(ISK,X0-AR/2,Y0-AR/2,NX*AR,NY*AR);g.restore();
 for(const[x,y,b]of TAS)if(gor(x,y,30)){const w=b*2.75;g.drawImage(CAK[(Math.abs(x*7+y*3)|0)%3],x-w*.48,y-w*.38,w,w*.75)}
 g.restore()}
const ot=(g,o,X,Y,z,s)=>{const w=o[2]*1.9*z,h=w*84/96;g.save();g.translate(X,Y);if(s)g.transform(1,0,s,1,0,0);g.drawImage(OTR[o[3]],-w/2,-h*.88,w,h);g.restore()};
return{YOL,KOY,BOY,kd,egim,kiyi,yolda,neresi,ciz,ot,OT}};
// oyunun ilk adası. Yolun durakları: x, y, yarı genişlik (uyanış → sal). Yan koylarda hazineler var, uğramak isteğe bağlı
window.AdaYer=AdaYerKur([[140,1010,190],[-40,770,170],[-190,500,185],[-60,230,182],[180,30,200],[170,-260,182],[-30,-480,195],[70,-770,232],[-190,-960,208],[-470,-960,206]],[[[-230,480,120],[-505,372,128]],[[220,-260,120],[480,-322,128]],[[110,-800,130],[415,-930,136]]]);
