# Excilone documentation design

The site uses a dark instrumentation-panel aesthetic. Use geometry and typography
to explain the system; decorative elements should never compete with the guide.

| Role | Choice |
| --- | --- |
| Canvas / panels | `#0C0E12` / `#111318`, `#16181D`, `#1A1C20` |
| Text / secondary text | `#E2E2E8` / `#AAABB0` |
| Dividers | `#45474B` or `#2F3035` for structural marks |
| Primary / secondary / supplemental | `#FF5708` / `#00E3FD` / `#0494FC` |
| Type | Hubot Sans for headings, Commissioner for prose, Source Code Pro for code and controls |

- Keep the content within a 1280 px frame; use a 7:5 hero split, 32 px desktop
  and 16 px mobile gutters, and an 8 px spacing rhythm. Reading columns should
  remain narrower than the full frame.
- Reserve the 40 px drafting grid for open surfaces. Build depth with opaque
  charcoal layers and thin outlines. Use 45° cuts on major panels and buttons,
  square corners on smaller controls, and no glow or glass effects.
- Orange marks the action or active state. Cyan marks links, focus, and
  information. Color reinforces text labels; it does not replace them.
- Diagrams use thin connecting lines and labeled nodes. Demos show a control,
  the actual resolver output, and a short explanation. Keep their controls
  usable by keyboard and announce output changes.
- Keep motion brief and skip nonessential motion when reduced motion is
  requested. Ensure focus outlines remain visible outside any clipped shapes.
