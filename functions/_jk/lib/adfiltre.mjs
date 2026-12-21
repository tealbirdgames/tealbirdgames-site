// AD FİLTRESİ (ks-hirs-1, 18.12.2026, Onur: "+18 hiçbir dilde yazamasın"). Sunucu (lib/cekirdek.mjs adSuzgec) ve oyun (profil.js uygunsuz) AYNI gövdeyi kullanır.
// KELIME: yalnız tam kelime (Harshit, Nazife, Siriporn, Canal, Hancock gibi gerçek adlar geçsin). PARCA: adın içinde nerede olursa olsun. DIGER: Latin dışı yazılar (parça), DIGERK: Latin dışı tam kelime.
// Aşılamayan kılıklar: aksan (fúck), rakam (f0ck, 5ik), tekrar (siiik), aralık / nokta (s.i.k), Kiril benzer harf (fuсk).
/*ADF-BAS*/
var ADF = (function () {
  var KELIME = ("amk aq amq amq oc sik got pic pust bok meme sakso gavat kaltak ciplak pkk gotun gotu gotten yarram tasak zenci " +
    "shit shits shitty cunt cunts dick dicks cock cocks tit tits boob boobs cum cums fag fags fuk fuker fck fcuk fuq ass asses arse anal anus sex sexs sexx seks nude nudes rape raped raper rapist milf pedo twat nazi nazis kkk xxx xx porn porns slut sluts hoe hoes jizz wank pussi horny sperm retard " +
    "puta puto putas putos puton verga polla pollas culo culos teta tetas pene penes pinche chinga cu cuzao porra foda fode fodase pica xota viado merda merdas bosta corno " +
    "pute putes merde bite bites chatte nique niquer ntm fdp couille couilles " +
    "arsch fick ficks hure huren muschi nutte nutten spast titten " +
    "chut choot gand gaand lund land1 lauda lavda lawda loda lodu randi rand1 chod chodu jhant jhantu bsdk mkc bkl gandu gaandu harami hijra " +
    "cazzo figa troia puttana puttane putana dupa cipa chuj huj blyat blyad suka cyka pula muie fasz geci kuk fitta hoer anjing memek kontol bokep puki burat tite gago puku modda lanja malaka malakas pizda").split(" ");
  var PARCA = ("orospu oruspu orosbu yarrak yarak dalyarak siktir siktim siktin siktik siktig sikik sikim sikis sikicem sikici sikey sikerim sikerler sikmis sikme sikilmis amcik amcig aminakoy aminako aminakod aminasok ananisik ananinam gotveren gotunu gotlek gotos ibne pezeven pezeveng kahpe surtuk fahise serefsiz tecavuz porno vajina masturb erotik seksi seks31 otuzbirci " +
    "fuck bullshit shithead shitface bitch biatch asshole arsehole dickhead cocksuck pussy penis vagina whore blowjob handjob cumshot orgasm dildo hentai pornhub xvideos xnxx xhamster onlyfans pedophil pedofil nigger nigga niger1 faggot motherfuck bastard wanker sexy sexo erotic titties hitler " +
    "mierda cabron pendejo gilipoll chingad chingar maricon follar hijueput hijodeput malparid gonorrea culiao putona " +
    "caralho buceta boceta arrombad piroca punheta xoxota putaria vagabund fodase filhodaput vadia1 " +
    "putain salope connard conasse encul branleur foutre batard1 " +
    "scheis arschloch fotze ficken ficker hurensohn schlampe wichser schwuchtel missgeburt " +
    "chutiya chutiye chutia chootiya madarchod madarchot maderchod behenchod bhenchod bhencod bhosdi bhosdk bhosda bhosad randwa chudai haramzad lundura landchus " +
    "vafancul stronz minchia coglion kurwa kurva skurw pierdol jebany jebac spierdal ngentot ngentod bangsat jancok kntl putangin tangina kantot jakol pokpok klootzak neuken kanker thevidiya pundai perkele vittu pizdec pidoras pidaras mudak zalupa ebat1 ebany").split(" ");
  var DIGER = ("хуй хуе хуё хуя хую пизд ебат ебан ебал ебуч ёбан ёбну заеб наеб выеб поеб уеб бляд блят мудак мудил пидор пидар гандон шлюх залуп дроч порно секс сучк минет " +
    "شرموط قحب كسم متناك منيوك طيز سكس بورن مادرچود بہنچود گانڈو رنڈی چوت جنده کیری " +
    "चूतिय चुतिय मादरचोद मादरचोत भेनचोद बहनचोद बेहनचोद भोसड भोसड़ गांडू गाण्डू रंडी रण्डी चुदाई चोदू झांट झाँट लौड़ा लौडा लवडा हरामजाद हरामी चोदने सेक्स " +
    "操你 操他 草泥马 傻逼 傻屄 傻b 鸡巴 雞巴 婊子 阴茎 阴道 色情 他妈 肏 屄 强奸 做爱 性交 ちんこ ちんぽ まんこ セックス おっぱい ちんちん レイプ 씨발 시발 씨팔 개새끼 병신 좆 보지 자지 섹스 지랄 야동 강간 " +
    "μαλακ γαμησ γαμω γαμιε πουτσ πουταν μουνι καριολ ควย เหี้ย เย็ด สัส เงี่ยน").split(" ");
  var DIGERK = "бля сука жопа манда еби كس زب نيك عرص کس کون لنڈ लंड लण्ड गांड गाण्ड चूत चोद".split(" ");
  var TR = { "ı": "i", "ß": "ss", "æ": "ae", "œ": "oe", "ø": "o", "đ": "d", "ð": "d", "ł": "l", "þ": "th" }, LEET = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "9": "g", "@": "a", "$": "s", "!": "i" };
  var BENZER = { "а": "a", "в": "b", "е": "e", "ё": "e", "к": "k", "м": "m", "н": "h", "о": "o", "р": "p", "с": "c", "т": "t", "у": "y", "х": "x", "і": "i", "ѕ": "s", "ј": "j", "α": "a", "ε": "e", "ι": "i", "κ": "k", "ο": "o", "ρ": "p", "τ": "t", "υ": "u", "ν": "v", "χ": "x" };
  var tekil = function (s) { return s.replace(/(.)\1+/g, "$1"); }, kume = function (l) { var o = {}; l.forEach(function (x) { if (!/\d$/.test(x)) o[x] = 1; }); return o; };
  var K = kume(KELIME), P = PARCA.filter(function (x) { return !/\d$/.test(x); }).map(tekil), D = DIGER.map(function (x) { return x.normalize("NFC"); }), DK = kume(DIGERK.map(function (x) { return x.normalize("NFC"); }));
  function latin(s, leet) { s = s.replace(/[ıßæœøđðłþ]/g, function (c) { return TR[c]; }).normalize("NFD").replace(/\p{M}+/gu, ""); return leet ? s.replace(/[01345789@$!]/g, function (c) { return LEET[c]; }) : s; }
  function bak(s) {
    var kel = s.split(/[^a-z]+/).filter(Boolean), i, t = "";
    for (i = 0; i <= kel.length; i++) {      // aralıklı tek harfler birleşir: "s i k", "f.u.c.k"
      if (i < kel.length && kel[i].length === 1) { t += kel[i]; continue; }
      if (t.length > 1 && (K[t] || K[tekil(t)])) return true; t = "";
      if (i < kel.length && (K[kel[i]] || (/(.)\1\1/.test(kel[i]) && K[tekil(kel[i])]) || (/(.)\1$/.test(kel[i]) && K[kel[i].replace(/(.)\1+$/, "$1")]))) return true;
    }
    var b = tekil(s.replace(/[^a-z]/g, "")); return P.some(function (y) { return b.indexOf(y) >= 0; });
  }
  return function (ad) {                                        // true = uygunsuz
    var s = String(ad).normalize("NFKC").replace(/İ/g, "i").toLowerCase().normalize("NFC"), bos = s.replace(/[\s_.\-]+/g, "");
    if (D.some(function (y) { return bos.indexOf(y) >= 0; }) || s.split(/[\s_.\-\d]+/).some(function (k) { return DK[k]; })) return true;
    if (/coñ[oa]/.test(s)) return true;
    var yunan = s.normalize("NFD").replace(/\p{M}+/gu, ""); if (yunan !== s && /[α-ω]/.test(yunan) && D.some(function (y) { return yunan.indexOf(y) >= 0; })) return true;
    var b = s.replace(/[а-яёіѕјα-ω]/g, function (c) { return BENZER[c] || c; }), karisik = /[a-z]/.test(s) ? b : s;      // Kiril / Yunan benzer harf yalnız Latin harfle KARIŞIK adda çevrilir
    return bak(latin(karisik, false)) || bak(latin(karisik, true));
  };
})();
/*ADF-SON*/
export const adUygunsuz = ADF;
