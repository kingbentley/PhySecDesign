import type { Env as SiteStudioEnv } from "../server/env";

declare module "vitest" {
  interface ProvidedContext {
    /** Which routes the running project's build serves (vitest.config.mjs): with the gate's test routes, or a production build's. */
    servedRoutes: "with test routes" | "production";
  }
}

declare global {
  namespace Cloudflare {
    interface Env extends SiteStudioEnv {
      /** The throwaway mail server's control address and its two standing ports (smtp-stand-in.mjs). */
      SMTP_STAND_IN: { control: string; tls: number; starttls: number };
    }
  }
}
