export function createConversationRoutes({
  operations,
  fail,
  text,
  orientations,
  ageAccess,
  ORIGIN,
  catalog,
  one,
  id,
  run,
  now,
  json,
  publicCharacter,
  visibleCharacter,
  all,
  pendingReplies,
  catalogCharacters,
  community,
  management,
  displayName,
  openConversation,
  relationships,
  modelConfig,
  handleChat,
}) {
  return async function conversationRoutes(req, res, url, route, method, session, body, user, access) {
    if (route === "/api/characters" && method === "POST") {
      if (!operations.features().features.createCharacter) fail(404, "Feature disabled");
      const name = text(body.name, 60),
        age = Number(body.age);
      if (!Number.isInteger(age) || age < 18 || age > 100) fail(400, "Age must be 18–100");
      if (!["Realistic", "Anime", "Illustration", "Other"].includes(body.style)) fail(400, "Invalid style");
      if (!["female", "male", "other", "unspecified"].includes(body.gender)) fail(400, "Invalid gender");
      if (!orientations.includes(body.orientation || "unspecified")) fail(400, "Invalid orientation");
      const image = text(body.image, 200);
      if (
        ageAccess.assetRestricted(new URL(image, ORIGIN).pathname) ||
        !catalog.some((c) => c.image === image)
      )
        fail(400, "Choose an existing library image");
      if (one("SELECT COUNT(*) AS n FROM characters WHERE owner_id=?", user.id).n >= 100)
        fail(409, "Character limit reached");
      const cid = id();
      run(
        "INSERT INTO characters VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
        cid,
        user.id,
        name,
        age,
        body.style,
        body.gender,
        text(body.description || "", 1000, false),
        image,
        null,
        null,
        JSON.stringify({
          orientation: body.orientation || "unspecified",
          personality: text(body.personality || "Friendly", 100),
          voice: text(body.voice || "Not connected", 80),
        }),
        now(),
      );
      return json(res, 201, { character: publicCharacter(one("SELECT * FROM characters WHERE id=?", cid)) });
    }
    if (/^\/api\/characters\/[^/]+$/.test(route) && method === "DELETE") {
      const cid = route.split("/").pop(),
        c = visibleCharacter(cid, user, true);
      if (
        all("SELECT id FROM conversations WHERE character_id=?", cid).some((c) => pendingReplies.has(c.id)) ||
        one(
          "SELECT chat_runs.id FROM chat_runs JOIN conversations ON conversations.id=chat_runs.conversation_id WHERE conversations.character_id=? AND chat_runs.status='pending'",
          cid,
        )
      )
        fail(409, "AI reply is still pending");
      if (c.owner_id !== user.id) fail(403, "Only your own characters can be deleted");
      run("DELETE FROM characters WHERE id=?", cid);
      return json(res, 200, { ok: true });
    }
    if (route === "/api/favorites" && method === "GET")
      return json(res, 200, {
        characters: catalogCharacters(
          all(
            "SELECT characters.* FROM favorites JOIN characters ON characters.id=favorites.character_id WHERE favorites.user_id=? ORDER BY favorites.created DESC",
            user.id,
          ).filter(
            (c) =>
              ageAccess.visible(c.id, user.id) &&
              !community.blocked("character", c.id) &&
              (c.owner_id || management.published(c.id)),
          ),
        ),
      });
    if (/^\/api\/favorites\/[^/]+$/.test(route) && ["PUT", "DELETE"].includes(method)) {
      const cid = route.split("/").pop();
      visibleCharacter(cid, user);
      if (method === "PUT") run("INSERT OR IGNORE INTO favorites VALUES(?,?,?)", user.id, cid, now());
      else run("DELETE FROM favorites WHERE user_id=? AND character_id=?", user.id, cid);
      return json(res, 200, { ok: true });
    }
    if (route === "/api/conversations" && method === "GET")
      return json(res, 200, {
        conversations: all(
          "SELECT conversations.*,characters.name AS character_name,characters.image FROM conversations JOIN characters ON characters.id=conversations.character_id WHERE user_id=? ORDER BY updated DESC",
          user.id,
        )
          .filter((c) => ageAccess.visible(c.character_id, user.id))
          .map((c) =>
            community.blocked("character", c.character_id)
              ? { ...c, title: "Content unavailable", character_name: "Content unavailable", image: "" }
              : { ...c, character_name: displayName(c.character_id, c.character_name) },
          ),
      });
    if (route === "/api/conversations" && method === "POST") {
      const result = openConversation(user, visibleCharacter(text(body.characterId, 100), user));
      return json(res, result.created ? 201 : 200, { conversation: result.conversation });
    }
    const convMatch = route.match(/^\/api\/conversations\/([^/]+)(\/messages)?$/);
    if (convMatch) {
      const conversation = one("SELECT * FROM conversations WHERE id=? AND user_id=?", convMatch[1], user.id);
      if (!conversation || !ageAccess.visible(conversation.character_id, user.id))
        fail(404, "Conversation not found");
      if (method === "DELETE" && !convMatch[2]) {
        if (pendingReplies.has(conversation.id)) fail(409, "AI reply is still pending");
        run("DELETE FROM conversations WHERE id=?", conversation.id);
        return json(res, 200, { ok: true });
      }
      if (method === "GET")
        return json(res, 200, {
          conversation: community.blocked("character", conversation.character_id)
            ? { ...conversation, title: "Content unavailable" }
            : conversation,
          messages: all("SELECT * FROM messages WHERE conversation_id=? ORDER BY rowid", conversation.id).map(
            community.mask,
          ),
          failures: all(
            "SELECT r.message_id,r.content,r.error FROM chat_runs r WHERE r.conversation_id=? AND r.user_id=? AND r.status='failed' AND r.rowid=(SELECT MAX(r2.rowid) FROM chat_runs r2 WHERE r2.message_id=r.message_id)",
            conversation.id,
            user.id,
          ).map((r) =>
            community.blocked("message", r.message_id)
              ? { ...r, content: "[Content removed after review]" }
              : r,
          ),
          character: publicCharacter(visibleCharacter(conversation.character_id, user, true)),
          relationshipMemory: operations.memoryState(user.id, conversation.character_id),
          relationship: relationships.state(user.id, conversation.character_id),
          access: operations.access(user.id),
          modelEnabled: modelConfig().enabled,
        });
      if (method === "POST" && convMatch[2]) {
        visibleCharacter(conversation.character_id, user);
        return handleChat(req, res, body, conversation, user);
      }
    }
    return false;
  };
}
