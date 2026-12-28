(()=>{'use strict';
const $=s=>document.querySelector(s),form=$('#checkout'),delivery=$('#delivery'),pay=$('#pay'),status=$('#shop-status'),error=$('#pay-error'),pg=$('#pg-form');
const params=new URLSearchParams(location.search),test=location.pathname==='/shop-test'||location.pathname==='/shop-test.html';
const receipt=new URLSearchParams(location.hash.slice(1)).get('order')||params.get('order')||history.state?.receipt;
if(receipt){
 params.delete('order');
 history.replaceState({receipt},'',location.pathname+(params.size?'?'+params:''));
}
if(!test&&location.hostname==='shop.bitterbooks.com'&&!receipt)fetch('/api/shop/visit',{method:'POST',headers:{'Content-Type':'text/plain'},body:'shop',credentials:'omit',keepalive:true}).catch(()=>{});
const names={book1:'내 손가락 콩이 발가락',book2:'이놈 선생님',sticker:'이놈 선생님 멈춤 스티커 (1+1)'},prices={book1:17820,book2:17820};
const regular={book1:19800,book2:19800};
let shippingFees={mainland:0,jeju:0,remote:0};let config={enabled:false},busy=false,sdkPromise;
const won=n=>n.toLocaleString('ko-KR')+'원';
if(!test&&!receipt&&/^[1-5]$/.test(params.get('qty')||''))$('#qty').value=params.get('qty');
if(Object.hasOwn(prices,params.get('book')))form.querySelector('input[value="'+params.get('book')+'"]').checked=true;
if(test){$('#gift-promo').hidden=true;$('#gift-summary').hidden=true;$('#address-picker').hidden=true;const back=document.createElement('a');back.href='/shop-admin';back.textContent='← 관리자 대시보드';document.querySelector('main').prepend(back);$('#region').disabled=true;$('#region').closest('label').hidden=true;document.querySelector('.sticker-card').hidden=true;document.querySelector('h1').textContent='관리자 결제 검증';document.querySelector('.intro').textContent='실제 17,820원 결제 후 취소 검증 · 배송 없음';form.querySelector('input[value=book1]').checked=true;form.querySelector('input[value=book2]').disabled=true;$('#qty').value='1';$('#qty').disabled=true;for(const el of delivery.querySelectorAll('input:not([name=tel]):not([name=agree])')){el.disabled=true;const label=el.closest('label');if(label)label.hidden=true;}delivery.querySelector('details').hidden=true;delivery.querySelector('.agree').lastChild.textContent=' 실제 관리자 결제 및 취소 검증을 진행합니다. 발송하지 않습니다.';}
const addressInput=$('#delivery-address'),zipInput=$('#delivery-zip'),detailInput=$('#delivery-detail'),addressDialog=$('#address-dialog'),addressFrame=$('#address-frame'),addressButton=$('#address-search'),addressFeedback=$('#address-feedback');
const addressOrigin='https://www.bitterbooks.com';
function addressMessage(message){addressFeedback.textContent=message;addressFeedback.hidden=!message;}
function searchAddress(){
 if(test||!config.enabled||addressDialog.open)return;
 if(typeof addressDialog.showModal!=='function'){addressMessage('주소 검색을 지원하는 최신 브라우저에서 다시 시도해 주세요.');return;}
 addressMessage('');addressDialog.showModal();addressFrame.src=addressOrigin+'/address-search.html?v=20261227';
}
addressButton.addEventListener('click',searchAddress);
addressInput.addEventListener('click',searchAddress);
addressInput.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();searchAddress();}});
$('#address-close').addEventListener('click',()=>addressDialog.close());
addressDialog.addEventListener('close',()=>{addressFrame.removeAttribute('src');});
window.addEventListener('message',e=>{
 if(!addressDialog.open||e.source!==addressFrame.contentWindow||e.origin!==addressOrigin)return;
 const d=e.data;if(!d||d.type!=='bb-address-selected'||typeof d.zip!=='string'||!/^\d{5}$/.test(d.zip)||typeof d.address!=='string')return;
 const value=d.address.trim();if(value.length<5||value.length>180||/[\u0000-\u001f\u007f]/.test(value))return;
 if(addressInput.value!==value)detailInput.value='';
 addressInput.value=value;zipInput.value=d.zip;
 const region=$('#region');
 if(/^(울릉|경상북도 울릉군|경북 울릉군|전남 신안군|전라남도 신안군|인천 옹진군|인천광역시 옹진군)/.test(value))region.value='remote';
 else if(/^63\d{3}$/.test(d.zip)||/^제주/.test(value)){region.value='jeju';}
 else region.value='mainland';
 render();addressMessage('');addressDialog.close();detailInput.focus();
});
function validAddress(){return /^\d{5}$/.test(zipInput.value)&&addressInput.value.trim().length>=5&&addressInput.value.trim().length<=180;}
function render(){const sku=new FormData(form).get('sku'),qty=Number($('#qty').value),total=prices[sku]*qty,list=regular[sku]*qty,shipping=test?0:shippingFees[$('#region').value]||0;$('#subtotal').textContent=won(list);$('#discount-total').textContent='−'+won(list-total);$('#qty').closest('label').firstChild.textContent=sku==='sticker'?'수량 (1+1 세트) ':'수량 ';const gift=$('#gift-summary');gift.hidden=test||!['book1','book2'].includes(sku);if(!gift.hidden)gift.textContent='🎁 이놈 선생님 키링 '+qty+'개 무료 증정';$('#shipping-total').textContent=shipping?won(shipping):'무료';$('#total').textContent=won(total+shipping);}
form.addEventListener('change',render);render();
async function json(r){if(!r.ok)throw Error('request');return r.json();}
const post=(url,body)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
async function init(){try{const c=await json(await (test?post('/api/admin/test-config',{}):fetch('/api/shop/config',{cache:'no-store'})));if(!test&&c.shippingFees){shippingFees=c.shippingFees;for(const key of ['jeju','remote']){$('#region').querySelector('option[value='+key+']').textContent=(key==='jeju'?'제주도':'도서산간')+' · '+won(shippingFees[key]);}render();}if(!test&&Number.isSafeInteger(c.prices?.sticker)&&c.prices.sticker>0){prices.sticker=c.prices.sticker;regular.sticker=c.prices.sticker;$('#sticker-price').textContent=won(c.prices.sticker);const radio=form.querySelector('input[value=sticker]');radio.disabled=false;if(!receipt&&params.get('book')==='sticker')radio.checked=true;render();}if(c.prices?.book1!==17820||c.prices?.book2!==17820||c.shipping!==0||!c.enabled)throw Error('inactive');if(!test){const p=await fetch('/api/shop/policy',{cache:'no-store'});if(!p.ok)throw Error('policy');$('#policy').textContent=await p.text();}config=c;status.textContent=test?'관리자 전용 · 배송 없음':'NICEPAY 통합 결제 · 회원가입 없이 주문하세요.';delivery.hidden=false;delivery.disabled=false;pay.disabled=false;pay.textContent=test?'검증 결제 17,820원':'간편결제 · 카드 결제하기';}catch{status.textContent='공식몰 결제 연결을 준비하고 있습니다. 잠시 후 다시 방문해 주세요.';pay.textContent='결제 준비 중';}}
function loadSDK(){if(typeof window.goPay==='function')return Promise.resolve();return sdkPromise||(sdkPromise=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://web.nicepay.co.kr/v3/webstd/js/nicepay-3.0.js';script.onload=()=>typeof window.goPay==='function'?resolve():reject(Error('SDK'));script.onerror=reject;document.head.append(script);}));}
window.nicepaySubmit=()=>HTMLFormElement.prototype.submit.call(pg);
window.nicepayClose=()=>{busy=false;pay.disabled=!config.enabled;error.textContent='결제창을 닫았습니다. 실제 승인 여부를 확인한 뒤 다시 시도해 주세요.';};
form.addEventListener('submit',async e=>{e.preventDefault();if(!config.enabled||busy)return;if(!test&&!validAddress()){searchAddress();addressMessage('배송 주소를 검색해 선택해 주세요.');return;}busy=true;pay.disabled=true;error.textContent='';try{const mobile=/Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);if(!mobile)await loadSDK();const payload=Object.fromEntries(new FormData(form));payload.qty=test?1:Number(payload.qty);payload.expectedAmount=prices[payload.sku]*payload.qty+(test?0:shippingFees[payload.region]||0);const response=await post(test?'/api/admin/test-create':'/api/shop/create',payload);if(response.status===429)throw Error('limit');if(response.status===409){config.enabled=false;throw Error('price');}if(response.status===400&&!test){const info=await response.clone().json().catch(()=>({}));if(info.error==='shipping_region')throw Error('shipping_region');}const r=await json(response);if(Number(r.fields?.Amt)!==payload.expectedAmount)throw Error('amount');pg.replaceChildren();for(const [name,value] of Object.entries(r.fields)){const input=document.createElement('input');input.type='hidden';input.name=name;input.value=String(value);pg.append(input);}if(mobile){pg.action='https://web.nicepay.co.kr/v3/v3Payment.jsp';pg.acceptCharset='euc-kr';HTMLFormElement.prototype.submit.call(pg);}else{pg.action='/api/shop/return';pg.acceptCharset='UTF-8';window.goPay(pg);}}catch(err){busy=false;pay.disabled=!config.enabled;error.textContent=err.message==='limit'?'주문 요청이 많습니다. 1분 후 다시 시도해 주세요.':err.message==='shipping_region'?'주소와 배송 지역이 일치하는지 확인해 주세요.':'결제창을 열지 못했습니다. 결제 승인 여부를 확인 후 새로고침해 주세요.';sdkPromise=undefined;}});
async function result(){const id=receipt;if(!id)return;const panel=$('#result');panel.hidden=false;panel.textContent='주문 결과 확인 중입니다.';try{const r=await json(await post('/api/shop/status',{order:id}));const messages={paid:'결제가 완료되었습니다.',preparing:'상품을 준비하고 있습니다.',shipped:'상품을 발송했습니다.',cancelled:'결제가 취소되었습니다.',failed:'결제가 완료되지 않았습니다.',pending:'아직 결제 승인이 확인되지 않았습니다.',review:'결제 확인 중입니다. 중복 결제하지 마세요.',approving:'결제 확인 중입니다. 중복 결제하지 마세요.'};const h=document.createElement('h2');h.textContent=(r.test?'[검증 · 발송 없음] ':'')+(messages[r.status]||'주문 상태 확인 중');const p=document.createElement('p');p.textContent='주문번호: '+id;const detail=document.createElement('p');detail.textContent=names[r.sku]+' × '+r.qty+(r.sku==='sticker'?'세트 (총 '+r.qty*2+'개)':'권')+' · '+won(r.amount)+(r.shipping?' · 추가 배송비 '+won(r.shipping):' · 무료배송');const note=document.createElement('p');note.textContent='주문번호를 보관해 주세요. 문의: bitterbooks@naver.com';panel.replaceChildren(h,p,detail,note);if(r.giftQty>0&&['paid','preparing','shipped'].includes(r.status)){const g=document.createElement('p');g.textContent='🎁 이놈 선생님 키링 '+r.giftQty+'개 무료 증정';g.className='gift-summary';panel.insertBefore(g,note);}if(r.tracking){const t=document.createElement('p');t.textContent='운송장: '+r.tracking;panel.append(t);}}catch{panel.textContent='주문 확인이 지연됩니다. 주문번호 '+id+'로 문의해 주세요.';}}
init();result();
})();
