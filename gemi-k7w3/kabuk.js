// Uygulama kabuğu köprüsü (Onur, 30.12.2026). Oyundan önce yüklenir. Tarayıcıda yalnız iki küçük iş yapar: DEPO = localStorage, KABUK.link = bugünkü link.
// Kabukta (Capacitor 8): kalıcı kayıt, davet ve izleme linkleri, açılışta zorunlu güncelleme, geri tuşu, arka plan, ağ uyarısı, titreşim.
// Kabuktaki her eklenti KABUK.cagir(eklenti,yöntem,veri) ile çağrılır. Kabul, satın alma, reklam, takip, giriş, bildirim: kabuk-*.js
// Kabuk paketini kabuk/derle.mjs yapar: oyunun betiklerini "beklet"ir, buradaki açılış bitmeden hiçbiri çalışmaz. Anlatım: kabuk/BENIOKU.md
(function(){
'use strict';
const C=window.Capacitor,yerel=!!(C&&C.isNativePlatform&&C.isNativePlatform()),platform=yerel?C.getPlatform():'web';
const AYAR=Object.assign({site:'',api:'',guncelleme:'',sema:'raidship',kanal:'oto',surum:'0',hataUcu:'',sunucuHatasindaAc:true,yoklama:['https://www.gstatic.com/generate_204','https://www.apple.com/library/test/success.html'],kabulSurumu:1,takipUcu:'',satinAlmaUcu:'',giris:{},varsayilan:{}},yerel?window.KABUK_AYAR:window.WEB_TAKIP);
// ana adresin sayfası (sunucu/ana-adres.mjs) WEB_TAKIP={takipUcu,surum} koyar: tarayıcıdaki oyuncu da panoya gider (Onur, 30.12.2026). Geliştirme adresinde yoktur
const izle=!yerel&&!!AYAR.takipUcu;
const L=(t,e)=>DIL.L(t,e);
const eklenti=ad=>{if(!yerel)return null;try{if(C.isPluginAvailable&&!C.isPluginAvailable(ad))return null;return(C.Plugins&&C.Plugins[ad])||null}catch{return null}};
const bekle=ms=>new Promise(r=>setTimeout(r,ms)),oku=t=>{try{return JSON.parse(t)}catch{return null}};
const sessiz=f=>{try{const p=f();if(p&&p.catch)p.catch(()=>{})}catch{}};
// ---- GENEL EKLENTİ KAPISI. Kabuk mağazaya bir kez girer, sonrası canlı paketle yazılır: yeni bir özellik kabuktaki eklentiyi adıyla çağırır.
// Eklenti ya da yöntem yoksa {yok:true} döner, hata vermez. Eklentinin kendi hatası fırlatılır. sure (ms) verilirse o sürede yanıt gelmezse 'zaman_asimi' fırlatılır
async function cagir(ad,yontem,veri,sure){const P=eklenti(ad);let f=null;try{f=P&&P[yontem]}catch{}if(typeof f!=='function')return{yok:true};
 try{const is=Promise.resolve(veri===undefined?P[yontem]():P[yontem](veri)),r=await(sure?Promise.race([is,bekle(sure).then(()=>{throw new Error('zaman_asimi')})]):is);return r==null?{}:r}
 catch(e){if(e&&(e.code==='UNIMPLEMENTED'||/not implemented/i.test(e.message||'')))return{yok:true};throw e}}
// → dinlemeyi bırakan işlev
function dinle(ad,olay,f){const P=eklenti(ad);let h=null,bitti=0;if(P)sessiz(()=>Promise.resolve(P.addListener(olay,f)).then(x=>{h=x;if(bitti&&h&&h.remove)h.remove()}));return()=>{bitti=1;if(h&&h.remove)sessiz(()=>h.remove())}}

// ---- 1. KAYIT. Oyun eşzamanlı okur: açılışta Preferences belleğe alınır, oyun oradan okur, her yazış üç yere gider (bellek, localStorage, Preferences).
// Asıl yer Preferences. Bir yazış oraya gidemezse anahtar YEDEKTE listesine girer, sonraki açılışta o anahtarda localStorage'daki geçerli sayılır.
// iPhone'da kimlik (kale_kimlik) ayrıca Anahtar Zinciri'nde (KSKasa) durur: oyun silinip kurulunca hesap geri gelir.
const ONEK='r:',TASINDI='kb_tasindi',YEDEKTE='kb_yedekte',KIMLIK='kale_kimlik',ls={al:k=>{try{return localStorage.getItem(k)}catch{return null}},koy(k,v){try{localStorage.setItem(k,v)}catch{}},sil(k){try{localStorage.removeItem(k)}catch{}}};
let M=null,P=null,geriGelen=false,kasaYazi='';
const yedekte=()=>oku(ls.al(YEDEKTE))||[],yedekteYaz=(k,var_)=>{const l=yedekte().filter(x=>x!==k);if(var_)l.push(k);l.length?ls.koy(YEDEKTE,JSON.stringify(l)):ls.sil(YEDEKTE)};
const surumNo={},prefYaz=(k,v)=>{if(!P)return Promise.resolve();const n=surumNo[k]=(surumNo[k]||0)+1;let p;try{p=v==null?P.remove({key:ONEK+k}):P.set({key:ONEK+k,value:v})}catch(e){p=Promise.reject(e)}
 return p.then(()=>{if(surumNo[k]===n&&yedekte().includes(k))yedekteYaz(k,0)},()=>{if(surumNo[k]===n)yedekteYaz(k,1);hata('kayit_yazilamadi')})};
function kasaya(v){const Z=platform==='ios'&&eklenti('KSKasa');if(!Z)return;const k=v&&oku(v),y=k&&k.id&&k.jeton?k.id+'.'+k.jeton:'';if(y===kasaYazi)return;kasaYazi=y;sessiz(()=>(y?Z.sakla({id:String(k.id),anahtar:String(k.jeton)}):Z.sil()).then(r=>{if(!r||!r.ok){kasaYazi='?';hata('kasa_yazilamadi')}}))}
const DEPO=window.DEPO=yerel?{
 getItem(k){return M&&k in M?M[k]:null},
 setItem(k,v){v=String(v);if(!M)M=Object.create(null);M[k]=v;ls.koy(k,v);if(k===KIMLIK)kasaya(v);prefYaz(k,v)},
 removeItem(k){if(M)delete M[k];ls.sil(k);if(k===KIMLIK)kasaya(null);prefYaz(k,null)}
}:{getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v),removeItem:k=>localStorage.removeItem(k)};
async function depoAc(){
 if(M)return;const m=Object.create(null);P=eklenti('Preferences');
 const lsHepsi=()=>{const l=[];try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!/^(_?cap_|CapacitorStorage|kb_(yedekte|hata)$)/i.test(k))l.push(k)}}catch{}return l};
 if(!P){for(const k of lsHepsi())m[k]=ls.al(k)}
 else{
  const q=(await P.keys()).keys.filter(k=>k.startsWith(ONEK));for(const k of q){const r=await P.get({key:k});if(r&&r.value!=null)m[k.slice(ONEK.length)]=r.value}
  if(!(TASINDI in m)){// ilk açılış: tarayıcı kaydı bir kez buraya taşınır. Hepsi yazılmadan "taşındı" denmez
   for(const k of lsHepsi())if(!(k in m)){const v=ls.al(k);if(v!=null){await P.set({key:ONEK+k,value:v});m[k]=v}}
   m[TASINDI]=String(Date.now());await P.set({key:ONEK+TASINDI,value:m[TASINDI]})}
  for(const k of yedekte()){const v=ls.al(k);if(v==null)delete m[k];else m[k]=v;prefYaz(k,v)}
  for(const k in m)if(ls.al(k)!==m[k])ls.koy(k,m[k])}
 const Z=platform==='ios'&&eklenti('KSKasa'),k=oku(m[KIMLIK]);
 if(Z){let r=null;try{r=await Z.oku()}catch{}if(!r||!r.ok){await bekle(300);try{r=await Z.oku()}catch{}}
  if(k&&k.id&&k.jeton){M=m;if(r&&r.ok&&r.bulundu&&r.id===k.id&&r.anahtar===k.jeton)kasaYazi=k.id+'.'+k.jeton;else kasaya(m[KIMLIK])}
  else if(r&&r.ok&&r.bulundu){M=m;kasaYazi=r.id+'.'+r.anahtar;DEPO.setItem(KIMLIK,JSON.stringify({id:r.id,jeton:r.anahtar}));geriGelen=!m.kale1}
  else if(!r||!r.ok)hata('kasa_okunamadi')}
 M=m}

// ---- hata sayacı: neden inmedi, neden kurulmadı. Uç (ayar.hataUcu) boşken yalnız telefonda son 20'si durur. Oyuncu kimliği gönderilmez
let gidiyor=false;
function hata(neden,ek){try{const l=oku(ls.al('kb_hata'))||[];l.push({n:String(neden).slice(0,40),e:ek?String(ek).slice(0,120):undefined,t:Date.now(),s:AYAR.surum,p:platform});ls.koy('kb_hata',JSON.stringify(l.slice(-20)))}catch{}hataYolla();yay('hata',[neden,ek])}
function hataYolla(){if(!AYAR.hataUcu||gidiyor)return;const l=oku(ls.al('kb_hata'))||[];if(!l.length)return;gidiyor=true;fetch(AYAR.hataUcu,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({l})}).then(r=>{if(r.ok){const s=(oku(ls.al('kb_hata'))||[]).slice(l.length);s.length?ls.koy('kb_hata',JSON.stringify(s)):ls.sil('kb_hata')}}).catch(()=>{}).finally(()=>{gidiyor=false})}

// ---- 2. LİNKLER. Tarayıcıda ?davet=KOD, ?izle=NO, ?klan=KOD. Kabukta site/davet/KOD, site/izle/NO, site/ac/klan/KOD ve raidship://davet/KOD
const link=(tur,kod)=>yerel?AYAR.site+(tur==='klan'?'/ac/':'/')+tur+'/'+kod:location.origin+location.pathname+'?'+tur+'='+kod;
function linkCoz(u){let a;try{a=new URL(u)}catch{return null}const kendi=a.protocol===AYAR.sema+':';let site='';try{site=new URL(AYAR.site).host}catch{}
 if(!kendi&&!(a.protocol==='https:'&&a.host===site))return null;
 const y=((kendi?a.host+'/':'')+a.pathname).split('/').filter(Boolean);if(y[0]==='ac')y.shift();let t=y[0],v=y[1];
 if(!/^(davet|izle|klan)$/.test(t||'')){t=['davet','izle','klan'].find(k=>a.searchParams.get(k));v=t&&a.searchParams.get(t)}
 v=String(v||'').toUpperCase().replace(/[^0-9A-Z]/g,'').slice(0,12);return t&&v?{t,v,u}:null}
let bekleyen=null,sonLink='',sonLinkT=0;const islendi=u=>{sonLink=u;sonLinkT=Date.now();try{sessionStorage.setItem('kb_link',u)}catch{}};
function linkGeldi(u){const x=linkCoz(u);if(!x||x.u===sonLink&&Date.now()-sonLinkT<5000)return;bekleyen=x;if(basladi)linkIsle()}
// oyun açıkken gelen link. İzleme, oyuncu boşa çıkana kadar bekler
let linkT=0;function linkIsle(){clearTimeout(linkT);const x=bekleyen;if(!x||!O)return;const B=KABUK.bag;
 if(x.t==='davet'){bekleyen=null;islendi(x.u);if(B.davet)B.davet(x.v);return}
 if(x.t==='klan'){bekleyen=null;islendi(x.u);if(B.klan)B.klan(x.v);return}
 if(O.izle(x.v)){bekleyen=null;islendi(x.u)}else linkT=setTimeout(linkIsle,1000)}

// ---- 3. AÇILIŞTA ZORUNLU GÜNCELLEME (Onur: "İnternet yoksa, indiremiyorsa adam giremesin")
// kb_paket: {deneyen:{surum,t,basladi}, kotu:{surum:{neden,t}}, yarim:{surum:kaç}}
const GD=()=>oku(DEPO.getItem('kb_paket'))||{},GY=async d=>{M.kb_paket=JSON.stringify(d);ls.koy('kb_paket',M.kb_paket);await prefYaz('kb_paket',M.kb_paket)};
const kok=()=>(AYAR.guncelleme||AYAR.site+'/guncelleme').replace(/\/$/,'');
// ---- UZAKTAN AYAR (site/guncelleme/oyun-ayar.json, örneği kabuk/oyun-ayar.json): ürün listesi, reklam sınırları, takip ucu, metin sürümü. Yeni sürüm istemez.
// Okunamazsa son okunan, o da yoksa pakete konan geçerlidir. uz('reklam.gunluk.insaat',0)
let UZAK=null,uzakIs=null;const bak=(o,y)=>y.split('.').reduce((a,k)=>a==null?undefined:a[k],o),uz=(y,d)=>{let v=bak(UZAK,y);if(v===undefined)v=bak(AYAR.varsayilan,y);return v===undefined?d:v};
function uzakAl(){if(!yerel)return Promise.resolve();if(!UZAK)UZAK=oku(DEPO.getItem('kb_uzak'));return uzakIs||(uzakIs=(async()=>{const c=new AbortController(),z=setTimeout(()=>c.abort(),8000);
  try{const r=await fetch(AYAR.uzakAyar||kok()+'/oyun-ayar.json',{cache:'no-store',credentials:'omit',signal:c.signal}),j=r.ok?oku(await r.text()):null;if(j&&typeof j==='object'&&!Array.isArray(j)){UZAK=j;DEPO.setItem('kb_uzak',JSON.stringify(j))}}catch{}finally{clearTimeout(z)}
  uzakIs=null;yay('uzak')})())}
// parçalar arası haber: yay('riza'), dinleyen: KABUK.on('riza',f)
const DN={},on=(ad,f)=>{(DN[ad]||=[]).push(f)},yay=(ad,v)=>{for(const f of DN[ad]||[])try{f(v)}catch(e){if(ad!=='hata')hata('dinleyen_'+ad,e&&e.message)}};
class Engel extends Error{constructor(tur,neden){super(neden);this.tur=tur;this.neden=neden}}
// internet gerçekten var mı: bizim sunucuya bağlı olmayan iki adresten biri yanıt verirse vardır (yanıtın içi okunmaz)
async function netVar(){const N=eklenti('Network');if(N)try{const s=await N.getStatus();if(s&&s.connected===false)return false}catch{}
 return new Promise(r=>{let k=AYAR.yoklama.length;const c=new AbortController(),z=setTimeout(()=>{c.abort();r(false)},5000);if(!k)r(false);for(const u of AYAR.yoklama)fetch(u,{mode:'no-cors',cache:'no-store',credentials:'omit',signal:c.signal}).then(()=>{clearTimeout(z);r(true)},()=>{if(!--k){clearTimeout(z);r(false)}})})}
// 3 deneme. Hepsi olmadıysa: internet yoksa 'ag' (giriş yok), internet varsa 'sunucu' (son sağlam sürümle açılır)
const ARA=[700,2000];
async function metinAl(ad){let son;for(let i=0;i<=ARA.length;i++){const c=new AbortController(),z=setTimeout(()=>c.abort(),8000);
  try{const r=await fetch(kok()+'/'+ad,{cache:'no-store',credentials:'omit',signal:c.signal});if(!r.ok)son='durum_'+r.status;else{const t=await r.text(),j=oku(t);if(j&&typeof j==='object')return{t,j};son='json_degil'}}
  catch(e){son=c.signal.aborted?'zaman_asimi':'ulasilamadi'}finally{clearTimeout(z)}if(i<ARA.length)await bekle(ARA[i])}
 throw new Engel(await netVar()?'sunucu':'ag',son)}
const json=async ad=>(await metinAl(ad)).j;
let derleme=null,uygSurum='';
async function bilgiAl(){if(derleme!=null)return;try{const b=await eklenti('App').getInfo();derleme=parseInt(b.build,10)||0;uygSurum=String(b.version||'')}catch{derleme=0}}
// → null: güncel · {surum,zip,sha,boyut,liste,listeSha}: yenisi var
async function sor(simdiki){
 await bilgiAl();
 const on=platform==='android'?'android-':'';let kanal=AYAR.kanal;if(kanal!=='test'&&kanal!=='canli'){const k=await json(platform==='android'?'kanal-android.json':'kanal.json');kanal=Array.isArray(k.test)&&k.test.includes(derleme)?'test':'canli'}
 const m=await json(on+(kanal==='test'?'test':'production')+'.json');if(m.durum==='yok')return null;
 if(m.enDusukDerleme&&derleme<m.enDusukDerleme||m.enYuksekDerleme&&derleme>m.enYuksekDerleme)return null;
 const surum=String(m.surum||''),sha=String(m.sha256||'').toLowerCase();let zip=String(m.zip||'');
 if(!/^[\w.+-]{1,64}$/.test(surum)||!/^[0-9a-f]{64}$/.test(sha)||!zip)throw new Engel('sunucu','bildirim_bozuk');
 if(!zip.includes('://'))zip=kok()+'/'+zip.replace(/^\/(guncelleme\/)?/,'');if(!zip.startsWith(kok()+'/'))throw new Engel('sunucu','zip_yabanci');
 if(surum===simdiki||(GD().kotu||{})[surum])return null;
 const liste=/^[\w.+-]{1,80}\.json$/.test(m.liste||'')?m.liste:'';return{surum,zip,sha,boyut:+m.boyut||0,liste,listeSha:String(m.listeSha256||'').toLowerCase()}}
const indirNeden=m=>/checksum|sha|hash/i.test(m)?'indir_sha':/space|disk|storage|ENOSPC/i.test(m)?'indir_alan':/time ?out|timed|-1001/i.test(m)?'indir_zaman':'indir_ag';
let indiren=null,sonIlerleme=0,ilerle=null;
const inenBildir=(inen,toplam,yuzde)=>{sonIlerleme=Date.now();if(ilerle)ilerle(inen,toplam,yuzde==null?toplam?100*inen/toplam:100:yuzde)};
// 330 sn hiç ilerleme olmazsa bırakılır; ilerleyen yavaş indirme kesilmez
async function indirBekle(p){let bitti=0;sonIlerleme=Date.now();const dur=async()=>{while(!bitti){await bekle(2000);if(!bitti&&Date.now()-sonIlerleme>330000)throw new Error('timeout')}};return Promise.race([p.finally(()=>{bitti=1}),dur()])}
const sha256=async t=>{const S=window.crypto&&crypto.subtle;if(!S)return'';return[...new Uint8Array(await S.digest('SHA-256',new TextEncoder().encode(t)))].map(b=>b.toString(16).padStart(2,'0')).join('')};
// ---- YALNIZ DEĞİŞENİ İNDİR (Onur, 30.12.2026). Eklentinin (@capgo/capacitor-updater 8.54.2) kendi "manifest" desteği: her dosyayı önce uygulamanın içinde,
// sonra önbellekte arar, yalnız olmayanı indirir, her birinin sha256'sını doğrular, hepsi tamsa paketi kurulabilir yapar. İnen dosya önbellekte kalır: yarım kalan indirme oradan sürer.
// Eklentinin yüzdesi dosya sayısıdır, bayt değil. Gerçek bayt için eksik kalanlar sorulur.
async function parcaliIndir(U,y){
 let m;try{m=await metinAl(y.liste)}catch(e){if(e.tur==='ag')throw new Engel('indir','indir_ag');throw new Error('liste_'+e.neden)}
 const D=m.j.dosyalar;if(!Array.isArray(D)||!D.length||m.j.surum!==y.surum||m.j.adet!==D.length||!D.some(d=>d[0]==='index.html')||D.some(d=>!d||typeof d[0]!=='string'||!d[0]||/(^|\/)\.\.(\/|$)|^\/|\\/.test(d[0])||!/^[0-9a-f]{64}$/.test(d[2])))throw new Error('liste_bozuk');
 if(y.listeSha){const h=await sha256(m.t);if(h&&h!==y.listeSha)throw new Error('liste_sha')}
 const BOY=new Map(D.map(d=>[d[0],+d[1]||0])),hepsi=D.map(d=>({file_name:d[0],file_hash:d[2],download_url:kok()+'/dosya/'+d[2]})),eksik=async l=>(await U.getMissingBundleFiles({manifest:l,version:y.surum})).missing||[],topla=l=>l.reduce((a,x)=>a+(BOY.get(x.file_name)||0),0);
 let kalan=await eksik(hepsi);const toplam=topla(kalan);inenBildir(0,toplam);
 for(let i=0;;i++){let bitti=0,once=topla(kalan);
  const izle=(async()=>{while(!bitti){await bekle(500);if(bitti||!kalan.length)continue;try{const k=await eksik(kalan);if(!bitti&&k.length<kalan.length){kalan=k;inenBildir(toplam-topla(k),toplam)}}catch{}}})();
  try{const b=await indirBekle(U.download({url:y.zip,version:y.surum,manifest:hepsi}));bitti=1;await izle;if(!b||!b.id)throw new Error('bos');inenBildir(toplam,toplam);const g=GD();g.liste={[y.surum]:y.listeSha||y.sha};await GY(g);return b.id}
  catch(e){bitti=1;const n=indirNeden(String(e&&e.message||e));if(n==='indir_alan'||n==='indir_zaman')throw new Engel('indir',n);
   try{kalan=await eksik(kalan)}catch{}if(i<3&&topla(kalan)<once){await bekle(1000);continue}   // yol aldıysa sürdür
   if(!await netVar())throw new Engel('indir','indir_ag');throw new Error('parca_'+n)}}}
// iner ve doğrulanırsa paketin kimliği döner. Aynı anda ikinci indirme açılmaz. Parçalı yol sunucu yüzünden olmazsa tam zip iner
function indir(U,y){return indiren||(indiren=(async()=>{
  const l=((await U.list().catch(()=>null))||{}).bundles||[],v=l.find(b=>b.version===y.surum&&b.id!=='builtin'&&!/error|delet|download/.test(b.status||'')&&(String(b.checksum||'').toLowerCase()===y.sha||y.liste&&(GD().liste||{})[y.surum]===(y.listeSha||y.sha)));if(v)return v.id;
  if(y.liste)try{return await parcaliIndir(U,y)}catch(e){if(e instanceof Engel)throw e;hata('parcali_olmadi',e&&e.message)}
  let b;const birak=dinle('CapacitorUpdater','download',o=>{if(o&&o.percent>0)inenBildir(y.boyut*Math.min(100,o.percent)/100,y.boyut,o.percent)});
  try{b=await indirBekle(U.download({url:y.zip,version:y.surum,checksum:y.sha}))}catch(e){throw new Engel('indir',indirNeden(String(e&&e.message||e)))}finally{birak()}
  if(!b||!b.id)throw new Engel('indir','indir_bos');if(b.checksum&&String(b.checksum).toLowerCase()!==y.sha){sessiz(()=>U.delete({id:b.id}));throw new Engel('indir','indir_sha')}return b.id})().finally(()=>{indiren=null}))}
const suAn=async U=>{const b=((await U.current().catch(()=>null))||{}).bundle||{};return b.id&&b.id!=='builtin'?b.version:AYAR.surum};
let sonSoru=0;
// → true: oyun açılabilir · false: yeni paket kuruldu, sayfa yenileniyor
async function guncelle(E){const U=eklenti('CapacitorUpdater');if(!U)throw new Engel('sunucu','eklenti_yok');
 const simdi=await suAn(U),d=GD(),n=d.deneyen;
 if(n){if(simdi===n.surum){if(Date.now()-n.t<120000)return true}   // az önce kuruldu, sürüm zaten soruldu: doğrudan oyunu dene
  else{const f=((await U.getFailedUpdate().catch(()=>null))||{}).bundle;delete d.deneyen;d.yarim=d.yarim||{};const k=d.yarim[n.surum]=(d.yarim[n.surum]||0)+1;if(n.basladi||k>1||f&&f.version===n.surum){d.kotu=d.kotu||{};d.kotu[n.surum]={neden:'hazir_gelmedi',t:Date.now()};hata('kotu_hazir_gelmedi',n.surum)}await GY(d)}}
 E.soyle(L('Güncelleme aranıyor','Checking for updates'));E.git(.05);
 const y=await sor(simdi);sonSoru=Date.now();if(!y)return true;
 let yuzde=0,yari=Date.now();E.soyle(L('Yeni sürüm iniyor','Downloading update'));iz('indirme_basladi');
 ilerle=(inen,toplam,p)=>{if(p<yuzde)return;yuzde=Math.min(100,p);E.git(.05+.85*yuzde/100);E.sayi(yuzde,inen,toplam)};
 const z=setInterval(()=>{if(!yuzde)E.git(.05+.8*(1-Math.exp(-(Date.now()-yari)/15000)))},300);   // iPhone zip yolunda yüzde bildirmeyebilir: çubuk süreye göre akar, sayı yazılmaz
 let id;try{id=await indir(U,y)}finally{clearInterval(z);ilerle=null}iz('indirme_bitti');
 await kapi(E);   // Kabul yeni paket kurulmadan sorulur: kurulduktan sonra 20 saniye içinde "hazırım" denmesi gerekir, okuyan oyuncu buna takılmasın
 E.git(.96);E.soyle(L('Yeni sürüm kuruluyor','Installing update'));const g=GD();g.deneyen={surum:y.surum,t:Date.now()};await GY(g);
 try{await U.set({id})}catch(e){const q=GD();delete q.deneyen;q.kotu=q.kotu||{};q.kotu[y.surum]={neden:'kurulamadi',t:Date.now()};await GY(q);hata('kotu_kurulamadi',e&&e.message);return true}
 await bekle(8000);location.reload();return false}
// oyun açıkken ya da arka plandan dönünce: yenisi varsa sessizce iner, bir sonraki açılışta kurulur
// → sürüm bilgisi okundu mu
async function sessizBak(){const U=eklenti('CapacitorUpdater');if(!U||!basladi||Date.now()-sonSoru<60000)return false;sonSoru=Date.now();try{const y=await sor(await suAn(U));if(y)await indir(U,y);return true}catch(e){hata('arkada_'+(e.neden||'bilinmiyor'));return false}}
// sunucu hatası yüzünden eski sürümle açıldıysa: 1, 3, 10, 30 dakika sonra yeniden sorar
async function arkadaDene(){for(const dk of[1,3,10,30]){await bekle(dk*60000+500);if(await sessizBak())return}}
function hazir(){const U=eklenti('CapacitorUpdater');if(!U)return;sessiz(()=>U.notifyAppReady().then(async()=>{const d=GD();if(d.deneyen||d.yarim){delete d.deneyen;delete d.yarim;await GY(d)}}))}

// açılış ekranı: oyunun yükleniyor ekranıyla aynı görünüş (yukle.css)
function Ekran(){const k=document.createElement('div'),e=(t,c,p)=>{const x=document.createElement(t);if(c)x.className=c;p.append(x);return x};k.id='yk';k.className='kb';k.style.visibility='visible';k.setAttribute('role','status');
 const rs=e('img','rs',k);rs.alt='';rs.src='g/yukleme.webp';e('h1','ad',k).textContent='Raidship';const alt=e('div','alt',k),ic=e('div','ic',alt),du=e('div','du',ic),ne=e('span','',du),yz=e('b','',du),cu=e('div','cu',ic),i=e('i','',e('u','',cu)),dm=e('img','',cu);dm.alt='';dm.src='g/u_dumen.webp';i.style.transition=dm.style.transition='transform .35s linear';let su=0;
 document.body.append(k);const git=v=>{su=Math.max(su,v);i.style.transform=`scaleX(${su})`;dm.style.transform=`translateX(${su*Math.max(0,cu.clientWidth-30)}px) rotate(${su*720}deg)`};
 return{soyle(t){ne.textContent=t},git,sayi(n,inen,top){const mb=x=>(x/1048576).toLocaleString(DIL.yer(),{minimumFractionDigits:1,maximumFractionDigits:1});yz.textContent=(DIL.tr()?'%'+Math.round(n):Math.round(n)+'%')+(top?` · ${mb(inen)} / ${mb(top)} MB`:'')},kapat(){k.remove()},
  // çubuğun yerine kutu açar (Kabul ekranı). → kapatan işlev
  kutu(...x){ic.hidden=true;const h=e('div','ha',alt);h.append(...x);return()=>{h.remove();ic.hidden=false}},
  engel:(bas,yazi)=>new Promise(r=>{ic.hidden=true;yz.textContent='';su=0;const h=e('div','ha',alt),b0=e('p','',h),p=e('p','',h),b=e('button','y',h);b0.textContent=bas;b0.style.fontSize='24px';p.textContent=yazi;b.textContent=L('Yeniden dene','Try again');b.id='kbdene';
   const bit=()=>{if(!h.isConnected)return;tekrar=null;h.remove();ic.hidden=false;r()};b.onclick=bit;tekrar=bit})}}
let tekrar=null,basladi=false,O=null;
const engelYazi=e=>e.neden==='indir_alan'?[L('Telefonda yer yok','Not enough space'),L('Yeni sürümü indirmek için biraz yer aç.','Free up some space to download the update.')]:
 e.tur==='ag'?[L('İnternet gerekli','Internet required'),L('Raidship internetle oynanır. Bağlantını kontrol et.','Raidship is played online. Check your connection.')]:
 e.tur==='indir'?[L('Yeni sürüm indirilemedi','Update failed'),L('Oyun son sürümle açılır. Bağlantını kontrol edip yeniden dene.','The game opens with the latest version. Check your connection and try again.')]:
 e.tur==='kayit'?[L('Kaydın okunamadı','Could not read your save'),L('Gemin duruyor. Yeniden dene, olmazsa telefonu kapatıp aç.','Your ship is safe. Try again, or restart your phone.')]:
 [L('Şu an açılamıyor','Not available right now'),L('Sunucuya ulaşıldı ama yanıt gelmedi. Biraz sonra yeniden dene.','The server did not answer. Try again in a moment.')];
// Kabul (kabuk-izin.js). Metin sürümü uzaktan ayarda olduğu için önce o beklenir (uzakAl en çok 8 saniye sürer). Bu paket daha "hazırım" demediyse beklemez, oyun açıldıktan hemen sonra üstüne çıkar
const iz=ad=>{if(KABUK.huni)KABUK.huni(ad)},kapi=async E=>{if(uzakIs)await uzakIs;if(KABUK.kabul)await KABUK.kabul(E)};
async function ac(){let acti=false;
 const E=Ekran(),SS=eklenti('SplashScreen');requestAnimationFrame(()=>requestAnimationFrame(()=>{if(SS)sessiz(()=>SS.hide({fadeOutDuration:250}))}));await DIL.yukle();
 for(;;){try{E.git(.02);E.soyle(L('Gemi hazırlanıyor','Preparing your ship'));
   try{await depoAc()}catch(e){hata('kayit_okunamadi',e&&e.message);throw new Engel('kayit','kayit_okunamadi')}
   DIL.yenile();await DIL.yukle();   // seçilen dil kayıttan okunur
   uzakAl();if(!acti){acti=true;yay('depo');sessiz(bilgiAl);iz('acildi')}
   try{if(await guncelle(E)===false)return}catch(e){if(!(e instanceof Engel))e=new Engel('sunucu','beklenmedik_'+(e&&e.message));if(e.tur==='sunucu'&&AYAR.sunucuHatasindaAc){hata('eski_surumle_acildi',e.neden);arkadaDene();break}throw e}
   break}catch(e){hata(e.neden||'acilis',e.tur);await E.engel(...engelYazi(e))}}
 hataYolla();const d=GD(),bekleyenPaket=!!d.deneyen;if(!bekleyenPaket)await kapi(E);
 if(d.deneyen){d.deneyen.basladi=1;await GY(d)}
 const A=eklenti('App');if(A&&!bekleyen)try{const r=await A.getLaunchUrl(),x=r&&r.url&&linkCoz(r.url);let eski='';try{eski=sessionStorage.getItem('kb_link')||''}catch{}if(x&&x.u!==eski)bekleyen=x}catch{}
 if(bekleyen){history.replaceState(null,'',location.pathname+'?'+bekleyen.t+'='+bekleyen.v);islendi(bekleyen.u);bekleyen=null}
 if(!window.KLAN_UC)window.KLAN_UC=AYAR.api||AYAR.site+'/api/gemi/';
 basladi=true;for(const s of[...document.querySelectorAll('script[type="text/oyun"]')])await new Promise(r=>{const y=document.createElement('script');y.onload=r;y.onerror=()=>{hata('betik_inmedi',s.getAttribute('src'));r()};if(s.src){y.src=s.getAttribute('src');s.replaceWith(y)}else{y.textContent=s.textContent;s.replaceWith(y);r()}});
 E.kapat();for(let i=0;i<1200&&!window.__hazir;i++)await bekle(50);if(window.__hazir){hazir();if(bekleyenPaket){const K2=Ekran();await kapi(K2);K2.kapat()}yay('hazir');if(geriGelen&&O)O.gemiGeri();if(bekleyen)linkIsle()}}

// ---- 5. KABUK DAVRANIŞLARI
const gorunur=b=>{if(!b.isConnected||b.disabled||!b.offsetParent)return false;const r=b.getBoundingClientRect(),q=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return r.width>0&&!!q&&(q===b||b.contains(q))};
const VAZ={test:t=>/^(Vazgeç|Cancel|Kapat|Close|Tamam|OK|Geri|Back|Kal|Stay|Sonra|Later)$/.test(t)||['Cancel','Close','OK','Back','Stay'].some(e=>DIL.en(e)===t)||!!window.Adlar&&Adlar.yazi()[2]===t};
// → ne yapıldığı: 'cik' uygulamadan çıkış, 'pencere' kapandı, 'sor' çıkış soruldu, '' hiçbir şey
function geri(){const A=eklenti('App'),cik=()=>{if(A)sessiz(()=>A.exitApp())};if(!basladi||!O||!window.__hazir||KABUK.bakimda){cik();return'cik'}
 const x=[...document.querySelectorAll('button.x,button.xk')].filter(gorunur).pop();if(x){x.click();return'pencere'}
 if(O.pencere()){if(O.giriste()){O.cikisSor(cik);return'sor'}const b=[...document.querySelectorAll('#kut button')].filter(gorunur),v=b.filter(q=>VAZ.test(q.textContent.trim())).pop()||(b.length===1?b[0]:null);if(v){v.click();return'pencere'}return''}
 const v=['iptal','bitti'].map(i=>document.getElementById(i)).find(b=>b&&gorunur(b));if(v){v.click();return'pencere'}
 if(O.bosta()){O.kaydet();O.cikisSor(cik);return'sor'}return''}
function titre(ms){const H=eklenti('Haptics');if(!yerel){if(navigator.vibrate)try{navigator.vibrate(ms)}catch{}return}if(H&&!document.hidden)sessiz(()=>H.impact({style:ms>=45?'HEAVY':ms>=22?'MEDIUM':'LIGHT'}))}
let uy=null;function agUyari(yok){if(!yok){if(uy)uy.remove();uy=null;return}if(uy||!basladi)return;uy=document.createElement('div');uy.id='kbag';uy.setAttribute('role','alert');uy.textContent=L('İnternet yok. Bağlantı gelince devam eder.','No internet. It resumes when you reconnect.');uy.style.cssText='position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 6px);transform:translateX(-50%);z-index:70;max-width:88vw;padding:7px 14px;border-radius:10px;background:#7a1f14;color:#fff6e2;font:700 15px/1.2 BC,"Arial Narrow",sans-serif;text-align:center;pointer-events:none;box-shadow:0 2px 8px #0008';document.body.append(uy)}
function kur(){
 const A=eklenti('App'),N=eklenti('Network'),S=eklenti('Share'),Y=eklenti('Clipboard'),dinle=(E,ad,f)=>{if(E)sessiz(()=>E.addListener(ad,f))};
 dinle(A,'appUrlOpen',o=>{if(o&&o.url)linkGeldi(o.url)});dinle(A,'backButton',()=>geri());
 let on=true;dinle(A,'appStateChange',o=>{const a=!!(o&&o.isActive);if(a===on)return;on=a;if(O&&!(a&&KABUK.reklamda))O.ses(a);if(!a&&O)O.kaydet();yay('on',a);if(!a)return;if(tekrar)tekrar();sessizBak()});
 dinle(N,'networkStatusChange',o=>{const a=!!(o&&o.connected);agUyari(!a);yay('ag',a);if(a){if(tekrar)tekrar();hataYolla()}});
 try{Object.defineProperty(navigator,'vibrate',{configurable:true,value:p=>{titre(Array.isArray(p)?Math.max(...p):+p||0);return true}})}catch{}
 // Android'in web görünümünde navigator.share yoktur: oyunun paylaş düğmeleri kabuğun penceresini açar
 if(S)try{Object.defineProperty(navigator,'share',{configurable:true,value:o=>S.share({text:o.text,url:o.url}).catch(e=>{if(/cancel/i.test(e&&e.message||''))throw Object.assign(new Error('iptal'),{name:'AbortError'});throw e})})}catch{}
 if(Y)try{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:t=>Y.write({string:String(t)})}})}catch{}
 if(document.body)ac();else document.addEventListener('DOMContentLoaded',ac)}

// site sayfası: metinler sitede 12 dilde durur, adres ayar.json'daki "site"den gelir
// ---- SUNUCU SAATİ (defter-1, 30.12.2026). Oyun ve satın alma sunucusunun yanıtından gelir (simdi), araya giren süre telefonun saatiyle değil performance.now ile sayılır.
// simdi(): bu açılışta sunucudan duyulmadıysa null. gun(): gün numarası; sunucu susuyorsa son bilinen farkla telefonun saati
let sA=0,sP=0,sF=null;const fark=()=>sF==null?(sF=+DEPO.getItem('kb_fark')||0):sF,saat={yaz(t){t=+t;if(!(t>17e11&&t<4e12))return;sA=t;sP=performance.now();const f=Math.round(t-Date.now());if(Math.abs(f-fark())>3e4){sF=f;DEPO.setItem('kb_fark',String(f))}},an:()=>saat.simdi()||Date.now()+fark(),simdi:()=>sA?sA+performance.now()-sP:null,gun:()=>Math.floor((saat.simdi()||Date.now()+fark())/864e5)};
const SAYFA={gizlilik:['gizlilik','privacy'],kosullar:['kosullar','terms'],destek:['destek','support']},SDIL=['ar','de','es','es-MX','fil','fr','hi','it','pt-BR','th'];
function sayfa(ad){let d='';try{d=JSON.parse(DEPO.getItem('kale_ayar')).dil}catch{}d=d||navigator.language||'en';if(d.startsWith('tr'))return`${AYAR.site}/${SAYFA[ad][0]}/`;const k=d==='es-MX'||/^es-(4|[A-Z])/.test(d)&&d!=='es-ES'?'es-MX':d.startsWith('pt')?'pt-BR':SDIL.find(x=>x===d.split('-')[0]);return`${AYAR.site}/${SAYFA[ad][1]}/${k?k+'/':''}`}
function sayfaAc(ad){const a=document.createElement('a');a.href=sayfa(ad);a.target='_blank';a.rel='noopener';document.body.append(a);a.click();a.remove()}

const KABUK=window.KABUK={yerel,izle,platform,ayar:AYAR,link,titre,hata,bag:{},linkCoz,geri,cagir,dinle,on,yay,uz,uzakAl,saat,sayfa,sayfaAc,L,TR:()=>DIL.tr(),reklamda:false,
 get o(){return O},get basladi(){return basladi||izle},get bilgi(){return{hazir:izle||derleme!=null,derleme:derleme||0,surum:izle?AYAR.surum:uygSurum}},
 // tarayıcıda hepsi boş iş yapar; kabukta kabuk-*.js bunların yerine geçer
 olay(){},yer(){},yenilenecek(){},huni(){},reklamVar:()=>true,duyuru:{sayi:0,yeni:0,pencere(){}},
 // bakım ekranı açıkken oyunun durduğu an (ms), yoksa 0: kabuk-duyuru.js
 bakimda:0,
 // oyun.js açılırken kendini tanıtır: {ac,h1,p,dug,kapat,giris,pencere(),giriste(),bosta(),izle(no),kaydet(),ses(açık),gemiAl()}
 oyun(o){O=o;if(yerel||izle)yay('oyun',o);
  o.cikisSor=cik=>{KABUK.yer('cikis');const g=o.giriste();o.ac(o.h1(L('Çıkıyor musun?','Leaving?')),o.p(L('Gemin kaydedildi, ustaların çalışmaya devam eder.','Your ship is saved and your builders keep working.')),o.dug('y',L('Kal','Stay'),g?o.giris:o.kapat),o.dug('',L('Çık','Quit'),cik))};
  // oyun silinip kurulmuş, hesap Anahtar Zinciri'nden geldi, gemi sunucuda. Sorulmadan yeni gemiye başlanırsa 40 sn sonra eski yedeğin üstüne yazılırdı
  o.gemiGeri=()=>{const sor=(not,d)=>KABUK.yer('gemi_bulundu')||o.ac(o.h1(L('Gemin bulundu','We found your ship')),o.p(not||L('Bu telefonda daha önce oynamışsın. Gemini geri getirelim mi?','You played on this phone before. Bring your ship back?')),o.dug('y',L('Gemimi geri getir','Bring my ship back'),()=>{if(d)return;sor(L('Gemin getiriliyor…','Bringing your ship…'),1);o.gemiAl().catch(e=>{const k=e&&e.kod;if(k==='ag'||k==='sunucu'||k==='yavas')sor(L('Olmadı. İnternetini kontrol edip yeniden dene.','That did not work. Check your connection and try again.'));else o.giris()})}),o.dug('',L('Yeni gemi kur','Start a new ship'),()=>{if(!d)o.giris()}));sor()}}};
if(yerel)kur();
else if(izle)addEventListener('DOMContentLoaded',async()=>{yay('depo');KABUK.huni('acildi');
 let on=!document.hidden;const gor=a=>{if(a!==on){on=a;yay('on',a)}};document.addEventListener('visibilitychange',()=>gor(!document.hidden));addEventListener('pagehide',()=>gor(false));addEventListener('pageshow',()=>gor(!document.hidden));addEventListener('online',()=>yay('ag',true));
 while(!window.__hazir)await bekle(200);yay('hazir')});
})();
