# Artboard file format (.dc.html) — MUST follow exactly

Each mockup screen is ONE self-contained `.dc.html` file. These render on a design canvas; violations fail silently.

## Skeleton
```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Screen name</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;700;800&family=Nunito:wght@400;600;700;800&display=swap" rel="stylesheet">
<style>
body{margin:0}
a{color:#14212B}a:hover{color:#000}
</style>
</helmet>
<div style="width: 390px; height: 844px; box-sizing: border-box; ...">
  <h1 style="...">Title</h1>
  <sc-for list="{{kids}}" as="kid" hint-placeholder-count="3">
    <div style="...">{{kid.name}} · {{kid.points}}</div>
  </sc-for>
  <sc-if value="{{showToast}}" hint-placeholder-val="{{ true }}"><div>...</div></sc-if>
  <button type="button" onClick="{{award}}" style="...">Award</button>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":390,"height":844}}'>
class Component extends DCLogic {
  renderVals() {
    return { kids: [{ name: 'Milo', points: '1,240' }], showToast: false, award: () => this.setState({ x: 1 }) };
  }
}
</script>
</body>
</html>
```

## Rules that bite
- Keep `<script src="./support.js"></script>` in head EXACTLY.
- Close every non-void element; quote every attribute.
- Root `<div>` FIXED at the frame size (phone 390×844; TV 1920×1080) with inline `width`/`height`, `overflow: hidden`. `$preview` in data-props = same size.
- Styles: inline `style="..."` on elements (this is what the editor edits). `<helmet><style>` only for body margin, `a` colors, `@keyframes`, and a `@media (prefers-reduced-motion: reduce)` block. Keep helmet under 25 lines besides fonts.
- `{{ hole }}` is a dotted lookup ONLY (`{{kid.name}}`, `{{$index}}`). NEVER expressions (`{{a+b}}`, `{{!x}}`, `{{fn()}}`). Compute everything in `renderVals()`.
- Attribute `x="{{path}}"` passes the raw value; `x="a {{p}} b"` interpolates a string (OK for per-item style like `style="background: {{kid.color}}; ..."`).
- Events: `onClick="{{handler}}"` (JSX camelCase), handler returned from `renderVals()`. Per-item: attach in renderVals: `items: xs.map(x => ({...x, pick: () => this.setState({picked: x.id})}))` then `onClick="{{item.pick}}"`.
- Control flow: `<sc-if value="{{cond}}" hint-placeholder-val="{{ true }}">`, `<sc-for list="{{items}}" as="item" hint-placeholder-count="3">`. Always set hint-* attrs. Precompute per-item flags (e.g. `selected`, `ringStyle`) in renderVals.
- Logic: classic JS, `class Component extends DCLogic`, no imports, no TypeScript. `this.state`, `this.setState`, lifecycle (componentDidMount etc.) allowed. No `render()`.
- ALL UI is `<x-dc>` markup. Never build UI in script (`innerHTML`, `appendChild`, `window.X`).
- Static copy (headings, labels) is literal markup, not props. Only declare data-props tweaks for real levers (e.g. none, or one accent). data-props is a single-quoted JSON attribute.
- Network: only the Google Fonts css2 `<link>` in helmet. No images/URLs; draw art as inline `<svg>` (decorative svg: `aria-hidden="true"`). NO emoji anywhere. No `<iframe>`, `<object>`, `<embed>`. No global keydown handlers.
- Layout: flex/grid with `gap`. Grids: `display: grid; grid-template-columns: repeat(N, minmax(0, 1fr))`.
- Accessible as drawn: real `<button type="button">`, `<a href>`, `<input>` + `<label>`; `aria-label` on icon-only buttons; text contrast ≥ 4.5:1.
- Animations: CSS `@keyframes` allowed; every element's finished look must be its own inline style (nothing starts hidden); end them under `@media (prefers-reduced-motion: reduce){*{animation:none!important}}`. Never animate filtered/blended elements.
- Links between screens (for click-through): style an `<a href="Phone-Award.dc.html">` itself as the button (no button inside an `<a>`).
- Keep each file lean (~12–18k chars). Don't cut required content.
- Over-tall content beats clipped: after writing, add up heights (padding + gaps + wrapped lines × line-height) and make sure everything fits inside the frame with margin. Fix anything that overflows.
