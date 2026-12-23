import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { openStore } from "./postgres.js";
import { serveRequests } from "./api.js";

if (process.env.VPS_ENV_FILE) process.loadEnvFile(process.env.VPS_ENV_FILE);
const db = await openStore();
if (process.argv[2] === "--migrate") {
  await db.close();
  console.log("Skema Request Pengiriman siap.");
} else if (process.argv[2] === "--import") {
  const source = JSON.parse(await readFile(process.argv[3], "utf8"));
  await db.importState(source);
  await db.close();
  console.log("Impor Request Pengiriman selesai.");
} else {
  const port = Number(process.env.PORT || 5173);
  const host = process.env.HOST || "127.0.0.1";
  const types: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
  createServer(async (req, res) => {
    try {
      const { pathname } = new URL(req.url || "/", "http://localhost");
      if (pathname === "/api/health") {
        const ok = await db.healthy();
        res.writeHead(ok ? 200 : 503, { "Content-Type": "application/json", "Cache-Control": "no-store" });
        res.end(JSON.stringify({ ok, app: "requestpengiriman" }));
        return;
      }
      if (pathname === "/api/requests") {
        await serveRequests(req, res, db.store);
        return;
      }
      const file = pathname === "/" ? "/index.html" : pathname;
      if (file !== "/index.html" && !/^\/assets\/[\w.-]+\.(js|css)$/.test(file)) {
        res.writeHead(404).end();
        return;
      }
      const data = await readFile(join("dist", file));
      res.writeHead(200, { "Content-Type": types[extname(file)] + "; charset=utf-8" }).end(data);
    } catch (error) {
      const status = (error as NodeJS.ErrnoException).code === "ENOENT" ? 404 : 500;
      res.writeHead(status).end();
    }
  }).listen(port, host, () => console.log(`Request Pengiriman: http://${host}:${port}`));
}
