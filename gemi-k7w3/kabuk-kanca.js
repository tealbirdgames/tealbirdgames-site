// Oyundan takip olayları. Oyunun kuralına dokunmaz: yalnız kabukta, mantik.js işlevlerinin önündeki ve sonundaki altın, kereste ve inci farkına bakar.
// Küçük gelirler nedene, asker basma türe göre toplanır: dakikada bir ve ekran değişince gönderilir. Olay listesi: kabuk/OLAYLAR.md
// Oyuncu adı, mesaj, arama yazısı ve başka oyuncunun numarası hiçbir olaya konmaz (tek istisna: savaşta rakip geminin adı)
(function(){'use strict';
const B=window.KABUK;if(!B||!B.yerel&&!B.izle)return;
const R=['altin','kereste','inci'],olay=(t,v)=>B.olay(t,v),yv=x=>Math.round(x);
let O=null,K=null,derin=0,top={},son=null,sonS=null,bilinen=null,ders=null,gorev=null,savasT=0,ekranT='',cekil=0;
const S=()=>O&&O.s(),bak=s=>R.map(k=>+s[k]||0);
const ekle=(k,neden,n)=>{if(Math.abs(n)<.01)return;const a=k+'|'+neden;top[a]=(top[a]||0)+n};
// sayılan eylemler: aynı ekranda on asker basmak tek olaydır
let SAY={};const say=(tur,alt,n)=>{const a=tur+'|'+alt;SAY[a]=(SAY[a]||0)+(n||1)},sayBosalt=()=>{const l=SAY;SAY={};for(const a in l){const[tur,alt]=a.split('|');olay(tur,{alt,miktar:l[a]})}};
function bosalt(){sayBosalt();const s=S();if(!s)return;for(const a in top){const n=yv(top[a]);if(!n)continue;top[a]-=n;if(Math.abs(top[a])<.01)delete top[a];const[k,neden]=a.split('|');olay('ekonomi',{kaynak:k,miktar:n,alt:neden,bakiye:yv(s[k])})}}
// Kale işlevini sarar: farkı nedenine yazar, sonra(işlev sonucu, argümanlar) çağrılır. Yalnız en dıştaki çağrı ölçülür
function sar(ad,neden,sonra){const f=K[ad];if(typeof f!=='function')return;K[ad]=function(s,...a){if(!s||s!==S()||derin)return f.call(this,s,...a);const o=bak(s);let on=null;try{on=sonra&&sonra.once&&sonra.once(s,a)}catch{}derin++;let r;try{r=f.call(this,s,...a)}finally{derin--}
 try{const n=typeof neden==='function'?neden(a,r):neden;kaydir(s,o,n);if(sonra)sonra(r,a,s,on)}catch(e){B.hata('kanca_'+ad,e&&e.message)}return r}}
// ölçülen fark "bilinen"e işlenir ki saniyelik bakış onu ikinci kez saymasın
function kaydir(s,o,n){const y=bak(s);R.forEach((k,i)=>{const d=y[i]-o[i];if(d){ekle(k,n,d);if(bilinen&&sonS===s)bilinen[i]+=d}})}
const bina=(s,id)=>s.bina.find(b=>b.id===id);
function kur(o){O=o;K=o.K;
 sar('topla','uretim');sar('yukselt','yukseltme',(r,[id],s)=>{if(r){const b=bina(s,id);olay('bina_basladi',{alt:b&&b.tip,seviye:b?b.sv+1:0})}});
 sar('kur','insaat',(r,[tip])=>{if(r)olay('bina_basladi',{alt:tip,seviye:1})});sar('bitir','sure_bitirme',(r,[id])=>{if(r)olay('sure_bitir',{alt:/^a_/.test(id)?'arastirma':id==='k_'?'kaptan':/^e_/.test(id)?'enkaz':'insaat'})});
 sar('ustaAl','usta',(r,a,s)=>{if(r)olay('usta',{miktar:s.usta})});sar('zirhAl','kalkan',(r,[i])=>{if(r)olay('alim',{alt:'kalkan',no:i})});sar('kaynakAl','kaynak_alimi',(r,[t])=>{if(r)olay('alim',{alt:'kaynak',urun:t,miktar:yv(r)})});
 // alınan ödüller: odul {alt, no: kaçıncı sandık ya da basamak}
 for(const[f,n]of[['gunAl','gunluk_sandik'],['haftaAl','haftalik_sandik'],['hediyeAl','gunluk_hediye'],['basAl','basari'],['sezAl','sezon_yolu'],['defAl','defter_yolu'],['kumAl','defter_kumbara'],['sandikAl','klan_sandigi'],['hayvanAl','hayvan_hediyesi'],['pfHos','hos_geldin']])sar(f,n,(r,[i],s)=>{const v=r&&(typeof r!=='object'||'i'in r||R.some(k=>r[k]>0));if(v)olay('odul',{alt:n,...(r.i?{no:r.i}:typeof i==='number'?{no:i+1}:typeof i==='string'?{urun:i}:{})})});
 sar('kapYap','kaptan',(r,a,s)=>{if(r)olay('bina_basladi',{alt:'kaptan',seviye:s.kaptan.sv+1})});sar('duvarYap','duvar',(r,[i],s)=>{if(r)say('duvar','sv_'+s.duvar[i])});sar('enkazSil','enkaz',r=>{if(r)say('enkaz','temizle')});
 sar('susAl','sus',(r,[k])=>{if(r)olay('alim',{alt:'sus',urun:k})});sar('susTak','sus',(r,[k],s)=>{if(r)olay('sus',{alt:K.susTakili(s,K.SUS[k][0])===k?'takti':'cikardi',urun:k})});
 sar('egitSil','egitim_iadesi',(r,[t])=>{if(r)say('asker_sil',t)});sar('birakHazir','egitim_iadesi',(r,[t])=>{if(r)say('asker_sil',t)});sar('egitBitir','egitim_bitirme',(r,[b])=>{if(r)olay('sure_bitir',{alt:b?'buyu':'asker'})});
 sar('seferYolla','sefer',(r,[t,yol,mal])=>{if(r)olay('sefer',{alt:'yolla',yer:yol,urun:mal,tasit:t})});sar('seferSec','sefer',(r,[ne])=>{if(r)olay('sefer',{alt:'secim',yer:r.tip,sonuc:ne})});sar('seferSat','sefer',(r,[cv])=>{if(r)olay('sefer',{alt:cv?'sat':'geri_getir',urun:r.mal,miktar:yv(r.al)})});
 for(const[f,n]of[['gorevAl','gorev'],['klanKur','klan_kurma'],['klanKatil','klan'],['klanAyril','klan'],['odulVer','etkinlik_odulu'],['dukkanVer','dukkan'],['saldir','baskin_gideri']])sar(f,n);
 sar('egit','asker',(r,[t])=>{if(r)say(K.BUYU[t]?'buyu_bas':'asker_bas',t)});sar('doldur','asker',(r,[b])=>{if(r)say(b?'buyu_bas':'asker_bas','doldur',+r||1)});sar('askYap','arastirma',(r,[t],s)=>{if(r)olay('arastirma_basladi',{alt:t,miktar:(s.ask[t]||0)+1})});
 sar('saldirSon','yagma',(r,[w],s)=>{const x=w.r||{};if(w.ekl&&w.ekl.antren||w.oto||w.gez)return;const z=x.ozel,kl=z&&!['reis','macera','pusu','canavar'].includes(z);
  olay(z==='canavar'?'canavar':kl?'klan_savasi':'baskin',{sonuc:r.yildiz?'kazandi':'kaybetti',yildiz:r.yildiz,oran:+(+r.oran).toFixed(2),sure:savasT?Date.now()-savasT:0,asker:r.giden||0,karsi:String(Array.isArray(x.ad)?x.ad[0]:x.ad||'').slice(0,24),karsi_tur:kl?'klan':w.ekl&&w.ekl.gercek?'oyuncu':'bot',...(z&&!kl?{ozel:z}:{}),kosk:K.kosk(s),karsi_kosk:x.sv||0,yagma:{altin:yv(r.altin||0),kereste:yv(r.kereste||0)},buyu:top_(w.bastaB)-top_(w.iksir),kaptan:w.kap?1:0,...(cekil?{cekildi:1}:{})});savasT=0;cekil=0;B.yay('baskinBitti',r);if(r.yildiz>2)B.yay('mutlu')});
 // oyuncu baskını: gemi savunurken oyuncu yoktur, sonuç sonradan savaş defterine düşer (gercek.js)
 sar('defterYaz','yagma',(r,[k],s)=>{if(k&&k.tur==='s')olay('savunma',{karsi:String(Array.isArray(k.ad)?k.ad[0]:k.ad||'').slice(0,24),karsi_tur:'oyuncu',karsi_kosk:k.sv||0,kosk:K.kosk(s),sonuc:k.y?'kaybetti':'kazandi',yildiz:k.y||0,oran:+(+k.o||0).toFixed(2),yagma:{altin:yv(-(k.g||0)),kereste:yv(-(k.k||0))}})});
 sar('akinSon','akin',(r,a,s)=>{olay('akin',{sonuc:r.iyi?'kazandi':'kaybetti',sure:savasT?Date.now()-savasT:0,karsi_tur:'bot',kosk:K.kosk(s),yagma:{altin:yv(r.altin||0),kereste:yv(r.kereste||0)}});savasT=0});
 const akin=K.akinKur;if(akin)K.akinKur=function(s,...a){if(s===S()&&!derin){savasT=Date.now();olay('akin_basladi',{karsi_tur:'bot'})}return akin.call(this,s,...a)};
 const sal=K.saldir;K.saldir=function(s,r,e,...a){const w=sal.call(this,s,r,e,...a);cekil=0;if(s===S()&&!(e&&e.antren)){savasT=Date.now();olay('baskin_basladi',{karsi_tur:e&&e.gercek?'oyuncu':'bot',karsi_kosk:r&&r.sv||0})}return w};
 const il=K.ilerle;K.ilerle=function(s,dt){if(s!==S()||derin)return il.call(this,s,dt);const o=bak(s);derin++;let r;try{r=il.call(this,s,dt)}finally{derin--}kaydir(s,o,'enkaz');for(const b of r)try{if(b.tip&&b.id){olay('bina',{alt:b.tip,seviye:b.sv});if(b.id===1){olay('kosk',{seviye:b.sv});B.yay('mutlu')}}else if(b.ask)olay('arastirma',{alt:b.ask,miktar:b.sv})}catch{}return r};
 // mağaza açılınca fiyatlar yenilenir
 {const M=O.LIMAN,e=M&&M.magaza;if(e)M.magaza=function(...a){const r=e.apply(this,a);urunG=new Set();olay('satin',{alt:'magaza'});if(B.magaza)B.magaza.yukle();return r}}
 B.durum=()=>{const s=S();if(!s)return{};const k=s.klan;return{kosk:K.kosk(s),kupa:s.kupa|0,klan:k&&k.canli?String(k.id||''):'',bakiye:Object.fromEntries(R.map(x=>[x,yv(s[x]||0)])),gorev:gorevAd(s)}};
 B.anlik=()=>{const s=S();if(!s)return null;return{altin:yv(s.altin||0),kereste:yv(s.kereste||0),inci:yv(s.inci||0),kosk:K.kosk(s),ordu:top_(s.ordu),kupa:s.kupa|0}};
 setInterval(tik,1000);setInterval(bosalt,60000)}
const top_=o=>Object.values(o||{}).reduce((a,n)=>a+(+n||0),0);
const gorevAd=s=>s.ders?'ders_'+s.ders:K.GOREV[s.gorev]?K.GOREV[s.gorev][0]:'bitti';
// ---- ekran: nerede, ne kadar kaldı, orada neye bastı. Oyun pencereyi açarken KABUK.yer('ad') der, kapanınca ad boşalır
let ekS=0,ekT=performance.now(),dok=0,DUG={},secili=null;const gorunur=i=>{const e=document.getElementById(i);return!!e&&!e.hidden};
function ekran(){if(B.bakimda)return'bakim';const m=O.mod();if(m==='son')return B.ekran||'';if(gorunur('film'))return'film';if(gorunur('per'))return ekranT||'pencere';
 if(m==='giris')return O.kesifte()?'kesif':'giris';if(m!=='ev'){const w=O.w();return w&&w.gez?'gemi_gez':w&&w.oto?'tekrar':m}
 return O.SER.kok?'kayip_harita':O.MAC.kok?'acik_deniz':O.duzen()?'duzenle':'gemi'}
B.ekranAd=()=>O?ekran():'';   // kabuk-reklam.js: şu an hangi ekran
// yalnız ön planda geçen süre sayılır
B.ekranSure=()=>Math.round(ekS+(ekT?performance.now()-ekT:0));
B.on('on',a=>{const n=performance.now();if(!a&&ekT){ekS+=n-ekT;ekT=0}else if(a&&!ekT)ekT=n});
const ekSifir=()=>{ekS=0;ekT=ekT?performance.now():0;dok=0;DUG={}};
// oturum başlamadan ekran yazılmaz: ilk satır hep oturum_bas olsun
function ekranBak(){if(!S()||!B.takip.oturum())return;const e=ekran(),o=B.ekran;if(e===o)return;sayBosalt();B.ekran=e;olay('ekran',{alt:e,...(o?{onceki:o,sure:B.ekranSure(),...(dok?{dokunma:dok}:{}),...(Object.keys(DUG).length?{dugme:DUG}:{})}:{})});ekSifir();if(e==='magaza')setTimeout(urunBak,350)}
B.yer=ad=>{ekranT=ad;setTimeout(ekranBak,0)};
// yeni oturum başlayınca bulunulan ekran yeniden yazılır: oturumun ilk ekranı belli olsun
B.ekranYeni=()=>{ekSifir();if(B.ekran)olay('ekran',{alt:B.ekran});else ekranBak()};
// basılan düğmeler ekran olayının içinde sayılır (en çok 12 ad). Değer yalnız kısa küçük harf ya da küçük sayıysa yazılır: oyuncu numarası ve yazı girmez
const temiz=v=>/^[a-z][a-z0-9_]{0,15}$|^\d{1,3}$/.test(v)?'_'+v:'',adi=b=>{if(b.id)return b.id;const k=Object.keys(b.dataset)[0];return k?k.toLowerCase()+temiz(b.dataset[k]):b.classList.contains('para')?'satis_yakinda':b.classList.contains('x')||b.classList.contains('xk')?'kapat':''};
const sayDug=n=>{n=n.toLowerCase().replace(/[^a-z0-9_]/g,'').slice(0,24);if(n&&(DUG[n]||Object.keys(DUG).length<12))DUG[n]=(DUG[n]||0)+1};
addEventListener('click',e=>{try{const b=e.target&&e.target.closest&&e.target.closest('button,a');if(!b||b.disabled||!O||!S())return;if(b.id==='cekil'&&O.mod()==='saldir')cekil=1;const n=adi(b),k=b.dataset.sek||b.dataset.s;if(k&&temiz(k))olay('sekme',{alt:(B.ekran||'')+temiz(k)});else if(n)sayDug(n)}catch{}},true);
addEventListener('pointerup',()=>{dok++;setTimeout(()=>{try{if(!O||!S())return;const s=O.sec();if(s!==secili){secili=s;if(s!=null){const b=typeof s==='number'&&bina(S(),s);sayDug(b?'bina_'+b.tip:/^e\d/.test(s)?'enkaz':s==='kaptan'?'kaptan':'duvar')}}basBak()}catch{}},80)},true);
// mağazada görülen ürünler: ekrana giren her ürün, mağaza her açıldığında bir kez
const URUN={t_usta:'usta',t_defter:'kaptandefteri30',t_reklamsiz:'reklamsizodul'};let urunG=new Set();
function urunBak(){if(B.ekran!=='magaza')return;for(const b of document.querySelectorAll('#lgov [data-urun],#lgov [data-icerik]')){const u=b.dataset.urun||URUN[b.dataset.icerik],r=b.getBoundingClientRect();if(!u||urunG.has(u)||!r.height||r.bottom<0||r.top>innerHeight)continue;urunG.add(u);olay('satin',{alt:'bakildi',urun:u})}}
// ---- oyunun ilk dakikaları: ada ve denizdeki her yeni adım bir kez (nerede bırakıyorlar)
let bas=null;function basBak(){const g=O.basla(),s=S();if(!g){if(bas&&s&&O.mod()==='ev'){olay('baslangic',{no:bas.n+1,alt:'bitti',son:1,sure:Date.now()-bas.t});bas=null}return}
 if(!bas)bas={g:new Set(),n:0,t:Date.now()};const ad=a=>{if(bas.g.has(a))return;bas.g.add(a);olay('baslangic',{no:++bas.n,alt:a,sure:Date.now()-bas.t})};if(g.ev)ad(g.yer+'_'+g.ev);for(const p of['fener','ordek','cark','cati'])if(g.parca&&g.parca[p]&&g.yer==='ada')ad('parca_'+p)}
function tik(){const s=S();if(!s)return;ekranBak();basBak();urunBak();const e=B.ekran||'acilis';
 if(s!==sonS){sonS=s;bilinen=bak(s);ders=s.ders;gorev=s.gorev;return}   // gemi değişti (yeni oyun, yedek)
 // sarılmayan yerden gelen fark (tüccar, klan, ganimet reklamı…) nedeni ekran adıyla yazılır
 const y=bak(s);R.forEach((k,i)=>{const d=y[i]-bilinen[i];if(Math.abs(d)>.01)ekle(k,neden||'diger_'+e,d)});neden='';bilinen=y;
 if(s.ders!==ders){if(ders)olay('ogretici',{no:ders,sonuc:'bitti',...(s.ders?{}:{son:1})});ders=s.ders}
 if(s.gorev!==gorev){for(let i=gorev;i<s.gorev&&i<gorev+5;i++){const g=K.GOREV[i];if(g)olay('gorev',{no:i+1,alt:g[0],sonuc:'bitti'})}B.huni('ilk_gorev');gorev=s.gorev}}
let neden='';
B.on('oyun',o=>{if(o.K)try{kur(o)}catch(e){B.hata('kanca',e&&e.message)}});
B.bosalt=bosalt;   // arka plana geçerken kabuk-takip.js çağırır: kuyruk saklanmadan önce
// klan-ag.js her sunucu isteğinden sonra çağırır (yazışmanın içi hiç alınmaz)
const KL={kur:['klan_kur'],katil:['klan_katil'],ayril:['klan_ayril'],iste:['asker_iste',b=>({alt:b.tip})],ver:['asker_gonder',b=>({alt:b.tip,miktar:1})],yaz:['sohbet',b=>({miktar:1,...(b.b?{alt:'baskin'}:{})})],takas:['takas'],
 arkekle:['arkadas',()=>({alt:'istek'})],arkcevap:['arkadas',b=>({alt:b.kabul?'kabul':'red'})],arksil:['arkadas',()=>({alt:'sil'})],oyuncuara:['arkadas',()=>({alt:'ara'})],gez:['gez'],yelken:['yelken'],rakipler:['rakip',()=>({alt:'ara'})],
 liste:['klan_is',b=>b.ara?{alt:'ara'}:null],ayar:['klan_is',b=>({alt:b.bust?'bust':'ayar'})],rol:['klan_is',()=>({alt:'rutbe'})],at:['klan_is',()=>({alt:'uye_at'})],davetle:['klan_is',()=>({alt:'davetle_geldi'})],yardimiste:['klan_is',()=>({alt:'yardim_iste'})],yardimet:['klan_is',()=>({alt:'yardim_et'})],bagisla:['klan_is',b=>({alt:'bagis',urun:b.konu})],savasara:['klan_is',b=>({alt:'savas_ara',miktar:(b.uye||[]).length})],savasiptal:['klan_is',()=>({alt:'savas_iptal'})],sozsil:['klan_is',()=>({alt:'mesaj_sil'})],sozsikayet:['klan_is',()=>({alt:'sikayet'})],sikayet:['klan_is',()=>({alt:'sikayet'})],
 dukkan:['alim',b=>({alt:'klan_dukkani',urun:b.ne})],ligodul:['odul',()=>({alt:'lig'})],davetodul:['odul',()=>({alt:'davet'})],savasodul:['odul',()=>({alt:'klan_savasi'})],canavarodul:['odul',()=>({alt:'canavar'})],sirala:['lig',b=>({alt:'sirala_'+b.tur})],
 yuz:['profil',b=>({alt:'resim',no:b.r,cerceve:b.c})],ad:['profil',()=>({alt:'isim'})],yorum:['destek',()=>({alt:'mesaj'})],kod:['hesap',()=>({alt:'kod_goster'})],giriscik:['hesap',()=>({alt:'cikis'})]};
B.agOldu=(yol,b)=>{try{const t=KL[yol],v=t&&(t[1]?t[1](b||{}):{});if(v)olay(t[0],v)}catch{}};
// oyuncunun istediği iş sunucuda olmadıysa: aynı neden dakikada bir kez yazılır. Arka plandaki sessiz istekler sayılmaz
const SESSIZ=['durum','yedek','soz','gordum','davetler','harita','arkadaslar','lig','sezon','acik','hesaplar','sosyal','bildirimadres'],hataT={};
B.agOlmadi=(yol,kod)=>{const a=yol+'|'+kod,n=Date.now();if(SESSIZ.includes(yol)||n-(hataT[a]||0)<6e4)return;hataT[a]=n;olay('istek_hata',{alt:yol,neden:String(kod||'').slice(0,24)})};
B.nedenYaz=n=>{neden=n};
})();
