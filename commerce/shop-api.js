// BitterBooks NICEPAY SIR integration. Merchant keys and delivery data are never static assets.
import {verifyAccess} from './access-auth.js';
export const PRICES=Object.freeze({book1:17820,book2:17820});
export const TITLES=Object.freeze({book1:'내 손가락 콩이 발가락',book2:'이놈 선생님',sticker:'이놈 선생님 멈춤 스티커 (1+1)'});
const HDR={"X-Frame-Options":"DENY","Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'; base-uri 'none'","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{...HDR,"Content-Type":"application/json; charset=utf-8"}});
const okOrder=x=>typeof x==="string"&&/^B[KQ][A-F0-9]{32}$/.test(x);
const isTest=id=>id.startsWith("BQ");
const GIFT_REVISION=":keyring-v1", CART_REVISION=":cart-v1";
const hasCart=row=>row.policy_revision?.includes(CART_REVISION);
const isBook=sku=>sku==="book1"||sku==="book2";
const legacyGiftQty=row=>!isTest(row.id)&&isBook(row.sku)&&row.policy_revision?.endsWith(GIFT_REVISION)?row.qty:0;
const giftQty=items=>items.reduce((n,item)=>n+item.giftQty,0);
const str=(x,max)=>typeof x==="string"?x.trim().slice(0,max):"";
const origin=e=>typeof e.SHOP_ORIGIN==="string"?e.SHOP_ORIGIN.replace(/\/$/,""):"";
const configured=(e,r)=>Boolean(e.SHOP_PG_APPROVED==="true"&&e.SHOP_DB&&e.NICEPAY_MID==="SR0te0002m"&&typeof e.NICEPAY_MERCHANT_KEY==="string"&&e.NICEPAY_MERCHANT_KEY.length>=32&&origin(e)==="https://shop.bitterbooks.com"&&origin(e)===new URL(r.url).origin&&e.ADMIN_ORIGIN===origin(e)&&e.ACCESS_AUD&&e.ACCESS_ISSUER&&e.ADMIN_EMAIL);
const emailConfigured=e=>Boolean(e.ORDER_MAIL_SERVICE&&typeof e.ORDER_MAIL_SERVICE.fetch==="function");
const regionalFees=e=>({mainland:0,jeju:Number(e.SHOP_JEJU_FEE),remote:Number(e.SHOP_REMOTE_FEE)});
const validFees=e=>[regionalFees(e).jeju,regionalFees(e).remote].every(n=>Number.isSafeInteger(n)&&n>0&&n<=20000);
const validPolicy=e=>typeof e.SHOP_POLICY==="string"&&e.SHOP_POLICY.trim().length>=100&&e.SHOP_POLICY_REVIEWED==="true";
export const enabled=(e,r)=>configured(e,r)&&emailConfigured(e)&&validFees(e)&&validPolicy(e)&&(e.SHOP_LIVE_VERIFIED==="true"||e.SHOP_LAUNCH_AUTHORIZED==="true")&&e.SHOP_ENABLED==="true"&&e.SHOP_TEST_ENABLED!=="true";
const testEnabled=(e,r)=>configured(e,r)&&e.SHOP_ENABLED==="false"&&e.SHOP_TEST_ENABLED==="true";
export async function hash(s){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),n=>n.toString(16).padStart(2,"0")).join("");}
function eq(a,b){if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;let v=0;for(let i=0;i<a.length;i++)v|=a.charCodeAt(i)^b.charCodeAt(i);return v===0;}
function edi(){return new Date(Date.now()+9*3600000).toISOString().slice(0,19).replace(/\D/g,"");}
export function catalog(e={}){const p=Number(e.STICKER_PRICE);return Number.isSafeInteger(p)&&p>0&&p<=100000&&e.STICKER_PRICE_CONFIRMED==='true'?{...PRICES,sticker:p}:PRICES;}
export function price(sku,qty,shipping,e={}){const prices=catalog(e);if(!Object.hasOwn(prices,sku)||!Number.isInteger(qty)||qty<1||qty>5||!Number.isSafeInteger(shipping)||shipping<0)throw Error("invalid cart");return prices[sku]*qty+shipping;}
// One authoritative price calculation for mixed checkout and public quotes.
export function cartPrice(items,shipping,prices){
 if(!Array.isArray(items)||items.length<1||items.length>3||!Number.isSafeInteger(shipping)||shipping<0||shipping>20000)throw Error("invalid cart");
 const used=new Set(),lines=items.map(item=>{
  if(!item||typeof item.sku!=="string"||!Object.hasOwn(TITLES,item.sku)||!Object.hasOwn(prices,item.sku)||!Number.isSafeInteger(prices[item.sku])||prices[item.sku]<=0||used.has(item.sku)||!Number.isInteger(item.qty)||item.qty<1||item.qty>5)throw Error("invalid line");
  used.add(item.sku);return {sku:item.sku,qty:item.qty,unitPrice:prices[item.sku],giftQty:isBook(item.sku)?item.qty:0};
 });
 return {items:lines,amount:lines.reduce((n,i)=>n+i.qty*i.unitPrice,shipping)};
}
// Additive migration only when the first mixed order is created. No changes to historic rows.
const CREATE_ITEMS=`CREATE TABLE IF NOT EXISTS book_order_items (
 order_id TEXT NOT NULL REFERENCES book_orders(id), sku TEXT NOT NULL CHECK(sku IN ('book1','book2','sticker')),
 qty INTEGER NOT NULL CHECK(qty BETWEEN 1 AND 5), unit_price INTEGER NOT NULL CHECK(unit_price>0),
 gift_qty INTEGER NOT NULL CHECK(gift_qty BETWEEN 0 AND qty), PRIMARY KEY(order_id,sku)
)`;
const describeItem=i=>({...i,name:TITLES[i.sku],itemsDelivered:i.sku==='sticker'?i.qty*2:i.qty});
function orderItems(row,stored=[]){
 if(!hasCart(row))return [describeItem({sku:row.sku,qty:row.qty,unitPrice:row.unit_price,giftQty:legacyGiftQty(row)})];
 const lines=stored.map(i=>({sku:i.sku,qty:i.qty,unitPrice:i.unit_price,giftQty:i.gift_qty}));
 if(lines.length<2||lines.length>3||new Set(lines.map(i=>i.sku)).size!==lines.length||lines.some(i=>!Object.hasOwn(TITLES,i.sku)||!Number.isInteger(i.qty)||i.qty<1||i.qty>5||!Number.isSafeInteger(i.unitPrice)||i.unitPrice<=0||i.giftQty!==(isBook(i.sku)?i.qty:0))||lines.reduce((n,i)=>n+i.qty*i.unitPrice,row.shipping_surcharge||0)!==row.amount)throw Error("incomplete order items");
 return lines.map(describeItem);
}
async function readOrderItems(e,row){return orderItems(row,hasCart(row)?(await e.SHOP_DB.prepare("SELECT sku,qty,unit_price,gift_qty FROM book_order_items WHERE order_id=? ORDER BY sku").bind(row.id).all()).results:[]);}
export function safePGUrl(url,kind){const allowed=new Set(["dc1-api.nicepay.co.kr","dc2-api.nicepay.co.kr","webapi.nicepay.co.kr","pg-api.nicepay.co.kr"]);try{const u=new URL(url);const path=kind==="pay"?"/webapi/pay_process.jsp":"/webapi/cancel_process.jsp";return u.protocol==="https:"&&allowed.has(u.hostname)&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&u.pathname===path?u.href:null;}catch{return null;}}
function amountMatches(x,n){return typeof x==="string"&&/^\d{1,12}$/.test(x)&&Number(x)===n;}
// Never follow a redirect containing a signed request or email API token.
async function postJSON(url,options){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
 try{const r=await fetch(url,{...options,method:"POST",redirect:"manual",signal:controller.signal});if(!r.ok)throw Error("remote response");return await r.json();}finally{clearTimeout(timer);}
}
async function requestPG(url,params){return postJSON(url,{headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams(params)});}
async function inquire(e,row){
 if(!/^SR[A-Za-z0-9]{8}$/.test(e.NICEPAY_MID||"")||!e.NICEPAY_MERCHANT_KEY||!row?.tid||row.tid.length>64)throw Error("missing transaction");
 const t=edi(),tid=row.tid,mid=e.NICEPAY_MID;
 const j=await requestPG("https://webapi.nicepay.co.kr/webapi/inquery/trans_status.jsp",{TID:tid,MID:mid,EdiDate:t,SignData:await hash(tid+mid+t+e.NICEPAY_MERCHANT_KEY),CharSet:"utf-8",EdiType:"JSON"});
 if(j.ResultCode!=="0000"||j.TID!==tid||!["0","1","9"].includes(j.Status))throw Error("unverified inquiry");
 return ({0:"approved",1:"cancelled",9:"not_found"})[j.Status];
}
// Bound memory even when the request has no Content-Length.
async function readLimited(r,maxChars){
 const maxBytes=maxChars*3;
 if(Number(r.headers.get("Content-Length"))>maxBytes)return null;
 const reader=r.body?.getReader();
 if(!reader)return "";
 const decoder=new TextDecoder();
 let bytes=0,text="";
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   bytes+=value.byteLength;
   if(bytes>maxBytes){await reader.cancel();return null;}
   text+=decoder.decode(value,{stream:true});
   if(text.length>maxChars){await reader.cancel();return null;}
  }
  text+=decoder.decode();
  return text.length<=maxChars?text:null;
 }finally{reader.releaseLock();}
}
async function parseJSON(r){if(r.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase()!=="application/json")throw Error("type");const raw=await readLimited(r,10000);if(raw===null)throw Error("size");return JSON.parse(raw);}
function sameOrigin(r){return r.headers.get("Origin")===new URL(r.url).origin;}
const getOrder=(e,id)=>e.SHOP_DB.prepare("SELECT * FROM book_orders WHERE id=?").bind(id).first();
const redirect=(r,id)=>new Response(null,{status:303,headers:{...HDR,Location:new URL((okOrder(id)&&isTest(id)?"/shop-test":"/shop")+"#order="+encodeURIComponent(okOrder(id)?id:"invalid"),r.url).href}});
function validText(x,min,max){return typeof x==="string"&&x.trim().length>=min&&x.trim().length<=max&&!/[\u0000-\u001f\u007f]/.test(x);}

async function create(r,e,test=false){
 if(!(test?testEnabled(e,r):enabled(e,r)))return json({error:"checkout_disabled"},503);
 if(!sameOrigin(r))return json({error:"origin"},403);
 const d=await parseJSON(r);
 if(!d||typeof d!=="object"||Array.isArray(d)||(!test&&(typeof d.region!=="string"||typeof d.zip!=="string")))return json({error:"cart"},400);
 const modern=Object.hasOwn(d,"items");
 if(modern&&(test||Object.hasOwn(d,"sku")||Object.hasOwn(d,"qty")))return json({error:"cart"},400);
 const requested=modern?d.items:[{sku:d.sku,qty:d.qty}];
 let amount,shipping=0;
 if(!test){const fees=regionalFees(e);if(!Object.hasOwn(fees,d.region))return json({error:"shipping_region"},400);shipping=fees[d.region];const addr=str(d.address,180);if((/^63\d{3}$/.test(d.zip||"")||/^제주/.test(addr))&&d.region==="mainland")return json({error:"shipping_region"},400);if(/^(울릉|경북 울릉군|경상북도 울릉군|전남 신안군|전라남도 신안군|인천 옹진군|인천광역시 옹진군)/.test(addr)&&d.region!=="remote")return json({error:"shipping_region"},400); }
 if(test&&(d.sku!=="book1"||d.qty!==1||d.agree!=="yes"))return json({error:"test cart"},400);
 let items;try{({amount,items}=cartPrice(requested,shipping,catalog(e)));}catch{return json({error:"cart"},400);}
 const {sku,qty,unitPrice}=items[0],mixed=items.length>1;
 if(d.expectedAmount!==amount)return json({error:"price_changed"},409);
 const tel=str(d.tel,30).replace(/[- ]/g,"");
 if(!/^01\d{8,9}$/.test(tel)||(!test&&(!validText(d.name,1,40)||!/^\d{5}$/.test(d.zip||"")||!validText(d.address,5,180)||(d.detail&&!validText(d.detail,1,100))||d.agree!=="yes")))return json({error:"delivery"},400);
 try{await e.SHOP_DB.prepare("SELECT order_id,state FROM book_order_alerts LIMIT 0").all();}catch{return json({error:"database_setup_required"},503);}
 const id=(test?"BQ":"BK")+crypto.randomUUID().replace(/-/g,"").toUpperCase(),now=Date.now();
 const revision=(await hash(test?"BitterBooks admin-only PG verification; no fulfillment":e.SHOP_POLICY))+(mixed?CART_REVISION:"")+(!test&&giftQty(items)?GIFT_REVISION:"");
 const header=e.SHOP_DB.prepare("INSERT INTO book_orders(id,sku,qty,unit_price,shipping,amount,name,tel,zip,address,detail,status,created_at,updated_at,policy_revision,shipping_surcharge) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(id,sku,qty,unitPrice,0,amount,test?"관리자 검증(발송금지)":d.name.trim(),test?"":tel,test?"":d.zip,test?"":d.address.trim(),test?"":str(d.detail,100),"pending",now,now,revision,shipping);
 if(mixed){
  try{await e.SHOP_DB.prepare(CREATE_ITEMS).run();await e.SHOP_DB.batch([header,...items.map(i=>e.SHOP_DB.prepare("INSERT INTO book_order_items(order_id,sku,qty,unit_price,gift_qty) VALUES(?,?,?,?,?)").bind(id,i.sku,i.qty,i.unitPrice,i.giftQty))]);}catch{return json({error:"database_setup_required"},503);}
 }else await header.run();
 const t=edi(),amt=String(amount),mid=e.NICEPAY_MID,k=e.NICEPAY_MERCHANT_KEY;
 return json({fields:{GoodsName:mixed?"BitterBooks "+items.length+" products ("+items.reduce((n,i)=>n+i.qty,0)+" units)":"BitterBooks "+(sku==="sticker"?"Sticker 1+1":sku==="book1"?"01":"02")+" x"+qty,Amt:amt,MID:mid,EdiDate:t,Moid:id,SignData:await hash(t+mid+amt+k),PayMethod:"CARD",ReturnURL:origin(e)+"/api/shop/return",BuyerTel:tel,GoodsCl:"1",TransType:"0",NpLang:"KO",CharSet:"utf-8"}});
}
async function callback(r,e,context){if(origin(e)!==new URL(r.url).origin||!e.SHOP_DB||!e.NICEPAY_MID||!e.NICEPAY_MERCHANT_KEY)return json({error:"unavailable"},503);
 const raw=await readLimited(r,20000);if(raw===null)return json({error:"size"},400);
 // NICEPAY PC SDK can append response fields alongside the original request.
 // Validate the last returned value against the stored order and PG signature.
 const p=new URLSearchParams(raw),get=key=>p.getAll(key).at(-1)||"",id=get("Moid");
 if(!okOrder(id))return json({error:"order"},400);
 const row=await getOrder(e,id);if(!row)return json({error:"not found"},404);
 if(row.status!=="pending")return redirect(r,id);
 if(get("AuthResultCode")!=="0000")return redirect(r,id); // never mutate order from an unsigned failure response
 const mid=e.NICEPAY_MID,k=e.NICEPAY_MERCHANT_KEY,token=get("AuthToken")||"",tid=get("TxTid")||"",amt=get("Amt")||"";
 const payUrl=safePGUrl(get("NextAppURL"),"pay"),cancelUrl=safePGUrl(get("NetCancelURL"),"cancel");
 if(get("MID")!==mid||get("PayMethod")!=="CARD"||!amountMatches(amt,row.amount)||!token||!tid||token.length>128||tid.length>64||!payUrl||!cancelUrl||!eq((get("Signature")||"").toLowerCase(),await hash(token+mid+amt+k)))return json({error:"invalid authentication"},400);
 // D1 compare-and-set + unique TID prevents concurrent duplicate approvals.
 await readOrderItems(e,row); // refuse approval if persisted mixed order is incomplete
 const lock=await e.SHOP_DB.prepare("UPDATE book_orders SET status='approving',tid=?,updated_at=? WHERE id=? AND status='pending'").bind(tid,Date.now(),id).run();if(lock.meta?.changes!==1)return redirect(r,id);
 const payload=async(net=false)=>{const t=edi();return {TID:tid,AuthToken:token,MID:mid,Amt:amt,EdiDate:t,SignData:await hash(token+mid+amt+t+k),CharSet:"utf-8",EdiType:"JSON",...(net?{NetCancel:"1"}:{})};};
 let attempted=false;
 try{attempted=true;const result=await requestPG(payUrl,await payload());const ra=String(result.Amt??"");
 if(result.ResultCode==="3001"&&result.PayMethod==="CARD"&&result.MID===mid&&result.Moid===id&&result.TID===tid&&amountMatches(ra,row.amount)&&eq(String(result.Signature||"").toLowerCase(),await hash(tid+mid+ra+k))){
 // Approval and durable notification record are written in one transaction.
 const now=Date.now();
 const [saved]=await e.SHOP_DB.batch([
   e.SHOP_DB.prepare("UPDATE book_orders SET status='paid',paid_at=?,updated_at=? WHERE id=? AND status='approving' AND tid=?").bind(now,now,id,tid),
   e.SHOP_DB.prepare("INSERT INTO book_order_alerts(order_id,state,created_at,updated_at) SELECT id,'pending',?,? FROM book_orders WHERE id=? AND status='paid' AND tid=? ON CONFLICT(order_id) DO NOTHING").bind(now,now,id,tid)
 ]);
 if(saved.meta?.changes!==1)throw Error("persist");const delivery=sendAlert(e,id);if(context?.waitUntil)context.waitUntil(delivery);else await delivery;return redirect(r,id);
 }
 // Non-success or inconsistent response: reconcile via NICEPAY network cancellation; no blind retry.
 throw Error("unverified response");
 }catch{let current;try{current=await getOrder(e,id);}catch{return redirect(r,id);}if(["paid","preparing","shipped"].includes(current?.status))return redirect(r,id);
 let state="review";
 if(attempted){try{const cr=await requestPG(cancelUrl,await payload(true)),ca=String(cr.CancelAmt??"");if(cr.ResultCode==="2001"&&cr.MID===mid&&cr.TID===tid&&amountMatches(ca,row.amount)&&eq(String(cr.Signature||"").toLowerCase(),await hash(tid+mid+ca+k)))state="cancelled";}catch{/* admin reconciliation required */}}
 try{await e.SHOP_DB.prepare("UPDATE book_orders SET status=?,updated_at=? WHERE id=? AND status='approving'").bind(state,Date.now(),id).run();}catch{/* unresolved state remains approving */}return redirect(r,id);}
}
async function lookup(r,e){
 if(!e.SHOP_DB||origin(e)!==new URL(r.url).origin||!sameOrigin(r))return json({error:"unavailable"},403);
 const d=await parseJSON(r);if(!okOrder(d.order))return json({error:"order"},400);
 const row=await getOrder(e,d.order);if(!row)return json({error:"order"},404);
 const items=await readOrderItems(e,row);
 return json({status:row.status,amount:row.amount,...(!hasCart(row)?{sku:row.sku,qty:row.qty}:{}),items,shipping:row.shipping_surcharge||0,tracking:row.tracking||null,test:isTest(row.id),giftQty:giftQty(items)});
}
async function sendEmail(e,subject,text){
 if(!emailConfigured(e))throw Error("configuration");
 const response=await e.ORDER_MAIL_SERVICE.fetch("https://bitterbooks-order-mail.internal/notify",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({subject,text})});
 if(!response.ok||(await response.json()).ok!==true)throw Error("email not accepted");
}
async function sendAlert(e,id){
 try{
  const row=await getOrder(e,id);if(!row?.paid_at||!["paid","preparing","shipped"].includes(row.status))return;
  const lock=await e.SHOP_DB.prepare("UPDATE book_order_alerts SET state='sending',updated_at=? WHERE order_id=? AND state='pending'").bind(Date.now(),id).run();
  if(lock.meta?.changes!==1)return;
  let state="review";
  try{
   const items=await readOrderItems(e,row),gifts=giftQty(items);
   await sendEmail(e,isTest(id)?"[비터북스] 검증 결제 (발송 금지)":"[비터북스] 신규 주문 접수",id+"\n상품:\n"+items.map(i=>i.name+" × "+i.qty+(i.sku==="sticker"?"세트 (총 "+i.itemsDelivered+"개, 1+1)":"권")).join("\n")+(gifts?"\n사은품: 이놈 선생님 키링 "+gifts+"개 (무료 증정)":"")+"\n결제 금액: "+row.amount+"원\n추가 배송비: "+(row.shipping_surcharge||0)+"원\n관리자에서 주문 확인.");
   state="sent";
  }catch{}
  await e.SHOP_DB.prepare("UPDATE book_order_alerts SET state=?,updated_at=? WHERE order_id=? AND state='sending'").bind(state,Date.now(),id).run();
 }catch{}
}
const visitOrigins=Object.freeze({"https://www.bitterbooks.com":"homepage","https://bitterbooks.com":"homepage","https://shop.bitterbooks.com":"shop"});
export const koreaDay=(ms=Date.now())=>new Date(ms+9*3600000).toISOString().slice(0,10);
async function visit(r,e){
 const source=r.headers.get("Origin"),surface=Object.hasOwn(visitOrigins,source)?visitOrigins[source]:null;
 if(!e.SHOP_DB||!surface||new URL(r.url).origin!=="https://shop.bitterbooks.com")return json({error:"origin"},403);
 if(!r.headers.get("Content-Type")?.startsWith("text/plain")||await readLimited(r,12)!==surface)return json({error:"surface"},400);
 await e.SHOP_DB.prepare("INSERT INTO book_page_views(day,surface,views) VALUES(?,?,1) ON CONFLICT(day,surface) DO UPDATE SET views=views+1").bind(koreaDay(),surface).run();
 return new Response(null,{status:204,headers:{...HDR,"Access-Control-Allow-Origin":source,"Vary":"Origin"}});
}
export async function dashboard(e,r){
 const today=koreaDay(),since=koreaDay(Date.now()-29*86400000);
 const start=Date.parse(today+"T00:00:00+09:00");
 const [stats,daily,total,approval]=await Promise.all([
  e.SHOP_DB.prepare("SELECT COUNT(CASE WHEN status IN ('paid','preparing','shipped') THEN 1 END) AS paid, COUNT(CASE WHEN status IN ('paid','preparing') THEN 1 END) AS awaiting, COUNT(CASE WHEN status IN ('review','approving') THEN 1 END) AS review, COALESCE(SUM(CASE WHEN status IN ('paid','preparing','shipped') THEN amount ELSE 0 END),0) AS revenue, COALESCE(SUM(CASE WHEN status IN ('paid','preparing','shipped') AND paid_at>=? THEN amount ELSE 0 END),0) AS today_revenue FROM book_orders WHERE id LIKE 'BK%'").bind(start).first(),
  e.SHOP_DB.prepare("SELECT day,surface,views FROM book_page_views WHERE day>=? AND day<=? ORDER BY day").bind(since,today).all(),
  e.SHOP_DB.prepare("SELECT surface,SUM(views) AS views,MIN(day) AS first_day FROM book_page_views GROUP BY surface").all(),
  e.SHOP_DB.prepare("SELECT COUNT(*) AS count FROM book_orders WHERE paid_at IS NOT NULL").first()
 ]);
 return {stats,daily:daily.results||[],total:total.results||[],today,liveEnabled:enabled(e,r),approvalObserved:Number(approval?.count)>0,liveVerified:e.SHOP_LIVE_VERIFIED==="true",testEnabled:testEnabled(e,r),mailConfigured:emailConfigured(e)};
}
async function admin(r,e,route){
 if(!e.SHOP_DB||!sameOrigin(r)||!await verifyAccess(r,e))return json({error:"unauthorized"},401);
 if(route==="dashboard")return json(await dashboard(e,r));
 if(route==="test-config")return json({enabled:testEnabled(e,r),prices:PRICES,shipping:0,shippingFees:{mainland:0,jeju:0,remote:0}});
 if(route==="test-create")return await create(r,e,true);
 if(route==="test-email"){const d=await parseJSON(r);if(d.confirmed!==true)return json({error:"confirmation"},409);try{await sendEmail(e,"[비터북스] 주문 알림 연결 테스트","테스트 알림입니다. 실제 주문이나 결제는 발생하지 않았습니다.");return json({ok:true});}catch{return json({error:"email failed"},502);}}
 if(route==="list"){const data=await e.SHOP_DB.prepare("SELECT o.*,a.state AS alert_state FROM book_orders o LEFT JOIN book_order_alerts a ON a.order_id=o.id WHERE o.status!='pending' ORDER BY o.created_at DESC LIMIT 100").all();const rows=data.results||[],ids=rows.filter(hasCart).map(row=>row.id),byOrder=new Map();
  if(ids.length){const lines=await e.SHOP_DB.prepare("SELECT order_id,sku,qty,unit_price,gift_qty FROM book_order_items WHERE order_id IN ("+ids.map(()=>"?").join(",")+") ORDER BY sku").bind(...ids).all();for(const i of lines.results||[]){const list=byOrder.get(i.order_id)||[];list.push(i);byOrder.set(i.order_id,list);}}
  return json({orders:rows.map(row=>{const items=orderItems(row,byOrder.get(row.id));return {...row,items,giftQty:giftQty(items)};}),liveEnabled:enabled(e,r)});}
 const d=await parseJSON(r),row=okOrder(d.id)?await getOrder(e,d.id):null;if(!row)return json({error:"order"},404);
 if(route==="pg-status"||route==="reconcile-cancel"){
  let pgStatus;try{pgStatus=await inquire(e,row);}catch{return json({error:"PG inquiry failed"},502);}
  if(route==="pg-status")return json({pgStatus});
  if(d.confirmed!==true||pgStatus!=="cancelled")return json({error:"cancellation not verified"},409);
  const u=await e.SHOP_DB.prepare("UPDATE book_orders SET status='cancelled',updated_at=? WHERE id=? AND status=?").bind(Date.now(),row.id,row.status).run();
  return json({ok:u.meta?.changes===1});
 }
 if(route!=="update"||isTest(row.id)||!row.paid_at)return json({error:"unallowed transition"},409);
 const allowed={paid:["preparing","shipped"],preparing:["shipped"]};
 if(!allowed[row.status]?.includes(d.status))return json({error:"unallowed transition"},409);
 await readOrderItems(e,row);
 // Always reconcile with PG before marking a shipment.
 let pgStatus;try{pgStatus=await inquire(e,row);}catch{return json({error:"PG inquiry failed"},502);}
 if(pgStatus!=="approved")return json({error:"payment not approved"},409);
 const tracking=d.status==="shipped"?str(d.tracking,100):"";
 if(d.status==="shipped"&&!tracking)return json({error:"tracking required"},400);
 const u=await e.SHOP_DB.prepare("UPDATE book_orders SET status=?,tracking=?,updated_at=? WHERE id=? AND status=?").bind(d.status,tracking,Date.now(),row.id,row.status).run();
 return json({ok:u.meta?.changes===1});
}
// Bounded per-isolate burst guard. Never throttle PG returns or store client IPs in D1.
const bursts=new Map();
const limits=new Map([["/api/shop/create",12],["/api/shop/status",90],["/api/shop/visit",180]]);
function limited(r,path){
 const ip=r.headers.get("CF-Connecting-IP"),limit=limits.get(path);
 if(!ip||!limit||r.method!=="POST")return false;
 const key=path+":"+ip,now=Date.now();
 let b=bursts.get(key);
 if(!b||b.until<=now){
  if(bursts.size>=4096)bursts.delete(bursts.keys().next().value);
  b={until:now+60000,count:0};bursts.set(key,b);
 }
 return ++b.count>limit;
}
export const publicShopConfig=(e,r)=>({enabled:enabled(e,r),prices:catalog(e),shipping:0,shippingFees:validFees(e)?regionalFees(e):null});
export const publicShopPolicy=e=>validPolicy(e)?e.SHOP_POLICY:null;
export async function onRequest({request:r,env:e,context}){
 try{
 const path=new URL(r.url).pathname;
 if(limited(r,path))return new Response('{"error":"rate_limit"}',{status:429,headers:{...HDR,"Content-Type":"application/json","Retry-After":"60"}});
 if(r.method==="GET"&&path==="/api/shop/config")return json(publicShopConfig(e,r));
 if(r.method==="GET"&&path==="/api/shop/policy")return new Response(publicShopPolicy(e)??"판매 약관 및 개인정보 처리 안내를 준비하고 있습니다.",{headers:{...HDR,"Content-Type":"text/plain; charset=utf-8"}});
 if(r.method==="POST"&&path==="/api/shop/visit")return await visit(r,e);
 if(r.method==="POST"&&path==="/api/shop/create")return await create(r,e);
 if(r.method==="POST"&&path==="/api/shop/return")return await callback(r,e,context);
 if(r.method==="POST"&&path==="/api/shop/status")return await lookup(r,e);
 if(r.method==="POST"&&path.startsWith("/api/admin/"))return await admin(r,e,path.slice("/api/admin/".length));
 return json({error:"not found"},404);
 }catch{return json({error:"request failed"},400);}
}

