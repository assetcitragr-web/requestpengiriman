import { useEffect, useRef } from "react";
import { Page, Section, Text, Table, Button, Input, Segmented, Status, Callout, useState, useGrokTheme } from "./grok-canvas";
import type { CSSProperties, ReactNode, ChangeEvent, KeyboardEvent } from "./grok-canvas";

import {
  INIT, clone, fmt, pad3, nowLabel, findNs, sisaSiap, sisaSpk, inOpenReq, manualNs, labelParsial, validSeq,
  subsidiLabel, metodeLabel, bayarLabel, uniq, priorityFirst, isSampleNsCode,
} from "../shared/model";
import type { View, Metode, Subsidi, Bayar, NS, ReqLine, Request, Data, Banner } from "../shared/model";

// Interval sinkronisasi otomatis (ms). Bisa diatur lewat env VITE_SYNC_INTERVAL_MS saat build. Default 5000 ms.
const SYNC_INTERVAL_MS: number = (() => {
  const raw = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_SYNC_INTERVAL_MS;
  const v = Number(raw);
  return Number.isFinite(v) && v >= 1000 ? v : 5000;
})();

export default function App() {
  const theme = useGrokTheme();
  const [data, setData] = useState<Data>(() => clone(INIT));

  // ---------- Shared backend sync (Vercel Blob via /api/requests) ----------
  const [syncStatus, setSyncStatus] = useState<"loading" | "ok" | "error">("loading");
  const [lastSync, setLastSync] = useState<string>("");
  const [saving, setSaving] = useState<boolean>(false);
  const versionRef = useRef<number>(-1);
  const busyRef = useRef<boolean>(false);

  function applyServer(j: any): void {
    if (j === null || typeof j !== "object" || !Array.isArray(j.requests)) return;
    const v = typeof j.version === "number" ? j.version : -1;
    // Only replace shared data; form inputs live in their own state and are never touched by sync.
    if (v !== versionRef.current) {
      versionRef.current = v;
      setData({ ns: Array.isArray(j.ns) ? j.ns : clone(INIT).ns, reqs: j.requests, nextReq: typeof j.nextReq === "number" ? j.nextReq : 1 });
    }
    setSyncStatus("ok");
    setLastSync(new Date().toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", second: "2-digit" }));
  }

  async function refresh(): Promise<void> {
    if (busyRef.current) return;
    try {
      const res = await fetch("/api/requests", { cache: "no-store" });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error ?? "Gagal memuat data");
      applyServer(j);
    } catch {
      setSyncStatus("error");
    }
  }

  async function mutate(body: Record<string, unknown>): Promise<{ ok: boolean; j: any }> {
    busyRef.current = true;
    setSaving(true);
    try {
      const res = await fetch("/api/requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
      const j = await res.json();
      applyServer(j);
      return { ok: res.ok && j?.ok === true, j };
    } catch {
      setSyncStatus("error");
      return { ok: false, j: { error: "Tidak bisa terhubung ke server. Periksa koneksi lalu coba lagi." } };
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  }

  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, SYNC_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const onFocus = () => {
      void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [view, setView] = useState<View>("sales");

  // Sales form state
  const [draft, setDraft] = useState<string[]>(["NS152799"]);
  const [search, setSearch] = useState<string>("");
  const [qtyAdd, setQtyAdd] = useState<string>("");
  const [searchMsg, setSearchMsg] = useState<{ tone: "warning" | "success"; text: string } | null>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>({ "NS152799": true });
  const [qtyInput, setQtyInput] = useState<Record<string, string>>({});
  const [metode, setMetode] = useState<Metode>("Driver Kantor");
  const [ekspedisi, setEkspedisi] = useState<string>("");
  const [bayarEks, setBayarEks] = useState<"COD" | "TF">("COD");
  const [alamat, setAlamat] = useState<string>("");
  const [subsidi, setSubsidi] = useState<Subsidi | "">("");
  const [nominalSubsidi, setNominalSubsidi] = useState<string>("");
  const [parsialOn, setParsialOn] = useState<Record<string, boolean>>({});
  const [parsialKe, setParsialKe] = useState<Record<string, string>>({});
  const [urgent, setUrgent] = useState<boolean>(false);
  const [urgentNote, setUrgentNote] = useState<string>("");
  const [salesBanner, setSalesBanner] = useState<Banner | null>(null);

  // NS typed by Sales that are not in the simulation data (kept until submit)
  const [manualDraft, setManualDraft] = useState<NS[]>([]);


  // Finance state
  const [finFilter, setFinFilter] = useState<"menunggu" | "semua">("menunggu");
  const [finBanner, setFinBanner] = useState<Banner | null>(null);
  // Nomor SJ typed manually by Finance per request, and which requests were submitted with an empty SJ.
  const [finSjInput, setFinSjInput] = useState<Record<string, string>>({});
  const [finSjError, setFinSjError] = useState<Record<string, string>>({});

  // Admin Out state
  const [adminSearch, setAdminSearch] = useState<string>("");
  const [adminBanner, setAdminBanner] = useState<Banner | null>(null);

  // Delete confirmation state (kept in its own state so background sync never closes an open confirmation).
  const [deleteAsk, setDeleteAsk] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const t = theme.text;
  const cellBox: CSSProperties = { display: "flex", flexDirection: "column", gap: 4, minWidth: 120 };
  const small: CSSProperties = { fontSize: theme.font.caption.fontSize, lineHeight: theme.font.caption.lineHeight, color: t.secondary };
  const rowFlex: CSSProperties = { display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" };
  const fieldBox: CSSProperties = { flex: "1 1 220px", minWidth: 200 };
  const checkStyle: CSSProperties = { width: 18, height: 18, accentColor: theme.fill.accent, cursor: "pointer" };
  const inputStyle: CSSProperties = {
    fontFamily: theme.font.family,
    fontSize: theme.font.body2.fontSize,
    color: t.primary,
    background: theme.bg.base,
    border: "1px solid " + theme.border.default,
    borderRadius: theme.radius.md,
    padding: "8px 10px",
    outline: "none",
  };

  function banner(b: Banner | null): ReactNode {
    if (b === null) return null;
    return <Callout tone={b.tone}>{b.text}</Callout>;
  }

  function urgentNode(r: Request): ReactNode {
    if (!r.isUrgent) return null;
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <Status tone="danger">URGENT</Status>
        {r.urgentNote !== undefined && r.urgentNote !== "" ? <span style={small}>{r.urgentNote}</span> : null}
      </div>
    );
  }

  function nsLines(lines: ReqLine[]): ReactNode {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {lines.map((l: ReqLine) => {
          const n = findNs(data, l.noNs);
          return (
            <div key={l.noNs}>
              <span>{l.noNs}</span>
              {n !== undefined ? <span style={{ color: t.secondary }}> · {n.customer} · {n.produk}</span> : null}
              <span> · {fmt(l.qty)} pcs </span>
              <span style={{ color: t.secondary }}>({labelParsial(data, l)})</span>
              {l.parsialKe !== undefined ? <> <Status tone="accent">{"Parsial ke-" + l.parsialKe}</Status></> : null}
            </div>
          );
        })}
      </div>
    );
  }

  function reqStatusLabel(r: Request): string {
    if (r.terkirim) return "Terkirim";
    if (!r.financeOk) return "Menunggu Finance";
    return "Menunggu Kirim (di List Kirim Admin Out) · " + r.noSj;
  }

  function statusReq(r: Request): ReactNode {
    const s = reqStatusLabel(r);
    if (s === "Terkirim") return <div style={cellBox}><Status tone="success">Terkirim</Status><span style={small}>{r.noSj}</span></div>;
    if (s.startsWith("Siap")) return <Status tone="success">{s}</Status>;
    return <Status tone="accent">{s}</Status>;
  }

  // ---------- SALES ----------
  function lookupNs(no: string): NS | undefined {
    const k = findNs(data, no);
    if (k !== undefined) return k;
    return manualDraft.find((n: NS) => n.noNs === no);
  }
  const draftNs: NS[] = draft.map((no: string) => lookupNs(no)).filter((n: NS | undefined): n is NS => n !== undefined);
  const selNs = draftNs.filter((n: NS) => selected[n.noNs] === true && (n.manual === true || sisaSpk(n) - inOpenReq(data, n.noNs) > 0));
  const searchQ = search.trim().toUpperCase();
  const suggestions = searchQ === "" ? [] : data.ns.filter((n: NS) => !isSampleNsCode(n.noNs) && n.noNs.toUpperCase().includes(searchQ));

  function addNs(no: string, qtyTyped: string = ""): void {
    const key = no.trim().toUpperCase();
    if (key === "") return;
    if (isSampleNsCode(key)) {
      setSalesBanner(null);
      setSearchMsg({ tone: "warning", text: "Kode NS sample (mengandung SM) tidak bisa diajukan untuk pengiriman. Gunakan kode NS utama tanpa SM." });
      return;
    }
    const known = data.ns.find((x: NS) => x.noNs.toUpperCase() === key);
    const n: NS = known !== undefined ? known : manualNs(key);
    setSalesBanner(null);
    if (draft.some((x: string) => x.toUpperCase() === n.noNs.toUpperCase())) {
      setSearchMsg({ tone: "warning", text: n.noNs + " sudah ada di Daftar NS untuk Pengajuan." });
      return;
    }
    if (known === undefined) setManualDraft((p: NS[]) => (p.some((x: NS) => x.noNs === n.noNs) ? p : [...p, n]));
    if (n.manual !== true && sisaSpk(n) - inOpenReq(data, n.noNs) <= 0) {
      setSearchMsg({ tone: "warning", text: n.noNs + " tidak punya sisa qty yang bisa diajukan (sudah terkirim semua atau masih ada pengajuan berjalan)." });
      return;
    }
    const qt = qtyTyped.trim();
    if (qt !== "") {
      const qn = Number(qt);
      if (!Number.isFinite(qn) || !Number.isInteger(qn) || qn <= 0) {
        setSearchMsg({ tone: "warning", text: "Qty harus berupa angka lebih dari 0." });
        return;
      }
    }
    setDraft((p: string[]) => [...p, n.noNs]);
    setSelected((p: Record<string, boolean>) => ({ ...p, [n.noNs]: true }));
    if (qt !== "") setQtyInput((p: Record<string, string>) => ({ ...p, [n.noNs]: String(Number(qt)) }));
    setQtyAdd("");
    setSearch("");
    setSearchMsg({ tone: "success", text: n.noNs + " ditambahkan ke Daftar NS untuk Pengajuan." + (known === undefined ? " (NS ini tidak ada di data simulasi, tetap bisa diajukan.)" : "") });
  }

  function addFromSearch(): void {
    setSalesBanner(null);
    if (searchQ === "") {
      setSearchMsg({ tone: "warning", text: "Ketik No NS terlebih dahulu." });
      return;
    }
    const exact = data.ns.find((n: NS) => n.noNs.toUpperCase() === searchQ);
    if (exact !== undefined) {
      addNs(exact.noNs, qtyAdd);
      return;
    }
    // Not an exact known NS: accept whatever Sales typed.
    addNs(searchQ, qtyAdd);
  }

  function removeNs(no: string): void {
    setDraft((p: string[]) => p.filter((x: string) => x !== no));
    setSearchMsg(null);
    setSalesBanner(null);
  }

  function resetDraft(): void {
    setDraft([]);
    setSelected({});
    setQtyInput({});
    setSearch("");
    setSearchMsg(null);
    setSalesBanner(null);
  }

  function toggleNs(no: string, on: boolean): void {
    setSelected((p: Record<string, boolean>) => ({ ...p, [no]: on }));
    setSalesBanner(null);
  }

  function defaultQty(n: NS): number {
    if (n.manual === true) return 0;
    const avail = sisaSpk(n) - inOpenReq(data, n.noNs);
    const d0 = sisaSiap(n) > 0 ? sisaSiap(n) : sisaSpk(n);
    return Math.max(0, Math.min(d0, avail));
  }

  function qtyOf(n: NS): string {
    const v = qtyInput[n.noNs];
    if (v === undefined) return n.manual === true ? "" : String(defaultQty(n));
    return v;
  }

  function qtyError(n: NS): string {
    const raw = qtyOf(n).trim();
    const q = Number(raw);
    const avail = sisaSpk(n) - inOpenReq(data, n.noNs);
    if (raw === "" || !Number.isFinite(q) || !Number.isInteger(q) || q <= 0) return "Qty harus lebih dari 0";
    if (n.manual === true) return "";
    if (q > avail) return "Maksimal " + fmt(avail) + " pcs (sisa SPK dikurangi pengajuan yang masih berjalan)";
    return "";
  }

  async function submitRequest(): Promise<void> {
    if (saving) return;
    if (selNs.length === 0) {
      setSalesBanner({ tone: "warning", text: draftNs.length === 0 ? "Cari dan tambahkan minimal 1 No NS terlebih dahulu." : "Centang minimal 1 No NS di Daftar NS untuk Pengajuan." });
      return;
    }
    const errs = selNs.filter((n: NS) => qtyError(n) !== "");
    if (errs.length > 0) {
      setSalesBanner({ tone: "warning", text: "Periksa Qty Request Kirim pada: " + errs.map((n: NS) => n.noNs).join(", ") + "." });
      return;
    }
    if (metode !== "Pick Up" && alamat.trim() === "") {
      setSalesBanner({ tone: "warning", text: "Isi Alamat Tujuan. Semua NS dalam pengajuan ini dikirim ke alamat yang sama." });
      return;
    }
    if (metode === "Ekspedisi" && ekspedisi.trim() === "") {
      setSalesBanner({ tone: "warning", text: "Isi Nama Ekspedisi yang mau dipakai terlebih dahulu." });
      return;
    }
    if (metode === "Lalamove" && subsidi === "") {
      setSalesBanner({ tone: "warning", text: "Pilih Subsidi atau Non-subsidi untuk pengiriman Lalamove." });
      return;
    }
    if (metode === "Lalamove" && subsidi === "Subsidi") {
      const nom = Number(nominalSubsidi.trim());
      if (nominalSubsidi.trim() === "" || !Number.isFinite(nom) || nom <= 0) {
        setSalesBanner({ tone: "warning", text: "Isi Nominal Subsidi (lebih dari 0) untuk Lalamove Subsidi." });
        return;
      }
    }
    const badParsial = selNs.filter((n: NS) => parsialOn[n.noNs] === true && !validSeq(parsialKe[n.noNs]));
    if (badParsial.length > 0) {
      setSalesBanner({ tone: "warning", text: "Isi angka Parsial ke- (bilangan bulat lebih dari 0) pada: " + badParsial.map((n: NS) => n.noNs).join(", ") + "." });
      return;
    }
    const res = await mutate({
      action: "create",
      lines: selNs.map((n: NS) => (parsialOn[n.noNs] === true ? { noNs: n.noNs, qty: Number(qtyOf(n)), parsialKe: Number(parsialKe[n.noNs]) } : { noNs: n.noNs, qty: Number(qtyOf(n)) })),
      metode,
      ekspedisi: metode === "Ekspedisi" ? ekspedisi.trim() : "",
      bayar: metode === "Ekspedisi" ? bayarEks : "-",
      alamat: metode === "Pick Up" ? "" : alamat.trim(),
      isUrgent: urgent,
      urgentNote: urgent ? urgentNote.trim() : "",
      subsidi: metode === "Lalamove" ? subsidi : "",
      nominalSubsidi: metode === "Lalamove" && subsidi === "Subsidi" ? Number(nominalSubsidi.trim()) : undefined,
    });
    if (!res.ok) {
      setSalesBanner({ tone: "warning", text: String(res.j?.error ?? "Request gagal disimpan. Coba lagi.") });
      return;
    }
    const noReq = String(res.j.noReq);
    setManualDraft([]);
    setDraft([]);
    setSelected({});
    setQtyInput({});
    setSearch("");
    setSearchMsg(null);
    setUrgent(false);
    setUrgentNote("");
    setAlamat("");
    setSubsidi("");
    setNominalSubsidi("");
    setParsialOn({});
    setParsialKe({});
    setSalesBanner({ tone: "success", text: noReq + " berhasil diajukan ke gudang (" + selNs.length + " No NS: " + selNs.map((n: NS) => n.noNs).join(", ") + ")" + (urgent ? " sebagai URGENT — Prioritas Hari Ini" : "") + ". Status: Menunggu Finance." });
  }

  function salesView(): ReactNode {
    const draftRows = draftNs.map((n: NS) => {
      const avail = sisaSpk(n) - inOpenReq(data, n.noNs);
      const open = inOpenReq(data, n.noNs);
      const manual = n.manual === true;
      const on = selected[n.noNs] === true && (manual || avail > 0);
      const err = on ? qtyError(n) : "";
      const q = Number(qtyOf(n));
      const overPack = on && err === "" && q > sisaSiap(n);
      return [
        <div style={cellBox}><span>{n.noNs}</span><span style={small}>{n.customer} · {n.produk}</span>{open > 0 ? <span style={small}>{fmt(open)} pcs masih di pengajuan berjalan</span> : null}</div>,
        on ? (
          <div style={cellBox}>
            <Input type="number" value={qtyOf(n)} onChange={(v: string) => { setQtyInput((p: Record<string, string>) => ({ ...p, [n.noNs]: v })); setSalesBanner(null); }} />
            <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", color: t.primary }}>
              <input type="checkbox" style={checkStyle} checked={parsialOn[n.noNs] === true} onChange={(e: ChangeEvent<HTMLInputElement>) => { const on2 = e.target.checked; setParsialOn((p: Record<string, boolean>) => ({ ...p, [n.noNs]: on2 })); setSalesBanner(null); }} />
              <span>Parsial</span>
            </label>
            {parsialOn[n.noNs] === true ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={small}>Parsial ke-</span>
                <input
                  type="number"
                  aria-label={"Parsial ke- untuk " + n.noNs}
                  value={parsialKe[n.noNs] === undefined ? "" : parsialKe[n.noNs]}
                  placeholder="1, 2, 3, ..."
                  onChange={(e: ChangeEvent<HTMLInputElement>) => { const v = e.target.value; setParsialKe((p: Record<string, string>) => ({ ...p, [n.noNs]: v })); setSalesBanner(null); }}
                  style={inputStyle}
                />
                {validSeq(parsialKe[n.noNs]) ? <Status tone="accent">{"Notice: Parsial ke-" + Number(parsialKe[n.noNs])}</Status> : <span style={{ ...small, color: t.warning }}>Isi angka parsial ke berapa (1, 2, 3, ...)</span>}
              </div>
            ) : null}
            {err !== "" ? <span style={{ ...small, color: t.warning }}>{err}</span> : null}
            {manual && err === "" ? <span style={small}>NS diinput manual · isi qty yang mau dikirim</span> : null}
            {overPack && !manual ? <span style={{ ...small, color: t.warning }}>Melebihi Sisa Siap Kirim ({fmt(sisaSiap(n))} pcs). Tetap bisa diajukan, tapi tetap bisa diajukan.</span> : null}
            {err === "" && !overPack && !manual ? <span style={small}>{q < n.qtySpk ? "Kirim parsial" : "Kirim penuh"} · Sisa SPK {fmt(sisaSpk(n))}</span> : null}
          </div>
        ) : (
          <span style={small}>Tidak bisa diajukan (tidak ada sisa qty)</span>
        ),
        <Button label="Hapus" variant="quiet" onClick={() => removeNs(n.noNs)} />,
      ];
    });

    const reqRows = priorityFirst(data.reqs.slice().reverse(), (r: Request) => r.isUrgent && !r.terkirim).map((r: Request) => [
      <div style={cellBox}><span>{r.noReq}</span><span style={small}>{r.waktu}</span>{urgentNode(r)}</div>,
      r.customer,
      r.sales,
      nsLines(r.lines),
      <div style={cellBox}><span>{metodeLabel(r.metode, r.ekspedisi)}</span>{r.metode === "Ekspedisi" ? <span style={small}>Bayar ongkir: {bayarLabel(r.bayar)}</span> : null}{subsidiLabel(r) !== "" ? <span style={small}>{subsidiLabel(r)}</span> : null}</div>,
      statusReq(r),
      deleteControl(r.noReq, "sales", setSalesBanner),
    ]);

    const methods: Metode[] = ["Driver Kantor", "Pick Up", "Ekspedisi", "Lalamove"];

    return (
      <>
        <Section heading="1. Sales — Request ke Gudang" caption="Masukkan No NS dan Qty, lalu klik Tambah NS. Ulangi untuk menambah NS lain dalam 1 pengajuan kirim (customer boleh berbeda, alamat tujuan sama). Isi alamat & metode pengiriman, lalu klik Ajukan Request ke Gudang.">
          <div style={rowFlex}>
            <div style={{ flex: "1 1 320px", maxWidth: 480 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={small}>No NS</span>
                <input
                  type="text"
                  aria-label="No NS"
                  value={search}
                  placeholder="Ketik No NS, contoh: NS152799"
                  onChange={(e: ChangeEvent<HTMLInputElement>) => { setSearch(e.target.value); setSearchMsg(null); }}
                  onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => { if (e.key === "Enter") { e.preventDefault(); addFromSearch(); } }}
                  style={inputStyle}
                />
              </div>
            </div>
            <div style={{ flex: "0 1 160px", minWidth: 120 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={small}>Qty</span>
                <input
                  type="number"
                  aria-label="Qty"
                  value={qtyAdd}
                  placeholder="Contoh: 500"
                  onChange={(e: ChangeEvent<HTMLInputElement>) => { setQtyAdd(e.target.value); setSearchMsg(null); }}
                  onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => { if (e.key === "Enter") { e.preventDefault(); addFromSearch(); } }}
                  style={inputStyle}
                />
              </div>
            </div>
            <Button label="Tambah NS" icon="plus" onClick={() => addFromSearch()} />
          </div>
          <span style={small}>No NS simulasi untuk dicoba: {data.ns.filter((n: NS) => n.manual !== true && !isSampleNsCode(n.noNs)).map((n: NS) => n.noNs).join(", ")}. No NS lain yang tidak ada di daftar juga bisa langsung diketik. Qty boleh dikosongkan: untuk NS simulasi otomatis terisi sisa yang siap, untuk NS manual diisi di daftar.</span>
          {suggestions.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", border: "1px solid " + theme.border.default, borderRadius: theme.radius.md, overflow: "hidden" }}>
              {suggestions.map((n: NS) => (
                <button
                  key={n.noNs}
                  type="button"
                  onClick={() => addNs(n.noNs, qtyAdd)}
                  style={{ display: "flex", flexWrap: "wrap", gap: 8, textAlign: "left", padding: "8px 12px", background: theme.bg.base, color: t.primary, border: "none", borderBottom: "1px solid " + theme.border.subtle, cursor: "pointer", fontFamily: theme.font.family, fontSize: theme.font.body2.fontSize }}
                >
                  <strong>{n.noNs}</strong>
                  <span style={{ color: t.secondary }}>{n.customer} · {n.produk}</span>
                  <span style={{ color: t.secondary }}>Sisa Siap Kirim {fmt(sisaSiap(n))}</span>
                </button>
              ))}
            </div>
          ) : null}
          {searchMsg !== null ? (
            <span style={{ ...small, color: searchMsg.tone === "warning" ? t.warning : t.success }}>{searchMsg.text}</span>
          ) : null}
          {draftNs.length > 0 ? null : (
            <Text><span style={small}>Belum ada NS di daftar. Input No NS di atas lalu klik hasil pencarian atau tekan Enter. Ulangi untuk menambah NS lain.</span></Text>
          )}
        </Section>

        {draftNs.length > 0 ? (
          <Section heading="Daftar NS untuk Pengajuan" caption="Qty tiap NS masih bisa diubah di sini (boleh kirim parsial)." actions={<Button label="Kosongkan Daftar" variant="quiet" onClick={() => resetDraft()} />}>
            <Table
              columns={["No NS · Customer · Produk", "Qty", ""]}
              rows={draftRows}
              align={["start", "start", "start"]}
            />
          </Section>
        ) : null}

        <Section heading="Alamat & Metode Pengiriman" caption="1 alamat tujuan untuk semua NS dalam pengajuan ini. Pilih metode pengiriman dengan tombol: Driver Kantor, Pick Up, atau Ekspedisi.">
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {methods.map((m: Metode) => (
              <Button key={m} label={m} variant={metode === m ? "primary" : "quiet"} onClick={() => { setMetode(m); setSalesBanner(null); }} />
            ))}
          </div>
          <Text><span style={small}>Metode dipilih: <strong>{metode}</strong>{metode === "Pick Up" ? " — barang diambil sendiri oleh customer di kantor/gudang." : ""}</span></Text>
          <div style={rowFlex}>
            {metode === "Ekspedisi" ? (
              <div style={fieldBox}><Input label="Nama Ekspedisi yang Dipakai" value={ekspedisi} onChange={(v: string) => setEkspedisi(v)} placeholder="mis. JNE, J&T, SiCepat" /></div>
            ) : null}
            {metode !== "Pick Up" ? (
              <div style={fieldBox}><Input label="Alamat Tujuan (sama untuk semua NS)" value={alamat} onChange={(v: string) => setAlamat(v)} placeholder="Alamat lengkap tujuan" /></div>
            ) : null}
          </div>
          {metode === "Ekspedisi" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={small}>Metode Pembayaran Ongkir</span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <Button label="COD" variant={bayarEks === "COD" ? "primary" : "quiet"} onClick={() => setBayarEks("COD")} />
                <Button label="TF" variant={bayarEks === "TF" ? "primary" : "quiet"} onClick={() => setBayarEks("TF")} />
              </div>
            </div>
          ) : null}
          {metode === "Lalamove" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={small}>Lalamove: pilih Subsidi atau Non-subsidi</span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <Button label="Subsidi" variant={subsidi === "Subsidi" ? "primary" : "quiet"} onClick={() => { setSubsidi("Subsidi"); setSalesBanner(null); }} />
                <Button label="Non-subsidi" variant={subsidi === "Non-subsidi" ? "primary" : "quiet"} onClick={() => { setSubsidi("Non-subsidi"); setSalesBanner(null); }} />
              </div>
              {subsidi === "Subsidi" ? (
                <div style={{ maxWidth: 320 }}>
                  <Input type="number" label="Nominal Subsidi (Rp) — wajib" value={nominalSubsidi} onChange={(v: string) => { setNominalSubsidi(v); setSalesBanner(null); }} placeholder="Contoh: 15000" />
                </div>
              ) : null}
              {subsidi === "Non-subsidi" ? <span style={small}>Non-subsidi: tidak perlu nominal subsidi.</span> : null}
            </div>
          ) : null}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", color: t.primary }}>
              <input type="checkbox" style={checkStyle} checked={urgent} onChange={(e: ChangeEvent<HTMLInputElement>) => { setUrgent(e.target.checked); setSalesBanner(null); }} />
              <span>Urgent — Prioritas Kirim Hari Ini</span>
            </label>
            {urgent ? (
              <>
                <div style={{ maxWidth: 420 }}>
                  <Input label="Target Jam Kirim / Catatan Urgent" value={urgentNote} onChange={(v: string) => setUrgentNote(v)} placeholder="Contoh: Sebelum 16:00 WIB" />
                </div>
              </>
            ) : null}
          </div>
          <div>
            <Button label="Ajukan Request ke Gudang" variant="primary" icon="plus" onClick={() => submitRequest()} />
          </div>
          {banner(salesBanner)}
        </Section>

        <Section heading="Daftar Pengajuan Sales" caption="Alur status: Menunggu Finance → Menunggu Kirim (List Kirim Admin Out) → Terkirim (setelah Admin Out klik Tandai Terkirim). Pengajuan URGENT yang masih berjalan tampil paling atas. Request yang salah diajukan bisa dihapus lewat tombol Hapus.">
          <Table columns={["No Request", "Customer", "Sales", "No NS · Customer · Produk · Qty Request", "Metode Kirim", "Status", "Hapus"]} rows={reqRows} />
        </Section>
      </>
    );
  }

  // ---------- FINANCE ----------
  async function approve(noReq: string): Promise<void> {
    if (saving) return;
    const sj = (finSjInput[noReq] === undefined ? "" : finSjInput[noReq]).trim();
    if (sj === "") {
      setFinSjError((p: Record<string, string>) => ({ ...p, [noReq]: "Nomor SJ wajib diisi sebelum Ceklis Approve." }));
      setFinBanner({ tone: "warning", text: "Nomor SJ untuk " + noReq + " belum diisi. Masukkan Nomor SJ dulu, lalu klik Ceklis Approve." });
      return;
    }
    const dup = data.reqs.find((r: Request) => r.financeOk && r.noSj !== "" && r.noSj.toUpperCase() === sj.toUpperCase());
    if (dup !== undefined) {
      setFinSjError((p: Record<string, string>) => ({ ...p, [noReq]: "Nomor SJ " + sj + " sudah dipakai oleh " + dup.noReq + "." }));
      setFinBanner({ tone: "warning", text: "Nomor SJ " + sj + " sudah dipakai oleh " + dup.noReq + ". Gunakan nomor SJ lain." });
      return;
    }
    const res = await mutate({ action: "approve", noReq, noSj: sj });
    if (!res.ok) {
      const msg = String(res.j?.error ?? "Approve gagal disimpan. Coba lagi.");
      setFinSjError((p: Record<string, string>) => ({ ...p, [noReq]: msg }));
      setFinBanner({ tone: "warning", text: msg });
      return;
    }
    const waktu = nowLabel();
    setFinSjInput((p: Record<string, string>) => ({ ...p, [noReq]: "" }));
    setFinSjError((p: Record<string, string>) => ({ ...p, [noReq]: "" }));
    setFinBanner({ tone: "success", text: noReq + " di-approve oleh Finance (" + waktu + ") dengan Nomor SJ " + sj + ". Nomor SJ ini diteruskan ke List Kirim Admin Out; status request berubah menjadi Finance Approve dan Admin Out bisa menandai terkirim." });
  }

  function financeView(): ReactNode {
    const pending = data.reqs.filter((r: Request) => !r.financeOk && !r.terkirim);
    const base = finFilter === "menunggu" ? pending : data.reqs.slice().reverse();
    const list = priorityFirst(base, (r: Request) => r.isUrgent && !r.financeOk && !r.terkirim);
    const rows = list.map((r: Request) => [
      <div style={cellBox}><span>{r.noReq}</span><span style={small}>{r.waktu}</span>{urgentNode(r)}</div>,
      <div style={cellBox}><span>{r.customer}</span><span style={small}>Sales: {r.sales}</span></div>,
      nsLines(r.lines),
      <div style={cellBox}><span>{metodeLabel(r.metode, r.ekspedisi)}</span>{r.metode === "Ekspedisi" ? <span style={small}>Bayar ongkir: {bayarLabel(r.bayar)}</span> : null}{subsidiLabel(r) !== "" ? <span style={small}>{subsidiLabel(r)}</span> : null}</div>,
      <div style={cellBox}><span>{r.alamat !== "" ? r.alamat : "Diambil di kantor/gudang"}</span></div>,
      r.financeOk ? (
        <div style={cellBox}><Status tone="success">Approved</Status><span style={small}>{r.financePic} · {r.financeAt}</span></div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 200 }}>
          <input
            type="text"
            aria-label={"Nomor SJ untuk " + r.noReq}
            value={finSjInput[r.noReq] === undefined ? "" : finSjInput[r.noReq]}
            placeholder="Input Nomor SJ..."
            onChange={(e: ChangeEvent<HTMLInputElement>) => { const v = e.target.value; setFinSjInput((p: Record<string, string>) => ({ ...p, [r.noReq]: v })); setFinSjError((p: Record<string, string>) => ({ ...p, [r.noReq]: "" })); setFinBanner(null); }}
            onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => { if (e.key === "Enter") { e.preventDefault(); approve(r.noReq); } }}
            style={{ ...inputStyle, border: "1px solid " + ((finSjError[r.noReq] ?? "") !== "" ? t.danger : theme.border.default) }}
          />
          <Button label="Ceklis Approve" variant="primary" onClick={() => approve(r.noReq)} />
          {(finSjError[r.noReq] ?? "") !== "" ? <span style={{ ...small, color: t.danger }}>{finSjError[r.noReq]}</span> : <span style={small}>Isi Nomor SJ dulu, lalu klik Ceklis Approve</span>}
        </div>
      ),
      r.financeOk ? (
        <div style={cellBox}><Status tone="accent">{"Nomor SJ: " + r.noSj}</Status><span style={small}>dari Finance</span></div>
      ) : (
        <span style={small}>Belum ada SJ</span>
      ),
      statusReq(r),
      deleteControl(r.noReq, "finance", setFinBanner),
    ]);
    return (
      <Section
        heading="2. Finance — Approval"
        caption="Finance memasukkan Nomor SJ secara manual, lalu klik Ceklis Approve. Tanpa Nomor SJ, request tidak bisa di-approve. Setelah di-approve, Nomor SJ yang dimasukkan langsung tampil di kolom Nomor SJ dan diteruskan ke Admin Out. Request dari Sales masuk ke Finance dulu dan langsung tampil di List Kirim Admin Out dengan status Belum Finance Approve; setelah di-approve, statusnya menjadi Finance Approve. Pengajuan URGENT yang menunggu approval tampil paling atas."
        actions={<Segmented<"menunggu" | "semua"> value={finFilter} onChange={(v: "menunggu" | "semua") => setFinFilter(v)} options={[{ value: "menunggu", label: "Menunggu Approve", count: pending.length }, { value: "semua", label: "Semua", count: data.reqs.length }]} />}
      >
        {banner(finBanner)}
        {list.length > 0 ? (
          <Table columns={["No Request", "Customer", "No NS · Customer · Produk · Qty Request", "Metode Kirim", "Alamat Tujuan", "Finance — Nomor SJ & Approve", "Nomor SJ", "Status", "Hapus"]} rows={rows} />
        ) : (
          <Text><span style={small}>Tidak ada pengajuan yang menunggu approval Finance. Pilih "Semua" untuk melihat riwayat pengajuan.</span></Text>
        )}
      </Section>
    );
  }

  async function deleteRequest(noReq: string, setBanner: (b: Banner | null) => void): Promise<void> {
    if (deleting !== null) return;
    setDeleting(noReq);
    const res = await mutate({ action: "delete", requestId: noReq, noReq });
    setDeleting(null);
    setDeleteAsk(null);
    if (!res.ok) {
      setBanner({ tone: "warning", text: String(res.j?.error ?? "Gagal menghapus " + noReq + ". Coba lagi.") });
      return;
    }
    setBanner({ tone: "success", text: noReq + " berhasil dihapus." });
  }

  function deleteControl(noReq: string, scope: string, setBanner: (b: Banner | null) => void): ReactNode {
    const key = scope + ":" + noReq;
    if (deleting === noReq) {
      return <span style={small}>Menghapus...</span>;
    }
    if (deleteAsk === key) {
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 110, width: 110 }}>
          <span style={{ ...small, whiteSpace: "nowrap" }}>Hapus {noReq}?</span>
          <Button label="Ya, Hapus" variant="primary" disabled={deleting !== null} onClick={() => deleteRequest(noReq, setBanner)} />
          <Button label="Batal" variant="quiet" onClick={() => setDeleteAsk(null)} />
        </div>
      );
    }
    return <Button label="Hapus" variant="quiet" disabled={deleting !== null} onClick={() => setDeleteAsk(key)} />;
  }

  // ---------- ADMIN OUT ----------
  async function markShipped(noReq: string): Promise<void> {
    if (saving) return;
    const res = await mutate({ action: "ship", noReq });
    if (!res.ok) {
      setAdminBanner({ tone: "warning", text: String(res.j?.error ?? "Gagal menandai Terkirim. Coba lagi.") });
      return;
    }
    const r = (res.j.requests as Request[]).find((x: Request) => x.noReq === noReq);
    if (r === undefined) return;
    const waktu = r.waktuKirim;
    setAdminBanner({ tone: "success", text: noReq + " ditandai Terkirim dengan nomor SJ " + r.noSj + " (SJ dari Finance) pada " + waktu + ". Keluar dari List Kirim dan masuk ke Riwayat Terkirim." });
  }

  function adminView(): ReactNode {
    // Oldest request first (requests are stored in the order they were submitted); urgent does not change the order.
    // All requests not yet shipped appear, including those not yet approved by Finance.
    const allOpen = data.reqs.filter((r: Request) => !r.terkirim);
    const adminQ = adminSearch.trim().toUpperCase();
    const open = adminQ === "" ? allOpen : allOpen.filter((r: Request) => r.lines.some((l: ReqLine) => l.noNs.toUpperCase().includes(adminQ)));
    const shipped = data.reqs.filter((r: Request) => r.terkirim).slice().reverse();
    const rows = open.map((r: Request) => {
      return [
        <div style={cellBox}><span>{r.noReq}</span><span style={small}>Diajukan: {r.waktu}</span>{r.financeOk ? <span style={small}>Finance approve: {r.financeAt}</span> : null}{urgentNode(r)}</div>,
        <div style={cellBox}><span>{r.customer}</span><span style={small}>Sales: {r.sales}</span></div>,
        nsLines(r.lines),
        <div style={cellBox}><span>{metodeLabel(r.metode, r.ekspedisi)}</span>{r.metode === "Ekspedisi" ? <span style={small}>Bayar ongkir: {bayarLabel(r.bayar)}</span> : null}{subsidiLabel(r) !== "" ? <span style={small}>{subsidiLabel(r)}</span> : null}</div>,
        <div style={cellBox}>{r.penerima !== "" ? <span>{r.penerima}</span> : null}{r.alamat !== "" ? <span style={r.penerima !== "" ? small : undefined}>{r.alamat}</span> : <span style={small}>Diambil di kantor/gudang</span>}{r.kontak !== "" ? <span style={small}>{r.kontak}</span> : null}</div>,
        r.financeOk ? <div style={cellBox}><Status tone="success">Finance Approve</Status></div> : <div style={cellBox}><Status tone="warning">Belum Finance Approve</Status></div>,
        r.financeOk ? <div style={cellBox}><strong>{r.noSj}</strong><span style={small}>dari Finance</span></div> : <span style={small}>Belum ada SJ</span>,
        r.financeOk ? (
          <Button label="Tandai Terkirim" variant="primary" onClick={() => markShipped(r.noReq)} />
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 160 }}>
            <Button label="Tandai Terkirim" variant="quiet" disabled onClick={() => undefined} />
            <span style={small}>Menunggu approval Finance</span>
          </div>
        ),
        deleteControl(r.noReq, "admin", setAdminBanner),
      ];
    });
    const histRows = shipped.map((r: Request) => [
      <strong>{r.noSj}</strong>,
      <div style={cellBox}><span>{r.noReq}</span>{urgentNode(r)}</div>,
      r.waktuKirim,
      <div style={cellBox}><span>{r.customer}</span><span style={small}>Sales: {r.sales}</span></div>,
      nsLines(r.lines),
      <div style={cellBox}><span>{metodeLabel(r.metode, r.ekspedisi)}</span>{subsidiLabel(r) !== "" ? <span style={small}>{subsidiLabel(r)}</span> : null}</div>,
      deleteControl(r.noReq, "hist", setAdminBanner),
    ]);
    return (
      <>
        <Section heading="3. Admin Out — List Kirim" caption="Semua request kirim dari Sales yang belum terkirim tampil di list ini, dengan status 'Finance Approve' atau 'Belum Finance Approve', diurutkan dari yang paling awal masuk. Admin Out hanya bisa memproses (Tandai Terkirim) request berstatus Finance Approve; request berstatus Belum Finance Approve menunggu approval Finance dan tombolnya nonaktif. Gunakan Cari No NS untuk menemukan request. Nomor SJ diambil langsung dari SJ yang dibuat Finance saat approve. Setelah barang keluar/terkirim, Admin Out klik Tandai Terkirim; baru setelah itu request hilang dari list ini dan masuk Riwayat Terkirim dengan nomor SJ tersebut.">
          {banner(adminBanner)}
          <div style={rowFlex}>
            <div style={{ flex: "1 1 320px", maxWidth: 420 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={small}>Cari No NS</span>
                <input
                  type="text"
                  aria-label="Cari No NS di List Kirim"
                  value={adminSearch}
                  placeholder="Ketik No NS, contoh: 152798 atau NS152798"
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setAdminSearch(e.target.value)}
                  style={inputStyle}
                />
              </div>
            </div>
            {adminSearch !== "" ? <Button label="Hapus Pencarian" variant="quiet" onClick={() => setAdminSearch("")} /> : null}
          </div>
          <span style={small}>Urutan list: request yang paling awal masuk tampil paling atas.{adminQ !== "" ? " Menampilkan " + open.length + " dari " + allOpen.length + " request yang memuat NS \"" + adminSearch.trim() + "\"." : ""}</span>
          {open.length > 0 ? (
            <Table columns={["No Request", "Customer", "No NS · Produk · Qty Kirim", "Metode Kirim", "Alamat Tujuan", "Status Finance", "Nomor SJ (dari Finance)", "Aksi", "Hapus"]} rows={rows} />
          ) : adminQ !== "" && allOpen.length > 0 ? (
            <Text><span style={small}>Tidak ada request di List Kirim yang memuat NS "{adminSearch.trim()}".</span></Text>
          ) : (
            <Text><span style={small}>List Kirim kosong. Request baru dari Sales akan muncul di sini.</span></Text>
          )}
        </Section>
        {shipped.length > 0 ? (
          <Section heading="Riwayat Terkirim" caption="Request yang sudah ditandai Terkirim oleh Admin Out, dengan nomor SJ dari Finance.">
            <Table columns={["Nomor SJ", "No Request", "Waktu Terkirim", "Customer", "No NS · Produk · Qty Kirim", "Metode Kirim", "Hapus"]} rows={histRows} />
          </Section>
        ) : null}
      </>
    );
  }

  const adminCount = data.reqs.filter((r: Request) => !r.terkirim).length;
  const pendingFin = data.reqs.filter((r: Request) => !r.financeOk && !r.terkirim).length;

  return (
    <Page
      width="wide"
      title="Prototipe Sistem Request Pengiriman — Printhink"
      summary="Prototipe simulasi interaktif (Data simulasi, bukan data asli). Sales mengajukan request kirim dengan input No NS dan Qty (termasuk NS yang tidak ada di daftar simulasi), beberapa NS dalam 1 pengajuan dengan 1 alamat yang sama. Request masuk ke Finance dulu, lalu muncul di List Kirim Admin Out dengan status Finance Approve atau Belum Finance Approve. Finance memasukkan Nomor SJ secara manual saat ceklis Approve. Admin Out memakai nomor SJ tersebut dan klik Tandai Terkirim setelah barang keluar; setelah itu request hilang dari list dan masuk Riwayat Terkirim."
    >
      <Section>
        <Segmented<View>
          value={view}
          onChange={(v: View) => setView(v)}
          options={[
            { value: "sales", label: "1. Sales — Request ke Gudang" },
            { value: "finance", label: "2. Finance — Approval", count: pendingFin },
            { value: "admin", label: "3. Admin Out — List Kirim", count: adminCount },
          ]}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 8 }} data-testid="sync-status">
          <span style={{ width: 8, height: 8, borderRadius: 999, display: "inline-block", background: syncStatus === "ok" ? "#1a7f37" : syncStatus === "error" ? "#cf222e" : "#9a6700" }} />
          <span style={small}>
            {syncStatus === "loading" ? "Menghubungkan ke server..." : syncStatus === "error" ? "Live Sync terputus · mencoba lagi otomatis" : "Live Sync aktif" + (lastSync !== "" ? " · Terakhir update " + lastSync + " WIB" : "")}
            {saving ? " · Menyimpan..." : ""}
          </span>
        </div>
        <Text>
          <span style={small}>
            Alur: Sales request kirim (input No NS, Qty, alamat, pilih metode pengiriman) → request masuk ke Finance → request muncul di List Kirim Admin Out dengan status Belum Finance Approve → Finance memasukkan Nomor SJ lalu ceklis Approve, status menjadi Finance Approve → Admin Out melihat nomor SJ tersebut di list → setelah barang keluar/terkirim, Admin Out klik Tandai Terkirim → request hilang dari List Kirim dan masuk Riwayat Terkirim. Selama belum ditandai Terkirim, request tetap di list. Data tersimpan di server bersama: perubahan dari pengguna atau perangkat lain otomatis muncul dalam beberapa detik tanpa perlu memuat ulang.
          </span>
        </Text>
      </Section>
      {view === "sales" ? salesView() : null}
      {view === "finance" ? financeView() : null}
      {view === "admin" ? adminView() : null}
    </Page>
  );
}
