import { bindings, defineConfig, exports } from "cf/config";

import pkg from "./package.json" with { type: "json" };
import * as entrypoint from "./worker/index.ts" with { type: "cf-worker" };

/**
 * D1 database id lives in package.json → config.d1DatabaseId so the db:migrate:* scripts use the same value.
 * The all-zero value is a LOCAL-ONLY PLACEHOLDER: before deploying, run `npx cf d1 create --name chore-champs-db`
 * and paste the returned id there. (A database id is not a secret.)
 */
const LOCAL_PLACEHOLDER_D1_ID = "00000000-0000-4000-8000-000000000000";
const D1_DATABASE_ID: string = (pkg as { config?: { d1DatabaseId?: string } }).config?.d1DatabaseId ?? LOCAL_PLACEHOLDER_D1_ID;

export default defineConfig({
  worker: {
    name: "chore-champs",
    entrypoint,
    compatibilityDate: "2026-12-16",
    // Custom domain (Cloudflare manages the DNS record and certificate). With a domain set,
    // the workers.dev URL is off, so this is the one canonical origin for the phone and the TV.
    domains: ["chores.brianclapner.com"],
    observability: { enabled: true },
    assets: {
      notFoundHandling: "single-page-application",
      // API (incl. the /api/live WebSocket) always hits the Worker; everything else is the SPA.
      runWorkerFirst: ["/api/*"],
    },
    env: {
      DB: bindings.d1({ name: "chore-champs-db", id: D1_DATABASE_ID }),
      FAMILY_ROOM: bindings.durableObject({ worker: "chore-champs", exportName: "FamilyRoom" }),
    },
    exports: {
      // SQLite-backed Durable Object (cf-config equivalent of `new_sqlite_classes`) — works on the Workers Free plan.
      FamilyRoom: exports.durableObject({ storage: "sqlite" }),
    },
  },
});
