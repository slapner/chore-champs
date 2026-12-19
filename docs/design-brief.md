# Chore Champs — shared design brief

Family chore-points app. Parent awards/deducts points from a **phone web app**; a **Google TV app** in the living room shows a big, fun, ambient scoreboard that updates live (~1s) when points land.

## Product
- Name: **Chore Champs**. Tagline-free. Wordmark: "Chore Champs" in Baloo 2 800 with a small star glyph.
- Sample kids (placeholders — real names come later, never use real ones):
  | Kid | Avatar (inline SVG character) | Color | Points | Weekly |
  |---|---|---|---|---|
  | Milo | fox | Coral `#FF6B5B` | 1,240 | +180 this week |
  | June | owl | Sunflower `#FFC23C` | 1,385 | +215 this week |
  | Theo | whale | Sky `#3BB4EE` | 960 | +120 this week |
- Sample chores (points): Make bed (10), Feed the dog (15), Empty dishwasher (20), Tidy room (25), Homework done (30), Take out trash (15), Help with dinner (25), Kind act (10). Deductions: "Not listening" (−10), "Screen time over" (−15).
- Sample rewards (cost): Pick movie night film (300), Extra 30 min screen time (400), Ice cream trip (600), Stay up late (750), New Lego set (2,000).
- Sample history: "June · Empty dishwasher · +20 · 4:12 PM", "Milo · Feed the dog · +15 · 3:50 PM", "Theo · Not listening · −10 · 3:31 PM", "Milo · Redeemed Movie night · −300 · Yesterday".
- Mark sample content once, small: "Sample family".

## Data model (screens must be consistent with it)
- `family` (name, 4-digit parent PIN)
- `kid` (id, name, avatar, color, created)
- `chore` (id, title, points, icon, active, kind: earn|deduct)
- `reward` (id, title, cost, icon)
- `ledger_entry` (id, kid_id, delta, reason, chore_id?, reward_id?, created_at, undone) — balance = sum of non-undone deltas
- `device` (TV pairing: 6-char code shown on TV, entered on phone)

## Look
- Fonts (Google): **Baloo 2** (600/700/800) display, **Nunito** (400/600/700/800) body. Fallback: system-ui, sans-serif.
- Kid colors above are the accents; each kid "owns" their color everywhere.
- **TV**: rich deep-teal ground: ground `#0F3B47`, raised `#164C5B`, ink `#FFFFFF`, muted ink `#BFE3EA`. Big chunky rounded shapes (radius 36–48px), playful confetti/star shapes drawn as inline SVG, chunky drop shadows (`0 10px 0 rgba(0,0,0,.25)` "sticker" style). No gradients washes, no emoji (draw icons as inline stroke SVG).
- **Phone**: ground `#FFFFFF`, panel `#F2F6F8`, ink `#14212B`, muted `#5A6B78`, primary action uses ink-dark buttons or the selected kid's color. Rounded 20–24px cards, 44px+ targets, bottom tab bar (Home, Chores, Rewards, History, Settings).
- Avatars: same three characters on both apps — simple, confident inline SVG shapes (circle head, ears/beak/fin), filled with the kid's color plus white and `#14212B` details.

## TV constraints
- 1920×1080 frame, ~5% overscan-safe margin (96px sides, 54px top/bottom): nothing important outside.
- Readable from 10 feet: names ≥ 56px, point totals ≥ 120px, nothing under 28px.
- Passive display first: it must be useful with no remote. D-pad focus states only (a thick white 6px focus ring + slight scale), no hover/touch affordances.

## Phone constraints
- 390×844 frame, real phone web-app (installable PWA), no fake status bar.
- One-thumb: big chore buttons, award in ≤2 taps from home.
