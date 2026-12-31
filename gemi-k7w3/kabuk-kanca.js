// Oyundan takip olayları. Oyunun kuralına dokunmaz: yalnız kabukta, mantik.js işlevlerinin önündeki ve sonundaki altın, kereste ve inci farkına bakar.
// Küçük gelirler nedene göre toplanıp dakikada bir gönderilir. Olay listesi: kabuk/OLAYLAR.md
(function(){'use strict';
const B=window.KABUK;if(!B||!B.yerel&&!B.izle)return;
const R=['altin','kereste','inci'],olay=(t,v)=>B.olay(t,v),yv=x=>Math.round(x);
let O=null,K=null,derin=0,top={},son=null,sonS=null,bilinen=null,ders=null,gorev=null,savasT=0,ekranT='';
const S=()=>O&&O.s(),bak=s=>R.map(k=>+s[k]||0);
const ekle=(k,neden,n)=>{if(Math.abs(n)<.01)return;const a=k+'|'+neden;top[a]=(top[a]||0)+n};
function bosalt(){const s=S();if(!s)return;for(const a in top){const n=yv(top[a]);if(!n)continue;top[a]-=n;if(Math.abs(top[a])<.01)delete top[a];const[k,neden]=a.split('|');olay('ekonomi',{kaynak:k,miktar:n,alt:neden,bakiye:yv(s[k])})}}
// Kale işlevini sarar: farkı nedenine yazar, sonra(işlev sonucu, argümanlar) çağrılır. Yalnız en dıştaki çağrı ölçülür
function sar(ad,neden,sonra){const f=K[ad];if(typeof f!=='function')return;K[ad]=function(s,...a){if(!s||s!==S()||derin)return f.call(this,s,...a);const o=bak(s);let on=null;try{on=sonra&&sonra.once&&sonra.once(s,a)}catch{}derin++;let r;try{r=f.call(this,s,...a)}finally{derin--}
 try{const n=typeof neden==='function'?neden(a,r):neden;kaydir(s,o,n);if(sonra)sonra(r,a,s,on)}catch(e){B.hata('kanca_'+ad,e&&e.message)}return r}}
// ölçülen fark "bilinen"e işlenir ki saniyelik bakış onu ikinci kez saymasın
function kaydir(s,o,n){const y=bak(s);R.forEach((k,i)=>{const d=y[i]-o[i];if(d){ekle(k,n,d);if(bilinen&&sonS===s)bilinen[i]+=d}})}
const bina=(s,id)=>s.bina.find(b=>b.id===id);
function kur(o){O=o;K=o.K;
 sar('topla','uretim');sar('yukselt','yukseltme',(r,[id],s)=>{if(r){const b=bina(s,id);olay('bina_basladi',{alt:b&&b.tip,seviye:b?b.sv+1:0})}});
 sar('kur','insaat',(r,[tip])=>{if(r)olay('bina_basladi',{alt:tip,seviye:1})});sar('bitir','sure_bitirme');
 sar('ustaAl','usta',(r,a,s)=>{if(r)olay('usta',{miktar:s.usta})});sar('zirhAl','kalkan');sar('kaynakAl','kaynak_alimi');
 for(const[f,n]of[['gorevAl','gorev'],['gunAl','gunluk_sandik'],['haftaAl','haftalik_sandik'],['hediyeAl','gunluk_hediye'],['basAl','basari'],['sezAl','sezon_yolu'],['defAl','defter_yolu'],['kumAl','defter_kumbara'],['sandikAl','klan_sandigi'],['hayvanAl','hayvan_hediyesi'],['kapYap','kaptan'],['duvarYap','duvar'],['enkazSil','enkaz'],['egitSil','egitim_iadesi'],['egitInci','egitim_bitirme'],['egitBitir','egitim_bitirme'],['susAl','sus'],['klanKur','klan_kurma'],['klanKatil','klan'],['klanAyril','klan'],['seferYolla','sefer'],['seferSat','sefer'],['odulVer','etkinlik_odulu'],['dukkanVer','dukkan'],['saldir','baskin_gideri']])sar(f,n);
 sar('egit','asker');sar('doldur','asker');sar('askYap','arastirma',(r,[t],s)=>{if(r)olay('arastirma_basladi',{alt:t,miktar:(s.ask[t]||0)+1})});
 sar('saldirSon','yagma',(r,[w],s)=>{const x=w.r||{};if(w.ekl&&w.ekl.antren||w.oto||w.gez)return;const z=x.ozel,kl=z&&!['reis','macera','pusu','canavar'].includes(z);
  olay(z==='canavar'?'canavar':kl?'klan_savasi':'baskin',{sonuc:r.yildiz?'kazandi':'kaybetti',yildiz:r.yildiz,oran:+(+r.oran).toFixed(2),sure:savasT?Date.now()-savasT:0,asker:r.giden||0,karsi:String(Array.isArray(x.ad)?x.ad[0]:x.ad||'').slice(0,24),karsi_tur:kl?'klan':w.ekl&&w.ekl.gercek?'oyuncu':'bot',...(z&&!kl?{ozel:z}:{}),kosk:K.kosk(s),karsi_kosk:x.sv||0,yagma:{altin:yv(r.altin||0),kereste:yv(r.kereste||0)}});savasT=0;B.yay('baskinBitti',r);if(r.yildiz>2)B.yay('mutlu')});
 // oyuncu baskını: gemi savunurken oyuncu yoktur, sonuç sonradan savaş defterine düşer (gercek.js)
 sar('defterYaz','yagma',(r,[k],s)=>{if(k&&k.tur==='s')olay('savunma',{karsi:String(Array.isArray(k.ad)?k.ad[0]:k.ad||'').slice(0,24),karsi_tur:'oyuncu',karsi_kosk:k.sv||0,kosk:K.kosk(s),sonuc:k.y?'kaybetti':'kazandi',yildiz:k.y||0,oran:+(+k.o||0).toFixed(2),yagma:{altin:yv(-(k.g||0)),kereste:yv(-(k.k||0))}})});
 sar('akinSon','akin',(r,a,s)=>{olay('akin',{sonuc:r.iyi?'kazandi':'kaybetti',sure:savasT?Date.now()-savasT:0,karsi_tur:'bot',kosk:K.kosk(s),yagma:{altin:yv(r.altin||0),kereste:yv(r.kereste||0)}});savasT=0});
 const akin=K.akinKur;if(akin)K.akinKur=function(s,...a){if(s===S()&&!derin){savasT=Date.now();olay('akin_basladi',{karsi_tur:'bot'})}return akin.call(this,s,...a)};
 const sal=K.saldir;K.saldir=function(s,r,e,...a){const w=sal.call(this,s,r,e,...a);if(s===S()&&!(e&&e.antren)){savasT=Date.now();olay('baskin_basladi',{karsi_tur:e&&e.gercek?'oyuncu':'bot',karsi_kosk:r&&r.sv||0})}return w};
 const il=K.ilerle;K.ilerle=function(s,dt){if(s!==S()||derin)return il.call(this,s,dt);const o=bak(s);derin++;let r;try{r=il.call(this,s,dt)}finally{derin--}kaydir(s,o,'enkaz');for(const b of r)try{if(b.tip&&b.id){olay('bina',{alt:b.tip,seviye:b.sv});if(b.id===1){olay('kosk',{seviye:b.sv});B.yay('mutlu')}}else if(b.ask)olay('arastirma',{alt:b.ask,miktar:b.sv})}catch{}return r};
 // pencere adları: takipte "hangi ekranda bıraktı" için
 for(const[M,L_]of[['LIMAN',{magaza:'magaza',gorev:'gorevler',ayar:'ayarlar'}],['PANEL',{insa:'insaat',ordu:'ordu',lab:'arastirma',ustalar:'ustalar',bilgi:'bina_bilgi'}],['MAC',{pencere:'macera'}],['KLN',{ac:'klan'}],['LIG',{pencere:'lig'}],['HRT',{pencere:'harita'}]]){const n=O[M];if(n)for(const f in L_)if(typeof n[f]==='function'){const e=n[f];n[f]=function(...a){ekranT=L_[f];const r=e.apply(this,a);if(f==='magaza'){olay('satin',{alt:'magaza'});if(B.magaza)B.magaza.yukle()}return r}}}
 B.durum=()=>{const s=S();if(!s)return{};const k=s.klan;return{kosk:K.kosk(s),kupa:s.kupa|0,klan:k&&k.canli?String(k.id||''):'',bakiye:Object.fromEntries(R.map(x=>[x,yv(s[x]||0)])),gorev:gorevAd(s)}};
 setInterval(tik,1000);setInterval(bosalt,60000)}
const gorevAd=s=>s.ders?'ders_'+s.ders:K.GOREV[s.gorev]?K.GOREV[s.gorev][0]:'bitti';
function ekran(){const m=O.mod();if(m!=='ev')return m;if(O.pencere())return ekranT||'pencere';ekranT='';return'gemi'}
function tik(){const s=S();if(!s)return;const e=ekran();if(e!==B.ekran){B.ekran=e;olay('ekran',{alt:e})}
 if(s!==sonS){sonS=s;bilinen=bak(s);ders=s.ders;gorev=s.gorev;return}   // gemi değişti (yeni oyun, yedek)
 // sarılmayan yerden gelen fark (tüccar, klan, ganimet reklamı…) nedeni ekran adıyla yazılır
 const y=bak(s);R.forEach((k,i)=>{const d=y[i]-bilinen[i];if(Math.abs(d)>.01)ekle(k,neden||'diger_'+e,d)});neden='';bilinen=y;
 if(s.ders!==ders){if(ders)olay('ogretici',{no:ders,sonuc:'bitti',...(s.ders?{}:{son:1})});ders=s.ders}
 if(s.gorev!==gorev){for(let i=gorev;i<s.gorev&&i<gorev+5;i++){const g=K.GOREV[i];if(g)olay('gorev',{no:i+1,alt:g[0],sonuc:'bitti'})}B.huni('ilk_gorev');gorev=s.gorev}}
let neden='';
B.on('oyun',o=>{if(o.K)try{kur(o)}catch(e){B.hata('kanca',e&&e.message)}});
B.bosalt=bosalt;   // arka plana geçerken kabuk-takip.js çağırır: kuyruk saklanmadan önce
// klan-ag.js her sunucu isteğinden sonra çağırır (yazışmanın içi hiç alınmaz)
const KL={kur:'klan_kur',katil:'klan_katil',ayril:'klan_ayril',iste:'asker_iste',ver:'asker_gonder',yaz:'sohbet',takas:'takas'};
B.agOldu=yol=>{const t=KL[yol];if(t)olay(t,t==='sohbet'?{miktar:1}:{})};
B.nedenYaz=n=>{neden=n};
})();
