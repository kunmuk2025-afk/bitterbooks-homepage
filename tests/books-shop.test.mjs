import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {onRequest,hash,price,safePGUrl} from '../commerce/shop-api.js';
const origin='https://shop.bitterbooks.com',mid='SR0te0002m',key='mock-key-for-local-tests-only-0123456789';
function fixture(){
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../commerce/schema.sql',import.meta.url),'utf8'));
 const D1={async batch(stmts){db.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}},prepare(sql){const q=(...args)=>({first:async()=>db.prepare(sql).get(...args),all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})});return {...q(),bind:q};}};
 const env={SHOP_DB:D1,SHOP_ORIGIN:origin,ADMIN_ORIGIN:origin,SHOP_ENABLED:'true',SHOP_PG_APPROVED:'true',SHOP_LIVE_VERIFIED:'true',SHOP_POLICY_REVIEWED:'true',SHOP_JEJU_FEE:'3000',SHOP_REMOTE_FEE:'5000',SHOP_POLICY:'모의 판매 정책 '.repeat(30),NICEPAY_MID:mid,NICEPAY_MERCHANT_KEY:key,ACCESS_AUD:'mock',ACCESS_ISSUER:'https://mock.cloudflareaccess.com',ADMIN_EMAIL:'admin@example.test',ORDER_MAIL_SERVICE:{fetch:async()=>Response.json({ok:true})}};
 const call=(path,body,headers={})=>onRequest({env,request:new Request(origin+path,body===undefined?{}:{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:typeof body==='string'?body:JSON.stringify(body)})});
 const cart={sku:'book1',region:'mainland',qty:2,expectedAmount:35640,name:'테스트',tel:'01012345678',zip:'01234',address:'테스트 구 주소 100',detail:'테스트',agree:'yes'};
 const create=async(overrides={})=>(await (await call('/api/shop/create',{...cart,...overrides})).json()).fields;
 const callback=async(fields,overrides={})=>{const tid='mock-tid-'+fields.Moid,token='mock-token',amt=fields.Amt;return call('/api/shop/return',new URLSearchParams({Moid:fields.Moid,AuthResultCode:'0000',MID:mid,PayMethod:'CARD',Amt:amt,AuthToken:token,TxTid:tid,NextAppURL:'https://webapi.nicepay.co.kr/webapi/pay_process.jsp',NetCancelURL:'https://webapi.nicepay.co.kr/webapi/cancel_process.jsp',Signature:await hash(token+mid+amt+key),...overrides}).toString(),{'Content-Type':'application/x-www-form-urlencoded'});};
 return {db,env,call,create,callback,cart};
}
test('catalog, disabled fail closed, price mismatch and admin authorization',async()=>{const f=fixture();assert.equal(price('book1',1,0),17820);assert.equal(price('book2',5,0),89100);assert.throws(()=>price('book2',0,0));assert.equal((await f.call('/api/shop/config')).status,200);f.env.SHOP_ENABLED='false';assert.equal((await f.call('/api/shop/create',f.cart)).status,503);f.env.SHOP_ENABLED='true';assert.equal((await f.call('/api/shop/create',{...f.cart,expectedAmount:1})).status,409);assert.equal((await f.call('/api/shop/create',f.cart,{Origin:'https://evil.example'})).status,403);assert.equal((await f.call('/api/admin/list',{})).status,401);assert.equal(safePGUrl('https://webapi.nicepay.co.kr.evil.example/webapi/pay_process.jsp','pay'),null);assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM book_orders').get().n,0);});
test('signed approval exactly once, invalid signature and amount rejected, no customer data in status or email',async()=>{const f=fixture(),fields=await f.create({sku:'book2'});assert.equal(fields.Amt,'35640');assert.equal(fields.SignData,await hash(fields.EdiDate+mid+fields.Amt+key));let approvals=0,emails=0;const original=globalThis.fetch;try{f.env.ORDER_MAIL_SERVICE={fetch:async(url,opts)=>{emails++;assert(!opts.body.includes(f.cart.tel));assert(!opts.body.includes(f.cart.address));assert(opts.body.includes("키링 2개"));return Response.json({ok:true});}};globalThis.fetch=async(url,opts)=>{approvals++;const tid=opts.body.get('TID');return Response.json({ResultCode:'3001',PayMethod:'CARD',MID:mid,Moid:fields.Moid,TID:tid,Amt:fields.Amt,Signature:await hash(tid+mid+fields.Amt+key)});};assert.equal((await f.callback(fields,{Signature:'bad'})).status,400);assert.equal((await f.callback(fields,{Amt:'1'})).status,400);assert.equal(approvals,0);const responses=await Promise.all([f.callback(fields),f.callback(fields)]);assert(responses.every(x=>x.status===303));assert.equal(approvals,1);assert.equal(emails,1);const result=await(await f.call('/api/shop/status',{order:fields.Moid})).json();assert.equal(result.status,'paid');assert.equal(result.sku,'book2');assert.equal(result.amount,35640);assert.equal(result.giftQty,2);assert(!('name'in result));assert(!('tel'in result));assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM book_order_alerts').get().n,1);}finally{globalThis.fetch=original;}});
test('unverified response cancelled safely; uncertain network result held for review',async()=>{const f=fixture(),fields=await f.create(),original=globalThis.fetch;try{globalThis.fetch=async(url,opts)=>{const tid=opts.body.get('TID');if(url.includes('cancel_process'))return Response.json({ResultCode:'2001',MID:mid,TID:tid,CancelAmt:fields.Amt,Signature:await hash(tid+mid+fields.Amt+key)});return Response.json({ResultCode:'3001',Signature:'forged'});};assert.equal((await f.callback(fields)).status,303);assert.equal(f.db.prepare('SELECT status FROM book_orders WHERE id=?').get(fields.Moid).status,'cancelled');const another=await f.create();globalThis.fetch=async()=>{throw Error('network');};assert.equal((await f.callback(another)).status,303);assert.equal(f.db.prepare('SELECT status FROM book_orders WHERE id=?').get(another.Moid).status,'review');assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM book_order_alerts').get().n,0);}finally{globalThis.fetch=original;}});
test('sticker promotion is one paid set plus one free; unconfirmed price cannot be charged',async()=>{const f=fixture();assert.equal((await f.call('/api/shop/create',{...f.cart,sku:'sticker',expectedAmount:1})).status,400);f.env.STICKER_PRICE='6500';assert.equal((await f.call('/api/shop/create',{...f.cart,sku:'sticker',expectedAmount:13000})).status,400);f.env.STICKER_PRICE_CONFIRMED='true';const fields=await f.create({sku:'sticker',expectedAmount:13000});assert.equal(fields.Amt,'13000');assert.match(fields.GoodsName,/Sticker 1\+1/);assert.equal(f.db.prepare('SELECT qty FROM book_orders WHERE id=?').get(fields.Moid).qty,2);});

test("regional fee is server calculated and persisted; mainland claim for Jeju fails",async()=>{const f=fixture();const cart={...f.cart,zip:"63000",address:"제주특별자치도 제주시 테스트로 11",region:"mainland"};assert.equal((await f.call("/api/shop/create",cart)).status,400);assert.equal((await f.call("/api/shop/create",{...cart,region:"jeju"})).status,409);const fields=await f.create({...cart,region:"jeju",expectedAmount:38640});assert.equal(fields.Amt,"38640");assert.equal(f.db.prepare("SELECT shipping_surcharge FROM book_orders WHERE id=?").get(fields.Moid).shipping_surcharge,3000);});
test('anonymous homepage and shop views count separately; stats restricted',async()=>{
 const f=fixture();const visit=(source,body)=>f.call('/api/shop/visit',body,{Origin:source,'Content-Type':'text/plain'});
 const home='https://www.bitterbooks.com';
 assert.equal((await visit(home,'homepage')).status,204);
 assert.equal((await visit(home,'homepage')).headers.get('Access-Control-Allow-Origin'),home);
 assert.equal((await visit(origin,'shop')).status,204);
 assert.equal((await visit(home,'shop')).status,400);
 assert.equal((await visit('https://evil.example','homepage')).status,403);
 assert.equal((await f.call('/api/admin/dashboard',{})).status,401);
 const {dashboard,koreaDay}=await import('../commerce/shop-api.js');
 assert.equal(koreaDay(Date.parse('2026-12-27T15:00:00Z')),'2026-12-28');
 const stats=await dashboard(f.env,new Request(origin));
 assert.equal(stats.stats.paid,0);
 assert.equal(stats.daily.find(r=>r.surface==='homepage').views,2);
 assert.equal(stats.daily.find(r=>r.surface==='shop').views,1);
 assert.equal(stats.total.reduce((n,r)=>n+r.views,0),3);
});
test('owner-authorized opening does not claim a real approval; all remaining gates hold',async()=>{
 const f=fixture();f.env.SHOP_LIVE_VERIFIED='false';f.env.SHOP_LAUNCH_AUTHORIZED='false';
 assert.equal((await(await f.call('/api/shop/config')).json()).enabled,false);
 f.env.SHOP_LAUNCH_AUTHORIZED='true';
 assert.equal((await(await f.call('/api/shop/config')).json()).enabled,true);
 const {dashboard}=await import('../commerce/shop-api.js');
 const d=await dashboard(f.env,new Request(origin));
 assert.equal(d.approvalObserved,false);assert.equal(d.liveVerified,false);
 f.env.SHOP_TEST_ENABLED='true';assert.equal((await(await f.call('/api/shop/config')).json()).enabled,false);
 f.env.SHOP_TEST_ENABLED='false';f.env.SHOP_PG_APPROVED='false';assert.equal((await(await f.call('/api/shop/config')).json()).enabled,false);
 f.env.SHOP_PG_APPROVED='true';f.env.SHOP_POLICY_REVIEWED='false';assert.equal((await(await f.call('/api/shop/config')).json()).enabled,false);
});
test('SDK appended authentication response uses padded amount and validates its signature',async()=>{
 const f=fixture(),fields=await f.create(),original=globalThis.fetch,amt=fields.Amt.padStart(12,'0'),tid='mock-tid-'+fields.Moid,token='mock-token';
 try{
 globalThis.fetch=async()=>Response.json({ResultCode:'3001',PayMethod:'CARD',MID:mid,Moid:fields.Moid,TID:tid,Amt:amt,Signature:await hash(tid+mid+amt+key)});
 const payload=new URLSearchParams({...fields,AuthResultCode:'0000',AuthToken:token,TxTid:tid,NextAppURL:'https://dc1-api.nicepay.co.kr/webapi/pay_process.jsp',NetCancelURL:'https://dc1-api.nicepay.co.kr/webapi/cancel_process.jsp',Signature:await hash(token+mid+amt+key)});
 payload.append('Amt',amt);
 assert.equal((await f.call('/api/shop/return',payload.toString(),{'Content-Type':'application/x-www-form-urlencoded'})).status,303);
 assert.equal(f.db.prepare('SELECT status FROM book_orders WHERE id=?').get(fields.Moid).status,'paid');
 const {dashboard}=await import('../commerce/shop-api.js');assert.equal((await dashboard(f.env,new Request(origin))).approvalObserved,true);
 }finally{globalThis.fetch=original;}
});

test('book gift is recorded with the order, not applied retroactively or to stickers',async()=>{const f=fixture();const fields=await f.create({sku:'book1'});const status=async id=>(await f.call('/api/shop/status',{order:id})).json();assert.equal((await status(fields.Moid)).giftQty,2);f.db.prepare('UPDATE book_orders SET policy_revision=? WHERE id=?').run('old-policy',fields.Moid);assert.equal((await status(fields.Moid)).giftQty,0);f.env.STICKER_PRICE='4950';f.env.STICKER_PRICE_CONFIRMED='true';const sticker=await f.create({sku:'sticker',expectedAmount:9900});assert.equal((await status(sticker.Moid)).giftQty,0);});
test('receipt redirect keeps the identifier out of HTTP query strings',async()=>{
 const f=fixture(),fields=await f.create();
 const r=await f.callback(fields,{AuthResultCode:'cancelled'});
 const u=new URL(r.headers.get('Location'));
 assert.equal(u.search,'');assert.equal(u.hash,'#order='+fields.Moid);
 assert.equal(r.headers.get('Cache-Control'),'no-store');
});
test('order burst guard leaves other customers and payment returns unaffected',async()=>{
 const f=fixture(),headers={'CF-Connecting-IP':'192.0.2.15'};
 for(let i=0;i<12;i++)assert.equal((await f.call('/api/shop/create',f.cart,headers)).status,200);
 assert.equal((await f.call('/api/shop/create',f.cart,headers)).status,429);
 assert.equal((await f.call('/api/shop/create',f.cart,{'CF-Connecting-IP':'192.0.2.16'})).status,200);
 assert.equal((await f.call('/api/shop/return','',headers)).status,400);
});
test('admin and test pages require authentication before assets are served',async()=>{
 const worker=(await import('../_worker.js')).default;
 for(const path of ['/shop-admin','/shop-test']){
  const r=await worker.fetch(new Request(origin+path),fixture().env,{});
  assert.equal(r.status,403);assert.equal(r.headers.get('Cache-Control'),'no-store');
 }
});

test('mixed order survives additive migration, charges delivery once and fulfills all lines exactly once',async()=>{
 const f=fixture(),original=globalThis.fetch;
 f.db.exec('DROP TABLE book_order_items');
 f.env.STICKER_PRICE='4950';f.env.STICKER_PRICE_CONFIRMED='true';
 const {sku,qty,...base}=f.cart,items=[{sku:'book1',qty:2},{sku:'book2',qty:1},{sku:'sticker',qty:2}];
 const payload={...base,items,region:'jeju',zip:'63000',address:'제주특별자치도 제주시 테스트로 11',expectedAmount:66360};
 for(const invalid of [{...payload,expectedAmount:1},{...payload,items:[]},{...payload,sku:'book1'},{...payload,items:[items[0],items[0]]},{...payload,items:[{sku:'book1',qty:6}]},{...payload,items:[{sku:'__proto__',qty:1}]}])assert([400,409].includes((await f.call('/api/shop/create',invalid)).status));
 assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM book_orders').get().n,0);
 const result=await f.call('/api/shop/create',payload);assert.equal(result.status,200);
 const {fields}=await result.json();assert.equal(fields.Amt,'66360');assert.match(fields.GoodsName,/3 products/);
 assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM book_order_items').get().n,3);
 assert.equal(f.db.prepare('SELECT shipping_surcharge FROM book_orders').get().shipping_surcharge,3000);
 let approvals=0,emails=0;
 try{
  f.env.ORDER_MAIL_SERVICE={fetch:async(url,opts)=>{emails++;const message=JSON.parse(opts.body).text;assert.match(message,/내 손가락 콩이 발가락 × 2권/);assert.match(message,/이놈 선생님 × 1권/);assert.match(message,/총 4개/);assert.match(message,/키링 3개/);assert(!message.includes(base.tel));return Response.json({ok:true});}};
  globalThis.fetch=async(url,opts)=>{approvals++;const tid=opts.body.get('TID');return Response.json({ResultCode:'3001',PayMethod:'CARD',MID:mid,Moid:fields.Moid,TID:tid,Amt:fields.Amt,Signature:await hash(tid+mid+fields.Amt+key)});};
  assert.equal((await f.callback(fields,{Amt:'1'})).status,400);
  assert((await Promise.all([f.callback(fields),f.callback(fields)])).every(r=>r.status===303));
  assert.equal(approvals,1);assert.equal(emails,1);
  const status=await(await f.call('/api/shop/status',{order:fields.Moid})).json();
  assert.equal(status.status,'paid');assert.equal(status.giftQty,3);assert.equal(status.items.length,3);assert.equal(status.items.find(i=>i.sku==='sticker').itemsDelivered,4);assert(!('name'in status));assert(!('sku'in status));assert.equal(status.amount,66360);
  assert.equal((await f.call('/api/admin/list',{})).status,401);
  const older=await f.create();assert.equal((await(await f.call('/api/shop/status',{order:older.Moid})).json()).giftQty,2);
  f.db.prepare('DELETE FROM book_order_items WHERE order_id=? AND sku=?').run(fields.Moid,'book2');
  assert.equal((await f.call('/api/shop/status',{order:fields.Moid})).status,400);
 }finally{globalThis.fetch=original;}
});
