import fs from 'node:fs';
import path from 'node:path';
import {brotliCompress,constants as compression} from 'node:zlib';
import {webBundles} from './web-bundles.mjs';
import {documentLocale} from './locale.mjs';

export function createWebEntry({ROOT,fail,getSession,square,anonymousMe,operations,publicPlans,guestChat}){
const encoded=new Map();
const web=webBundles(path.join(ROOT,'public'));
return function entry(req,res,url){
 if(!['GET','HEAD'].includes(req.method))fail(405,'Method not allowed');
 if(web.send(req,res,url.pathname))return;
 if(url.pathname.startsWith('/bundles/'))fail(404,'Bundle not found');
 if(/^\/admin(?:\/.*|\.html)?$/.test(url.pathname)){
  const body=fs.readFileSync(path.join(ROOT,'public/admin.html'),'utf8').replace(/\/locales\.js\?[^"]+/,web.adminConfig).replace(/\/i18n\.js\?[^"]+/,web.adminI18n);
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store'});
  return res.end(req.method==='HEAD'?'':body);
 }
 if(url.pathname==='/'||url.pathname==='/index.html'){
  const lang=documentLocale(req);
  let template='';
  // Only guest-visible cards. No member data or account-specific pages in HTML.
  if(req.method==='GET'&&!getSession(req)){
   const cards=square.list(new URLSearchParams(),null);
   const initial={'/api/me':anonymousMe(),'/api/features':operations.features(),'/api/plans':publicPlans()};
   const encode=value=>JSON.stringify(value).replaceAll('<','\\u003c').replaceAll('&','\\u0026');
   template='<template id="guest-square" data-language="'+lang+'" data-consent="'+Number(guestChat.hasSession(req))+'">'+encode(cards)+'</template>';
   template+='<template id="guest-config">'+encode(initial)+'</template>';
  }
  const cold=template&&!/(?:^|;\s*)am08_locale=/.test(req.headers.cookie||'')&&
   /(?:^|,)\s*br\s*(?:,|$)/i.test(req.headers['accept-encoding']||'')&&web.firstVisit(lang,template);
  const html=cold?.html||web.entry(lang,template);
  const hashes=web.earlyHash+(cold?' '+cold.hash:'');
  res.setHeader('Content-Security-Policy',res.getHeader('Content-Security-Policy').replace("script-src 'self'", "script-src 'self' "+hashes));
  if(cold){
   // Reuse compression only after rebuilding the permission-filtered document.
   // One exact-match buffer per locale, never a public cache of the HTML.
   const cached=encoded.get(lang);
   const deliver=bytes=>{
    if(res.destroyed)return;
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store',
     'Vary':'Accept-Encoding',...(bytes?{'Content-Encoding':'br'}:{})});
    res.end(bytes||html);
   };
   if(cached?.html===html)return deliver(cached.bytes);
   brotliCompress(html,{params:{[compression.BROTLI_PARAM_QUALITY]:4}},(err,bytes)=>{
    if(!err)encoded.set(lang,{html,bytes});
    deliver(bytes);
   });
   return;
  }
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store'});
  return res.end(req.method==='HEAD'?'':html)
 }
 if(['/telegram','/telegram/'].includes(url.pathname)){
  const html=web.html.replace('<head>','<head><script src="https://telegram.org/js/telegram-web-app.js?59"></script><script defer src="/telegram.js?v=reminders1"></script>');
  res.removeHeader('X-Frame-Options');
  res.setHeader('Content-Security-Policy',res.getHeader('Content-Security-Policy').replace("script-src 'self'", "script-src 'self' https://telegram.org").replace("frame-ancestors 'none'","frame-ancestors https://web.telegram.org https://*.web.telegram.org"));
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
  return res.end(req.method==='HEAD'?'':html);
 }
 };
}
