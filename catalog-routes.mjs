export function createCatalogRoutes({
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
}) {
  return async function catalogRoutes(req, res, url, route, method, session, body, user, access) {
    if (route === "/api/me" && method === "GET") {
      if (!session) return json(res, 200, anonymousMe());
      const { user } = authenticate(req);
      return json(res, 200, {
        user,
        csrf: session.csrf,
        balance: one("SELECT COALESCE(SUM(delta),0) AS value FROM ledger WHERE user_id=?", user.id).value,
        subscription: one("SELECT * FROM subscriptions WHERE user_id=?", user.id) || null,
        modelEnabled: modelConfig().enabled,
      });
    }
    if (route === "/api/pricing/actions" && method === "GET")
      return json(res, 200, { rules: economy.rules() });
    if (route === "/api/token-packs" && method === "GET")
      return json(res, 200, {
        plans: management.plans().filter((p) => p.kind === "tokens"),
        billingMode: process.env.CHECKOUT_URL
          ? "external"
          : process.env.ALLOW_MANUAL_SETTLEMENT === "true"
            ? "manual"
            : "unavailable",
      });
    if (route === "/api/plans" && method === "GET") return json(res, 200, publicPlans());
    if (route === "/api/square" && method === "GET")
      return json(res, 200, square.list(url.searchParams, session?.user_id));
    if (route === "/api/characters" && method === "GET") {
      const uid = session?.user_id || "";
      let rows = all(
        "SELECT c.* FROM characters c LEFT JOIN character_admin a ON a.character_id=c.id WHERE c.owner_id=? OR (c.owner_id IS NULL AND COALESCE(a.status,'published')='published') ORDER BY CASE WHEN ?=1 THEN CASE COALESCE(a.persona_status,'draft') WHEN 'refined' THEN 2 WHEN 'reviewed' THEN 1 ELSE 0 END ELSE 0 END DESC,COALESCE(a.rank,0) DESC,c.created DESC",
        uid,
        Number(operations.config().preferReviewed),
      );
      rows = rows.filter((c) => ageAccess.visible(c.id, uid) && !community.blocked("character", c.id));
      const q = (url.searchParams.get("q") || "").toLowerCase();
      if (q) rows = rows.filter((c) => c.name.toLowerCase().includes(q));
      const category = url.searchParams.get("category");
      if (category === "anime") rows = rows.filter((c) => c.style === "Anime");
      if (category === "guys") rows = rows.filter((c) => c.gender === "male");
      if (category === "girls") rows = rows.filter((c) => c.gender === "female" && c.style !== "Anime");
      return json(res, 200, { characters: catalogCharacters(rows) });
    }
    if (/^\/api\/characters\/[^/]+$/.test(route) && method === "GET") {
      const cid = route.split("/").pop(),
        viewer = session ? { id: session.user_id } : null;
      const character = publicCharacter(visibleCharacter(cid, viewer));
      if (url.searchParams.get("preview") === "1" && guestChat.hasSession(req)) {
        return json(res, 200, { character, preview: previews.publicPreview(cid, viewer) });
      }
      return json(res, 200, { character });
    }
    return false;
  };
}
