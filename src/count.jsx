import React, { useState, useEffect, useRef } from "react";
import { money } from "./engine.js";
const shown = new Map();
function CountMoney({ id, value, format = money, duration = 900 }) {
  const [v, setV] = useState(() => shown.has(id) ? shown.get(id) : value);
  const cur = useRef(v);
  useEffect(() => {
    const from = cur.current, to = value;
    if (from === to) {
      shown.set(id, to);
      return;
    }
    const start = performance.now();
    let frame;
    const step = (now) => {
      const p = Math.min(1, (now - start) / duration), e = 1 - Math.pow(1 - p, 3);
      const n = Math.round(from + (to - from) * e);
      cur.current = n;
      shown.set(id, n);
      setV(n);
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, id]);
  return <span className="count-num">{format(v)}</span>;
}
export {
  CountMoney
};
