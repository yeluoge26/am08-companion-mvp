export function createHttpResponse({ brotliCompress, compression, fail }) {
  function json(res, status, data) {
    const body = JSON.stringify(data);
    const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
    const req = res.req;
    if (
      status === 200 &&
      req?.method === "GET" &&
      body.length > 1000 &&
      /^\/api\/(?:square|admin\/metrics|characters\/[\w-]+(?:\/preview)?)(?:\?|$)/.test(req.url) &&
      /(?:^|,)\s*br\s*(?:,|$)/i.test(req.headers["accept-encoding"] || "")
    ) {
      return brotliCompress(body, { params: { [compression.BROTLI_PARAM_QUALITY]: 3 } }, (err, bytes) => {
        if (res.destroyed) return;
        res.writeHead(status, {
          ...headers,
          Vary: "Accept-Encoding",
          ...(!err ? { "Content-Encoding": "br" } : {}),
        });
        res.end(err ? body : bytes);
      });
    }
    res.writeHead(status, headers);
    res.end(body);
  }
  async function readBody(req, max = 65536) {
    let size = 0,
      chunks = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > max) fail(413, "Request too large");
      chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString("utf8");
  }
  return { json, readBody };
}
