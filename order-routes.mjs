export function createOrderRoutes({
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
}) {
  return async function orderRoutes(req, res, url, route, method, session, body, user, access) {
    if(route==="/api/payments"&&["GET","POST"].includes(method)){
      if(user.role!=="user")fail(403,"Members only");
      return json(res,200,await payments.handle(user.id,method==="POST"?body:null));
    }
    if(route==="/api/offers"){
      if(user.role!=="user") fail(403,"Members only");
      if(method==="GET")return json(res,200,{offers:marketing.offers(user.id)});
      if(method==="POST"){
        limit((body.event==="claim"?"claim:":"marketing:")+user.id,body.event==="claim"?15:180,60000);
        return json(res,200,marketing.event(user.id,body));
      }
    }
    if (route === "/api/generate" && method === "POST")
      fail(503, "Model API is not connected. No credits have been deducted.");
    if (route === "/api/wallet" && method === "GET")
      return json(res, 200, {
        ...economy.balance(user.id),
        ledger: all(
          "SELECT id,delta,reason,created FROM ledger WHERE user_id=? ORDER BY rowid DESC LIMIT 100",
          user.id,
        ),
      });
    if (route === "/api/orders" && method === "GET")
      return json(res, 200, {
        orders: all("SELECT * FROM orders WHERE user_id=? ORDER BY created DESC", user.id),
      });
    if (route === "/api/orders" && method === "POST") {
      if (operations.features().betaMode) fail(409, "Purchases are disabled during beta");
      if (!process.env.CHECKOUT_URL && process.env.ALLOW_MANUAL_SETTLEMENT !== "true")
        fail(503, "Payments are not configured.");
      const key = text(req.headers["idempotency-key"] || "", 100);
      const existing = one("SELECT * FROM orders WHERE user_id=? AND request_key=?", user.id, key);
      if (existing) {
        if (existing.plan !== body.plan || (management.snapshot(existing.id).promotion || null)!==(body.promotion || null)) fail(409, "Idempotency key was used for a different plan");
        return json(res, 200, { order: existing });
      }
      const plan = management.plan(body.plan);
      if (!plan || !plan.active) fail(400, "Unknown plan");
      if (body.planVersion !== undefined && body.planVersion !== plan.version)
        fail(409, "Plan changed. Reload pricing and try again.");
      limit(`orders:${user.id}`, 10, 3600000);
      const oid = id();
      transaction(() => {
        const price=marketing.apply(user.id,plan,body);
        run(
          "INSERT INTO orders VALUES(?,?,?,?,?,?,?,?)",
          oid,
          user.id,
          plan.id,
          price.amount,
          plan.currency,
          "pending",
          key,
          now(),
        );
        management.saveSnapshot(oid, price);
        if(price.promotion)run("INSERT INTO promotion_orders VALUES(?,?,?)",oid,price.promotion,price.listPrice);
        commerce.order(body.visit,oid);
      });
      let checkoutUrl = null;
      if (process.env.CHECKOUT_URL) {
        const destination = new URL(process.env.CHECKOUT_URL);
        if (destination.protocol !== "https:") fail(503, "Checkout configuration requires HTTPS");
        destination.searchParams.set("order_id", oid);
        checkoutUrl = destination.href;
      }
      return json(res, 201, {
        order: one("SELECT * FROM orders WHERE id=?", oid),
        checkoutUrl,
        notice:
          "Order created; no payment has been collected. Credits are allocated only after verified settlement.",
      });
    }
    if (/^\/api\/orders\/[^/]+\/cancel$/.test(route) && method === "POST") {
      const oid = route.split("/")[3],
        order = one("SELECT * FROM orders WHERE id=? AND user_id=?", oid, user.id);
      if (!order) fail(404, "Order not found");
      if (order.status !== "pending") fail(409, "Only pending orders can be cancelled");
      run("UPDATE orders SET status=? WHERE id=?", "cancelled", oid);
      return json(res, 200, { ok: true });
    }
    if (route === "/api/subscription/cancel" && method === "POST") {
      run("UPDATE subscriptions SET status=? WHERE user_id=?", "non-renewing", user.id);
      audit(user.id, "subscription.non-renewing", user.id);
      return json(res, 200, {
        ok: true,
        notice: "This MVP does not initiate recurring charges. Existing access continues until expiry.",
      });
    }
    return false;
  };
}
