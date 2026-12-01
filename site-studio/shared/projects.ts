import { z } from "zod";
import { trimmedText } from "./setup";

// The project catalogue's rules (story 1.7, spec 1), written once for the browser and the server
// (standing rule 6). CA-21: a project's name has 1 to 120 characters after trimming, and two
// projects may share a name. The name is measured and stored as story 1.2's `trimmedText` rule
// does it: trimmed, NFC, then counted in code points.
//
// D-13: `normaliseName` (trim, then NFC) refuses nothing by itself, so the project name also refuses
// a control character or a lone UTF-16 surrogate anywhere (a line break or tab inside the name
// included; a lone surrogate would be stored as U+FFFD, so the stored name would differ from the
// answered one), and a name with no visible character (only spaces, format characters such as
// U+200B, bidirectional controls or other default-ignorable characters, combining marks with no
// letter, or U+2800 BRAILLE PATTERN BLANK), because a list link would show nothing. A combining mark
// after a visible letter is kept.

export const PROJECT_NAME_MAX = 120;

/** A control character (Unicode category Cc, line breaks and tabs included) or a lone surrogate (Cs). */
const CONTROL_CHARACTER = /[\p{Cc}\p{Cs}]/u;
/**
 * A character that shows something on its own: not a space, a control, a surrogate, a
 * default-ignorable character (U+200B, bidirectional controls), a combining mark or U+2800.
 */
const VISIBLE_CHARACTER = /[^\p{White_Space}\p{Cc}\p{Cs}\p{Default_Ignorable_Code_Point}\p{M}\u2800]/u;

/** True when a normalised name has no control character and at least one visible character (D-13). */
export function isShowableName(value: string): boolean {
  return !CONTROL_CHARACTER.test(value) && VISIBLE_CHARACTER.test(value);
}

/** A project's name: 1 to 120 characters after trimming (CA-21), with no control character and something visible (D-13). */
export const projectNameField = trimmedText(PROJECT_NAME_MAX).refine(isShowableName);

/** A project's identifier: a lower-case UUID, as `crypto.randomUUID()` makes them (D-1). */
export const PROJECT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const projectIdField = z.string().regex(PROJECT_ID_PATTERN);

/**
 * A member's role in a project (story 1.8, D-1; FR-68): Editor or Viewer. An administrator opens every
 * project as an Editor.
 */
export const MEMBERSHIP_ROLES = ["editor", "viewer"] as const;
export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];

/** One project as the list shows it (D-2): its identifier, name and creation time (UTC, ISO 8601). */
export const projectListItem = z.object({ id: projectIdField, name: z.string(), createdAt: z.iso.datetime() }).strict();

/** The list (D-2, D-3): whether the caller may create a project, and the projects, sorted by name, then creation time, then identifier. */
export const projectsReply = z.object({ canCreate: z.boolean(), projects: z.array(projectListItem) }).strict();

/** A project's record as the project page reads it (D-2): its identifier and name. */
export const projectReply = z.object({ id: projectIdField, name: z.string() }).strict();

/** What creating a project confirms (D-2): the new project's identifier and name as stored. */
export const projectCreateReply = z.object({ project: projectReply }).strict();

export type ProjectsReply = z.infer<typeof projectsReply>;
export type ProjectReply = z.infer<typeof projectReply>;
