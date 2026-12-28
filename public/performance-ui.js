(()=>{
 const strings={
  'zh-CN':'真实用户性能|全部页面|角色广场|角色详情|聊天|其他页面|国家或地区|首屏|接口|聊天首字|样本|首屏 ≤ 1 秒|暂无样本|节点|未知|首屏从打开页面到可见图片解码或聊天可用，接口统计普通请求，首字从发送到首次显示回复。数值为耗时分桶上界，按 UTC 日期筛选。少于 20 条样本仅供参考。|全部国家或地区',
  en:'Real user performance|All pages|Square|Profile|Chat|Other pages|Country or region|First screen|API|First text|Samples|Ready ≤ 1 s|No samples|Edge|Unknown|Screen measures visible image decoding or chat readiness. API excludes streams. First text starts at send. Percentiles use bucket upper bounds and UTC dates. Treat fewer than 20 samples cautiously.|All countries',
  ja:'実ユーザーの性能|全ページ|広場|プロフィール|チャット|その他|国・地域|初期表示|API|最初の文字|件数|1秒以内|データなし|拠点|不明|初期表示は画像のデコードまたはチャットの準備完了まで。API は通常のリクエストのみ。初回応答は送信から計測。UTC 日付と区間上限を使用。20件未満は参考値です。|全地域',
  ko:'실사용자 성능|전체 페이지|광장|프로필|채팅|기타|국가 및 지역|첫 화면|API|첫 글자|표본|1초 이내|자료 없음|거점|미상|첫 화면은 이미지 디코딩 또는 채팅 준비까지, 첫 글자는 전송부터 측정합니다. API는 일반 요청만 포함합니다. UTC 기준 구간 상한값이며 20건 미만은 참고용입니다.|모든 지역',
  vi:'Hiệu suất người dùng thực|Mọi trang|Khám phá|Hồ sơ|Trò chuyện|Trang khác|Quốc gia|Màn hình đầu|API|Chữ đầu tiên|Số mẫu|Trong 1 giây|Chưa có mẫu|Điểm mạng|Không rõ|Đo tới khi ảnh hiển thị hoặc trò chuyện sẵn sàng. API không tính luồng. Chữ đầu tiên tính từ lúc gửi. Dùng cận trên theo nhóm và ngày UTC. Dưới 20 mẫu chỉ để tham khảo.|Mọi quốc gia'
 };
 const focus=['JP','KR','VN'];
 const pages=['','home','profile','chat','other'];
 const metrics=['screen','api','first'];
 let rows=[],country='',page='';
 const labels=()=>(strings[window.CandyI18n?.locale]||strings.en).split('|');
 function stats(groups,key){
  const bins=groups.filter(r=>r.metric===key).flatMap(r=>r.bins).sort((a,b)=>a[0]-b[0]);
  const n=bins.reduce((sum,b)=>sum+b[1],0);
  function percentile(p){
   let left=Math.ceil(n*p);
   for(const [ms,count] of bins)if((left-=count)<=0)return ms;
  }
  const fast=bins.reduce((sum,[ms,count])=>sum+(ms<=1000?count:0),0);
  return n?{n,median:percentile(.5),p75:percentile(.75),p95:percentile(.95),fast:Math.round(100*fast/n)}:null;
 }
 function draw(){
  const t=labels();
  const names=new Intl.DisplayNames([window.CandyI18n?.locale||'en'],{type:'region'});
  const name=c=>c==='ZZ'?t[14]:names.of(c)||c;
  const countries=[...new Set([...focus,...rows.map(r=>r.country).sort()])];
  const visible=rows.filter(r=>!page||r.page===page);
  const result=(list,key)=>{
   const d=stats(list,key);
   return d?'<strong>'+d.median+' ms</strong><br><small>P75 '+d.p75+' · P95 '+d.p95+' ms<br>'+t[10]+' '+d.n+'</small>':'—';
  };
  const cards=focus.map(c=>{
   const list=visible.filter(r=>r.country===c),d=stats(list,'screen');
   return '<article class="panel"><b>'+name(c)+' · '+c+'</b><h3>'+(d?d.fast+'%':t[12])+'</h3><progress max="100" value="'+(d?.fast||0)+'"></progress><div>'+t[11]+' · '+(d?.n||0)+'</div></article>';
  }).join('');
  const table=countries.filter(c=>!country||c===country).map(c=>{
   const list=visible.filter(r=>r.country===c);
   if(!list.length)return '';
   const row=(label,items)=>'<tr><td>'+label+'</td>'+metrics.map(k=>'<td>'+result(items,k)+'</td>').join('')+'</tr>';
   return row(name(c)+' · '+c,list)+[...new Set(list.map(r=>r.edge))].sort().map(edge=>row('<small>↳ '+t[13]+' '+edge+'</small>',list.filter(r=>r.edge===edge))).join('');
  }).join('');
  return '<div class="rum-cards">'+cards+'</div><div class="table-wrap"><table><thead><tr>'+t.slice(6,10).map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+(table||'<tr><td colspan="4">'+t[12]+'</td></tr>')+'</tbody></table></div>';
 }
 window.renderPerformance=data=>{
  rows=(data||[]).filter(r=>/^[A-Z]{2}$/.test(r.country)&&/^[A-Z]{3}$/.test(r.edge));
  const t=labels();
  const countries=[...new Set(['',...focus,...rows.map(r=>r.country).sort()])];
  if(!countries.includes(country))country='';
  const select=(id,label,items,value,format)=>'<select aria-label="'+label+'" id="'+id+'">'+items.map((v,i)=>'<option value="'+v+'" '+(value===v?'selected':'')+'>'+format(v,i)+'</option>').join('')+'</select>';
  return '<section id="rum" class="panel section" translate="no"><div class="toolbar"><h2>'+t[0]+'</h2>'+select('rum-page',t[1],pages,page,(_,i)=>t[i+1])+select('rum-country',t[6],countries,country,v=>v||t[16])+'</div><div id="rum-results">'+draw()+'</div><p class="muted">'+t[15]+'</p></section>';
 };
 document.addEventListener('change',e=>{
  if(e.target.id==='rum-country')country=e.target.value;
  else if(e.target.id==='rum-page')page=e.target.value;
  else return;
  document.querySelector('#rum-results').innerHTML=draw();
 });
})();
