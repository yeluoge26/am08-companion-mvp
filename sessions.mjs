export function createSessions({ one, hash, fail, randomBytes, run, production }) {
  function sessionCookie(req) {
    return req.headers["x-admin-context"] === "1" ? "admin_sid" : "sid";
  }
  function getSession(req) {
    const cookie = sessionCookie(req) + "=";
    const token = (req.headers.cookie || "")
      .split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith(cookie))
      ?.slice(cookie.length);
    if (!token) return null;
    return one(
      "SELECT sessions.*,users.email,users.name,users.role,users.created FROM sessions JOIN users ON users.id=sessions.user_id WHERE token=? AND expires>? AND NOT EXISTS(SELECT 1 FROM user_admin a WHERE a.user_id=users.id AND a.status='suspended') AND NOT EXISTS(SELECT 1 FROM staff_roles s WHERE s.user_id=users.id AND s.status='disabled')",
      hash(token),
      Date.now(),
    );
  }
  function authenticate(req) {
    const session = getSession(req);
    if (!session) fail(401, "Please sign in");
    return {
      session,
      user: {
        id: session.user_id,
        email: session.email,
        name: session.name,
        role: session.role,
        created: session.created,
      },
    };
  }
  function newSession(res, user, cookieName = "sid") {
    const token = randomBytes(32).toString("hex"),
      csrf = randomBytes(24).toString("hex");
    run("INSERT INTO sessions VALUES(?,?,?,?)", hash(token), user.id, csrf, Date.now() + 7 * 86400000);
    res.setHeader(
      "Set-Cookie",
      `${cookieName}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800${production ? "; Secure" : ""}`,
    );
    return csrf;
  }
  return { sessionCookie, getSession, authenticate, newSession };
}
