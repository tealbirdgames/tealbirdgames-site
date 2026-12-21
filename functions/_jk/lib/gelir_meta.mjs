const DAY = 86400000;
const TTL = 15 * 60 * 1000;      // PANO TAM 1 (18.12): 6 saatti, bugünün harcaması saatlerce geride kalıyordu
const GRAPH = 'https://graph.facebook.com/v24.0';
export const META_KAYNAKLAR = ['meta-in','meta-tr','meta-us','meta-eu'];
export const metaHesap = value => /^act_\d{1,24}$/.test(String(value ?? '').trim()) ? value.trim() : null;
const shift = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * DAY).toISOString().slice(0,10);
const dateInZone = (now, zone) => new Intl.DateTimeFormat('en-CA', {timeZone:zone, year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
const count = x => Number.isFinite(Number(x)) && Number(x)>=0 ? Number(x) : 0;
const price = x => x==null || x==='' || !Number.isFinite(Number(x)) ? null : Number(x);

export function metaInsight(row, currency) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date_start) || !/^\d+$/.test(row.campaign_id)) throw new Error('meta-insight-sema');
  if (row.account_currency && row.account_currency !== currency) throw new Error('meta-para-birimi');
  const installs = new Map((row.actions || []).map(a=>[a.action_type,count(a.value)]));
  return { gun:row.date_start, kampanya:row.campaign_id, set:row.adset_id ?? null, setAdi:row.adset_name ?? null,
    ...(row.ad_id ? {reklam:String(row.ad_id), reklamAdi:String(row.ad_name ?? '').slice(0,160)} : {}),      // PANO REKLAM KIRILIM 1: reklam (video) düzeyi
    harcama:count(row.spend), gosterim:count(row.impressions), tiklama:count(row.clicks), erisim:count(row.reach),
    ...(row.inline_link_clicks!==undefined ? {linkTiklama:count(row.inline_link_clicks)} : {}),      // PANO REKLAM KIRILIM 1: mağazaya giden (link) tıklama
    indirme:installs.get('omni_app_install') ?? installs.get('mobile_app_install') ?? installs.get('app_install') ?? 0,      // PANO ÖLÇÜM 1: app_install da (Meta bazı hesaplarda bu adla döner)
    cpc:price(row.cpc), cpm:price(row.cpm), para:row.account_currency || currency };
}

async function graph(path, params, token, fetcher) {
  const url=new URL(`${GRAPH}/${path}`);
  for (const [key,value] of Object.entries(params)) url.searchParams.set(key,value);
  const res=await fetcher(url,{headers:{Authorization:`Bearer ${token}`,Accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(18000)});
  if (!res.ok) throw new Error('meta-http-'+res.status);
  const data=await res.json();
  if (data.error) throw new Error('meta-api-'+(data.error.code||0));
  return data;
}

async function pages(path, params, token, fetcher) {
  const rows=[];
  let after;
  for(let i=0;i<12;i++){
    const result=await graph(path,{...params,limit:'200',...(after?{after}:{})},token,fetcher);
    if(!Array.isArray(result.data))throw new Error('meta-sayfa-sema');
    rows.push(...result.data);
    if(!result.paging?.next)return rows;
    const next=result.paging.cursors?.after;
    if(typeof next!=='string'||!next||after===next)throw new Error('meta-sayfa');
    after=next;
  }
  throw new Error('meta-sayfa-siniri');
}

export async function metaCek(env, {fetcher=fetch,now=Date.now()}={}) {
  const account=metaHesap(env.META_REKLAM_HESABI), token=String(env.META_JETON ?? '').trim();
  if(!account || !token) throw new Error('meta-ayar');
  const info=await graph(account,{fields:'currency,timezone_name'},token,fetcher);
  if(!/^[A-Z]{3}$/.test(info.currency)||!info.timezone_name)throw new Error('meta-hesap-sema');
  const gun=dateInZone(now,info.timezone_name), since=shift(gun,-29);
  const campaigns=await pages(`${account}/campaigns`,{fields:'id,name,status,effective_status,lifetime_budget'},token,fetcher);
  // PANO TAM 6: kampanya bitiş tarihiyle kendiliğinden durunca Meta kampanyayı ACTIVE göstermeye devam eder → reklam setlerine bakılır
  let setler=null; try{ setler=await pages(`${account}/adsets`,{fields:'id,campaign_id,effective_status,end_time'},token,fetcher); }catch{ setler=null; }
  const setAcik=x=>!/PAUSED|DELETED|ARCHIVED/.test(x.effective_status||'')&&!(x.end_time&&Date.parse(x.end_time)<=now);
  const bitti=c=>{ if(/PAUSED|DELETED|ARCHIVED/.test(c.effective_status||c.status||''))return true; const l=(setler||[]).filter(x=>String(x.campaign_id)===String(c.id)); return l.length>0&&!l.some(setAcik); };
  const fields='date_start,campaign_id,spend,impressions,clicks,inline_link_clicks,reach,actions,cpc,cpm,account_currency';
  const time_range=JSON.stringify({since,until:gun});
  const daily=await pages(`${account}/insights`,{level:'campaign',fields,time_increment:'1',time_range},token,fetcher);
  const adSets=daily.length ? await pages(`${account}/insights`,{level:'adset',fields:fields+',adset_id,adset_name',time_increment:'1',time_range},token,fetcher) : [];
  // PANO REKLAM KIRILIM 1: reklam (video) düzeyi; alınamazsa kampanya rakamları düşmesin (reklamlar: null → kart "alınamadı" der)
  let ads=[];
  try{ ads=daily.length ? await pages(`${account}/insights`,{level:'ad',fields:fields+',adset_id,adset_name,ad_id,ad_name',time_increment:'1',time_range},token,fetcher) : []; }catch{ ads=null; }
  return {gun,since,para:info.currency,saatDilimi:info.timezone_name,
    kampanyalar:campaigns.map(c=>({id:c.id,ad:c.name,durum:c.effective_status||c.status,bitti:bitti(c),butceMinor:price(c.lifetime_budget)})),
    gunluk:daily.map(row=>metaInsight(row,info.currency)),setler:adSets.map(row=>metaInsight(row,info.currency)),reklamlar:ads&&ads.map(row=>metaInsight(row,info.currency))};
}

// PANO KAPANIS 1: Meta yalnız son 30 günü verir. Yeni çekim eskisinin üstüne yazılırken 30 günden eski günler ve
// Meta listesinden düşen (arşivlenen/silinen) kampanyaların adları korunur; eski harcama panodan kaybolmaz.
export function metaBirlestir(eski, yeni, sinir=1200000){
  if(!eski||!Array.isArray(eski.gunluk)||eski.para!==yeni.para)return yeni;
  const once=l=>(Array.isArray(l)?l:[]).filter(r=>r.gun<yeni.since);
  const idler=new Set(yeni.kampanyalar.map(c=>String(c.id)));
  const v={...yeni,cekimBas:yeni.since,
    kampanyalar:[...yeni.kampanyalar,...(eski.kampanyalar||[]).filter(c=>!idler.has(String(c.id))).map(c=>({...c,bitti:true}))],
    gunluk:[...once(eski.gunluk),...yeni.gunluk],setler:[...once(eski.setler),...yeni.setler],
    reklamlar:yeni.reklamlar?[...once(eski.reklamlar),...yeni.reklamlar]:(eski.reklamlar||yeni.reklamlar)};
  const boy=()=>new TextEncoder().encode(JSON.stringify(v)).length;
  if(boy()>sinir)v.setler=yeni.setler;                       // sığmazsa önce set, sonra reklam ayrıntısı kısalır; günlük harcama hep kalır
  if(boy()>sinir)v.reklamlar=yeni.reklamlar;
  v.since=v.gunluk.reduce((m,r)=>r.gun<m?r.gun:m,eski.since&&eski.since<yeni.since?eski.since:yeni.since);
  return v;
}

export async function metaOnbellek(db, account, produce, {now=Date.now(),force=false,ttl=TTL}={}){
  const read=()=>db.prepare('SELECT * FROM pano_meta_onbellek WHERE hesap=?').bind(account).first();
  let row=await read(), bekle=0;
  const dayChanged=row?.son_cekim && dateInZone(now,JSON.parse(row.veri).saatDilimi)!==row.gun;
  if(force || !row?.son_cekim || now-row.son_cekim>=ttl || dayChanged){
    const lock=crypto.randomUUID();
    const claim=await db.prepare(`INSERT INTO pano_meta_onbellek(hesap,son_deneme,kilit,kilit_son) VALUES(?,?,?,?)
      ON CONFLICT(hesap) DO UPDATE SET son_deneme=excluded.son_deneme,kilit=excluded.kilit,kilit_son=excluded.kilit_son
      WHERE pano_meta_onbellek.son_deneme<=? AND pano_meta_onbellek.kilit_son<=? RETURNING hesap`).bind(account,now,lock,now+300000,now-60000,now).first();
    if(claim){
      try{
        let onceki=null; try{ onceki=row?.veri?JSON.parse(row.veri):null; }catch{ onceki=null; }
        const data=metaBirlestir(onceki,await produce());
        const json=JSON.stringify(data);
        if(new TextEncoder().encode(json).length>1500000)throw new Error('meta-rapor-siniri');
        await db.prepare(`UPDATE pano_meta_onbellek SET son_cekim=?,gun=?,veri=?,hata=0,kilit='',kilit_son=0 WHERE hesap=? AND kilit=?`).bind(now,data.gun,json,account,lock).run();
      }catch(e){
        await db.prepare(`UPDATE pano_meta_onbellek SET hata=1,hata_kodu=?,kilit='',kilit_son=0 WHERE hesap=? AND kilit=?`).bind(String(e&&e.message||'hata').slice(0,80),account,lock).run();
      }
      row=await read();
    }else{
      row=await read();
      bekle=Math.max(1,Math.ceil((Math.max(row.son_deneme+60000,row.kilit_son)-now)/1000));
    }
  }
  return {veri:row?.son_cekim?JSON.parse(row.veri):null,sonCekim:row?.son_cekim||null,hata:!!row?.hata,
    eski:!!row?.son_cekim&&(!!row.hata||now-row.son_cekim>=TTL||!!dayChanged&&dateInZone(now,JSON.parse(row.veri).saatDilimi)!==row.gun),bekle};
}

export async function metaEslesmeYaz(db, account, campaign, source){
  if(typeof campaign!=='string'||!/^\d{1,30}$/.test(campaign)||!(source===''||META_KAYNAKLAR.includes(source)))return 'gecersiz';
  if(!source){await db.prepare('DELETE FROM pano_meta_eslesme WHERE hesap=? AND kampanya=?').bind(account,campaign).run();return null;}
  const row=await db.prepare(`INSERT INTO pano_meta_eslesme(hesap,kampanya,kaynak)
    SELECT ?1,?2,?3 WHERE NOT EXISTS(SELECT 1 FROM pano_meta_eslesme WHERE hesap=?1 AND kaynak=?3 AND kampanya<>?2)
    ON CONFLICT(hesap,kampanya) DO UPDATE SET kaynak=excluded.kaynak RETURNING kampanya`).bind(account,campaign,source).first();
  return row?null:'kaynak-kullanimda';
}

// PANO REKLAM KIRILIM 1: reklam satırları → reklam başına toplam (set adıyla); kurulum başı = harcama ÷ Meta kurulumu
export function metaReklamToplam(rows){
  const m=new Map();
  for(const r of rows){const o=m.get(r.reklam)||{reklam:r.reklam,ad:r.reklamAdi||('Reklam '+r.reklam),set:r.set,setAdi:r.setAdi||'',harcama:0,gosterim:0,tiklama:0,linkTiklama:0,linkVar:false,indirme:0,para:r.para};
    o.harcama+=r.harcama;o.gosterim+=r.gosterim;o.tiklama+=r.tiklama;o.indirme+=r.indirme;if(r.linkTiklama!==undefined){o.linkTiklama+=r.linkTiklama;o.linkVar=true;}if(r.reklamAdi)o.ad=r.reklamAdi;if(r.setAdi)o.setAdi=r.setAdi;m.set(r.reklam,o);}
  return [...m.values()].map(o=>({...o,harcama:Math.round(o.harcama*100)/100,kurulumBasi:o.indirme>0?Math.round(o.harcama/o.indirme*100)/100:null})).sort((a,b)=>b.harcama-a.harcama||b.indirme-a.indirme);
}

// aralik: { lo, hi } (PANO REKLAM KIRILIM 1: kartın kendi tarihi) verilirse windowDays yerine o kullanılır; rapor günlerine kırpılır
export async function metaRapor(db, account, data, windowDays, localDay, aralik=null){
  const available=new Set((await db.prepare(`SELECT name FROM sqlite_schema WHERE type='table' AND name IN ('pano_huni_cihaz','reklam_gelir','pano_gelir_oyuncu','satin_sayac')`).all()).results.map(r=>r.name));
  const mappings=(await db.prepare('SELECT kampanya,kaynak FROM pano_meta_eslesme WHERE hesap=?').bind(account).all()).results;
  const sourceByCampaign=new Map(mappings.map(m=>[m.kampanya,m.kaynak]));
  const ilk=data.since||shift(data.gun,-29);
  const lo=aralik?(aralik.lo>ilk?aralik.lo:ilk):shift(data.gun,1-windowDays), hi=aralik&&aralik.hi<data.gun?aralik.hi:data.gun;
  const cohort=`WITH k AS (SELECT id,gun,oynadi,bes,onbolum,?4 AS son_gun FROM pano_huni_cihaz WHERE kaynak=?1 AND gun BETWEEN ?2 AND ?3)`;
  const cohortQuery=async(sql,src)=>(await db.prepare(cohort+sql).bind(src,lo,hi,localDay).all()).results;
  const campaigns=new Map(data.kampanyalar.map(c=>[c.id,c]));
  for(const row of data.gunluk)if(!campaigns.has(row.kampanya))campaigns.set(row.kampanya,{id:row.kampanya,ad:`Kampanya ${row.kampanya}`,durum:'Bilinmiyor',butceMinor:null});
  const result=[];
  for(const c of campaigns.values()){
    const rows=data.gunluk.filter(r=>r.kampanya===c.id&&r.gun>=lo&&r.gun<=hi);
    const harcama=rows.reduce((s,r)=>s+r.harcama,0), indirme=rows.reduce((s,r)=>s+r.indirme,0);
    const kaynak=sourceByCampaign.get(c.id) || '';
    let oyuncu=null, reklam=[], satinAlma=[];
    if(kaynak && available.has('pano_huni_cihaz')){
      [oyuncu]=await cohortQuery(' SELECT COUNT(*) kayit,COALESCE(SUM(oynadi),0) oynadi,COALESCE(SUM(bes),0) bes,COALESCE(SUM(onbolum),0) onbolum FROM k',kaynak);
      const exact=available.has('reklam_gelir');
      const approx=available.has('pano_gelir_oyuncu');
      const columns=(alias,value)=>`SUM(CASE WHEN ${alias}.gun<date(k.gun,'+7 days') THEN ${value} ELSE 0 END) micro7,SUM(${value}) micro30`;
      const within=alias=>`${alias}.gun>=k.gun AND ${alias}.gun<date(k.gun,'+30 days') AND ${alias}.gun<=k.son_gun`;
      if(exact)reklam.push(...await cohortQuery(` SELECT r.para,'kesin' tur,${columns('r','r.micro_toplam')} FROM k JOIN reklam_gelir r ON r.id=k.id AND ${within('r')} WHERE r.kesinlik=3 GROUP BY r.para`,kaynak));
      if(approx)reklam.push(...await cohortQuery(` SELECT p.para,'tahmin' tur,${columns('p','p.tutar_micro')} FROM k JOIN pano_gelir_oyuncu p ON p.id=k.id AND ${within('p')} ${exact?"WHERE NOT EXISTS(SELECT 1 FROM reklam_gelir r WHERE r.id=p.id AND r.gun=p.gun AND r.kesinlik=3)":''} GROUP BY p.para`,kaynak));
      if(available.has('satin_sayac'))satinAlma=await cohortQuery(` SELECT s.urun,SUM(CASE WHEN s.gun<date(k.gun,'+7 days') THEN s.say ELSE 0 END) adet7,SUM(s.say) adet30 FROM k JOIN satin_sayac s ON s.id=k.id AND ${within('s')} GROUP BY s.urun`,kaynak);
    }
    const currencyCompatible=rows.every(r=>r.para===data.para);
    const ratio=n=>harcama>0&&currencyCompatible&&reklam.some(r=>r.para===data.para) ? reklam.filter(r=>r.para===data.para).reduce((s,r)=>s+r[`micro${n}`],0)/1e6/harcama : null;
    result.push({...c,kaynak,harcama,indirme,oyuncu,reklam,satinAlma,maliyet:oyuncu?.kayit>0&&currencyCompatible?harcama/oyuncu.kayit:null,orani7:ratio(7),orani30:ratio(30),
      gunluk:rows,setler:data.setler.filter(r=>r.kampanya===c.id&&r.gun>=lo&&r.gun<=hi),
      reklamlar:Array.isArray(data.reklamlar)?metaReklamToplam(data.reklamlar.filter(r=>r.kampanya===c.id&&r.gun>=lo&&r.gun<=hi)):null});
  }
  return {baslangic:lo,bitis:hi,reklamKirilim:Array.isArray(data.reklamlar)?'var':data.reklamlar===null?'alinamadi':'sonraki-cekim',yerelGun:localDay,para:data.para,saatDilimi:data.saatDilimi,kampanyalar:result,
    kaynakDurumu:{oyuncu:available.has('pano_huni_cihaz'),kesin:available.has('reklam_gelir'),tahmin:available.has('pano_gelir_oyuncu'),satinAlma:available.has('satin_sayac')}};
}
