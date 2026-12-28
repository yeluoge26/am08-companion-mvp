export function createCredentials({ randomBytes, scrypt, timingSafeEqual, fail, one, run }) {
  async function passwordHash(password) {
    const salt = randomBytes(16).toString("hex");
    return `${salt}:${(await scrypt(password, salt, 64)).toString("hex")}`;
  }
  async function passwordValid(password, stored) {
    const [salt, expected] = stored.split(":");
    const actual = await scrypt(password, salt, 64);
    return timingSafeEqual(actual, Buffer.from(expected, "hex"));
  }
  function text(value, max = 200, required = true) {
    if (typeof value !== "string" || value.length > max || (required && !value.trim()))
      fail(400, "Invalid text field");
    return value.trim();
  }
  function password(value) {
    if (typeof value !== "string" || value.length < 12 || value.length > 128)
      fail(400, "Password must contain 12–128 characters");
    return value;
  }
  function email(value) {
    const e = text(value, 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) fail(400, "Invalid email address");
    return e;
  }
  function safeUser(user) {
    return { id: user.id, email: user.email, name: user.name, role: user.role, created: user.created };
  }
  function limit(key, max = 12, windowMs = 900000) {
    const t = Date.now(),
      row = one("SELECT * FROM login_limits WHERE key=?", key);
    if (!row || row.reset < t) {
      run("INSERT OR REPLACE INTO login_limits VALUES(?,?,?)", key, 1, t + windowMs);
      return;
    }
    if (row.count >= max) fail(429, "Too many attempts. Try again later.");
    run("UPDATE login_limits SET count=count+1 WHERE key=?", key);
  }
  return { passwordHash, passwordValid, text, password, email, safeUser, limit };
}
