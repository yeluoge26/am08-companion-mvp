export function createCreativeRoutes({ json, imageScenes, creative, feedback, id, beta }) {
  return async function creativeRoutes(req, res, url, route, method, session, body, user, access) {
    if (route === "/api/image-scenes" && method === "POST")
      return json(res, 200, {
        scene: await imageScenes.compose({
          uid: user.id,
          characterId: body.characterId,
          conversationId: body.conversationId,
        }),
      });
    if (route === "/api/image-drafts") {
      if (method === "GET")
        return json(res, 200, { drafts: creative.drafts(user.id), providerAvailable: false });
      if (method === "POST") return json(res, 201, { draft: creative.saveDraft(user.id, body) });
    }
    const draftMatch = route.match(/^\/api\/image-drafts\/([^/]+)$/);
    if (draftMatch) {
      if (method === "PATCH")
        return json(res, 200, { draft: creative.saveDraft(user.id, body, draftMatch[1]) });
      if (method === "DELETE") return json(res, 200, creative.cancel(user.id, draftMatch[1]));
    }
    if (route === "/api/snippets") {
      if (method === "GET") return json(res, 200, { snippets: creative.snippets(user.id) });
      if (method === "POST") return json(res, 201, { snippet: creative.saveSnippet(user.id, body) });
    }
    const snippetMatch = route.match(/^\/api\/snippets\/([^/]+)$/);
    if (snippetMatch && method === "DELETE")
      return json(res, 200, creative.removeSnippet(user.id, snippetMatch[1]));
    if (route === "/api/feedback" && method === "GET")
      return json(res, 200, feedback.list(user.id, url.searchParams));
    if (route === "/api/feedback" && method === "POST")
      return json(res, 201, {
        feedback: feedback.submit(user.id, body, req.headers["idempotency-key"] || id()),
      });
    if (route === "/api/beta/redeem" && method === "POST") return json(res, 200, beta.redeem(user, body));
    return false;
  };
}
