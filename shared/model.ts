// Shared data model, seed data, and helpers for the web app and the API.
export type View = "sales" | "finance" | "admin";
export type Metode = "Driver Kantor" | "Pick Up" | "Ekspedisi" | "Lalamove";
export type Subsidi = "Subsidi" | "Non-subsidi";
export type Bayar = "COD" | "TF" | "-";

export interface NS {
  noNs: string;
  customer: string;
  sales: string;
  produk: string;
  kategori: "F&B" | "Lainnya";
  qtySpk: number;
  qtyPacking: number;
  qtySudahKirim: number;
  adaOngkir: boolean;
  manual?: boolean;
}

export interface ReqLine {
  noNs: string;
  qty: number;
  parsialKe?: number;
}

export interface Request {
  noReq: string;
  waktu: string;
  customer: string;
  sales: string;
  lines: ReqLine[];
  metode: Metode;
  ekspedisi: string;
  bayar: Bayar;
  penerima: string;
  alamat: string;
  kontak: string;
  isUrgent: boolean;
  urgentNote?: string;
  subsidi?: Subsidi;
  nominalSubsidi?: number;
  parsialKe?: number;
  financeOk: boolean;
  financePic: string;
  financeAt: string;
  siapAt: string;
  noSj: string;
  terkirim: boolean;
  waktuKirim: string;
}

export interface Data {
  ns: NS[];
  reqs: Request[];
  nextReq: number;
}

export interface Banner {
  tone: "success" | "warning" | "info";
  text: string;
}

const CUSTOMERS: string[] = ["PT Kopi Nusantara Sejahtera", "CV Roti Makmur Jaya", "PT Estetika Kemasan Indo"];

export const INIT: Data = {
  ns: [
    { noNs: "NS-2612-0141", customer: CUSTOMERS[0], sales: "Rina", produk: "Paper Cup 12oz Custom", kategori: "F&B", qtySpk: 2000, qtyPacking: 2000, qtySudahKirim: 500, adaOngkir: true },
    { noNs: "NS-2612-0142", customer: CUSTOMERS[0], sales: "Rina", produk: "Cup Sleeve Kraft", kategori: "F&B", qtySpk: 2000, qtyPacking: 1500, qtySudahKirim: 0, adaOngkir: false },
    { noNs: "NS-2612-0145", customer: CUSTOMERS[0], sales: "Rina", produk: "Box Takeaway 2-Cup", kategori: "F&B", qtySpk: 1000, qtyPacking: 400, qtySudahKirim: 0, adaOngkir: false },
    { noNs: "NS-2612-0148", customer: CUSTOMERS[1], sales: "Budi", produk: "Dus Kue 20x20 Laminasi", kategori: "F&B", qtySpk: 1500, qtyPacking: 1500, qtySudahKirim: 0, adaOngkir: false },
    { noNs: "NS-2612-0149", customer: CUSTOMERS[1], sales: "Budi", produk: "Stiker Segel Vinyl", kategori: "Lainnya", qtySpk: 3000, qtyPacking: 3000, qtySudahKirim: 0, adaOngkir: true },
    { noNs: "NS-2612-0152", customer: CUSTOMERS[2], sales: "Dina", produk: "Hardbox Hampers Magnetic", kategori: "Lainnya", qtySpk: 500, qtyPacking: 300, qtySudahKirim: 0, adaOngkir: true },
    { noNs: "NS-2612-0153", customer: CUSTOMERS[2], sales: "Dina", produk: "Paperbag Art Carton", kategori: "Lainnya", qtySpk: 500, qtyPacking: 500, qtySudahKirim: 0, adaOngkir: false },
  ],
  reqs: [
    { noReq: "REQ-2612-001", waktu: "17 Des 2026 09.10 WIB", customer: CUSTOMERS[0], sales: "Rina", lines: [{ noNs: "NS-2612-0141", qty: 500 }], metode: "Driver Kantor", ekspedisi: "", bayar: "-", penerima: "Dewi (PT Kopi Nusantara Sejahtera)", alamat: "Jl. Raya Bogor KM 28, Ciracas, Jakarta Timur", kontak: "0812-3456-7890", isUrgent: false, financeOk: true, financePic: "Finance", financeAt: "17 Des 2026 10.02 WIB", siapAt: "17 Des 2026 10.02 WIB", noSj: "SJ-2612-001", terkirim: true, waktuKirim: "17 Des 2026 15.40 WIB" },
    { noReq: "REQ-2612-002", waktu: "17 Des 2026 13.25 WIB", customer: CUSTOMERS[1], sales: "Budi", lines: [{ noNs: "NS-2612-0148", qty: 1500 }, { noNs: "NS-2612-0149", qty: 3000 }], metode: "Ekspedisi", ekspedisi: "JNE", bayar: "TF", penerima: "Hendra (CV Roti Makmur Jaya)", alamat: "Jl. Industri Raya No. 12, Cikarang Barat, Bekasi", kontak: "0813-2222-1456", isUrgent: false, financeOk: false, financePic: "", financeAt: "", siapAt: "17 Des 2026 13.25 WIB", noSj: "", terkirim: false, waktuKirim: "" },
    { noReq: "REQ-2612-003", waktu: "17 Des 2026 14.05 WIB", customer: CUSTOMERS[2], sales: "Dina", lines: [{ noNs: "NS-2612-0152", qty: 500 }], metode: "Driver Kantor", ekspedisi: "", bayar: "-", penerima: "Sari (PT Estetika Kemasan Indo)", alamat: "Jl. TB Simatupang No. 8, Cilandak, Jakarta Selatan", kontak: "0857-9988-1122", isUrgent: true, urgentNote: "Target kirim hari ini maks 16:00 WIB", financeOk: true, financePic: "Finance", financeAt: "17 Des 2026 15.10 WIB", siapAt: "", noSj: "SJ-2612-002", terkirim: false, waktuKirim: "" },
    { noReq: "REQ-2612-004", waktu: "17 Des 2026 14.30 WIB", customer: CUSTOMERS[2], sales: "Dina", lines: [{ noNs: "NS-2612-0153", qty: 200 }], metode: "Pick Up", ekspedisi: "", bayar: "-", penerima: "Sari (PT Estetika Kemasan Indo)", alamat: "", kontak: "0857-9988-1122", isUrgent: false, financeOk: true, financePic: "Finance", financeAt: "17 Des 2026 15.12 WIB", siapAt: "17 Des 2026 15.12 WIB", noSj: "SJ-2612-003", terkirim: false, waktuKirim: "" },
  ],
  nextReq: 5,
};

export function clone(d: Data): Data {
  return {
    ns: d.ns.map((n: NS) => ({ ...n })),
    reqs: d.reqs.map((r: Request) => ({ ...r, lines: r.lines.map((l: ReqLine) => ({ ...l })) })),
    nextReq: d.nextReq,
  };
}

export function fmt(n: number): string {
  return n.toLocaleString("id-ID");
}

export function pad3(n: number): string {
  return String(n).padStart(3, "0");
}

export function nowLabel(): string {
  const d = new Date();
  const s = d.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return s + " WIB";
}

export function findNs(d: Data, no: string): NS | undefined {
  return d.ns.find((n: NS) => n.noNs === no);
}

export function sisaSiap(n: NS): number {
  return Math.max(0, n.qtyPacking - n.qtySudahKirim);
}

export function sisaSpk(n: NS): number {
  return Math.max(0, n.qtySpk - n.qtySudahKirim);
}

export function inOpenReq(d: Data, no: string): number {
  let t = 0;
  d.reqs.forEach((r: Request) => {
    if (r.terkirim) return;
    r.lines.forEach((l: ReqLine) => {
      if (l.noNs === no) t += l.qty;
    });
  });
  return t;
}

export function manualNs(no: string): NS {
  return { noNs: no, customer: "Diinput manual", sales: "—", produk: "Tidak ada di data simulasi", kategori: "Lainnya", qtySpk: 0, qtyPacking: 0, qtySudahKirim: 0, adaOngkir: false, manual: true };
}

export function labelParsial(d: Data, l: ReqLine): string {
  const n = findNs(d, l.noNs);
  if (n === undefined) return "";
  return l.qty < n.qtySpk ? "Parsial" : "Penuh";
}

export function validSeq(v: string | undefined): boolean {
  if (v === undefined) return false;
  const s = v.trim();
  if (s === "") return false;
  const n = Number(s);
  return Number.isInteger(n) && n > 0;
}

export function subsidiLabel(r: Request): string {
  if (r.metode !== "Lalamove" || r.subsidi === undefined) return "";
  if (r.subsidi === "Subsidi") return "Subsidi" + (r.nominalSubsidi !== undefined ? " Rp " + r.nominalSubsidi.toLocaleString("id-ID") : "");
  return "Non-subsidi";
}

export function metodeLabel(m: Metode, eks: string): string {
  return m === "Ekspedisi" && eks !== "" ? "Ekspedisi — " + eks : m;
}

export function bayarLabel(b: Bayar): string {
  return b === "-" ? "—" : b;
}

export function uniq(xs: string[]): string[] {
  const out: string[] = [];
  xs.forEach((x: string) => {
    if (!out.includes(x)) out.push(x);
  });
  return out;
}

export function priorityFirst<T>(items: T[], isTop: (x: T) => boolean): T[] {
  return items.filter((x: T) => isTop(x)).concat(items.filter((x: T) => !isTop(x)));
}

