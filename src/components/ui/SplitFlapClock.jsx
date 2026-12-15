import { useEffect, useRef, useState } from "react";

const FLAP_W = 24;
const FLAP_H = 34;
const FLAP_HALF = FLAP_H / 2;

const ALPHA = ["012", "0123456789", "012345", "0123456789", "012345", "0123456789"];
const TICK = 0.36;
const STEP = 0.055;
const LAST = 0.24;
const BOUNCE_TICK = 14;
const BOUNCE_LAST = 12;
const CASCADE = 0.05;

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

class Reel {
  constructor(alpha, init) {
    this.alpha = alpha;
    this.base = init;
    this.cur = init;
    this.tcur = 0;
    this.flips = [];
  }

  push(tm, target, kind) {
    if (target === this.cur) return;
    const path = [];
    for (let c = this.cur; c !== target; ) {
      c = this.alpha[(this.alpha.indexOf(c) + 1) % this.alpha.length];
      path.push(c);
    }
    let t = Math.max(tm, this.tcur);
    if (kind === "tick" && path.length === 1) {
      this.flips.push({ st: t, d: TICK, a: this.cur, b: path[0], bounce: BOUNCE_TICK });
      t += TICK;
    } else {
      let prev = this.cur;
      path.forEach((c, j) => {
        const last = j === path.length - 1;
        const d = last ? LAST : STEP;
        this.flips.push({ st: t, d, a: prev, b: c, bounce: last ? BOUNCE_LAST : 0 });
        t += d;
        prev = c;
      });
    }
    this.cur = target;
    this.tcur = t;
  }

  state(t) {
    let ch = this.base;
    for (const f of this.flips) {
      if (t < f.st) break;
      if (t < f.st + f.d) return { kind: "flip", a: f.a, b: f.b, p: (t - f.st) / f.d, bounce: f.bounce };
      ch = f.b;
    }
    return { kind: "static", ch };
  }

  prune(t) {
    while (this.flips.length && this.flips[0].st + this.flips[0].d < t) {
      this.base = this.flips.shift().b;
    }
  }
}

function flapAngle(p, bounce) {
  const f = 0.8;
  return p < f ? 180 * (p / f) ** 1.6 : 180 - bounce * Math.sin((Math.PI * (p - f)) / (1 - f));
}

function quadMatrix(w, h, q) {
  const [[x0, y0], [x1, y1], [x3, y3], [x2, y2]] = q;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den;
  const hh = (dx1 * dy3 - dx3 * dy1) / den;
  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + hh * x3;
  const c = x0;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + hh * y3;
  const f = y0;
  const m = [a / w, b / h, c, d / w, e / h, f, g / w, hh / h, 1];
  return `matrix3d(${m[0]}, ${m[3]}, 0, ${m[6]}, ${m[1]}, ${m[4]}, 0, ${m[7]}, 0, 0, 1, 0, ${m[2]}, ${m[5]}, 0, ${m[8]})`;
}

function flipParts(th) {
  const k = 0.28;
  const r = (th * Math.PI) / 180;
  const dw = FLAP_W * 0.055 * Math.sin(r);
  const hh = Math.max(1, Math.round(FLAP_HALF * Math.abs(Math.cos(r))));
  if (th < 90) {
    return {
      falling: true,
      topShade: 1 - k * 0.75 * (1 - th / 90),
      botShade: 1,
      flapShade: 1 - (k * th) / 90,
      quad: [
        [-dw / 2, FLAP_HALF - hh],
        [FLAP_W + dw / 2, FLAP_HALF - hh],
        [0, FLAP_HALF],
        [FLAP_W, FLAP_HALF],
      ],
    };
  }
  return {
    falling: false,
    topShade: 1,
    botShade: 1 - k * 0.75 * ((th - 90) / 90) * (th < 179 ? 1 : 0),
    flapShade: 1 - (k * (180 - th)) / 90,
    quad: [
      [0, FLAP_HALF],
      [FLAP_W, FLAP_HALF],
      [-dw / 2, FLAP_HALF + hh],
      [FLAP_W + dw / 2, FLAP_HALF + hh],
    ],
  };
}

function hhmmss(date) {
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((v) => String(v).padStart(2, "0"))
    .join("");
}

function Tile({ ch }) {
  return (
    <div className="sf-tile">
      <div className="sf-tile-face" />
      <span className="sf-digit">{ch}</span>
      <i className="sf-dash" />
    </div>
  );
}

function Half({ ch, lower, shade = 1, transform }) {
  const style = { top: lower ? FLAP_HALF : 0 };
  if (shade < 0.999) style.filter = `brightness(${shade.toFixed(3)})`;
  if (transform) {
    style.top = 0;
    style.transform = transform;
  }
  return (
    <div className="sf-half" style={style}>
      <div style={{ position: "absolute", top: lower ? -FLAP_HALF : 0 }}>
        <Tile ch={ch} />
      </div>
    </div>
  );
}

function FlapCell({ state }) {
  let body;
  if (state.kind === "static") {
    body = <Tile ch={state.ch} />;
  } else {
    const th = flapAngle(state.p, state.bounce);
    const f = flipParts(th);
    const flap = quadMatrix(FLAP_W, FLAP_HALF, f.quad);
    body = f.falling ? (
      <>
        <Half ch={state.b} shade={f.topShade} />
        <Half ch={state.a} lower />
        <Half ch={state.a} shade={f.flapShade} transform={flap} />
      </>
    ) : (
      <>
        <Half ch={state.b} />
        <Half ch={state.a} lower shade={f.botShade} />
        <Half ch={state.b} lower shade={f.flapShade} transform={flap} />
      </>
    );
  }
  return (
    <div className="sf-cell">
      {body}
      <i className="sf-hinge" />
      <i className="sf-hinge-hi" />
      <i className="sf-pin sf-pin-l" />
      <i className="sf-pin sf-pin-r" />
    </div>
  );
}

export default function SplitFlapClock({ className = "" }) {
  const reduced = prefersReducedMotion();
  const [frame, setFrame] = useState(() => {
    const now = new Date();
    const digits = hhmmss(now);
    return {
      now,
      cells: digits.split("").map((ch) => ({ kind: "static", ch })),
      colon: 1,
    };
  });

  const reelsRef = useRef(null);

  useEffect(() => {
    if (reduced) {
      const id = setInterval(() => {
        const now = new Date();
        setFrame({
          now,
          cells: hhmmss(now)
            .split("")
            .map((ch) => ({ kind: "static", ch })),
          colon: 1,
        });
      }, 1000);
      return () => clearInterval(id);
    }

    const originMs = Math.floor(Date.now() / 1000) * 1000;
    const initStr = hhmmss(new Date(originMs));
    const reels = ALPHA.map((a) => new Reel(a, "0"));
    for (let i = 0; i < 6; i++) {
      reels[i].push(CASCADE * i, initStr[i], "cascade");
    }
    reelsRef.current = reels;

    let lastK = 0;
    let raf = 0;
    const tick = () => {
      const nowMs = Date.now();
      const t = (nowMs - originMs) / 1000;
      const wholeSec = Math.floor(t);
      if (wholeSec > lastK) {
        if (wholeSec - lastK > 5) lastK = wholeSec - 1;
        for (let k = lastK + 1; k <= wholeSec; k++) {
          const s = hhmmss(new Date(originMs + k * 1000));
          for (let i = 0; i < 6; i++) {
            reels[i].push(k, s[i], "tick");
          }
          lastK = k;
        }
      }
      for (const r of reels) r.prune(t - 1);
      const colon = Math.exp(-(t - Math.floor(t)) * 3) * 0.6 + 0.4;
      setFrame({
        now: new Date(nowMs),
        cells: reels.map((r) => r.state(t)),
        colon,
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced]);

  const weekday = frame.now
    .toLocaleDateString(undefined, { weekday: "short" })
    .toUpperCase();
  const month = frame.now
    .toLocaleDateString(undefined, { month: "short" })
    .toUpperCase();
  const day = String(frame.now.getDate()).padStart(2, "0");
  const year = frame.now.getFullYear();
  const fullDateLabel = `${weekday}, ${month} ${day}, ${year}`;
  const timeString = hhmmss(frame.now).replace(/(\d{2})(?=\d)/g, "$1:");

  return (
    <div className={`sf-clock ${className}`}>
      <div className="sf-date" aria-label={fullDateLabel}>
        <span className="sf-date-day">{weekday}</span>
        <span className="sf-date-tile">
          <span className="sf-date-month">{month}</span>
          <span className="sf-date-num">{day}</span>
        </span>
        <span className="sf-date-year">{year}</span>
      </div>
      <time className="sf-well" dateTime={frame.now.toISOString()} aria-label={timeString}>
        <FlapCell state={frame.cells[0]} />
        <FlapCell state={frame.cells[1]} />
        <span className="sf-colons" style={{ opacity: frame.colon }} aria-hidden="true">
          <i className="sf-colon" />
          <i className="sf-colon" />
        </span>
        <FlapCell state={frame.cells[2]} />
        <FlapCell state={frame.cells[3]} />
        <span className="sf-colons" style={{ opacity: frame.colon }} aria-hidden="true">
          <i className="sf-colon" />
          <i className="sf-colon" />
        </span>
        <FlapCell state={frame.cells[4]} />
        <FlapCell state={frame.cells[5]} />
      </time>
    </div>
  );
}
