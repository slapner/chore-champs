# Chore Champs avatars (canonical)

These six SVGs are the **single source of truth** for kid characters on both the phone web app
and the Google TV app: `fox`, `owl`, `whale`, `bear`, `cat`, `bunny` (same keys as `AVATARS` in
`apps/web/shared/contract.ts`).

- `viewBox="0 0 200 200"`, no width/height — scale to any size.
- Every use of the kid's color is the literal token **`#KIDCOLOR`** (in `fill` and `stroke`).
  Replace it with the kid's hex (`Kid.color`, one of `KID_COLORS`) before rendering:
  `svg.replaceAll("#KIDCOLOR", kid.color)`.
  Tints are done with `opacity`, never computed colors, so a plain string substitution is enough.
- Fixed colors: ink `#14212B` (eyes, nose, mouth) and white `#FFFFFF` (muzzle, eye highlights, cheeks).
- Style (from the TV scoreboard mockup): no ink outline, kid-colored strokes only to round off
  shapes, dark eyes with a white highlight, soft cheek dots.

Consumers:
- Phone: `apps/web/src/components/Avatar.tsx` imports these files raw at build time
  (`import.meta.glob(..., { query: "?raw" })`) and substitutes the token.
- TV: copy into the Android project (e.g. `res/raw/` or assets) and substitute the token before
  handing the string to the SVG renderer (e.g. Coil SVG / AndroidSVG), or convert to
  VectorDrawables with the color as a tint.

Recommended backdrop: a white (phone) or `#0F3B47` (TV) circle behind the character.
