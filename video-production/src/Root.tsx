import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/playfair-display/500.css";
import React from "react";
import { Composition, Still, continueRender, delayRender } from "remotion";
import { Main, Thumbnail } from "./Video";
import { DURATION, FPS } from "./theme";

// Block every frame until the brand fonts are loaded, so no frame renders
// with a fallback face.
const fontHandle = delayRender("fonts");
Promise.all(
  ["400 30px Inter", "500 30px Inter", "600 50px Inter", "500 80px 'Playfair Display'"].map((f) => document.fonts.load(f)),
)
  .then(() => document.fonts.ready)
  .then(() => continueRender(fontHandle));

export const Root: React.FC = () => (
  <>
    <Composition id="Main" component={Main} durationInFrames={DURATION} fps={FPS} width={1920} height={1080} />
    <Still id="Thumbnail" component={Thumbnail} width={1920} height={1080} />
  </>
);

