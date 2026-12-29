export function createApiRouter({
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
}) {
  async function api(req, res, url) {
    const route = url.pathname,
      method = req.method,
      session = getSession(req);
    const isWrite = !["GET", "HEAD"].includes(method);
    const access = { actor: session?.user_id || null };
    if (route.startsWith("/api/admin/") || route === "/api/auth/admin-login")
      res.once("finish", () => {
        try {
          rbac.logAccess(
            access.actor,
            access.actor ? rbac.identity(access.actor)?.role : null,
            method,
            route,
            res.statusCode,
          );
        } catch {
          console.error("Staff access audit failed");
        }
      });
    if (
      session?.role === "user" &&
      req.headers["x-admin-context"] !== "1" &&
      /^\/api\/(me|characters|conversations|favorites|wallet|orders|reports|chat|beta|feedback)(?:\/|$)/.test(
        route,
      )
    )
      res.once("finish", () => {
        if (res.statusCode < 400) {
          try {
            metrics.touch(session.user_id);
          } catch {
            console.error("Activity recording failed");
          }
        }
      });
    if (route === "/api/calls/capabilities" && method === "GET")
      return json(res, 200, digitalHuman.capabilities());
    if (route === "/api/features" && method === "GET") return json(res, 200, operations.features());
    if (route === "/api/health" && method === "GET")
      return json(res, 200, { ok: true, modelEnabled: modelConfig().enabled });
    if (route === "/api/billing/webhook" && method === "POST") {
      const raw = await readBody(req),
        secret = process.env.BILLING_WEBHOOK_SECRET;
      if (!secret) fail(503, "Billing webhook not configured");
      const timestamp = req.headers["x-webhook-timestamp"];
      if (!/^\d+$/.test(timestamp || "") || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300)
        fail(401, "Expired webhook");
      const expected = createHmac("sha256", secret).update(`${timestamp}.${raw}`).digest("hex"),
        provided = req.headers["x-webhook-signature"] || "";
      if (provided.length !== 64 || !timingSafeEqual(Buffer.from(expected), Buffer.from(provided)))
        fail(401, "Invalid webhook signature");
      let event;
      try {
        event = JSON.parse(raw);
      } catch {
        fail(400, "Invalid JSON");
      }
      const eventId = text(event.id, 128),
        orderId = text(event.orderId, 64);
      if (event.type !== "payment.succeeded") fail(400, "Unsupported event");
      const duplicate = transaction(() => {
        if (one("SELECT id FROM webhook_events WHERE id=?", eventId)) return true;
        const order = one("SELECT * FROM orders WHERE id=?", orderId);
        if (!order) fail(404, "Order not found");
        if (event.amount !== order.amount || event.currency !== order.currency)
          fail(400, "Payment amount or currency mismatch");
        if (order.status === "cancelled") fail(409, "Order cancelled");
        grantOrder(order, eventId);
        run("INSERT INTO webhook_events VALUES(?,?)", eventId, now());
        return false;
      });
      return json(res, 200, { received: true, duplicate });
    }
    const portal = route.startsWith("/api/partner/");
    if (isWrite) verifyMutation(req, portal ? null : session);
    let body = {};
    if (isWrite) {
      if (!(req.headers["content-type"] || "").startsWith("application/json")) fail(415, "JSON required");
      if (/^\/api\/(?:calls|voice-calls)\/[^/]+\/transcribe$/.test(route)) authenticate(req);
      const raw = await readBody(
        req,
        route === "/api/payments" ? 2850000 : route === "/api/performance"
          ? 2048
          : /^\/api\/(?:calls|voice-calls)\/[^/]+\/transcribe$/.test(route)
            ? 2900000
            : ["/api/admin/safety/import", "/api/admin/safety/test"].includes(route)
              ? 1048576
              : 65536,
      );
      try {
        body = raw ? JSON.parse(raw) : {};
      } catch {
        fail(400, "Invalid JSON");
      }
      if (!body || Array.isArray(body) || typeof body !== "object") fail(400, "JSON object required");
    }
    if (route === "/api/commerce/event" && method === "POST") {
      limit("commerce:" + hash(clientIP(req)), 180, 60000);
      if(session && session.role !== "user") fail(403,"Member traffic only");
      if(["profile","chat","wall"].includes(body.stage)){
        const character=visibleCharacter(text(body.cid,100),session?{id:session.user_id}:null);
        if(character.owner_id) return json(res,200,{ok:true});
      }
      return json(res,200,commerce.record(body));
    }
    if (portal) return partners.portal(req, res, route, body);
    if (route === "/api/performance" && method === "POST") {
      limit("rum:" + hash(clientIP(req)), 600, 60000);
      return json(res, 200, performanceStats.record(req, body));
    }
    if (route.startsWith("/api/guest/")) return guestChat.handle(req, res, url, body);
    if (route === "/api/character-previews" && method === "GET")
      return json(res, 200, { previews: previews.published(session ? { id: session.user_id } : null) });
    const commentMatch = route.match(/^\/api\/characters\/([^/]+)\/comments$/);
    if (commentMatch && method === "GET")
      return json(
        res,
        200,
        comments.publicList(
          commentMatch[1],
          session ? { id: session.user_id } : null,
          url.searchParams.get("page") || 1,
        ),
      );
    const previewMatch = route.match(/^\/api\/characters\/([^/]+)\/preview$/);
    if (previewMatch && method === "GET")
      return json(res, 200, {
        preview: previews.publicPreview(previewMatch[1], session ? { id: session.user_id } : null),
      });
    if ((await authRoutes(req, res, url, route, method, session, body, null, access)) !== false) return;

    if ((await catalogRoutes(req, res, url, route, method, session, body, null, access)) !== false) return;

    const { user } = authenticate(req);
    if (commentMatch && method === "POST")
      return json(res, 201, {
        comment: comments.submit(user, commentMatch[1], body, req.headers["idempotency-key"] || id()),
      });
    const commentDelete = route.match(/^\/api\/comments\/([^/]+)$/);
    if (commentDelete && method === "DELETE") return json(res, 200, comments.remove(user, commentDelete[1]));
    if (route === "/api/me/age-access") {
      if (method === "GET") return json(res, 200, ageAccess.state(user.id));
      if (method === "POST") {
        limit("age-request:" + user.id, 3, 86400000);
        return json(res, 201, ageAccess.request(user.id, body));
      }
      if (method === "PATCH") return json(res, 200, ageAccess.toggle(user.id, body));
    }
    if ((await callRoutes(req, res, url, route, method, session, body, user, access)) !== false) return;

    if ((await creativeRoutes(req, res, url, route, method, session, body, user, access)) !== false) return;

    const relationshipRoute = route.match(/^\/api\/characters\/([^/]+)\/relationship$/);
    if (relationshipRoute && ["GET", "PATCH"].includes(method)) {
      const cid = relationshipRoute[1];
      visibleCharacter(cid, user, true);
      return json(res, 200, {
        relationship:
          method === "PATCH"
            ? relationships.saveAnniversaries(user.id, cid, body)
            : relationships.state(user.id, cid),
      });
    }
    const characterMemoryRoute = route.match(/^\/api\/characters\/([^/]+)\/memory$/);
    if (characterMemoryRoute && ["GET", "PATCH", "DELETE"].includes(method)) {
      const cid = characterMemoryRoute[1];
      visibleCharacter(cid, user, true);
      if (method === "PATCH") operations.saveCharacterMemory(user.id, cid, body);
      if (method === "DELETE") {
        const current = operations.characterMemory(user.id, cid);
        operations.saveCharacterMemory(user.id, cid, {
          summary: "",
          enabled: current.enabled,
          revision: body.revision,
        });
      }
      return json(res, 200, operations.memoryState(user.id, cid));
    }
    if ((await accountRoutes(req, res, url, route, method, session, body, user, access)) !== false) return;

    if ((await conversationRoutes(req, res, url, route, method, session, body, user, access)) !== false)
      return;

    if ((await orderRoutes(req, res, url, route, method, session, body, user, access)) !== false) return;

    if (route.startsWith("/api/admin/")) return adminRoutes(req, res, url, user, body);
    fail(404, "Endpoint not found");
  }
  return { api };
}
