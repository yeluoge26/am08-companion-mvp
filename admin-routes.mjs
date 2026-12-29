import fs from "node:fs";
import path from "node:path";

// Called only after the shared authentication, origin and CSRF checks.
export function createAdminRoutes({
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
}) {
  return async function adminRoutes(req, res, url, user, body) {
    const route = url.pathname,
      method = req.method;
    if (user.role !== "admin") fail(403, "Administrator access required");
    const staff = rbac.authorize(user.id, method, route);
    user.staffRole = staff.role;
    user.permissions = staff.permissions;
    if (route === "/api/admin/partners") return json(res, 200, await partners.admin(user, method, url, body));
    if (route === "/api/admin/comments" && method === "GET")
      return json(res, 200, comments.queue(url.searchParams));
    const commentReview = route.match(/^\/api\/admin\/comments\/([^/]+)(\/history)?$/);
    if (commentReview) {
      if (method === "PATCH" && !commentReview[2])
        return json(res, 200, {
          comment: comments.review(user.id, commentReview[1], body),
        });
      if (method === "GET" && commentReview[2])
        return json(res, 200, { history: comments.history(commentReview[1]) });
    }
    if (route === "/api/admin/character-previews" && method === "GET") {
      const rows = previews.list();
      if (!url.searchParams.has("page")) return json(res, 200, { previews: rows });
      const page = Number(url.searchParams.get("page")),
        query = (url.searchParams.get("q") || "").toLowerCase(),
        status = url.searchParams.get("status") || "";
      if (!Number.isInteger(page) || page < 1 || page > 10000) fail(400, "Invalid page");
      const filtered = rows.filter(
        (r) => (!status || r.status === status) && r.name.toLowerCase().includes(query),
      );
      return json(res, 200, {
        previews: filtered.slice((page - 1) * 20, page * 20),
        total: filtered.length,
        page,
        pages: Math.max(1, Math.ceil(filtered.length / 20)),
      });
    }
    const adminPreview = route.match(/^\/api\/admin\/character-previews\/([^/]+)(?:\/(review|history))?$/);
    if (adminPreview) {
      if (method === "PUT" && !adminPreview[2])
        return json(res, 200, {
          preview: previews.save(user.id, adminPreview[1], body),
        });
      if (method === "POST" && adminPreview[2] === "review") {
        if (!rbac.allowed(user.id, body.action === "submit" ? "previews.write" : "previews.review"))
          fail(403, "Staff permission required");
        return json(res, 200, {
          preview: previews.transition(user.id, adminPreview[1], body),
        });
      }
      if (method === "GET" && adminPreview[2] === "history")
        return json(res, 200, { history: previews.history(adminPreview[1]) });
    }
    if (route === "/api/admin/asset-library" && method === "GET") {
      const file = path.join(DATA, "cardland-public/report.json");
      return json(res, 200, {
        report: fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {},
        characters: catalog.map((c) => ({
          id: c.id,
          name: c.name,
          gender: c.gender,
          style: c.style,
          video: !!c.video,
          settings: {
            sourceId: c.settings?.sourceId,
            orientation: c.settings?.orientation || "unspecified",
          },
        })),
      });
    }
    if (route === "/api/admin/call-pool" && method === "GET") return json(res, 200, digitalHuman.report());
    if (route === "/api/admin/call-pool" && method === "PUT")
      return json(res, 200, digitalHuman.saveConfig(user.id, body));
    if (route === "/api/admin/catalog-preparation" && method === "GET")
      return json(res, 200, catalogPreparation.list(url));
    if (/^\/api\/admin\/catalog-preparation\/[^/]+$/.test(route) && method === "PATCH")
      return json(res, 200, catalogPreparation.review(user.id, route.split("/").pop(), body));
    if (route === "/api/admin/character-imports" && method === "GET")
      return json(res, 200, { characters: characterImports.list() });
    if (/^\/api\/admin\/character-imports\/[^/]+$/.test(route) && method === "PATCH")
      return json(res, 200, characterImports.review(user.id, route.split("/").pop(), body));
    if (route === "/api/admin/age-access" && method === "GET")
      return json(res, 200, { requests: ageAccess.queue() });
    if (/^\/api\/admin\/age-access\/[^/]+$/.test(route) && method === "PATCH")
      return json(res, 200, ageAccess.review(user.id, route.split("/").pop(), body));
    if (route === "/api/admin/content-ratings" && method === "GET")
      return json(res, 200, { characters: ageAccess.ratings() });
    if (/^\/api\/admin\/content-ratings\/[^/]+$/.test(route) && method === "PATCH")
      return json(res, 200, ageAccess.classify(user.id, route.split("/").pop(), body));
    if (/^\/api\/admin\/self\/mfa\/(status|setup|enable|disable)$/.test(route))
      return json(res, 200, await staffSecurity.handle(user.id, route.split("/").pop(), body));
    if (route === "/api/admin/feedback" && method === "GET")
      return json(res, 200, feedback.list(null, url.searchParams));
    if (/^\/api\/admin\/feedback\/[^/]+$/.test(route) && method === "PATCH")
      return json(res, 200, {
        feedback: feedback.resolve(user.id, route.split("/").pop(), body),
      });
    if (await rbac.handle(req, res, url, user, body)) return;
    if (await safety.handle(req, res, url, user, body)) return;
    if(route==="/api/admin/payments")return json(res,200,await payments.admin(user.id,method==="POST"?body:null,user.staffRole==="superadmin"));
    if(route==="/api/admin/marketing") return json(res,200,method==="GET"?marketing.report():marketing.save(user.id,body));
    if (route === "/api/admin/commerce" && method === "GET")
      return json(res, 200, commerce.report(url.searchParams));
    if (route === "/api/admin/metrics" && method === "GET") {
      const report = metrics.report(url.searchParams);
      return json(res, 200, {
        ...report,
        performance: performanceStats.report(report.range),
        modelBudgetToday: modelBudget.totals(),
        inviteCohorts: beta.cohorts(report.range),
      });
    }
    if (route === "/api/admin/relationship-rules" && method === "GET")
      return json(res, 200, { config: relationships.config() });
    if (route === "/api/admin/relationship-rules" && method === "PUT")
      return json(res, 200, {
        config: relationships.saveConfig(body, user.id),
      });
    if (route === "/api/admin/pricing-rules" && method === "GET")
      return json(res, 200, { rules: economy.rules() });
    if (route === "/api/admin/pricing-rules" && method === "PUT")
      return json(res, 200, { rules: economy.saveRule(body, user.id) });
    if (route === "/api/admin/reports" && method === "GET")
      return json(res, 200, community.queue(url.searchParams));
    if (route === "/api/admin/appeals" && method === "GET")
      return json(res, 200, community.appeals(url.searchParams));
    const reviewAppealRoute = route.match(/^\/api\/admin\/appeals\/([^/]+)\/resolve$/);
    if (reviewAppealRoute && method === "POST")
      return json(
        res,
        200,
        community.reviewAppeal(user.id, reviewAppealRoute[1], body, user.staffRole === "superadmin"),
      );
    const reportRoute = route.match(/^\/api\/admin\/reports\/([^/]+)(\/resolve)?$/);
    if (reportRoute && method === "GET" && !reportRoute[2]) {
      audit(user.id, "report.viewed", reportRoute[1]);
      return json(res, 200, { report: community.detail(reportRoute[1]) });
    }
    if (reportRoute && method === "POST" && reportRoute[2])
      return json(res, 200, {
        report: community.resolve(user.id, reportRoute[1], body),
      });
    if (await beta.handle(req, res, url, user, body)) return;
    if (await management.handle(req, res, url, user, body)) return;
    if (route === "/api/admin/health" && method === "GET") {
      let monitor = null;
      try {
        monitor = JSON.parse(fs.readFileSync(path.join(DATA, "health-status.json"), "utf8"));
      } catch {}
      return json(res, 200, {
        mailConfigured: !!(process.env.MAIL_WEBHOOK_URL && process.env.MAIL_WEBHOOK_TOKEN),
        trustedLoopbackProxy: process.env.TRUST_PROXY_LOOPBACK === "true",
        monitor,
        monitorStale: !monitor || Date.now() - Date.parse(monitor.checked) > 600000,
        budget: modelBudget.totals(),
      });
    }
    if (route === "/api/admin/config" && method === "GET")
      return json(res, 200, {
        config: operations.config(),
        stats: operations.stats(),
        budgetUsage: modelBudget.totals(),
        providerConfigured: modelConfig().enabled,
      });
    if (route === "/api/admin/config" && method === "PUT")
      return json(res, 200, { config: operations.saveConfig(body, user.id) });
    if (route === "/api/admin/summary" && method === "GET")
      return json(res, 200, {
        users: one("SELECT COUNT(*) AS n FROM users").n,
        characters: one("SELECT COUNT(*) AS n FROM characters").n,
        conversations: one("SELECT COUNT(*) AS n FROM conversations").n,
        pendingOrders: one("SELECT COUNT(*) AS n FROM orders WHERE status='pending'").n,
        modelEnabled: modelConfig().enabled,
      });
    if (route === "/api/admin/audit" && method === "GET")
      return json(res, 200, {
        events: all("SELECT * FROM audit ORDER BY rowid DESC LIMIT 200"),
      });
    if (route === "/api/admin/credits" && method === "POST") {
      const uid = text(body.userId, 64),
        delta = Number(body.delta),
        reason = text(body.reason, 200),
        key = text(req.headers["idempotency-key"] || "", 100);
      if (!Number.isSafeInteger(delta) || delta === 0 || Math.abs(delta) > 100000)
        fail(400, "Invalid credit adjustment");
      const target = one("SELECT id,role FROM users WHERE id=?", uid);
      if (!target) fail(404, "User not found");
      if (target.role === "admin") fail(409, "Use staff management for employee accounts");
      const duplicate = transaction(() => {
        const old = one("SELECT * FROM ledger WHERE external_key=?", `admin:${key}`);
        if (old) {
          if (old.user_id !== uid || old.delta !== delta) fail(409, "Idempotency conflict");
          return true;
        }
        const balance = economy.balance(uid).available;
        if (balance + delta < 0) fail(409, "Balance cannot be negative");
        run("INSERT INTO ledger VALUES(?,?,?,?,?,?)", id(), uid, delta, reason, `admin:${key}`, now());
        audit(user.id, "credits.adjusted", uid, { delta, reason });
        return false;
      });
      return json(res, 200, { ok: true, duplicate });
    }
    if (/^\/api\/admin\/orders\/[^/]+\/settle$/.test(route) && method === "POST") {
      if (process.env.ALLOW_MANUAL_SETTLEMENT !== "true") fail(403, "Manual settlement is disabled");
      const oid = route.split("/")[4],
        reason = text(body.reason, 200);
      const changed = transaction(() => {
        const order = one("SELECT * FROM orders WHERE id=?", oid);
        if (!order) fail(404, "Order not found");
        if (order.status === "cancelled") fail(409, "Order cancelled");
        const changed = grantOrder(order, `manual:${user.id}`);
        if (changed) audit(user.id, "order.manually-settled", oid, { reason });
        return changed;
      });
      return json(res, 200, { ok: true, changed });
    }
    fail(404, "Endpoint not found");
  };
}
