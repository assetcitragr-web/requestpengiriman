import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { openStore } from "./server/postgres.js";
import { serveRequests } from "./server/api.js";

export default defineConfig({
  base: "./",
  plugins: [react(), {
    name: "local-requests",
    async configureServer(server) {
      const db = await openStore();
      server.httpServer?.once("close", () => void db.close());
      server.middlewares.use("/api/requests", (req, res, next) => {
        serveRequests(req, res, db.store).catch(next);
      });
    },
  }],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    watch: { ignored: ["**/.data/**"] },
  },
});
