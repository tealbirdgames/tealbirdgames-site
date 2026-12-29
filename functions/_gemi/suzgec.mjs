// Ad süzgeci: Vapura sunucusundaki listenin aynısı (functions/api/[[path]].js). Orası değişirse buraya da al.
/* Takma ad küfür süzgeci (12 dil). Oyun (index.html) ve sunucu (functions/api) aynı listeyi kullanır.
   S: harf dizisinin herhangi bir yerinde geçerse yasak. W: yalnız tek başına kelime olarak geçerse yasak (kısa / başka kelimenin içinde masum geçen kökler). */
const NB_S=['orospu','orspu','siktir','sikerim','sikeyim','sikis','sikik','siktig','yarrak','dalyarak','amcik','aminako','aminakoy','aminasok','gotveren','gotunu','pezevenk','kahpe','ibne','pust','kaltak','surtuk','yavsak','gavat','ananisik','anasinisik','bacinisik','sikimin',
 'fuck','fuk','shit','bitch','cunt','nigg','faggot','dickhead','cocksuck','asshole','pussy','whore','slut','motherf','porn','penis','vagina','hitler','retard','bastard','wank','twat','jizz','boob','dildo',
 'hurensohn','fotze','arschloch','wichser','schlampe','nutte','scheiss','kanake','schwuchtel','missgeburt','ficken','ficker',
 'merde','putain','salope','connard','connasse','encule','batard','couille','enfoire','niquer','ntm',
 'mierda','cabron','pendejo','joder','culero','chinga','maricon','gilipollas','hijoputa','hijodeputa','malparido',
 'caralho','buceta','cuzao','arrombado','piroca','vagabunda','merda','fodase','foder',
 'cazzo','vaffanculo','fanculo','stronzo','puttana','minchia','coglion','frocio',
 'хуй','хуе','хуя','пизд','ебал','ебан','ебат','еблан','ебл','бля','мудак','мудил','пидор','пидар','гандон','шлюх','залуп','дерьм','говн','blyat','blyad','pizd','pidor','ebat','nahui','nahuy',
 'ちんこ','チンコ','ちんぽ','チンポ','まんこ','マンコ','くそ','クソ','しね','死ね','殺す','ころす','きちがい','キチガイ','うんこ','ウンコ','セックス','ファック','やりまん','ヤリマン',
 '씨발','시발','ㅅㅂ','ㅆㅂ','병신','ㅂㅅ','좆','개새끼','지랄','존나','섹스','보지','자지','니미','엿먹','씹',
 'चूतिया','चुतिया','भेनचोद','बहनचोद','मादरचोद','भोसड','लौड़','लोड़','लौडा','रंडी','गांडू','हरामी','कुत्ती','chutiya','chutia','bhenchod','behenchod','madarchod','bhosd','lauda','randi','gandu','harami',
 'anjing','bangsat','kontol','memek','ngentot','ngewe','bajingan','goblok','tolol','pepek','jancok','jancuk','lonte','pelacur','titit'];
const NB_W=['am','amk','aq','oc','pic','sik','yarak','amina','mk',
 'dick','cock','cum','sex','fag','rape','anal','ass','tits','nazi','nazis','kkk','cunts',
 'hure','fick','pute','bite','nique','pd',
 'puta','puto','putas','hdp','verga','marica','cono','polla','zorra','porra','viado','foda','fdp','troia','figa','bastardo',
 'сука','суки','манда','хер','suka','huy','hui','xyu','xyi',
 'mc','bc','lund','perek','asu','babi'];
function nbNorm(s){return String(s||'').replace(/(^|\s)[\d\s]+(?=\s|$)/g,' ').toLocaleLowerCase('tr').replace(/ı/g,'i').normalize('NFD').replace(/[̀-ͯ]/g,'')
  .replace(/[0@4$5!1|371]/g,c=>({'0':'o','@':'a','4':'a','$':'s','5':'s','!':'i','1':'i','|':'i','3':'e','7':'t'}[c]));}
const NB_SN=NB_S.map(nbNorm),NB_WN=new Set(NB_W.map(nbNorm));
function nickBad(s){const n=nbNorm(s),flat=n.replace(/[^\p{L}\p{M}]/gu,''),dd=flat.replace(/(.)\1+/gu,'$1');
  if(NB_SN.some(w=>flat.includes(w)||dd.includes(w)))return true;
  return n.split(/[^\p{L}\p{M}]+/u).some(t=>t&&(NB_WN.has(t)||NB_WN.has(t.replace(/(.)\1+/gu,'$1'))));}
const BAD = /(^|[^a-zçğıöşü])(amk|aq(?![a-z])|orospu|oç|piç|sik|yarra|göt|amcık|amcik|ibne|kahpe|pezevenk)|fuck|shit|bitch|cunt|nigg|faggot|porn|hitler|nazi/i;
export const kotuAd = (s) => BAD.test(s) || nickBad(s);
