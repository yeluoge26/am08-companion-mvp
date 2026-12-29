import { createPartners } from "./partners.mjs";
import { createSessions } from "./sessions.mjs";
import { createCredentials } from "./credentials.mjs";
import { createDatabaseSchema } from "./database-schema.mjs";
import { createHttpResponse } from "./http-response.mjs";
import { createStaticMedia } from "./static-media.mjs";
import { createAuthRoutes } from "./auth-routes.mjs";
import { createCatalogRoutes } from "./catalog-routes.mjs";
import { createCallRoutes } from "./call-routes.mjs";
import { createCreativeRoutes } from "./creative-routes.mjs";
import { createAccountRoutes } from "./account-routes.mjs";
import { createConversationRoutes } from "./conversation-routes.mjs";
import { createOrderRoutes } from "./order-routes.mjs";
import { createApiRouter } from "./api-router.mjs";
import { createRecall } from "./telegram-recall.mjs";
import { createPayments } from "./payments.mjs";
import { createMarketing } from "./marketing.mjs";
import { createCommerce } from "./commerce.mjs";
import { createAdminRoutes } from "./admin-routes.mjs";
import { createPerformance } from "./performance.mjs";
import { brotliCompress, constants as compression } from "node:zlib";
import { edgePurge } from "./edge-purge.mjs";
import { createWebEntry } from "./web-entry.mjs";
import { createSquare } from "./square.mjs";
import { safetyReply } from "./locale.mjs";
import {
  withLocale,
  documentLocale,
  requestLocale,
  loadTranslations,
  roleTranslation,
  displayName,
  displayTags,
} from "./locale.mjs";
import { telegram } from "./telegram.mjs";
import { EventEmitter } from "node:events";
import { createCharacterComments } from "./character-comments.mjs";
import { createGuestChat } from "./guest-chat.mjs";
import { createCharacterPreviews } from "./character-previews.mjs";
import { previewSeeds } from "./character-preview-seeds.mjs";
import { createCreativeWorkspace, orientations } from "./creative-workspace.mjs";
import { loadCatalog, migrateCatalog } from "./catalog-source.mjs";
import { createCatalogPreparation } from "./catalog-preparation.mjs";
import { createCharacterImports } from "./character-imports.mjs";
import { createAgeAccess } from "./age-access.mjs";
import http from "node:http";
import { createCallPool } from "./call-pool.mjs";
import { createVoiceCalls } from "./voice-calls.mjs";
import { createModelBudget } from "./model-budget.mjs";
import { setProviderBudget, generateScene } from "./ai-provider.mjs";
import { createImageScenes } from "./image-scenes.mjs";
import { createStaffSecurity } from "./staff-security.mjs";
import { createFeedback } from "./feedback.mjs";
import { clientIP } from "./client-ip.mjs";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash, createHmac } from "node:crypto";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { modelConfig, generateReply, updateMemory } from "./openai.mjs";
import { createBeta } from "./beta.mjs";
import { createOperations } from "./operations.mjs";
import { createChatHandler } from "./chat-handler.mjs";
import { createTokenEconomy } from "./token-economy.mjs";
import { createRBAC } from "./rbac.mjs";
import { createMetrics } from "./metrics.mjs";
import { createRelationships } from "./relationships.mjs";
import { createContentSafety } from "./content-safety.mjs";
import { createCommunity } from "./community.mjs";
import { createManagement } from "./management.mjs";

const scrypt = promisify(scryptCallback),
  ROOT = path.dirname(fileURLToPath(import.meta.url));
const production = process.env.NODE_ENV === "production";
const PORT = Number(process.env.PORT || 4180),
  HOST = process.env.HOST || "127.0.0.1";
const ORIGIN = process.env.PUBLIC_ORIGIN || `http://127.0.0.1:${PORT}`;
if (production && !ORIGIN.startsWith("https://")) throw Error("Production requires HTTPS PUBLIC_ORIGIN");
const DATA = path.resolve(process.env.DATA_DIR || path.join(ROOT, "data"));
const lab=process.env.AM08_CHAIN_LAB==="1";
const labRoot=path.join(ROOT,"data","chain-lab");
const labDir=process.env.AM08_LOCAL_TRE?path.dirname(DATA):labRoot;
if(lab && labDir!==labRoot && (path.dirname(labDir)!==labRoot||!/^local-[a-zA-Z0-9]+$/.test(path.basename(labDir))))throw Error("Invalid sandbox path");
if(lab && (production||HOST!=="127.0.0.1"||ORIGIN!=="http://127.0.0.1:"+PORT||DATA!==path.join(labDir,"sandbox")))throw Error("Testnet requires isolated loopback sandbox");
if(!lab && DATA.startsWith(labRoot+path.sep))throw Error("Testnet sandbox only");
loadTranslations(DATA);
fs.mkdirSync(DATA, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(path.join(DATA, "app.sqlite"));
createDatabaseSchema({ db });

const pendingReplies = new Set();

const now = () => new Date().toISOString(),
  id = () => randomBytes(16).toString("hex"),
  hash = (x) => createHash("sha256").update(x).digest("hex");
const one = (q, ...a) => db.prepare(q).get(...a),
  all = (q, ...a) => db.prepare(q).all(...a),
  run = (q, ...a) => db.prepare(q).run(...a);
const fail = (status, message) => {
  throw Object.assign(Error(message), { status });
};
function transaction(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
const { json, readBody } = createHttpResponse({ brotliCompress, compression, fail });
function audit(actor, action, target, detail = {}) {
  run("INSERT INTO audit VALUES(?,?,?,?,?,?)", id(), actor, action, target, JSON.stringify(detail), now());
}
const operations = createOperations({ db, transaction, audit, fail, now });
const { passwordHash, passwordValid, text, password, email, safeUser, limit } = createCredentials({
  randomBytes,
  scrypt,
  timingSafeEqual,
  fail,
  one,
  run,
});

const catalogPreparation = createCatalogPreparation({ db, data: DATA, fail, text, now, audit, transaction });
const characterImports = createCharacterImports({ db, data: DATA, fail, now, audit, text, transaction });
const ageAccess = createAgeAccess({ db, transaction, fail, now, audit, text });
function publicCharacter(c) {
  const result = serializeCharacter(c, ageAccess.assetRestricted);
  const thumb = square.preview(result);
  return thumb ? { ...result, thumb } : result;
}
function catalogCharacters(rows, paths = ageAccess.restrictedPaths()) {
  const restricted = (path) => paths.has(path);
  return rows.map((c) => serializeCharacter(c, restricted));
}
function serializeCharacter(c, restricted) {
  const settings = JSON.parse(c.settings || "{}");
  delete settings.prompt;
  const contentRating = ageAccess.rating(c.id).rating;
  const media = (x, kind) =>
    x && restricted(new URL(x, ORIGIN).pathname) ? "/private-media/" + c.id + "/" + kind : x;
  settings.gallery = (settings.gallery || []).map((x, i) => media(x, "gallery-" + i));
  if (settings.greetingAudio) settings.greetingAudio = media(settings.greetingAudio, "greeting");
  c = { ...c, contentRating, image: media(c.image, "image"), video: media(c.video, "video") };
  if (community.blocked("character", c.id))
    return {
      ...c,
      name: "Content unavailable",
      description: "Content removed after review",
      image: "",
      video: null,
      settings: {},
      moderated: true,
    };
  if (!c.owner_id && settings.personality)
    settings.personality = roleTranslation(c.id, "shortPersonality", settings.personality);
  return {
    ...c,
    ...(!c.owner_id ? { name: displayName(c.id, c.name), originalName: c.name } : {}),
    description: c.owner_id ? c.description : roleTranslation(c.id, "description", c.description),
    age: settings.ageKnown === false ? null : c.age,
    settings,
    tags: displayTags(management.characterInfo(c).tags || ""),
    seo_title: management.characterInfo(c).seo_title || "",
    seo_description: management.characterInfo(c).seo_description || "",
  };
}
function visibleCharacter(cid, user, allowHidden = false) {
  const c = one("SELECT * FROM characters WHERE id=?", cid);
  if (
    !c ||
    !ageAccess.visible(cid, user?.id) ||
    (!allowHidden && community.blocked("character", cid)) ||
    (c.owner_id && c.owner_id !== user?.id) ||
    (!allowHidden && !c.owner_id && !management.published(cid))
  )
    fail(404, "Character not found");
  return c;
}
const PLANS = [
  { id: "monthly", name: "1 Month", months: 1, amount: 999, currency: "USD", tokens: 100 },
  { id: "quarterly", name: "3 Months", months: 3, amount: 2697, currency: "USD", tokens: 300 },
  { id: "annual", name: "12 Months", months: 12, amount: 4788, currency: "USD", tokens: 1200 },
];
const assetRoot = path.resolve(process.env.ASSET_DIR || path.join(ROOT, "public/assets"));
const catalogue = loadCatalog(ROOT, DATA),
  catalog = catalogue.source.characters;
transaction(() => {
  for (const c of catalog) {
    run(
      `INSERT INTO characters(id,owner_id,name,age,style,gender,description,image,video,route,settings,created) VALUES(?,NULL,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`,
      String(c.id),
      c.name,
      Math.max(18, Number(c.age) || 18),
      c.style || "Realistic",
      c.gender || "female",
      c.description || "A character from the public collection.",
      c.image,
      c.video || null,
      c.route || null,
      JSON.stringify(c.settings || {}),
      now(),
    );
  }
});
if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
  const adminEmail = email(process.env.ADMIN_EMAIL);
  if (!one("SELECT id FROM users WHERE email=?", adminEmail)) {
    run(
      "INSERT INTO users VALUES(?,?,?,?,?,?)",
      id(),
      adminEmail,
      "Administrator",
      await passwordHash(password(process.env.ADMIN_PASSWORD)),
      "admin",
      now(),
    );
  }
}
const partners = createPartners({
  db,
  run,
  one,
  all,
  transaction,
  id,
  now,
  hash,
  fail,
  email,
  password,
  passwordHash,
  passwordValid,
  production,
  limit,
  text,
  audit,
  ORIGIN,
  clientIP,
  json,
  verifyMutation,
});
const management = createManagement({
  partners,
  db,
  transaction,
  audit,
  fail,
  now,
  id,
  text,
  json,
  operations,
  catalog,
  seeds: PLANS,
  availableBalance: (uid) => economy.balance(uid).available,
});
const economy = createTokenEconomy({ db, transaction, fail, id, now, audit });
const relationships = createRelationships({ db, transaction, id, now, fail, audit });
const community = createCommunity({ db, transaction, fail, id, now, audit, text, visibleCharacter });
const square = createSquare({
  db,
  data: DATA,
  access: ageAccess,
  community,
  operations,
  displayName,
  displayTags,
  fail,
});
const safety = createContentSafety({ db, transaction, fail, id, now, audit, text, json });
const beta = createBeta({ db, transaction, fail, id, now, audit, text, json, operations, limit });
const metrics = createMetrics({ db, now, fail });
const rbac = createRBAC({
  db,
  transaction,
  now,
  id,
  fail,
  audit,
  text,
  email,
  password,
  passwordHash,
  passwordValid,
  json,
});
// All accounts are ordinary users unless explicitly bootstrapped by the operator.
const { sessionCookie, getSession, authenticate, newSession } = createSessions({
  one,
  hash,
  fail,
  randomBytes,
  run,
  production,
});

function verifyMutation(req, session) {
  if (req.headers.origin !== ORIGIN) fail(403, "Origin not allowed");
  if (session && req.headers["x-csrf-token"] !== session.csrf) fail(403, "Invalid CSRF token");
}
async function sendReset(email, token) {
  const message = {
    to: email,
    subject: "Reset your companion account password",
    text: `Reset your password within 15 minutes: ${ORIGIN}/#reset/${token}\nIf you did not request this, ignore this message.`,
  };
  if (process.env.MAIL_MODE === "outbox" && !production) {
    const outbox = path.join(DATA, "outbox");
    fs.mkdirSync(outbox, { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(outbox, id() + ".json"), JSON.stringify(message), { mode: 0o600 });
    return;
  }
  if (!process.env.MAIL_WEBHOOK_URL || !process.env.MAIL_WEBHOOK_TOKEN)
    fail(503, "Email delivery is not configured");
  const destination = new URL(process.env.MAIL_WEBHOOK_URL);
  if (destination.protocol !== "https:") fail(503, "Email adapter requires HTTPS");
  const r = await fetch(destination, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + process.env.MAIL_WEBHOOK_TOKEN,
    },
    body: JSON.stringify(message),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) fail(503, "Email delivery is temporarily unavailable");
}
function grantOrder(order, eventKey) {
  if(one("SELECT 1 FROM usdt_invoices WHERE oid=?",order.id))fail(409,"USDT requires chain confirmation");
  return management.grant(order, eventKey);
}

const staffSecurity = createStaffSecurity({ db, data: DATA, fail, audit, now, passwordValid, limit });
const previews = createCharacterPreviews({
  db,
  fail,
  now,
  audit,
  text,
  transaction,
  visibleCharacter,
  safety,
});
for (const seed of previewSeeds) {
  if (
    one("SELECT id FROM characters WHERE id=?", seed.characterId) &&
    !one("SELECT character_id FROM character_previews WHERE character_id=?", seed.characterId)
  )
    previews.save(null, seed.characterId, { ...seed, version: 0 });
}
const imageScenes = createImageScenes({
  db,
  fail,
  visibleCharacter,
  mask: community.mask,
  personaPrompt: management.personaPrompt,
  generate: generateScene,
  config: operations.config,
  safety,
  limit,
});
const guestChat = createGuestChat({
  db,
  fail,
  now,
  id,
  text,
  json,
  limit,
  clientIP,
  production,
  operations,
  safety,
  publicCharacter,
  visibleCharacter,
  management,
  audit,
  imageScenes,
});
const comments = createCharacterComments({
  db,
  fail,
  id,
  now,
  text,
  audit,
  visibleCharacter,
  safety,
  community,
  limit,
  transaction,
});
const creative = createCreativeWorkspace({ db, fail, id, now, visibleCharacter, mask: community.mask });
const feedback = createFeedback({ db, transaction, fail, id, now, audit, text, limit });
const modelBudget = createModelBudget({ db, config: operations.config, transaction, now, fail, audit });
setProviderBudget(modelBudget);
if (catalogue.private) migrateCatalog(db, catalogue.source, now(), catalogue.personas);
// Remove an unrelated explicit state-template accidentally included in this source synopsis. Preserve the reviewed story and persona.
{
  const cid = "cl-01M7Z0DHZ27KN91R9J2JFNCNQV",
    c = one("SELECT description,settings FROM characters WHERE id=?", cid);
  if (c?.description.includes("### 给想要加上状态栏的玩家") && c.description.includes("小穴状态")) {
    const description = c.description.split("### 给想要加上状态栏的玩家")[0].trim(),
      settings = JSON.parse(c.settings);
    if (settings.prompt) settings.prompt = settings.prompt.replace(c.description, description);
    run(
      "UPDATE characters SET description=?,settings=? WHERE id=?",
      description,
      JSON.stringify(settings),
      cid,
    );
    audit(null, "character.source-template.cleaned", cid, {
      reason: "Removed unrelated explicit source template; retained non-explicit story",
    });
  }
}
const voiceCalls = createVoiceCalls({
  db,
  fail,
  id,
  now,
  audit,
  limit,
  operations,
  visibleCharacter,
  community,
});
const digitalHuman = createCallPool({
  db,
  transaction,
  fail,
  id,
  now,
  audit,
  limit,
  operations,
  visibleCharacter,
  community,
  origin: ORIGIN,
  economy,
  text,
});
const handleChat = createChatHandler({
  db,
  metrics,
  relationships,
  operations,
  transaction,
  audit,
  fail,
  now,
  id,
  text,
  json,
  limit,
  publicCharacter,
  visibleCharacter,
  pendingReplies,
  community,
  safety,
  management,
});

function openConversation(user, character) {
  const cid = id();
  const existing = one(
    "SELECT * FROM conversations WHERE user_id=? AND character_id=?",
    user.id,
    character.id,
  );
  if (existing) return { conversation: existing, created: false };
  transaction(() => {
    run(
      "INSERT INTO conversations VALUES(?,?,?,?,?,?)",
      cid,
      user.id,
      character.id,
      character.name,
      now(),
      now(),
    );
    const original = management.characterInfo(character).greeting,
      greeting = character.owner_id ? original : roleTranslation(character.id, "greeting", original);
    if (greeting) {
      const blocked =
        (original !== greeting && safety.check(user, cid, original, "greeting:" + cid, "output")) ||
        safety.check(user, cid, greeting, "greeting:" + cid, "output");
      run(
        "INSERT INTO messages VALUES(?,?,?,?,?)",
        id(),
        cid,
        "assistant",
        blocked ? safetyReply(operations.config().outputFallback) : greeting,
        now(),
      );
    }
  });
  return { created: true, conversation: one("SELECT * FROM conversations WHERE id=?", cid) };
}
const recall=createRecall({db,now,fail,audit,transaction,origin:ORIGIN,
  enabled:Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_POLLING!=="false"),
  send:payload=>tg.notify(payload),offers:uid=>marketing.offers(uid)});
const tg = telegram({
  recall,
  onReferral: partners.telegramTouch,
  db,
  token: process.env.TELEGRAM_BOT_TOKEN,
  origin: ORIGIN,
  fail,
  visibleCharacter,
  ageAccess,
  operations,
  metrics,
  community,
  async create(person) {
    const uid = id(),
      digest = await passwordHash(randomBytes(32).toString("hex"));
    transaction(() => {
      if (one("SELECT uid FROM telegram_users WHERE tid=?", String(person.id))) return;
      run(
        "INSERT INTO users VALUES(?,?,?,?,?,?)",
        uid,
        uid + "@telegram.invalid",
        String(person.first_name || "Telegram").slice(0, 60),
        digest,
        "user",
        now(),
      );
      run("INSERT INTO user_admin(user_id,adult_confirmed,source) VALUES(?,1,'telegram')", uid);
      run("INSERT INTO telegram_users(tid,uid) VALUES(?,?)", String(person.id), uid);
      partners.bindTelegram(uid, person.id);
      audit(uid, "account.created", uid, { source: "telegram" });
    });
  },
  conversation: (user, c) => openConversation(user, c).conversation,
  async reply(user, conv, content, key) {
    const response = new EventEmitter();
    let result;
    response.writeHead = (status) => {
      response.status = status;
    };
    response.end = (body) => {
      result = JSON.parse(body);
      response.writableEnded = true;
    };
    await handleChat({ headers: { "idempotency-key": key } }, response, { content }, conv, user);
    if (response.status >= 400) fail(response.status, "Chat unavailable");
    return result;
  },
});
if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_POLLING !== "false") void tg.poll();
function publicPlans() {
  return {
    plans: management.plans(),
    billingMode: process.env.CHECKOUT_URL
      ? "external"
      : process.env.ALLOW_MANUAL_SETTLEMENT === "true"
        ? "manual"
        : "unavailable",
    recurring: false,
  };
}
function anonymousMe() {
  return { user: null, csrf: null, modelEnabled: modelConfig().enabled };
}
const performanceStats = createPerformance({ db, now, transaction, fail });
performanceStats.prune();
setInterval(() => performanceStats.prune(), 3600000).unref();
const marketing = createMarketing({recall,db,one,all,run,now,id,fail,audit,transaction,management,visibleCharacter,
  publicRole:cid=>ageAccess.visible(cid,null)&&!community.blocked("character",cid)});
marketing.queue();
setInterval(()=>recall.tick().catch(()=>console.warn("Recall worker unavailable")),60000).unref();
setInterval(()=>{try {marketing.queue();} catch {console.warn("Recall queue unavailable");}},3600000).unref();
const commerce = createCommerce({db,now,fail,management});
const wallet=lab?await (await import("./chain-wallet.mjs")).labWallet():null;
const payments=createPayments({wallet,db,one,all,run,now,id,fail,audit,transaction,management,marketing,commerce,limit});
if(!production)setInterval(()=>payments.tick().catch(()=>console.warn("USDT checks unavailable")),lab&&process.env.AM08_LOCAL_TRE?1000:10000).unref();
const adminRoutes = createAdminRoutes({
  payments,
  marketing,
  commerce,
  partners,
  rbac,
  comments,
  previews,
  digitalHuman,
  catalogPreparation,
  characterImports,
  ageAccess,
  staffSecurity,
  feedback,
  safety,
  metrics,
  modelBudget,
  beta,
  relationships,
  economy,
  community,
  management,
  operations,
  modelConfig,
  grantOrder,
  transaction,
  one,
  all,
  run,
  text,
  now,
  id,
  audit,
  json,
  fail,
  DATA,
  catalog,
  performanceStats,
});
const authRoutes = createAuthRoutes({
  recall,
  commerce,
  partners,
  limit,
  clientIP,
  tg,
  json,
  fail,
  newSession,
  metrics,
  safeUser,
  email,
  text,
  password,
  one,
  id,
  passwordHash,
  run,
  now,
  audit,
  passwordValid,
  staffSecurity,
  rbac,
  management,
  production,
  randomBytes,
  hash,
  sendReset,
  transaction,
  authenticate,
});
const catalogRoutes = createCatalogRoutes({
  json,
  anonymousMe,
  authenticate,
  one,
  modelConfig,
  economy,
  management,
  publicPlans,
  square,
  all,
  operations,
  ageAccess,
  community,
  catalogCharacters,
  publicCharacter,
  visibleCharacter,
  guestChat,
  previews,
});
const callRoutes = createCallRoutes({ json, voiceCalls, digitalHuman, all });
const creativeRoutes = createCreativeRoutes({ json, imageScenes, creative, feedback, id, beta });
const accountRoutes = createAccountRoutes({
  json,
  economy,
  community,
  limit,
  fail,
  digitalHuman,
  voiceCalls,
  one,
  passwordValid,
  text,
  transaction,
  all,
  pendingReplies,
  run,
  audit,
  production,
  operations,
  sessionCookie,
  passwordHash,
  password,
  management,
  newSession,
  ageAccess,
  creative,
});
const conversationRoutes = createConversationRoutes({
  operations,
  fail,
  text,
  orientations,
  ageAccess,
  ORIGIN,
  catalog,
  one,
  id,
  run,
  now,
  json,
  publicCharacter,
  visibleCharacter,
  all,
  pendingReplies,
  catalogCharacters,
  community,
  management,
  displayName,
  openConversation,
  relationships,
  modelConfig,
  handleChat,
});
const orderRoutes = createOrderRoutes({
  payments,
  marketing,
  commerce,
  fail,
  json,
  economy,
  all,
  operations,
  text,
  one,
  management,
  limit,
  id,
  transaction,
  run,
  now,
  audit,
});

const { api } = createApiRouter({
  commerce,
  partners,
  getSession,
  rbac,
  metrics,
  json,
  digitalHuman,
  operations,
  modelConfig,
  readBody,
  fail,
  createHmac,
  timingSafeEqual,
  text,
  transaction,
  one,
  grantOrder,
  run,
  now,
  verifyMutation,
  authenticate,
  limit,
  hash,
  clientIP,
  performanceStats,
  guestChat,
  previews,
  comments,
  authRoutes,
  catalogRoutes,
  id,
  ageAccess,
  callRoutes,
  creativeRoutes,
  visibleCharacter,
  relationships,
  accountRoutes,
  conversationRoutes,
  orderRoutes,
  adminRoutes,
});

const { serve } = createStaticMedia({
  path,
  fs,
  createWebEntry,
  ROOT,
  fail,
  getSession,
  square,
  anonymousMe,
  operations,
  publicPlans,
  guestChat,
  authenticate,
  rbac,
  characterImports,
  catalogPreparation,
  structuredClone,
  catalogue,
  ageAccess,
  ORIGIN,
  catalogCharacters,
  visibleCharacter,
  assetRoot,
});

const invalidation = edgePurge(db);
if (production && !invalidation.enabled)
  console.warn("Cloudflare purge unavailable. Public thumbnails expire after 60 seconds.");
const purgeTimer = setInterval(invalidation.flush, invalidation.enabled ? 1000 : 60000);
purgeTimer.unref();
const server = http.createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader("Permissions-Policy", "camera=(self), microphone=(self), geolocation=()");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self' https://web.sdk.qcloud.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' https://*.cloud-rtc.com wss://*.cloud-rtc.com https://*.cloud-rtc.net wss://*.cloud-rtc.net https://yun.tim.qq.com https://*.qcloud.com wss://*.qcloud.com https://*.tencentcloudapi.com https://*.rtc.qq.com wss://*.rtc.qq.com https://*.tencent.com https://*.myqcloud.com https://*.tencentcloud.com wss://*.tencentcloud.com; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
  );
  if (production) res.setHeader("Strict-Transport-Security", "max-age=31536000");
  try {
    const url = new URL(req.url, ORIGIN);
    if (req.method === "GET" && /^\/r\/[a-f0-9]{32}$/.test(url.pathname))
      return partners.redirect(req, res, url.pathname.slice(3));
    if (["/partner", "/partner/", "/affiliate-program"].includes(url.pathname))
      url.pathname = "/partner.html";
    await withLocale(
      ["/", "/index.html"].includes(url.pathname) ? documentLocale(req) : requestLocale(req),
      () => (url.pathname.startsWith("/api/") ? api(req, res, url) : serve(req, res, url)),
    );
  } catch (e) {
    if (!res.headersSent) {
      const status = e.status || 500;
      if (status === 500) console.error("Request failed:", e.message);
      json(res, status, { error: status === 500 ? "Internal server error" : e.message });
    } else res.destroy();
  }
});
server.requestTimeout = 30000;
server.headersTimeout = 10000;
server.listen(PORT, HOST, () =>
  console.log(`Companion MVP ready: http://${HOST}:${PORT} | AI configured: ${modelConfig().enabled}`),
);
const cleanup = setInterval(() => {
  partners.cleanup();
  run("DELETE FROM telegram_partner_launch WHERE expires<=?",Date.now());
  run("DELETE FROM sessions WHERE expires<?", Date.now());
  run("DELETE FROM login_limits WHERE reset<?", Date.now());
  run("DELETE FROM password_resets WHERE expires<?", Date.now());
}, 3600000);
cleanup.unref();
function stop() {
  clearInterval(purgeTimer);
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
