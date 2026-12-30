// Kayıtlı sesler (ElevenLabs, Tealbird hesabı; seçim ve kaynak: gemi-hazir/ses). Kayıt inmediyse cal() false döner, oyun.js eski kodla yapılan sesi çalar.
// ad: [ses düzeyi, en az aralık (sn), perde oynaması]
window.Ses=function(){
const T={tik:[.3,.05,0],altin:[.34,.07,.05],kereste:[.42,.1,.05],inci:[.4,.1,0],cekic:[.42,.07,.08],yerles:[.75,.1,0],tamam:[.34,.25,0],kotu:[.4,.25,0],boru:[.4,.5,0],top:[.62,.09,.07],ahsap:[.5,.09,.1],patla:[.75,.14,.05],kilic:[.26,.09,.12],tufek:[.55,.09,.08],capa:[.5,.1,.08],zipkin:[.6,.1,.06],havan:[.5,.12,.05],su:[.36,.1,.06],ahtapot:[.55,1,0],zafer:[.5,1,0],firtina:[.6,1.5,0],deniz:[.2,0,0]},ENCOK=14;
let A=null,ana,B={},son={},acik=0,basla=null;
// denizin sonu başına yumuşak bağlanır, dönerken tıklamaz
function dongu(b){const f=b.sampleRate*1.5|0,p=b.sampleRate*.1|0,n=b.length-2*p-f,y=A.createBuffer(b.numberOfChannels,n,b.sampleRate);for(let k=0;k<b.numberOfChannels;k++){const a=b.getChannelData(k),d=y.getChannelData(k);for(let i=0;i<n;i++)d[i]=i<f?a[p+i]*Math.sin(i/f*1.5708)+a[p+n+i]*Math.cos(i/f*1.5708):a[p+i]}return y}
function deniz(b,eski){const n=A.createBufferSource(),g=A.createGain(),t=A.currentTime;n.buffer=dongu(b);n.loop=true;g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(T.deniz[0],t+2);n.connect(g).connect(ana);n.start();eski(2)}
return{
 ac(ac,cikis,eskiDeniz){A=ac;ana=cikis;if(basla)return;basla=Object.keys(T).reduce((q,k)=>q.then(()=>fetch('ses/'+k+'.mp3')).then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).then(a=>new Promise((e,h)=>A.decodeAudioData(a,e,h))).then(b=>{if(k==='deniz')deniz(b,eskiDeniz);else B[k]=b}).catch(()=>{}),Promise.resolve())},
 cal(k){if(k==='sandik')k='inci';const b=B[k],a=T[k];if(!b)return false;const t=A.currentTime;if(t-(son[k]??-9)<a[1]||acik>=ENCOK)return true;son[k]=t;const n=A.createBufferSource(),g=A.createGain();n.buffer=b;n.playbackRate.value=1+(Math.random()*2-1)*a[2];g.gain.value=a[0];n.connect(g).connect(ana);acik++;n.onended=()=>{acik--;g.disconnect()};n.start();return true},
 get hazir(){return Object.keys(B)}}};
