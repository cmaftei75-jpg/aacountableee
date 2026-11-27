import LedgerNotice from "./LedgerNotice.jsx";
import { t, getLang, setLang, localeTag, LANGS, LANG_NAMES } from "./i18n.js";
import { CountMoney } from "./count.jsx";
import { recordInsight } from "./ledger-insights.js";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Home, Landmark, HandCoins, ReceiptText, Scale, Menu, Plus, ChevronDown, ChevronRight, ArrowUpRight, ArrowDownLeft, Check, CheckCheck, Lightbulb, Sparkles, Info, X, Search, Camera, FolderOpen, Image, FileText, Mail, PenLine, CalendarClock, RotateCcw, ArrowLeft, Upload, Download, ShieldCheck, Link, Settings, Building2, Car, Tags, ChevronLeft, Lock, ArrowRight, Wallet, ArrowUp, MoreHorizontal, CheckCircle2, CircleHelp, Copy, Printer, ExternalLink, CloudOff, Cloud, Archive } from "https://esm.sh/lucide-react@0.468.0?external=react";
import { motion, AnimatePresence } from "https://esm.sh/framer-motion@11.15.0?external=react,react-dom";
import { Modal, Field, Accordion, Tip, Empty, PdfView, SwipeRow } from "./ui.jsx";
import Review from "./Review.jsx";
import Coach from "./Coach.jsx";
import AISettings from "./AISettings.jsx";
import { coachFacts } from "./coach-context.js";
import BankReview from "./BankReview.jsx";
import BankDelete from "./BankDelete.jsx";
import { BankView, BankPayment } from "./BankView.jsx";
import { paymentName, matchesPayment, deleteBankRows } from "./bank-actions.js";
import { bankKey } from "./bank-import.js";
import { printInvoice } from "./reports.js";
import { invoiceForSave } from "./document-review.js";
import { autoMatchInsurancePayment } from "./invoice-match.js";
import { YEAR, money, cents, amounts, totals, normalizeExpenseSign, settleExpense, incomeTax, taxReserve, blank, categories, quarter, inYear, csv, download, parseCSV, today } from "./engine.js";
import { get, put, makePdfPreview, extract, extractBankPDF, invoiceCoverDate } from "./storage.js";
import { generateSyncCode, formatSyncCode, normalizeSyncCode, createVault, getVault, uploadCloudSnapshot, loadCloudSnapshot, exportZip, restoreZip, getStoredSyncCode, getStoredSyncMeta } from "./backup-sync.js";
const tabs = [["home", "Home", Home], ["bank", "Bank", Landmark], ["revenues", "Revenues", HandCoins], ["expenses", "Expenses", ReceiptText], ["taxes", "Taxes", Scale]];
const suggestions = [["taxNumber", "Make sure you’re registered with the Finanzamt", "Keep your Steuernummer ready for every invoice."], ["cashBasis", "Let’s check your VAT setup", "Confirm Istversteuerung with your Finanzamt."], ["vatId", "Working across borders?", "Check whether you need a European VAT ID."], ["reminder", "Stay ahead of your next deadline", "Your quarterly VAT overview, in one place."]];
async function correctVSInvoiceDates(records) {
  return Promise.all(records.map(async (record) => {
    if (!/^VS-\d{2}-/i.test(record.fileName || "") || !record.fileId) return record;
    try {
      const file = await get("files", record.fileId);
      const invoiceDate = await invoiceCoverDate(file);
      return invoiceDate && invoiceDate !== record.date ? { ...record, date: invoiceDate } : record;
    } catch (e) {
      return record;
    }
  }));
}
function groupInsuranceBundle(records, fileName) {
  const fileNumber = String(fileName).match(/\b[A-Z]{2,5}-\d{2}-\d+\b/i)?.[0] || "";
  const insuranceRows = records.every((r) => r.taxTreatment === "insurance" || r.documentType === "insuranceInvoice") || /^VS-\d{2}-\d+/i.test(String(fileName).split("/").pop()) && records.every((r) => ["expense", "revenue"].includes(r.kind));
  if (records.length < 2 || !insuranceRows) return records;
  const candidate = fileNumber && records.find((r) => String(r.number || "").toLowerCase() === fileNumber.toLowerCase());
  const others = records.filter((r) => r !== candidate);
  const otherTotal = others.reduce((n, r) => n + (Number(r.gross) || 0), 0);
  const cover = candidate && Math.abs((Number(candidate.gross) || 0) - otherTotal) <= 1 ? candidate : null;
  const gross = cover ? Number(cover.gross) || otherTotal : records.reduce((n, r) => n + (Number(r.gross) || 0), 0);
  const components = records.filter((r) => r !== cover);
  const description = components.map((r) => [r.number ? "#" + r.number : "", r.description || r.name, money(r.gross)].filter(Boolean).join(" · ")).filter(Boolean).join("\n");
  const paid = records.length > 0 && records.every((r) => r.status === "paid" && r.paymentDate) && new Set(records.map((r) => r.paymentDate)).size === 1;
  const base = cover || records[0];
  const ergoInvoice = /^VS-\d{2}-/i.test(String(fileName).split("/").pop()) || /ERGO/i.test(records.map((r) => [r.name, r.description, r.notes].filter(Boolean).join(" ")).join(" "));
  return [{ ...base, name: ergoInvoice ? "ERGO Versicherung AG" : base.name, kind: "expense", documentType: "insuranceInvoice", number: fileNumber || base.number || "", gross, items: [], description: description || base.description || "", vatRate: 0, taxTreatment: "insurance", category: "Business Insurances", status: paid ? "paid" : "unpaid", paymentDate: paid ? records[0].paymentDate : "", routingNotice: "", confidence: Math.min(...records.map((r) => Number(r.confidence) || 60)) }];
}
function App() {
  const [lang, setLangState] = useState(getLang());
  const [insight, setInsight] = useState(null);
  const [tab, setTab] = useState("home"), [records, setRecords] = useState([]), [transactions, setTransactions] = useState([]), [profile, setProfile] = useState({ company: "", taxNumber: "", vatId: "", address: "", language: "DE", ist: true, checked: [] }), [ready, setReady] = useState(false), [storageError, setStorageError] = useState(""), [overlay, setOverlay] = useState(null), [fab, setFab] = useState(false), [subFab, setSubFab] = useState(false), [review, setReview] = useState(null), [queue, setQueue] = useState([]), [preview, setPreview] = useState(null), [busy, setBusy] = useState(""), [scanDocument, setScanDocument] = useState(null), [toast, setToast] = useState(""), [search, setSearch] = useState(""), [qFilter, setQFilter] = useState(0), [year, setYear] = useState(YEAR), [profitView, setProfitView] = useState("net"), [showCompliance, setShowCompliance] = useState(true), [exportQ, setExportQ] = useState(1), [fileReview, setFileReview] = useState(null), [bankReview, setBankReview] = useState(null), [selectedPayment, setSelectedPayment] = useState(null), [bankDeleting, setBankDeleting] = useState(false), [bankQueue, setBankQueue] = useState([]), [balances, setBalances] = useState([]), [uploadKind, setUploadKind] = useState("expense"), [accountFilter, setAccountFilter] = useState("All bank accounts"), [settingsDraft, setSettingsDraft] = useState(null), [backupCode, setBackupCode] = useState(""), [backupInput, setBackupInput] = useState(""), [backupBusy, setBackupBusy] = useState(false), [backupProgress, setBackupProgress] = useState(0), [backupProgressText, setBackupProgressText] = useState(""), [backupStatus, setBackupStatus] = useState(""), [backupMeta, setBackupMeta] = useState(null), [backupOwner, setBackupOwner] = useState(false);
  const fileInput = useRef(), bankInput = useRef(), zipInput = useRef(), backupRunning = useRef(false), backupAgain = useRef(false), backupSnapshotRef = useRef(null);
  const cash = profitView !== "net", reserve = profitView === "reserve";
  const summary = totals(records, year), previous = totals(records, year - 1);
  const estimate = year === 2026 ? incomeTax(summary.cashProfit) : 0;
  const balance = transactions.reduce((s, t2) => s + t2.amount, 0);
  const unclassified = transactions.filter((t2) => !t2.classification).length;
  backupSnapshotRef.current = { records, transactions, profile, balances, uiState: { lang, year, profitView, exportQ, showCompliance, accountFilter } };
  useEffect(() => {
    get("state", "ledger").then(async (data) => {
      const saved = data || {};
      const loadedProfile = { ...profile, ...saved.profile };
      if (data) {
        const sourceRecords = data.records || [];
        let loadedRecords = sourceRecords.map((x) => {
          const settled = settleExpense(normalizeExpenseSign(x));
          return /^VS-\d{2}-/i.test(x.fileName || "") ? { ...settled, paymentDate: x.paymentDate } : settled;
        });
        loadedRecords = await correctVSInvoiceDates(loadedRecords);
        setRecords(loadedRecords.map((x) => {
          if (x.kind !== "expense" || x.taxTreatment !== "insurance") return x;
          const matched = autoMatchInsurancePayment(x, loadedRecords);
          return { ...matched, paymentDate: x.paymentDate };
        }));
        setTransactions(data.transactions || []);
        setBalances(data.balances || []);
        setProfile(loadedProfile);
      }
      setReady(true);
    }).catch(() => {
      setStorageError("Browser storage is unavailable. Records cannot be saved safely.");
    });
  }, []);
  useEffect(() => {
    if (ready) put("state", "ledger", { records, transactions, profile, balances }).catch(() => setStorageError("Your changes could not be saved. Please reload and try again."));
  }, [records, transactions, profile, balances, ready]);
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    Promise.all([getStoredSyncCode(), getStoredSyncMeta()]).then(([code, meta]) => {
      if (!alive || !code) return;
      setBackupCode(code);
      setBackupInput(formatSyncCode(code));
      setBackupMeta(meta || null);
      setBackupOwner(!!meta?.owner);
    }).catch((e) => {
      if (alive) setBackupStatus("Could not read sync settings: " + e.message);
    });
    return () => {
      alive = false;
    };
  }, [ready]);
  useEffect(() => {
    if (!ready || !backupCode) return;
    const timer = setTimeout(() => syncFromThisDevice(false), 1800);
    return () => clearTimeout(timer);
  }, [ready, backupCode, records, transactions, profile, balances, lang, year, profitView, exportQ, showCompliance, accountFilter]);
  useEffect(() => {
    if (!ready || !backupCode || !backupOwner) return;
    const checkRemote = async () => {
      if (backupRunning.current) return;
      try {
        const [remote, meta] = await Promise.all([getVault(backupCode), getStoredSyncMeta()]);
        const bytes = new TextEncoder().encode(JSON.stringify(backupSnapshotRef.current));
        const stateHash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (b) => b.toString(16).padStart(2, "0")).join("");
        if (!meta || remote.revision > meta.revision || stateHash !== meta.stateHash) await syncFromThisDevice(false);
      } catch (e) {
        if (e.status !== 404) setBackupStatus(e.message || "Could not check cloud updates.");
      }
    };
    const resume = () => {
      if (navigator.onLine) syncFromThisDevice(false);
    };
    const timer = setInterval(checkRemote, 2e4);
    window.addEventListener("focus", checkRemote);
    window.addEventListener("online", resume);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", checkRemote);
      window.removeEventListener("online", resume);
    };
  }, [ready, backupCode, backupOwner]);
  useEffect(() => {
    if (!toast) return;
    const t2 = setTimeout(() => setToast(""), 4e3);
    return () => clearTimeout(t2);
  }, [toast]);
  useEffect(() => {
    const f = (e) => {
      if (e.key === "Escape") {
        setOverlay(null);
        setFab(false);
        setPreview(null);
        setSelectedPayment(null);
      }
    };
    document.addEventListener("keydown", f);
    document.body.style.overflow = overlay || review || preview || fab || fileReview || bankReview || busy || selectedPayment || bankDeleting ? "hidden" : "";
    return () => document.removeEventListener("keydown", f);
  }, [overlay, review, preview, fab, fileReview, bankReview, busy, selectedPayment, bankDeleting]);
  useEffect(() => {
    if (!bankReview && !busy && bankQueue.length) {
      const [next, ...rest] = bankQueue;
      setBankQueue(rest);
      bankPdfImport(next);
    }
  }, [bankQueue, bankReview, busy]);
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {
    });
  }, []);
  function chooseLang(l) {
    setLang(l);
    setLangState(l);
  }
  function notify(msg) {
    setToast(msg);
  }
  function changeTab(id) {
    setTab(id);
    setFab(false);
    setSubFab(false);
    setSearch("");
    setQFilter(0);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function start(kind = "expense", extra = {}) {
    setReview({ ...blank(kind), ...extra });
    setFab(false);
    setOverlay(null);
  }
  function pick(kind = "expense", camera = false) {
    setUploadKind(kind);
    fileInput.current.accept = camera ? "image/*" : "application/pdf,image/*";
    if (camera) fileInput.current.setAttribute("capture", "environment");
    else fileInput.current.removeAttribute("capture");
    fileInput.current.click();
    setFab(false);
  }
  async function parseFiles(files, forcedKind) {
    setBusy("Preparing your document…");
    const extracted = [];
    let failures = [];
    for (const file of files) {
      const scanUrl = URL.createObjectURL(file);
      setScanDocument({ url: scanUrl, type: file.type, name: file.name });
      try {
        if (file.size > 20 * 1024 * 1024) throw new Error("Maximum document size is 20 MB.");
        const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()))).map((x) => x.toString(16).padStart(2, "0")).join("");
        const seen = records.find((r) => r.fileHash === hash);
        if (seen) {
          failures.push(file.name + ": already imported (" + (seen.name || "fără nume") + ", " + money(seen.gross) + ", " + (seen.date || "fără dată") + ", " + seen.kind + "). Șterge-l din listă și reimportă.");
          continue;
        }
        let result = await extract(file, setBusy);
        if (!result.length) {
          result = [{ kind: forcedKind || "expense", name: "", date: "", paymentDate: "", gross: 0, confidence: 1, extractionNotice: "Nu am putut extrage sigur datele. Completează câmpurile după documentul original; nimic nu a fost salvat automat." }];
          if (/insuranceInvoice/i.test(file.name)) Object.assign(result[0], { kind: "expense", taxTreatment: "insurance", vatRate: 0, category: "Business Insurances" });
        }
        if (/^VS-\d{2}-/i.test(file.name)) {
          const invoiceDate = await invoiceCoverDate(file);
          if (invoiceDate) result = result.map((x) => ({ ...x, date: invoiceDate }));
        }
        result = groupInsuranceBundle(result, file.name);
        const fileId = crypto.randomUUID();
        await put("files", fileId, file);
        if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
          try {
            const preview2 = await makePdfPreview(file);
            if (preview2) await put("files", "preview:" + fileId, preview2);
          } catch {
          }
        }
        for (const raw of result) {
          const kind = raw.kind === "clearing" ? "clearing" : ["expense", "revenue"].includes(forcedKind) ? forcedKind : ["expense", "revenue"].includes(raw.kind) ? raw.kind : "expense";
          const manuallyRouted = ["expense", "revenue"].includes(forcedKind) && forcedKind !== raw.kind;
          const record = { ...blank(kind), ...raw, id: crypto.randomUUID(), kind, fileId, fileHash: hash, fileName: file.name, gross: Math.round(Number(raw.gross) || 0), confidence: Math.min(100, Math.max(1, Number(raw.confidence) || 70)), ...kind === "expense" ? { items: [] } : {}, ...manuallyRouted ? { routingNotice: "" } : {} };
          if (record.taxTreatment === "insurance") {
            record.vatRate = 0;
            record.category = "Business Insurances";
          }
          if (/rhd|rechnungsstelle|factoring/i.test(String(record.name || record.fileName || "")) && record.kind === "expense") {
            record.vatRate = 19;
            record.taxTreatment = "standard";
          }
          if (!record.paymentDate && record.status === "paid") record.status = "unpaid";
          if (records.some((r) => r.number && r.number === record.number && r.name === record.name && r.kind === kind)) {
            failures.push(file.name + ": matching invoice number already exists.");
            continue;
          }
          const matchable = kind === "expense" && record.taxTreatment === "insurance" ? autoMatchInsurancePayment(record, records) : record;
          extracted.push(settleExpense(normalizeExpenseSign(matchable)));
        }
      } catch (e) {
        failures.push(file.name + ": " + e.message);
      } finally {
        URL.revokeObjectURL(scanUrl);
        setScanDocument(null);
      }
    }
    extracted.sort((a, b) => (a.kind === "clearing" ? 1 : 0) - (b.kind === "clearing" ? 1 : 0));
    setBusy("");
    if (extracted.length) {
      setReview(extracted[0]);
      setQueue(extracted.slice(1));
    }
    if (failures.length) {
      setStorageError(failures.join("\n"));
    }
  }
  async function selectedFiles(e) {
    const files = [...e.target.files];
    e.target.value = "";
    if (!files.length) return;
    if (files.length === 1) {
      const file = files[0];
      setFileReview({ file, url: URL.createObjectURL(file), kind: uploadKind });
    } else parseFiles(files, uploadKind);
  }
  function saveRecord(r) {
    r = invoiceForSave(r);
    if (r.kind === "expense" && r.taxTreatment === "insurance") r = autoMatchInsurancePayment(r, records);
    r = settleExpense(normalizeExpenseSign(r));
    if (r.sourceBankId) {
      const t2 = transactions.find((x) => x.id === r.sourceBankId);
      if (!t2 || !matchesPayment(t2, r) || r.status !== "paid" || r.paymentDate !== t2.date) {
        notify("The linked bank amount and actual payment date must match.");
        return;
      }
      if (t2.recordId && t2.recordId !== r.id) {
        notify("This payment is already linked to another entry.");
        return;
      }
    }
    const existing = records.find((x) => x.id === r.id);
    const parent = records.find((x) => x.kind === "clearing" && (x.invoiceId === r.id || x.expenseIds?.includes(r.id)));
    if (parent && existing && (existing.gross !== r.gross || existing.status !== r.status || existing.paymentDate !== r.paymentDate)) {
      notify("This entry is linked to an RHD settlement. Its amount and payment cannot be changed independently.");
      return;
    }
    if (r.kind === "clearing" && existing) {
      notify("This statement has already been reconciled.");
      return;
    }
    if (r.kind === "clearing") {
      setRecords((prev) => [...prev.map((x) => x.id === r.invoiceId ? { ...x, status: "paid", paymentDate: r.paymentDate, paymentReference: "RHD " + r.number } : r.expenseIds?.includes(x.id) ? { ...x, status: "paid", paymentDate: r.paymentDate, paymentReference: "RHD offset " + r.number } : x), r]);
    } else {
      const duplicate = records.find((x) => x.id !== r.id && r.number && x.number === r.number && x.name === r.name && x.kind === r.kind);
      if (duplicate) {
        notify("This invoice number already exists for this counterparty.");
        return;
      }
      setRecords((prev) => {
        const next = prev.some((x) => x.id === r.id) ? prev.map((x) => x.id === r.id ? r : x) : [...prev, r];
        return r.kind === "revenue" ? next.map((x) => x.kind === "expense" && x.taxTreatment === "insurance" && x.paymentMatchSource !== "manual" ? autoMatchInsurancePayment(x, next) : x) : next;
      });
    }
    if (r.sourceBankId) setTransactions((prev) => prev.map((t2) => t2.id === r.sourceBankId ? { ...t2, classification: r.kind, classificationLabel: "", recordId: r.id } : t2));
    const insightNext = recordInsight(r, records);
    if (insightNext) {
      setInsight({ ...insightNext, id: crypto.randomUUID() });
      setToast("");
    } else notify(r.kind === "clearing" ? "Plata a fost reconciliată, fără înregistrări duble." : "Salvat în registru");
    if (queue.length) {
      setReview(queue[0]);
      setQueue(queue.slice(1));
    } else setReview(null);
  }
  function deleteRecord(id) {
    if (records.find((x) => x.id === id)?.kind === "clearing") {
      notify("Reconciled clearing statements are retained with their linked entries.");
      return;
    }
    if (transactions.some((x) => x.recordId === id)) {
      notify("This entry is linked to a bank transaction and cannot be deleted independently.");
      return;
    }
    if (records.some((x) => x.kind === "clearing" && (x.invoiceId === id || x.expenseIds?.includes(id)))) {
      notify("This record belongs to an RHD reconciliation and cannot be deleted.");
      return;
    }
    setRecords((s) => s.filter((x) => x.id !== id));
    setReview(null);
    notify("Record deleted");
  }
  async function openPreview(r) {
    const file = await get("files", r.fileId);
    if (!file) {
      notify("Original document is not available on this device.");
      return;
    }
    let thumbnailUrl = "";
    if (file.type === "application/pdf" || /\.pdf$/i.test(file.name || "")) {
      let thumbnail = await get("files", "preview:" + r.fileId);
      if (!thumbnail) {
        thumbnail = await makePdfPreview(file);
        if (thumbnail) await put("files", "preview:" + r.fileId, thumbnail);
      }
      if (thumbnail) thumbnailUrl = URL.createObjectURL(thumbnail);
    }
    setPreview({ url: URL.createObjectURL(file), type: file.type || (/\.pdf$/i.test(file.name || "") ? "application/pdf" : "application/octet-stream"), name: file.name, thumbnailUrl });
  }
  function makeBackupSnapshot() {
    return backupSnapshotRef.current;
  }
  function backupCountsText(c) {
    return (c.records || 0) + " ledger entries · " + (c.transactions || 0) + " bank transactions · " + (c.files || 0) + " original files (" + (c.pdfs || 0) + " PDFs) · " + (c.previews || 0) + " PDF previews";
  }
  function onBackupProgress(p) {
    if (typeof p.percent === "number") setBackupProgress(Math.max(0, Math.min(100, Math.round(p.percent))));
    if (p.phase) setBackupProgressText(p.phase + (p.label ? " · " + p.label : "") + (p.done != null && p.total ? " (" + p.done + "/" + p.total + ")" : ""));
  }
  async function applyBackupSnapshot(s) {
    if (!s || !Array.isArray(s.records) || !Array.isArray(s.transactions) || !Array.isArray(s.balances) || !s.profile) throw new Error("The backup ledger is incomplete.");
    const ledger = { records: s.records, transactions: s.transactions, profile: s.profile, balances: s.balances };
    await put("state", "ledger", ledger);
    setRecords(s.records);
    setTransactions(s.transactions);
    setProfile(s.profile);
    setBalances(s.balances);
    const u = s.uiState || {};
    if (u.lang && LANG_NAMES[u.lang]) chooseLang(u.lang);
    if (Number.isInteger(u.year)) setYear(u.year);
    if (["net", "cash", "reserve"].includes(u.profitView)) setProfitView(u.profitView);
    if (Number.isInteger(u.exportQ)) setExportQ(u.exportQ);
    if (typeof u.showCompliance === "boolean") setShowCompliance(u.showCompliance);
    if (typeof u.accountFilter === "string") setAccountFilter(u.accountFilter);
    setTab("home");
    setOverlay(null);
  }
  function confirmBackupRestore(c) {
    if (!records.length && !transactions.length) return true;
    return confirm("Replace this device’s current ledger (" + records.length + " entries, " + transactions.length + " transactions) with the backup (" + c.records + " entries, " + c.transactions + " transactions, " + c.files + " original files)? Existing local file blobs are retained; only the active ledger and settings are replaced.");
  }
  async function syncFromThisDevice(manual = false, codeOverride = "", expectedRevision = null) {
    if (backupRunning.current) {
      backupAgain.current = true;
      return;
    }
    const code = codeOverride || backupCode || await getStoredSyncCode();
    if (!code) return;
    backupRunning.current = true;
    setBackupBusy(true);
    setBackupProgress(0);
    setBackupProgressText("Preparing sync…");
    try {
      const result = await uploadCloudSnapshot(code, makeBackupSnapshot(), { expectedRevision, onProgress: onBackupProgress });
      if (result.remoteSnapshot) {
        await applyBackupSnapshot(result.remoteSnapshot);
        await put("state", "backup-sync-meta", result.meta);
        setBackupMeta(result.meta);
        setBackupStatus("Updated from cloud: " + backupCountsText(result.counts));
        notify("Cloud update loaded: " + backupCountsText(result.counts));
      } else {
        setBackupMeta(result.meta);
        setBackupOwner(true);
        const message = (result.unchanged ? "Already up to date: " : "Synced: ") + backupCountsText(result.counts);
        setBackupStatus(message);
        if (manual || !result.unchanged) notify(message);
      }
    } catch (e) {
      setBackupStatus(e.message || "Cloud sync failed.");
      if (manual) notify("Sync failed: " + (e.message || "unknown error"));
    } finally {
      backupRunning.current = false;
      setBackupBusy(false);
      if (backupAgain.current) {
        backupAgain.current = false;
        setTimeout(() => syncFromThisDevice(false), 700);
      }
    }
  }
  async function generateBackupCode() {
    if (backupBusy) return;
    setBackupBusy(true);
    setBackupProgress(0);
    setBackupProgressText("Creating secure sync code…");
    try {
      const code = generateSyncCode();
      const created = await createVault(code);
      await put("state", "backup-sync-code", code);
      setBackupCode(code);
      setBackupInput(formatSyncCode(code));
      setBackupOwner(true);
      setBackupMeta({ revision: created.revision, owner: true });
      setBackupStatus("Sync code created. Uploading your existing ledger and documents…");
      setBackupBusy(false);
      await syncFromThisDevice(true, code, created.revision);
    } catch (e) {
      setBackupStatus(e.message || "Could not create a sync code.");
      setBackupBusy(false);
      notify("Could not create sync code: " + (e.message || "unknown error"));
    }
  }
  async function loadFromBackupCode() {
    let code;
    try {
      code = normalizeSyncCode(backupInput);
    } catch (e) {
      setBackupStatus(e.message);
      return;
    }
    setBackupBusy(true);
    setBackupProgress(0);
    setBackupProgressText("Checking Backup Code…");
    try {
      const loaded = await loadCloudSnapshot(code, { onProgress: onBackupProgress, beforeRestore: async (counts) => confirmBackupRestore(counts) });
      if (loaded.cancelled) {
        setBackupStatus("Restore cancelled. Existing data was left unchanged.");
        return;
      }
      await applyBackupSnapshot(loaded.snapshot);
      setBackupOwner(loaded.owner);
      if (loaded.owner) {
        await put("state", "backup-sync-code", code);
        await put("state", "backup-sync-meta", loaded.meta);
        setBackupCode(code);
        setBackupInput(formatSyncCode(code));
        setBackupMeta(loaded.meta);
      } else {
        setBackupCode("");
        setBackupStatus("Loaded read-only. Set the server address in Menu → Claude AI & server to enable sync.");
      }
      const message = "Restored: " + backupCountsText(loaded.counts);
      setBackupStatus(loaded.owner ? message : "Read-only restore: " + backupCountsText(loaded.counts));
      notify(message);
    } catch (e) {
      setBackupStatus(e.message || "Could not load this backup.");
      notify("Load failed: " + (e.message || "unknown error"));
    } finally {
      setBackupBusy(false);
    }
  }
  async function downloadZipBackup() {
    if (backupBusy) return;
    setBackupBusy(true);
    setBackupProgress(0);
    setBackupProgressText("Preparing ZIP…");
    try {
      const result = await exportZip(makeBackupSnapshot(), { onProgress: onBackupProgress });
      const url = URL.createObjectURL(result.blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "Accountable-full-backup-" + (new Date()).toISOString().slice(0, 10) + ".zip";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 6e4);
      const message = "ZIP downloaded: " + backupCountsText(result.counts);
      setBackupStatus(message + " · " + (result.size / 1024 / 1024).toFixed(1) + " MB");
      notify(message);
    } catch (e) {
      setBackupStatus("ZIP export failed: " + e.message);
      notify("ZIP export failed: " + e.message);
    } finally {
      setBackupBusy(false);
    }
  }
  async function restoreZipFile(file) {
    if (!file) return;
    setBackupBusy(true);
    setBackupProgress(0);
    setBackupProgressText("Opening ZIP…");
    try {
      const result = await restoreZip(file, { onProgress: onBackupProgress, beforeRestore: async (counts) => confirmBackupRestore(counts) });
      if (result.cancelled) {
        setBackupStatus("Restore cancelled. Existing data was left unchanged.");
        return;
      }
      await applyBackupSnapshot(result.snapshot);
      const message = "ZIP restored: " + backupCountsText(result.counts);
      setBackupStatus(message);
      notify(message);
    } catch (e) {
      setBackupStatus("ZIP restore failed: " + e.message);
      notify("ZIP restore failed: " + e.message);
    } finally {
      setBackupBusy(false);
    }
  }
  async function copySyncCode() {
    if (!backupCode) return;
    try {
      await navigator.clipboard.writeText(formatSyncCode(backupCode));
      setBackupStatus("Backup Code copied. Keep it somewhere private.");
      notify("Backup Code copied.");
    } catch {
      setBackupInput(formatSyncCode(backupCode));
      setBackupStatus("Select and copy the Backup Code shown above.");
    }
  }
  const month = "" + ((new Date()).getMonth() + 1);
  const currentMonth = records.filter((r) => inYear(r.date, year) && Number(r.date.slice(5, 7)) === Number(month));
  const monthTotals = totals(currentMonth, year);
  const monthlyCash = records.filter((r) => r.status === "paid" && inYear(r.paymentDate, year) && Number(r.paymentDate.slice(5, 7)) === Number(month)).reduce((s, r) => s + (r.kind === "revenue" ? r.gross : r.kind === "expense" ? -r.gross : 0), 0);
  function exportQuarter(q) {
    const t2 = totals(records, year, q);
    download("ELSTER-" + year + "-Q" + q + ".csv", csv([["ELSTER transfer sheet", year, "Q" + q], ["Kennzahl", "Description", "EUR exact", "Whole euro reference"], ["81", "Net 19% cash-received sales", (t2.paidNet19 / 100).toFixed(2), Math.trunc(t2.paidNet19 / 100)], ["86", "Net 7% cash-received sales", (t2.paidNet7 / 100).toFixed(2), Math.trunc(t2.paidNet7 / 100)], ["", "Output VAT", (t2.output / 100).toFixed(2), ""], ["66", "Deductible domestic input VAT", (t2.input / 100).toFixed(2), ""], ["83", "Net VAT prepayment / refund", (t2.vat / 100).toFixed(2), ""], [], ["Review official form rounding; special cases excluded. No ELSTER submission."]]));
  }
  function exportLedger() {
    download(t("ledger") + "-" + year + ".csv", csv([["Type", "Number", "Counterparty", "Invoice date", "Payment date", "Status", "Gross EUR", "Net EUR", "VAT EUR", "VAT rate", "Business use %", "Deductible EUR", "Trip", "Unit-ID", "Plate", "Route"], ...records.map((r) => {
      const a = amounts(r);
      return [r.kind, r.number, r.name, r.date, r.paymentDate, r.status, (r.gross / 100).toFixed(2), (a.net / 100).toFixed(2), (a.vat / 100).toFixed(2), r.vatRate, r.professionalUse, (a.deductible / 100).toFixed(2), r.tripId, r.unitId, r.plate, r.route];
    })]));
  }
  async function bankPdfImport(file) {
    let url = "";
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error("Maximum document size is 20 MB.");
      setOverlay(null);
      setBusy("Preparing bank statement…");
      url = URL.createObjectURL(file);
      setScanDocument({ url, type: "application/pdf", name: file.name });
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()))).map((x) => x.toString(16).padStart(2, "0")).join("");
      const result = await extractBankPDF(file, setBusy);
      const known = transactions.find((t2) => t2.sourceHash === hash);
      if (known) {
        saveBalance(result, known.account);
        notify("Extras deja importat. Am actualizat soldul.");
        return;
      }
      setBankReview({ ...result, file, url, hash });
      url = "";
    } catch (e) {
      setStorageError(e.message);
    } finally {
      if (url) URL.revokeObjectURL(url);
      setBusy("");
      setScanDocument(null);
    }
  }
  function saveBalance(doc, account) {
    if (doc.closingBalance == null || !doc.periodEnd) return;
    const entry = { account: account || "", date: doc.periodEnd, opening: doc.openingBalance, closing: doc.closingBalance };
    setBalances((prev) => [...prev.filter((b) => !(b.account === entry.account && b.date.slice(0, 7) === entry.date.slice(0, 7))), entry]);
  }
  async function saveBankPdf(rows) {
    if (!bankReview) return;
    const source = bankReview;
    const fileId = crypto.randomUUID();
    await put("files", fileId, source.file);
    try {
      const preview2 = await makePdfPreview(source.file);
      if (preview2) await put("files", "preview:" + fileId, preview2);
    } catch {
    }
    const added = rows.map((row) => ({ ...row, id: crypto.randomUUID(), classification: "", fileId, sourceHash: source.hash, fingerprint: bankKey(row) }));
    setTransactions((prev) => [...prev, ...added]);
    saveBalance(source, added[0]?.account || source.account);
    URL.revokeObjectURL(source.url);
    setBankReview(null);
    notify(added.length + " transactions imported");
  }
  async function parseBankCsv(file) {
    const rows = parseCSV(await file.text());
    if (!rows.length) throw new Error("The CSV file is empty.");
    const headers = rows.shift().map((x) => x.toLowerCase().trim().replace(/^\uFEFF/, ""));
    const ix = (...names) => headers.findIndex((h) => names.includes(h));
    const di = ix("date", "datum", "buchungstag", "booking date"), ai = ix("amount", "betrag", "amount (eur)", "amount eur", "betrag (eur)", "betrag eur"), ni = ix("description", "beschreibung", "name", "transaction description"), aci = ix("account", "konto", "account name"), cpi = ix("counterparty", "beneficiary", "sender", "empfänger", "auftraggeber", "zahlungspartner", "payee", "partner", "partner name"), comi = ix("communication", "reference", "verwendungszweck", "payment reference"), tti = ix("transaction type", "type", "transaktionstyp");
    if (di < 0 || ai < 0) throw new Error("N26: export transactions as CSV (not PDF). The file must include Date and Amount (EUR) columns.");
    return rows.map((row) => {
      let d = String(row[di] || "").trim();
      const iso = d.match(/^\d{4}-\d{2}-\d{2}/);
      if (iso) d = iso[0];
      else if (/^\d{2}\.\d{2}\.\d{4}$/.test(d)) d = d.split(".").reverse().join("-");
      else if (/^\d{2}\/\d{2}\/\d{4}$/.test(d)) {
        const [day, month2, year2] = d.split("/");
        d = year2 + "-" + month2 + "-" + day;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error("Unsupported transaction date in CSV: " + row[di]);
      let v = String(row[ai] || "").replace(/EUR/gi, "").replace(/[€\s]/g, "");
      if (v.includes(",")) v = v.replace(/\./g, "").replace(",", ".");
      if (!Number.isFinite(Number(v))) throw new Error("Invalid amount in CSV: " + row[ai]);
      const payee = String(cpi >= 0 ? row[cpi] || "" : "").trim(), reference = String(comi >= 0 ? row[comi] || "" : "").trim(), description = String(ni >= 0 ? row[ni] || "" : "").trim() || [payee, reference].filter(Boolean).join(" · ") || String(tti >= 0 ? row[tti] || "" : "").trim(), paymentType = String(tti >= 0 ? row[tti] || "" : "").trim(), account = String(aci >= 0 ? row[aci] || "" : "").trim() || "N26";
      return { id: crypto.randomUUID(), date: d, amount: cents(v), description, counterparty: payee, communication: reference, paymentType, account, classification: "", fingerprint: d + "|" + v + "|" + description + "|" + account };
    });
  }
  async function bankImport(e) {
    const files = [...e.target.files];
    e.target.value = "";
    if (!files.length) return;
    const isPdf = (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
    const pdfs = files.filter(isPdf), csvs = files.filter((f) => !isPdf(f));
    if (pdfs.length) {
      setBankQueue((q) => [...q, ...pdfs]);
      setOverlay(null);
    }
    if (csvs.length) {
      try {
        const parsed = (await Promise.all(csvs.map(parseBankCsv))).flat();
        const existingCounts = new Map();
        for (const t2 of transactions) {
          if (t2.fingerprint) existingCounts.set(t2.fingerprint, (existingCounts.get(t2.fingerprint) || 0) + 1);
        }
        const unique = [], repairs = new Map(), usedLegacy = new Set();
        for (const t2 of parsed) {
          const legacy = transactions.find((x) => !usedLegacy.has(x.id) && !x.fileId && !x.paymentType && !x.counterparty && x.date === t2.date && x.amount === t2.amount && x.account === t2.account && /^(Presentment|Presentment Refund|Credit Transfer|Debit Transfer|Direct Debit|Fee|Reward)(?:\s|$)/i.test(String(x.description || "").trim()));
          if (legacy) {
            usedLegacy.add(legacy.id);
            repairs.set(legacy.id, { ...legacy, ...t2, id: legacy.id, classification: legacy.classification || "", classificationLabel: legacy.classificationLabel || "", recordId: legacy.recordId });
            continue;
          }
          const count = existingCounts.get(t2.fingerprint) || 0;
          if (count > 0) existingCounts.set(t2.fingerprint, count - 1);
          else unique.push(t2);
        }
        setTransactions((prev) => prev.map((t2) => repairs.get(t2.id) || t2).concat(unique));
        notify(unique.length + " noi · " + repairs.size + " corectate");
        setOverlay(null);
      } catch (err) {
        setStorageError(err.message);
      }
    }
  }
  function linkTransaction(t2, r) {
    if (!r) return "Select a document.";
    if (!matchesPayment(t2, r)) return "Amounts do not match. Import the RHD clearing statement for net payouts.";
    if (transactions.some((x) => x.id !== t2.id && x.recordId === r.id)) return "This document is already linked to another payment.";
    const parent = records.find((x) => x.kind === "clearing" && (x.invoiceId === r.id || x.expenseIds?.includes(r.id)));
    if (parent) return "Link the RHD clearing statement, not one of its settled invoices.";
    if (r.kind === "clearing" && r.paymentDate !== t2.date) return "Bank date differs from the reconciled payout date. Please review the settlement.";
    if (r.status === "paid" && r.paymentDate !== t2.date && !confirm("Use the actual bank date instead of the recorded payment date?")) return "Payment date was not changed.";
    if (r.kind !== "clearing") setRecords((prev) => prev.map((x) => x.id === r.id ? { ...x, status: "paid", paymentDate: t2.date, paymentReference: t2.description } : x));
    setTransactions((prev) => prev.map((x) => x.id === t2.id ? { ...x, classification: r.kind, classificationLabel: "", recordId: r.id } : x));
    setSelectedPayment(null);
    notify("Payment linked. No duplicate ledger entry.");
    return "";
  }
  function createFromPayment(t2, type) {
    if (t2.recordId) return;
    if (t2.amount >= 0 && /rhd|rechnungsstelle|factoring/i.test(t2.description || "")) {
      notify("RHD net payout: import and reconcile the settlement, then link it here. Do not record the payout as a second revenue.");
      return;
    }
    const credit = type === "supplier-credit" || type === "customer-credit";
    const kind = type === "supplier-credit" ? "expense" : type === "customer-credit" ? "revenue" : t2.amount < 0 ? "expense" : "revenue";
    setSelectedPayment(null);
    setReview({ ...blank(kind), name: paymentName(t2), date: t2.date, paymentDate: t2.date, status: "paid", gross: credit ? -Math.abs(t2.amount) : Math.abs(t2.amount), vatRate: 0, number: "", description: t2.description || "", sourceBankId: t2.id, bankDocumentType: type, isCreditNote: credit, extractionNotice: "Bank payment: verify the document date, category and VAT against the original. A bank statement alone is not proof of deductible VAT." });
  }
  function printReport(q) {
    const t2 = totals(records, year, q);
    const win = window.open("", "_blank");
    if (!win) {
      notify("Allow popups to print or save a PDF.");
      return;
    }
    win.document.write("<!doctype html><html><head><title>ELSTER " + year + " Q" + q + "</title><style>body{font:16px system-ui;padding:50px;color:#222}table{width:100%;border-collapse:collapse}td{padding:18px;border-bottom:1px solid #ddd}h1{font-size:30px}small{color:#666}</style></head><body><h1>ELSTER transfer sheet</h1><p>" + year + " · Q" + q + " · Istversteuerung</p><table>" + [["Kz 81 · Net 19% received sales", money(t2.paidNet19)], ["Kz 86 · Net 7% received sales", money(t2.paidNet7)], ["Output VAT", money(t2.output)], ["Kz 66 · Input VAT", money(t2.input)], ["Kz 83 · VAT payable / refundable", money(t2.vat)]].map((r) => "<tr><td>" + r[0] + "</td><td>" + r[1] + "</td></tr>").join("") + "</table><p><small>Reference only. Review official ELSTER rounding, eligibility and special cases before filing. Not submitted to Finanzamt.</small></p><script>window.onload=()=>window.print();<\/script></body></html>");
    win.document.close();
  }
  function chart() {
    const values = Array.from({ length: 12 }, (_, m) => {
      const rows = records.filter((r) => inYear(cash ? r.paymentDate : r.date, year) && Number((cash ? r.paymentDate : r.date || "").slice(5, 7)) <= m + 1);
      const t2 = totals(rows, year);
      return reserve ? taxReserve(t2.cash) : cash ? t2.cash : t2.profit;
    });
    const max = Math.max(1e4, ...values.map(Math.abs));
    const points = values.map((v, i) => 30 + i * 84 + "," + (123 - v / max * 65)).join(" ");
    return <div className="profit-chart">
      <div className="chart-grid">
        <span>{money(records.length ? max : 0)}</span>
        <span>€0</span>
        <span>{money(records.length ? -max : 0)}</span>
      </div>
      <svg viewBox="0 0 1000 205" preserveAspectRatio="none" role="img" aria-label="Monthly cumulative profit chart">
        <defs>
          <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="white" stopOpacity=".22" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[55, 123, 190].map((y) => <line key={y} x1="28" x2="958" y1={y} y2={y} stroke="currentColor" strokeOpacity=".15" strokeDasharray="3 5" />)}
        {records.some((r) => r.kind === "revenue" || r.kind === "expense") ? <>
          <polygon points={"30,190 " + points + " 954,190"} fill="url(#area)" />
          <polyline points={points} fill="none" stroke="white" strokeWidth="3" vectorEffect="non-scaling-stroke" />
        </> : <line x1="30" x2="954" y1="123" y2="123" stroke="white" strokeOpacity=".45" strokeWidth="2" />}
      </svg>
      {!records.some((r) => r.kind === "revenue" || r.kind === "expense") && <div className="chart-empty">
        <span className="chart-dot" />
        Your profit chart starts with your first entry
      </div>}
      <div className="months">
        {"Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ").map((m) => <span key={m}>{m}</span>)}
      </div>
    </div>;
  }
  const yearSelect = <button className="year-select" onClick={() => setOverlay("year")}>{year}<ChevronDown size={14} /></button>;
  function Header({ title, children }) {
    return <header className="page-hero">
      <div className="topbar">
        <button className="icon-button" aria-label="Open menu" onClick={() => setOverlay("menu")}>
          <Menu size={23} />
        </button>
        <span className="topbar-name">{title}</span>
        <div className="header-right">
          {yearSelect}
          <button className="avatar" aria-label="Company profile" onClick={() => {
            setSettingsDraft({ ...profile });
            setOverlay("profile");
          }}>
            {profile.company ? profile.company.slice(0, 2).toUpperCase() : <Building2 size={17} />}
          </button>
        </div>
      </div>
      {children}
    </header>;
  }
  return <div className={"app theme-" + tab}>
    <input ref={fileInput} type="file" className="hidden" multiple={true} onChange={selectedFiles} />
    <input ref={bankInput} type="file" accept=".csv,text/csv,.pdf,application/pdf" multiple={true} className="hidden" onChange={bankImport} />
    <main>
      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.17 }}>
          {tab === "home" && <>
            <Header title={t("Your business, at a glance")}>
              <div className="hero-profit-head">
                <div>
                  <div className="profit-title">
                    {t(reserve ? "Tax reserve" : cash ? "Cash change" : "Profit")}
                    {" "}
                    <Tip text={reserve ? "Rezervă orientativă = max(0, Cash) × 21,07%, după formula din captura de referință. Rată fixă pentru bugetare, nu cotă fiscală personală. Nu reprezintă TVA sau impozit efectiv datorat și nu modifică declarațiile fiscale." : "Recorded profit = net invoices minus net deductible costs. Cash view uses paid records. EÜR tax profit is cash-basis and may differ from this invoice overview."} />
                  </div>
                  <div className="hero-value">
                    <CountMoney id="home" value={reserve ? taxReserve(summary.cash) : cash ? summary.cash : summary.profit} />
                  </div>
                  <div className="hero-legend">
                    <span><i />{year}</span>
                    <span className="previous">
                      <i />
                      {year - 1}
                      {" "}
                      <b>
                        {money(reserve ? taxReserve(previous.cash) : cash ? previous.cash : previous.profit)}
                      </b>
                    </span>
                  </div>
                </div>
                <div className="view-toggle">
                  <button aria-label="Net profit view" aria-pressed={profitView === "net"} className={profitView === "net" ? "active" : ""} onClick={() => setProfitView("net")}>
                    {"€ "}
                    <span>Net</span>
                  </button>
                  <button aria-label="Cash view" aria-pressed={profitView === "cash"} className={profitView === "cash" ? "active" : ""} onClick={() => setProfitView("cash")}>
                    Cash
                  </button>
                  <button aria-label="Rezervă impozit" aria-pressed={reserve} className={reserve ? "active" : ""} onClick={() => setProfitView("reserve")}>
                    Rezervă
                  </button>
                </div>
              </div>
              {reserve && <div className="reserve-formula">
                {money(Math.max(0, summary.cash))}
                {" × 21,07% · Estimare de pus deoparte, nu taxă datorată"}
              </div>}
              {chart()}
            </Header>
            <div className="content home-content">
              <section className="month-strip">
                <div className="month-heading">
                  <CalendarClock size={18} />
                  <b>{t("This Month")}</b>
                  <span>{(new Date()).toLocaleString(localeTag(), { month: "long" })}</span>
                </div>
                {[["Revenues", monthTotals.revenue, ArrowUpRight], ["Expenses", monthTotals.costs, ArrowDownLeft], ["Cash change", monthlyCash, Wallet]].map(([label, value, Icon]) => <div key={label} className="month-stat">
                  <span>{t(label)}<Icon size={14} /></span>
                  <b><CountMoney id={"month-" + label} value={value} /></b>
                </div>)}
              </section>
              <div className="dashboard-grid">
                <section className="dashboard-main">
                  <div className="section-heading">
                    <h2>A little admin. A lot of clarity.</h2>
                    <span className="muted">Your next steps</span>
                  </div>
                  <div className="quick-actions">
                    {[[Landmark, "Connect", "Your bank account", () => setOverlay("connect"), false], [CheckCheck, "Classify", unclassified ? unclassified + " transactions" : "All done", () => changeTab("bank"), !unclassified], [ReceiptText, "Review", queue.length ? queue.length + " documents" : "Expenses", () => queue.length ? (setReview(queue[0]), setQueue(queue.slice(1))) : changeTab("expenses"), !queue.length]].map(([Icon, title, sub, action, done]) => <button key={title} className="quick-card" onClick={action}>
                      <div className="quick-icon">
                        <Icon size={26} strokeWidth={1.5} />
                        {done && <span className="check-dot"><Check size={9} /></span>}
                      </div>
                      <b>{title}</b>
                      <span>{sub}</span>
                      <ChevronRight size={15} className="quick-chevron" />
                    </button>)}
                  </div>
                  <button className="coach-button" onClick={() => setOverlay("coach")}>
                    <span className="coach-icon"><Sparkles size={22} /></span>
                    <span><b>Ask your Tax Coach</b><small>A clear answer, not more paperwork.</small></span>
                    <ArrowUpRight size={20} />
                  </button>
                  <div className="ledger-note">
                    <ShieldCheck size={16} />
                    <span>Your books. A clean start.</span>
                    <b>{records.filter((r) => ["revenue", "expense"].includes(r.kind)).length}{" entries"}</b>
                  </div>
                </section>
                <section className="suggestions">
                  <div className="section-heading">
                    <h2><Lightbulb size={18} />{" Suggestions"}</h2>
                    <span className="count-badge">
                      {suggestions.filter(([key]) => !profile.checked.includes(key)).length}
                    </span>
                  </div>
                  <div className="suggestion-list">
                    {suggestions.filter(([key]) => !profile.checked.includes(key)).map(([key, title, sub]) => <button key={key} onClick={() => {
                  if (key === "reminder") {
                    changeTab("taxes");
                    return;
                  }
                  setSettingsDraft({ ...profile });
                  setOverlay(key === "taxNumber" || key === "vatId" ? "profile" : "tax-settings");
                }}>
                      <span className="suggestion-bulb"><Lightbulb size={17} /></span>
                      <span><b>{title}</b><small>{sub}</small></span>
                      <ChevronRight size={17} />
                    </button>)}
                    {suggestions.every(([key]) => profile.checked.includes(key)) && <p className="notice">You’re all caught up.</p>}
                  </div>
                </section>
              </div>
              <div className="home-foot">
                <span><span className="status-dot" />{" A fresh start for "}{year}</span>
                <span><Lock size={12} />{" Stored on this device"}</span>
              </div>
            </div>
          </>}
          {tab === "bank" && <BankView transactions={transactions} balances={balances} accountFilter={accountFilter} onAccounts={() => setOverlay("accounts")} onImport={() => setOverlay("connect")} onMenu={() => setOverlay("menu")} onPayment={(t2) => setSelectedPayment(t2.id)} onDelete={() => setBankDeleting(true)} reserve={taxReserve(summary.cash) + Math.max(0, summary.vat)} />}
          {bankDeleting && <BankDelete transactions={transactions} onClose={() => setBankDeleting(false)} onDelete={(month2) => {
        const result = deleteBankRows(transactions, records, month2);
        setTransactions(result.transactions);
        setRecords(result.records);
        setSelectedPayment(null);
        if (!result.transactions.some((t2) => t2.account === accountFilter)) setAccountFilter("All bank accounts");
        notify(result.count + " tranzacții bancare șterse. Facturile au rămas păstrate.");
      }} />}
          {selectedPayment && transactions.some((t2) => t2.id === selectedPayment) && <BankPayment key={selectedPayment} transaction={transactions.find((t2) => t2.id === selectedPayment)} records={records} transactions={transactions} onClose={() => setSelectedPayment(null)} onClassify={(t2, key, label) => {
        setTransactions((prev) => prev.map((x) => x.id === t2.id ? { ...x, classification: key, classificationLabel: label || "", recordId: void 0 } : x));
        setSelectedPayment(null);
        notify("Payment classified");
      }} onLink={linkTransaction} onCreate={createFromPayment} onOpenRecord={(r) => {
        setSelectedPayment(null);
        setReview(r);
      }} onOriginal={openPreview} onUnlink={(t2) => {
        setTransactions((prev) => prev.map((x) => x.id === t2.id ? { ...x, classification: "", classificationLabel: "", recordId: void 0 } : x));
        notify("Payment unlinked. Ledger document retained.");
      }} />}
          {(tab === "revenues" || tab === "expenses") && (() => {
        const expense = tab === "expenses", kind = expense ? "expense" : "revenue";
        const all = records.filter((r) => r.kind === kind && inYear(r.date, year));
        const shown = all.filter((r) => (!qFilter || quarter(r.date) === qFilter) && (!search || (r.name + " " + r.number + " " + r.description).toLowerCase().includes(search.toLowerCase()))).sort((a, b) => b.date.localeCompare(a.date));
        const total = all.reduce((s, r) => s + (expense ? amounts(r).deductible : r.status === "draft" ? 0 : amounts(r).net), 0);
        return <>
            <Header title={t(expense ? "Expenses" : "Revenues")}>
              <div className="hero-label-pill">
                {t(expense ? "Deductible costs" : "Total")}
                {" "}
                {year}
                {!expense ? " excl. VAT" : ""}
                <Tip text={expense ? "Sum of business-use net costs. Insurance uses gross cost because Versicherungssteuer is not Vorsteuer. This overview includes unpaid documents; cash EÜR is shown in Taxes." : "Net recorded invoices excluding drafts. VAT under Istversteuerung is due only when actually paid, not on the invoice date."} />
              </div>
              <div className="hero-value">
                <CountMoney id={expense ? "expenses" : "revenues"} value={expense ? Math.abs(total) : total} />
              </div>
              <div className="hero-bottom">
                <button className="filter-pill" onClick={() => setOverlay("quarter")}>
                  {qFilter ? "Q" + qFilter + " " + year : t("All quarters")}
                  <ChevronDown size={14} />
                </button>
                <span>{all.length}{" "}{expense ? "expenses in order" : "invoices & revenues"}</span>
                <button className="icon-button" aria-label="Search documents" onClick={() => setOverlay("search")}>
                  <Search size={21} />
                </button>
              </div>
            </Header>
            <div className="content">
              {all.length === 0 ? <Empty title={expense ? "Every receipt has its place." : "Good work deserves an invoice."} description={expense ? "Add your first expense. We’ll help with the numbers." : "Create an invoice or import one you already have."} action={expense ? "Add your first expense" : "Add your first invoice or revenue"} onAction={() => setFab(true)} /> : <>
                <div className="list-tools">
                  <h2>
                    {qFilter ? "Q" + qFilter + " · " : ""}
                    {shown.length}
                    {" "}
                    {expense ? "expenses" : "revenues"}
                  </h2>
                  <div className="inline-search">
                    <Search size={16} />
                    <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search documents" aria-label="Search documents" />
                  </div>
                </div>
                <div className="record-list">
                  {shown.map((r, i) => <React.Fragment key={r.id}>
                    {(i === 0 || r.date.slice(0, 7) !== shown[i - 1].date.slice(0, 7)) && <div className="month-group">
                      {(new Date(r.date + "T12:00:00")).toLocaleString("en", { month: "long", year: "numeric" })}
                    </div>}
                    <SwipeRow onDelete={() => deleteRecord(r.id)}>
                      <button className="record card" onClick={() => setReview(r)}>
                        <span className="record-icon">
                          {expense ? <ReceiptText size={23} /> : <FileText size={23} />}
                        </span>
                        <div className="record-info">
                          <b>{r.name}</b>
                          <small>
                            {expense ? r.category : r.number || "Non-invoice revenue"}
                            {" · "}
                            {r.date}
                          </small>
                          <span className={r.status === "paid" ? "paid-badge" : "unpaid-badge"}>
                            {r.status === "paid" ? <><Check size={11} />{"Paid on "}{r.paymentDate}</> : r.status === "draft" ? "Draft" : "Unpaid"}
                          </span>
                        </div>
                        <div className="record-amount">
                          <strong>{money(expense ? Math.abs(r.gross) : r.gross)}</strong>
                          <small>
                            {money(expense ? Math.abs(amounts(r).deductible) : amounts(r).net)}
                            {" "}
                            {expense ? "deductible" : "net"}
                          </small>
                        </div>
                        <ChevronRight size={17} />
                      </button>
                    </SwipeRow>
                  </React.Fragment>)}
                </div>
                {!shown.length && <p className="empty-message">No documents match this filter.</p>}
              </>}
              {records.some((r) => ["quote", "recurring"].includes(r.kind)) && !expense && <Accordion title={"Quotes & recurring reminders"}>
                {records.filter((r) => ["quote", "recurring"].includes(r.kind)).map((r) => <button key={r.id} className="record" onClick={() => setReview(r)}>
                  <FileText size={19} />
                  <span>{r.name}{" · "}{r.kind === "quote" ? "Quote" : r.nextDate || "Reminder"}</span>
                  <b>{money(r.gross)}</b>
                </button>)}
              </Accordion>}
              <div className="simple-assurance">
                <Sparkles size={15} />
                <span>Import a document. Check the details. You’re done.</span>
              </div>
            </div>
          </>;
      })()}
          {tab === "taxes" && <>
            <Header title={t("Taxes")}>
              <div className="tax-hero-grid">
                <div>
                  <div className="profit-title">
                    {"Profit "}
                    <Tip text="Cash-basis EÜR reference: received net revenue minus paid business-use net costs, including settled offsets. Does not include VAT cashflows, depreciation or all annual EÜR adjustments." />
                  </div>
                  <div className="hero-value">{money(summary.cashProfit)}</div>
                </div>
                <div className="projected-tax">
                  <span>
                    {"Projected income tax for "}
                    {year}
                    {" "}
                    <Tip text="Illustrative 2026 single-person income tax tariff, assuming this business profit is your only taxable income. Excludes personal deductions, other income, trade-tax credits, church tax and solidarity surcharge. Not a prepayment notice." />
                  </span>
                  <b>{money(estimate)}</b>
                  <small>Illustrative estimate, not a tax assessment</small>
                </div>
              </div>
            </Header>
            <div className="content taxes-content">
              {showCompliance && <div className="compliance">
                <ShieldCheck size={22} />
                <div>
                  <b>Built around German tax rules.</b>
                  <p>
                    Payments determine your output VAT. Eligible invoices determine your Vorsteuer. You stay in control.
                  </p>
                  <button className="text-button" onClick={() => setOverlay("tax-rules")}>
                    {"How your taxes are calculated "}
                    <ArrowRight size={14} />
                  </button>
                </div>
                <button className="icon-button" aria-label="Dismiss explanation" onClick={() => setShowCompliance(false)}>
                  <X size={16} />
                </button>
              </div>}
              <div className="section-heading deadlines-heading">
                <h2>{"All your "}{year}{" deadlines"}</h2>
                {yearSelect}
              </div>
              <div className="quarters">
                {[1, 2, 3, 4].map((q) => {
            const t2 = totals(records, year, q);
            return <details key={q} className="quarter-card card" open={q === 1 || void 0}>
                  <summary>
                    <span>Q{q}{" "}{year}</span>
                    <span className="quarter-amount">{money(t2.vat)}</span>
                    <ChevronDown size={18} />
                  </summary>
                  <div className="quarter-content">
                    <div>
                      <span>
                        {"Trade tax prepayment "}
                        <Tip text="15 February, May, August and November, subject to weekend/holiday shifts. Amount is set by your municipality, not this estimate." />
                      </span>
                      <span>By assessment</span>
                    </div>
                    <div>
                      <span>Income tax prepayment</span>
                      <span>10.{String([3, 6, 9, 12][q - 1]).padStart(2, "0")}.{year}</span>
                    </div>
                    <div>
                      <span>Umsatzsteuer (VAT) return</span>
                      <span>
                        {q === 1 ? "10.04." : q === 2 ? "10.07." : q === 3 ? "12.10." : "11.01."}
                        {q === 4 ? year + 1 : year}
                      </span>
                    </div>
                    <div>
                      <span>Umsatzsteuer (VAT) prepayment</span>
                      <b className="quarter-amount">{money(t2.vat)}</b>
                    </div>
                    <button className="text-button" onClick={() => {
                  setExportQ(q);
                  setOverlay("elster");
                }}>
                      {"View details "}
                      <ChevronRight size={15} />
                    </button>
                  </div>
                </details>;
          })}
              </div>
              <div className="tax-bottom-note">
                <Info size={15} />
                <span>
                  Standard quarterly dates, without Dauerfristverlängerung. Check your assigned filing period and Finanzamt assessment.
                </span>
              </div>
              <button className="export-annual" onClick={() => {
            setExportQ(0);
            setOverlay("elster");
          }}>
                <Download size={19} />
                <span>{"Annual overview & ELSTER export"}</span>
                <ChevronRight size={18} />
              </button>
            </div>
          </>}
        </motion.div>
      </AnimatePresence>
    </main>
    {["home", "revenues", "expenses"].includes(tab) && <button className={"fab " + (fab ? "is-open" : "")} aria-label={fab ? "Close actions" : "Add document"} onClick={() => {
      setFab(!fab);
      setSubFab(false);
    }}>
      <Plus size={29} strokeWidth={1.7} />
    </button>}
    <nav className="bottom-nav" aria-label="Main navigation">
      {tabs.map(([id, label, Icon]) => <button key={id} className={tab === id ? "active" : ""} onClick={() => changeTab(id)} aria-current={tab === id ? "page" : void 0}>
        <span className="nav-icon"><Icon size={22} strokeWidth={tab === id ? 1.9 : 1.5} /></span>
        <span>{t(label)}</span>
        {tab === id && <motion.i layoutId="nav-indicator" />}
      </button>)}
    </nav>
    <AnimatePresence>
      {fab && <motion.div className="fab-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setFab(false)}>
        <div className="fab-actions" onClick={(e) => e.stopPropagation()}>
          {(subFab ? [[Camera, "Scan document", () => pick("revenue", true)], [FolderOpen, "Import from folder", () => pick("revenue")], [Mail, "Import from email", () => {
        setFab(false);
        setOverlay("email");
      }]] : tab === "expenses" ? [[Camera, "Scan document", () => pick("expense", true)], [Image, "Upload from gallery", () => pick("expense")], [FolderOpen, "Import document", () => pick("expense")], [PenLine, "Manually input expense", () => start("expense")]] : tab === "home" ? [[FileText, "Create new invoice", () => start("revenue")], [FolderOpen, "Import invoices & receipts", () => pick("expense")], [PenLine, "Manually input expense", () => start("expense")]] : [[PenLine, "Create new invoice", () => start("revenue")], [RotateCcw, "Create cancellation invoice", () => start("revenue", { notes: "Cancellation: reference the original invoice number.", description: "Cancellation of invoice " })], [FileText, "Create quote", () => start("quote")], [FolderOpen, "Import invoice or ticket", () => setSubFab(true)], [RotateCcw, "Import a cancellation invoice", () => pick("revenue")], [HandCoins, "Add non-invoice revenue", () => start("revenue", { description: "Non-invoice revenue" })], [CalendarClock, "Schedule recurring invoice", () => start("recurring")]]).map(([Icon, label, action], i) => <motion.button key={label} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.025 }} onClick={action}>
            <span>{label}</span>
            <i><Icon size={21} /></i>
          </motion.button>)}
          {subFab && <button className="fab-back" onClick={() => setSubFab(false)}>
            <span>Back</span>
            <i><ArrowLeft size={20} /></i>
          </button>}
        </div>
      </motion.div>}
    </AnimatePresence>
    <AnimatePresence>
      {overlay === "coach" && <Coach onClose={() => setOverlay(null)} summary={summary} language={LANG_NAMES[lang]} ledgerContext={{ selectedYear: year, records, transactionCount: transactions.length, unclassified, balances, latestEvent: insight, facts: coachFacts({ records, transactions, balances, year, accountFilter }) }} onSettings={() => setOverlay("ai")} />}
    </AnimatePresence>
    {review && <Review key={review.id} initial={review} records={records} onClose={() => {
      if (queue.length) {
        setQueue([review, ...queue]);
      }
      setReview(null);
    }} onSave={saveRecord} onPrint={(r) => {
      if (!printInvoice(r, profile)) notify("Allow popups to print or download a PDF.");
    }} onDelete={deleteRecord} onPreview={openPreview} queueLeft={queue.length} />}
    {bankReview && <BankReview key={bankReview.hash} document={bankReview} existing={transactions} queueLeft={bankQueue.length} onClose={() => {
      URL.revokeObjectURL(bankReview.url);
      setBankReview(null);
    }} onSave={saveBankPdf} />}
    {fileReview && <Modal title="REVIEW FILE" onClose={() => {
      URL.revokeObjectURL(fileReview.url);
      setFileReview(null);
    }} full={true}>
      <div className="document-preview">
        {fileReview.file.type === "application/pdf" ? <PdfView url={fileReview.url} /> : <img src={fileReview.url} alt="Document preview" />}
      </div>
      <p className="fine-print">AI will read this document. Please review extracted values before saving.</p>
      <button className="primary" onClick={() => {
        const f = fileReview;
        setFileReview(null);
        URL.revokeObjectURL(f.url);
        parseFiles([f.file], f.kind);
      }}>
        {"Import as "}
        {fileReview.kind === "expense" ? "expense" : "invoice"}
      </button>
      <button className="secondary" onClick={() => {
        const f = fileReview;
        setFileReview(null);
        URL.revokeObjectURL(f.url);
        parseFiles([f.file], "revenue");
      }}>
        Import as ticket
      </button>
    </Modal>}
    {preview && <Modal title={preview.name} onClose={() => {
      URL.revokeObjectURL(preview.url);
      if (preview.thumbnailUrl) URL.revokeObjectURL(preview.thumbnailUrl);
      setPreview(null);
    }} wide={true}>
      <div className="document-preview">
        {preview.type === "application/pdf" ? <PdfView url={preview.url} fallbackUrl={preview.thumbnailUrl} /> : <img src={preview.url} alt="Original document" />}
      </div>
      <a className="primary" href={preview.url} download={preview.name}>Download original</a>
    </Modal>}
    {busy && <div className="busy-shade" role="status" aria-live="polite">
      <div className="processing scanning">
        <div className="scan-frame">
          {scanDocument && (scanDocument.type === "application/pdf" || /\.pdf$/i.test(scanDocument.name) ? <PdfView url={scanDocument.url} /> : <img className="scan-photo" src={scanDocument.url} alt="Document being scanned" />)}
          <i className="scan-corner tl" />
          <i className="scan-corner tr" />
          <i className="scan-corner bl" />
          <i className="scan-corner br" />
          <div className="scan-sweep" />
        </div>
        <div className="scan-status"><Sparkles size={18} /><h3>{busy}</h3></div>
        <p>Nothing enters your books without your review.</p>
      </div>
    </div>}
    {storageError && <Modal title="Please review" onClose={() => setStorageError("")}>
      <p className="error multiline">{storageError}</p>
      <button className="primary" onClick={() => setStorageError("")}>Got it</button>
    </Modal>}
    {overlay && overlay !== "coach" && <Modal title={typeof overlay === "object" ? "Link bank payment" : { "menu": "Your business", "connect": "Connect your bank", "accounts": "Bank accounts", "reserve": "Your tax reserve", "quarter": "Select quarter", "year": "Select year", "search": "Find a document", "profile": "Company profile", "tax-settings": "Tax settings", "elster": "ELSTER transfer sheet", "tax-rules": "How your taxes work", "trips": "Vehicle & trip log", "categories": "Categories", "plan": "Your workspace", "email": "Import from email", "backup": "Backup & Sync", "ai": "Claude AI & server" }[overlay] || "Details"} onClose={() => setOverlay(null)} wide={overlay === "elster" || overlay === "trips" || overlay === "backup"}>
      {overlay === "menu" && <div className="menu-list">
        <div className="lang-switch" role="group" aria-label="Language">
          {LANGS.map(([code]) => <button key={code} className={lang === code ? "active" : ""} aria-pressed={lang === code} onClick={() => chooseLang(code)}>
            {LANG_NAMES[code]}
          </button>)}
        </div>
        <div className="menu-profile">
          <span className="company-icon"><Building2 size={25} /></span>
          <div>
            <b>{profile.company || "Your sole proprietorship"}</b>
            <small>Fahrzeugüberführung · Germany</small>
          </div>
        </div>
        {[[Building2, "Company profile", "profile"], [Settings, "Tax settings", "tax-settings"], [Download, "ELSTER export", "elster"], [Car, "Vehicle / trip log", "trips"], [Tags, "Categories", "categories"], [Sparkles, "Claude AI & server", "ai"], [Cloud, "Backup & Sync", "backup"], [ShieldCheck, "Workspace & plan", "plan"]].map(([Icon, label, id]) => <button key={id} onClick={() => {
          setSettingsDraft({ ...profile });
          setOverlay(id);
        }}>
          <Icon size={19} />
          <span>{t(label)}</span>
          <ChevronRight size={17} />
        </button>)}
      </div>}
      {overlay === "ai" && <AISettings onSaved={() => {
        setOverlay(null);
        notify("Setările Claude au fost salvate");
      }} />}
      {overlay === "backup" && <div className="backup-panel">
        <section className="backup-card">
          <div className="backup-card-head">
            <span className="backup-icon"><Cloud size={21} /></span>
            <div>
              <b>Instant sync</b>
              <small>
                Encrypted on this device before upload. PDFs stay binary and upload in retried chunks; the last complete cloud copy remains active until the new one finishes.
              </small>
            </div>
          </div>
          {backupCode && backupOwner ? <>
            <div className="backup-code-box">
              <span>YOUR BACKUP CODE</span>
              <code>{formatSyncCode(backupCode)}</code>
              <button className="secondary" onClick={copySyncCode}><Copy size={16} />{" Copy code"}</button>
            </div>
            <button className="primary" disabled={backupBusy} onClick={() => syncFromThisDevice(true)}>
              <Cloud size={17} />
              {" Sync now"}
            </button>
          </> : <button className="primary" disabled={backupBusy} onClick={generateBackupCode}>
            <Cloud size={17} />
            {" Generate Sync Code"}
          </button>}
          <div className="backup-load">
            <label htmlFor="backup-code-input">Load data on this device with a Backup Code</label>
            <div>
              <input id="backup-code-input" value={backupInput} onChange={(e) => setBackupInput(e.target.value.toUpperCase())} onKeyDown={(e) => {
                if (e.key === "Enter") loadFromBackupCode();
              }} placeholder="ACCT-ABCD-…" autoCapitalize="characters" autoComplete="off" spellCheck="false" />
              <button className="secondary" disabled={backupBusy || !backupInput.trim()} onClick={loadFromBackupCode}>
                Load Data
              </button>
            </div>
          </div>
          {backupBusy && <div className="backup-progress-wrap">
            <div className="backup-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={backupProgress}>
              <span style={{ width: backupProgress + "%" }} />
            </div>
            <small>{backupProgressText || "Working…"}{" · "}{backupProgress}%</small>
          </div>}
          {backupStatus && <p className="backup-status" aria-live="polite">{backupStatus}</p>}
          <p className="backup-note">
            The code is a 256-bit encryption key. Anyone with it can read and write this backup. Keep it private. Sync needs your own Accountable server (Menu → Claude AI & server).
          </p>
        </section>
        <section className="backup-card">
          <div className="backup-card-head">
            <span className="backup-icon offline"><Archive size={21} /></span>
            <div>
              <b>Offline full backup</b>
              <small>One ZIP with database.json, original files, and PDF preview thumbnails.</small>
            </div>
          </div>
          <button className="secondary backup-wide" disabled={backupBusy} onClick={downloadZipBackup}>
            <Download size={17} />
            {" Download Full Backup (.ZIP)"}
          </button>
          <button className="secondary backup-wide" disabled={backupBusy} onClick={() => zipInput.current?.click()}>
            <Upload size={17} />
            {" Restore from .ZIP"}
          </button>
          <input ref={zipInput} className="backup-file-hidden" type="file" accept=".zip,application/zip" disabled={backupBusy} onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            restoreZipFile(file);
          }} />
          <p className="backup-note">
            ZIP files contain readable financial data and are not encrypted. Store and transfer them privately.
          </p>
        </section>
      </div>}
      {overlay === "connect" && <>
        <div className="connect-icon"><Landmark size={33} /></div>
        <h2 className="center">A clear view of your cash flow.</h2>
        <p className="modal-copy center">
          Import transactions from N26, Deutsche Bank, Commerzbank, Revolut, DKB or another business account.
        </p>
        <button className="connect-option" onClick={() => bankInput.current.click()}>
          <Upload size={23} />
          <span>
            <b>Import bank CSV / PDF</b>
            <small>CSV local · PDF citit cu AI, verificat de tine</small>
          </span>
          <ChevronRight size={18} />
        </button>
        <div className="notice">
          PDF: încarcă un extras bancar EUR; verifică tranzacțiile înainte de salvare. PDF-ul este trimis către AI pentru citire. N26: export transactions as CSV and import that file here (more reliable than PDF). Date and Amount (EUR) are read directly; Payee and Payment reference are included when present. Use signed EUR amounts. PDF statements are AI-read and may need corrections; the shown balance is only the PDF closing balance.
        </div>
        <button className="text-button" onClick={() => download("bank-import-template.csv", csv([["date", "amount", "description", "account"]]))}>
          <Download size={15} />
          {" Download empty CSV template"}
        </button>
        <div className="integration-status">
          <Lock size={17} />
          <span>
            Live Open Banking, MT940 and virtual accounts are not configured. A regulated banking provider is required; no bank credentials are collected here.
          </span>
        </div>
      </>}
      {overlay === "accounts" && <div className="option-list">
        {["All bank accounts", ...new Set(transactions.map((t2) => t2.account))].map((a) => <button key={a} onClick={() => {
          setAccountFilter(a);
          setOverlay(null);
        }}>
          <Landmark size={18} />
          {a}
          {accountFilter === a && <Check size={17} />}
        </button>)}
        <button onClick={() => setOverlay("connect")}><Plus size={18} />Add bank account</button>
      </div>}
      {overlay === "reserve" && <>
        <p className="modal-copy">An estimate to help you set money aside, not a Finanzamt assessment.</p>
        <div className="totals-box">
          {[["Collected output VAT", summary.output], ["Deductible Vorsteuer", -summary.input], ["Illustrative income tax reserve", estimate], ["Future taxes to pay", Math.max(0, summary.vat + estimate)]].map(([l, v]) => <div key={l}><span>{l}</span><b>{money(v)}</b></div>)}
        </div>
        <div className="notice">
          Reserve = max(€0, output VAT − Vorsteuer + estimated income tax). Trade tax, personal circumstances and existing prepayments are not included. Negative VAT is a possible refund, not a negative reserve.
        </div>
      </>}
      {overlay === "quarter" && <div className="option-list">
        {[0, 1, 2, 3, 4].map((q) => <button key={q} onClick={() => {
        setQFilter(q);
        setOverlay(null);
      }}>
          {q ? "Q" + q + " " + year : "All quarters"}
          {qFilter === q && <Check size={18} />}
        </button>)}
      </div>}
      {overlay === "year" && <div className="option-list">
        {[...new Set([2025, 2026, 2027, ...[...records.flatMap((r) => [r.date, r.dueDate, r.paymentDate, r.vatDate, r.deliveryDate]), ...transactions.map((t2) => t2.date)].map((v) => {
        const s = String(v || "");
        const f = s.match(/\d{4}/);
        if (f) return Number(f[0]);
        const t2 = s.match(/\d{1,2}[./]\d{1,2}[./](\d{2})$/);
        return t2 ? 2e3 + Number(t2[1]) : 0;
      }).filter((y) => y > 2e3 && y < 2100)])].sort((a, b) => a - b).map((y) => <button key={y} onClick={() => {
        setYear(y);
        setOverlay(null);
      }}>
          {y}
          {year === y && <Check size={18} />}
        </button>)}
      </div>}
      {overlay === "search" && <>
        <Field label="Search documents">
          <input autoFocus={true} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Supplier, client, invoice number…" />
        </Field>
        <button className="primary" onClick={() => setOverlay(null)}>Show results</button>
      </>}
      {overlay === "profile" && <form onSubmit={(e) => {
        e.preventDefault();
        const draft = settingsDraft || profile;
        setProfile({ ...draft, checked: [...new Set([...profile.checked, ...draft.taxNumber ? ["taxNumber"] : [], ...draft.vatId ? ["vatId"] : []])] });
        setOverlay(null);
        notify("Company profile saved");
      }}>
        <p className="modal-copy">Your business details for invoices and exports.</p>
        {[["company", "Business / legal name"], ["address", "Business address"], ["taxNumber", "Steuernummer"], ["vatId", "USt-IdNr. (optional)"]].map(([k, l]) => <Field key={k} label={l}>
          <input value={(settingsDraft || profile)[k] || ""} onChange={(e) => setSettingsDraft({ ...settingsDraft, [k]: e.target.value })} />
        </Field>)}
        <button className="primary">Save company profile</button>
      </form>}
      {overlay === "tax-settings" && <>
        <div className="notice">
          This cockpit currently calculates standard German domestic VAT under Istversteuerung. Confirm your tax treatment with your Finanzamt; Kleinunternehmer and Sollversteuerung need different calculations.
        </div>
        <div className="settings-row">
          <div><b>Istversteuerung</b><small>Output VAT on actual payments</small></div>
          <span className="paid-badge">Active</span>
        </div>
        <label className="check-row">
          <input type="checkbox" checked={profile.checked.includes("cashBasis")} onChange={(e) => setProfile({ ...profile, checked: e.target.checked ? [...profile.checked, "cashBasis"] : profile.checked.filter((x) => x !== "cashBasis") })} />
          <span>I’ve confirmed Istversteuerung with my Finanzamt.</span>
        </label>
        <button className="primary" onClick={() => {
          setOverlay(null);
          notify("Tax settings saved");
        }}>
          Save settings
        </button>
      </>}
      {overlay === "elster" && (() => {
        const t2 = totals(records, year, exportQ || null);
        return <>
        <div className="export-heading">
          <span className="eyebrow">{exportQ ? "QUARTERLY VAT RETURN" : "ANNUAL REFERENCE OVERVIEW"}</span>
          <select value={exportQ} onChange={(e) => setExportQ(Number(e.target.value))}>
            <option value="0">{"All "}{year}</option>
            {[1, 2, 3, 4].map((q) => <option key={q} value={q}>Q{q}{" "}{year}</option>)}
          </select>
        </div>
        <p className="modal-copy">Your numbers, ready to transfer. Nothing is submitted automatically.</p>
        <div className="elster-values">
          {[["81", "Taxable sales at 19%", t2.paidNet19, "Net revenue actually received in this period. Whole-euro reference: " + Math.trunc(t2.paidNet19 / 100) + " EUR."], ["86", "Taxable sales at 7%", t2.paidNet7, "7% sales are separate from Kz 81."], ["", "Output VAT", t2.output, "VAT on received revenue, including payments by offset."], ["66", "Deductible input VAT", t2.input, "Eligible German 7% and 19% input VAT, adjusted for business use. Insurance tax excluded."], ["83", "VAT payable / refundable", t2.vat, "Output VAT minus deductible input VAT. Negative = possible refund."]].map(([k, l, v, h]) => <div key={l} className="elster-row">
            <span className="kz">{k ? "Kz " + k : "VAT"}</span>
            <div><b>{l}</b><small>{h}</small></div>
            <strong>{money(v)}</strong>
          </div>)}
        </div>
        <div className="notice">
          Reference values only. Official ELSTER calculations may differ due to whole-euro tax bases, rounding and adjustments. EU, reverse-charge, depreciation and special cases are not included. Annual VAT filing uses its own form, not these quarterly Kennzahlen.
        </div>
        <div className="export-buttons">
          <button className="primary" onClick={async () => {
              try {
                await navigator.clipboard.writeText("ELSTER " + year + (exportQ ? " Q" + exportQ : " annual reference") + "\nKz 81: " + money(t2.paidNet19) + "\nKz 86: " + money(t2.paidNet7) + "\nOutput VAT: " + money(t2.output) + "\nKz 66: " + money(t2.input) + "\nKz 83: " + money(t2.vat));
                notify("ELSTER values copied");
              } catch {
                notify("Clipboard unavailable. Please use CSV export.");
              }
            }}>
            <Copy size={16} />
            {" Copy ELSTER values"}
          </button>
          <button className="secondary" onClick={() => exportQuarter(exportQ || null)}>
            <Download size={16} />
            {" Export CSV"}
          </button>
          <button className="secondary" onClick={() => printReport(exportQ || null)}>
            <Printer size={16} />
            {" Print / save PDF"}
          </button>
        </div>
      </>;
      })()}
      {overlay === "tax-rules" && <div className="rules">
        <Accordion title="Profit and EÜR are not the same" defaultOpen={true}>
          <p>
            The Home overview uses net recorded invoices minus net deductible costs. The Taxes profit uses received revenue and paid costs (EÜR cash-basis reference). VAT payments/refunds, depreciation and annual adjustments need separate tax review.
          </p>
        </Accordion>
        <Accordion title="Istversteuerung: receipt, not invoice date">
          <p>
            Umsatzsteuer entsteht bei Vereinnahmung: actual payment determines the VAT period. A due date does not count. Documented clearing offsets can count as settlement as well.
          </p>
        </Accordion>
        <Accordion title="When can I deduct Vorsteuer?">
          <p>
            A valid received invoice and completed supply are generally needed. Payment is normally not required; for prepayments, payment and a proper invoice are needed. Set VAT entitlement date accordingly. Only the business-use portion is credited.
          </p>
        </Accordion>
        <Accordion title="Versicherungssteuer ≠ Umsatzsteuer">
          <p>
            19% insurance tax is not deductible input VAT. Set VAT to 0%; the full business share of the insurance premium is deductible as an operating expense.
          </p>
        </Accordion>
        <Accordion title="RHD payouts without double counting">
          <p>
            Record the full service invoice once, and each commission or insurance invoice once. Link the payout statement to those records. Revenue minus offsets must match the bank payout. The statement itself creates no revenue or cost.
          </p>
        </Accordion>
        <button className="coach-button" onClick={() => setOverlay("coach")}>
          <Sparkles size={20} />
          {" "}
          {t("Ask in")}
          {" "}
          {LANG_NAMES[lang]}
          <ArrowRight size={18} />
        </button>
      </div>}
      {overlay === "trips" && <>
        {!records.some((r) => r.tripId || r.unitId || r.route) ? <Empty title="No trips recorded yet." description="Trip details from your documents will appear here." /> : <div className="record-list">
          {records.filter((r) => r.tripId || r.unitId || r.route).map((r) => <button key={r.id} className="record" onClick={() => {
          setOverlay(null);
          setReview(r);
        }}>
            <Car size={22} />
            <div className="record-info">
              <b>{r.route || "Fahrt " + (r.tripId || r.unitId)}</b>
              <small>{r.plate}{" · "}{r.km || "—"}{" km · "}{r.date}</small>
            </div>
            <strong>{money(r.gross)}</strong>
          </button>)}
        </div>}
        <p className="fine-print">
          No automatic mileage deduction: trips often use customers’ vehicles. Only eligible, documented costs should be claimed.
        </p>
      </>}
      {overlay === "categories" && <div className="option-list">
        {categories.map((c) => <div key={c} className="category-row">
          <Tags size={17} />
          <span>{c}</span>
          <small>{records.filter((r) => r.kind === "expense" && r.category === c).length}</small>
        </div>)}
      </div>}
      {overlay === "plan" && <>
        <span className="workspace-badge">PERSONAL WORKSPACE</span>
        <h2>Your books, without the clutter.</h2>
        <p className="modal-copy">
          Invoices, expenses, trip documents and tax summaries. No subscription or payment is configured in this project.
        </p>
        <div className="notice">
          <CloudOff size={20} />
          <span>
            This is a functional local-first cockpit, not certified accounting or tax-filing software. No Supabase project, banking provider or ELSTER certificate is connected.
          </span>
        </div>
      </>}
      {overlay === "email" && <>
        <Mail size={32} />
        <h2>Import a document from your email.</h2>
        <p className="modal-copy">
          Save the PDF or image attachment to your device, then select it below. Automatic email forwarding needs a connected email backend and is not configured.
        </p>
        <button className="primary" onClick={() => {
          setOverlay(null);
          pick("revenue");
        }}>
          <FolderOpen size={18} />
          {" Choose saved attachment"}
        </button>
      </>}
      {typeof overlay === "object" && overlay.kind === "link" && <>
        <p className="modal-copy">
          {overlay.transaction.description}
          {" · "}
          {money(overlay.transaction.amount)}
          {" · "}
          {overlay.transaction.date}
        </p>
        <div className="option-list">
          {records.filter((r) => r.kind === (overlay.transaction.amount >= 0 ? "revenue" : "expense") && r.status !== "paid").map((r) => <button key={r.id} onClick={() => {
          linkTransaction(overlay.transaction, r);
          setOverlay(null);
        }}>
            <FileText size={17} />
            <span>{r.name}{" · "}{r.number}</span>
            <b>{money(r.gross)}</b>
          </button>)}
        </div>
        <p className="fine-print">
          Only exact gross matches are linked. RHD net payouts require a clearing statement, not a second revenue entry.
        </p>
      </>}
    </Modal>}
    {insight && !review && !queue.length && <LedgerNotice key={insight.id} notice={insight} onDismiss={() => setInsight(null)} onAsk={() => setOverlay("coach")} />}
    <AnimatePresence>
      {toast && <motion.div role="status" className="toast" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 15 }}>
        <CheckCircle2 size={18} />
        {toast}
      </motion.div>}
    </AnimatePresence>
  </div>;
}
createRoot(document.getElementById("root")).render(<App />);
