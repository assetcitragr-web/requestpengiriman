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

// true for Printhink sample NS codes (contain "SM"), which must not be used for shipping requests.
export function isSampleNsCode(noNs: string): boolean {
  return /sm/i.test(noNs);
}

// NS catalog based on Printhink /sales (Hitungan): dash-free NS codes, no SM sample codes.
export const INIT: Data = {
  ns: [
    { noNs: "NS152799", customer: "tom", sales: "Devi Utami", produk: "lembbaran nails", kategori: "Lainnya", qtySpk: 1000, qtyPacking: 1000, qtySudahKirim: 0, adaOngkir: false },
    { noNs: "NS152798", customer: "N ardianto", sales: "Deva Utami", produk: "NON PE-075 Catering Box Two Pieces 18x18 Tutup 7,5 cm (IV 300)", kategori: "F&B", qtySpk: 1000, qtyPacking: 1000, qtySudahKirim: 0, adaOngkir: false },
    { noNs: "NS152797", customer: "N ardianto", sales: "Deva Utami", produk: "Motor Box Custom", kategori: "Lainnya", qtySpk: 500, qtyPacking: 500, qtySudahKirim: 0, adaOngkir: false },
    { noNs: "NS152795", customer: "Dr Tyas", sales: "Aqila Zahra", produk: "Lunch Box L Custom Bahan - Full Laminasi Dalam", kategori: "F&B", qtySpk: 1000, qtyPacking: 1000, qtySudahKirim: 0, adaOngkir: false },
    { noNs: "NS152794", customer: "Said", sales: "Firdha", produk: "Lunch Box L Custom Bahan - Full Laminasi Dalam", kategori: "F&B", qtySpk: 1000, qtyPacking: 1000, qtySudahKirim: 0, adaOngkir: false },
    { noNs: "NS152793", customer: "Dela, PT. MAJU ANAK DUNIA", sales: "Dimas Prabowo", produk: "KOK LENTIK OUTER BOX RO 4", kategori: "Lainnya", qtySpk: 5000, qtyPacking: 5000, qtySudahKirim: 1000, adaOngkir: false },
    { noNs: "NS152792", customer: "Mang Uan", sales: "Deva Utami", produk: "Toast Box Sampel Berbayar", kategori: "F&B", qtySpk: 100, qtyPacking: 100, qtySudahKirim: 0, adaOngkir: false },
    { noNs: "NS152791", customer: "Toro, TERAS LANGIT", sales: "Deva Utami", produk: "LAMB-005 LUNCH BOX M", kategori: "F&B", qtySpk: 1500, qtyPacking: 1500, qtySudahKirim: 0, adaOngkir: false },
  ],
  reqs: [
    { noReq: "REQ-2612-001", waktu: "17 Des 2026 09.10 WIB", customer: "Dela, PT. MAJU ANAK DUNIA", sales: "Dimas Prabowo", lines: [{ noNs: "NS152793", qty: 1000, parsialKe: 1 }], metode: "Driver Kantor", ekspedisi: "", bayar: "-", penerima: "Dela (PT. MAJU ANAK DUNIA)", alamat: "Jl. Raya Bogor KM 28, Ciracas, Jakarta Timur", kontak: "0812-3456-7890", isUrgent: false, financeOk: true, financePic: "Finance", financeAt: "17 Des 2026 10.02 WIB", siapAt: "17 Des 2026 10.02 WIB", noSj: "SJ-2612-001", terkirim: true, waktuKirim: "17 Des 2026 15.40 WIB" },
    { noReq: "REQ-2612-002", waktu: "17 Des 2026 13.25 WIB", customer: "N ardianto", sales: "Deva Utami", lines: [{ noNs: "NS152798", qty: 1000 }, { noNs: "NS152797", qty: 500 }], metode: "Ekspedisi", ekspedisi: "JNE", bayar: "TF", penerima: "N ardianto", alamat: "Jl. Industri Raya No. 12, Cikarang Barat, Bekasi", kontak: "0813-2222-1456", isUrgent: false, financeOk: false, financePic: "", financeAt: "", siapAt: "17 Des 2026 13.25 WIB", noSj: "", terkirim: false, waktuKirim: "" },
    { noReq: "REQ-2612-003", waktu: "17 Des 2026 14.05 WIB", customer: "Dr Tyas", sales: "Aqila Zahra", lines: [{ noNs: "NS152795", qty: 1000 }], metode: "Driver Kantor", ekspedisi: "", bayar: "-", penerima: "Dr Tyas", alamat: "Jl. TB Simatupang No. 8, Cilandak, Jakarta Selatan", kontak: "0857-9988-1122", isUrgent: true, urgentNote: "Target kirim hari ini maks 16:00 WIB", financeOk: true, financePic: "Finance", financeAt: "17 Des 2026 15.10 WIB", siapAt: "", noSj: "SJ-2612-002", terkirim: false, waktuKirim: "" },
    { noReq: "REQ-2612-004", waktu: "17 Des 2026 14.30 WIB", customer: "Toro, TERAS LANGIT", sales: "Deva Utami", lines: [{ noNs: "NS152791", qty: 500, parsialKe: 1 }], metode: "Pick Up", ekspedisi: "", bayar: "-", penerima: "Toro (TERAS LANGIT)", alamat: "", kontak: "0857-9988-1122", isUrgent: false, financeOk: true, financePic: "Finance", financeAt: "17 Des 2026 15.12 WIB", siapAt: "17 Des 2026 15.12 WIB", noSj: "SJ-2612-003", terkirim: false, waktuKirim: "" },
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

