// Klan etkinlikleri (30.12.2026): deniz canavarı ve klan savaşı pencereleri. Köşk 6. Sunucu ../sunucu/_gemi/etkinlik.mjs, pencere klan-ag.js içinde açılır.
window.Etkinlik=function(A){
const {K,L,TR,el,dug,p,cal,haber,KUT,say,AL,KE,bas,kutu,yap,soyle,kacis,cagir}=A,$=i=>document.getElementById(i),s=()=>A.s(),D=()=>A.D(),MR='<img class="mrc" src="g/s_jeton.webp" alt="">',AC=6;
const uzun=t=>t>=86400?`${t/86400|0} ${L('gün','d')} ${t%86400/3600|0} ${L('sa','h')}`:t>=3600?`${t/3600|0} ${L('sa','h')} ${t%3600/60|0} ${L('dk','m')}`:`${Math.ceil(t/60)} ${L('dk','m')}`;
const CN=[['cn_ahtapot',L('Koca Ahtapot','Giant Octopus')],['cn_yilan',L('Deniz Yılanı','Sea Serpent')],['cn_yengec',L('Dev Yengeç','Giant Crab')]],yil=n=>`<span class="kyl">${[0,1,2].map(i=>`<img src="g/s_yildiz${i<n?'':'-bos'}.webp" alt="">`).join('')}</span>`;
let C=null,S=null,ct=0,sst=0,cek_=0,secili=null,ver=0;
const kal=(x,t)=>Math.max(0,x-(performance.now()-t)/1000),acik=()=>K.kosk(s())>=AC;
async function cek(ne,zor){if(cek_)return;if(!zor&&performance.now()-(ne==='canavar'?ct:sst)<9000)return;cek_=1;try{const r=await cagir(ne,{});if(ne==='canavar'){C=r;ct=performance.now()}else{S=r;sst=performance.now()}ver++}catch(e){(ne==='canavar'?()=>{ct=performance.now()}:()=>{sst=performance.now()})();soyle(A.hata(e.kod),1)}cek_=0;A.yenile()}
const taze=()=>{ct=sst=0};
// ---- pencerenin üstündeki iki düğme
function bant(){const k=D().klan,c=k.cn,v=k.sv,L_=[];if(!acik()||!c)return L_;
 const b1=dug('etb',`<img src="g/${CN[c.tur][0]}.webp" alt=""><span><b>${CN[c.tur][1]}</b><small>${c.acik?(c.hak?L(`${c.hak} vuruş hakkı`,`${c.hak} hits left`):L('Bugünlük tamam','Done for today')):`${L('Gelmesine','Arrives in')} ${uzun(c.kalan)}`}</small></span>${c.acik&&c.hak?'<i>!</i>':''}`,()=>A.git('canavar'));b1.id='etcanavar';
 const y=v&&v.asama,b2=dug('etb',`<img src="g/s_savas.webp" alt=""><span><b>${L('Klan savaşı','Clan war')}</b><small>${!y||y==='bitti'?L('Yeni savaş başlat','Start a new war'):y==='odul'?L('Ödülün hazır','Reward ready'):y==='ara'?L('Rakip aranıyor','Finding rivals'):y==='hazir'?`${L('Başlamasına','Starts in')} ${uzun(v.kalan)}`:v.hak>0?L(`${v.hak} vuruş hakkı`,`${v.hak} hits left`):`${L('Bitmesine','Ends in')} ${uzun(v.kalan)}`}</small></span>${y==='odul'||y==='savas'&&v.hak>0?'<i>!</i>':''}`,()=>A.git('savas'));b2.id='etsavas';for(const[b,i]of[[b1,'canavar'],[b2,'savas']])b.setAttribute('aria-pressed',A.sek()===i);return[b1,b2]}
const haberVar=()=>{const k=D()&&D().klan;if(!k||!acik()||!k.cn)return 0;const v=k.sv;return k.cn.acik&&k.cn.hak||v&&(v.asama==='odul'||v.asama==='savas'&&v.hak>0)?4:0};
// ---- canavar
function canavar(){if(!C)return[p(L('Dürbünle denize bakılıyor…','Watching the sea…'),'arn')];const d=C,[r,ad]=CN[d.tur],top=d.esik[d.sv]||d.esik[d.esik.length-1],alt=d.sv?d.esik[d.sv-1]:0,son=d.sv>=d.esik.length,v=[];
 const u=el('div','cnk',`<img src="g/${r}${d.sv>=5?'2':''}.webp" alt=""><div><b>${ad}</b><span>${d.acik?`${L('Gitmesine','Leaves in')} ${uzun(kal(d.kalan,ct))}`:`${L('Gelmesine','Arrives in')} ${uzun(kal(d.kalan,ct))}`}</span></div>`);v.push(u);
 v.push(el('div','sat cnp',`<b>${son?L('Canavar kaçtı, 10. seviye tamam!','It fled! All 10 levels done!'):L(`Seviye ${d.sv+1}`,`Level ${d.sv+1}`)}</b><i class="cbk"><u style="width:${son?100:Math.min(100,100*(d.puan-alt)/(top-alt))}%"></u><em>${say(d.puan)}/${say(top)}</em></i><small>${L('Bütün klan aynı canavara vurur. Her seviyede vuruş yapan herkes 10 mercan ve kaynak alır.','The whole clan hits the same monster. Every level pays 10 coral and resources to all who hit.')}</small>`));
 const r2=el('div','sr'),v1=dug('k',d.acik?`${im_('s_baskin')}${L('Vur','Attack')} · ${d.hak}`:L('Cuma gelir','Arrives Friday'),()=>A.saldir({canavar:1},v1));v1.id='cnvur';v1.disabled=!d.acik||!d.hak;const v2=dug('',L('Antrenman','Practice'),()=>A.antren(K.canavarGemi(K.kosk(s()),d.tur,Math.random()*1e9|0)));v2.id='cnantren';r2.append(v1,v2);v.push(r2,p(L('Antrenmanda asker kaybetmezsin, puan da gelmez.','Practice costs no troops and gives no points.'),'not'));
 if(d.odul){const o=dug('y',`${L('Ödülü al','Claim')} · ${d.odul} ${L('seviye','levels')}`,()=>yap('canavarodul',{},r=>{const q=K.odulVer(s(),0,r.kat),y=KUT.yer(o);for(const t of['altin','kereste'])A.toplaUc(t,q[t],y.x,y.y);KUT.konfetiYan(40);cal('sandik');A.kaydet();C=r.d;ct=performance.now();ver++;soyle(L(`+${r.mercan} mercan ve kaynak`,`+${r.mercan} coral and resources`))}));o.id='cnodul';o.classList.add('hz_');v.splice(2,0,o)}
 v.push(bas('tuzak',L('En çok vuranlar','Top hitters')));if(!d.liste.length)v.push(p(L('Bu hafta daha kimse vurmadı.','No hits yet this week.')));d.liste.forEach((x,i)=>v.push(el('div','sat lgr'+(x.id===D().ben.id?' ben':''),`<i class="lgn${i<3?' m'+(i+1):''}">${i+1}</i><span></span><div><b>${kacis(x.ad)}</b><small>${x.n} ${L('vuruş','hits')}</small></div><strong>${say(x.puan)}</strong>`)));return v}
const im_=i=>`<img class="gi" src="g/${i}.webp" alt="">`;
// ---- savaş
const botAd=x=>S&&S.bot?Adlar.bot(x):x;   // yalnız bilgisayar klanının adları çevrilir, gerçek oyuncununki asla
const skor=()=>`<div class="svs"><div><span class="kly">${A.yuz(D().klan.bust,58)}</span><b>${kacis(D().klan.ad)}</b></div><div class="svy"><b>${S.biz.y}</b>${im_('s_yildiz')}<b>${S.on.y}</b><small>${yz(S.biz)} · ${yz(S.on)}</small></div><div><span class="kly">${A.yuz(S.rakip.bust,58)}</span><b>${kacis(botAd(S.rakip.ad))}</b>${S.bot?`<small>${L('Bilgisayar klanı','Computer clan')}</small>`:''}</div></div>`,yz=x=>{const o=Math.round(100*x.o/S.n);return TR?'%'+o:o+'%'};
function satir(x,on){const vur=on&&S.asama==='savas'&&S.benSira,r=el('div','sat svl',`<i class="lgn">${x.sira}</i><div><b>${kacis(on?botAd(x.ad):x.ad)}</b><small>${L('Köşk','Keep')} ${x.kosk} · ${x.vur}/2 ${L('vuruş','attacks')}</small></div>${x.y!=null?yil(x.y):`<small class="svb">${on?L('Daha vurulmadı','Not attacked'):L('Sağlam','Standing')}</small>`}`);
 if(vur){const yp=S.vurdugum.includes(x.sira),b=dug(yp?'':'k',yp?L('Vurdun','Done'):L('Vur','Attack'),()=>A.saldir({savas:1,hedef:x.sira},b));b.dataset.hedef=x.sira;b.disabled=yp||S.vurdugum.length>=2;r.append(b)}return r}
function savas(){if(!S)return[p(L('Savaş odası açılıyor…','Opening the war room…'),'arn')];const v=[],k=D().klan,lider=D().ben.rol>1,a=S.asama;
 if(a==='ara'){v.push(el('div','cnk sva',`<img src="g/s_savas.webp" alt=""><div><b>${L('Rakip klan aranıyor','Finding a rival clan')}</b><span>${L(`${S.n}’e ${S.n} savaş. En geç ${uzun(kal(S.kalan,sst))} içinde bulunur.`,`${S.n} vs ${S.n}. Found within ${uzun(kal(S.kalan,sst))}.`)}</span></div>`),p(L('Denginiz bir klan yoksa bilgisayar klanıyla savaşırsınız.','If no clan matches, you’ll fight a computer clan.'),'not'));if(lider)v.push(dug('',L('Aramayı durdur','Stop searching'),()=>yap('savasiptal',{},r=>{S=r;sst=performance.now();ver++})));return v}
 if(a==='hazir'||a==='savas'||a==='bitti'){const t=el('div','svk',skor());v.push(t);
  if(a==='bitti'){v.push(el('b','svn '+S.sonuc,{kazandi:L('Savaşı kazandınız!','You won the war!'),kaybetti:L('Bu savaşı rakip aldı','The rivals won this war'),esit:L('Berabere bitti','It’s a draw')}[S.sonuc]));if(S.odul){const o=dug('y',L('Ödülünü al','Claim reward'),()=>yap('savasodul',{},r=>{const q=K.odulVer(s(),0,r.kat),y=KUT.yer(o);for(const t of['altin','kereste'])A.toplaUc(t,q[t],y.x,y.y);KUT.konfetiYan(50);cal('sandik');A.kaydet();S.odul=false;ver++;soyle(`+${r.mercan} ${L('mercan ve kaynak','coral and resources')}`)}));o.id='svodul';o.classList.add('hz_');v.push(o)}}
  else v.push(p(a==='hazir'?`${L('Savaş başlamasına','War starts in')} <b>${uzun(kal(S.kalan,sst))}</b>. ${L('Güverteni düzenle: savaş başlayınca gemilerin son hâli donar.','Arrange your deck: ships are locked in when the war starts.')}`:`${L('Bitmesine','Ends in')} <b>${uzun(kal(S.kalan,sst))}</b>. ${S.benSira?L('2 vuruş hakkın var, ikisi ayrı gemiye. En iyi vuruş sayılır.','You have 2 attacks on different ships. The best one counts.'):L('Bu savaşın listesinde değilsin.','You are not in this war’s line-up.')}`,'not'));
  if(a!=='bitti'||!lider||!yeniMi){v.push(bas('tuzak',L('Rakip gemiler','Rival ships')));for(const x of S.on.l)v.push(satir(x,1));v.push(bas('ordu',L('Bizim gemiler','Our ships')));for(const x of S.biz.l)v.push(satir(x,0))}
  if(a!=='bitti')return v}
 if(a==='bitti'&&!yeniMi){if(lider){const b=dug('y',L('Yeni savaş kur','Set up a new war'),()=>{yeniMi=1;ver++;A.yenile()});b.id='svyeni';v.push(b)}return v}
 if(a==='yok')v.push(el('div','cnk sva',`<img src="g/s_savas.webp" alt=""><div><b>${L('Klan savaşı','Clan war')}</b><span>${L('1 saat hazırlık, 1 gün savaş. Kişi başı 2 vuruş.','1 hour to prepare, 1 day of war. 2 attacks each.')}</span></div>`));
 if(!lider){v.push(p(L('Savaşı klanın lideri ya da yardımcısı başlatır.','The leader or a co-leader starts the war.')));return v}
 const U=k.uyeler.filter(u=>u.kosk>=AC);if(!secili)secili=new Set(U.filter(u=>u.once<2880).slice(0,15).map(u=>u.id));v.push(bas('ordu',L('Kimler savaşsın?','Who goes to war?')),p(L(`En az 2 kişi. Yalnız Köşk ${AC} ve üstü.`,`At least 2 captains, Keep ${AC} or higher.`),'not'));
 for(const u of U){const v_=secili.has(u.id),b=el('button','sat ank',`<div><b>${kacis(u.ad)}</b><small>${L('Köşk','Keep')} ${u.kosk}</small></div><i></i>`);b.setAttribute('role','switch');b.setAttribute('aria-checked',v_);b.dataset.sec=u.id;b.onclick=()=>{v_?secili.delete(u.id):secili.size<15&&secili.add(u.id);cal('tik');ver++;A.yenile()};v.push(b)}
 const n=[...secili].filter(i=>U.some(u=>u.id===i)).length,b=dug('k',L(`Savaş ara · ${n} kişi`,`Find a war · ${n} ships`),()=>yap('savasara',{uye:[...secili]},r=>{S=r;sst=performance.now();yeniMi=0;ver++;cal('boru')}));b.id='svara';b.disabled=n<2;v.push(b);return v}
let yeniMi=0;
return{bant,haberVar,canavar,savas,cek,taze,CN,botAd,anahtar:t=>[ver,Math.floor(performance.now()/6e4),A.mesgul(),t==='savas'?D().klan.uyeler.length:0],bantAn(){const k=D().klan;return[k.cn&&[k.cn.tur,k.cn.acik,k.cn.hak,Math.floor(k.cn.kalan/60)],k.sv&&[k.sv.asama,k.sv.hak,Math.floor(k.sv.kalan/60)],acik(),A.sek()]}}};
// ---- Hazır adlar (adlar-1, 30.12.2026). Sunucu bilgisayar klanlarının adını Türkçe yollar (../sunucu/_gemi/etkinlik.mjs BKLAN ve BAD); burada oyuncunun diline çevrilir.
// Sözlük dosyalarından ayrıdır. Her satır bir ad, sıra KOD ile aynı. En çok 16 harf. Sunucuya ad eklenirse buraya da satır ekle, sonra: node test/adlar.mjs
window.Adlar=(()=>{
const KOD=['tr','en','de','fr','es','pt','it','ru','hi','th','ar','fil'];   // es-MX → es, pt-BR → pt. ru: oyunda daha yok, açılırsa hazır
const ILK='Kaptan|Captain|Kapitän|Capitaine|Capitán|Capitão|Capitano|Капитан|कप्तान|กัปตัน|القبطان|Kapitan'.split('|');
const BOT=new Map(`
Kızıl Pençeler|Red Claws|Rote Klauen|Griffes Rouges|Garras Rojas|Garras Rubras|Artigli Rossi|Красные Когти|लाल पंजे|กรงเล็บแดง|مخالب حمراء|Pulang Kuko
Paslı Çapalar|Rusty Anchors|Rostige Anker|Ancres Rouillées|Anclas Oxidadas|Âncora Oxidada|Ancore e Ruggine|Ржавые Якоря|ज़ंगी लंगर|สมอสนิม|المراسي الصدئة|Lumang Angkla
Kara Dalga|Black Wave|Schwarze Welle|Vague Noire|Ola Negra|Onda Negra|Onda Nera|Чёрная Волна|काली लहर|คลื่นดำ|الموجة السوداء|Itim na Alon
Mercan Kurtları|Coral Wolves|Korallenwölfe|Loups de Corail|Lobos de Coral|Lobos de Coral|Lupi di Corallo|Коралловые Волки|मूंगा भेड़िए|หมาป่าปะการัง|ذئاب المرجان|Lobo ng Korales
Sis Avcıları|Mist Hunters|Nebeljäger|Chasse-Brume|Cazanieblas|Caça-Névoa|Cacciabruma|Охотники Тумана|धुंध शिकारी|นักล่าหมอก|صيادو الضباب|Tugis ng Hamog
Tek Kulak|One Ear|Einohr|Une-Oreille|Una Oreja|Uma Orelha|Un Orecchio|Одноухий|एक कान|หูเดียว|أذن واحدة|Isang Tenga
Pas Tutan|Old Rust|Alter Rost|Vieille Rouille|Viejo Óxido|Velha Ferrugem|Vecchia Ruggine|Старая Ржавчина|पुराना ज़ंग|สนิมเก่า|الصدأ القديم|Kalawang
Kum Fırtınası|Sandstorm|Sandsturm|Vent de Sable|Viento de Arena|Vento de Areia|Vento di Sabbia|Песчаная Буря|रेत का तूफ़ान|พายุทราย|عاصفة الرمل|Bagyong Buhangin
Demir Diş|Iron Tooth|Eisenzahn|Dent de Fer|Diente de Hierro|Dente de Ferro|Dente di Ferro|Железный Зуб|लोहे का दांत|ฟันเหล็ก|ناب الحديد|Ngiping Bakal
Yosun Baba|Papa Kelp|Papa Seetang|Papa Varech|Papá Alga|Papai Alga|Papà Alga|Папаша Тина|शैवाल बाबा|ลุงสาหร่าย|أبو طحلب|Tatay Lumot
Kör Fener|Blind Lantern|Blinde Laterne|Lanterne Sourde|Farol Ciego|Lanterna Cega|Lanterna Cieca|Слепой Фонарь|अंधी लालटेन|ตะเกียงบอด|فانوس أعمى|Bulag na Parol
Tuz Kazanı|Salt Kettle|Salzkessel|Chaudron Salé|Caldero Salado|Tacho Salgado|Pentola Salata|Соляной Котёл|नमक कड़ाही|หม้อเกลือ|قدر الملح|Kalderong Asin
Kırık Pusula|Broken Compass|Kaputter Kompass|Boussole Cassée|Brújula Rota|Bússola Partida|Bussola Rotta|Битый Компас|टूटा कंपास|เข็มทิศพัง|بوصلة مكسورة|Sirang Kompas
Gece Kuşu|Night Owl|Nachtvogel|Oiseau de Nuit|Ave Nocturna|Ave Noturna|Gufo Notturno|Ночная Птица|रात का पंछी|นกฮูกราตรี|طائر الليل|Kuwago ng Gabi
Boz Yelken|Grey Sail|Graues Segel|Voile Grise|Vela Gris|Vela Cinza|Vela Grigia|Серый Парус|धूसर पाल|ใบเรือเทา|الشراع الرمادي|Abong Layag
Taş Yumruk|Stone Fist|Steinfaust|Poing de Pierre|Puño de Piedra|Punho de Pedra|Pugno di Pietra|Каменный Кулак|पत्थर मुक्का|หมัดหิน|قبضة الحجر|Kamaong Bato
Uzun Kepçe|Long Ladle|Lange Kelle|Longue Louche|Cucharón Largo|Colher Comprida|Mestolo Lungo|Длинный Черпак|लंबी कलछी|กระบวยยาว|المغرفة الطويلة|Mahabang Sandok
Sakar Dümen|Clumsy Helm|Schiefes Ruder|Barre Folle|Timón Torpe|Leme Torto|Timone Storto|Кривой Штурвал|टेढ़ी पतवार|หางเสือเบี้ยว|دفة عوجاء|Tabinging Timon
Kuru Kafa|Old Skull|Knochenkopf|Tête de Mort|Calavera|Caveira|Teschio|Голый Череп|खोपड़ी|หัวกะโหลก|الجمجمة|Bungo
Mor Bıyık|Purple Whisker|Lila Schnauzer|Moustache Mauve|Bigote Morado|Bigode Roxo|Baffo Viola|Лиловый Ус|बैंगनी मूंछ|หนวดม่วง|الشارب البنفسجي|Lilang Bigote
`.trim().split('\n').map(x=>x.split('|')).map(x=>[x[0],x]));
// "Kaptan adını yaz" penceresi (adlar-2, 30.12.2026): başlık | açıklama | Sonra. Kaydet ile hata yazıları sözlükte zaten var
const YAZI=Object.fromEntries(`
tr|Kaptan adını yaz|Öbür kaptanlar seni bu adla görecek.|Sonra
en|Name your captain|Other captains will see you by this name.|Later
de|Dein Kapitänsname|Andere Kapitäne sehen dich unter diesem Namen.|Später
es|Tu nombre de capitán|Los demás capitanes te verán con este nombre.|Luego
es-MX|Tu nombre de capitán|Los demás capitanes te verán con este nombre.|Después
fr|Ton nom de capitaine|Les autres capitaines te verront sous ce nom.|Plus tard
pt-BR|Seu nome de capitão|Os outros capitães vão ver você com este nome.|Depois
hi|आपका कप्तान नाम|दूसरे कप्तान आपको इसी नाम से देखेंगे।|बाद में
it|Il tuo nome da capitano|Gli altri capitani ti vedranno con questo nome.|Più tardi
fil|Pangalan mo, Kapitan|Ito ang pangalang makikita ng ibang kapitan.|Mamaya
th|ตั้งชื่อกัปตัน|กัปตันคนอื่นจะเห็นคุณในชื่อนี้|ไว้ทีหลัง
ar|اكتب اسم قبطانك|سيراك القباطنة الآخرون بهذا الاسم.|لاحقًا
`.trim().split('\n').map(x=>x.split('|')).map(x=>[x[0],x.slice(1)]));
const yazi=k=>YAZI[k||DIL.kod]||YAZI.en;let ilkA='';
const no=k=>{const i=KOD.indexOf(String(k||DIL.kod).split('-')[0]);return i<0?1:i};
return{KOD,BOT,YAZI,yazi,
 // bu telefonun ilk adı: pencerede görünen adla sunucuya giden ad aynı olsun diye bir kez seçilir
 ilkim:()=>ilkA||(ilkA=Adlar.ilk()),
 // saldan gemiye geçince bir kez (s.adsor, oyun.js girisBitti). Kaydet: var olan 'ad' çağrısı. Sonra: ad aynı kalır, yalnız kayıt açılır
 sor(A,cagir,hata,kim,soruldu){const{L,el}=A,[bas,alt,sonra]=yazi(),k=el('div','adk'),i=el('input'),u=el('p','kdur kotu'),d=el('div');let is=false;
  i.id='adyaz';i.maxLength=16;i.autocomplete='off';i.dir='auto';i.value=kim?kim.ad:Adlar.ilkim();i.placeholder=L('Kaptan adın','Captain name');i.setAttribute('aria-label',i.placeholder);u.hidden=true;u.setAttribute('role','alert');
  const bitti=()=>{i.blur();delete A.s().adsor;soruldu();A.kapat();A.kaydet()},kilit=v=>{is=v;for(const b of d.children)b.disabled=v};
  const kaydet=async()=>{if(is)return;kilit(true);u.hidden=true;try{await cagir('ad',{ad:i.value});bitti();A.cal('tamam');A.haber(L('Adın kaydedildi','Name saved'))}catch(e){kilit(false);u.textContent=hata(e&&e.kod);u.hidden=false}};
  d.append(A.dug('',sonra,()=>{if(is)return;bitti();cagir('durum').catch(()=>{})}),A.dug('y',L('Kaydet','Save'),kaydet));i.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();kaydet()}};
  k.append(A.p(alt),i,u,d);A.pen(A.h1(bas),k)},
 // adını hiç değiştirmemiş mi? (Captain 1234). Gemisi olan eski oyuncuya da pencere bir kez çıkar (Onur, 30.12.2026)
 hazirAd:ad=>{const m=/^(.+) \d{4}$/.exec(ad||'');return!!m&&ILK.includes(m[1])},
 // yeni oyuncunun ilk adı: "Captain 1234"
 ilk:k=>ILK[no(k)]+' '+(1000+Math.floor(Math.random()*9000)),
 // tabloda olmayan ad olduğu gibi kalır
 bot:(ad,k)=>{const x=BOT.get(ad);return x?x[no(k)]:ad}}})();
