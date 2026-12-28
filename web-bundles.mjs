import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {brotliCompressSync,constants} from 'node:zlib';

// Bundle only the public app's local, classic deferred scripts and styles.
// The admin page, static export and Telegram bootstrap remain independent.
export function webBundles(dir){
 let html=readFileSync(join(dir,'index.html'),'utf8');
 const files=new Map();
 function bundle(pattern,extension,type,tag){
  const names=[...html.matchAll(pattern)].map(match=>match[1]);
  if(!names.length)return;
  const body=Buffer.from(names.map(name=>name==='locales.js'?localized:readFileSync(join(dir,name),'utf8')).join(extension==='js'?'\n;\n':'\n'));
  const url=store(body,extension,type);
  let first=true;
  html=html.replace(pattern,()=>{if(!first)return '';first=false;return tag(url)});
 }
 function store(body,extension,type){
  const hash=createHash('sha256').update(body).digest('hex').slice(0,20);
  const url='/bundles/'+hash+'.'+extension;
  files.set(url,{body,type,br:brotliCompressSync(body,{params:{[constants.BROTLI_PARAM_QUALITY]:5}})});
  return url;
 }
 const js=source=>store(Buffer.from(source),'js','text/javascript');
 const early=readFileSync(join(dir,'first-load.js'),'utf8').trim().replace(/\r\n?/g,'\n');
 const earlyHash="'sha256-"+createHash('sha256').update(early).digest('base64')+"'";
 const [base,system]=readFileSync(join(dir,'locales.js'),'utf8').split('window.AM08System=');
 const packs=JSON.parse(base.slice(base.indexOf('=')+1).trim().replace(/;$/,''));
 const urls={};
 for(const [locale,labels] of Object.entries(packs)){
  urls[locale]=js('window.AM08Locales['+JSON.stringify(locale)+']='+JSON.stringify(labels)+';');
 }
 const localized='window.AM08Locales={};window.AM08LanguageFiles='+JSON.stringify(urls)+';window.AM08System='+system;
 bundle(/<link rel="stylesheet" href="\/([\w-]+\.css)(?:\?[^"]*)?">/g,'css','text/css',url=>'<link rel="stylesheet" href="'+url+'">');
 bundle(/<script defer src="\/([\w-]+\.js)(?:\?[^"]*)?"><\/script>/g,'js','text/javascript',url=>'<script defer src="'+url+'"></script>');
 const css=html.match(/<link rel="stylesheet" href="(\/bundles\/\w+\.css)"/)[1];
 const main=html.match(/<script defer src="(\/bundles\/\w+\.js)"/)[1];
 function entry(lang,template){
  const preload=Object.hasOwn(urls,lang)?'<link rel="preload" as="script" href="'+urls[lang]+'">':'';
  return html.replace('<link rel="stylesheet"',()=>'<link rel="preload" as="style" href="'+css+'"><link rel="preload" as="script" href="'+main+'" fetchpriority="high">'+preload+template+'<script>'+early+'</script><link rel="stylesheet"');
 }
 function send(req,res,pathname){
  const file=files.get(pathname);
  if(!file)return false;
  const br=/(?:^|,)\s*br\s*(?:,|$)/i.test(req.headers['accept-encoding']||'');
  const body=br?file.br:file.body;
  res.writeHead(200,{'Content-Type':file.type+'; charset=utf-8','Content-Length':body.length,
   'Cache-Control':'public, max-age=31536000, immutable','Vary':'Accept-Encoding',...(br?{'Content-Encoding':'br'}:{})});
  res.end(req.method==='HEAD'?'':body);
  return true;
 }
 return {html,send,entry,earlyHash};
}
