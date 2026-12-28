export function createAccountRoutes({
  json,
  economy,
  community,
  limit,
  fail,
  digitalHuman,
  voiceCalls,
  one,
  passwordValid,
  text,
  transaction,
  all,
  pendingReplies,
  run,
  audit,
  production,
  operations,
  sessionCookie,
  passwordHash,
  password,
  management,
  newSession,
  ageAccess,
  creative,
}) {
  return async function accountRoutes(req, res, url, route, method, session, body, user, access) {
    if (route === "/api/me/settings" && method === "GET") return json(res, 200, economy.balance(user.id));
    if (route === "/api/me/settings" && method === "PATCH")
      return json(res, 200, economy.saveSettings(user.id, body));
    if (route === "/api/me/moderation" && method === "GET")
      return json(res, 200, { reports: community.mine(user.id) });
    const appealRoute = route.match(/^\/api\/reports\/([^/]+)\/appeals$/);
    if (appealRoute && method === "POST") {
      limit(`appeals:${user.id}`, 10, 3600000);
      return json(res, 201, community.appeal(user.id, appealRoute[1], body));
    }
    if (route === "/api/reports" && method === "POST") {
      limit(`reports:${user.id}`, 20, 3600000);
      return json(res, 201, community.submit(user, body, req.headers["idempotency-key"] || ""));
    }
    if (route === "/api/me" && method === "DELETE") {
      if (user.role === "admin") fail(403, "Administrators cannot delete themselves");
      if (body.confirm !== true) fail(400, "Confirm account deletion");
      if (digitalHuman.hasActive(user.id) || voiceCalls.hasActive(user.id))
        fail(409, "End your digital human call before deleting your account");
      limit(`delete-account:${user.id}`, 5, 3600000);
      const stored = one("SELECT password FROM users WHERE id=?", user.id);
      if (!(await passwordValid(text(body.password, 128), stored.password)))
        fail(403, "Current password is incorrect");
      transaction(() => {
        if (
          all("SELECT id FROM conversations WHERE user_id=?", user.id).some((c) =>
            pendingReplies.has(c.id),
          ) ||
          one("SELECT id FROM chat_runs WHERE user_id=? AND status='pending'", user.id) ||
          economy.balance(user.id).held > 0
        )
          fail(409, "Wait for active requests to finish");
        for (const table of ["refunds", "order_admin", "order_terms"])
          run(`DELETE FROM ${table} WHERE order_id IN (SELECT id FROM orders WHERE user_id=?)`, user.id);
        run(
          "UPDATE reports SET excerpt='[Content deleted]' WHERE (target_type='message' AND target_id IN (SELECT m.id FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE c.user_id=?)) OR (target_type='character' AND target_id IN (SELECT id FROM characters WHERE owner_id=?))",
          user.id,
          user.id,
        );
        run(
          "DELETE FROM moderation_evidence WHERE target_id IN (SELECT m.id FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE c.user_id=?)",
          user.id,
        );
        run("UPDATE reports SET reporter=NULL WHERE reporter=?", user.id);
        run("DELETE FROM audit WHERE actor=? OR target=?", user.id, user.id);
        run("UPDATE model_spend SET user_id=NULL WHERE user_id=?", user.id);
        run("DELETE FROM users WHERE id=?", user.id);
        audit(null, "account.deleted", null);
      });
      res.setHeader(
        "Set-Cookie",
        `sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${production ? "; Secure" : ""}`,
      );
      return json(res, 200, { ok: true });
    }
    if (route === "/api/chat/access" && method === "GET") return json(res, 200, operations.access(user.id));
    if (route === "/api/me/memory" && method === "GET")
      return json(res, 200, {
        memory: operations.memory(user.id),
        globalEnabled: operations.config().memoryEnabled,
      });
    if (route === "/api/me/memory" && method === "PATCH")
      return json(res, 200, { memory: operations.saveMemory(user.id, body) });
    if (route === "/api/auth/logout" && method === "POST") {
      run("DELETE FROM sessions WHERE token=?", session.token);
      res.setHeader(
        "Set-Cookie",
        `${sessionCookie(req)}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${production ? "; Secure" : ""}`,
      );
      return json(res, 200, { ok: true });
    }
    if (route === "/api/me" && method === "PATCH") {
      const name = text(body.name, 60);
      run("UPDATE users SET name=? WHERE id=?", name, user.id);
      return json(res, 200, { user: { ...user, name } });
    }
    if (route === "/api/auth/password" && method === "POST") {
      const u = one("SELECT * FROM users WHERE id=?", user.id);
      if (!(await passwordValid(text(body.currentPassword, 128), u.password)))
        fail(403, "Current password is incorrect");
      const digest = await passwordHash(password(body.password));
      transaction(() => {
        run("UPDATE users SET password=? WHERE id=?", digest, user.id);
        run("DELETE FROM sessions WHERE user_id=?", user.id);
        audit(user.id, "password.changed", user.id);
      });
      if (management.userState(user.id).status === "suspended")
        fail(403, "Account suspended. Contact the operator.");
      const csrf = newSession(res, user, sessionCookie(req));
      return json(res, 200, { ok: true, csrf });
    }
    if (route === "/api/me/export" && method === "GET") {
      return json(res, 200, {
        user,
        comments: all(
          "SELECT id,character_id,content,status,reason,created FROM character_comments WHERE user_id=?",
          user.id,
        ).filter((c) => ageAccess.visible(c.character_id, user.id)),
        imageDrafts: creative.drafts(user.id),
        snippets: creative.snippets(user.id),
        ageAccess: ageAccess.state(user.id),
        voiceCalls: all(
          "SELECT id,conversation_id,status,created,expires FROM voice_calls WHERE user_id=?",
          user.id,
        ),
        digitalHumanCalls: [
          ...all(
            "SELECT id,conversation_id,status,created,expires FROM avatar_calls WHERE user_id=?",
            user.id,
          ),
          ...all(
            "SELECT id,conversation_id,status,created,expires,seconds,price,charged,reason FROM call_requests WHERE user_id=?",
            user.id,
          ),
        ],
        feedback: all("SELECT * FROM feedback WHERE user_id=?", user.id),
        activityDays: all(
          "SELECT day,first_seen,last_seen,source FROM user_activity_days WHERE user_id=?",
          user.id,
        ),
        memoryUsage: all(
          "SELECT model,input_tokens,output_tokens,created FROM memory_usage WHERE user_id=?",
          user.id,
        ),
        relationshipEvents: all(
          "SELECT character_id,xp,rule_version,created FROM relationship_events WHERE user_id=?",
          user.id,
        ).filter((c) => ageAccess.visible(c.character_id, user.id)),
        relationshipMilestones: all(
          "SELECT character_id,level,created FROM relationship_milestones WHERE user_id=?",
          user.id,
        ).filter((c) => ageAccess.visible(c.character_id, user.id)),
        relationships: all(
          "SELECT character_id,xp,level,started,anniversaries FROM relationships WHERE user_id=?",
          user.id,
        ).filter((c) => ageAccess.visible(c.character_id, user.id)),
        relationshipMemories: all(
          "SELECT character_id,summary,enabled,revision,updated FROM relationship_memories WHERE user_id=?",
          user.id,
        ).filter((c) => ageAccess.visible(c.character_id, user.id)),
        moderation: community.mine(user.id),
        spending: economy.balance(user.id),
        reports: all(
          "SELECT id,target_type,target_id,reason,status,resolution,created FROM reports WHERE reporter=?",
          user.id,
        ),
        memory: operations.memory(user.id),
        chatAccess: operations.access(user.id),
        characters: all("SELECT * FROM characters WHERE owner_id=?", user.id).filter((c) =>
          ageAccess.visible(c.id, user.id),
        ),
        favorites: all("SELECT * FROM favorites WHERE user_id=?", user.id).filter((c) =>
          ageAccess.visible(c.character_id, user.id),
        ),
        conversations: all("SELECT * FROM conversations WHERE user_id=?", user.id).filter((c) =>
          ageAccess.visible(c.character_id, user.id),
        ),
        messages: all(
          "SELECT messages.* FROM messages JOIN conversations ON conversations.id=messages.conversation_id WHERE conversations.user_id=?",
          user.id,
        ).filter((m) =>
          ageAccess.visible(
            one("SELECT character_id FROM conversations WHERE id=?", m.conversation_id).character_id,
            user.id,
          ),
        ),
        orders: all("SELECT * FROM orders WHERE user_id=?", user.id),
        ledger: all("SELECT * FROM ledger WHERE user_id=?", user.id),
      });
    }
    return false;
  };
}
