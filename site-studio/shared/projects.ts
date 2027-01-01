import { z } from "zod";
import { enteredText } from "./enteredText";
import { itemVersion, projectIdField } from "./fields";
import { savedItem } from "./savedItems";
import { trimmedText } from "./setup";
import { isShowableName } from "./showableName";

export { isShowableName };

export { PROJECT_ID_PATTERN, projectIdField } from "./fields";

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

/** A project's name: 1 to 120 characters after trimming (CA-21), with no control character and something visible (D-13). */
export const projectNameField = trimmedText(PROJECT_NAME_MAX).refine(isShowableName);

/** The most characters a work scope's name has (CB-01). */
export const WORK_SCOPE_NAME_MAX = 80;

/** A work scope's name: 1 to 80 characters after trimming (CB-01), measured, stored and refused as a project's name is (D-13). */
export const workScopeNameField = trimmedText(WORK_SCOPE_NAME_MAX).refine(isShowableName);

/** A work scope's states (FR-45). Only the state a scope starts in exists; the story that closes a scope adds the others. */
export const WORK_SCOPE_STATES = ["in_progress"] as const;
export type WorkScopeState = (typeof WORK_SCOPE_STATES)[number];

/** A project's active work scope as the lists show it: its name as stored and its state. */
export const activeScope = z.object({ name: z.string(), state: z.enum(WORK_SCOPE_STATES) }).strict();

/**
 * A member's role in a project (story 1.8, D-1; FR-68): Editor or Viewer. An administrator opens every
 * project as an Editor.
 */
export const MEMBERSHIP_ROLES = ["editor", "viewer"] as const;
export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];

/** A member's role as a route takes and answers it (story 1.8, D-10): Editor or Viewer, nothing else. */
export const memberRole = z.enum(MEMBERSHIP_ROLES);

// The membership functions (story 1.8, D-10). Each names the project by `projectId` and, for a change,
// the account the page shows by `accountId` (the page binding, D-9); the person whose membership
// changes is `memberId`, so it cannot be confused with the page binding. A role change or a removal
// carries the version the page read (standing rule 1, AD-5).

/** An account's identifier, as the session read answers it (story 1.6's `accountIdField`). */
const memberAccountField = z.string().min(1).max(100);

/** A membership's version: 1 on the first add, raised by one on every later change (D-1). */
export const membershipVersionField = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);

/** The members read: the project, in the query string. */
export const projectMembersInput = z.object({ projectId: projectIdField }).strict();

/** Adding a member: the page's account, the project, the person and the role. */
export const projectMemberAddInput = z
  .object({ accountId: memberAccountField, projectId: projectIdField, memberId: memberAccountField, role: memberRole })
  .strict();

/** Changing a member's role: as the add, with the version the page read. */
export const projectMemberRoleInput = z
  .object({
    accountId: memberAccountField,
    projectId: projectIdField,
    memberId: memberAccountField,
    role: memberRole,
    version: membershipVersionField,
  })
  .strict();

/** Removing a member: the page's account, the project, the person and the version the page read. */
export const projectMemberRemoveInput = z
  .object({ accountId: memberAccountField, projectId: projectIdField, memberId: memberAccountField, version: membershipVersionField })
  .strict();

/** One member as a change answers it: the account, its current name and email, the role and the version. */
export const projectMember = z
  .object({ accountId: memberAccountField, name: z.string(), email: z.string(), role: memberRole, version: membershipVersionField })
  .strict();

/**
 * One member as the members read answers it: as a change answers it, when the membership was added
 * (UTC, ISO 8601), and whether the account is active (story 1.9, D-7: a deactivated account keeps its
 * memberships and is listed with `active: false`).
 */
export const projectMembersItem = projectMember.extend({ addedAt: z.iso.datetime(), active: z.boolean() }).strict();

/** The members read (D-10): only rows with a role, sorted by current name (story 1.7's D-2 collator), then email. */
export const projectMembersReply = z.object({ members: z.array(projectMembersItem) }).strict();

/** What an add or a role change confirms: the member as stored. */
export const projectMemberReply = z.object({ member: projectMember }).strict();

/** What a removal confirms. */
export const projectMemberRemoveReply = z.object({ removed: z.literal(true) }).strict();

export type ProjectMember = z.infer<typeof projectMember>;
export type ProjectMembersReply = z.infer<typeof projectMembersReply>;

/**
 * One project as the list shows it (story 1.7's D-2): its identifier, name and creation time (UTC,
 * ISO 8601), the caller's role in it (story 1.8, D-11): a member's role, `editor` on every
 * project for an administrator (FR-68), its active work scope, and the time of its last activity
 * (story 2.1): its creation time while it has no saved change.
 */
export const projectListItem = z
  .object({ id: projectIdField, name: z.string(), createdAt: z.iso.datetime(), role: memberRole, scope: activeScope, lastActivityAt: z.iso.datetime() })
  .strict();

/**
 * The list (D-2, D-3): whether the caller may create a project, and the projects, sorted by name, then
 * creation time, then identifier. At most PROJECTS_READ_LIMIT of those the caller may open, cut after
 * the sort; `projectsTruncated` says when more exist (story 2.1).
 */
export const projectsReply = z.object({ canCreate: z.boolean(), projects: z.array(projectListItem), projectsTruncated: z.boolean() }).strict();

/** A project's identifier and name. */
const projectIdentity = z.object({ id: projectIdField, name: z.string() }).strict();

/**
 * One saved item of a project (story 2.1, AD-5): its identifier (a lower-case UUID, never changed), its
 * version (1 when added, raised by one on every later change), and its name with where the name came from
 * (AD-22).
 */
export const projectItem = z.object({ id: projectIdField, version: itemVersion, name: enteredText }).strict();

/** A floor: an item that names its building. */
export const projectFloor = projectItem.extend({ buildingId: projectIdField }).strict();

/** A floor as a reading lists it: with the number of devices that stand on it, whether or not its content is answered. */
export const projectFloorListed = projectFloor.extend({ devices: z.number().int().min(0) }).strict();

/** The content of one floor: every item that stands on it, by the floor's identifier (version 6 story 2.6). */
export const projectFloorContent = z.object({ floorId: projectIdField, items: z.array(savedItem) }).strict();

/**
 * A project as a reading answers it (story 2.1; version 6 story 2.6): its identifier and the installation's name for it,
 * the caller's role in it (`editor` for an administrator, FR-68), and from the project's own store its work scope, its
 * buildings, its floors, the items that stand on no floor and the content of one floor, each list in the order it is
 * shown. `floor` is null where the floor asked for is not in the project, which says nothing of what any floor holds.
 * `serverTime` is the server's clock at the reading, by which a caller dates its operation identifiers whatever its own
 * clock says.
 */
export const projectReply = projectIdentity
  .extend({
    role: memberRole,
    scope: activeScope.extend({ id: projectIdField }).strict(),
    buildings: z.array(projectItem),
    floors: z.array(projectFloorListed),
    projectItems: z.array(savedItem),
    floor: projectFloorContent.nullable(),
    serverTime: z.iso.datetime(),
    /** The account that asked, by which a page knows that the reading is its own. */
    accountId: z.string(),
    /** The change log's number that all of the answer was read at, from which a check asks. */
    sequence: z.number().int().min(0),
  })
  .strict();

/** What creating a project confirms (D-2): the new project's identifier and name as stored, and its active work scope (story 2.1). */
export const projectCreated = projectIdentity.extend({ scope: activeScope }).strict();
export const projectCreateReply = z.object({ project: projectCreated }).strict();

export type ProjectsReply = z.infer<typeof projectsReply>;
export type ProjectItem = z.infer<typeof projectItem>;
export type ProjectFloor = z.infer<typeof projectFloor>;
export type ProjectReply = z.infer<typeof projectReply>;
export type ProjectCreated = z.infer<typeof projectCreated>;

/** The most projects the list (story 2.1) and the administrator's read of every project (story 1.12, D-2) answer. */
export const PROJECTS_READ_LIMIT = 2000;

/**
 * One project as the administrator's read of every project answers it (story 1.12, D-2): its
 * identifier, name, creation time (UTC, ISO 8601) and the number of membership rows with a role,
 * deactivated accounts and administrators included (D-9, D-13), with the active work scope and the
 * last activity as the list answers them (story 2.1).
 */
export const allProjectsItem = z
  .object({
    id: projectIdField,
    name: z.string(),
    createdAt: z.iso.datetime(),
    memberCount: z.number().int().min(0),
    scope: activeScope,
    lastActivityAt: z.iso.datetime(),
  })
  .strict();

/**
 * The administrator's read of every project (D-2): at most PROJECTS_READ_LIMIT projects, the first
 * by story 1.7's order (name by the collator, then creation time, then identifier), cut after the
 * sort; `projectsTruncated` says when more exist.
 */
export const allProjectsReply = z.object({ projects: z.array(allProjectsItem), projectsTruncated: z.boolean() }).strict();

export type AllProjectsItem = z.infer<typeof allProjectsItem>;
export type AllProjectsReply = z.infer<typeof allProjectsReply>;
