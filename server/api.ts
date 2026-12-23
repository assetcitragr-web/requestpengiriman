import type { IncomingMessage, ServerResponse } from "node:http";
import { handleRequest, type RequestStore } from "../api/requests.js";

export async function serveRequests(req: IncomingMessage, res: ServerResponse, store: RequestStore) {
  const chunks: Buffer[] = [];
  if (req.method === "POST") {
    for await (const chunk of req) chunks.push(chunk);
  }
  const request = new Request("http://localhost/api/requests", {
    method: req.method,
    body: req.method === "POST" ? Buffer.concat(chunks).toString("utf8") : undefined,
  });
  const response = await handleRequest(request, store);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(await response.text());
}
