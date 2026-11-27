import React, { useState, useEffect, useRef } from "react";
import { Sparkles, X, ChevronRight } from "https://esm.sh/lucide-react@0.468.0?external=react";
import { motion, AnimatePresence, useReducedMotion } from "https://esm.sh/framer-motion@11.15.0?external=react,react-dom";
import { Modal } from "./ui.jsx";
import { t } from "./i18n.js";
import { playSfx } from "./sfx.js";
const NOTICE_MS = 1e4;
function LedgerNotice({ notice, onDismiss, onAsk }) {
  const [open, setOpen] = useState(false), [visible, setVisible] = useState(true), [hovered, setHovered] = useState(false), [focused, setFocused] = useState(false), [dragging, setDragging] = useState(false);
  const reduced = useReducedMotion(), moved = useRef(false), dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;
  const dismiss = () => setVisible(false);
  useEffect(() => {
    try {
      navigator.vibrate && navigator.vibrate([35, 90, 35]);
    } catch (e) {
    }
    try {
      playSfx(notice.sound || "pop", 0.5);
    } catch (e) {
    }
  }, []);
  useEffect(() => {
    if (!visible || open || hovered || focused || dragging) return;
    const timer = setTimeout(dismiss, NOTICE_MS);
    return () => clearTimeout(timer);
  }, [visible, open, hovered, focused, dragging]);
  return <>
    <AnimatePresence onExitComplete={() => {
      if (!visible) dismissRef.current();
    }}>
      {visible && <motion.aside className="ledger-notice" role="status" aria-live="polite" initial={{ x: "-50%", y: reduced ? 0 : -28, opacity: 0, scale: reduced ? 1 : 0.97 }} animate={{ x: "-50%", y: 0, opacity: 1, scale: 1, filter: "blur(0px)" }} exit={{ x: "-50%", y: reduced ? 0 : -100, opacity: 0, scale: reduced ? 1 : 0.96, filter: reduced ? "blur(0px)" : "blur(3px)" }} transition={{ duration: reduced ? 0.15 : 0.38, ease: [0.22, 1, 0.36, 1] }} drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.8, bottom: 0.03 }} dragMomentum={false} onPointerDownCapture={() => {
          moved.current = false;
        }} onDragStart={() => {
          moved.current = true;
          setDragging(true);
        }} onDragEnd={(e, info) => {
          setDragging(false);
          if (info.offset.y < -45 || info.offset.y < -12 && info.velocity.y < -450) dismiss();
        }} onClickCapture={(e) => {
          if (moved.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocusCapture={() => setFocused(true)} onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
        }}>
        <Sparkles size={19} />
        <button className="ledger-notice-text" onClick={() => setOpen(true)}>
          <strong>{notice.title}</strong>
          <span>{notice.body}</span>
          <small>{t("View explanation")}{" "}<ChevronRight size={11} /></small>
        </button>
        <button className="ledger-notice-close" aria-label={t("Close notification")} onClick={dismiss}>
          <X size={17} />
        </button>
      </motion.aside>}
    </AnimatePresence>
    {open && <Modal title={t("Your assistant")} onClose={() => setOpen(false)}>
      <div className="ledger-notice-details">
        <h3>{notice.title}</h3>
        <p>{notice.body}</p>
        <p>{notice.details}</p>
        <button className="primary" onClick={() => {
        setOpen(false);
        onAsk();
        dismiss();
      }}>
          {t("Ask the AI assistant")}
        </button>
      </div>
    </Modal>}
  </>;
}
export {
  LedgerNotice as default
};
