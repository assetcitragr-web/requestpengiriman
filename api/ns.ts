import { getNsCatalog } from "./ns-source.js";

export default {
  async fetch(req: Request): Promise<Response> {
    const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store, max-age=0" };
    if (req.method !== "GET" && req.method !== "HEAD") {
      return new Response(JSON.stringify({ error: "Method tidak didukung." }), { status: 405, headers });
    }
    try {
      const cat = await getNsCatalog();
      return new Response(JSON.stringify({ ns: cat.ns, nsSource: cat.nsSource, nsSourceDetail: cat.nsSourceDetail, fetchedAt: cat.fetchedAt, count: cat.ns.length }), { status: 200, headers });
    } catch (e) {
      return new Response(JSON.stringify({ error: "Terjadi kesalahan server: " + String((e as Error)?.message ?? e) }), { status: 500, headers });
    }
  },
};
