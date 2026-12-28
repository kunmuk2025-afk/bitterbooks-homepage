import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../_worker.js';
const origin='https://shop.bitterbooks.com';
const env={SHOP_DB:{prepare(){throw Error('Public catalog must not access order DB');}},SHOP_ORIGIN:origin,ADMIN_ORIGIN:origin,SHOP_ENABLED:'true',SHOP_PG_APPROVED:'true',SHOP_LAUNCH_AUTHORIZED:'true',SHOP_POLICY_REVIEWED:'true',SHOP_JEJU_FEE:'3000',SHOP_REMOTE_FEE:'5000',STICKER_PRICE:'4950',STICKER_PRICE_CONFIRMED:'true',SHOP_POLICY:'<script>alert(1)</script> '+ '현행 판매 정책 '.repeat(20),NICEPAY_MID:'SR0te0002m',NICEPAY_MERCHANT_KEY:'mock-private-key-never-render-0123456789',ACCESS_AUD:'mock-secret-audience',ACCESS_ISSUER:'https://mock.cloudflareaccess.com',ADMIN_EMAIL:'admin@example.test',ORDER_MAIL_SERVICE:{fetch(){throw Error('Public catalog must not send email');}}};
const call=(path,opts={},overrides={})=>worker.fetch(new Request(origin+path,opts),{...env,...overrides},{});
const readSchema=body=>JSON.parse(body.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)[1]);
test('public product detail HTML exposes exact product, current offer, gift, canonical and real checkout links without JavaScript',async()=>{
 for(const [slug,sku,price,isbn] of [['my-fingers-kongs-toes','book1',17820,'9791199322219'],['mr-inom','book2',17820,'9791199322226'],['inom-stop-sticker','sticker',4950,null]]){
  const r=await call('/products/'+slug);assert.equal(r.status,200);const body=await r.text();const s=readSchema(body);assert.equal(s.sku,sku);assert.equal(s.offers.price,price);assert.equal(s.offers.priceCurrency,'KRW');assert.equal(s.offers.availability,'https://schema.org/InStock');assert.equal(s.offers.shippingDetails.shippingRate.maxValue,5000);assert.equal(s.url,origin+'/products/'+slug);assert.match(body,/name="robots" content="index,follow/);assert(body.includes('name="book" value="'+sku+'"'));assert(body.includes('name="qty"'));assert(body.includes('/shop?book='+sku));assert(body.includes('제주 3,000원 · 도서산간 5,000원'));assert(!body.includes(env.NICEPAY_MERCHANT_KEY));assert(!body.includes(env.ADMIN_EMAIL));if(isbn){assert.equal(s.gtin13,isbn);assert.equal(s.isbn,isbn);assert.equal(s.offers.priceSpecification.price,19800);assert(body.includes('키링 1개 무료 증정'));}else{assert(!('gtin13'in s));assert(body.includes('총 2개'));}
 }
 const r=await call('/products');assert.equal(r.status,200);assert.equal(readSchema(await r.text()).itemListElement.length,3);
 assert.equal((await call('/products/does-not-exist')).status,404);assert.equal((await call('/feeds/does-not-exist')).status,404);assert.equal((await call('/products/mr-inom/')).status,308);
});
test('discovery feeds and checkout quote reflect backend prices and shipping; read-only requests cannot create orders',async()=>{
 const cfg=await(await call('/api/shop/config')).json(),data=await(await call('/api/shop/catalog')).json();assert.deepEqual(data.shippingFees,cfg.shippingFees);assert.equal(data.products.length,3);for(const p of data.products){assert.equal(p.price,cfg.prices[p.sku]);assert.equal(p.availableForOrder,true);}
 const openai=(await(await call('/feeds/openai.jsonl')).text()).trim().split('\n').map(JSON.parse);assert.equal(openai.length,3);assert.equal(openai[0].price,'19800 KRW');assert.equal(openai[0].sale_price,'17820 KRW');assert.equal(openai[2].price,'4950 KRW');assert(openai.every(p=>p.target_countries[0]==='KR'&&p.is_eligible_checkout===false&&p.is_ads_eligible===false));
 const google=await(await call('/feeds/google.xml')).text();assert.equal((google.match(/<item>/g)||[]).length,3);assert.match(google,/<g:gtin>9791199322219<\/g:gtin>/);assert.match(google,/<g:sale_price>17820 KRW<\/g:sale_price>/);assert.match(google,/<g:price>5000 KRW<\/g:price>/);
 for(const [sku,qty,region,total,items,gifts] of [['book1',2,'mainland',35640,2,2],['book2',1,'jeju',20820,1,1],['sticker',2,'remote',14900,4,0]]){const q=await(await call(`/api/shop/quote?sku=${sku}&qty=${qty}&region=${region}`)).json();assert.equal(q.total,total);assert.equal(q.itemsDelivered,items);assert.equal(q.giftQuantity,gifts);assert.equal(q.checkoutUrl,`${origin}/shop?book=${sku}&qty=${qty}`);}
 assert.equal((await call('/api/shop/quote?sku=book1&qty=6')).status,400);assert.equal((await call('/api/shop/quote?sku=book1&region=__proto__')).status,400);assert.equal((await call('/api/shop/catalog',{method:'POST'})).status,405);assert.equal((await call('/api/shop/quote',{method:'POST'})).status,405);assert.equal((await call('/products/mr-inom',{method:'HEAD'})).status,200);assert.equal(await(await call('/products/mr-inom',{method:'HEAD'})).text(),'');
});
test('closed store fails closed consistently, unconfirmed sticker price is never published and policy escapes text',async()=>{
 const disabled={SHOP_ENABLED:'false'};let body=await(await call('/products/mr-inom',{},disabled)).text();assert.equal(readSchema(body).offers.availability,'https://schema.org/OutOfStock');assert(!body.includes('class="buy-form"'));assert.equal((await call('/api/shop/quote?sku=book2',{},disabled)).status,409);const data=await(await call('/api/shop/catalog',{},disabled)).json();assert(data.products.every(p=>!p.availableForOrder));
 const unconfirmed={STICKER_PRICE_CONFIRMED:'false'};const sticker=readSchema(await(await call('/products/inom-stop-sticker',{},unconfirmed)).text());assert(!('offers'in sticker));assert.equal((await(await call('/feeds/openai.jsonl',{},unconfirmed)).text()).trim().split('\n').length,2);
 const changed=await(await call('/api/shop/quote?sku=sticker&qty=1&region=jeju',{},{STICKER_PRICE:'7000',SHOP_JEJU_FEE:'4000'})).json();assert.equal(changed.total,11000);
 const policy=await(await call('/policies')).text();assert(policy.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));assert(!policy.includes('<script>alert(1)</script>'));assert(!policy.includes(env.NICEPAY_MERCHANT_KEY));
});

test('mixed cart quote uses the same prices, one delivery fee, gift and checkout parameters',async()=>{
 const r=await call('/api/shop/quote?book1=2&book2=1&sticker=2&region=jeju');assert.equal(r.status,200);const q=await r.json();
 assert.equal(q.total,66360);assert.equal(q.shippingFee,3000);assert.equal(q.giftQuantity,3);assert.equal(q.items.length,3);assert.equal(q.items[2].itemsDelivered,4);
 assert.equal(q.checkoutUrl,origin+'/shop?book1=2&book2=1&sticker=2');
 for(const query of ['book1=0','book1=6','book1=1&book1=2','book1=1&sku=book2','book1=1&region=constructor'])assert.equal((await call('/api/shop/quote?'+query)).status,400);
 assert.equal((await call('/api/shop/quote?book1=1&sticker=1',{},{STICKER_PRICE_CONFIRMED:'false'})).status,409);
});
