window.adminCommerceActions = async function (ctx, action, b, oid) {
  if (action === "manage-plan") {
    const p = ctx.plans.find((x) => x.id === oid) || {
      id: "",
      kind: "subscription",
      cycleUnit: "month",
      cycleCount: 1,
      amount: 999,
      originalAmount: 999,
      tokens: 100,
      currency: "USD",
      active: false,
      recommended: false,
      region: "GLOBAL",
    };
    ctx.modal(
      p.id ? "Edit plan" : "Create plan",
      ctx.form(
        "plan",
        p.id,
        p.version,
        `${ctx.field("Plan ID", "id", p.id, "text", p.id ? "readonly" : 'required pattern="[a-z0-9-]{1,40}"')}${ctx.field("Name", "name", p.name || "", "text", 'required maxlength="80"')}<div class="grid-two">${ctx.select(
          "Product type",
          "kind",
          [
            ["subscription", "Subscription"],
            ["tokens", "Token pack"],
          ],
          p.kind,
        )}${ctx.select(
          "Currency",
          "currency",
          ["USD", "CNY", "EUR", "VND", "KRW"].map((c) => [c, c]),
          p.currency,
        )}${ctx.field("Price in minor currency units", "amount", p.amount, "number", 'min="1" max="100000000" required')}${ctx.field("Reference price in minor units", "originalAmount", p.originalAmount, "number", 'min="1" max="100000000" required')}${ctx.select(
          "Billing period unit",
          "cycleUnit",
          [
            ["month", "month"],
            ["week", "week"],
          ],
          p.cycleUnit,
        )}${ctx.field("Billing period count", "cycleCount", p.cycleCount, "number", 'min="1" max="36" required')}${ctx.field("Tokens granted per purchase", "tokens", p.tokens, "number", 'min="0" max="100000" required')}${ctx.field("Region label", "region", p.region, "text", 'maxlength="40"')}</div>${ctx.check("On sale", "active", p.active)}${ctx.check("Recommended", "recommended", p.recommended)}${ctx.area("Benefit descriptions", "benefits", p.benefits || "")}<p class="notice">USD/CNY/EUR use cents; VND/KRW use whole currency units. Region is a display label, not a location restriction.</p>`,
      ),
    );
    return;
  }
  if (action === "manage-order") {
    const d = await ctx.api("/api/admin/orders/" + oid),
      o = d.order;
    ctx.modal(
      "Order details",
      `<p>${ctx.userText(o.id)}<br>${ctx.userText(o.email)}</p><p>${ctx.money(o.amount, o.currency)} · ${ctx.esc(o.status)}</p><h3>Frozen order benefits</h3><p>${ctx.userText(o.terms.name)} · ${o.terms.tokens} tokens · ${o.terms.kind === "tokens" ? "Token pack" : `${o.terms.cycleCount} ${o.terms.cycleUnit}`}</p>${ctx.form("order-note", oid, o.version, ctx.area("Operator note", "note", o.note))}<div class="toolbar">${o.status === "pending" ? ctx.button("cancel-order", oid, "Cancel order") + (d.manualSettlement && ctx.can("orders.finance") ? `<button class="btn secondary small" data-action="settle-order" data-id="${oid}">Confirm settlement</button>` : "") : ""}${o.status === "paid" ? ctx.button("refund", oid, "Record external refund") : ""}${ctx.button("dispute", oid, "Manage dispute")}</div>${o.refund ? `<p>Refund reference: ${ctx.userText(o.refund.reference)}</p>` : ""}<h3>Token history</h3>${ctx.table(["Date", "Change", "Reason"], o.ledger.map((l) => `<tr><td>${ctx.date(l.created)}</td><td>${l.delta}</td><td>${ctx.userText(l.reason)}</td></tr>`).join(""))}`,
    );
    return;
  }
  if (action === "manage-cancel-order") {
    ctx.modal(
      "Cancel order",
      ctx.form("cancel-order", oid, 1, "<p>Only an unpaid pending order can be cancelled.</p>"),
    );
    return;
  }
  if (action === "manage-refund") {
    ctx.modal(
      "Record external refund",
      ctx.form(
        "refund",
        oid,
        1,
        `<p class="notice">Complete the refund with your payment provider first. This records a full refund, reverses this order's tokens and recalculates membership. No money is transferred here.</p>${ctx.field("External refund reference", "reference", "", "text", 'required maxlength="200"')}${ctx.check("I verified the full refund was completed externally", "confirmExternal", false)}`,
      ),
    );
    return;
  }
  if (action === "manage-dispute") {
    ctx.modal(
      "Manage dispute",
      ctx.form(
        "dispute",
        oid,
        1,
        `${ctx.select(
          "Dispute status",
          "dispute",
          [
            ["open", "open"],
            ["closed", "closed"],
          ],
          "open",
        )}${ctx.field("External dispute reference", "reference", "", "text", 'required maxlength="200"')}<p class="notice">Opening a dispute suspends a non-admin customer and revokes sessions. Closing it does not automatically reactivate the account or refund payment.</p>`,
      ),
    );
    return;
  }
};
