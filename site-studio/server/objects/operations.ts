// What each operation of an object is, for the one question that matters when the object stops during a call: may it be
// sent again, and what is true to answer (AD-20)? `callObject` reads it here; an operation that is not
// here is not sent. call-retry.test.ts goes over the operations of both objects and every use of `callObject`.
//
// - `read`: changes nothing, or only what the same call always leaves the same.
// - `repeatable`: a change that leaves the same result when it is made twice.
// - `change`: any other change a person asked for.
// - `step`: comes before the change and cannot make it: an attempt counted, a password handed out to be checked, a
//   token admitted.
// - `sending`: sends an email message during the call.
// - `identified`: a change to a project's items, which carries its own identifier (AD-5): the project's room answers
//   a second sending with the first one's result, whoever sends it, so "updating, try again" is always safe to follow.
export type OperationKind = "read" | "repeatable" | "change" | "step" | "sending" | "identified";

export const OPERATIONS = {
  // The installation object.
  status: "read",
  setupState: "read",
  setupAttempt: "step",
  createFirstAdministrator: "change",
  signInAttempt: "step",
  completeSignIn: "change",
  secondStep: "change",
  discardPending: "step",
  sessionInfo: "read",
  recordUse: "repeatable",
  accountSessions: "read",
  endOtherSessions: "change",
  accountProfile: "read",
  changeName: "change",
  changePassword: "change",
  accessTokens: "read",
  createAccessToken: "change",
  revokeAccessToken: "change",
  endSession: "repeatable",
  listProjects: "read",
  createProject: "change",
  projectRecord: "read",
  recordProjectActivity: "repeatable",
  listAllProjects: "read",
  projectMembers: "read",
  addProjectMember: "change",
  changeProjectMemberRole: "change",
  removeProjectMember: "change",
  listAccounts: "read",
  accountDetail: "read",
  changeAccountRole: "change",
  deactivateAccount: "change",
  reactivateAccount: "change",
  renameAccount: "change",
  changeAccountEmail: "change",
  signAccountOut: "change",
  issueResetLink: "change",
  cancelResetLink: "change",
  cancelInvitation: "change",
  resetAccountTwoStep: "change",
  requireAccountTwoStep: "change",
  revokeAccountToken: "change",
  activityRead: "read",
  settingsRead: "read",
  mapsGoogleKey: "read",
  settingsInstallation: "change",
  settingsSignIn: "change",
  settingsMaps: "change",
  settingsEmail: "change",
  settingsAgentAccess: "change",
  settingsEmailTest: "sending",
  emailInvitation: "sending",
  resetLinkInfo: "read",
  useResetLink: "change",
  askPasswordReset: "change",
  adminRecoveryAttempt: "step",
  adminRecoveryInfo: "read",
  adminRecoveryUse: "change",
  admit: "read",
  admitToken: "step",
  createInvitation: "change",
  invitationInfo: "read",
  acceptInvitation: "change",
  deploymentKeyState: "read",
  twoStepState: "read",
  accountCheck: "step",
  startTwoStep: "change",
  confirmTwoStep: "change",
  turnOffTwoStep: "change",
  renewRecoveryCodes: "change",
  // Only in an acceptance build, and only in the test build.
  activitySeed: "change",
  testChange: "change",
  // A project's room.
  readProject: "read",
  readNews: "read",
  changeItems: "identified",
} as const satisfies Record<string, OperationKind>;

/** What `operation` is. Throws for one that is not declared, so that it is never sent by a rule nobody chose. */
export function operationKind(operation: string): OperationKind {
  if (!Object.hasOwn(OPERATIONS, operation)) throw new Error(`Object operation ${operation} is not declared in operations.ts.`);
  return OPERATIONS[operation as keyof typeof OPERATIONS];
}
