import type { FamilyRoom } from "./room.ts";

/** Worker bindings (declared in cloudflare.config.ts). Kept by hand so `tsc` needs no generated files. */
export interface Env {
  DB: D1Database;
  FAMILY_ROOM: DurableObjectNamespace<FamilyRoom>;
}

export type Auth = { kind: "parent"; sessionHash: string } | { kind: "device"; deviceId: string } | { kind: "none" };

export type AppEnv = { Bindings: Env; Variables: { auth: Auth } };

declare global {
  namespace Cloudflare {
    // Types `import { env } from "cloudflare:workers"` too.
    interface Env {
      DB: D1Database;
      FAMILY_ROOM: DurableObjectNamespace<FamilyRoom>;
    }
  }
}
