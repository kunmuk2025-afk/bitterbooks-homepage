// Public discovery surfaces. Deliberately no access to orders, customer data or PG credentials.
import {publicShopConfig, publicShopPolicy, cartPrice} from './shop-api.js';

const ORIGIN = 'https://shop.bitterbooks.com';
const HOME = 'https://www.bitterbooks.com/';
const schema = 'https://schema.org/';
const policyUrl = ORIGIN + '/policies';
const seller = '비터북스 공식몰';
const products = Object.freeze([
  {sku:'book1', slug:'my-fingers-kongs-toes', title:'내 손가락 콩이 발가락', regular:19800, isbn:'9791199322219', date:'2025-08-18', pages:44, image:'book1-cover', series:'BITTER BOOKS 01', category:'그림책',
   description:'손가락을 빠는 습관을 가진 아이의 마음을 이야기로 만나는 감각 그림책입니다. 여자아이와 강아지 콩이의 이야기에 쓴맛 체험을 연결하여 보호자와 아이가 일상 속 습관에 대해 이야기할 수 있도록 구성했습니다.',
   question:'손가락 빠는 습관을 주제로 아이와 함께 읽을 그림책을 찾으시나요?', answer:'아이의 마음과 행동을 먼저 이해하고, 그림책을 읽은 뒤 함께 이야기하는 활동에 활용할 수 있습니다. 특정 행동의 개선을 보장하는 치료 제품은 아닙니다.'},
  {sku:'book2', slug:'mr-inom', title:'이놈 선생님', regular:19800, isbn:'9791199322226', date:'2025-12-17', pages:48, image:'book2-cover', series:'BITTER BOOKS 02', category:'그림책',
   description:'이놈 선생님과 동물 친구들이 일상에서 만나는 행동을 유쾌하게 돌아보는 감각 그림책입니다. 쓴맛 체험 스티커를 포함하며 보호자와 아이가 행동의 원인과 결과를 함께 생각하고 대화할 계기를 제공합니다.',
   question:'아이와 생활 습관, 스스로 멈추고 생각하기를 이야기할 책을 찾으시나요?', answer:'재미있는 장면을 함께 읽고 책의 사용 안내에 따라 체험하며 아이의 생각을 들어볼 수 있습니다. 체험은 강요하지 않고 아이의 반응에 맞춰 주세요.'},
  {sku:'sticker', slug:'inom-stop-sticker', title:'이놈 선생님 멈춤 스티커 (1+1)', image:'inom-stop-sticker', series:'BITTER BOOKS GOODS', category:'교육용 스티커',
   description:'이놈 선생님 캐릭터와 함께 생활 속 행동을 생각해 보도록 만든 쓴맛 스티커입니다. 공식몰 오픈 행사로 한 상품을 구입하면 동일 상품 한 개를 추가로 증정합니다.',
   question:'이놈 선생님 스티커 1+1은 어떤 구성인가요?', answer:'결제 수량 1은 유료 상품 한 개와 동일 상품 한 개를 더한 1+1 세트(총 두 개의 상품)입니다. 포장에 표시된 사용 안내를 따라 주세요.'}
]);
const url = p => ORIGIN + '/products/' + p.slug;
const image = p => ORIGIN + '/assets/' + p.image + '.webp';
const feedImage = p => ORIGIN + '/assets/' + p.image + '-feed.jpg';
const checkout = p => ORIGIN + '/shop?book=' + p.sku;
const won = n => Number.isSafeInteger(n) ? n.toLocaleString('ko-KR') + '원' : '확인 중';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeJson = x => JSON.stringify(x).replace(/</g,'\\u003c');
const positive = n => Number.isSafeInteger(n) && n > 0;
const availability = (p,c) => c.enabled && positive(c.prices[p.sku]);
const promo = p => p.isbn ? '도서 1권당 이놈 선생님 키링 1개 무료 증정' : '1개 구매 시 동일 상품 1개 추가 증정 (총 2개)';
const shippingText = c => c.shippingFees ? `일반 지역 무료배송 · 제주 ${won(c.shippingFees.jeju)} · 도서산간 ${won(c.shippingFees.remote)}` : '배송비는 주문 시 확인해 주세요.';
const fullDescription = (p,c) => `${p.description} ${promo(p)}. ${shippingText(c)}.`;
const headers = {'Cache-Control':'public, max-age=0, must-revalidate','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Strict-Transport-Security':'max-age=31536000','Content-Security-Policy':"default-src 'none'; img-src 'self'; style-src 'self'; script-src 'none'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'"};
function response(body,type,status=200,extra={}) {return new Response(body,{status,headers:{...headers,'Content-Type':type,...extra}});}
const html = (body,status=200) => response(body,'text/html; charset=utf-8',status);
const json = (body,status=200) => response(JSON.stringify(body),'application/json; charset=utf-8',status);
const text = (body,type='text/plain; charset=utf-8') => response(body,type);
const company = {'@type':'Organization','@id':HOME+'#organization',name:'비터북스',legalName:'주식회사 건묵',url:HOME};
function productSchema(p,c){
 const amount=c.prices[p.sku];
 const data={'@context':schema,'@type':p.isbn?['Product','Book']:'Product','@id':url(p)+'#product',url:url(p),name:p.title,description:fullDescription(p,c),image:[feedImage(p)],sku:p.sku,brand:{'@type':'Brand',name:'비터북스'},category:p.category,additionalProperty:[{'@type':'PropertyValue',name:'공식몰 구매 혜택',value:promo(p)},{'@type':'PropertyValue',name:'지역별 배송비',value:shippingText(c)}]};
 if(p.isbn)Object.assign(data,{isbn:p.isbn,gtin13:p.isbn,bookFormat:schema+'Hardcover',inLanguage:'ko',datePublished:p.date,numberOfPages:p.pages,author:{'@type':'Organization',name:'건묵'},illustrator:{'@type':'Person',name:'김소영'},publisher:company});
 if(positive(amount)){
  data.offers={'@type':'Offer',url:url(p),price:amount,priceCurrency:'KRW',availability:schema+(availability(p,c)?'InStock':'OutOfStock'),itemCondition:schema+'NewCondition',seller:company};
  if(p.regular&&amount<p.regular)data.offers.priceSpecification={'@type':'UnitPriceSpecification',price:p.regular,priceCurrency:'KRW',priceType:schema+'StrikethroughPrice'};
  // Google doesn't currently interpret Korean regional shipping codes. Describe the range, never claim free shipping nationwide.
  if(c.shippingFees)data.offers.shippingDetails={'@type':'OfferShippingDetails',shippingDestination:{'@type':'DefinedRegion',addressCountry:'KR'},shippingRate:{'@type':'MonetaryAmount',currency:'KRW',minValue:0,maxValue:Math.max(c.shippingFees.jeju,c.shippingFees.remote)}};
  if(c.policyAvailable)data.offers.hasMerchantReturnPolicy={'@type':'MerchantReturnPolicy',applicableCountry:'KR',merchantReturnLink:policyUrl};
 }
 return data;
}
function layout({title,description,path,body,structured,ogImage,noindex=false}){
 const canonical=ORIGIN+path;
 return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | 비터북스 공식몰</title><meta name="description" content="${esc(description)}"><meta name="robots" content="${noindex?'noindex,follow':'index,follow,max-image-preview:large'}"><link rel="canonical" href="${canonical}"><meta property="og:type" content="website"><meta property="og:title" content="${esc(title)} | 비터북스"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${canonical}">${ogImage?`<meta property="og:image" content="${ogImage}">`:''}<link rel="icon" href="/favicon.ico"><link rel="stylesheet" href="/catalog.css?v=20261228"><link rel="alternate" type="application/json" title="비터북스 공개 상품 데이터" href="/api/shop/catalog">${structured?`<script type="application/ld+json">${safeJson(structured)}</script>`:''}</head><body><a class="skip" href="#main">본문으로 바로가기</a><header><div class="bar"><a class="brand" href="${HOME}">BITTER BOOKS <small>비터북스</small></a><nav aria-label="주요 메뉴"><a href="/products">전체 상품</a><a href="/shop">공식몰 구매하기 →</a></nav></div></header><main id="main">${body}</main><footer><div><strong>BITTER BOOKS · 비터북스 공식몰</strong><p>판매자: 주식회사 건묵 · 대표 노현민 · 사업자등록번호 122-86-49985</p><p>통신판매업신고 제2025-용인기흥-02468호 · 출판사 신고 제2025-000099호</p><p>경기도 용인시 기흥구 동백죽전대로 444, 6층 씨608-디68호 쥬네브(중동)</p><p><a href="/policies">배송·교환·환불 및 개인정보 안내</a> · <a href="mailto:bitterbooks@naver.com">고객 문의</a> · <a href="${HOME}">브랜드 홈페이지</a></p></div></footer></body></html>`;
}
function priceHtml(p,c){const amt=c.prices[p.sku];return positive(amt)?`${p.regular&&amt<p.regular?`<span class="list-price">정가 <del>${won(p.regular)}</del></span><b class="discount">${Math.round(100*(1-amt/p.regular))}%</b> `:''}<strong class="price">${won(amt)}</strong>`:'<strong>가격 확인 중</strong>';}
function statusHtml(p,c){return `<p class="status ${availability(p,c)?'available':''}">${availability(p,c)?'판매 중 · 비회원 구매 가능':'현재 주문을 받을 수 없습니다'}</p>`;}
const safety = '만 3세 이상 권장 · 보호자와 함께 사용 · 식용 제품이 아닙니다. 책 및 포장의 사용 안내를 확인하고 체험을 강요하지 마세요. 스티커를 떼어 삼키지 않도록 살펴주세요.';
function card(p,c){return `<article class="card"><a href="${url(p)}"><img src="${image(p)}" alt="${esc(p.title)} ${p.isbn?'표지':'상품 이미지'}" loading="lazy"><p class="eyebrow">${p.series}</p><h2>${esc(p.title)}</h2></a><p>${priceHtml(p,c)}</p><p class="benefit">${esc(promo(p))}</p>${statusHtml(p,c)}<a class="secondary" href="${url(p)}">상품 자세히 보기 →</a></article>`;}
function collection(c){return layout({title:'공식몰 상품 목록',description:'비터북스 출판사 공식몰. 감각 그림책 2종과 이놈 선생님 멈춤 스티커. 도서 10% 할인, 키링 증정, 스티커 1+1, 일반 지역 무료배송.',path:'/products',structured:{'@context':schema,'@type':'ItemList',itemListElement:products.map((p,i)=>({'@type':'ListItem',position:i+1,url:url(p)}))},body:`<p class="eyebrow">BITTER BOOKS OFFICIAL SHOP</p><h1>마음에 드는 이야기를<br>우리 집으로.</h1><p class="lead">손끝으로 느끼고 마음에 오래 기억하는 감각 동화책과 캐릭터 상품을 출판사 공식몰에서 만나보세요.</p><p class="shipping">${esc(shippingText(c))}</p><div class="grid">${products.map(p=>card(p,c)).join('')}</div><section class="info"><h2>어떤 상품을 고르면 좋을까요?</h2><p>손가락 빠는 습관을 주제로 함께 읽을 그림책은 <a href="${url(products[0])}">내 손가락 콩이 발가락</a>, 생활 습관과 행동에 관해 이야기할 그림책은 <a href="${url(products[1])}">이놈 선생님</a>을 만나보세요. <a href="${url(products[2])}">이놈 선생님 멈춤 스티커</a>는 별도로 구매할 수 있습니다.</p><p>${safety}</p></section>`});}
function detail(p,c){const amount=c.prices[p.sku];return layout({title:`${p.title}${positive(amount)?' · '+won(amount):''}`,description:fullDescription(p,c),path:'/products/'+p.slug,structured:productSchema(p,c),ogImage:feedImage(p),body:`<nav class="crumb" aria-label="현재 위치"><a href="/products">전체 상품</a> / ${esc(p.title)}</nav><article class="detail"><div class="picture"><img src="${image(p)}" alt="${esc(p.title)} ${p.isbn?'표지':'상품 이미지'}"></div><div class="copy"><p class="eyebrow">${p.series} · 출판사 직접 판매</p><h1>${esc(p.title)}</h1><p class="lead">${esc(p.description)}</p><p>${priceHtml(p,c)}</p>${statusHtml(p,c)}<div class="benefit-box">${p.isbn?'<img src="/assets/inom-keyring.webp" alt="이놈 선생님 키링 디자인" width="90" height="82">':''}<div><strong>공식몰 구매 혜택</strong><p>${esc(promo(p))}</p></div></div><dl class="facts"><div><dt>배송비</dt><dd>${esc(shippingText(c))}</dd></div><div><dt>구매 방법</dt><dd>회원가입 없이 NICEPAY 카드·간편결제</dd></div>${p.isbn?`<div><dt>ISBN</dt><dd>${p.isbn}</dd></div><div><dt>출판 정보</dt><dd>건묵 글 · 김소영 그림 · ${p.date} 발행 · ${p.pages}쪽 · 양장</dd></div>`:''}</dl>${availability(p,c)?`<form class="buy-form" action="/shop" method="get"><input type="hidden" name="book" value="${p.sku}"><label for="qty">${p.isbn?'수량 (권)':'수량 (1+1 세트)'}</label><select name="qty" id="qty">${[1,2,3,4,5].map(n=>`<option value="${n}">${n}</option>`).join('')}</select><button class="buy" type="submit">공식몰 구매하기 →</button></form><p class="direct"><a href="${checkout(p)}">1${p.isbn?'권':'세트'} 바로 주문하기</a> · 다른 상품도 함께 선택할 수 있으며, 결제 전 배송지와 최종 금액을 확인합니다.</p>`:''}<p><a href="/policies">배송·교환·환불 조건 확인</a></p></div></article><section class="info"><h2>${esc(p.question)}</h2><p>${esc(p.answer)}</p><h2>사용 및 안전 안내</h2><p>${safety}</p><h2>공식몰 구매 시 총 결제금액은?</h2><p>${positive(amount)&&c.shippingFees?`1${p.isbn?'권':'세트'} 기준 일반 지역 ${won(amount)}, 제주 ${won(amount+c.shippingFees.jeju)}, 도서산간 ${won(amount+c.shippingFees.remote)}입니다. ${esc(promo(p))}.`:'현재 구매 가능 여부와 결제 금액을 확인해 주세요.'}</p></section><section class="more"><h2>다른 비터북스 상품</h2><div class="grid">${products.filter(q=>q!==p).map(q=>card(q,c)).join('')}</div></section>`});}
function publicData(c){return {seller:{name:seller,website:HOME,store:ORIGIN+'/products'},currency:'KRW',country:'KR',shippingFees:c.shippingFees,policyUrl,checkout:{mode:'merchant_website',payment:'NICEPAY 카드·간편결제',requiresCustomerApproval:true,quantityMin:1,quantityMax:5,mixedCart:true,cartQuoteUrl:ORIGIN+'/api/shop/quote?book1=1&book2=1&sticker=1&region=mainland'},products:products.map(p=>({sku:p.sku,name:p.title,isbn:p.isbn??null,url:url(p),imageUrl:feedImage(p),description:p.description,regularPrice:p.regular??c.prices[p.sku]??null,price:c.prices[p.sku]??null,availableForOrder:availability(p,c),promotion:promo(p),quantityPerPurchase:p.isbn?1:2,giftQuantityPerPurchase:p.isbn?1:0,checkoutUrl:checkout(p)}))};}
function quote(u,c){
 const q=u.searchParams,region=q.get('region')??'mainland',mixed=products.some(p=>q.has(p.sku));
 const invalid=()=>json({error:'invalid_quote',allowedRegions:['mainland','jeju','remote'],quantityMin:1,quantityMax:5},400);
 if(!c.shippingFees||!Object.hasOwn(c.shippingFees,region)||q.getAll('region').length>1)return invalid();
 const shippingFee=c.shippingFees[region],notice='최종 배송 지역과 결제금액은 공식몰 주문 시 다시 확인합니다.';
 if(mixed){
  if(q.has('sku')||q.has('qty'))return invalid();
  const requested=[];
  for(const p of products){const raw=q.get(p.sku)??'0';if(!/^[0-5]$/.test(raw)||q.getAll(p.sku).length>1)return invalid();if(Number(raw))requested.push({sku:p.sku,qty:Number(raw)});}
  if(!requested.length)return invalid();
  if(requested.some(i=>!availability(products.find(p=>p.sku===i.sku),c)))return json({error:'not_available'},409);
  const priced=cartPrice(requested,shippingFee,c.prices),items=priced.items.map(i=>({sku:i.sku,name:products.find(p=>p.sku===i.sku).title,quantity:i.qty,unitPrice:i.unitPrice,giftQuantity:i.giftQty,itemsDelivered:i.sku==='sticker'?i.qty*2:i.qty}));
  return json({items,shippingFee,region,currency:'KRW',total:priced.amount,giftQuantity:items.reduce((n,i)=>n+i.giftQuantity,0),checkoutUrl:ORIGIN+'/shop?'+new URLSearchParams(requested.map(i=>[i.sku,String(i.qty)])),notice});
 }
 const p=products.find(p=>p.sku===q.get('sku')),rawQty=q.get('qty')??'1';
 if(!p||!/^[1-5]$/.test(rawQty)||q.getAll('qty').length>1||q.getAll('sku').length>1)return invalid();
 if(!availability(p,c))return json({error:'not_available'},409);
 const quantity=Number(rawQty),unitPrice=c.prices[p.sku],priced=cartPrice([{sku:p.sku,qty:quantity}],shippingFee,c.prices);
 return json({sku:p.sku,name:p.title,quantity,unitPrice,shippingFee,region,currency:'KRW',total:priced.amount,giftQuantity:p.isbn?quantity:0,itemsDelivered:p.isbn?quantity:quantity*2,checkoutUrl:checkout(p)+'&qty='+quantity,notice});
}
function openaiFeed(c){return products.filter(p=>positive(c.prices[p.sku])).map(p=>JSON.stringify({item_id:p.sku,title:p.title,description:fullDescription(p,c),url:url(p),brand:'비터북스',seller_name:seller,seller_url:HOME,image_url:feedImage(p),price:`${p.regular??c.prices[p.sku]} KRW`,...(p.regular&&c.prices[p.sku]<p.regular?{sale_price:`${c.prices[p.sku]} KRW`}:{}),availability:availability(p,c)?'in_stock':'out_of_stock',target_countries:['KR'],store_country:'KR',condition:'new',...(p.isbn?{gtin:p.isbn}:{}),return_policy:policyUrl,is_eligible_checkout:false,is_ads_eligible:false})).join('\n')+'\n';}
function googleFeed(c){const tags=(k,v)=>`<g:${k}>${esc(v)}</g:${k}>`;return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>비터북스 공식몰</title><link>${ORIGIN}/products</link><description>비터북스 공식 상품 피드</description>${products.filter(p=>positive(c.prices[p.sku])).map(p=>`<item>${tags('id',p.sku)}<title>${esc(p.title)}</title><description>${esc(p.description)}</description><link>${url(p)}</link>${tags('image_link',feedImage(p))}${tags('availability',availability(p,c)?'in_stock':'out_of_stock')}${tags('price',(p.regular??c.prices[p.sku])+' KRW')}${p.regular&&c.prices[p.sku]<p.regular?tags('sale_price',c.prices[p.sku]+' KRW'):''}${tags('condition','new')}${tags('brand','비터북스')}${p.isbn?tags('gtin',p.isbn):''}${tags('product_type',p.category)}${c.shippingFees?`<g:shipping><g:country>KR</g:country><g:price>${Math.max(c.shippingFees.jeju,c.shippingFees.remote)} KRW</g:price></g:shipping>`:''}</item>`).join('')}</channel></rss>`;}
const paths=new Set(['/products','/policies','/feeds/google.xml','/feeds/openai.jsonl','/api/shop/catalog','/api/shop/quote']);
export function isPublicCatalogPath(path){return paths.has(path)||path.startsWith('/products/')||path.startsWith('/feeds/');}
export function publicCatalogResponse(request,env){
 const u=new URL(request.url);if(u.origin!==ORIGIN)return html('<h1>Not found</h1>',404);
 if(!['GET','HEAD'].includes(request.method))return response('Method not allowed','text/plain; charset=utf-8',405,{Allow:'GET, HEAD'});
 const c={...publicShopConfig(env,request),policyAvailable:!!publicShopPolicy(env)};let r;
 if(u.pathname==='/products')r=html(collection(c));
 else if(u.pathname==='/policies'){const policy=publicShopPolicy(env);r=html(layout({title:'구매 약관 · 배송/교환/환불 · 개인정보 처리 안내',description:'비터북스 공식몰의 판매 조건 및 고객 개인정보 처리 안내',path:'/policies',body:`<p class="eyebrow">BITTER BOOKS SHOP POLICY</p><h1>구매 및 배송 안내</h1><p class="shipping">${esc(shippingText(c))}</p><pre class="policy">${esc(policy||'판매 약관 및 개인정보 처리 안내를 준비하고 있습니다.')}</pre><a class="secondary" href="/products">상품으로 돌아가기</a>`}));}
 else if(u.pathname==='/api/shop/catalog')r=json(publicData(c));
 else if(u.pathname==='/api/shop/quote')r=quote(u,c);
 else if(u.pathname==='/feeds/google.xml')r=text(googleFeed(c),'application/rss+xml; charset=utf-8');
 else if(u.pathname==='/feeds/openai.jsonl')r=text(openaiFeed(c),'application/x-ndjson; charset=utf-8');
 else {const p=products.find(p=>u.pathname==='/products/'+p.slug);if(p)r=html(detail(p,c));else if(u.pathname.endsWith('/')&&(u.pathname==='/products/'||products.some(p=>u.pathname==='/products/'+p.slug+'/')))r=Response.redirect(ORIGIN+u.pathname.slice(0,-1),308);else r=html(layout({title:'페이지를 찾을 수 없습니다',description:'상품 목록으로 돌아가 주세요.',path:'/products',noindex:true,body:'<h1>상품을 찾을 수 없습니다.</h1><a class="secondary" href="/products">전체 상품 보기</a>'}),404);}
 return request.method==='HEAD'?new Response(null,{status:r.status,headers:r.headers}):r;
}
