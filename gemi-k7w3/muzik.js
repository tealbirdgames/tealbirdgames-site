// Müzik ve ortam sesi (ElevenLabs, Tealbird hesabı). Hangi ekranda ne çalacağını oyun.js `hangi()` söyler, burası yumuşak geçirir.
// ad: [düzey, döngü uzunluğu sn]. Döngü 0 ise bir kez çalar. Dosyanın başında ve sonunda çeyrek saniye pay vardır, dikiş dosyanın içinde hazırdır.
window.Muzik=function({ses}){
const T={"ev":[0.3,59.9829],"harita":[0.33,36.9278],"savas":[0.38,46.6913],"patron":[0.38,45.0168],"ada":[0.33,53.3378],"buz":[0.36,40.0199],"ates":[0.34,34.2813],"o_ada":[0.4,17.6],"o_buz":[0.4,17.6],"o_ates":[0.4,17.6],"acilis":[0.45,0]},PAY=.25;
let A=null,ana=null,acik=true,B={},sira=[],k={m:{ad:'',n:null,g:null},o:{ad:'',n:null,g:null}},yer={},kisik=0;
const al=ad=>B[ad]||(B[ad]=fetch('muzik/'+ad+'.mp3').then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).then(a=>new Promise((e,h)=>A.decodeAudioData(a,e,h))).catch(()=>{delete B[ad];return null}));
// bellek: açılmış müzik büyük yer tutar, son üç parça kalır
const unut=ad=>{sira=[ad,...sira.filter(x=>x!==ad)];for(const x of sira.splice(4))delete B[x]};
function sus(q,sn){if(!q.n)return;const t=A.currentTime,n=q.n,g=q.g;if(T[q.c]&&T[q.c][1])yer[q.c]=(q.y+t-q.t)%T[q.c][1];g.gain.cancelScheduledValues(t);g.gain.setValueAtTime(g.gain.value,t);g.gain.linearRampToValueAtTime(0,t+sn);n.stop(t+sn+.05);n.onended=()=>g.disconnect();q.n=q.g=null;q.c=''}
function cal(q,ad,gec){if(q.ad===ad)return;q.ad=ad;sus(q,gec);if(!ad||!A||!acik)return;
 al(ad).then(b=>{if(!b){if(q.ad===ad)q.ad='';return}if(q.ad!==ad||q.n||!acik)return;unut(ad);const n=A.createBufferSource(),g=A.createGain(),t=A.currentTime,[z,u]=T[ad],y=u?(ad==='ev'||ad==='harita'?yer[ad]||0:0):0;n.buffer=b;if(u){n.loop=true;n.loopStart=PAY;n.loopEnd=PAY+u}g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(z,t+(u?gec:.15));n.connect(g).connect(ana);n.start(t,u?PAY+y:0);Object.assign(q,{n,g,t,y,c:ad})})}
return{
 // ikinci çağrı: ses yeniden kuruldu. Çalan parça kaldığı yerden yeni sese geçer
 ac(ac,cikis){if(A){for(const q of[k.m,k.o]){if(q.n){if(T[q.c]&&T[q.c][1])yer[q.c]=(q.y+A.currentTime-q.t)%T[q.c][1];q.n=q.g=null;q.c=''}q.ad=''}kisik=0}A=ac;ana=A.createGain();ana.connect(cikis)},
 // ad: müzik, ort: ortam sesi (kuş, rüzgâr, lav)
 sec(ad,ort){if(!A)return;cal(k.m,acik?ad:'',ad==='savas'||ad==='patron'?.5:1.2);cal(k.o,ses()?ort:'',1.5)},
 // büyük kutlama çalarken müzik geri çekilir
 kis(sn){if(!A)return;const t=A.currentTime,v=ana.gain;if(t<kisik)v.cancelScheduledValues(t);kisik=t+sn+1;v.setValueAtTime(v.value,t);v.linearRampToValueAtTime(.18,t+.12);v.setValueAtTime(.18,t+sn);v.linearRampToValueAtTime(1,t+sn+.9)},
 set acik(v){acik=v;if(!v&&A){k.m.ad='';sus(k.m,.3)}},get acik(){return acik},
 get simdi(){return{muzik:k.m.c||'',istenen:k.m.ad,ortam:k.o.c||'',duzey:k.m.g?k.m.g.gain.value:0,kis:ana?ana.gain.value:1}}}};
