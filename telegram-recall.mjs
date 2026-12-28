import {randomBytes} from "node:crypto";

const copy={
  zh:["AM08 为你准备了回归优惠，打开小程序查看当前方案。","查看优惠","停止提醒","是否接收 AM08 的回归优惠提醒？可随时用 /stop 退订。","订阅提醒","已开启提醒。发送 /stop 可退订。","已停止优惠提醒。"],
  en:["There's a welcome-back offer in AM08. Open the app for details.","View offer","Unsubscribe","Receive AM08 win-back offers? Unsubscribe anytime with /stop.","Subscribe","Reminders enabled. Send /stop to unsubscribe.","Reminders stopped."],
  vi:["Ưu đãi trở lại đang chờ bạn tại AM08.","Xem ưu đãi","Hủy đăng ký","Nhận ưu đãi trở lại từ AM08? Dùng /stop để hủy.","Đăng ký","Đã bật nhắc nhở. Gửi /stop để hủy.","Đã tắt nhắc nhở."],
  ja:["AM08で再訪特典をご確認ください。","特典を見る","配信停止","AM08の再訪特典を受け取りますか？ /stop で停止できます。","受け取る","配信を開始しました。停止は /stop から。","配信を停止しました。"],
  ko:["AM08에서 복귀 혜택을 확인하세요.","혜택 보기","수신 거부","AM08 복귀 혜택을 받으시겠어요? /stop 으로 해제할 수 있습니다.","구독","구독했습니다. 해제는 /stop 입니다.","구독을 해제했습니다."]
};

export function createRecall({db,now,fail,audit,transaction,origin,enabled,send,offers}){
  const one=(sql,...args)=>db.prepare(sql).get(...args);
  const run=(sql,...args)=>db.prepare(sql).run(...args);
  db.exec(`
    CREATE TABLE IF NOT EXISTS recall_preferences(
      uid TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      enabled INTEGER NOT NULL,lang TEXT NOT NULL,updated TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS recall_rules(
      campaign TEXT PRIMARY KEY REFERENCES promotions(id),enabled INTEGER NOT NULL,
      cooldown INTEGER NOT NULL,maximum INTEGER NOT NULL,first_hour INTEGER NOT NULL,last_hour INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS recall_delivery(
      id TEXT PRIMARY KEY,campaign TEXT REFERENCES promotions(id),uid TEXT REFERENCES users(id) ON DELETE CASCADE,
      created TEXT NOT NULL,state TEXT NOT NULL,opened TEXT);
    CREATE INDEX IF NOT EXISTS recall_customer ON recall_delivery(uid,created);
  `);
  function configure(actor,b){
    const {campaign,cooldown,maximum,firstHour,lastHour}=b;
    if(typeof campaign!=="string"||!one("SELECT 1 FROM promotions WHERE id=? AND kind='recall'",campaign)
      ||typeof b.enabled!=="boolean"||![cooldown,maximum,firstHour,lastHour].every(Number.isInteger)
      ||cooldown<1||cooldown>90||maximum<1||maximum>5||firstHour<0||firstHour>=lastHour||lastHour>24)
      fail(400,"Invalid reminder settings");
    run("INSERT OR REPLACE INTO recall_rules VALUES(?,?,?,?,?,?)",campaign,+b.enabled,cooldown,maximum,firstHour,lastHour);
    audit(actor,"recall.settings",campaign,{enabled:b.enabled,cooldown,maximum,firstHour,lastHour});
    return {ok:true};
  }
  function command(uid,command,language){
    const lang=Object.hasOwn(copy,String(language).split("-")[0])?language.split("-")[0]:"en";
    const t=copy[lang];
    if(command==="/reminders")return [t[3],[[{text:t[4],callback_data:"remind_on"},{text:t[2],callback_data:"remind_off"}]]];
    const on=command==="remind_on";
    run("INSERT OR REPLACE INTO recall_preferences VALUES(?,?,?,?)",uid,+on,lang,now());
    return [t[on?5:6]];
  }
  function open(uid,key){
    if(typeof key!=="string"||!/^[a-f0-9]{32}$/.test(key))return;
    run("UPDATE recall_delivery SET opened=? WHERE uid=? AND id=? AND state='sent' AND opened IS NULL",now(),uid,key);
  }
  function reserve(){
    const at=now(),hour=Number(at.slice(11,13));
    const candidates=db.prepare(`SELECT m.uid,m.campaign,t.tid,p.lang,c.threshold,
      coalesce((SELECT max(last_seen) FROM user_activity_days WHERE user_id=m.uid),u.created) last
      FROM recall_rules r JOIN promotions c ON c.id=r.campaign
      JOIN promotion_contacts m ON m.campaign=c.id
      JOIN users u ON u.id=m.uid JOIN telegram_users t ON t.uid=m.uid
      JOIN recall_preferences p ON p.uid=m.uid
      WHERE r.enabled=1 AND p.enabled=1 AND c.active=1 AND c.kind='recall' AND c.starts<=? AND c.expires>?
      AND r.first_hour<=? AND r.last_hour>? AND m.queued IS NOT NULL AND m.dismissed IS NULL
      AND m.clicked IS NULL AND m.interest IS NULL AND u.role='user'
      AND NOT EXISTS(SELECT 1 FROM user_admin WHERE user_id=m.uid AND status='suspended')
      AND NOT EXISTS(SELECT 1 FROM staff_roles WHERE user_id=m.uid)
      AND NOT EXISTS(SELECT 1 FROM subscriptions WHERE user_id=m.uid AND expires>?)
      AND NOT EXISTS(SELECT 1 FROM recall_delivery d WHERE d.uid=m.uid AND
        (julianday(?)-julianday(d.created)<r.cooldown OR (d.campaign=c.id AND d.opened IS NOT NULL)))
      AND (SELECT count(*) FROM recall_delivery d WHERE d.uid=m.uid AND d.campaign=c.id)<r.maximum
      ORDER BY m.queued,c.id`).all(at,at,hour,hour,at,at);
    for(const row of candidates){
      if(Date.parse(at)-Date.parse(row.last)<row.threshold*86400000 || !offers(row.uid).some(x=>x.id===row.campaign))continue;
      const key=randomBytes(16).toString("hex");
      // Reserve before the API call. An ambiguous timeout must not cause an immediate duplicate.
      run("INSERT INTO recall_delivery VALUES(?,?,?,?,'sending',NULL)",key,row.campaign,row.uid,at);
      return {...row,key};
    }
  }
  let running=false;
  async function tick(){
    if(!enabled||running)return;
    running=true;
    try{
      const job=transaction(reserve);
      if(!job)return;
      const t=copy[job.lang]||copy.en;
      try{
        await send({chat_id:job.tid,text:t[0],reply_markup:{inline_keyboard:[
          [{text:t[1],web_app:{url:origin+"/telegram?recall="+job.key}}],
          [{text:t[2],callback_data:"remind_off"}]
        ]}});
      }catch(err){
        run("UPDATE recall_delivery SET state='failed' WHERE id=?",job.key);
        if(err.message==="Telegram API 403")run("UPDATE recall_preferences SET enabled=0,updated=? WHERE uid=?",now(),job.uid);
        return;
      }
      run("UPDATE recall_delivery SET state='sent' WHERE id=?",job.key);
    }finally{running=false;}
  }
  function report(){
    return {enabled,subscribers:one("SELECT count(*) n FROM recall_preferences WHERE enabled=1").n,
      rules:db.prepare(`SELECT r.*,count(d.id) attempts,count(CASE WHEN d.state='sent' THEN 1 END) sent,
        count(CASE WHEN d.state='failed' THEN 1 END) failed,count(d.opened) opened,
        count(distinct CASE WHEN EXISTS(SELECT 1 FROM chat_runs x WHERE x.user_id=d.uid AND x.status='completed'
          AND x.created>d.opened AND julianday(x.created)-julianday(d.opened)<=7) THEN d.uid END) chats,
        count(distinct CASE WHEN m.interest>=d.opened AND julianday(m.interest)-julianday(d.opened)<=7 THEN d.uid END) intents,
        count(distinct CASE WHEN EXISTS(SELECT 1 FROM promotion_orders a JOIN orders o ON o.id=a.oid
          WHERE o.user_id=d.uid AND a.campaign=r.campaign AND o.status='paid' AND o.created>=d.opened
          AND julianday(o.created)-julianday(d.opened)<=7) THEN d.uid END) paid
        FROM recall_rules r LEFT JOIN recall_delivery d ON d.campaign=r.campaign
        LEFT JOIN promotion_contacts m ON m.uid=d.uid AND m.campaign=r.campaign GROUP BY r.campaign`).all()};
  }
  return {configure,command,open,tick,report};
}
