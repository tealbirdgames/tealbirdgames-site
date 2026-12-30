// Pil ve grafik ayarı (Onur, 30.12.2026). Görüntü her düzeyde aynı çizimlerle ve aynı netlikte kalır; düşen yalnız kare hızı ve süs efektleri.
// duzey 3 yüksek, 2 orta, 1 düşük. "oto": yüksekten başlar, telefon hareketli anlarda yetişemezse bir kademe iner (kayda geçmez, her açılışta yeniden ölçer).
window.Guc=function(A){
let ayar=A.ayar||'oto',oto=3,ort=16,say=0,hareket=0;
const duzey=()=>ayar==='yuksek'?3:ayar==='orta'?2:ayar==='dusuk'?1:oto;
for(const e of['pointerdown','pointermove','wheel','keydown'])addEventListener(e,()=>{hareket=performance.now()},{passive:true,capture:true});
return{
 get duzey(){return duzey()},get ayar(){return ayar},set ayar(v){ayar=v;oto=3;ort=16;say=0},
 // saniyede en çok kaç kare. 90 ve 120 Hz telefonda da 60'ı geçmez
 hiz(t){const canli=A.canli(),el=t-hareket<2500,az=duzey()===1;if(A.pencere())return el?30:20;if(canli||el)return az?30:60;return az?20:30},
 // son kareden bu yana geçen süreye göre: şimdi çizilsin mi
 sira(gecen,t){return gecen>=1000/this.hiz(t)-5},
 olc(gecen,t){if(ayar!=='oto'||oto===1||this.hiz(t)<60||gecen>250){say=0;return}ort+=(gecen-ort)*.05;if(++say>150&&ort>25){oto--;say=0;ort=16}},
 // süs parçacığı sayısı
 n(x){const d=duzey();return d===3?x:Math.max(1,Math.round(x*(d===2?.6:.35)))},
 get bulut(){return duzey()===3},get pirilti(){return duzey()>1}}};
