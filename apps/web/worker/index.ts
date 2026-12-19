import { app } from "./app.ts";
import type { Env } from "./env.ts";

export { FamilyRoom } from "./room.ts";

/** /api/* is handled by Hono (cloudflare.config.ts runs the Worker first for it); everything else is static assets (SPA). */
export default {
  fetch: (req, env, ctx) => app.fetch(req, env, ctx),
} satisfies ExportedHandler<Env>;
