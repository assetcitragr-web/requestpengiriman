// ============================================================================
// STORAGE ADAPTER — satu-satunya file yang perlu diganti jika penyimpanan
// dipindah dari Vercel Blob ke database/API internal Printhink (MySQL,
// PostgreSQL, API Laravel, dll).
//
// Kontrak yang harus dipenuhi implementasi baru:
//   loadState(): Promise<Stored | null>
//     - kembalikan state tersimpan terakhir, atau null jika belum ada data sama sekali
//       (null = aplikasi akan mengisi data awal/seed).
//   saveState(next, previous): Promise<void>
//     - simpan "next". Jika "previous" tidak null, penyimpanan hanya boleh berhasil
//       bila state saat ini masih sama dengan "previous" (optimistic concurrency).
//       Jika ada penulis lain lebih dulu, lempar error yang pesannya mengandung
//       "conflict", "exist", atau "precondition" — api/requests.ts akan membaca ulang
//       state terbaru dan mencoba lagi secara otomatis.
//   pruneOldVersions(): Promise<void>  (opsional, boleh kosong)
//
// Implementasi saat ini: Vercel Blob (private), satu file JSON per versi.
// Setiap penulisan membuat file versi baru tanpa menimpa, sehingga dua pengguna
// yang menyimpan bersamaan tidak saling menghapus perubahan.
// Env yang dipakai: BLOB_READ_WRITE_TOKEN (otomatis terpasang saat Blob store
// dihubungkan ke project Vercel).
// ============================================================================
import { get, put, list, del } from "@vercel/blob";
import type { Data } from "../shared/model.js";

export interface Stored {
  data: Data;
  updatedAt: string;
  version: number;
}

const PATH = "printhink-request-pengiriman/state.json";
const VPREFIX = "printhink-request-pengiriman/versions/";

interface VersionRef {
  version: number;
  pathname: string;
}

async function listVersions(): Promise<VersionRef[]> {
  const out: VersionRef[] = [];
  let cursor: string | undefined = undefined;
  do {
    const res: Awaited<ReturnType<typeof list>> = await list({ prefix: VPREFIX, cursor, limit: 1000 });
    for (const bl of res.blobs) {
      const m = bl.pathname.match(/v(\d+)\.json$/);
      if (m) out.push({ version: Number(m[1]), pathname: bl.pathname });
    }
    cursor = res.hasMore ? res.cursor : undefined;
  } while (cursor !== undefined);
  return out.sort((x, y) => y.version - x.version);
}

async function readPath(pathname: string): Promise<Stored | null> {
  const res = await get(pathname, { access: "private", useCache: false });
  if (res === null || res.statusCode !== 200 || res.stream === null) return null;
  const text = await new Response(res.stream).text();
  return JSON.parse(text) as Stored;
}

function vPath(version: number): string {
  return VPREFIX + "v" + String(version).padStart(9, "0") + ".json";
}

/** Baca state tersimpan terakhir; null jika penyimpanan masih kosong. */
export async function loadState(): Promise<Stored | null> {
  const versions = await listVersions();
  if (versions.length > 0) {
    const stored = await readPath(versions[0].pathname);
    if (stored !== null) return stored;
  }
  // Migrasi dari format satu file lama jika ada.
  const legacy = await readPath(PATH);
  if (legacy !== null) return { ...legacy, version: Math.max(1, legacy.version) };
  return null;
}

/** Simpan versi baru. Gagal dengan error konflik jika versi tersebut sudah ditulis proses lain. */
export async function saveState(next: Stored, _previous: Stored | null): Promise<void> {
  await put(vPath(next.version), JSON.stringify(next), { access: "private", contentType: "application/json", allowOverwrite: false, addRandomSuffix: false, cacheControlMaxAge: 60 });
}

/** Bersihkan versi lama (best-effort), simpan 20 versi terbaru. Tidak boleh menghapus versi terbaru. */
export async function pruneOldVersions(): Promise<void> {
  try {
    const versions = await listVersions();
    const old = versions.slice(20).map((v) => v.pathname);
    if (old.length > 0) await del(old);
  } catch {
    // ignore
  }
}
