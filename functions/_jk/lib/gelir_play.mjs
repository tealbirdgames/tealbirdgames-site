const DAY=86400000;
const HOUR=3600000;
const MAX_ARCHIVE=12*1024*1024;
const MAX_CSV=24*1024*1024;
const OAUTH='https://oauth2.googleapis.com/token';
const STORAGE='https://storage.googleapis.com/storage/v1/b';
const VITALS='https://playdeveloperreporting.googleapis.com/v1beta1/apps';
const PACIFIC='America/Los_Angeles';
const text=new TextEncoder();
const BASE64URL=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const shortDate=(value,zone)=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(value);
const dateAdd=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const isDay=day=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day+'T00:00:00Z'))&&dateAdd(day,0)===day;
const month=day=>day.slice(0,7).replace('-','');
const beginMonth=day=>day.slice(0,7)+'-01';
export const PLAY_FIELDS=['PLAY_SERVIS_JSON','PLAY_RAPOR_KOVASI','PLAY_PAKET'];

export function playOptions(env){
  const bucket=String(env.PLAY_RAPOR_KOVASI??'').trim().replace(/^gs:\/\//,'').replace(/\/$/,'');
  const packageName=String(env.PLAY_PAKET??'').trim();
  if(!/^pubsite_prod_(rev_)?\d{1,30}$/.test(bucket)||!/^([A-Za-z][\w]*\.)+[A-Za-z][\w]*$/.test(packageName)||packageName.length>180)throw new Error('play-ayar');
  return {bucket,packageName};
}

async function request(fetcher,url,init={}){
  return fetcher(url,{...init,redirect:'manual',signal:AbortSignal.timeout(25000)});
}
const bearer=token=>({Authorization:`Bearer ${token}`});

export async function playToken(secret,fetcher,now,kapsam=''){
  const account=JSON.parse(secret);
  if(account?.type!=='service_account'||typeof account.private_key!=='string'||!/^\S+@\S+\.gserviceaccount\.com$/.test(account.client_email))throw new Error('play-servis');
  const pem=account.private_key.match(/^-----BEGIN PRIVATE KEY-----\s+([\sA-Za-z0-9+/=]+)-----END PRIVATE KEY-----\s*$/);
  if(!pem)throw new Error('play-anahtar');
  const key=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(pem[1]),c=>c.charCodeAt(0)),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
  const iat=Math.floor(now/1000);
  const scope=kapsam||'https://www.googleapis.com/auth/devstorage.read_only https://www.googleapis.com/auth/playdeveloperreporting';
  const claims={iss:account.client_email,scope,aud:OAUTH,iat,exp:iat+3600};
  const header={alg:'RS256',typ:'JWT'};
  if(/^[a-zA-Z0-9_-]{1,128}$/.test(account.private_key_id??''))header.kid=account.private_key_id;
  const unsigned=[header,claims].map(part=>BASE64URL(text.encode(JSON.stringify(part)))).join('.');
  const signature=new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,text.encode(unsigned)));
  const response=await request(fetcher,OAUTH,{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:unsigned+'.'+BASE64URL(signature)})});
  if(!response.ok)throw new Error('play-oauth');
  const body=await response.json();
  if(typeof body.access_token!=='string'||!/^[\w./~-]{1,4096}$/.test(body.access_token))throw new Error('play-oauth-sema');
  return body.access_token;
}

async function bounded(stream,max){
  if(!stream)throw new Error('play-bos-yanit');
  const reader=stream.getReader(), chunks=[];
  let total=0;
  try{
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      total+=value.length;
      if(total>max){await reader.cancel();throw new Error('play-dosya-boyutu');}
      chunks.push(value);
    }
    const result=new Uint8Array(total);
    let offset=0;
    for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length;}
    return result;
  }finally{reader.releaseLock();}
}

export async function* zipCsv(bytes){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u16=offset=>view.getUint16(offset,true),u32=offset=>view.getUint32(offset,true);
  let end=bytes.length-22;
  const min=Math.max(0,end-65535);
  for(;end>=min;end--)if(u32(end)===0x06054b50&&end+22+u16(end+20)===bytes.length)break;
  if(end<min||u16(end+4)!==0||u16(end+6)!==0)throw new Error('play-zip');
  const entries=u16(end+10), size=u32(end+12);
  let entry=u32(end+16), cumulative=0, found=false;
  if(entries>64||entries!==u16(end+8)||entry+size!==end)throw new Error('play-zip-dizin');
  for(let i=0;i<entries;i++){
    if(entry+46>end||u32(entry)!==0x02014b50)throw new Error('play-zip-dizin');
    const flag=u16(entry+8), method=u16(entry+10), packed=u32(entry+20), plain=u32(entry+24);
    const nameLength=u16(entry+28), offset=u32(entry+42);
    const next=entry+46+nameLength+u16(entry+30)+u16(entry+32);
    if(next>end)throw new Error('play-zip-dizin');
    const name=new TextDecoder().decode(bytes.subarray(entry+46,entry+46+nameLength));
    entry=next;
    if(!/\.csv$/i.test(name))continue;
    found=true;
    cumulative+=plain;
    if((flag&1)||![0,8].includes(method)||cumulative>MAX_CSV||offset+30>end||u32(offset)!==0x04034b50||u16(offset+8)!==method)throw new Error('play-zip-icerik');
    const start=offset+30+u16(offset+26)+u16(offset+28);
    if(start+packed>end)throw new Error('play-zip-boyut');
    const data=bytes.subarray(start,start+packed);
    const inflated=method===0?data:await bounded(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')),plain);
    if(inflated.length!==plain)throw new Error('play-zip-boyut');
    yield inflated;
  }
  if(entry!==end||!found)throw new Error('play-zip-csv');
}

function decode(bytes){
  const utf16le=(bytes[0]===255&&bytes[1]===254)||bytes[0]!==0&&bytes[1]===0;
  const utf16be=(bytes[0]===254&&bytes[1]===255)||bytes[0]===0&&bytes[1]!==0;
  if(!utf16le&&!utf16be)return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  if(bytes.length%2)throw new Error('play-csv-utf16');
  // TextDecoder in Workers only promises UTF-8.
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const parts=[];
  let chunk=[];
  for(let i=view.getUint16(0,utf16le)===0xfeff?2:0;i<bytes.length;i+=2){
    chunk.push(view.getUint16(i,utf16le));
    if(chunk.length===8192){parts.push(String.fromCharCode(...chunk));chunk=[];}
  }
  parts.push(String.fromCharCode(...chunk));
  return parts.join('');
}

function* csvRows(source){
  let cells=[], field='', quoted=false, closed=false;
  for(let i=0;i<source.length;i++){
    const c=source[i];
    if(quoted){
      if(c!=='"')field+=c;
      else if(source[i+1]==='"'){field+='"';i++;}
      else {quoted=false;closed=true;}
      continue;
    }
    if(c===','||c==='\n'||c==='\r'){
      cells.push(field);field='';closed=false;
      if(c!==','){
        if(c==='\r'&&source[i+1]==='\n')i++;
        if(cells.length>1||cells[0]!=='')yield cells;
        cells=[];
      }
    }else if(c==='"'&&!field&&!closed){quoted=true;}
    else if(c==='"'||closed)throw new Error('play-csv-alinti');
    else field+=c;
  }
  if(quoted)throw new Error('play-csv-alinti');
  if(field||cells.length||closed)yield [...cells,field];
}

function* records(bytes,required){
  const iter=csvRows(decode(bytes));
  const head=iter.next().value?.map(x=>x.trim().toLowerCase());
  if(!head){if(bytes.length)throw new Error('play-csv-baslik');return;}
  const indices=required.map(x=>head.indexOf(x.toLowerCase()));
  if(indices.includes(-1)||new Set(head.filter(Boolean)).size!==head.filter(Boolean).length)throw new Error('play-csv-baslik');
  for(const row of iter){
    if(row.length!==head.length)throw new Error('play-csv-satir');
    yield indices.map(i=>row[i].trim());
  }
}

const decimalMicro=value=>{
  const clean=value.replaceAll(',','');
  if(!/^[+-]?\d+(?:\.\d{1,6})?$/.test(clean))throw new Error('play-csv-tutar');
  const amount=Math.round(Number(clean)*1e6);
  if(!Number.isSafeInteger(amount))throw new Error('play-csv-tutar');
  return amount;
};
const normalizeCountry=value=>value.toUpperCase().slice(0,12)||'—';
const financialDate=(value,earnings)=>{
  if(isDay(value))return value;
  if(earnings&&/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/.test(value)){
    const stamp=Date.parse(value+' UTC');
    if(Number.isFinite(stamp))return new Date(stamp).toISOString().slice(0,10);
  }
  throw new Error('play-csv-tarih');
};
const SALES=['Package ID','SKU ID','Country of Buyer','Currency of Sale','Order Charged Date','Financial Status','Charged Amount'];
const EARNINGS=['Package ID','SKU ID','Buyer Country','Merchant Currency','Transaction Date','Transaction Type','Amount (Merchant Currency)','Refund Type'];
const earningTypes=new Set(['charge','charge refund','charge rebill','google fee','google fee refund','google fee rebill','tax','tax refund','tax rebill','adjustment','chargeback','chargeback fee']);

// Normal form for persisted rows: day, SKU, country, currency, units, micro-units, secondary metric.
export function* playMoneyRows(bytes,packageName,earnings){
  for(const [app,sku,country,currency,date,status,price,refundType] of records(bytes,earnings?EARNINGS:SALES)){
    if(app!==packageName)continue;
    const type=status.toLowerCase().replaceAll('_',' ');
    const charge=type==='charged'||type==='charge'||type==='charge rebill';
    const refund=['refunded','refund','charge refund'].includes(type);
    const partial=type==='partial refund'||type==='partially refunded'||refundType?.toLowerCase()==='partial';
    if(earnings?!earningTypes.has(type):!charge&&!refund&&!partial)continue;
    if(!/^[A-Z]{3}$/.test(currency))throw new Error('play-csv-para');
    const micro=decimalMicro(price);
    yield [financialDate(date,earnings),sku.slice(0,180)||packageName,normalizeCountry(country),currency,
      charge?1:refund&&!partial?-1:0,earnings?micro:refund||partial?-Math.abs(micro):Math.abs(micro),0];
  }
}

export function playInstalls(bytes,packageName){
  const days=new Map();
  for(const [day,app,country,installs,uninstalls] of records(bytes,['Date','Package Name','Country','Daily User Installs','Daily User Uninstalls'])){
    if(app!==packageName)continue;
    if(!isDay(day)||!/^\d+$/.test(installs)||!/^\d+$/.test(uninstalls))throw new Error('play-yukleme-csv');
    const values=days.get(day)??{countries:new Map(),total:null};
    const counts=[Number(installs),Number(uninstalls)];
    if(!counts.every(Number.isSafeInteger))throw new Error('play-yukleme-csv');
    if(['total','all','worldwide'].includes(country.toLowerCase()))values.total=counts;
    else if(values.countries.has(country))throw new Error('play-yukleme-tekrar');
    else values.countries.set(country,counts);
    days.set(day,values);
  }
  return [...days].map(([day,values])=>{
    const [installs,uninstalls]=values.total??[...values.countries.values()].reduce(([a,b],[x,y])=>[a+x,b+y],[0,0]);
    return [day,'','','',installs,0,uninstalls];
  });
}

const storageObjects=(bucket,name)=>`${STORAGE}/${encodeURIComponent(bucket)}/o${name?'/'+encodeURIComponent(name):''}`;
async function objectBytes(fetcher,token,bucket,name,limit){
  const response=await request(fetcher,storageObjects(bucket,name)+'?alt=media',{headers:bearer(token)});
  if(response.status===404){await response.body?.cancel();return null;}
  if(!response.ok){await response.body?.cancel();throw new Error('play-gcs-indirme');}
  return bounded(response.body,limit);
}

async function earningsNames(fetcher,token,bucket,ym){
  const prefix='earnings/earnings_'+ym, names=new Set();
  let pageToken='';
  for(let page=0;page<4;page++){
    const params=new URLSearchParams({prefix,fields:'items(name),nextPageToken',maxResults:'100'});
    if(pageToken)params.set('pageToken',pageToken);
    const response=await request(fetcher,storageObjects(bucket)+'?'+params,{headers:bearer(token)});
    if(!response.ok){await response.body?.cancel();throw new Error('play-gcs-liste');}
    const body=await response.json();
    for(const {name} of body.items??[])if(name===prefix+'.zip'||name.startsWith(prefix+'_')&&name.endsWith('.zip'))names.add(name);
    if(names.size>24)throw new Error('play-gcs-liste-siniri');
    if(!body.nextPageToken)return [...names].sort();
    pageToken=body.nextPageToken;
  }
  throw new Error('play-gcs-liste-siniri');
}

function collect(map,row){
  const key=JSON.stringify(row.slice(0,4)), original=map.get(key);
  if(!original){
    if(map.size>=24000)throw new Error('play-satir-siniri');
    map.set(key,row);
    return;
  }
  original[4]+=row[4];original[5]+=row[5];original[6]+=row[6];
  if(!Number.isSafeInteger(original[4])||!Number.isSafeInteger(original[5]))throw new Error('play-tutar-siniri');
}

/* MAĞAZA PUANI 1 (21.12, Onur): Play Console rapor dosyalarından genel puan + yorumlar (kovayı zaten kurulum için okuyoruz) */
export async function playPuanDosya(env,now,fetcher=fetch){
  const {bucket,packageName}=playOptions(env),token=await playToken(env.PLAY_SERVIS_JSON,fetcher,now);
  const bu=month(shortDate(now,'UTC')),aylar=[bu,month(dateAdd(beginMonth(shortDate(now,'UTC')),-1))],yorumlar=[];let puan=null;
  for(const ym of aylar){
    if(!puan)try{const b=await objectBytes(fetcher,token,bucket,`stats/ratings/ratings_${packageName}_${ym}_overview.csv`,MAX_CSV);
      if(b)for(const [gun,app,ort] of records(b,['Date','Package Name','Total Average Rating']))if(app===packageName&&Number(ort)>=1&&Number(ort)<=5&&(!puan||gun>puan.gun))puan={gun,ort:Number(ort)};}catch{}
    try{const b=await objectBytes(fetcher,token,bucket,`reviews/reviews_${packageName}_${ym}.csv`,MAX_CSV);
      if(b)for(const [app,ms,yildiz,metin,dil,bag] of records(b,['Package Name','Review Submit Millis Since Epoch','Star Rating','Review Text','Reviewer Language','Review Link']))
        if(app===packageName&&Number(yildiz)>=1)yorumlar.push({no:(/review[iI]d=([^&\s]+)/.exec(bag)||[])[1]||ms,yildiz:Number(yildiz),metin:String(metin||'').slice(0,600),zaman:Number(ms)||0,yer:String(dil||'').toUpperCase().slice(0,5),ad:''});}catch{}
  }
  return {puan,yorumlar};
}

export async function playMonthly(kind,{bucket,packageName},months,token,fetcher){
  const groups=new Map(),available=[];
  for(const ym of months){
    if(kind==='installs'){
      const bytes=await objectBytes(fetcher,token,bucket,`stats/installs/installs_${packageName}_${ym}_country.csv`,MAX_CSV);
      if(bytes){available.push(ym);for(const row of playInstalls(bytes,packageName))collect(groups,row);}
      continue;
    }
    const earnings=kind==='earnings';
    const names=earnings?await earningsNames(fetcher,token,bucket,ym):[`sales/salesreport_${ym}.zip`];
    let downloaded=false;
    for(const name of names){
      const bytes=await objectBytes(fetcher,token,bucket,name,MAX_ARCHIVE);
      if(!bytes){if(earnings)throw new Error('play-gcs-dosya-degisti');continue;}
      downloaded=true;
      for await(const csv of zipCsv(bytes))for(const row of playMoneyRows(csv,packageName,earnings))collect(groups,row);
    }
    if(downloaded)available.push(ym);
  }
  return {rows:[...groups.values()],info:{aylar:available}};
}

const datePart=(value,field)=>String(value?.[field]??'').padStart(2,'0');
const dtDay=value=>`${value?.year??''}-${datePart(value,'month')}-${datePart(value,'day')}`;
const dateTime=day=>({year:Number(day.slice(0,4)),month:Number(day.slice(5,7)),day:Number(day.slice(8)),
  timeZone:{id:PACIFIC}});
export async function playVitals(kind,packageName,from,to,token,fetcher){
  const metric=kind==='crash'?'crashRate':'anrRate';
  const url=`${VITALS}/${encodeURIComponent(packageName)}/${metric}MetricSet`;
  const freshness=await request(fetcher,url,{headers:bearer(token)});
  if(!freshness.ok){await freshness.body?.cancel();throw new Error('play-vitals-freshness');}
  const available=(await freshness.json()).freshnessInfo?.freshness?.find(x=>x.aggregationPeriod==='DAILY')?.latestEndTime;
  if(!available)return {rows:[],info:{}};
  const latest=dtDay(available);
  if(!isDay(latest))throw new Error('play-vitals-tarih');
  const end=latest<to?latest:to, rows=new Map();
  if(end<=from)return {rows:[],info:{sonGun:dateAdd(end,-1)}};
  let pageToken='';
  for(let i=0;i<4;i++){
    const body={timelineSpec:{aggregationPeriod:'DAILY',startTime:dateTime(from),endTime:dateTime(end)},metrics:[metric],pageSize:100};
    if(pageToken)body.pageToken=pageToken;
    const response=await request(fetcher,url+':query',{method:'POST',headers:{...bearer(token),'Content-Type':'application/json'},body:JSON.stringify(body)});
    if(!response.ok){await response.body?.cancel();throw new Error('play-vitals-sorgu');}
    const data=await response.json();
    for(const row of data.rows??[]){
      const day=dtDay(row.startTime), decimal=row.metrics?.find(x=>x.metric===metric)?.decimalValue;
      if(decimal==null)continue;
      const val=typeof decimal==='object'?decimal.value:decimal;
      const rate=Number(val);
      if(!isDay(day)||day<from||day>=end||val==null||val===''||!Number.isFinite(rate)||rate<0||rate>1||rows.has(day))throw new Error('play-vitals-satir');
      rows.set(day,[day,'','','',0,0,rate]);
    }
    if(!data.nextPageToken)return {rows:[...rows.values()],info:{sonGun:dateAdd(end,-1),basGun:from}};
    pageToken=data.nextPageToken;
  }
  throw new Error('play-vitals-sayfa');
}

export async function playCache(db,scope,kind,period,ttl,refresh,{now,force}){
  const read=()=>db.prepare('SELECT * FROM pano_play_meta WHERE kapsam=? AND kaynak=?').bind(scope,kind).first();
  let row=await read(),wait=0;
  if(force||!row?.son_cekim||row.donem!==period||now-row.son_cekim>=ttl){
    const lock=crypto.randomUUID();
    const claim=await db.prepare(`INSERT INTO pano_play_meta(kapsam,kaynak,son_deneme,kilit,kilit_son) VALUES(?,?,?,?,?)
      ON CONFLICT(kapsam,kaynak) DO UPDATE SET son_deneme=excluded.son_deneme,kilit=excluded.kilit,kilit_son=excluded.kilit_son
      WHERE pano_play_meta.son_deneme<=? AND pano_play_meta.kilit_son<=? RETURNING kapsam`).bind(scope,kind,now,lock,now+300000,now-60000,now).first();
    if(claim){
      try{
        const {rows,info}=await refresh();
        const guard='EXISTS (SELECT 1 FROM pano_play_meta WHERE kapsam=? AND kaynak=? AND kilit=?)';
        // PANO KAPANIS 1: yalnız bu çekimde gerçekten okunan aylar/günler yenilenir; daha eski ayların satışı silinmez
        const months=JSON.stringify((info?.aylar??[]).map(String)), since=isDay(info?.basGun)?info.basGun:'9999-12-31';
        const batch=[db.prepare(`DELETE FROM pano_play_gun WHERE kapsam=? AND kaynak=? AND (gun>=? OR substr(replace(gun,'-',''),1,6) IN (SELECT value FROM json_each(?))) AND ${guard}`).bind(scope,kind,since,months,scope,kind,lock)];
        const batchSize=1500;
        for(let i=0;i<rows.length;i+=batchSize){
          const insert=`INSERT OR IGNORE INTO pano_play_gun SELECT ?,?,json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]'),
            json_extract(value,'$[3]'),json_extract(value,'$[4]'),json_extract(value,'$[5]'),json_extract(value,'$[6]') FROM json_each(?) WHERE ${guard}`;
          batch.push(db.prepare(insert).bind(scope,kind,JSON.stringify(rows.slice(i,i+batchSize)),scope,kind,lock));
        }
        batch.push(db.prepare(`UPDATE pano_play_meta SET son_cekim=?,donem=?,bilgi=?,hata=0,kilit='',kilit_son=0
          WHERE kapsam=? AND kaynak=? AND kilit=?`).bind(now,period,JSON.stringify(info),scope,kind,lock));
        await db.batch(batch);
      }catch(e){
        await db.prepare(`UPDATE pano_play_meta SET hata=1,bilgi=?,kilit='',kilit_son=0 WHERE kapsam=? AND kaynak=? AND kilit=?`).bind(JSON.stringify({hataKodu:String(e&&e.message||'hata').slice(0,80)}),scope,kind,lock).run();
      }
      row=await read();
    }else{
      row=await read();
      wait=Math.max(1,Math.ceil((Math.max(row.son_deneme+60000,row.kilit_son)-now)/1000));
    }
  }
  return {sonCekim:row?.son_cekim||null,eski:!!row?.son_cekim&&(row.donem!==period||now-row.son_cekim>=ttl||!!row.hata),
    hata:!!row?.hata,bekle:wait,...JSON.parse(row?.bilgi??'{}')};
}

async function storeTotals(db,scope,from,to){
  const play=(await db.prepare(`SELECT para,SUM(micro)/1000000.0 play
    FROM pano_play_gun WHERE kapsam=? AND kaynak='earnings' AND gun BETWEEN ? AND ? GROUP BY para`).bind(scope,from,to).all()).results;
  const table=await db.prepare(`SELECT 1 FROM sqlite_schema WHERE type='table' AND name='pano_gelir_gun'`).first();
  const apple=table?(await db.prepare(`SELECT json_extract(veri,'$.pay_para') para,SUM(json_extract(veri,'$.pay')) apple
    FROM pano_gelir_gun WHERE kaynak='asc' AND gun BETWEEN ? AND ? AND json_extract(veri,'$.tur')='iap' GROUP BY para`).bind(from,to).all()).results:[];
  const ads=table?(await db.prepare(`SELECT para,SUM(tutar) admob FROM pano_gelir_gun
    WHERE kaynak='admob' AND gun BETWEEN ? AND ? GROUP BY para`).bind(from,to).all()).results:[];
  const totals=new Map();
  for(const row of [...play,...apple,...ads]){
    if(!/^[A-Z]{3}$/.test(row.para))continue;
    const item=totals.get(row.para)??{para:row.para,play:null,apple:null,admob:null};
    for(const name of ['play','apple','admob'])if(name in row)item[name]=row[name];
    totals.set(row.para,item);
  }
  return [...totals.values()].map(row=>({...row,toplam:(row.play??0)+(row.apple??0)+(row.admob??0)})).sort((a,b)=>a.para.localeCompare(b.para));
}

export async function playReport(db,env,{section,days,force,now=Date.now(),fetcher=fetch}){
  const config=playOptions(env), scope=config.bucket+':'+config.packageName;
  const today=shortDate(now,'UTC'), west=shortDate(now,PACIFIC);
  const from=dateAdd(today,1-days),westFrom=dateAdd(west,1-days), months=[month(dateAdd(beginMonth(today),-1)),month(today)];
  const states={};
  let token;
  const authorize=()=>token??=playToken(env.PLAY_SERVIS_JSON,fetcher,now);
  const cache=(name,period,ttl,producer)=>playCache(db,scope,name,period,ttl,async()=>producer(await authorize()),{now,force});
  if(section==='sistem'){
    const installMonths=[...new Set([month(dateAdd(west,-29)),month(dateAdd(beginMonth(west),-1)),month(west)])];
    // PANO SADE 1: Google kurulum dosyasını her gün birkaç gün geriden yazar; 24 saatlik bekleme bir gün daha geciktiriyordu → 6 saat
    states.installs=await cache('installs',installMonths.join('/'),6*HOUR,t=>playMonthly('installs',config,installMonths,t,fetcher));
    for(const kind of ['crash','anr'])states[kind]=await cache(kind,west,6*HOUR,t=>playVitals(kind,config.packageName,dateAdd(west,-29),dateAdd(west,1),t,fetcher));
    const rows=(await db.prepare(`SELECT gun,kaynak,adet,diger FROM pano_play_gun
      WHERE kapsam=? AND kaynak IN ('installs','crash','anr') AND gun BETWEEN ? AND ? ORDER BY gun DESC`).bind(scope,westFrom,west).all()).results;
    const byDay=new Map();
    for(const row of rows){
      const d=byDay.get(row.gun)??{gun:row.gun,kurulum:null,kaldirma:null,crash:null,anr:null};
      if(row.kaynak==='installs'){d.kurulum=row.adet;d.kaldirma=row.diger;}
      else d[row.kaynak]=row.diger;
      byDay.set(row.gun,d);
    }
    return {from:westFrom,to:west,states,gunler:[...byDay.values()]};
  }
  const detail=section==='gelir';
  states.earnings=await cache('earnings',months.join('/'),6*HOUR,t=>playMonthly('earnings',config,months,t,fetcher));
  if(detail)states.sales=await cache('sales',months.join('/'),6*HOUR,t=>playMonthly('sales',config,months,t,fetcher));
  const totals=await storeTotals(db,scope,from,today);
  const finance=detail?(await db.prepare(`SELECT kaynak,urun,ulke,para,SUM(adet) adet,SUM(micro) micro FROM pano_play_gun
    WHERE kapsam=? AND kaynak IN ('sales','earnings') AND gun BETWEEN ? AND ? GROUP BY kaynak,urun,ulke,para
    ORDER BY kaynak,ABS(SUM(micro)) DESC,urun,ulke,para LIMIT 1001`).bind(scope,from,today).all()).results:[];
  const daily=detail?(await db.prepare(`SELECT kaynak,gun,para,SUM(adet) adet,SUM(micro) micro FROM pano_play_gun
    WHERE kapsam=? AND kaynak IN ('sales','earnings') AND gun BETWEEN ? AND ? GROUP BY kaynak,gun,para ORDER BY gun DESC,kaynak,para`).bind(scope,from,today).all()).results:[];
  return {from,to:today,states,totals,finance:finance.slice(0,1000),truncated:finance.length>1000,daily};
}
// PANO NEREDEN GELDİ 1: Play kaynak dosyası (store_performance traffic_source) aynı güvenli CSV okuyucusuyla okunur (lib/kaynak.mjs)
export { records as playKayitlar };
