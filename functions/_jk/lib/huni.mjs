// Registration cohorts, Turkey day. Current progress, not date of conversion.
export const OYNADI_SQL = "(s.bolum > 1 OR EXISTS(SELECT 1 FROM pano_huni_cihaz ph WHERE ph.id=s.id AND ph.oynadi=1))";
export const HUNI_SQL = "SELECT veri FROM pano_huni_ozet WHERE id=1";
export const KAYNAKLAR = ['meta-tr','meta-in','meta-us','meta-eu','meta-reels','instagram','website','profil','qr','apple-ads'];
export function kayitPlatform(g={},ua='') {
 if(['ios','android','web'].includes(g.platform)) return g.platform;
 if(/android/i.test(ua)) return 'android';
 if(/iphone|ipad|ipod/i.test(ua)) return 'ios';
 return 'bilinmiyor'; // Mac/iPad desktop UA cannot safely be distinguished.
}
// Wrap only the registration request. Reuse the core's existing read/write;
// do not modify the generated core, issue extra queries, or overwrite first touch.
export function kayitDeposu(base,g,ua='') {
 const key='oyuncu:'+g.id; let yeni=false;
 return {...base,
  al: async k=>{const v=await base.al(k);if(k===key)yeni=!v;return v;},
  yaz: async (k,v)=>base.yaz(k,k===key&&yeni?{...v,edinim:edinim(g),platform:kayitPlatform(g,ua)}:v)
 };
}
export function edinim(g={}) {
 let p; try { p=new URLSearchParams(String(g.referrer||'').slice(0,2048)); } catch { p=new URLSearchParams(); }
 const aday=[g.k,g.ct,p.get('utm_campaign'),p.get('utm_source')];
 return aday.find(x=>KAYNAKLAR.includes(x)) || 'bilinmiyor';
}
export function huniOzet(veri,simdi=Date.now()) {
 const bugun=new Date(simdi+10800000).toISOString().slice(0,10);
 const bas=new Date(Date.parse(bugun+'T00:00:00Z')-6*86400000).toISOString().slice(0,10);
 const gruplar=Object.values(JSON.parse(veri||'{}')).filter(x=>x.n>0 && (x.gun==='toplam'||x.gun<=bugun));
 return {bugun,bas,gruplar,anlam:'Kayıt gününe göre kohort; aşamalar şimdiki ilerleme. Türkiye günü. İndirme değil, sunucuda kayıtlı cihaz. İlk oynama: bölüm kaydı veya ilerleme kanıtı. Kanıt yokluğu, kayıt paylaşmayanlarda oynamadı demek değildir. Kaynak mağaza tıklamalarından tahmin edilmez.'};
}
