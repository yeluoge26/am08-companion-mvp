window["member-offline"] = function (ctx) {
  function persist() {
    localStorage.setItem("candy-offline-v2", JSON.stringify(ctx.offline));
  }
  function requireOffline() {
    if (!ctx.offline.user) throw Error("Please enter the offline demo first");
  }
  async function localApi(url, options = {}) {
    const method = options.method || "GET",
      b = options.body || {},
      u = new URL(url, "http://local");
    if (u.pathname === "/api/me")
      return { user: ctx.offline.user, csrf: "offline", balance: 0, subscription: null, modelEnabled: false };
    if (u.pathname === "/api/plans") return { plans: ctx.plans, billingMode: "offline", recurring: false };
    if (u.pathname === "/api/characters" && method === "GET")
      return { characters: [...ctx.D.characters, ...ctx.offline.characters] };
    if (["/api/auth/login", "/api/auth/register"].includes(u.pathname)) {
      ctx.offline.user = {
        id: "offline-demo",
        email: b.email || "demo@local.test",
        name: b.name || "Local demo",
        role: "user",
      };
      persist();
      return { user: ctx.offline.user, csrf: "offline" };
    }
    if (u.pathname === "/api/auth/logout") {
      ctx.offline.user = null;
      persist();
      return { ok: true };
    }
    if (["/api/auth/forgot", "/api/auth/reset"].includes(u.pathname))
      throw Error(
        "The offline demo has no stored passwords. Password recovery is available only on the MVP server with email configured.",
      );
    requireOffline();
    if (u.pathname === "/api/me/export") return ctx.offline;
    if (u.pathname === "/api/auth/password")
      throw Error("Offline preview has no password authentication. Use the MVP server for account security.");
    if (u.pathname === "/api/characters" && method === "POST") {
      const character = {
        ...b,
        id: ctx.key(),
        owner_id: ctx.offline.user.id,
        settings: { personality: b.personality, orientation: b.orientation || "unspecified" },
        created: new Date().toISOString(),
      };
      ctx.offline.characters.push(character);
      persist();
      return { character };
    }
    if (u.pathname.startsWith("/api/characters/") && method === "DELETE") {
      const id = u.pathname.split("/").pop();
      ctx.offline.characters = ctx.offline.characters.filter((c) => c.id !== id);
      persist();
      return { ok: true };
    }
    if (u.pathname === "/api/favorites")
      return {
        characters: [...ctx.D.characters, ...ctx.offline.characters].filter((c) =>
          ctx.offline.favorites.includes(c.id),
        ),
      };
    if (u.pathname.startsWith("/api/favorites/")) {
      const id = u.pathname.split("/").pop();
      ctx.offline.favorites = ctx.offline.favorites.filter((x) => x !== id);
      if (method === "PUT") ctx.offline.favorites.push(id);
      persist();
      return { ok: true };
    }
    if (u.pathname === "/api/conversations" && method === "GET")
      return {
        conversations: ctx.offline.conversations.map((c) => {
          const ch = ctx.characters.find((x) => x.id === c.character_id);
          return { ...c, character_name: ch?.name, image: ch?.image };
        }),
      };
    if (u.pathname === "/api/conversations" && method === "POST") {
      let conversation = ctx.offline.conversations.find((c) => c.character_id === b.characterId);
      if (!conversation) {
        const c = ctx.characters.find((c) => c.id === b.characterId);
        conversation = {
          id: ctx.key(),
          user_id: ctx.offline.user.id,
          character_id: c.id,
          title: c.name,
          created: new Date().toISOString(),
          updated: new Date().toISOString(),
        };
        ctx.offline.conversations.push(conversation);
        persist();
      }
      return { conversation };
    }
    if (u.pathname.startsWith("/api/conversations/")) {
      const cid = u.pathname.split("/")[3],
        conversation = ctx.offline.conversations.find((c) => c.id === cid);
      if (!conversation) throw Error("Conversation not found");
      if (method === "DELETE") {
        ctx.offline.conversations = ctx.offline.conversations.filter((c) => c.id !== cid);
        ctx.offline.messages = ctx.offline.messages.filter((m) => m.conversation_id !== cid);
        persist();
        return { ok: true };
      }
      if (method === "POST") {
        const message = {
          id: ctx.key(),
          conversation_id: cid,
          role: "user",
          content: b.content,
          created: new Date().toISOString(),
        };
        ctx.offline.messages.push(message);
        persist();
        return { message, modelEnabled: false };
      }
      return {
        conversation,
        messages: ctx.offline.messages.filter((m) => m.conversation_id === cid),
        character: ctx.characters.find((c) => c.id === conversation.character_id),
        modelEnabled: false,
      };
    }
    if (u.pathname === "/api/orders" && method === "GET") return { orders: ctx.offline.orders };
    if (u.pathname === "/api/orders" && method === "POST") {
      const p = ctx.plans.find((p) => p.id === b.plan);
      const order = {
        id: ctx.key(),
        plan: p.id,
        amount: p.amount,
        currency: p.currency,
        status: "pending",
        created: new Date().toISOString(),
      };
      ctx.offline.orders.push(order);
      persist();
      return { order, notice: "Offline demonstration order only. No payment was collected." };
    }
    if (/\/api\/orders\/[^/]+\/cancel/.test(u.pathname)) {
      ctx.offline.orders.find((o) => o.id === u.pathname.split("/")[3]).status = "cancelled";
      persist();
      return { ok: true };
    }
    if (u.pathname === "/api/wallet") return { balance: 0, ledger: [] };
    if (u.pathname === "/api/subscription/cancel") return { ok: true };
    if (u.pathname === "/api/generate")
      throw Error("Model API is not connected. No credits have been deducted.");
    throw Error("This action requires the MVP server.");
  }
  return { localApi, persist, requireOffline };
};
