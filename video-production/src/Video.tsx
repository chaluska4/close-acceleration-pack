import React from "react";
import { AbsoluteFill, Audio, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import manifest from "../public/capture/manifest.json";
import { AppWindow, Callout, Caption, Cursor, Flow, Spot, Statement, Stills, SubCaption } from "./components";
import type { Rect, StillItem } from "./components";
import { cameraAt, CamKey, ease } from "./motion";
import { C, SANS, SERIF } from "./theme";

// Every rectangle below comes from the capture manifest (measured on the real
// app), never typed in. Every figure in captions was read from the app/workbook
// during capture and is checked by scripts/verify-facts.mjs before rendering.
const shots = manifest.shots as Record<string, { file: string; rects: Record<string, Rect>; bars?: Rect[] }>;
const R = (shot: string, key: string) => shots[shot].rects[key];
const center = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const bars = shots["05-bridge"].bars!;
// Recharts draws each step twice (an invisible base, then the visible bar);
// the visible ones are the last nine: Budget, Sales, COGS, ... , Actual.
const vis = bars.slice(bars.length - 9);
const [barBudget, barSales, barCogs] = vis;
const barActual = vis[8];
// Outline = the value label + its bar, so the gold line never crosses a figure.
const withLabel = (bar: Rect, lbl: Rect): Rect => {
  const top = Math.min(bar.y, lbl.y) - 3;
  const left = Math.min(bar.x, lbl.x) - 3;
  const right = Math.max(bar.x + bar.w, lbl.x + lbl.w) + 3;
  return { x: left, y: top, w: right - left, h: bar.y + bar.h - top };
};
const bBudget = withLabel(barBudget, R("05-bridge", "lblBudget"));
const bSales = withLabel(barSales, R("05-bridge", "lblSales"));
const bCogs = withLabel(barCogs, R("05-bridge", "lblCogs"));
const bActual = withLabel(barActual, R("05-bridge", "lblActual"));

// ------------------------------------------------------------------ timeline (frames @30fps)
const FULL = { cx: 720, cy: 405, z: 1 };
// Every framing is top-aligned (cy = 405 / z) so no line of text is ever cut by the window edge.
// z = 810/643: the bottom edge lands in a measured text-free band on every overview state.
const FOCUS = { cx: 720, cy: 321.5, z: 1.2597 }; // finding card, actions and exact amounts
const BRIDGE = { cx: 720, cy: 311.5, z: 1.3 };
const OUTS = { cx: 720, cy: 324, z: 1.25 };
const BOOK = { cx: 626, cy: 352.2, z: 1.15 };

// Page changes: the old page fades out over 5 frames, the camera cuts on the
// frame the new page starts, and the new page fades in over 8 — a brief soft dip, never a blank frame.
const camKeys: CamKey[] = [
  { f: 0, ...FULL },
  { f: 362, ...FULL },
  { f: 398, ...FOCUS }, // S3: focus on the finding (then hold: nothing moves while figures are read)
  { f: 645, ...FOCUS },
  { f: 646, ...BRIDGE }, // page change → variance bridge
  { f: 940, ...BRIDGE },
  { f: 941, ...FOCUS }, // window hidden for the interstitial
  { f: 1434, ...FOCUS },
  { f: 1435, ...OUTS }, // page change → reports
  { f: 1528, ...OUTS },
  { f: 1529, ...BOOK }, // → the downloaded workbook
];

// Later items draw on top; a crossfading still always fades in over one that is still fully visible.
const stills: StillItem[] = [
  { file: shots["01-sample"].file, from: 150, to: 236 },
  { file: shots["01-sample-hover"].file, from: 236, to: 250 },
  { file: shots["02-running"].file, from: 250, to: 272 }, // the real progress state
  { file: shots["03-example"].file, from: 264, to: 496, fin: 8 },
  { file: shots["03-example-hover-exact"].file, from: 478, to: 496 },
  { file: shots["04-exact"].file, from: 490, to: 646, fin: 6, fout: 5 },
  { file: shots["04-exact-hover-explain"].file, from: 628, to: 646, fout: 5 },
  { file: shots["05-bridge"].file, from: 646, to: 945, fin: 8 },
  { file: shots["06-example-again"].file, from: 945, to: 1056 },
  { file: shots["06-example-hover-simulate"].file, from: 1056, to: 1070 },
  { file: shots["07-running"].file, from: 1070, to: 1092 }, // the real progress state
  { file: shots["08-compare"].file, from: 1084, to: 1435, fin: 8, fout: 5 },
  { file: shots["08-compare-hover-view"].file, from: 1421, to: 1435, fout: 5 },
  { file: shots["09-outputs"].file, from: 1435, to: 1529, fin: 8, fout: 5 },
  { file: shots["09-outputs-hover-download"].file, from: 1506, to: 1529, fout: 5 },
  { file: shots["10-workbook"].file, from: 1529, to: 1800, fin: 10 },
];

const P = (r: Rect, dx = 0, dy = 0) => ({ x: r.x + r.w / 2 + dx, y: r.y + r.h / 2 + dy });
const runBtn = P(R("01-sample", "runExample"));
const exactSum = { x: R("03-example", "exactSummary").x + 96, y: center(R("03-example", "exactSummary")).y };
const explainBtn = P(R("04-exact", "explain"));
const simBtn = P(R("06-example-again", "simulate"));
const viewBtn = P(R("08-compare", "viewRevised"));
const dlBtn = P(R("09-outputs", "dlVariance"));

// Window visibility: in for S2–S4, out for the interstitial, in again, out for the close.
function windowState(f: number) {
  const a = interpolate(f, [148, 180, 922, 944, 1002, 1026, 1672, 1694], [0, 1, 1, 0, 0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: ease,
  });
  return { opacity: a, lift: (1 - a) * 36, scale: 0.97 + 0.03 * a };
}

export const Main: React.FC = () => {
  const f = useCurrentFrame();
  const cam = cameraAt(f, camKeys);
  const w = windowState(f);
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 42%, #0E182A 0%, ${C.navy} 62%)` }}>
      <Audio src={staticFile("music.wav")} />

      {/* S1 — the business problem */}
      <Statement from={-6} to={76} text={["Month-end reporting is ready."]} />
      <Statement from={74} to={150} text={["A ", { gold: "late invoice" }, " arrives."]} />

      {/* App window (S2–S7) */}
      {w.opacity > 0 ? (
        <AppWindow {...w}>
          <Stills items={stills} cam={cam} />
          {/* S3 — the finding, then the exact amounts */}
          <Spot r={R("03-example", "heading")} cam={cam} from={402} to={492} pad={10} dim={0.32} strong />
          <Spot r={R("04-exact", "dl")} cam={cam} from={534} to={630} pad={10} />
          <Spot r={R("04-exact", "gap")} cam={cam} from={548} to={630} pad={4} dim={0.22} strong radius={6} />
          {/* S4 — the bridge */}
          <Spot r={bBudget} cam={cam} from={668} to={930} pad={4} radius={4} />
          <Spot r={bSales} cam={cam} from={690} to={930} pad={4} radius={4} strong />
          <Callout anchor={P(barSales, 0, barSales.h / 2 + 8)} at={{ x: barSales.x - 20, y: 298 }} cam={cam} from={694} to={930} value="$83,268" label="revenue shortfall" />
          <Spot r={bCogs} cam={cam} from={738} to={930} pad={4} radius={4} strong />
          <Callout anchor={P(barCogs, barCogs.w / 2 + 8, 0)} at={{ x: 640, y: 262 }} cam={cam} from={742} to={930} value="$27,549" label="lower product costs, in dollars" />
          <Spot r={bActual} cam={cam} from={776} to={930} pad={4} radius={4} />
          <Spot r={{ ...R("05-bridge", "recon"), w: 330 }} cam={cam} from={812} to={930} pad={6} strong radius={6} />
          {/* S6 — original vs revised */}
          <Spot r={R("08-compare", "rowMarketing")} cam={cam} from={1118} to={1292} pad={2} radius={4} />
          <Spot r={R("08-compare", "rowOI")} cam={cam} from={1148} to={1292} pad={2} radius={4} strong dim={0.22} />
          <Spot r={R("08-compare", "rowVar")} cam={cam} from={1178} to={1292} pad={2} radius={4} />
          <Spot r={R("08-compare", "gpLine")} cam={cam} from={1298} to={1414} pad={8} strong dim={0.22} radius={6} />
          {/* S7 — the three generated workbooks, then the downloaded one */}
          <Spot r={R("09-outputs", "variance")} cam={cam} from={1456} to={1530} pad={0} radius={6} />
          <Spot r={R("09-outputs", "kpi")} cam={cam} from={1464} to={1530} pad={0} radius={6} />
          <Spot r={R("09-outputs", "close")} cam={cam} from={1472} to={1530} pad={0} radius={6} />
          <Spot r={R("10-workbook", "mkRow")} cam={cam} from={1560} to={1684} pad={0} radius={2} />
          <Spot r={R("10-workbook", "oiRow")} cam={cam} from={1572} to={1684} pad={0} radius={2} strong dim={0.2} />
          <Spot r={{ x: 0, y: R("10-workbook", "fx").y, w: 300, h: R("10-workbook", "fx").h }} cam={cam} from={1584} to={1684} pad={0} radius={2} strong />

          {/* Cursor: one per interaction, always ending on the real button */}
          <Cursor cam={cam} from={204} to={262} path={[{ f: 206, x: 760, y: 610 }, { f: 240, ...runBtn }]} clicks={[248]} />
          <Cursor
            cam={cam}
            from={450}
            to={646}
            path={[{ f: 452, x: 760, y: 600 }, { f: 482, ...exactSum }, { f: 604, ...exactSum }, { f: 634, ...explainBtn }]}
            clicks={[490, 642]}
          />
          <Cursor cam={cam} from={1030} to={1084} path={[{ f: 1032, x: 820, y: 600 }, { f: 1060, ...simBtn }]} clicks={[1068]} />
          <Cursor cam={cam} from={1392} to={1435} path={[{ f: 1394, x: 760, y: 520 }, { f: 1424, ...viewBtn }]} clicks={[1432]} />
          <Cursor cam={cam} from={1474} to={1529} path={[{ f: 1476, x: 760, y: 520 }, { f: 1510, ...dlBtn }]} clicks={[1520]} />
        </AppWindow>
      ) : null}

      {/* S2 — the solution */}
      <Caption from={176} to={292} text={["One workflow for month-end reporting."]} />
      <SubCaption from={186} to={292} text={["Beacon Outdoor Goods is fictional · all figures are synthetic"]} />
      <Flow from={296} to={364} steps={["Financial data", "Analysis", "Excel reports"]} />
      {/* S3 */}
      <Caption from={372} to={630} text={["Identify financial performance gaps ", { gold: "automatically" }, "."]} />
      <SubCaption from={540} to={630} text={["Actual $108,859.17 · Budget $167,380.43 · Variance −$58,521.26"]} />
      {/* S4 */}
      <Caption from={662} to={806} text={["See what drove the variance."]} />
      <Caption from={808} to={932} text={["Every dollar ", { gold: "reconciled" }, "."]} />
      <SubCaption from={816} to={932} text={["Budget to actual bridge · difference $0.00"]} />
      {/* S5 — the late invoice */}
      <Statement from={942} to={1006} size={72} text={["An additional ", { gold: "$1,000" }, " marketing invoice."]} />
      <Caption from={1012} to={1100} text={["Simulate the late invoice."]} />
      <SubCaption from={1018} to={1100} text={["A $1,000 adjustment to December marketing expense"]} />
      {/* S6 — automated recalculation */}
      <Caption from={1104} to={1294} text={["One adjustment. ", { gold: "Updated" }, " financial results."]} />
      <SubCaption from={1150} to={1294} text={["Operating income $108,859.17 → $107,859.17"]} />
      <Caption from={1298} to={1416} text={["Gross profit remains unchanged."]} />
      <SubCaption from={1304} to={1416} text={["$326,365.86 before and after · marketing sits below gross profit"]} />
      {/* S7 — management-ready outputs */}
      <Caption from={1446} to={1680} text={["Updated reports. ", { gold: "No manual rekeying" }, "."]} />
      <SubCaption from={1452} to={1540} text={["Variance Analysis · KPI Dashboard · Close Checklist"]} />
      <SubCaption from={1556} to={1680} text={["Revised workbook · December operating income $107,859.17"]} />

      {/* S8 — closing brand sequence */}
      <Closing />
    </AbsoluteFill>
  );
};

const Closing: React.FC = () => {
  const f = useCurrentFrame();
  const all = interpolate(f, [1690, 1712, 1776, 1798], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  if (all <= 0) return null;
  const step = (d: number) => interpolate(f, [1690 + d, 1712 + d], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  const rise = (d: number) => ({ opacity: step(d), transform: `translateY(${(1 - step(d)) * 10}px)` });
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: all }}>
      <Img src={staticFile("brand/CH.svg")} style={{ height: 118, ...rise(0) }} />
      <div style={{ marginTop: 40, fontFamily: SERIF, fontWeight: 500, fontSize: 70, color: C.offWhite, letterSpacing: -0.5, ...rise(6) }}>
        Close Acceleration Pack <span style={{ color: C.gold }}>V2.0</span>
      </div>
      <div style={{ marginTop: 18, fontFamily: SANS, fontSize: 32, color: C.muted, ...rise(10) }}>Automating month-end financial reporting.</div>
      <div style={{ marginTop: 44, height: 1.5, width: 180 * step(12), background: C.gold, opacity: 0.8 }} />
      <div style={{ marginTop: 40, fontFamily: SANS, fontSize: 30, color: C.offWhite, fontWeight: 600, ...rise(16) }}>Colin Haluska</div>
      <div style={{ marginTop: 10, fontFamily: SANS, fontSize: 25, color: C.muted, ...rise(18) }}>
        Corporate Finance &amp; FP&amp;A <span style={{ color: C.gold, margin: "0 12px" }}>·</span> colinhaluska.com
      </div>
    </AbsoluteFill>
  );
};

/** LinkedIn thumbnail: brand left, the real revised comparison right. */
export const Thumbnail: React.FC = () => {
  const r = shots["08-compare"].rects.card;
  const k = 0.98; // whole card inside the frame (source is 2x: stays sharp)
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at 70% 45%, #0F1A2D 0%, ${C.navy} 65%)` }}>
      <div style={{ position: "absolute", left: 100, top: 0, bottom: 0, width: 600, display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <Img src={staticFile("brand/CH.svg")} style={{ height: 84, alignSelf: "flex-start" }} />
        <div style={{ marginTop: 46, fontFamily: SERIF, fontWeight: 500, fontSize: 78, lineHeight: 1.04, color: C.offWhite, letterSpacing: -1 }}>
          Close Acceleration Pack <span style={{ color: C.gold }}>V2.0</span>
        </div>
        <div style={{ marginTop: 34, height: 2, width: 140, background: C.gold }} />
        <div style={{ marginTop: 32, fontFamily: SANS, fontSize: 36, lineHeight: 1.3, color: C.offWhite, fontWeight: 500 }}>
          Automating month-end financial reporting.
        </div>
        <div style={{ marginTop: 22, fontFamily: SANS, fontSize: 26, color: C.muted }}>Colin Haluska · Corporate Finance &amp; FP&amp;A</div>
      </div>
      <div
        style={{
          position: "absolute",
          left: 1920 - 70 - r.w * k,
          top: 540 - (r.h * k) / 2,
          width: r.w * k,
          height: r.h * k,
          overflow: "hidden",
          borderRadius: 16,
          boxShadow: "0 40px 90px rgba(0,0,0,0.55), 0 0 0 1px rgba(214,180,119,0.3)",
        }}
      >
        <Img
          src={staticFile(shots["08-compare"].file)}
          style={{ position: "absolute", width: 1440 * k, height: 810 * k, left: -r.x * k, top: -r.y * k }}
        />
      </div>
    </AbsoluteFill>
  );
};

