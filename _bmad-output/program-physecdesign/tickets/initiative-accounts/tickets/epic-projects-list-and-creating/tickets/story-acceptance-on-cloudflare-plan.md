---
ticket: 5
title: "Story 1.7, spec 5: Two installations on Cloudflare (optional)"
type: 'chore'
created: '2026-11-30'
status: 'dropped'
route: 'dispatch'
story_key: '1-7-projects-list-and-creating-a-project'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-7-projects-list-and-creating-a-project/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-projects-list-and-creating/decisions.md'
---

> D-10. Optional. Run only with Kevin's explicit go-ahead for this run; a build session never starts it by itself.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Criterion 10 names installations "deployed from the same build"; the local proof uses two local installations.

**Approach:** Deploy the built Worker twice to the "PhySec Site Studio" test account under two temporary names, set each up, create a project on one, and check the other. Supports criterion 10.

## Boundaries & Constraints

**Always:** only that account; only temporary Worker names; set-up codes and passwords never written to a file, log or message (they go from the deploy output to the page by hand or through the process's memory only); both Workers deleted afterwards and the deletion confirmed by listing.

**Ask First:** everything in this spec, once, before the run.

**Never:** any other account or Worker; a production name.

## I/O & Edge-Case Matrix

| Scenario | Expected |
|---|---|
| Project made on Worker A | listed on A |
| Its address on Worker B | "Project not found" |
| B's list | does not hold it |

</frozen-after-approval>

## Verification

The record lists the Worker names, the times, each check's outcome, and the deletion.

## Done looks like

The three rows observed, or the run not given the go-ahead and recorded as not run.
