import {onRequest} from './commerce/shop-api.js';
import {verifyAccess} from './commerce/access-auth.js';
export default {async fetch(request,env,context){
 const u=new URL(request.url),p=u.pathname;
 if(p==='/')return Response.redirect(new URL('/shop'+u.search,u),302);
 if(p.startsWith('/api/'))return onRequest({request,env,context});
 if(p.startsWith('/shop-admin')||p.startsWith('/shop-test')){
  if(!await verifyAccess(request,env))return new Response('Not authorized',{status:403,headers:{'Cache-Control':'no-store'}});
  const asset=p==='/shop-test'?new Request(new URL('/shop',request.url),request):request;
  const res=await env.ASSETS.fetch(asset);
  const headers=new Headers(res.headers);
  headers.set('Cache-Control','private, no-store');
  headers.set('X-Frame-Options','DENY');
  headers.set('X-Content-Type-Options','nosniff');
  headers.set('Referrer-Policy','no-referrer');
  if(p.startsWith('/shop-admin'))headers.set('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'");
  return new Response(res.body,{status:res.status,headers});
 }
 if(p.startsWith('/commerce/')||p.startsWith('/tests/')||p.endsWith('.sql')||p.endsWith('.md'))return new Response('Not found',{status:404});
 return env.ASSETS.fetch(request);
}};
