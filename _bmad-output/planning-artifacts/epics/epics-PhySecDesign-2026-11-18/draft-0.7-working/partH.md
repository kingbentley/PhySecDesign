## Epic 12: Known limits and fixes

**Outcome.** Faults found in finished work are fixed, and limits accepted for now are kept in one visible place, so that an epic can close and the next can start without losing track of either.

**Depends on.** Epic 1 complete. Each story names anything else it needs.

**Why here.** This is the Epic 12 that Jira already holds (SCRUM-311) for limits accepted until after the proof of concept. On 2026-12-23 Kevin decided that fixes to finished work go in it too. The accepted limits stay in Jira and in `accepted-limits.md`, and only the fixes are stories here. They are not built last: story 12.1 is built before story 2.1, and story 12.2 alongside Epic 2. A problem in a screen that a planned story rebuilds is not listed here; it is written into that story instead, so that nothing is fixed twice. Later findings in finished work are added here through a sprint change proposal.

### Story 12.1: Changes made during an update are kept once, and one failing job does not stop the others

As an administrator, I want a change made while the software updates to happen once and be reported truthfully, and background work to carry on when one job fails, so that an update or a fault never leaves duplicates or silent gaps.

Covers: NFR-2 (a save is acknowledged truthfully), NFR-8, AD-5, AD-20.

**Core behaviour**
- A change to an account, an invitation, a project or its members that was saved just before its object stopped for an update is not made a second time.
- When the server cannot tell whether such a change was saved, the person is told that it may have been, and the page shows the current state from the server. (CH-01)
- "Updating, try again shortly" is shown only when nothing was saved.
- A sign-in interrupted this way asks the person to sign in again and does not say that the email or password is wrong.
- Accepting an invitation interrupted this way says that the account may already exist and offers sign-in, and does not say that the link no longer works.
- When a background job fails, every other job due in the same object still runs at its time.
- A failed job is tried again later without anyone doing anything.
- An object that starts with jobs recorded and no alarm set sets its alarm again.

**Refusals and edge cases**
- A read interrupted by an update is repeated once, as today.
- An email message is still never sent twice, as story 1.10c requires.
- Each failure of a job is recorded in the runtime log with the kind of job and no personal data.

**Limits and values**
- A failed job is tried again after 1 minute, and the wait doubles after each failure up to 1 hour. (CH-02)

**Evidence to record**
- Two releases call one installation so that an update interrupts each of these at least 20 times: creating a project, inviting a person, adding a member, changing a role, resetting a password, signing in and accepting an invitation. For each, some runs are interrupted before the change is saved and some after it is saved but before its reply. A run with no interruption does not count, and the test sends each request once and repeats nothing itself.
- In every such run, a change reported as saved is found made exactly once, a change refused with "Updating, try again shortly" is found not made, and a change reported as possibly saved is found made once or not at all.
- Apart from success and "Updating, try again shortly", an interrupted sign-in answers only by asking the person to sign in again, and an interrupted acceptance only by saying that the account may already exist and offering sign-in.
- Under the self-hosted runtime, a job that always fails and a job due just after it are scheduled together, and the second runs on time.

Notes: Found by the [app review of 2026-12-23](../../research/app-review-2026-12-23.md). It corrects the reasoning of decision D-11 of story 1.2, which accepted this area as safe on the ground that a stop always comes before anything is written. Saves of project items are not affected, because each carries an operation identifier (AD-5, story 2.2a).

### Story 12.2: Common passwords are refused

As an administrator, I want passwords that attackers try first to be refused, so that a person cannot protect an account with one of them.

Covers: FR-67, NFR-5 (accounts).

**Core behaviour**
- A new password found in a list of common passwords is refused at set-up, when accepting an invitation, when changing a password, when using a reset link and in administrator recovery.
- The refusal reads "This password is too easy to guess. Choose another."
- A password made of one repeated character, or of a simple run such as 123456789012, is refused in the same way.
- The comparison ignores the difference between capital and small letters.
- The check runs on the server with a list held in the build, and nothing about the password is sent to another service.

**Refusals and edge cases**
- A password already in use keeps working until it is changed.
- A refused password is not repeated in the reply and is not logged.

**Limits and values**
- The list holds at least 10,000 common passwords of 12 characters or more. (CH-03)
- The shortest password allowed stays 12 characters, whether or not two-step verification is on. (CH-04)

**Evidence to record**
- The source and licence of the list, and the size it adds to the server build.

Notes: Found by the [app review of 2026-12-23](../../research/app-review-2026-12-23.md): the finished screens accept passwordpassword and 123456789012.
