// Küfür süzgeci, 12 dil (suzgec-1, 30.12.2026). Oyuncu adı, klan adı ve sohbette kotuAd(yazı) çağrılır: true = yasak.
// Vapura listesinden çıktı ama artık ondan ayrı: eski liste sohbette "I am", "push it", "götür", "sık sık" gibi masum sözleri de yasaklıyordu.
// Her dilde:  ic: kelimenin içinde nerede geçerse geçsin yasak · tek: yalnız tek başına kelimeyse yasak · obek: art arda gelen kelimeler ("|" ile ayrılır)
//             ham: Türkçe/Latin harf işaretine bakan kurallar (sık ≠ sik, got ≠ göt)
// Yeni söz eklerken önce "tek"i dene. "ic" için o harfleri taşıyan masum kelime var mı bak, varsa MASUM'a yaz. Sonra: node sunucu/dene-suzgec.mjs
export const DIL = {
  tr: {
    ic: 'orospu orspu oruspu orosbu siktir sikerim sikeyim sikecem sikicem anasinisik ananisik bacinisik yarrak yarrag dalyarak amcik amcig aminako aminakoy aminasok aminasik gotveren gotlek pezevenk pezeveng kahpe ibne kaltak surtuk yavsak gavat fahise kevase kancik serefsiz gerizekali pickurusu orospucocugu amsalak',
    tek: 'amk amq aq mk mnk oc yarak yarram gotunu gotune ipne domal domalt saksocu sakso dallama aminoglu',
    obek: 'geri zekali|pic kurusu|bir pic|pic misin|seni pic|lan pic|pic lan|got lalesi|got herif|anani sik|ananin am|anasini sik|bacini sik|ananin amina|am biti|yarak kafali|amina koy|amina koyim|amina koyayim|amina koydugum|amina kodum|amina kodumun|amina sokayim|amini sikeyim|am sik got|veledi zina',
    ham: [/^sik(i|e|er|im|in|ik|is|iş|erler|eri[mz]|ey|eyim|ece[mkğ]|ice[mzk]|iyim|imde|iyor|iyo|m[ei]|mek|sin|sok|ko|ler|leri)?$/, /^sik(iş|iyo|ti[gğmnkr]|tir|tim|il[dmi]|ece[gğ]|imin|imde|erek|en[ezl])/, /^göt(ü|ün|üm|ler|lek|ten|e|üne|ünü|ünden|üme|ümü|lü|süz|oş|oğlanı|veren)?$/, /^piç(i|in|e|ler|leri|lik|sin|siniz)?$/, /^oç(ları|lar|lari)?$/, /^am(ına|ını|ının|ında|ındaki|ınıza|ınızı)$/, /^am(ına|ini|ını)(k|s[io]k|sok)/, /^pu[sş]t(u|un|lar|larin|ların|luk)?$/, /^ta(ş|ss|şş)a[kğ]/, /^(godoş|dümbük|ibnelik)$/],
  },
  en: {
    ic: 'fuck fvck phuck fcking motherfck shit bitch biatch cunt nigg faggot dickhead cocksuck asshole asshat pussy whore slut skank porn penis vagina clitoris dildo hitler bastard jizz retarded fucktard libtard dumbass jackass blowjob handjob cumshot prostitut pedophil paedophil hentai masturb ejacul orgasm wetback heilhitler siegheil',
    tek: 'nigger niggers nigga niggas fck fuk fuks fuker fuking fukin fukyou fuq sht shyt dick dicks cock cocks cum sex fag fags rape raped raping rapist anal anus ass arse tits titties titty boob boobs boobies twat twats wank wanker wankers wanking nazi nazis cunts clit horny hooker tranny gook spic paki pedo pedos nudes nude kys milf thot nigga niga nigas',
    obek: 'kill yourself|kill urself|kill your self|go die|suck my|suck a dick|you retard|ur retard|son of a b|jerk off|eat my ass',
  },
  de: {
    ic: 'hurensohn hurens hurenkind fotze arschloch arschgesicht arschgeige arschkriech wichser wixer wixxer schlampe nutte scheiss scheisse scheise sheisse kanake schwuchtel missgeburt misgeburt ficken ficker gefickt verfick fickdich verpiss judensau schlitzaug drecksau pissnelke pimmel schwanzlutsch untermensch',
    tek: 'arsch pisser hure huren fick ficks fickt fikken fiken spast spasti spasten muschi titten neger wichs wichse wichsen bumsen moese hurre spacko',
    obek: 'fick dich|leck mich|halt die fresse|halt deine fresse|lutsch mein|lutsch meinen|geh sterben|bring dich um|sohn einer h',
    ham: [/^möse$/],
  },
  es: {
    ic: 'mierda cabron pendej jodete jodid jodeos chingad chingar chingue chingon maricon gilipoll hijoput hijoeput hijueput jueputa hijodeput malparid follada follador follate follando mamaguev mamahuev mamagueb conchatum conchetum conchasum concheum culiad culiao chupamel chupapoll puteria putisim comemierd soplapoll tocapelot lameculo zorron',
    tek: 'joder jodan puta puto putas putos putita putitas puton putazo hdp marica maricas polla pollas zorra zorras culo culos follar huevon weon webon qliao ctm carechimba gonorrea pelotudo pelotuda pelotudos subnormal mongolo mongolico sidoso sudaca negrata pajero pajera pajearse chupala mamada mamadas ojete cagon',
    obek: 'hijo de puta|hija de puta|hijo de perra|hija de perra|hijos de puta|me cago en|vete a la m|concha de tu|concha tu madre|retrasado mental|puta madre|de mierda|chupa mi|eres un cornudo|come mierda|matate',
    ham: [/^coñ(o|os|azo)$/],
  },
  // es-MX: Meksika sözleri; öbür İspanyolca da aynen geçerli
  'es-MX': {
    ic: 'chingatumadre chingas chinguen chingadera pinchepu putamadre verguiz huevonaz jotit panochon',
    tek: 'chinga chingo chingon chingona culera culero culeros culeras joto jotos mayate mayates vergas vergudo vergota vrga alv ptm pndjo pndja pdjo chngda chngar ojetes putarraco mamaverga piruja pirujas',
    obek: 'a la verga|ala verga|la verga|vale verga|valiste verga|valer verga|mi verga|tu verga|pura verga|que verga|me la pelas|pinche puto|pinche puta|pinche joto|chinga tu|chinga a tu|vete a la verga|pinche pendejo|tu puta|tu pinche madre|hijo de la chingada',
    ham: [/^puñet(a|as|ero|ón)$/],
  },
  fr: {
    ic: 'merde putain salope salopard connard connasse conard conasse encule batard couille enfoire emmerd branleu branlet niquetam nictam tarlouz tantouz bougnoul poufiass pouffiass petasse grognasse trouduc filsdepute fildepute suceuse',
    tek: 'niquer nique niques niquez niker ntm fdp pd pds pute putes salop salops tapette gouine youpin bicot foutre branler branle chier violeur mongolien ptn ptain tepu cul',
    obek: 'fils de pute|fils de p|fils de chien|ta gueule|vos gueules|ta race|trou du cul|gros con|sale con|petit con|quel con|pauvre con|bande de cons|grosse conne|sale conne|ma bite|ta bite|sa bite|la bite|grosse bite|suce ma|suce moi|sucer ma|nik ta|nike ta|sale arabe|sale juif|sale noir|va crever|sale chien',
    ham: [/^p[ée]d[ée]s?$(?<=é.*)/, /^nègres?$/],
  },
  'pt-BR': {
    ic: 'caralh karalh buceta boceta cuzao cuzinho arrombad piroca piroka vagabunda merda fodase fodasse fodid fodeu fudeu fuder fudid foder viadinh viadag baitola boiola desgracad filhodaput filhadaput punhet xoxota xereca mongoloide estupr putaria cornao pauzudo',
    tek: 'puta puto putas foda porra viado viados krl crlh pqp vsf vsfd vtnc tmnc fdp bosta babaca otario otaria siririca quenga retardado retardada bct escroto escrota sapatao puteiro bucetuda',
    obek: 'foda se|filho da puta|filha da puta|filho da mae|filho de puta|tomar no cu|toma no cu|vai tomar no|no cu|teu cu|seu cu|meu cu|seu corno|seu cornudo|corno manso|seu macaco|chupa meu|chupa minha|chupa aqui|vai se ferrar|sua vaca|sua cadela|seu lixo',
  },
  hi: {
    ic: 'चूतिया चुतिया चूतिय चुतिय चूत चुत चोद मादरच मदरच बहनच बहेनच भैनच बेनच भेनच भेंच भैंच भोसड भोंसड गांडू गंडू लौड़ लौड लोड़ा लोड़े लवड़ लवडा लवडे हरामी हरामख हरामज कुत्ती कुतिया चुदा चुदव चुदे छिनाल छिनाळ भड़व भड़ुआ हिजड़ बलात्कार चूची चूचि झांट झाट रंडीबाज chutiy chutia chootiy chutya bhenchod behenchod bhnchod benchod bhanchod bahanchod bhencho behencho bahencho madarchod maderchod madarchot madharchod madarcho motherchod bhosd bhosad bhonsd gaandu haramkhor haramzad haramjad chudai chudwa chhinal bhadwa bhadwe bhadva bhadve gandfat gaandmar gandmar randibaaz',
    tek: 'लंड रंडी रंडियां रंडवा गांड कमीना कमीने कमीनी वेश्या सेक्स चमार भंगी नामर्द harami haramis gandu randi raand rundi gaand lund laude lauda lavda lavde lawda lawde lodu bsdk bhsdk bkl tmkc mkc bhosri choot chod chodu chodna jhant jhaant jhatu jhaatu hijda hijde chinal',
    obek: 'मां की चूत|तेरी मां की|तेरी मा की|कुत्ते कमीने|कुत्ते के पिल्ले|सुअर की औलाद|सूअर की औलाद|सुअर के बच्चे|मर जा साले|mc bc|bc mc|teri maa ki|teri ma ki|maa ki chut|ma ki chut|maa chod|ma chod|kutte kamine|kutte saale|kutte ke pille|saale kutte|sale kutte|saale kamine|sale kamine|suar ki aulad|suar ke bacche|gand mara|gand mein|gand me|gand maar|kutiya saali|chup chutiye',
  },
  it: {
    ic: 'cazzo cazzi cazzat cazzon incazz cazzut kazzo vaffancul fancul stronz puttan minchia minchion coglion coglioni ricchion culatton merda zoccola mignott baldracc bagasci porcodio diocane dioporco porcamadonna diomerda sborra pompinar leccacul inculat inculars rottinculo mortacci mongoloide stupro stupra succhiacaz figliodiput',
    tek: 'troia troie figa fighe frocio froci frocetto bastardo bastarda bastardi culo culi vaffa pompino pompini scopami scopata terrone terroni handicappato handicappata negraccio ritardato ritardata sesso zoccole',
    obek: 'porco dio|dio cane|dio porco|dio merda|dio bastardo|porca madonna|madonna puttana|madonna troia|figlio di puttana|figlio di troia|figlia di troia|testa di cazzo|rotto in culo|in culo|pezzo di merda|sei un cornuto|brutto cornuto|succhiami|muori male|sporco ebreo|sporco negro',
  },
  // Tayca boşluksuz yazılır: harf dizisinin içinde aranır, masum uzantılar (?!…) ile ayrılır (หี / หีบ = sandık, เหี้ย / เหี้ยม = zalim, เชี่ย / เชี่ยว = usta)
  th: {
    ham: ['ควย', 'ค[-_.*]*ว[-_.*]*ย(?!า)', 'เหี้ย(?!ม(?!า|ึ))', 'เหี่ย(?!ว)', '(?:ไอ้|ไอ|อี)เหีย', 'เชี่ย(?!ว)', 'เชี้ย', 'เฮี้ย(?!น)', 'สัส(?!ดี)', '(?<!จ)สัด(?!ส่วน|ส์|ทัด|จอง|ดี)', 'เย็ด', 'เย้ด', 'เยดแม่', 'เยดเข้', '(?<!เ)หี(?![่-๋บดน])', 'แตด', 'ดอกทอง(?!คำ|กวาว|อุไร|หลาง|พันชั่ง)', 'อีดอก(?!ไม้|เตอร์)', 'ส้นตีน', 'ส้นตรีน', 'สันตีน', 'หน้าตีน', 'ฉิบหาย', 'ชิบหาย', 'ชิบห่าย', 'ระยำ', 'สารเลว', 'จัญไร', 'อัปรีย์', 'ปัญญาอ่อน', 'ปัญญานิ่ม', 'ตอแหล(?!ม)', 'เงี่ยน', 'จิ๋ม', 'กระหรี่(?!ป)', 'โสเภณี', 'ข่มขืน', 'หนังโป๊', 'คลิปโป๊', 'เซ็ก[สซ]์', '(?:อี|มึง|ไป)ขายตัว(?!ละ)', 'พ่อ(?:มึง|ง)ตาย', 'พ่อมึง', 'แม่มึง', 'โคตรพ่อ', 'โคตรแม่', 'แม่งเอ[๊้]?ย', 'ตายห่า', 'ห่าราก', 'ห่าเหว', 'ไปตายซะ', 'ไปตายไป', 'เสือก(?=$|\\s|จัง|มาก|เรื่อง|กู)', 'หน้าส้น', 'หัวควย', 'ช่างแม่ง', 'ร่านควย', 'อมนกเขา', 'ชักว่าว', 'น้ำแตกใน',
      '(?:ไอ้|ไอ่|ไอ|อ้าย|อี)(?:สัตว์(?!ประหลาด|ป่า|เลี้ยง|ทะเล|น้ำ)|ควาย|เวร|ชั่ว|เลว|โง่|ห่า(?!ง|น)|หน้าโง่|หน้าหมา(?!ป่า)|ลูกหมา|หมา(?!ป่า)|บัดซบ|กะหรี่|แรด|ร่าน|ตุ๊ด|ชาติหมา|ตอ(?=แหล)|สถุน|ถ่อย|กาก)', 'โง่เป็นควาย', 'โง่เหมือนควาย', 'ลูกกะหรี่', 'เป็นกะหรี่', 'ลูกอีตัว', 'ชาติหมา', 'ชาติชั่ว', 'หน้าหมา(?!ป่า)', 'อีตัว(?=$|ชั่ว|ดี)'],
    tek: 'khuay kuay kuy yedmae yedmaa yetmae aihia aihere aisat aisus eedok edok sontin sonteen hiahia',
    obek: 'yed mae|yet mae|ai hia|ai hea|ai here|ai sat|ai sus|i dok|ee dok|ai kwai|son teen|por mung|mae mung',
  },
  // Arapça: hareke, uzatma çizgisi ve harf biçimleri önce sadeleşir (أإآ→ا ى→ي ة→ه). ic: her yerde; kok: önek/sonekle; tek: yalnız kendisi (kısa kökler başka kelimede masum geçer: كسر, زبون, دخول)
  ar: {
    ic: 'شرموط شرموت شراميط شراميت شرمط قحبه قحاب قحبا كحبه منيوك منايك متناك كسمك كسامك كساختك كسختك كسعرض كسخت ديوث مخنث مخانيث طيزك طيزها طيزه هتلر اغتصاب اغتصب sharmot sharmut sharmout sharmoot sharamit sharameet aarmota kosomak kosommak kosomk kosomek kossomak kosekhtak kosokhtak koskhtak khawal metnak metnaka mtnaka manyok manyouk nikomak nikommak qahba kahba gahba',
    kok: 'عاهر عواهر عهر طيز طياز معرص تعريص ديوس لوطي لواط قواد خنيث زنجي زاني اباحي سكس منيك نياك',
    tek: 'كس كسك كسها كسم كسمه كسمكم كسمين كسي زب زبك زبي زبه زبري ازبار نيك انيك انيكك ينيك ينيكك تنيك نيكه نيكني ناكك اتناك يتناك بنيكك هنيكك عرص خول خولات خرا خراء خره خري جلق اجلق تجلق سيكس سكسي بورن ksomk ksmk ksomak nikmk kosmk nikmok zebi zebbi teezak tizak khara sharmta',
    obek: 'كس ام|كس امك|كس امكم|كس امه|كس اختك|كس اخت|كس عرضك|كس ابوك|ابن الكلب|ابن كلب|بن كلب|بن الكلب|ولد الكلب|ولاد الكلب|اولاد الكلب|ولاد كلب|بنت الكلب|يا كلب|يا كلاب|ابن الحرام|ابن حرام|ولد حرام|ولد الحرام|بنت الحرام|اولاد الحرام|ولاد الحرام|ابن الزنا|ابن زنا|ابن زانيه|ابن الزانيه|ابن المتناكه|ابن اللبوه|بنت اللبوه|يا لبوه|يا حمار|يا حيوان|يا خنزير|يا واطي|يا حقير|يا وسخ|يا زباله|يا شاذ|ايري فيك|ايري بيك|ايري بك|ايري بامك|كل خرا|كل زق|كل تبن|كول خرا|روح انتحر|يلعن ابو|يلعن ابوك|يلعن امك|يلعن دينك|يلعن دين|يلعن شرفك|يلعن اهلك|يلعن ربك|ينعل ابوك|ينعل دينك|ينعل امك|العن ابوك|لعنه الله عليك|مص زبي|مصي زبي|kos omak|kos omk|kos ommak|kos emak|kos okhtak|kos ekhtak|nik omak|nik ommak|nik omk|nik mok|ayre fik|ayri fik|ayri feek|ayre feek|ibn el kalb|ibn kalb|ebn kalb|ebn el kalb|ibn sharmouta|ya kalb|yelaan abook|yilean abook|kol khara',
  },
  // Filipince: Tagalog + yaygın Bisaya, İngilizce karışık yazımlar ve sohbet kısaltmaları
  fil: {
    ic: 'putangin putang potangin putragis tangina tanginam tangena tangnam kingina pukingin pukinang punyeta punyemas punyetera tarantad kantot kantut hindot pokpok jakol pakshet pakshit paksyet pakyu pakyou pakingshet fakyu fakyou kagaguhan kagagohan malibog kalibugan inutangina gagong ulolin amputang bullshet chumupa sirauloka',
    tek: 'tangna taena tngina tngna ptngina ptgna pnyeta pakyo gago gagu ulol ulul olol ulolka gagoka bobong puki pekpek kepyas burat buratin tamod iyot iyutan libog jabol kupal gunggong ungas tukmol amputa ampota amputek ampotek shet sht potaena putcha puchang yawa yawaa pisteng bilat ogag siraulo inamoka kups tite burikat demonyoka gagokaba letse lintik bwakanangina bwakanginang bwakanamo bwakananginang chupain',
    obek: 'putang ina|puta ka|tang ina|tang ina mo|tangina mo|pota ka|pak yu|pak you|pak u|fak yu|fak u|ang bobo|bobo mo|bobo ka|bobo kayo|bobo nyo|bobo niyo|mga bobo|bobo talaga|bobo naman|bobo amp|tanga ka|tanga mo|ang tanga|mga tanga|tanga nyo|tanga niyo|tanga kayo|tanga naman|tanga talaga|bobo tanga|ang gaga|gaga ka|gaga mo|hayop ka|hayup ka|animal ka|demonyo ka|hudas ka|titi mo|titi ko|tite mo|burat mo|bayag mo|puke mo|puke ng ina|puke ng inamo|sira ulo ka|sira ulo mo|may sira sa ulo|walang hiya ka|walanghiya ka|mamatay ka na|mamatay kana|magpakamatay ka|bwakanang ina|pisti ka|piste ka|pisting yawa|pesteng yawa|peste ka|chupa mo|lamon tite|gago ka|ina mo gago',
  },
  // Oyun bu dillerde açılmıyor ama eski listede vardı (Rusça, Japonca, Korece, Endonezce)
  oteki: {
    ic: 'хуй хуе хуя пизд ебал ебан ебат еблан ебл мудак мудил пидор пидар гандон шлюх залуп дерьм говн blyat blyad pizd pidor nahui nahuy ちんこ チンコ ちんぽ チンポ まんこ マンコ くそ クソ しね 死ね 殺す ころす きちがい キチガイ うんこ ウンコ セックス ファック やりまん ヤリマン 씨발 시발 ㅅㅂ ㅆㅂ 병신 ㅂㅅ 좆 개새끼 지랄 존나 섹스 보지 자지 니미 엿먹 씹 bangsat jancok jancuk pelacur',
    tek: 'бля блять блядь сука суки манда хер suka xyu xyi anjing kontol memek ngentot ngewe bajingan goblok tolol pepek lonte titit perek babi',
  },
};
// İçinde yasak harf dizisi geçen masum sözler: önce yazıdan çıkarılır, kalan denetlenir ("fuck" + masum söz yine yakalanır)
const MASUM = [
  // kelime parçaları
  /[aiou]shit[aeo]|shii?take|(?<!\p{L})(?:har|dar|van|rak|dik|parik|lak|ak|ni|a)shit|matsushit|scunthorpe|snigger|niggl|niggard|traffick|cockpit|cocktail|pussycat|boobytrap|penistone/gu,
  /(?:siri|som|jira|supa|sopa|am|natta|wara|chutima|thida|naree?)porn|porn(?:thip|tip|chai|pim|sak|ic\b|iche?t)/g,
  /salopette|stronzio|spornt?|ibnel|прочод|страху|психу|хлеба|колеба|греба|требл|гребл|требл|употребл|प्रचोद|अछूत|अच्युत/g,
  // söz öbekleri
  /(?<!\p{L})(?:moby dick|(?:zu|sehr|so|ganz|echt|ziemlich|richtig|ist|bin|nicht) dick|dick und|durch dick|(?:das|ein|pik|trumpf|kein) ass|niki lauda|(?:magna |summa )?cum laude|(?:cavallo|guerra|elena|citta|mura|assedio|caduta) di troia|culs?[ -]de[ -]sac|kirk harami\p{L}*|harami(?:ler|lerin|leri|lere|dere|dir)|same sex)(?!\p{L})/gu,
];
// ---- sadeleştirme ----
const DAMGA = /[\u0300-\u036f]/g, HOMO = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', к: 'k', м: 'm', т: 't', в: 'b', н: 'h', ѕ: 's', ј: 'j', α: 'a', ο: 'o', ε: 'e', ι: 'i', υ: 'u', κ: 'k', ν: 'v', τ: 't' };
const LEET = { 0: 'o', '@': 'a', 4: 'a', $: 's', 5: 's', '!': 'i', 1: 'i', '|': 'i', 3: 'e', 7: 't', '€': 'e' };
const duz = (s) => s.replace(/ı/g, 'i').replace(/ß/g, 'ss').normalize('NFD').replace(DAMGA, '');
// geniş harf, daire içi harf, sunum biçimleri tekleşir; görünmez karakter silinir
const temel = (s) => String(s ?? '').slice(0, 2000).normalize('NFKC').replace(/\p{Cf}/gu, '');
const kucuk = (s) => s.toLocaleLowerCase('tr').normalize('NFC');
const homo = (s) => s.replace(/[\p{L}\p{M}]+/gu, (k) => (/[a-z]/.test(k) && /[\u0370-\u04ff]/.test(k) ? [...k].map((c) => HOMO[c] || c).join('') : k));
const hintce = (s) => s.replace(/ँ/g, 'ं').replace(/ण्ड/g, 'ंड').replace(/न्ड/g, 'ंड');
const arap = (s) => s.replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/[ىیئ]/g, 'ي').replace(/ؤ/g, 'و').replace(/ة/g, 'ه').replace(/[کگ]/g, 'ك').replace(/ڤ/g, 'ف').replace(/چ/g, 'ج').replace(/پ/g, 'ب');
const tay = (s) => s.replace(/[๐-๙]/g, '').replace(/เเ/g, 'แ').replace(/ํา/g, 'ำ').replace(/([\u0e31\u0e34-\u0e3a\u0e47-\u0e4e])\1+/g, '$1').replace(/([\u0e01-\u0e2e])\1{2,}/g, '$1');
const sade = (s) => arap(hintce(duz(s)));
// ---- listeler (bir kez kurulur) ----
const kac = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), bol = (s) => (s || '').split(/\s+/).filter(Boolean), obol = (s) => (s || '').split('|').filter(Boolean), L = Object.values(DIL);
const say = (l) => [...new Set(l.map((x) => sade(kucuk(temel(x)))))];
const IC = say(L.flatMap((d) => bol(d.ic))), TEK = say(L.flatMap((d) => bol(d.tek))), KOK = say(L.flatMap((d) => bol(d.kok)));
const R_IC = new RegExp(IC.map(kac).join('|'), 'u'), S_TEK = new Set(TEK), R_OBEK = new RegExp(' (?:' + say(L.flatMap((d) => obol(d.obek))).map(kac).join('|') + ') ', 'u');
const R_KOK = new RegExp('^(?:يا|[وف]?(?:ال|بال|كال|لل)|[وفب])?(?:' + KOK.map(kac).join('|') + ')(?:ه|ات|ين|ون|ي|يه|ك|كم|ها|هم|تك|تي|ته|نا)?$', 'u');
const HAM = L.filter((d) => d !== DIL.th).flatMap((d) => d.ham || []), R_TH = new RegExp(DIL.th.ham.map((x) => tay(temel(x))).join('|'), 'u');
// "or ospu", "fu ck" gibi ikiye bölünmüş yazımlar yalnız bu sözlerde aranır ("push it", "bit chaotic" takılmasın)
const BOLUK = 'orospu siktir yarrak amcik fuck nigga nigger cunt asshole hurensohn fotze arschloch wichser schlampe mierda cabron pendejo maricon chinga encule connard salope caralho buceta piroca viado cazzo stronzo vaffanculo puttana coglione putangina tangina kantot tarantado pakyu chutiya madarchod bhenchod behenchod bhosdike شرموطه قحبه منيوك متناك मादरचोद बहनचोद चूतिया भोसडी'.split(' ').map((x) => sade(kucuk(temel(x))));
// harf uzatma: "fuuuck", "amkkk", "كسسس"
const kisalt = (k) => [k, k.replace(/(.)\1{2,}/gu, '$1'), k.replace(/(.)\1+/gu, '$1')];
// tam kelimede çift harf korunur: "rapping" ≠ "raping", "sikke" ≠ "sike"
const kisaltTek = (k) => { const x = k.replace(/(.)\1{2,}/gu, '$1'); return [k, x, x.replace(/([aeiouy])\1$/u, '$1')]; };
const R_M = /[^\p{L}\p{M}]+/u;
const kelime = (k) => kisalt(k).some((x) => R_IC.test(x)) || kisaltTek(k).some((x) => S_TEK.has(x) || S_TEK.has(x.replace(/^ال/, '')) || R_KOK.test(x));
const hamKelime = (h) => kisaltTek(h).some((x) => HAM.some((r) => r.test(x)));
// "f*ck", "or*spu": yıldız bir harfin yerini tutar, en az 3 harf açık olmalı
const yildiz = (k) => { const a = k.replace(/[^\p{L}*]/gu, ''); if (!/^\p{L}+\*{1,2}\p{L}[\p{L}*]*$/u.test(a) || a.replace(/\*/g, '').length < 3) return /^(?:f\*+k?|s\*+t|sh\*t|b\*+h|c\*nt|s\*k|p\*ç)$/u.test(a); const r = new RegExp('^' + a.replace(/\*/g, '\\p{L}') + '$', 'u'); return IC.some((w) => w.length > 3 && r.test(w)) || TEK.some((w) => w.length > 3 && r.test(w)); };
function latin(m) {
  const masum = (x) => MASUM.reduce((a, r) => a.replace(r, ' · '), x);
  const n = masum(sade(m)), N = n.split(R_M).filter(Boolean), H = m.split(R_M).filter(Boolean);
  if (N.some(kelime) || H.some(hamKelime)) return true;
  const d = ' ' + N.join(' ') + ' '; if (R_OBEK.test(d) || R_OBEK.test(d.replace(/(\p{L})\1{2,}/gu, '$1'))) return true;
  // noktalı, tireli yazım: "s.i.k.t.i.r", "f-u-c-k" (boşluğa kadar tek parça say). İki uzun kelimenin arasındaki işaret birleştirilmez
  for (const p of n.split(/\s+/)) { const q = p.split(R_M).filter(Boolean); if (q.length > 1 && (q.some((x) => [...x].length < 3)) && q.length > 2 && kelime(q.join(''))) return true; }
  // tek tek harfler: "s i k t i r"; aynı sırada en az üç harf
  let dizi = ''; for (const k of [...N, '··']) { if ([...k.replace(/\p{M}/gu, '')].length < 2) dizi += k; else { if ([...dizi].length > 2 && (kelime(dizi) || BOLUK.some((w) => dizi.includes(w)))) return true; dizi = ''; } }
  for (let i = 1; i < N.length; i++) { const a = N[i - 1], b = a + N[i]; if (BOLUK.some((w) => w.length > a.length && b.startsWith(w))) return true; }
  return false;
}
export function kotuAd(s) {
  // küçük harfle yazılmış "sıktır-" (sıkmak) masum; "SIKTIR" ve "siktir" değil
  const t = homo(temel(s).replace(/(?<!\p{L})sıktır\p{L}*/gu, ' ')); if (!t.trim()) return false;
  if (/[\u0e00-\u0e7f]/.test(t)) { const a = tay(t); if (a.split(/\s+/).some((x) => R_TH.test(x)) || R_TH.test(a.replace(/[^\u0e00-\u0e7f]+/g, ''))) return true; }
  if (/(?<!\p{L})KKK(?!\p{L})/u.test(t) || /(?<![\p{L}\p{N}])(?:a7a|5awal|3ars|m3ars|ma3ars|4armo[ou]?ta|[92]a7ba|ga7ba|ni[ck]omok|n[i1!]99(?:a|er)s?)(?![\p{L}\p{N}])/iu.test(t)) return true;   // KKK büyük harf; küçük "kkk" Brezilya'da gülme
  const k = kucuk(t); if (k.includes('*') && k.split(/\s+/).some((x) => yildiz(duz(x)))) return true;
  // iki okuma: işaretler ve rakamlar ayraç ("puta1!") ya da harf yerine ("s1kt1r", "@ss")
  if (latin(k.replace(/[’'`´ʼ]/g, ''))) return true;
  const l = k.replace(/(?<![\p{L}@$!|€\d])\d+(?![\p{L}@$!|€\d])/gu, ' ').replace(/[0@4$5!1|37€]/g, (c, i, x) => (/[!|]/.test(c) && !/\p{L}/u.test(x[i + 1] || '') ? ' ' : LEET[c]));
  return l !== k && latin(l.replace(/[’'`´ʼ]/g, ''));
}
