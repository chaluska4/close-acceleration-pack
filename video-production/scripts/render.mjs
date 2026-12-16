// One command from captures to deliverables.
//   node scripts/render.mjs            final (CRF 16) + silent + thumbnail + review frames + contact sheet
//   node scripts/render.mjs --draft    quicker draft (CRF 23) and review frames only
//   node scripts/render.mjs --deliver  also copy finished files to ~/Desktop/Close-Acceleration-Pack-V2-Video
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statfsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const OUT = join(ROOT, "out");
const draft = process.argv.includes("--draft");
const deliver = process.argv.includes("--deliver");
const run = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, stdio: "inherit" });
const remotion = (...args) => run("npx", ["remotion", ...args]);

// Disk guard: never start a render that could fill the disk.
const fs = statfsSync(ROOT);
const freeGB = (fs.bavail * fs.bsize) / 1e9;
console.log(`free disk: ${freeGB.toFixed(1)} GB`);
if (freeGB < 2) throw new Error("Less than 2 GB free: not rendering.");

const HS =
  process.env.REMOTION_BROWSER ??
  ["1259", "1223", "1208"]
    .map((v) => join(homedir(), `Library/Caches/ms-playwright/chromium_headless_shell-${v}/chrome-headless-shell-mac-arm64/chrome-headless-shell`))
    .find(existsSync);
const common = ["--browser-executable", HS, "--log", "error"];

run("node", ["scripts/verify-facts.mjs"]);
mkdirSync(OUT, { recursive: true });

const main = join(OUT, draft ? "draft.mp4" : "Close-Acceleration-Pack-V2.mp4");
remotion(
  "render", "src/index.ts", "Main", main, ...common, "--concurrency", "2",
  "--codec", "h264", "--crf", draft ? "23" : "16", "--pixel-format", "yuv420p",
  // PNG frames keep the output TV-range yuv420p (JPEG frames yield full-range yuvj420p); BT.709 is the HD/web standard.
  "--image-format", "png", "--color-space", "bt709",
  "--audio-codec", "aac", "--audio-bitrate", "192k", "--x264-preset", draft ? "veryfast" : "slow",
);

// Review frames: every 3 s plus each major transition (seconds).
const frames = join(OUT, "frames");
rmSync(frames, { recursive: true, force: true });
mkdirSync(frames);
const marks = [...Array.from({ length: 20 }, (_, i) => i * 3), 2.6, 5.4, 8.3, 8.9, 12.5, 16.5, 19, 21.6, 23.5, 25.5, 28, 31.6, 33.8, 35.7, 36.4, 38.5, 41, 44.5, 48.5, 51.6, 53.5, 55.5, 57.5, 59.0, 59.9];
for (const s of [...new Set(marks)].sort((a, b) => a - b)) {
  const name = join(frames, `t${s.toFixed(1).padStart(4, "0")}.jpg`);
  remotion("ffmpeg", "-loglevel", "error", "-y", "-ss", String(s), "-i", main, "-frames:v", "1", "-q:v", "3", name);
}

// Lightweight contact sheet: the every-3-seconds frames, 5 across, 384px tiles.
const sheet = join(OUT, "Contact-Sheet.jpg");
const every3 = Array.from({ length: 20 }, (_, i) => join(frames, `t${(i * 3).toFixed(1).padStart(4, "0")}.jpg`));
run(join(ROOT, "..", ".venv", "bin", "python"), ["scripts/contact_sheet.py", sheet, "5", "384", ...every3]);

if (!draft) {
  remotion("ffmpeg", "-loglevel", "error", "-y", "-i", main, "-an", "-c:v", "copy", "-movflags", "+faststart", join(OUT, "Close-Acceleration-Pack-V2-Silent.mp4"));
  remotion("still", "src/index.ts", "Thumbnail", join(OUT, "Close-Acceleration-Pack-V2-Thumbnail.png"), ...common);
}

if (deliver) {
  const dest = join(homedir(), "Desktop", "Close-Acceleration-Pack-V2-Video");
  mkdirSync(dest, { recursive: true });
  for (const f of ["Close-Acceleration-Pack-V2.mp4", "Close-Acceleration-Pack-V2-Silent.mp4", "Close-Acceleration-Pack-V2-Thumbnail.png", "Contact-Sheet.jpg"]) {
    copyFileSync(join(OUT, f), join(dest, f));
  }
  for (const f of ["Storyboard.md", "Quality-Review.md", "Music-License.md"]) {
    if (existsSync(join(ROOT, "docs", f))) copyFileSync(join(ROOT, "docs", f), join(dest, f));
  }
  console.log("delivered to", dest, readdirSync(dest));
}
console.log("done:", main);
