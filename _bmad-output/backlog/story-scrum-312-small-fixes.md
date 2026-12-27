---
type: story
title: "SCRUM-312: password-equals-email check ignores surrounding spaces; reword unused invitations"
after: []
---

# SCRUM-312: password-equals-email check ignores surrounding spaces; reword unused invitations

## Description

**Problem:** Jira SCRUM-312 (under Epic 1, SCRUM-4) holds two small fixes ruled on 2026-12-04 ("Claude, accepted on the product owner's instruction, 2026-12-04"; `accepted-limits.md`, "Rulings of 2026-12-04 on five rows that had none", rulings 1 and 5; `deferred-work.md` story 1.2 entry, `ruling:` line). (1) The rule that a password may not be the account's email is evaded by spaces around the password: " name@example.com " is accepted for that email. (2) "The account's unused invitations" could be read as invitations to the account, where it means the invitations the account sent that are not yet accepted.

**Approach:** Verify each problem in the code first. (1) The comparison ignores spaces around the password as well, everywhere the rule is applied (set-up, story 1.2; accepting an invitation, story 1.4; changing a password, story 1.6; the pages and the server alike), through one shared comparison where the code has one; a password with spaces around it that is not the email stays accepted and is stored and checked exactly as typed. Server tests for each route that applies the rule and a unit test for the comparison. (2) Reword the phrase wherever it appears (code, tests, `wording.md`) to say who sent the invitations and that they are the ones not yet accepted. Close the two rows in `accepted-limits.md` and adjust its counts; update the `deferred-work.md` entry. One local commit, not pushed; `sprint-status.yaml` untouched.

## Requirements

Verify: the change does what the approach above says. The version 6 record states no separate criteria; its Implementation Notes say what was checked.

## References

- plan — _bmad-output/backlog/story-scrum-312-small-fixes-plan.md
