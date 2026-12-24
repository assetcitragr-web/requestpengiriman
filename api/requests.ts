import { loadState, saveState, pruneOldVersions } from "./storage.js";
import type { Stored } from "./storage.js";
import { getNsCatalog } from "./ns-source.js";
import type { NsCatalog } from "./ns-source.js";
import { INIT, clone, pad3, nowLabel, findNs, sisaSpk, inOpenReq, validSeq, uniq, isSampleNsCode } from "../shared/model.js";
import type { Data, NS, ReqLine, Request, Metode, Subsidi, Bayar } from "../shared/model.js";

// Penyimpanan ada di api/storage.ts (saat ini Vercel Blob). Sumber data NS ada di api/ns-source.ts.
const PATH = "printhink-request-pengiriman/state.json";
const VPREFIX = "printhink-request-pengiriman/versions/";

class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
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
  const cur = { stored: await loadState() };
  if (cur.stored !== null) {
    if (isUntouchedOldDefaults(cur.stored.data)) {
      const migrated: Stored = { data: clone(INIT), updatedAt: new Date().toISOString(), version: cur.stored.version + 1 };
      try {
        await saveState(migrated, cur.stored);
        return { stored: migrated };
      } catch {
        const again = { stored: await loadState() };
        if (again.stored !== null) return { stored: again.stored };
      }
    }
    return { stored: cur.stored };
  }
  const seeded: Stored = { data: clone(INIT), updatedAt: new Date().toISOString(), version: 1 };
  try {
    await saveState(seeded, null);
  } catch {
    // Another instance seeded first.
  }
  const again = { stored: await loadState() };
  if (again.stored === null) throw new ApiError(500, "Data awal gagal disimpan.");
  return { stored: again.stored };
}

// Best-effort cleanup of old versions, keeping the most recent ones.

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

// Gabungkan katalog NS (API Printhink bila dikonfigurasi, jika tidak daftar bawaan/tersimpan)
// dengan data tersimpan: qty yang sudah terkirim dan NS manual tetap diambil dari penyimpanan.
function mergeCatalog(storedNs: NS[], cat: NsCatalog): NS[] {
  if (cat.nsSource !== "printhink-api") return storedNs;
  const merged: NS[] = cat.ns.map((n: NS) => {
    const st = storedNs.find((x: NS) => x.noNs.toUpperCase() === n.noNs.toUpperCase());
    return st !== undefined ? { ...n, qtySudahKirim: st.qtySudahKirim } : { ...n };
  });
  for (const st of storedNs) {
    if (st.manual === true && !merged.some((n: NS) => n.noNs.toUpperCase() === st.noNs.toUpperCase())) merged.push(st);
  }
  return merged;
}

function payload(stored: Stored, cat: NsCatalog, extra: Record<string, unknown> = {}): Record<string, unknown> {
  const ns = mergeCatalog(stored.data.ns, cat).filter((n: NS) => !isSampleNsCode(n.noNs));
  return { requests: stored.data.reqs, ns, nextReq: stored.data.nextReq, updatedAt: stored.updatedAt, version: stored.version, nsSource: cat.nsSource, nsSourceDetail: cat.nsSourceDetail, ...extra };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store, max-age=0" },
  });
}

async function handleGet(): Promise<Response> {
  const { stored } = await loadOrSeed();
  const cat = await getNsCatalog();
  return json(payload(stored, cat));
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
    const cat = await getNsCatalog();
    const d = clone(stored.data);
    d.ns = mergeCatalog(d.ns, cat);
    let extra: Record<string, unknown> = {};
    try {
      if (action === "create") extra = applyCreate(d, body);
      else if (action === "approve") extra = applyApprove(d, body);
      else if (action === "ship") extra = applyShip(d, body);
      else applyDelete(d, body);
    } catch (e) {
      if (e instanceof ApiError) {
        // Return the latest state alongside the error so the client can refresh.
        return json({ error: e.message, ...payload(stored, await getNsCatalog()) }, e.status);
      }
      throw e;
    }
    const next: Stored = { data: d, updatedAt: new Date().toISOString(), version: stored.version + 1 };
    try {
      await saveState(next, stored);
      if (next.version % 10 === 0) await pruneOldVersions();
      return json(payload(next, await getNsCatalog(), { ok: true, action, ...extra }));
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
