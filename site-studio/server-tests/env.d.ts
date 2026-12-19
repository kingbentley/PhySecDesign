import type { Env as SiteStudioEnv } from "../server/env";

declare global {
  namespace Cloudflare {
    interface Env extends SiteStudioEnv {
      /** The throwaway mail server's control address and its two standing ports (smtp-stand-in.mjs). */
      SMTP_STAND_IN: { control: string; tls: number; starttls: number };
    }
  }
}
