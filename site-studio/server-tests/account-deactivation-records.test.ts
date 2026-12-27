import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { ROUTES } from "../shared/routes";
import type { ProjectMembersReply } from "../shared/projects";
import { INVITATIONS_TABLE } from "../server/installation/invitationStore";
import { PROJECT_MEMBERS_TABLE } from "../server/installation/membershipStore";
import { PROJECTS_TABLE } from "../server/installation/projectStore";
import { gateAccountOn, gateAdministrator, get, post, projectCreatedBy, type GateBrowser, type Installed } from "./signin-helpers";

// Records keep a deactivated person's name (story 1.9, spec 3; criterion 7, CAP-5; D-7, D-8): an
// administrator invites a person, creates a project and adds a member, then is deactivated; the
// invitation row (cancelled by the deactivation, D-8), the project row and the membership row each
// still name them as they were named when the record was made, the members read still lists them
// (marked inactive), and reactivation changes none of the records. Every value is made up for the test.

function deactivate(admin: GateBrowser, userId: string, version: number) {
  return post(admin.installed.env, ROUTES.accountDeactivate.path, { accountId: admin.accountId, userId, version }, { cookies: admin.cookies });
}

function reactivate(admin: GateBrowser, userId: string, version: number) {
  return post(admin.installed.env, ROUTES.accountReactivate.path, { accountId: admin.accountId, userId, version }, { cookies: admin.cookies });
}

/** The three records C made, each with the columns that name who made it. */
function records(installed: Installed, projectId: string, memberId: string) {
  return runInDurableObject(installed.stub, (_instance, state) => ({
    invitation: state.storage.sql
      .exec<{ inviter_id: string; inviter_name: string; cancelled_at: number | null }>(
        `SELECT inviter_id, inviter_name, cancelled_at FROM ${INVITATIONS_TABLE} WHERE email = ?`,
        "ivy@acme.test",
      )
      .toArray(),
    project: state.storage.sql
      .exec<{ created_by: string; created_by_name: string }>(`SELECT created_by, created_by_name FROM ${PROJECTS_TABLE} WHERE id = ?`, projectId)
      .toArray(),
    membership: state.storage.sql
      .exec<{ added_by: string; added_by_name: string; role: string | null }>(
        `SELECT added_by, added_by_name, role FROM ${PROJECT_MEMBERS_TABLE} WHERE project_id = ? AND account_id = ?`,
        projectId,
        memberId,
      )
      .toArray(),
  }));
}

describe("records a deactivated administrator made (story 1.9, criterion 7; D-7, D-8)", { timeout: 300_000 }, () => {
  it("keep C's name: the cancelled invitation's inviter_name, the project's created_by_name and the membership's added_by_name, through deactivation and reactivation", async () => {
    const ann = await gateAdministrator("account-deactivation-records", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const { installed } = ann;
    const cora = await gateAccountOn(installed, { email: "cora@acme.test", name: "Cora Creator", role: "administrator" });
    const pat = await gateAccountOn(installed, { email: "pat@acme.test", name: "Pat Person" });

    const invited = await post(installed.env, ROUTES.invite.path, { accountId: cora.accountId, email: "ivy@acme.test", name: "Ivy Invited", role: "standard" }, { cookies: cora.cookies });
    expect(invited.status, await invited.clone().text()).toBe(200);
    const p = await projectCreatedBy(cora, "Cora's site");
    const added = await post(installed.env, ROUTES.projectMemberAdd.path, { accountId: cora.accountId, projectId: p, memberId: pat.accountId, role: "viewer" }, { cookies: cora.cookies });
    expect(added.status, await added.clone().text()).toBe(200);

    // Ann adds Cora to her own project as an Editor, so the members read names her too.
    const addedCora = await post(installed.env, ROUTES.projectMemberAdd.path, { accountId: ann.accountId, projectId: p, memberId: cora.accountId, role: "editor" }, { cookies: ann.cookies });
    expect(addedCora.status, await addedCora.clone().text()).toBe(200);
    const read = async () => {
      const response = await get(installed.env, `${ROUTES.projectMembers.path}?projectId=${p}`, { cookies: ann.cookies });
      expect(response.status).toBe(200);
      return ((await response.json()) as ProjectMembersReply).members.map((member) => [member.accountId, member.name, member.role, member.version, member.active]);
    };
    expect(await read()).toEqual([
      [cora.accountId, "Cora Creator", "editor", 1, true],
      [pat.accountId, "Pat Person", "viewer", 1, true],
    ]);

    const made = await records(installed, p, pat.accountId);
    expect(made).toEqual({
      invitation: [{ inviter_id: cora.accountId, inviter_name: "Cora Creator", cancelled_at: null }],
      project: [{ created_by: cora.accountId, created_by_name: "Cora Creator" }],
      membership: [{ added_by: cora.accountId, added_by_name: "Cora Creator", role: "viewer" }],
    });

    // Cora renames herself before the deactivation: the records keep the name at the time, the read
    // shows the current one. A rename raises the account's version (spec 1), so the deactivation
    // names version 2.
    const renamed = await post(installed.env, ROUTES.accountName.path, { accountId: cora.accountId, name: "Cora Later" }, { cookies: cora.cookies });
    expect(renamed.status, await renamed.clone().text()).toBe(200);
    expect(await records(installed, p, pat.accountId)).toEqual(made);

    expect((await deactivate(ann, cora.accountId, 2)).status).toBe(200);
    const after = await records(installed, p, pat.accountId);
    // The invitation is cancelled (D-8), its row and sender's name kept; the other two are unchanged.
    expect(after.invitation).toEqual([{ inviter_id: cora.accountId, inviter_name: "Cora Creator", cancelled_at: expect.any(Number) }]);
    expect({ ...after, invitation: made.invitation }).toEqual(made);
    // The members read still names her, by her current name, marked inactive; both rows keep their versions.
    expect(await read()).toEqual([
      [cora.accountId, "Cora Later", "editor", 1, false],
      [pat.accountId, "Pat Person", "viewer", 1, true],
    ]);

    expect((await reactivate(ann, cora.accountId, 3)).status).toBe(200);
    expect(await records(installed, p, pat.accountId)).toEqual(after);
    expect(await read()).toEqual([
      [cora.accountId, "Cora Later", "editor", 1, true],
      [pat.accountId, "Pat Person", "viewer", 1, true],
    ]);
  });
});
