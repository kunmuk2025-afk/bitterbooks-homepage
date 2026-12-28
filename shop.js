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
const quantities=Object.fromEntries([...form.querySelectorAll('select[data-sku]')].map(el=>[el.dataset.sku,el]));
const skuKeys=Object.keys(quantities);
function initialQty(sku){
 if(test)return sku==='book1'?1:0;
 if(receipt)return sku==='book1'?1:0;
 if(skuKeys.some(k=>params.has(k)))return /^[0-5]$/.test(params.get(sku)||'')?Number(params.get(sku)):0;
 const target=Object.hasOwn(names,params.get('book'))?params.get('book'):'book1';
 return sku===target?(/^[1-5]$/.test(params.get('qty')||'')?Number(params.get('qty')):1):0;
}
for(const sku of skuKeys)quantities[sku].value=String(initialQty(sku));
function selectedItems(){return skuKeys.filter(sku=>Object.hasOwn(prices,sku)&&Number(quantities[sku].value)>0).map(sku=>({sku,qty:Number(quantities[sku].value)}));}
if(test){$('#gift-promo').hidden=true;$('#gift-summary').hidden=true;$('#address-picker').hidden=true;const back=document.createElement('a');back.href='/shop-admin';back.textContent='← 관리자 대시보드';document.querySelector('main').prepend(back);$('#region').disabled=true;$('#region').closest('label').hidden=true;document.querySelector('.sticker-card').hidden=true;document.querySelector('[data-product=book2]').hidden=true;document.querySelector('h1').textContent='관리자 결제 검증';document.querySelector('.intro').textContent='실제 17,820원 결제 후 취소 검증 · 배송 없음';document.querySelector('.cart-guide').hidden=true;quantities.book1.disabled=true;quantities.book2.disabled=true;for(const el of delivery.querySelectorAll('input:not([name=tel]):not([name=agree])')){el.disabled=true;const label=el.closest('label');if(label)label.hidden=true;}delivery.querySelector('details').hidden=true;delivery.querySelector('.agree').lastChild.textContent=' 실제 관리자 결제 및 취소 검증을 진행합니다. 발송하지 않습니다.';}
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
function render(){
 const items=selectedItems(),total=items.reduce((n,i)=>n+prices[i.sku]*i.qty,0),list=items.reduce((n,i)=>n+regular[i.sku]*i.qty,0),shipping=items.length&&!test?shippingFees[$('#region').value]||0:0;
 const count=items.reduce((n,i)=>n+i.qty,0),gifts=items.filter(i=>i.sku!=='sticker').reduce((n,i)=>n+i.qty,0),stickers=items.find(i=>i.sku==='sticker')?.qty||0;
 for(const sku of skuKeys)quantities[sku].closest('.book').classList.toggle('selected',items.some(i=>i.sku===sku));
 $('#cart-count').textContent=count?items.length+'종 · '+count+'개 선택 (결제 수량)':'상품을 하나 이상 선택해 주세요.';
 const summary=$('#cart-summary');summary.replaceChildren();
 for(const i of items){const li=document.createElement('li'),name=document.createElement('span'),amount=document.createElement('strong');name.textContent=names[i.sku]+' × '+i.qty+(i.sku==='sticker'?'세트':'권');amount.textContent=won(prices[i.sku]*i.qty);li.append(name,amount);summary.append(li);}
 $('#subtotal').textContent=won(list);$('#discount-total').textContent=list===total?'0원':'−'+won(list-total);
 const gift=$('#gift-summary');gift.hidden=test||!gifts;if(!gift.hidden)gift.textContent='🎁 이놈 선생님 키링 '+gifts+'개 무료 증정';
 const sticker=$('#sticker-summary');sticker.hidden=!stickers;if(stickers)sticker.textContent='🎁 스티커 1+1 · 총 '+stickers*2+'개 배송';
 $('#shipping-total').textContent=shipping?won(shipping):'무료';$('#total').textContent=won(total+shipping);
 pay.disabled=!config.enabled||busy||!items.length;
}
form.addEventListener('change',render);render();
async function json(r){if(!r.ok)throw Error('request');return r.json();}
const post=(url,body)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
async function init(){try{const c=await json(await (test?post('/api/admin/test-config',{}):fetch('/api/shop/config',{cache:'no-store'})));if(!test&&c.shippingFees){shippingFees=c.shippingFees;for(const key of ['jeju','remote']){$('#region').querySelector('option[value='+key+']').textContent=(key==='jeju'?'제주도':'도서산간')+' · '+won(shippingFees[key]);}render();}if(!test&&Number.isSafeInteger(c.prices?.sticker)&&c.prices.sticker>0){prices.sticker=c.prices.sticker;regular.sticker=c.prices.sticker;$('#sticker-price').textContent=won(c.prices.sticker);quantities.sticker.disabled=false;render();}if(c.prices?.book1!==17820||c.prices?.book2!==17820||c.shipping!==0||!c.enabled)throw Error('inactive');if(!test){const p=await fetch('/api/shop/policy',{cache:'no-store'});if(!p.ok)throw Error('policy');$('#policy').textContent=await p.text();}config=c;status.textContent=test?'관리자 전용 · 배송 없음':'NICEPAY 통합 결제 · 회원가입 없이 주문하세요.';delivery.hidden=false;delivery.disabled=false;render();pay.textContent=test?'검증 결제 17,820원':'간편결제 · 카드 결제하기';}catch{status.textContent='공식몰 결제 연결을 준비하고 있습니다. 잠시 후 다시 방문해 주세요.';pay.textContent='결제 준비 중';}}
function loadSDK(){if(typeof window.goPay==='function')return Promise.resolve();return sdkPromise||(sdkPromise=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://web.nicepay.co.kr/v3/webstd/js/nicepay-3.0.js';script.onload=()=>typeof window.goPay==='function'?resolve():reject(Error('SDK'));script.onerror=reject;document.head.append(script);}));}
window.nicepaySubmit=()=>HTMLFormElement.prototype.submit.call(pg);
window.nicepayClose=()=>{busy=false;$('#cart-items').disabled=false;delivery.disabled=false;render();error.textContent='결제창을 닫았습니다. 실제 승인 여부를 확인한 뒤 다시 시도해 주세요.';};
form.addEventListener('submit',async e=>{e.preventDefault();const items=selectedItems();if(!config.enabled||busy||!items.length)return;if(!test&&!validAddress()){searchAddress();addressMessage('배송 주소를 검색해 선택해 주세요.');return;}
 const payload=Object.fromEntries(new FormData(form));if(test){payload.sku='book1';payload.qty=1;}else payload.items=items;
 payload.expectedAmount=items.reduce((n,i)=>n+prices[i.sku]*i.qty,0)+(test?0:shippingFees[payload.region]||0);
 busy=true;render();$('#cart-items').disabled=true;delivery.disabled=true;error.textContent='';
 try{const mobile=/Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);if(!mobile)await loadSDK();const response=await post(test?'/api/admin/test-create':'/api/shop/create',payload);if(response.status===429)throw Error('limit');if(response.status===409){config.enabled=false;throw Error('price');}if(response.status===400&&!test){const info=await response.clone().json().catch(()=>({}));if(info.error==='shipping_region')throw Error('shipping_region');}const r=await json(response);if(Number(r.fields?.Amt)!==payload.expectedAmount)throw Error('amount');pg.replaceChildren();for(const [name,value] of Object.entries(r.fields)){const input=document.createElement('input');input.type='hidden';input.name=name;input.value=String(value);pg.append(input);}if(mobile){pg.action='https://web.nicepay.co.kr/v3/v3Payment.jsp';pg.acceptCharset='euc-kr';HTMLFormElement.prototype.submit.call(pg);}else{pg.action='/api/shop/return';pg.acceptCharset='UTF-8';window.goPay(pg);}}catch(err){busy=false;$('#cart-items').disabled=false;delivery.disabled=false;render();error.textContent=err.message==='limit'?'주문 요청이 많습니다. 1분 후 다시 시도해 주세요.':err.message==='shipping_region'?'주소와 배송 지역이 일치하는지 확인해 주세요.':'결제창을 열지 못했습니다. 결제 승인 여부를 확인 후 새로고침해 주세요.';sdkPromise=undefined;}});
async function result(){const id=receipt;if(!id)return;const panel=$('#result');panel.hidden=false;panel.textContent='주문 결과 확인 중입니다.';try{const r=await json(await post('/api/shop/status',{order:id}));const messages={paid:'결제가 완료되었습니다.',preparing:'상품을 준비하고 있습니다.',shipped:'상품을 발송했습니다.',cancelled:'결제가 취소되었습니다.',failed:'결제가 완료되지 않았습니다.',pending:'아직 결제 승인이 확인되지 않았습니다.',review:'결제 확인 중입니다. 중복 결제하지 마세요.',approving:'결제 확인 중입니다. 중복 결제하지 마세요.'};const h=document.createElement('h2');h.textContent=(r.test?'[검증 · 발송 없음] ':'')+(messages[r.status]||'주문 상태 확인 중');const p=document.createElement('p');p.textContent='주문번호: '+id;const detail=document.createElement('p');const items=r.items||[{sku:r.sku,qty:r.qty}];detail.textContent=items.map(i=>names[i.sku]+' × '+i.qty+(i.sku==='sticker'?'세트 (총 '+i.qty*2+'개)':'권')).join(' / ')+' · '+won(r.amount)+(r.shipping?' · 추가 배송비 '+won(r.shipping):' · 무료배송');const note=document.createElement('p');note.textContent='주문번호를 보관해 주세요. 문의: bitterbooks@naver.com';panel.replaceChildren(h,p,detail,note);if(r.giftQty>0&&['paid','preparing','shipped'].includes(r.status)){const g=document.createElement('p');g.textContent='🎁 이놈 선생님 키링 '+r.giftQty+'개 무료 증정';g.className='gift-summary';panel.insertBefore(g,note);}if(r.tracking){const t=document.createElement('p');t.textContent='운송장: '+r.tracking;panel.append(t);}}catch{panel.textContent='주문 확인이 지연됩니다. 주문번호 '+id+'로 문의해 주세요.';}}
init();result();
})();
