import { Easing, interpolate } from "remotion";
import { S0, VIEW, WIN } from "./theme";

// One easing everywhere: a calm ease-in-out, no overshoot.
export const ease = Easing.bezier(0.45, 0, 0.2, 1);

export type Cam = { cx: number; cy: number; z: number };
export type CamKey = Cam & { f: number };

/** Keep the camera inside the captured page: never reveal an edge. */
export const clampCam = (c: Cam): Cam => {
  const hw = VIEW.w / 2 / c.z;
  const hh = VIEW.h / 2 / c.z;
  return { z: c.z, cx: Math.min(Math.max(c.cx, hw), VIEW.w - hw), cy: Math.min(Math.max(c.cy, hh), VIEW.h - hh) };
};

/** Piecewise camera: eases between consecutive keys, holds outside them.
 * Two keys one frame apart make a cut (used only while the window is white). */
export function cameraAt(f: number, keys: CamKey[]): Cam {
  if (f <= keys[0].f) return clampCam(keys[0]);
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (f >= a.f && f <= b.f) {
      const t = b.f === a.f ? 1 : ease((f - a.f) / (b.f - a.f));
      // interpolate zoom in log space so the motion feels uniform
      const z = Math.exp(Math.log(a.z) + (Math.log(b.z) - Math.log(a.z)) * t);
      const A = clampCam(a);
      const B = clampCam(b);
      return { z, cx: A.cx + (B.cx - A.cx) * t, cy: A.cy + (B.cy - A.cy) * t };
    }
  }
  return clampCam(keys[keys.length - 1]);
}

/** Content (page CSS px) -> window-local px, for overlays drawn above the page. */
export function toWin(x: number, y: number, cam: Cam) {
  const k = cam.z * S0;
  return { x: (x - (cam.cx - VIEW.w / 2 / cam.z)) * k, y: (y - (cam.cy - VIEW.h / 2 / cam.z)) * k };
}
export const rectToWin = (r: { x: number; y: number; w: number; h: number }, cam: Cam) => {
  const p = toWin(r.x, r.y, cam);
  const k = cam.z * S0;
  return { x: p.x, y: p.y, w: r.w * k, h: r.h * k };
};
export const winToFrame = (p: { x: number; y: number }) => ({ x: p.x + WIN.x, y: p.y + WIN.y });

/** 0→1→0 envelope for an element visible on [from, to]. */
export const env = (f: number, from: number, to: number, fin = 12, fout = 10) =>
  interpolate(f, [from, from + fin, to - fout, to], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: ease,
  });
