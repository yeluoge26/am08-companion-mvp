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
  const body=Buffer.from(names.map(name=>readFileSync(join(dir,name),'utf8')).join(extension==='js'?'\n;\n':'\n'));
  const hash=createHash('sha256').update(body).digest('hex').slice(0,20);
  const url='/bundles/'+hash+'.'+extension;
  files.set(url,{body,type,br:brotliCompressSync(body,{params:{[constants.BROTLI_PARAM_QUALITY]:5}})});
  let first=true;
  html=html.replace(pattern,()=>{if(!first)return '';first=false;return tag(url)});
 }
 bundle(/<link rel="stylesheet" href="\/([\w-]+\.css)(?:\?[^"]*)?">/g,'css','text/css',url=>'<link rel="stylesheet" href="'+url+'">');
 bundle(/<script defer src="\/([\w-]+\.js)(?:\?[^"]*)?"><\/script>/g,'js','text/javascript',url=>'<script defer src="'+url+'"></script>');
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
 return {html,send};
}
