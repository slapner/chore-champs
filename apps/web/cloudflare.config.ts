import type { CloudflareConfig } from "cf/config";

export default {
  worker: {
    "name": "chore-champs",
    "compatibilityDate": "2026-12-16",
    "observability": {
      "enabled": true
    },
    "assets": {
      "notFoundHandling": "single-page-application"
    }
  }
} satisfies CloudflareConfig;
