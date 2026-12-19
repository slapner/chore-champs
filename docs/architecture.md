# Chore Champs — architecture (proposed, pending mockup sign-off)

```
 Parent phone (PWA)                Cloudflare                        Google TV
 ┌──────────────────┐   HTTPS    ┌──────────────────────────────┐   WebSocket   ┌─────────────────┐
 │ React + Vite SPA │ ─────────▶ │ Worker (Hono API + static    │ ◀───────────▶ │ Kotlin + Compose│
 │ TanStack Query   │            │ assets for the SPA)          │               │ for TV app      │
 └──────────────────┘            │   │            │             │               └─────────────────┘
                                 │   ▼            ▼             │
                                 │  D1 (SQL)   Durable Object   │
                                 │  ledger,    "FamilyRoom" —   │
                                 │  kids,      one per family,  │
                                 │  chores...  fans out updates │
                                 │             via hibernating  │
                                 │             WebSockets       │
                                 └──────────────────────────────┘
```

## Pieces
| Part | Stack | Why |
|---|---|---|
| API | Cloudflare Worker, **Hono**, TypeScript, Zod validation | Tiny, fast, typed routes |
| Data | **D1** (SQLite), raw SQL migrations | Relational ledger, free tier is plenty |
| Realtime | **Durable Object** per family with WebSocket Hibernation API | Phone write → DO broadcast → TV updates in <1s, idle costs ~nothing |
| Phone app | **React 19 + Vite + TypeScript**, TanStack Query, installable PWA, served as Worker static assets | One deploy, same origin as API (no CORS) |
| TV app | **Kotlin + Jetpack Compose for TV** (`androidx.tv:tv-material`), OkHttp WebSocket, Lottie/Compose animation for celebrations | Native D-pad focus, smooth animation, Leanback launcher listing |
| Deploys | Cloudflare (`cf` CLI / Wrangler) + GitHub Actions; TV APK built in Actions and sideloaded (or Play internal track later) | |

## Auth (family-scale, simple)
- Parent sets a 4-digit PIN at setup → Worker issues an httpOnly session cookie (PIN hashed with PBKDF2 in D1, rate-limited).
- TV shows a 6-char pairing code (stored in KV/DO with 10-min TTL); parent enters it in Settings → TV receives a long-lived **read-only device token**.

## Data model
`family`, `kid`, `chore`, `reward`, `ledger_entry` (append-only; undo = flag, balance = sum), `device`. See `design-brief.md`.

## Monorepo layout (planned)
```
apps/web        React PWA (phone)
apps/worker     Hono API + Durable Object + D1 migrations
apps/tv         Android TV (Gradle, Kotlin, Compose for TV)
packages/shared Zod schemas + event types shared by web & worker
design/         canvas mockups
```

## Local toolchain gaps (this Mac)
- No JDK / Gradle and `ANDROID_HOME` unset → can't build the TV APK locally yet. Options: install Temurin JDK 21 + Android command-line tools, or build the APK in GitHub Actions only.
- Wrangler / `cf` CLI not installed globally (fine — use via `npx`).
