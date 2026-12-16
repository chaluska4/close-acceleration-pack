import React from "react";
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { C, CAPTION_Y, SANS, SERIF, VIEW, WIN } from "./theme";
import { Cam, ease, env, rectToWin, toWin } from "./motion";

export type Rect = { x: number; y: number; w: number; h: number };

// ---------------------------------------------------------------- stills
export type StillItem = { file: string; from: number; to: number; fin?: number; fout?: number };

/** The captured app states, stacked on white. Same-page changes crossfade;
 * page changes fade through white (the window background). */
export const Stills: React.FC<{ items: StillItem[]; cam: Cam }> = ({ items, cam }) => {
  const f = useCurrentFrame();
  const k = cam.z * (WIN.w / VIEW.w);
  const tx = -(cam.cx - VIEW.w / 2 / cam.z);
  const ty = -(cam.cy - VIEW.h / 2 / cam.z);
  return (
    <AbsoluteFill style={{ background: C.white }}>
      {items
        .filter((s) => f >= s.from && f < s.to)
        .map((s) => {
          const o = interpolate(f, [s.from, s.from + (s.fin ?? 0.001), s.to - (s.fout ?? 0.001), s.to], [0, 1, 1, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });
          return (
            <Img
              key={s.file + s.from}
              src={staticFile(s.file)}
              style={{
                position: "absolute",
                width: VIEW.w,
                height: VIEW.h,
                transformOrigin: "0 0",
                transform: `scale(${k}) translate(${tx}px, ${ty}px)`,
                opacity: s.fin === undefined && s.fout === undefined ? 1 : o,
              }}
            />
          );
        })}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- window
export const AppWindow: React.FC<{ opacity: number; lift: number; scale: number; children: React.ReactNode }> = ({
  opacity,
  lift,
  scale,
  children,
}) => (
  <div
    style={{
      position: "absolute",
      left: WIN.x,
      top: WIN.y,
      width: WIN.w,
      height: WIN.h,
      borderRadius: 18,
      overflow: "hidden",
      opacity,
      transform: `translateY(${lift}px) scale(${scale})`,
      boxShadow: "0 40px 90px rgba(0,0,0,0.55), 0 0 0 1px rgba(214,180,119,0.22)",
      background: C.white,
    }}
  >
    {children}
  </div>
);

// ---------------------------------------------------------------- spotlight
/** Gold outline around a real on-page element; optional soft dim elsewhere. */
export const Spot: React.FC<{ r: Rect; cam: Cam; from: number; to: number; pad?: number; dim?: number; strong?: boolean; radius?: number }> = ({
  r,
  cam,
  from,
  to,
  pad = 8,
  dim = 0,
  strong = false,
  radius = 10,
}) => {
  const f = useCurrentFrame();
  const o = env(f, from, to, 14, 10);
  if (o <= 0) return null;
  const w = rectToWin({ x: r.x - pad, y: r.y - pad, w: r.w + 2 * pad, h: r.h + 2 * pad }, cam);
  const grow = interpolate(o, [0, 1], [6, 0]);
  return (
    <div
      style={{
        position: "absolute",
        left: w.x - grow,
        top: w.y - grow,
        width: w.w + 2 * grow,
        height: w.h + 2 * grow,
        borderRadius: radius,
        border: `${strong ? 3 : 2}px solid ${C.gold}`,
        opacity: o,
        boxShadow: `${dim ? `0 0 0 4000px rgba(8,14,25,${dim * o})` : ""}${dim ? "," : ""} 0 0 24px rgba(214,180,119,${strong ? 0.35 : 0.18})`,
        pointerEvents: "none",
      }}
    />
  );
};

// ---------------------------------------------------------------- callout
export const Callout: React.FC<{
  anchor: { x: number; y: number }; // content px: the point the leader starts at
  at: { x: number; y: number }; // content px: chip top-left
  cam: Cam;
  from: number;
  to: number;
  value: string;
  label: string;
}> = ({ anchor, at, cam, from, to, value, label }) => {
  const f = useCurrentFrame();
  const o = env(f, from, to, 16, 10);
  if (o <= 0) return null;
  const a = toWin(anchor.x, anchor.y, cam);
  const p = toWin(at.x, at.y, cam);
  const draw = interpolate(f, [from, from + 14], [0, 1], { extrapolateRight: "clamp", easing: ease });
  const chipH = 54;
  const ex = p.x + 18;
  const ey = p.y;
  return (
    <>
      <svg style={{ position: "absolute", inset: 0, overflow: "visible", opacity: o }} width={WIN.w} height={WIN.h}>
        <line x1={a.x} y1={a.y} x2={a.x + (ex - a.x) * draw} y2={a.y + (ey - a.y) * draw} stroke={C.gold} strokeWidth={2} />
        <circle cx={a.x} cy={a.y} r={4.5} fill={C.gold} />
      </svg>
      <div
        style={{
          position: "absolute",
          left: p.x,
          top: p.y,
          height: chipH,
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "0 22px 0 18px",
          background: C.slate,
          borderLeft: `4px solid ${C.gold}`,
          borderRadius: 8,
          boxShadow: "0 12px 30px rgba(8,14,25,0.35)",
          opacity: o,
          transform: `translateY(${interpolate(o, [0, 1], [8, 0])}px)`,
          fontFamily: SANS,
          whiteSpace: "nowrap",
        }}
      >
        <span style={{ color: C.white, fontWeight: 600, fontSize: 28, fontVariantNumeric: "tabular-nums" }}>{value}</span>
        <span style={{ color: C.offWhite, fontWeight: 400, fontSize: 24, opacity: 0.85 }}>{label}</span>
      </div>
    </>
  );
};

// ---------------------------------------------------------------- cursor
export type CursorPath = { f: number; x: number; y: number }[]; // content px
export type Click = number;

/** A calm macOS-style pointer: eased moves along a gentle arc, a small press
 * on click and one restrained ring. Drawn in window space (constant size). */
export const Cursor: React.FC<{ path: CursorPath; clicks: Click[]; cam: Cam; from: number; to: number }> = ({ path, clicks, cam, from, to }) => {
  const f = useCurrentFrame();
  if (f < from || f > to) return null;
  let x = path[0].x;
  let y = path[0].y;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    if (f >= a.f && f <= b.f) {
      const t = ease((f - a.f) / (b.f - a.f));
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const bow = Math.sin(Math.PI * t) * Math.min(40, len * 0.08); // slight natural arc
      x = a.x + dx * t + (-dy / len) * bow;
      y = a.y + dy * t + (dx / len) * bow;
      break;
    }
    if (f > b.f) {
      x = b.x;
      y = b.y;
    }
  }
  const p = toWin(x, y, cam);
  const o = interpolate(f, [from, from + 8, to - 8, to], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const press = clicks.reduce((s, c) => s * interpolate(f, [c - 3, c, c + 5], [1, 0.86, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }), 1);
  return (
    <>
      {clicks.map((c) => {
        const ro = interpolate(f, [c, c + 16], [0.85, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        const rr = interpolate(f, [c, c + 16], [8, 34], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
        if (f < c || ro <= 0) return null;
        return (
          <div
            key={c}
            style={{ position: "absolute", left: p.x - rr, top: p.y - rr, width: rr * 2, height: rr * 2, borderRadius: "50%", border: `2px solid ${C.gold}`, opacity: ro }}
          />
        );
      })}
      <svg
        width={30}
        height={38}
        viewBox="0 0 30 38"
        style={{ position: "absolute", left: p.x - 3, top: p.y - 2, opacity: o, transform: `scale(${press})`, transformOrigin: "3px 2px", filter: "drop-shadow(0 3px 6px rgba(0,0,0,0.35))" }}
      >
        <path d="M3 2 L3 29 L10 22.5 L14.6 33.5 L19.2 31.6 L14.7 20.8 L24 20.8 Z" fill={C.white} stroke={C.slate} strokeWidth={1.8} strokeLinejoin="round" />
      </svg>
    </>
  );
};

// ---------------------------------------------------------------- captions
export type Seg = string | { gold: string };
const render = (segs: Seg[]) => segs.map((s, i) => (typeof s === "string" ? <span key={i}>{s}</span> : <span key={i} style={{ color: C.gold }}>{s.gold}</span>));

export const Caption: React.FC<{ from: number; to: number; text: Seg[] }> = ({ from, to, text }) => {
  const f = useCurrentFrame();
  const o = env(f, from, to, 14, 10);
  if (o <= 0) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: CAPTION_Y + 22,
        textAlign: "center",
        fontFamily: SANS,
        fontWeight: 600,
        fontSize: 54,
        letterSpacing: -0.7,
        color: C.offWhite,
        opacity: o,
        transform: `translateY(${interpolate(o, [0, 1], [10, 0])}px)`,
      }}
    >
      {render(text)}
    </div>
  );
};

export const SubCaption: React.FC<{ from: number; to: number; text: Seg[] }> = ({ from, to, text }) => {
  const f = useCurrentFrame();
  const o = env(f, from, to, 14, 10);
  if (o <= 0) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: CAPTION_Y + 96,
        textAlign: "center",
        fontFamily: SANS,
        fontWeight: 500,
        fontSize: 34,
        color: "#B9C1CE",
        fontVariantNumeric: "tabular-nums",
        opacity: o,
      }}
    >
      {render(text)}
    </div>
  );
};

/** Centered serif statement on navy (opening, interstitial). */
export const Statement: React.FC<{ from: number; to: number; text: Seg[]; size?: number; rule?: boolean }> = ({ from, to, text, size = 84, rule = true }) => {
  const f = useCurrentFrame();
  const o = env(f, from, to, 18, 12);
  if (o <= 0) return null;
  const ruleW = interpolate(f, [from + 8, from + 34], [0, 120], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: o }}>
      <div
        style={{
          fontFamily: SERIF,
          fontWeight: 500,
          fontSize: size,
          color: C.offWhite,
          letterSpacing: -0.5,
          transform: `translateY(${interpolate(o, [0, 1], [14, 0])}px)`,
          fontVariantNumeric: "lining-nums tabular-nums",
        }}
      >
        {render(text)}
      </div>
      {rule ? <div style={{ marginTop: 34, height: 2, width: ruleW, background: C.gold, opacity: 0.85 }} /> : null}
    </AbsoluteFill>
  );
};

/** "Financial data → Analysis → Excel reports", staggered. */
export const Flow: React.FC<{ from: number; to: number; steps: string[] }> = ({ from, to, steps }) => {
  const f = useCurrentFrame();
  const o = env(f, from, to, 12, 10);
  if (o <= 0) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: CAPTION_Y + 26,
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        gap: 26,
        fontFamily: SANS,
        fontWeight: 600,
        fontSize: 48,
        color: C.offWhite,
        opacity: o,
      }}
    >
      {steps.map((s, i) => {
        const si = interpolate(f, [from + i * 9, from + i * 9 + 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
        return (
          <React.Fragment key={s}>
            {i > 0 ? <span style={{ color: C.gold, opacity: si, fontWeight: 400 }}>→</span> : null}
            <span style={{ opacity: si, transform: `translateY(${(1 - si) * 8}px)` }}>{s}</span>
          </React.Fragment>
        );
      })}
    </div>
  );
};
