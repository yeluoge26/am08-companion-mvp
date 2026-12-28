export function createCallRoutes({ json, voiceCalls, digitalHuman, all }) {
  return async function callRoutes(req, res, url, route, method, session, body, user, access) {
    if (route === "/api/voice-calls/capabilities" && method === "GET")
      return json(res, 200, voiceCalls.capabilities());
    const voiceStart = route.match(/^\/api\/conversations\/([^/]+)\/voice-call$/);
    if (voiceStart && method === "POST")
      return json(res, 201, await voiceCalls.start(user, voiceStart[1], body));
    const voiceAction = route.match(/^\/api\/voice-calls\/([^/]+)\/(status|stop|speak|transcribe)$/);
    if (voiceAction && method === (voiceAction[2] === "status" ? "GET" : "POST"))
      return json(res, 200, await voiceCalls.action(user, voiceAction[1], voiceAction[2], body));
    const callStart = route.match(/^\/api\/conversations\/([^/]+)\/call$/);
    if (callStart && method === "POST")
      return json(res, 201, await digitalHuman.start(user, callStart[1], body));
    const callAction = route.match(/^\/api\/calls\/([^/]+)\/(status|stop|interrupt|speak|transcribe|ready)$/);
    if (callAction && method === (callAction[2] === "status" ? "GET" : "POST"))
      return json(res, 200, await digitalHuman.action(user, callAction[1], callAction[2], body));
    if (route === "/api/calls" && method === "GET")
      return json(res, 200, {
        calls: all(
          "SELECT id,status,created,finished,seconds,price,charged,reason FROM call_requests WHERE user_id=? ORDER BY rowid DESC LIMIT 50",
          user.id,
        ),
      });
    return false;
  };
}
