import path from 'node:path';
import fs from 'node:fs';

export function createSquare({db,data,access,community,operations,displayName,displayTags,fail}){
 const directory=path.join(data,'square-v1');
 const fileName=src=>/^\/?assets\/cardland\/([a-f0-9]{64}\.(?:jpe?g|webp|png))$/.exec(src)?.[1];
 const thumbnail=name=>path.join(directory,name+'.webp');
 // Ratings and moderation are checked afresh, including on conditional requests.
 const query=db.prepare("SELECT c.id,c.name,c.image,c.age,c.gender,c.style,a.tags,"+
  "COALESCE(r.rating,json_extract(c.settings,'$.contentRating'),'standard') AS rating,"+
  "json_extract(c.settings,'$.ageKnown') AS known,json_extract(c.settings,'$.orientation') AS orientation "+
  "FROM characters c LEFT JOIN character_admin a ON a.character_id=c.id LEFT JOIN character_ratings r ON r.character_id=c.id "+
  "WHERE c.owner_id IS NULL AND COALESCE(a.status,'published')='published' AND NOT EXISTS "+
  "(SELECT 1 FROM reports p JOIN moderation_decisions d ON d.report_id=p.id WHERE p.target_type='character' AND p.target_id=c.id AND d.action='hide' AND d.active=1) "+
  "ORDER BY CASE WHEN ?=1 THEN CASE a.persona_status WHEN 'refined' THEN 2 WHEN 'reviewed' THEN 1 ELSE 0 END ELSE 0 END DESC,COALESCE(a.rank,0) DESC,c.created DESC,c.rowid");
 function list(params,uid){
  const page=Number(params.get('page')??1),limit=Number(params.get('limit')??18);
  if(!Number.isSafeInteger(page)||page<1||page>100000||!Number.isInteger(limit)||limit<1||limit>48)fail(400,'Invalid page');
  const category=params.get('category')||'all',orientation=params.get('orientation')||'all',style=params.get('style')||'all';
  const term=(params.get('q')||'').trim().toLowerCase(),sort=params.get('sort')==='name';
  const adult=!!uid&&access.allowed(uid);
  const rows=query.all(Number(operations.config().preferReviewed)).filter(c=>{
   if(c.rating!=='standard'&&!(c.rating==='adult'&&adult))return false;
   if(category==='anime'&&c.style!=='Anime'||category==='girls'&&c.gender!=='female'||category==='guys'&&c.gender!=='male'||category==='other'&&['male','female'].includes(c.gender))return false;
   if(orientation!=='all'&&(c.orientation||'unspecified')!==orientation||style!=='all'&&c.style!==style)return false;
   if(sort||term)c.label=displayName(c.id,c.name);
   return !term||[c.name,c.label,c.tags,displayTags(c.tags||'')].join(' ').toLowerCase().includes(term);
  });
  if(sort)rows.sort((a,b)=>a.label.localeCompare(b.label)||a.id.localeCompare(b.id));
  const paths=access.restrictedPaths();
  const characters=rows.slice((page-1)*limit,page*limit).map(c=>{
   const name=fileName(c.image),locked=c.image&&paths.has(new URL(c.image,'https://local.test/').pathname);
   const image=locked?'/private-media/'+c.id+'/image':c.image;
   const thumb=!locked&&c.rating==='standard'&&name&&fs.existsSync(thumbnail(name))?'/square-thumb/'+encodeURIComponent(c.id)+'/'+name+'.webp':null;
   const small=thumb&&fs.existsSync(thumbnail(name+'.small'))?thumb.slice(0,-5)+'.small.webp':null;
   return {id:c.id,small,name:c.label||displayName(c.id,c.name),image,thumb,age:c.known===0?null:c.age,style:c.style};
  });
  return {characters,page,total:rows.length,pages:Math.ceil(rows.length/limit)};
 }
 function serve(req,res,pathname){
  // Cloudflare may otherwise cache 404s, including for newly approved cards.
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Cloudflare-CDN-Cache-Control','no-store');
  const match=/^\/square-thumb\/([a-zA-Z0-9_-]+)\/([a-f0-9]{64}\.(?:jpe?g|webp|png))(\.small)?\.webp$/.exec(pathname);
  if(!match)fail(404,'Media not found');
  const [,id,name,size=""]=match;
  const row=db.prepare("SELECT c.image FROM characters c LEFT JOIN character_admin a ON a.character_id=c.id LEFT JOIN character_ratings r ON r.character_id=c.id WHERE COALESCE(r.rating,json_extract(c.settings,'$.contentRating'),'standard')='standard' AND c.id=? AND c.owner_id IS NULL AND COALESCE(a.status,'published')='published'").get(id);
  if(!row||fileName(row.image)!==name||!access.visible(id,null)||community.blocked('character',id)||access.assetRestricted('/assets/cardland/'+name))fail(404,'Media not found');
  const file=thumbnail(name+size),stat=fs.statSync(file,{throwIfNoEntry:false});
  if(!stat?.isFile())fail(404,'Media not found');
  const etag='"v1-'+name+size+'"';
  res.setHeader('ETag',etag);
  // Only public, content-addressed portraits. Keep revocation lag bounded.
  res.setHeader('Cache-Control','private, no-cache, must-revalidate');
  if(!req.url?.includes('?'))res.setHeader('Cloudflare-CDN-Cache-Control','public, max-age=60, must-revalidate');
  if(req.headers['if-none-match']===etag){res.writeHead(304);return res.end()}
  res.writeHead(200,{'Content-Type':'image/webp','Content-Length':stat.size});
  if(req.method==='HEAD')return res.end();
  fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
 }
 function preview(c){
  const name=fileName(c.image);
  return !c.owner_id&&c.contentRating==='standard'&&name&&fs.existsSync(thumbnail(name))
   ?'/square-thumb/'+encodeURIComponent(c.id)+'/'+name+'.webp':null;
 }
 return {list,serve,preview};
}
