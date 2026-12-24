import { get, put, list, del } from "@vercel/blob";
import { INIT, clone, pad3, nowLabel, findNs, sisaSpk, inOpenReq, validSeq, uniq, isSampleNsCode } from "../shared/model.js";
import type { Data, NS, ReqLine, Request, Metode, Subsidi, Bayar } from "../shared/model.js";

// Persistent shared state in a private Vercel Blob store (one JSON document).
const PATH = "printhink-request-pengiriman/state.json";
const VPREFIX = "printhink-request-pengiriman/versions/";

interface Stored {
  data: Data;
  updatedAt: string;
  version: number;
}

class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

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

// Latest state = highest version file. Each write creates the next version file with
// allowOverwrite:false, so if two users write at the same moment only one succeeds and the
// other retries on top of the latest state (no lost updates).
async function readStored(): Promise<{ stored: Stored | null }> {
  const versions = await listVersions();
  if (versions.length > 0) {
    const stored = await readPath(versions[0].pathname);
    if (stored !== null) return { stored };
  }
  // Migrate from the single-file format if it exists.
  const legacy = await readPath(PATH);
  if (legacy !== null) return { stored: { ...legacy, version: Math.max(1, legacy.version) } };
  return { stored: null };
}

async function writeNewVersion(stored: Stored): Promise<void> {
  await put(vPath(stored.version), JSON.stringify(stored), { access: "private", contentType: "application/json", allowOverwrite: false, addRandomSuffix: false, cacheControlMaxAge: 60 });
}

// Old default sample data used dashed NS codes (NS-2612-xxxx). If the stored state is still exactly
// those untouched defaults, replace it with the new dash-free Printhink NS format. Any real
// user-entered request means the state is left untouched.
function isUntouchedOldDefaults(d: Data): boolean {
  const ids = ["REQ-2612-001", "REQ-2612-002", "REQ-2612-003", "REQ-2612-004"];
  if (d.reqs.length !== ids.length) return false;
  if (!ids.every((id) => d.reqs.some((r: Request) => r.noReq === id))) return false;
  const lines = d.reqs.flatMap((r: Request) => r.lines);
  return lines.length > 0 && lines.every((l: ReqLine) => /^NS-\d{4}-\d+$/.test(l.noNs));
}

async function loadOrSeed(): Promise<{ stored: Stored }> {
  const cur = await readStored();
  if (cur.stored !== null) {
    if (isUntouchedOldDefaults(cur.stored.data)) {
      const migrated: Stored = { data: clone(INIT), updatedAt: new Date().toISOString(), version: cur.stored.version + 1 };
      try {
        await writeNewVersion(migrated);
        return { stored: migrated };
      } catch {
        const again = await readStored();
        if (again.stored !== null) return { stored: again.stored };
      }
    }
    return { stored: cur.stored };
  }
  const seeded: Stored = { data: clone(INIT), updatedAt: new Date().toISOString(), version: 1 };
  try {
    await writeNewVersion(seeded);
  } catch {
    // Another instance seeded first.
  }
  const again = await readStored();
  if (again.stored === null) throw new ApiError(500, "Data awal gagal disimpan.");
  return { stored: again.stored };
}

// Best-effort cleanup of old versions, keeping the most recent ones.
async function pruneOldVersions(): Promise<void> {
  try {
    const versions = await listVersions();
    const old = versions.slice(20).map((v) => v.pathname);
    if (old.length > 0) await del(old);
  } catch {
    // ignore
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function applyCreate(d: Data, body: any): { noReq: string } {
  const rawLines: any[] = Array.isArray(body.lines) ? body.lines : [];
  if (rawLines.length === 0) throw new ApiError(400, "Centang minimal 1 No NS di Daftar NS untuk Pengajuan.");
  const metode = str(body.metode) as Metode;
  if (!["Driver Kantor", "Pick Up", "Ekspedisi", "Lalamove"].includes(metode)) throw new ApiError(400, "Pilih metode pengiriman.");
  const lines: ReqLine[] = [];
  const nsList: NS[] = [];
  for (const rl of rawLines) {
    const noNs = str(rl?.noNs).toUpperCase();
    if (noNs === "") throw new ApiError(400, "No NS tidak boleh kosong.");
    if (isSampleNsCode(noNs)) throw new ApiError(400, "Kode NS sample (mengandung SM) tidak bisa diajukan untuk pengiriman. Gunakan kode NS utama tanpa SM.");
    if (lines.some((l: ReqLine) => l.noNs === noNs)) throw new ApiError(400, noNs + " dobel dalam 1 pengajuan.");
    const qty = Number(rl?.qty);
    if (!Number.isFinite(qty) || !Number.isInteger(qty) || qty <= 0) throw new ApiError(400, "Qty " + noNs + " harus berupa angka lebih dari 0.");
    let n = d.ns.find((x: NS) => x.noNs.toUpperCase() === noNs);
    if (n === undefined) {
      n = { noNs, customer: "Diinput manual", sales: "—", produk: "Tidak ada di data simulasi", kategori: "Lainnya", qtySpk: qty, qtyPacking: 0, qtySudahKirim: 0, adaOngkir: false, manual: true };
      d.ns.push(n);
    } else if (n.manual !== true) {
      const avail = sisaSpk(n) - inOpenReq(d, n.noNs);
      if (qty > avail) throw new ApiError(409, "Qty " + noNs + " melebihi sisa yang bisa diajukan (maksimal " + avail + " pcs). Muat ulang data dan periksa lagi.");
    }
    nsList.push(n);
    if (rl?.parsialKe !== undefined && rl?.parsialKe !== null && rl?.parsialKe !== "") {
      if (!validSeq(String(rl.parsialKe))) throw new ApiError(400, "Isi angka Parsial ke- (bilangan bulat lebih dari 0) pada: " + noNs + ".");
      lines.push({ noNs: n.noNs, qty, parsialKe: Number(rl.parsialKe) });
    } else {
      lines.push({ noNs: n.noNs, qty });
    }
  }
  const alamat = str(body.alamat);
  if (metode !== "Pick Up" && alamat === "") throw new ApiError(400, "Isi Alamat Tujuan. Semua NS dalam pengajuan ini dikirim ke alamat yang sama.");
  const ekspedisi = str(body.ekspedisi);
  if (metode === "Ekspedisi" && ekspedisi === "") throw new ApiError(400, "Isi Nama Ekspedisi yang mau dipakai terlebih dahulu.");
  const bayarRaw = str(body.bayar);
  const bayar: Bayar = metode === "Ekspedisi" ? (bayarRaw === "TF" ? "TF" : "COD") : "-";
  let subsidi: Subsidi | undefined;
  let nominalSubsidi: number | undefined;
  if (metode === "Lalamove") {
    const s = str(body.subsidi);
    if (s !== "Subsidi" && s !== "Non-subsidi") throw new ApiError(400, "Pilih Subsidi atau Non-subsidi untuk pengiriman Lalamove.");
    subsidi = s;
    if (s === "Subsidi") {
      const nom = Number(body.nominalSubsidi);
      if (!Number.isFinite(nom) || nom <= 0) throw new ApiError(400, "Isi Nominal Subsidi (lebih dari 0) untuk Lalamove Subsidi.");
      nominalSubsidi = nom;
    }
  }
  const isUrgent = body.isUrgent === true;
  const urgentNote = str(body.urgentNote);
  const noReq = "REQ-2612-" + pad3(d.nextReq);
  d.nextReq += 1;
  const req: Request = {
    noReq,
    waktu: nowLabel(),
    customer: uniq(nsList.map((n: NS) => n.customer)).join(", "),
    sales: uniq(nsList.map((n: NS) => n.sales)).join(", "),
    lines,
    metode,
    ekspedisi: metode === "Ekspedisi" ? ekspedisi : "",
    bayar,
    penerima: "",
    alamat: metode === "Pick Up" ? "" : alamat,
    kontak: "",
    isUrgent,
    urgentNote: isUrgent && urgentNote !== "" ? urgentNote : undefined,
    subsidi,
    nominalSubsidi,
    financeOk: false,
    financePic: "",
    financeAt: "",
    siapAt: "",
    noSj: "",
    terkirim: false,
    waktuKirim: "",
  };
  d.reqs.push(req);
  return { noReq };
}

function applyApprove(d: Data, body: any): { noSj: string } {
  const noReq = str(body.noReq);
  const sj = str(body.noSj);
  if (sj === "") throw new ApiError(400, "Nomor SJ untuk " + noReq + " belum diisi. Masukkan Nomor SJ dulu, lalu klik Ceklis Approve.");
  const r = d.reqs.find((x: Request) => x.noReq === noReq);
  if (r === undefined) throw new ApiError(404, noReq + " tidak ditemukan.");
  if (r.financeOk) throw new ApiError(409, noReq + " sudah di-approve sebelumnya" + (r.noSj !== "" ? " dengan Nomor SJ " + r.noSj : "") + ".");
  const dup = d.reqs.find((x: Request) => x.financeOk && x.noSj !== "" && x.noSj.toUpperCase() === sj.toUpperCase());
  if (dup !== undefined) throw new ApiError(409, "Nomor SJ " + sj + " sudah dipakai oleh " + dup.noReq + ". Gunakan nomor SJ lain.");
  r.financeOk = true;
  r.financePic = "Finance";
  r.financeAt = nowLabel();
  r.noSj = sj;
  return { noSj: sj };
}

function applyShip(d: Data, body: any): { noSj: string } {
  const noReq = str(body.noReq);
  const r = d.reqs.find((x: Request) => x.noReq === noReq);
  if (r === undefined) throw new ApiError(404, noReq + " tidak ditemukan.");
  if (r.terkirim) throw new ApiError(409, noReq + " sudah ditandai Terkirim sebelumnya.");
  if (!r.financeOk || r.noSj === "") throw new ApiError(409, noReq + " belum di-approve Finance, belum bisa ditandai Terkirim.");
  r.terkirim = true;
  r.waktuKirim = nowLabel();
  r.lines.forEach((l: ReqLine) => {
    const n = findNs(d, l.noNs);
    if (n !== undefined) n.qtySudahKirim += l.qty;
  });
  return { noSj: r.noSj };
}

// Removes one request (used to clean up test submissions). Shipped quantities are rolled back if it was shipped.
function applyDelete(d: Data, body: any): void {
  const noReq = str(body.requestId) !== "" ? str(body.requestId) : str(body.noReq);
  if (noReq === "") throw new ApiError(400, "requestId wajib diisi.");
  const r = d.reqs.find((x: Request) => x.noReq === noReq);
  if (r === undefined) throw new ApiError(404, noReq + " tidak ditemukan.");
  if (r.terkirim) {
    r.lines.forEach((l: ReqLine) => {
      const n = findNs(d, l.noNs);
      if (n !== undefined) n.qtySudahKirim = Math.max(0, n.qtySudahKirim - l.qty);
    });
  }
  d.reqs = d.reqs.filter((x: Request) => x.noReq !== noReq);
  // Drop manually entered NS that are no longer referenced by any request.
  d.ns = d.ns.filter((n: NS) => n.manual !== true || d.reqs.some((x: Request) => x.lines.some((l: ReqLine) => l.noNs === n.noNs)));
}

function payload(stored: Stored, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { requests: stored.data.reqs, ns: stored.data.ns.filter((n: NS) => !isSampleNsCode(n.noNs)), nextReq: stored.data.nextReq, updatedAt: stored.updatedAt, version: stored.version, ...extra };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store, max-age=0" },
  });
}

async function handleGet(): Promise<Response> {
  const { stored } = await loadOrSeed();
  return json(payload(stored));
}

async function handlePost(req: globalThis.Request): Promise<Response> {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Body harus JSON." }, 400);
  }
  const action = str(body?.action);
  if (!["create", "approve", "ship", "delete"].includes(action)) return json({ error: "Action tidak dikenal." }, 400);

  let lastWriteError = "";
  for (let attempt = 0; attempt < 8; attempt++) {
    const { stored } = await loadOrSeed();
    const d = clone(stored.data);
    let extra: Record<string, unknown> = {};
    try {
      if (action === "create") extra = applyCreate(d, body);
      else if (action === "approve") extra = applyApprove(d, body);
      else if (action === "ship") extra = applyShip(d, body);
      else applyDelete(d, body);
    } catch (e) {
      if (e instanceof ApiError) {
        // Return the latest state alongside the error so the client can refresh.
        return json({ error: e.message, ...payload(stored) }, e.status);
      }
      throw e;
    }
    const next: Stored = { data: d, updatedAt: new Date().toISOString(), version: stored.version + 1 };
    try {
      await writeNewVersion(next);
      if (next.version % 10 === 0) await pruneOldVersions();
      return json(payload(next, { ok: true, action, ...extra }));
    } catch (e) {
      const conflict = /exist|precondition|conflict/i.test(String((e as Error)?.message ?? e));
      console.error("write failed:", String((e as Error)?.name), String((e as Error)?.message ?? e));
      if (!conflict) throw e;
      lastWriteError = String((e as Error)?.name) + ": " + String((e as Error)?.message ?? e);
      await sleep(80 + Math.floor(Math.random() * 200));
    }
  }
  return json({ error: "Data sedang diubah pengguna lain. Coba lagi.", detail: lastWriteError }, 409);
}

export default {
  async fetch(req: globalThis.Request): Promise<Response> {
    try {
      if (req.method === "GET" || req.method === "HEAD") return await handleGet();
      if (req.method === "POST") return await handlePost(req);
      return json({ error: "Method tidak didukung." }, 405);
    } catch (e) {
      console.error(e);
      return json({ error: "Terjadi kesalahan server: " + String((e as Error)?.message ?? e) }, 500);
    }
  },
};
