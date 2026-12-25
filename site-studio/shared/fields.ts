import { z } from "zod";

// Fields that a project's record and its items share (projects.ts, savedItems.ts).

/** A project's identifier: a lower-case UUID, as `crypto.randomUUID()` makes them (story 1.7, D-1). An item's has the same form. */
export const PROJECT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const projectIdField = z.string().regex(PROJECT_ID_PATTERN);

/** An item's version: 1 when added, raised by one on every later change (AD-5). */
export const itemVersion = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);

/** A control character (Unicode category Cc, line breaks and tabs included) or a lone surrogate (Cs). */
export const CONTROL_CHARACTER = /[\p{Cc}\p{Cs}]/u;
