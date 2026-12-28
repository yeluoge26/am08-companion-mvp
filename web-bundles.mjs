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
  const body=Buffer.from(names.filter(name=>!lazy.has(name)).map(name=>name==='locales.js'?localized:name==='i18n.js'?compact:readFileSync(join(dir,name),'utf8')).join(extension==='js'?'\n;\n':'\n'));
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
 const read=name=>readFileSync(join(dir,name),'utf8');
 const groups={
  detail:['character-comments-ui.js','role-detail-ui.js'],
  chat:['chat-media-ui.js','guest-chat-ui.js'],
  calls:['call-listener.js','digital-human.js','voice-call.js'],
  account:['age-access-ui.js'],
  studio:['creative-ui.js']
 };
 const admin=['admin-ui.js','call-pool-ui.js','character-imports-ui.js','asset-library-ui.js','character-previews-ui.js'];
 const lazy=new Set([...admin,...Object.values(groups).flat()]);
 const scripts={},sources={};
 for(const [key,names] of Object.entries(groups)){
  sources[key]=names.map(read).join('\n;\n');
  scripts[key]=js(sources[key]);
 }
 const app=['app','member-layout','member-router','member-forms','member-actions','member-offline','member-square','member-account','member-chat'].map(f=>read(f+'.js')).join('\n');
 const common=[read('app.js'),read('member-layout.js'),read('member-square.js'),read('site-entry.js'),read('password-ui.js'),read('h5.js'),read('telegram.js'),sources.studio.split('async function page')[0]].join('\n');
 sources.chat+=read('member-chat.js')+read('relationship-ui.js');
 const adminSource=[...admin,...['people','controls','catalog','actions','forms'].map(n=>'admin-'+n+'.js')].map(read).join('\n');
 const [base,system]=readFileSync(join(dir,'locales.js'),'utf8').split('window.AM08System=');
 const dictionaries=JSON.parse(base.slice(base.indexOf('=')+1).trim().replace(/;$/,''));
 const urls={},packs={},adminUrls={};
 for(const [locale,labels] of Object.entries(dictionaries)){
  const parts={base:{},detail:{},chat:{},calls:{},account:{},studio:{}};
  for(const [key,value] of Object.entries(labels)){
   const uses=Object.keys(sources).filter(k=>sources[k].includes(key));
   if(!uses.length&&!app.includes(key)&&!common.includes(key)&&adminSource.includes(key))continue;
   const target=common.includes(key)||uses.length>1?'base':uses[0]||'account';
   parts[target][key]=value;
  }
  const pack=labels=>js('window.AM08Locales??={};Object.assign(window.AM08Locales['+JSON.stringify(locale)+']??={},JSON.parse('+JSON.stringify(JSON.stringify(labels))+'));');
  urls[locale]=pack(parts.base);
  delete parts.base;
  packs[locale]=Object.fromEntries(Object.entries(parts).map(([group,labels])=>[group,pack(labels)]));
  // Combine small route scripts and their strings to avoid an extra connection.
  for(const group of ['chat','detail']){
   const labels=files.get(packs[locale][group]).body.toString();
   packs[locale][group]=js(labels+'\nif(!window.'+(group==='chat'?'GuestChatUI':'RoleDetailUI')+'){\n'+sources[group]+'\n}');
  }
  adminUrls[locale]=pack(labels);
 }
 const loader=read('route-loader.js').trim()+'('+JSON.stringify({scripts,packs})+');\n';
 const early=(loader+read('first-load.js').trim()).replace(/\r\n?/g,'\n');
 const earlyHash="'sha256-"+createHash('sha256').update(early).digest('base64')+"'";
 const config=files=>'window.AM08Locales={};window.AM08LanguageFiles='+JSON.stringify(files)+';window.AM08System='+system;
 // Only load the legacy Chinese and English dictionaries when selected.
 const runtime=read('i18n.js');
 const dictionary=(start,stop)=>runtime.slice(runtime.indexOf(start),runtime.indexOf(stop));
 const chinese=dictionary('const zh =','const available=');
 const english=dictionary('const creativeEnglish=','const system=');
 if(!chinese||!english)throw Error('Missing language dictionary boundaries');
 urls['zh-CN']=js('(()=>{'+chinese+'Object.assign(window.am08Zh,zh)})();');
 urls.en=js(files.get(urls.en).body.toString()+'\n;(()=>{'+english+'Object.assign(window.am08En,creativeEnglish)})();');
 const compact=runtime.replace(chinese,'const zh=window.am08Zh;\n')
  .replace(english,'const creativeEnglish=window.am08En;\n')
  .replace('!url||window.AM08Locales?.[lang]',"!url||window.AM08Locales?.[lang]||(lang==='zh-CN'&&Object.keys(zh).length)");
 const localized='if(!window.routeAssets){'+loader+'}\nwindow.am08Zh={};window.am08En={};'+config(urls);
 const adminConfig=js(config(adminUrls));
 bundle(/<link rel="stylesheet" href="\/([\w-]+\.css)(?:\?[^"]*)?">/g,'css','text/css',url=>'<link rel="stylesheet" href="'+url+'">');
 bundle(/<script defer src="\/([\w-]+\.js)(?:\?[^"]*)?"><\/script>/g,'js','text/javascript',url=>'<script defer src="'+url+'"></script>');
 const css=html.match(/<link rel="stylesheet" href="(\/bundles\/\w+\.css)"/)[1];
 const main=html.match(/<script defer src="(\/bundles\/\w+\.js)"/)[1];
 // Keep language switching independent, but cold starts need just one script.
 const variants={};
 for(const [lang,url] of Object.entries(urls)){
  const code=files.get(main).body.toString();
  variants[lang]=js(code.replace(config(urls),()=>config(urls)+'\n;'+files.get(url).body.toString()));
 }
 function entry(lang,template){
  const selected=Object.hasOwn(variants,lang)?variants[lang]:main;
  return html.replaceAll(main,selected).replace('<link rel="stylesheet"',()=>'<link rel="preload" as="style" href="'+css+'"><link rel="preload" as="script" href="'+selected+'" fetchpriority="high">'+template+'<script>'+early+'</script><link rel="stylesheet"');
 }
 const cold=new Map();
 for(const [lang,url] of Object.entries(variants)){
  const code=files.get(url).body.toString().replace(/\r\n?/g,'\n');
  if(/<\/script/i.test(code))continue;
  const hash="'sha256-"+createHash('sha256').update(code).digest('base64')+"'";
  const page=entry(lang,'<!--initial-data-->').replace('<link rel="preload" as="script" href="'+url+'" fetchpriority="high">','')
   .replace('<link rel="preload" as="style" href="'+css+'">','')
   .replace('<link rel="stylesheet" href="'+css+'">',()=>'<style>'+files.get(css).body.toString()+'</style>')
   .replace('<script defer src="'+url+'"></script>','')
   .replace('</body>',()=>'<script>'+code+'</script></body>');
  cold.set(lang,{page,hash});
 }
 function firstVisit(lang,template){
  const variant=cold.get(lang);
  if(variant)return {html:variant.page.replace('<!--initial-data-->',()=>template),hash:variant.hash};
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
 return {html,send,entry,firstVisit,earlyHash,adminConfig,adminI18n:js(read('i18n.js'))};
}
