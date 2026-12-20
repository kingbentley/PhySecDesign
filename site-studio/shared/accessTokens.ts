import { z } from "zod";

// Personal access tokens' values and rules (story 1.19), written once for the pages and the server
// (standing rule 6). Each build adds what it uses: build 2 the bounds of a token's lifetime and the
// agent-access setting where nothing is saved. It imports neither `settings.ts` nor `routes.ts`, which
// may import it.

/** The shortest and longest lifetime an installation may allow a token, in whole days (D-17, CG-03). */
export const ACCESS_TOKEN_DAYS_MIN = 1;
export const ACCESS_TOKEN_DAYS_MAX = 365;

/** The longest lifetime of a token as an administrator sets it: whole days, 1 to 365 (D-17). */
export const accessTokenMaxDaysField = z.number().int().min(ACCESS_TOKEN_DAYS_MIN).max(ACCESS_TOKEN_DAYS_MAX);

/** The agent-access setting with no saved row: off, and the longest lifetime there is (D-15). */
export const DEFAULT_AGENT_ACCESS = { enabled: false, maxDays: ACCESS_TOKEN_DAYS_MAX } as const;
