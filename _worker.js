import {onRequest} from './commerce/shop-api.js';
import {verifyAccess} from './commerce/access-auth.js';
export default {async fetch(request,env,context){
 const u=new URL(request.url),p=u.pathname;
 if(p==='/')return Response.redirect(new URL('/shop'+u.search,u),302);
 if(p.startsWith('/api/'))return onRequest({request,env,context});
 if(p.startsWith('/shop-admin')||p.startsWith('/shop-test')){
  if(!await verifyAccess(request,env))return new Response('Not authorized',{status:403,headers:{'Cache-Control':'no-store'}});
  if(p==='/shop-test')return env.ASSETS.fetch(new Request(new URL('/shop',request.url),request));
 }
 if(p.startsWith('/commerce/')||p.startsWith('/tests/')||p.endsWith('.sql')||p.endsWith('.md'))return new Response('Not found',{status:404});
 return env.ASSETS.fetch(request);
}};
