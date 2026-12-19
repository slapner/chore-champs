# Chore Champs

A family chore-points app: parents award points from their phone, and a Google TV in the living room shows a big, fun, live scoreboard.

- `apps/web` — phone PWA (React + Vite) and the API (Cloudflare Worker: Hono, D1, Durable Object for live updates), deployed with the `cf` CLI on the Workers Free plan.
- `apps/tv` — Google TV app (Kotlin, Compose for TV). The APK is built by GitHub Actions (`.github/workflows/android.yml`).
- `design/` — UI mockups and the shared avatar SVGs. `docs/` — brief and architecture.

## Web + API
```bash
cd apps/web
npm install
npm run db:migrate:local && npx cf dev   # local
npm run test:worker                      # worker tests
npm run db:migrate:remote                # apply new migrations to production D1
npx cf deploy                            # deploy
```

## TV app (sideload over adb)
1. On the TV: Settings → System → About → tap "Android TV OS build" 7× → Developer options → enable network debugging.
2. Get the APK from the latest "Android TV app" Actions run: `gh run download <run-id> -n chore-champs-tv-debug`
3. `adb connect <tv-ip>:5555 && adb install -r app-debug.apk`
4. On first launch the TV shows a pairing code: on the phone open Settings → Pair a TV.

The server URL is set in `apps/tv/gradle.properties` (`choreChampsApiUrl`) and can be overridden on the TV (Menu on the pairing screen).
