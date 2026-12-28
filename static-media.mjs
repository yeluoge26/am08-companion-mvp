export function createStaticMedia({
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
}) {
  const MIME = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".ico": "image/x-icon",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".ogg": "audio/ogg",
    ".m4a": "audio/mp4",
  };
  function mime(file) {
    if (MIME[path.extname(file)]) return MIME[path.extname(file)];
    const fd = fs.openSync(file, "r"),
      b = Buffer.alloc(16);
    fs.readSync(fd, b, 0, 16, 0);
    fs.closeSync(fd);
    if (b.toString("ascii", 0, 4) === "RIFF") return "image/webp";
    if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
    if (b[0] === 137 && b.toString("ascii", 1, 4) === "PNG") return "image/png";
    if (b.toString("ascii", 4, 8) === "ftyp") return "video/mp4";
    return "application/octet-stream";
  }
  const entry = createWebEntry({
    ROOT,
    fail,
    getSession,
    square,
    anonymousMe,
    operations,
    publicPlans,
    guestChat,
  });
  function serve(req, res, url) {
    if (
      ["/", "/index.html", "/telegram", "/telegram/", "/admin", "/admin.html"].includes(url.pathname) ||
      url.pathname.startsWith("/admin/") ||
      url.pathname.startsWith("/bundles/")
    )
      return entry(req, res, url);
    if (url.pathname.startsWith("/square-thumb/")) return square.serve(req, res, url.pathname);
    const viewer = getSession(req)?.user_id;
    const importMedia = url.pathname.match(/^\/admin-import-media\/([A-Za-z0-9_-]+)$/);
    if (importMedia) {
      const auth = authenticate({ ...req, headers: { ...req.headers, "x-admin-context": "1" } });
      rbac.authorize(auth.user.id, "GET", "/api/admin/character-imports");
      const file = characterImports.media(importMedia[1]);
      res.writeHead(200, {
        "Content-Type": mime(file),
        "Cache-Control": "private, no-store",
        Vary: "Cookie",
      });
      if (req.method === "HEAD") return res.end();
      return fs.createReadStream(file).pipe(res);
    }
    const preparationMedia = url.pathname.match(/^\/admin-preparation-media\/([A-Za-z0-9_-]{1,80})\/(\d+)$/);
    if (preparationMedia) {
      const auth = authenticate({ ...req, headers: { ...req.headers, "x-admin-context": "1" } });
      rbac.authorize(auth.user.id, "GET", "/api/admin/catalog-preparation");
      const file = catalogPreparation.media(preparationMedia[1], Number(preparationMedia[2]));
      res.writeHead(200, {
        "Content-Type": mime(file),
        "Cache-Control": "private, no-store",
        Vary: "Cookie",
      });
      if (req.method === "HEAD") return res.end();
      return fs.createReadStream(file).pipe(res);
    }
    if (["/data.js", "/catalog.json"].includes(url.pathname)) {
      const source = structuredClone(catalogue.source),
        paths = ageAccess.restrictedPaths();
      const safeMedia = (v) =>
        !v || typeof v !== "string" || !/^\/?assets\//.test(v) || !paths.has(new URL(v, ORIGIN).pathname);
      source.characters = catalogCharacters(
        source.characters
          .filter((c) => ageAccess.visible(c.id, viewer))
          .map((c) => ({ ...c, settings: JSON.stringify(c.settings || {}) })),
        paths,
      );
      for (const key of ["slides", "videos", "assets"])
        source[key] = (source[key] || []).filter((x) =>
          typeof x === "string" ? safeMedia(x) : Object.values(x).every(safeMedia),
        );
      const body =
        url.pathname === "/data.js"
          ? "window.CANDY_DATA = " + JSON.stringify(source) + ";"
          : JSON.stringify(source.characters);
      res.writeHead(200, {
        "Content-Type": url.pathname === "/data.js" ? "text/javascript; charset=utf-8" : "application/json",
        "Cache-Control": "private, no-store",
        Vary: "Cookie",
      });
      return res.end(req.method === "HEAD" ? "" : body);
    }
    const privateMedia = url.pathname.match(/^\/private-media\/([^/]+)\/(image|video|greeting|gallery-\d+)$/);
    let protectedMedia = false;
    if (privateMedia) {
      visibleCharacter(privateMedia[1], viewer ? { id: viewer } : null);
      url = new URL(ageAccess.media(privateMedia[1], privateMedia[2], viewer), ORIGIN);
      protectedMedia = true;
    }
    if (!["GET", "HEAD"].includes(req.method)) fail(405, "Method not allowed");
    let decoded;
    try {
      decoded = decodeURIComponent(url.pathname);
    } catch {
      fail(400, "Invalid path");
    }
    const asset = decoded.startsWith("/assets/"),
      root = asset ? assetRoot : path.join(ROOT, "public");
    const rel = asset
      ? decoded.slice(8)
      : /^\/admin(?:\/.*)?$/.test(decoded)
        ? "admin.html"
        : decoded.slice(1);
    let file = path.resolve(root, rel || "index.html");
    if (!file.startsWith(root + path.sep) && file !== root) fail(403, "Invalid path");
    if (
      asset &&
      !/^(cardland|demo)\/[A-Za-z0-9_.-]+$/.test(path.relative(assetRoot, file).split(path.sep).join("/"))
    )
      fail(404, "Retired media");
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      if (asset || path.extname(decoded)) fail(404, "File not found");
      file = path.join(ROOT, "public/index.html");
    }
    if (
      asset &&
      !protectedMedia &&
      ageAccess.assetRestricted("/assets/" + path.relative(assetRoot, file).split(path.sep).join("/"))
    )
      fail(404, "Media not found");
    const stat = fs.statSync(file),
      type = mime(file);
    res.setHeader("Content-Type", type);
    res.setHeader(
      "Cache-Control",
      protectedMedia
        ? "private, no-store"
        : asset
          ? "public, max-age=31536000, immutable"
          : url.searchParams.has("v") && /^\/[\w-]+\.(js|css)$/.test(decoded)
            ? "public, max-age=86400"
            : "no-cache",
    );
    res.setHeader("Accept-Ranges", "bytes");
    let start = 0,
      end = stat.size - 1,
      status = 200;
    if (req.headers.range) {
      const m = req.headers.range.match(/^bytes=(\d*)-(\d*)$/);
      if (!m || (!m[1] && !m[2])) {
        res.setHeader("Content-Range", `bytes */${stat.size}`);
        fail(416, "Invalid byte range");
      }
      if (!m[1]) start = Math.max(0, stat.size - Number(m[2]));
      else start = Number(m[1]);
      if (m[1] && m[2]) end = Math.min(end, Number(m[2]));
      if (start > end || start >= stat.size) {
        res.setHeader("Content-Range", `bytes */${stat.size}`);
        fail(416, "Invalid byte range");
      }
      status = 206;
      res.setHeader("Content-Range", `bytes ${start}-${end}/${stat.size}`);
    }
    res.writeHead(status, { "Content-Length": end - start + 1 });
    if (req.method === "HEAD") return res.end();
    const stream = fs.createReadStream(file, { start, end });
    stream.on("error", () => res.destroy());
    stream.pipe(res);
  }
  return { serve };
}
