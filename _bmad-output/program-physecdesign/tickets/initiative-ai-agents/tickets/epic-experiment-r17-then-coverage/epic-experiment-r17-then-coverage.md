---
tracker_id: "SCRUM-43"
type: epic
title: "Story 11.3: Experiment R17, then coverage and estimates for agents"
parent: "initiative-ai-agents"
covers: ["R8", "R9"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 11.3: Experiment R17, then coverage and estimates for agents

## Description

As a designer working with an agent, I want the agent to get the same coverage and estimate figures that I see, so that its suggestions rest on the app's own calculations.

## Outcome

Its suggestions rest on the app's own calculations.

## Source criteria

As a designer working with an agent, I want the agent to get the same coverage and estimate figures that I see, so that its suggestions rest on the app's own calculations.

Covers: FR-77 (coverage and estimates), NFR-4, AD-9, AD-13, AD-22, experiment R17.

**Core behaviour**
- Experiment R17 runs the coverage calculation on the acceptance-size test project, inside one request, on a deployed Cloudflare test installation and under the self-hosted configuration, and records CPU time, wall time, peak memory and each host's configured limits.
- The calculation fits one request on a host when it uses at most half of every configured limit; the shipped self-hosted configuration sets the container's CPU and memory limits equal to Cloudflare's, and those are the limits used there. (CG-18 · value)
- If R17 shows the calculation fits on both hosts, an API route returns a floor's coverage results in its reply. (CG-09 · decision)
- If R17 shows it does not fit on one host or on both, the route starts a job on both hosts and a second route returns its result when done, so the two hosts behave alike. (CG-09 · decision)
- A job's first reply gives its identifier and a suggested wait, and the tool's description tells the agent to fetch the result after that wait.
- An API route returns the estimate of the current design.
- Both routes use the calculation and estimate code of the shared module, unchanged from the browser's.
- For the same saved design, counts and categories an agent obtains equal those the app shows in Chrome, and areas and percentages agree to within 0.1 percent or 0.1 percentage points. (CG-19 · value)

**Refusals and edge cases**
- A result whose inputs changed while it was calculated is returned marked as out of date, with the inputs' fingerprint.
- A calculation that exceeds its time allowance returns incomplete with the reason; sampling is never coarsened to finish (AD-9).
- A job's result can be fetched only with the token that started it or by its owner, and only while the token and the owner may still read the project.
- At each step and when its result is fetched, a job checks again that its token is valid, agent access is on and the owner may read the project, and otherwise stops with the reason.
- A job whose floor or project is deleted or archived stops with the reason code "target gone".
- A job running when an update changes the code version is restarted under the new version with the same identifier, and its result says it was restarted.
- A job not finished within 1 hour is given up with the reason, and a result is kept for 24 hours. (CG-34 · value)
- A token may have at most 3 jobs running and a person at most 5; a further job is refused with the limit stated. (CG-34 · value)

**Evidence to record**
- R17's measurements on both hosts are recorded in the experiments record.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-ai-agents/initiative-ai-agents.md, section Requirements, R8, R9
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 11.3: Experiment R17, then coverage and estimates for agents"
