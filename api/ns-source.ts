// ============================================================================
// NS DATA CONNECTOR — menarik daftar NS dari sistem internal Printhink.
// Cukup isi environment variable:
//   PRINTHINK_NS_API_URL         URL endpoint NS Printhink (wajib untuk memakai data asli)
//   PRINTHINK_NS_API_TOKEN       token/API key (opsional)
//   PRINTHINK_NS_API_HEADER      nama header token (default "Authorization";
//                                jika "Authorization", token dikirim sebagai "Bearer <token>")
//   PRINTHINK_NS_CACHE_TTL_MS    lama cache di memori (default 30000 = 30 detik)
// Jika URL tidak diisi atau endpoint gagal, aplikasi memakai daftar NS bawaan
// dan menandai nsSource: "default-fallback".
// ============================================================================
import { INIT, isSampleNsCode } from "../shared/model.js";
import type { NS } from "../shared/model.js";

export type NsSource = "printhink-api" | "default-fallback";

export interface NsCatalog {
  ns: NS[];
  nsSource: NsSource;
  nsSourceDetail: string;
  fetchedAt: string;
}

let cache: { at: number; value: NsCatalog } | null = null;

function ttlMs(): number {
  const v = Number(process.env.PRINTHINK_NS_CACHE_TTL_MS);
  return Number.isFinite(v) && v >= 0 ? v : 30000;
}

function pick(row: Record<string, unknown>, keys: string[]): unknown {
  for (const k of keys) {
    if (row[k] !== undefined && row[k] !== null && row[k] !== "") return row[k];
    // case-insensitive match
    const found = Object.keys(row).find((rk) => rk.toLowerCase() === k.toLowerCase());
    if (found !== undefined && row[found] !== undefined && row[found] !== null && row[found] !== "") return row[found];
  }
  return undefined;
}

function text(v: unknown): string {
  if (v === undefined || v === null) return "";
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    return text(o.nama ?? o.name ?? o.nama_customer ?? o.nama_produk ?? "");
  }
  return String(v).trim();
}

function num(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const s = text(v).replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function rowsOf(json: unknown): Record<string, unknown>[] {
  let arr: unknown = json;
  if (!Array.isArray(arr) && json !== null && typeof json === "object") {
    const o = json as Record<string, unknown>;
    for (const k of ["data", "items", "ns", "results", "rows"]) {
      if (Array.isArray(o[k])) { arr = o[k]; break; }
      // nested e.g. { data: { data: [...] } }
      if (o[k] !== null && typeof o[k] === "object" && Array.isArray((o[k] as Record<string, unknown>).data)) { arr = (o[k] as Record<string, unknown>).data; break; }
    }
  }
  if (!Array.isArray(arr)) throw new Error("Format JSON tidak dikenali: harus berupa array atau { data: [...] } / { items: [...] } / { ns: [...] }.");
  return arr.filter((x) => x !== null && typeof x === "object") as Record<string, unknown>[];
}

export function mapRows(json: unknown): NS[] {
  const out: NS[] = [];
  for (const row of rowsOf(json)) {
    const noNs = text(pick(row, ["no_ns", "nomor_ns", "noNs", "ns", "nomorNS", "kode_ns", "no"])).replace(/\s+/g, "").toUpperCase();
    if (noNs === "") continue;
    if (isSampleNsCode(noNs)) continue; // kode sample (mengandung SM) tidak dipakai
    const status = text(pick(row, ["status", "status_ns", "statusNs"])).toUpperCase();
    if (status.includes("CANCEL") || status.includes("BATAL")) continue;
    if (out.some((n) => n.noNs === noNs)) continue;
    const qty = Math.max(0, Math.round(num(pick(row, ["qty", "jumlah", "total_qty", "qty_spk", "qtySpk", "jumlah_pesanan"]))));
    const produk = text(pick(row, ["produk", "nama_produk", "item", "product", "nama_item", "model"]));
    out.push({
      noNs,
      customer: text(pick(row, ["customer", "nama_customer", "customer_name", "pelanggan"])) || "—",
      sales: text(pick(row, ["sales", "nama_sales", "sales_name"])) || "—",
      produk: produk || "—",
      kategori: /makan|food|box|cup|lunch|catering/i.test(produk) ? "F&B" : "Lainnya",
      qtySpk: qty,
      qtyPacking: qty,
      qtySudahKirim: 0,
      adaOngkir: false,
    });
  }
  return out;
}

function defaultCatalog(detail: string): NsCatalog {
  return {
    ns: INIT.ns.filter((n) => !isSampleNsCode(n.noNs)).map((n) => ({ ...n })),
    nsSource: "default-fallback",
    nsSourceDetail: detail,
    fetchedAt: new Date().toISOString(),
  };
}

/** Ambil katalog NS (dari API Printhink bila dikonfigurasi), dengan cache memori. */
export async function getNsCatalog(): Promise<NsCatalog> {
  const url = (process.env.PRINTHINK_NS_API_URL ?? "").trim();
  if (url === "") return defaultCatalog("PRINTHINK_NS_API_URL belum diisi; memakai daftar NS bawaan.");
  if (cache !== null && Date.now() - cache.at < ttlMs()) return cache.value;

  try {
    const headers: Record<string, string> = { Accept: "application/json" };
    const token = (process.env.PRINTHINK_NS_API_TOKEN ?? "").trim();
    const headerName = (process.env.PRINTHINK_NS_API_HEADER ?? "").trim() || "Authorization";
    if (token !== "") {
      headers[headerName] = headerName.toLowerCase() === "authorization" && !/^bearer\s/i.test(token) ? "Bearer " + token : token;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    let res: Response;
    try {
      res = await fetch(url, { headers, signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) throw new Error("Endpoint NS membalas HTTP " + res.status + ".");
    const json = await res.json();
    const ns = mapRows(json);
    if (ns.length === 0) throw new Error("Endpoint NS tidak mengembalikan NS yang bisa dipakai (setelah menyaring kode SM/CANCEL).");
    const value: NsCatalog = { ns, nsSource: "printhink-api", nsSourceDetail: "Data NS diambil dari PRINTHINK_NS_API_URL (" + ns.length + " NS).", fetchedAt: new Date().toISOString() };
    cache = { at: Date.now(), value };
    return value;
  } catch (e) {
    const detail = "Gagal mengambil NS dari PRINTHINK_NS_API_URL: " + String((e as Error)?.message ?? e) + " Memakai daftar NS bawaan.";
    console.error(detail);
    // Cache kegagalan sebentar agar endpoint yang bermasalah tidak dipanggil terus-menerus.
    const value = defaultCatalog(detail);
    cache = { at: Date.now(), value };
    return value;
  }
}
