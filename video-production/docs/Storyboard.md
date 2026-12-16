# Close Acceleration Pack V2.0: 60-second product video storyboard

**Format:** 1920×1080, 30 fps, 1800 frames (60.0 s), H.264 High (yuv420p, BT.709) and AAC 48 kHz stereo.

**Data:** Beacon Outdoor Goods, a fictional company. Every figure is synthetic.

All footage comes from real application states. The capture script clicked the same buttons a visitor would, in the running app. Every caption figure was read from the app or from the downloaded workbook during capture, and `scripts/verify-facts.mjs` checks them again before each render.

Runs captured for this cut:
- **Original:** `CP-864E60`
- **Revised:** `CP-4178EB` (adds the $1,000 marketing invoice)

## Timeline

Times are mm:ss.s; frame numbers are in parentheses.

| Scene | Time | On screen | Caption (main / sub) |
|---|---|---|---|
| **1. The business problem** | 0:00.0–0:02.5 | Navy. Serif statement with a gold rule. | "Month-end reporting is ready." |
| | 0:02.5–0:05.0 | Navy. Serif statement; "late invoice" in gold. | "A late invoice arrives." |
| **2. The solution** | 0:04.9–0:06.0 | The app window rises in, showing the prebuilt sample. | "One workflow for month-end reporting." / "Beacon Outdoor Goods is fictional · all figures are synthetic" |
| | 0:06.9–0:08.3 (206–248) | The cursor moves to **Run example**: hover state, then the click. | |
| | 0:08.3–0:09.1 | The real progress state: "Calculating the example…" | |
| | 0:08.8 | The generated example report appears. | |
| | 0:09.9–0:12.1 | Hold on the full report. | "Financial data → Analysis → Excel reports" |
| **3. Executive analysis** | 0:12.1–0:13.3 | The camera eases to 1.26× on the finding card. | "Identify financial performance gaps automatically." |
| | 0:13.4–0:16.4 | Spotlight on "December operating income was $58,521 below budget." | |
| | 0:16.3 | The cursor clicks **Exact amounts and method**, a real disclosure in the app. | |
| | 0:17.8–0:21.0 | Gold box around the exact amounts; the "Actual minus budget −$58,521.26" row is emphasized. | Sub: "Actual $108,859.17 · Budget $167,380.43 · Variance −$58,521.26" |
| **4. Explaining the variance** | 0:21.4 (642) | The cursor clicks **Explain the gap**, which opens the real bridge view. | |
| | 0:21.5–0:26.8 | Operating income waterfall at 1.3×. Outlines on Budget, Sales, COGS and Actual. Callouts: "$83,268 revenue shortfall" and "$27,549 lower product costs, in dollars". | "See what drove the variance." |
| | 0:27.1–0:31.0 | The app's own footer is highlighted: "✓ All changes accounted for · Difference $0.00". | "Every dollar reconciled." / "Budget to actual bridge · difference $0.00" |
| **5. The late invoice** | 0:31.4–0:33.5 | Navy interstitial. | "An additional $1,000 marketing invoice." |
| | 0:33.4–0:35.6 | The window returns to the generated example. The cursor moves to **Simulate a $1,000 marketing invoice** and clicks at 0:35.6 (1068). | "Simulate the late invoice." / "A $1,000 adjustment to December marketing expense" |
| | 0:35.7–0:36.4 | The real progress state: "Calculating the original example (1 of 2)…" | |
| **6. Automated recalculation** | 0:36.1–0:43.1 | The real original-vs-revised table. Gold outlines on December marketing, operating income (emphasized, with a soft dim) and operating income vs. budget. | "One adjustment. Updated financial results." / "Operating income $108,859.17 → $107,859.17" |
| | 0:43.3–0:47.2 | The app's line is highlighted: "Gross profit is unchanged at $326,365.86: marketing sits below gross profit." | "Gross profit remains unchanged." / "$326,365.86 before and after · marketing sits below gross profit" |
| **7. Management-ready outputs** | 0:47.7 (1432) | The cursor clicks **View revised reports**, which opens the real Reports page for run CP-4178EB. | "Updated reports. No manual rekeying." / "Variance Analysis · KPI Dashboard · Close Checklist" |
| | 0:48.5–0:51.0 | The three workbooks are outlined in turn. | |
| | 0:50.7 (1520) | The cursor clicks **Download Variance Analysis (.xlsx)**. | |
| | 0:51.0–0:56.0 | A faithful render of the downloaded workbook: the Variance Detail sheet, December rows. Run CP-4178EB is in the file metadata. Formula bar: C107 = 107859.17. Rows highlighted: Marketing $71,404 and Operating Income $107,859. | Sub: "Revised workbook · December operating income $107,859.17" |
| **8. Closing** | 0:56.3–0:59.3 | Navy. The official CH monogram, then "Close Acceleration Pack V2.0", "Automating month-end financial reporting.", a gold rule, "Colin Haluska", and "Corporate Finance & FP&A · colinhaluska.com". | |
| | 0:59.3–1:00.0 | Fade to navy as the music resolves on D major. | |

## Design system

- **Palette:** midnight navy `#080E19`, deep slate `#111C2D`, champagne gold `#D6B477`, off-white `#F5F6F8`. Green and red appear only inside the application, where they mark financial performance.
- **Type:**
  - Playfair Display 500 for the statements and branding; it is the serif used on colinhaluska.com.
  - Inter 600 for captions (54 px) and Inter 500 for sub-captions (34 px, tabular numbers).
  - The caption band sits below the app window at y = 914–1080, so captions never cover app content.
- **Motion:**
  - One ease-in-out curve throughout (bezier 0.45, 0, 0.2, 1).
  - The camera moves only between reading holds, and the cursor moves on a slight natural arc with one restrained gold click ring.
  - Every framing is top-aligned, and its bottom edge sits in a measured text-free band, so no line of app text is cut by the window edge.
