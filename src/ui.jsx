import React from "react";
import { renderPdfPages } from "./storage.js";
import { Trash2 } from "https://esm.sh/lucide-react@0.468.0?external=react";
function PdfView({ url, fallbackUrl }) {
  const ref = React.useRef(null);
  React.useEffect(() => {
    let alive = true;
    const el = ref.current;
    (async () => {
      try {
        const buffer = await (await fetch(url)).arrayBuffer();
        await renderPdfPages(new Uint8Array(buffer), el, () => alive);
      } catch (e) {
        if (alive && el) {
          if (fallbackUrl) {
            const img = document.createElement("img");
            img.src = fallbackUrl;
            img.alt = "PDF first-page preview";
            img.style.width = "100%";
            img.style.height = "auto";
            el.replaceChildren(img);
          } else el.textContent = "Preview unavailable. Use Download original.";
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [url, fallbackUrl]);
  return <div className="document-preview pdf-pages" ref={ref} />;
}
function SwipeRow({ children, onDelete }) {
  const [x, setX] = React.useState(0);
  const [drag, setDrag] = React.useState(false);
  const start = React.useRef(null);
  const moved = React.useRef(false);
  const W = 84;
  const down = (e) => {
    start.current = { sx: e.clientX, base: x };
    moved.current = false;
    setDrag(true);
  };
  const move = (e) => {
    if (!start.current) return;
    const dx = e.clientX - start.current.sx;
    if (Math.abs(dx) > 6) moved.current = true;
    setX(Math.min(0, Math.max(-W, start.current.base + dx)));
  };
  const up = () => {
    if (!start.current) return;
    start.current = null;
    setDrag(false);
    setX((v) => v < -W / 2 ? -W : 0);
  };
  const click = (e) => {
    if (moved.current || x !== 0) {
      e.stopPropagation();
      e.preventDefault();
      if (!moved.current && x !== 0) setX(0);
      moved.current = false;
    }
  };
  return <div className="swipe-row">
    <div className="swipe-action">
      <button aria-label="Delete" onClick={onDelete}><Trash2 size={19} /></button>
    </div>
    <div className="swipe-track" style={{ transform: "translateX(" + x + "px)", transition: drag ? "none" : "transform .2s" }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClickCapture={click}>
      {children}
    </div>
  </div>;
}
import { X, ChevronDown, Info, ArrowLeft } from "https://esm.sh/lucide-react@0.468.0?external=react";
import { motion } from "https://esm.sh/framer-motion@11.15.0?external=react,react-dom";
function Modal({ title, children, onClose, wide = false, full = false, className = "" }) {
  return <motion.div className="modal-shade" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
    <motion.section role="dialog" aria-modal="true" aria-label={title} className={"modal " + (wide ? "wide " : "") + (full ? "full" : "") + " " + className} initial={{ y: 50, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} onClick={(e) => e.stopPropagation()}>
      <header className="modal-head">
        <button className="icon-button" aria-label="Close" onClick={onClose}>
          {full ? <ArrowLeft size={21} /> : <X size={21} />}
        </button>
        <h2>{title}</h2>
        <span className="head-spacer" />
      </header>
      <div className="modal-body">{children}</div>
    </motion.section>
  </motion.div>;
}
function Accordion({ title, children, defaultOpen = false, icon }) {
  return <details className="accordion" open={defaultOpen || void 0}>
    <summary>{icon}<span>{title}</span><ChevronDown size={17} /></summary>
    <div className="accordion-body">{children}</div>
  </details>;
}
function Field({ label, ai, children, hint }) {
  return <label className="field">
    <span>{label}{ai && <span className="sparkle" title="AI-extracted · please verify">{" ✨"}</span>}</span>
    {children}
    {hint && <small>{hint}</small>}
  </label>;
}
function Tip({ text }) {
  return <span className="tip-wrap">
    <button type="button" className="tip-button" aria-label={text} onClick={(e) => e.currentTarget.parentElement.classList.toggle("active")}>
      <Info size={14} />
    </button>
    <span role="tooltip" className="tooltip">{text}</span>
  </span>;
}
function Empty({ title, description, action, onAction }) {
  return <div className="empty-state">
    <img src="assets/ledger-art.png" alt="" />
    <h2>{title}</h2>
    <p>{description}</p>
    {action && <button className="primary" onClick={onAction}>{action}</button>}
  </div>;
}
export {
  Accordion,
  Empty,
  Field,
  Modal,
  PdfView,
  SwipeRow,
  Tip
};
