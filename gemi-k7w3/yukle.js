// Yükleniyor ekranı. Oyuna konunca ilk çağrılan şey budur; o.bitti() gelmeden oyun görünmez.
// o.L(tr,en)            dil
// o.ad                  tabeladaki isim
// o.resim               arka resim
// o.on                  arka resmin çok küçük, bulanık hâli (veri adresi). Asıl resim inene kadar görünür
// o.dosyalar            önden yüklenecek resim adresleri ya da 1/0 döndüren işlevler
// o.guncelle(ilerle)    isteğe bağlı. Yeni sürüm yoksa false döner. Varsa indirirken ilerle(inen,toplam) çağırır, kurunca true döner.
//                       Sürüm bilgisine ulaşılamadıysa da hata fırlatmalı: internetsiz ya da güncellenmeden oyuna girilmez (Onur, 30.12.2026).
//                       İndirme yarıda kalırsa hata fırlatmalı: oyun açılmaz, "Tekrar dene" çıkar (Onur, 27.12.2026).
// o.bagli()             isteğe bağlı. İnternet varsa true. Yoksa oyun açılmaz, "Tekrar dene" çıkar
// o.ipuclari            [[tr,en],…]
// o.bitti()             çubuk doldu, oyun açılabilir
function Yukle(o){const L=o.L,k=document.createElement('div'),e=(t,c,p)=>{const x=document.createElement(t);if(c)x.className=c;p.append(x);return x};k.id='yk';k.setAttribute('role','status');
 const rs=e('img','rs',k);rs.alt='';rs.fetchPriority='high';if(o.on){const s=e('img','rs on',k);s.alt='';s.src=o.on;k.append(rs)}rs.src=o.resim;const ad=e('h1','ad',k);ad.textContent=o.ad;const alt=e('div','alt',k),ic=e('div','ic',alt),du=e('div','du',ic),ne=e('span','',du),yz=e('b','',du),cu=e('div','cu',ic),u=e('u','',cu),i=e('i','',u),dm=e('img','',cu);dm.alt='';dm.src='g/'+'u_dumen.webp';const ip=e('p','ip',ic);
 let hedef=0,su=0,son=0,dur=false,n=Math.floor(Math.random()*o.ipuclari.length),tz=0,bas=performance.now();
 const soyle=t=>{if(ne.textContent!==t)ne.textContent=t},ipucu=()=>{const[a,b]=o.ipuclari[n++%o.ipuclari.length];ip.textContent=L(a,b)};
 // çubuk hedefe yumuşak gider, hiç geri gitmez
 const ciz=t=>{if(dur)return;const dt=Math.min(.05,(t-son)/1000||0);son=t;su=Math.max(su,Math.min(hedef,su+Math.max(.12,(hedef-su)*5)*dt));i.style.transform=`scaleX(${su})`;dm.style.transform=`translateX(${su*(cu.clientWidth-30)}px) rotate(${su*720}deg)`;yz.textContent='%'+Math.floor(su*100);if(t-tz>4200){tz=t;ipucu()}requestAnimationFrame(ciz)};
 const hata=t=>new Promise(r=>{ic.hidden=true;const h=e('div','ha',alt),p=e('p','',h),b=e('button','y',h);p.textContent=t;b.textContent=L('Tekrar dene','Try again');b.onclick=()=>{h.remove();ic.hidden=false;r()}});
 const bekle=ms=>new Promise(r=>setTimeout(r,ms)),mb=x=>(x/1048576).toFixed(1).replace('.',L(',','.'));
 // bir resim üç kez denenir, olmazsa oyun onsuz devam eder (oyun içinde yeniden istenir)
 const al=async(a,k=0)=>{const ok=await(typeof a==='function'?a():new Promise(r=>{const m=new Image();m.onload=()=>r(1);m.onerror=()=>r(0);m.src=a}));if(!ok&&k<2){await bekle(500*(k+1));return al(a,k+1)}return ok};
 async function git(){let taban=.04;if(o.bagli){soyle(L('Bağlanıyor','Connecting'));while(!await o.bagli())await hata(L('Raidship internetle oynanır. Bağlantını açıp tekrar dene.','Raidship needs an internet connection. Turn it on and try again.'))}if(o.guncelle){soyle(L('Güncelleme aranıyor','Checking for updates'));hedef=.04;for(;;){try{const v=await o.guncelle((x,t)=>{hedef=Math.max(hedef,.04+.56*Math.min(1,x/t));soyle(x<t?`${L('Yeni sürüm iniyor','Downloading update')} ${mb(x)} / ${mb(t)} MB`:L('Yeni sürüm kuruluyor','Installing update'))});if(v)taban=.62;break}catch{await hata(L('Yeni sürüm indirilemedi. İnternetini kontrol et.','The update could not be downloaded. Check your connection.'))}}}
  soyle(L('Gemi hazırlanıyor','Preparing your ship'));hedef=Math.max(hedef,taban);
  // önce bu ekranın kendi resimleri iner, oyunun yüzlerce resmi onlarla yarışmasın (Onur telefonda resimsiz gördü, 30.12.2026). En çok 8 saniye beklenir
  await Promise.race([Promise.all([rs.complete||new Promise(r=>{rs.onload=rs.onerror=r}),...['u_tabela','u_yuva','u_dumen'].map(a=>al('g/'+a+'.webp'))]),bekle(8000)]);let b=0;const D=o.dosyalar.slice(),N=D.length||1,isci=async()=>{while(D.length){await al(D.shift());b++;hedef=Math.max(hedef,taban+(.98-taban)*b/N)}};await Promise.all(Array.from({length:6},isci));
  soyle(L('Demir alınıyor','Weighing anchor'));hedef=1;while(su<1||performance.now()-bas<1400)await bekle(40);await bekle(180);dur=true;o.bitti();k.classList.add('git');setTimeout(()=>k.remove(),480)}
 document.body.append(k);document.body.classList.add('hz');ipucu();requestAnimationFrame(t=>{son=tz=t;ciz(t)});git();return{kapat(){dur=true;k.remove()}}}
