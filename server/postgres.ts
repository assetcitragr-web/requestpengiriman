import { Pool } from "pg";
import type { RequestStore, Stored } from "../api/requests.js";

export async function openStore() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL wajib diisi untuk Request Pengiriman.");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5, connectionTimeoutMillis: 5000 });
  pool.on("error", error => console.error("PostgreSQL", error.name));
  await pool.query(`CREATE TABLE IF NOT EXISTS request_pengiriman_versions (
    version bigint PRIMARY KEY CHECK (version > 0),
    updated_at timestamptz NOT NULL,
    data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object')
  )`);

  const store: RequestStore = {
    async readStored() {
      const { rows } = await pool.query("SELECT * FROM request_pengiriman_versions ORDER BY version DESC LIMIT 1");
      const row = rows[0];
      return { stored: row ? {
        version: Number(row.version), updatedAt: row.updated_at.toISOString(), data: row.data,
      } : null };
    },
    async writeNewVersion(next) {
      // Only one writer can create version N+1. The handler retries conflicts with fresh data.
      const result = await pool.query(
        `INSERT INTO request_pengiriman_versions (version, updated_at, data)
         SELECT $1, $2, $3 WHERE $1::bigint = (SELECT COALESCE(MAX(version), 0) + 1 FROM request_pengiriman_versions)
         ON CONFLICT DO NOTHING`,
        [next.version, next.updatedAt, next.data],
      );
      if (!result.rowCount) throw new Error("Version conflict");
    },
    async pruneOldVersions() {
      await pool.query(`DELETE FROM request_pengiriman_versions
        WHERE version <= (SELECT max(version) - 20 FROM request_pengiriman_versions)`)
        .catch(error => console.error("Prune", error.code));
    },
  };

  return {
    store,
    close: () => pool.end(),
    healthy: () => pool.query("SELECT 1 FROM request_pengiriman_versions LIMIT 1").then(() => true, () => false),
    async importState(source: Stored) {
      if (!Array.isArray(source.data?.ns) || !Array.isArray(source.data.reqs)
          || !Number.isSafeInteger(source.data.nextReq) || source.data.nextReq < 1
          || !Number.isSafeInteger(source.version) || source.version < 1) {
        throw new Error("Format data pengiriman tidak valid.");
      }
      const result = await pool.query(
        `INSERT INTO request_pengiriman_versions (version, updated_at, data)
         SELECT $1, $2, $3 WHERE NOT EXISTS (SELECT 1 FROM request_pengiriman_versions)`,
        [source.version, source.updatedAt, source.data],
      );
      if (!result.rowCount) throw new Error("Impor dibatalkan, database sudah berisi data.");
    },
  };
}
