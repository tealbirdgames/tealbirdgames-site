// Pil, ısınma ve grafik ayarı (Onur, 30.12.2026; ısınma için yenilendi 31.12.2026, Cem onayladı). Çizimler her düzeyde aynıdır; düşen netlik, kare hızı ve süs efektleri.
// duzey 3 yüksek, 2 orta, 1 düşük. "oto": netlik 1,5 ile başlar (2'ye göre %44 az nokta boyanır), telefon hareketli anlarda yetişemezse bir kademe iner (kayda geçmez, her açılışta yeniden ölçer).
// Uzun oturum: oyun telefonun sıcaklığını okuyamaz. Onun yerine hareketli geçen süre sayılır (yuk, sn); durunca aynı hızla azalır. OTO_SICAK'ı geçince oto 30 kareye iner, OTO_SERIN'in altına düşünce 60'a döner.
window.Guc=function(A){
const OTO_SICAK=600,OTO_SERIN=300;let ayar=A.ayar||'oto',oto=3,ort=16,say=0,hareket=0,yuk=0,serin=false,yT=0;
const duzey=()=>ayar==='yuksek'?3:ayar==='orta'?2:ayar==='dusuk'?1:oto;
for(const e of['pointerdown','pointermove','wheel','keydown'])addEventListener(e,()=>{hareket=performance.now()},{passive:true,capture:true});
return{
 get duzey(){return duzey()},get ayar(){return ayar},set ayar(v){ayar=v;oto=3;ort=16;say=0},
 // saniyede en çok kaç kare. 90 ve 120 Hz telefonda da 60'ı geçmez
 hiz(t){const canli=A.canli(),el=t-hareket<2500,az=duzey()===1;if(A.pencere())return el?30:20;if(canli||el)return az||serin&&ayar==='oto'?30:60;return az||ayar==='oto'?20:30},
 // tuvalin netliği: ekran noktası başına en çok kaç nokta boyanır
 get netlik(){return ayar==='yuksek'?2:duzey()===1?1.25:1.5},
 get serin(){return serin},
 isi(t){if(yT){const g=Math.min(1,(t-yT)/1000),h=!A.pencere()&&(A.canli()||t-hareket<2500);yuk=Math.max(0,yuk+(h?g:-g));if(yuk>OTO_SICAK)serin=true;else if(yuk<OTO_SERIN)serin=false}yT=t},
 set yuk(v){yuk=v},
 // son kareden bu yana geçen süreye göre: şimdi çizilsin mi
 sira(gecen,t){return gecen>=1000/this.hiz(t)-5},
 olc(gecen,t){if(ayar!=='oto'||oto===1||this.hiz(t)<60||gecen>250){say=0;return}ort+=(gecen-ort)*.05;if(++say>150&&ort>25){oto--;say=0;ort=16}},
 // süs parçacığı sayısı
 n(x){const d=duzey();return d===3?x:Math.max(1,Math.round(x*(d===2?.6:.35)))},
 get bulut(){return duzey()===3},get pirilti(){return duzey()>1}}};
