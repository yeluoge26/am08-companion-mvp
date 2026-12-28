export function createAuthRoutes({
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
}) {
  return async function authRoutes(req, res, url, route, method, session, body, user, access) {
    if (route === "/api/telegram/login" && method === "POST") {
      limit("tg-login:" + clientIP(req), 60, 60000);
      const u = await tg.login(body);
      if (!u && body.existingOnly === true) return json(res, 200, { needsConsent: true });
      if (session && session.user_id !== u.id) fail(409, "当前已登录其他账号，请先退出再重新打开小程序");
      const csrf = session?.csrf || newSession(res, u);
      if(body.recall) recall.open(u.id,body.recall);
      metrics.touch(u.id);
      return json(res, 200, { user: safeUser(u), csrf });
    }
    if (route === "/api/auth/register" && method === "POST") {
      limit(`register:${clientIP(req)}`, 6);
      const addr = email(body.email),
        name = text(body.name, 60),
        pass = password(body.password);
      if (body.adult !== true) fail(400, "Confirm that you are at least 18");
      if (one("SELECT id FROM users WHERE email=?", addr)) fail(409, "This email is already registered");
      const uid = id(),
        digest = await passwordHash(pass);
      transaction(() => {
        try {
          run("INSERT INTO users VALUES(?,?,?,?,?,?)", uid, addr, name, digest, "user", now());
        } catch (e) {
          if (String(e).includes("UNIQUE")) fail(409, "This email is already registered");
          throw e;
        }
        run("INSERT OR IGNORE INTO user_admin(user_id,adult_confirmed,source) VALUES(?,1,?)", uid, "direct");
        partners.bindWeb(uid, req);
      });
      const user = one("SELECT * FROM users WHERE id=?", uid);
      const csrf = newSession(res, user);
      if (route === "/api/auth/register") commerce.registered(body.visit);
      audit(uid, "account.created", uid);
      metrics.touch(uid);
      return json(res, 201, { user: safeUser(user), csrf });
    }
    if (["/api/auth/login", "/api/auth/admin-login"].includes(route) && method === "POST") {
      const addr = email(body.email);
      limit(`login:${clientIP(req)}`, 30);
      limit(`account:${addr}`, 12);
      const user = one("SELECT * FROM users WHERE email=?", addr);
      const pass = text(body.password, 128);
      if (route === "/api/auth/admin-login") access.actor = user?.id || null;
      // A real scrypt operation also runs for unknown accounts.
      const valid = await passwordValid(
        pass,
        user?.password || "00000000000000000000000000000000:" + Buffer.alloc(64).toString("hex"),
      );
      if (
        !user ||
        !valid ||
        one("SELECT password FROM users WHERE id=?", user.id)?.password !== user.password
      )
        fail(401, "Incorrect email or password");
      if (user.role === "admin") staffSecurity.verify(user.id, body.code);
      if (route === "/api/auth/admin-login" && (user.role !== "admin" || !rbac.identity(user.id)))
        fail(403, "Administrator access required");
      if (rbac.identity(user.id)?.status === "disabled") fail(403, "Staff account is disabled");
      if (management.userState(user.id).status === "suspended")
        fail(403, "Account suspended. Contact the operator.");
      const csrf = newSession(res, user, route === "/api/auth/admin-login" ? "admin_sid" : "sid");
      if (route === "/api/auth/login") metrics.touch(user.id);
      return json(res, 200, { user: safeUser(user), csrf });
    }
    if (route === "/api/auth/forgot" && method === "POST") {
      if (
        !(process.env.MAIL_MODE === "outbox" && !production) &&
        (!process.env.MAIL_WEBHOOK_URL || !process.env.MAIL_WEBHOOK_TOKEN)
      )
        fail(503, "Email recovery is not configured. Contact the deployment operator.");
      const addr = email(body.email);
      limit(`reset-ip:${clientIP(req)}`, 10, 3600000);
      limit(`reset-email:${addr}`, 3, 3600000);
      const user = one("SELECT id FROM users WHERE email=?", addr);
      if (user) {
        const token = randomBytes(32).toString("hex");
        run("INSERT INTO password_resets VALUES(?,?,?,0)", hash(token), user.id, Date.now() + 15 * 60000);
        try {
          await sendReset(addr, token);
        } catch (e) {
          run("DELETE FROM password_resets WHERE token=?", hash(token));
          throw e;
        }
      }
      return json(res, 200, {
        ok: true,
        notice: "If an account exists, a password reset link will be sent.",
      });
    }
    if (route === "/api/auth/reset" && method === "POST") {
      limit(`reset-consume:${clientIP(req)}`, 20, 3600000);
      const token = text(body.token, 128),
        digest = await passwordHash(password(body.password));
      transaction(() => {
        const reset = one(
          "SELECT * FROM password_resets WHERE token=? AND used=0 AND expires>?",
          hash(token),
          Date.now(),
        );
        if (!reset) fail(400, "Reset link is invalid or expired");
        run("UPDATE users SET password=? WHERE id=?", digest, reset.user_id);
        run("UPDATE password_resets SET used=1 WHERE user_id=?", reset.user_id);
        run("DELETE FROM sessions WHERE user_id=?", reset.user_id);
        audit(reset.user_id, "password.reset", reset.user_id);
      });
      return json(res, 200, { ok: true });
    }
    if (route === "/api/admin/me" && method === "GET") {
      if (!session) return json(res, 200, { user: null, csrf: null });
      const { user } = authenticate(req);
      if (user.role !== "admin") fail(403, "Administrator access required");
      return json(res, 200, { user: { ...user, staff: rbac.identity(user.id) }, csrf: session.csrf });
    }
    return false;
  };
}
