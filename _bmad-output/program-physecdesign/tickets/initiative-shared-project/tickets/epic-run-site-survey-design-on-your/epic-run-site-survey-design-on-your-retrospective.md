---
epic: epic-run-site-survey-design-on-your
date: 2027-01-01
verdict: accepted-with-open-items
criteria: declared
headless: true
---

# Retrospective: run Site Survey Design on your own server over HTTPS (version 6 story 2.21, SCRUM-193)

## Epic summary

| Ticket | Status | Requirements | Commits |
| --- | --- | --- | --- |
| 1 The image starts, prints one set-up code and guards its data (SCRUM-451) | done | E21-REQ-01 to 20 | `8cf65ed` to `b290f46`, `9c36ac0` |
| 2 A browser reaches it over HTTPS with the operator's certificate (SCRUM-452) | done | E21-REQ-21 to 41 | `fde72a8` to `4ee0ef9`, `fedd9ac` to `4bdd01a` |
| 3 A certificate comes and is renewed for the host name alone (SCRUM-453) | done | E21-REQ-42 to 49 | `5ffe681`, `00facb7`, `83c5f77`, `4964036` |
| 4 An operator's settings outlive a new image, and the manual leads to a working server (SCRUM-454) | done | E21-REQ-50 to 58 | `eda5565`, `bc4f63a`, `f5466d7`, `2840d73` |
| The whole story: the walk, its review, CodeRabbit's fifth round | | | `e936957` to `49ca57e` |

No pending tickets. Sources: the epic, `decisions.md`, the four result files with the records of their reviews, the git log from `f500fed` to `49ca57e`, the orchestrator's rulings on parts 3 and 4, the walk's script and its output, the reviews and comments of pull request 63, `deferred-work.md`, `accepted-limits.md`, `REVIEW.md`, `TESTING.md` and both `AGENTS.md`. No test was run for this file.

## What the separate reviews found and the builders' own did not

Each part had two passes by its builder, then a fresh agent. Parts 1 and 3 had a second review of their fixes. "T" is the ticket.

| Kind of fault | Found | Why the builder's review passed it (by reading the records) |
| --- | --- | --- |
| **A fault that looks like a normal state** | Records partly lost: a start took them for a new installation and printed a set-up code (T1, F1; again by another way, G1). A change of host name began an empty installation (T4, R4-2). HTTPS dead while health was green (T3, G2) | The builder tested the states it had named. Nobody had asked what else gives the same signs |
| **A change that was saved, answered "try again"** | The web server gave 503 with `Retry-After` for every method: 11 changes saved in 56 such answers (T2, R1; D-6, 8). The Users page and the members said "Not saved" for `internal_error` (whole story, P1) | The 503 was E21-REQ-39 to the letter. That a program sends it again was not thought of |
| **A promise that ended** | "Tries again by itself" stopped for good after a rehearsal that passed (T3, F1), and after 30 days or a failed test of the storage (D-2, 22) | The check stopped and started the authority once. The ends are in the library's source |
| **Advice that does harm or cannot work** | The copy of the data could be corrupt with exit code 0 and empty the earlier copy (T4, R4-1). A line gave a command for a file that was not there (W1). `installation.json` written as the line said lost the set-up note; a command that worked once only (CodeRabbit, fifth round, 2 and 5) | The lines were read, not followed |
| **A step of the manual that undoes an earlier one** | "A second installation": step 3 of Install, done again, wiped the ports just set (CodeRabbit, fifth round, 1) | See the walk |
| **A try that proves less than it says** | 1 byte written passed a nearly full volume (T3, F2); the top folder alone was tried (G1) | The fix of the first left the second |
| **A wrong claim in the records** | "Without the list of certificate authorities no certificate comes from Let's Encrypt" stood in the result file, in `decisions.md` and in a comment, until the pinned Caddy was asked (`caddy build-info`; the orchestrator's rulings on part 3). "Naming the rehearsal authority would order twice" kept T3's F1 in place. One lost request in 2,036 was put off to story 2.24; it was a fault of Caddy's reload, about 1 in 18 with new connections all the time (D-2, 25) | A cause or a library's behaviour was written down as known and then relied on. The first still stands in the message of `eda5565`, which is pushed |

## The walk

72 checks on `4964036`, all passed in the second run; the first had failed on two texts of the walk's own script.

- **Shown:** the parts together, as an operator meets them: set-up, a renewal, two installations, a change of name with and without `COMPOSE_PROJECT_NAME`, the removal, no secret in any log. The two walks of part 4's builder found what reading had not: a pasted block lost its later lines to `docker compose run`.
- **Missed, the wrong order in "A second installation":** the script used one function for both installations. It made `.env` and then added the ports, so it did not follow the text, and its record said "As written: Yes". Corrected in part 4's result file.
- **Missed, the closed `authorities/` folder (W1):** it ran as root, on source files unpacked with open folders. The review of the whole story asked about a clone made with `umask` 027 or 077.
- **Found no fault of the product,** as six reviews had gone over the parts before it.

## Worth keeping

- **Reviews in a worktree of their own, beside the builder.** From part 2 on the reviewer worked on a fixed commit in a separate worktree while someone else built. By the worktree's log and the commits: part 2's review beside the fixes of CodeRabbit's first round, part 3's beside part 4's build, part 4's beside part 3's fixes, part 3's second beside part 4's fixes. In part 1, without this, the two reviews and their fixes took 68 minutes, and part 2 began only after them. The price: fixes of part 3 came on top of part 4, and two agents share the machine and its ports 80 and 443.
- **Reviewers who ran the attack.** They broke volumes, killed the application during changes, read certmagic's source and ran two authorities. Each finding came with a way to repeat it.
- **Faults put in, one at a time.** They showed checks that could not fail: the renewal check passed on Caddy's last-moment renewal, the image check passed a set-up code given from outside.
- **One table for what the web server says about its certificate** (`web/automatic-state.mjs`), made in the fix round of the first review. The second review found one row to tighten.

## What cost time

- **From the first commit to the last, 8 hours 32 minutes; the last 1 hour 57 of them reviews, fixes and the walk,** after part 4 was built (`bc4f63a` to `49ca57e`): five commits of fixes, two of them with findings of CodeRabbit.
- **Automatic certificates took three rounds** (`5ffe681`, `83c5f77`, `4964036`). What the library does on failure was learned from its source only at the first review.
- **Long checks:** the image check 501 s, the certificates check 329 s, emulated arm64 292 s and more, run again for most rounds.
- **CodeRabbit during the build.** Rounds were asked for by someone on GitHub while parts were being built. The records number them up to five; GitHub holds four reviews with findings (on `b290f46`, `fedd9ac`, `00facb7` and `4964036`), and the third, on `a7c1603`, found nothing. They brought real faults, the last round most of all.

## Lessons

1. **Ask what else looks the same.** Before code acts on a state, name the faults that give the same signs; the dangerous ones here looked like a new installation, a healthy server and a change that never came.
2. **Advice is part of the product.** A line or a step that tells someone what to do is tested by doing it, as written and in the state in which it is shown.
3. **A walk follows the text, not a script's own order.** Otherwise it proves the product and says nothing of the manual.
4. **A claim about someone else's program is checked in the pinned version before it is written down.** The same holds for the cause of a rare failure: until it is looked at, write "not known".
5. **Review one part in a worktree of its own while the next is built.** The reviewer has a commit that stands still, and nobody waits.

## Environment improvements

Applied, as the orchestrator asked:

1. **`REVIEW.md`, two questions** (add): "Can a fault look like a normal state?" (lesson 1) and "Does the advice work for the person who follows it?" (lesson 2 and the promises).
2. **`TESTING.md`, "The self-hosted images", two lines** (add): the certificates check, which was not described there, and how to walk the manual (lesson 3).
3. **`AGENTS.md`** (tighten): story 2.21 in "Open items" and "Built so far", and where the self-hosted files are.

Not applied:

- **Lesson 4** has its rule for failures already in `TESTING.md` ("Name a cause from what failed").
- **Lesson 5** belongs in the orchestrator's brief for the next story.

## Optional code follow-ups

- The two places that still answer an unknown outcome as a refusal (`deferred-work.md`, "story 2.21, review of the whole story", Epic 12).

## Closure check

Made against the result files and the review of the whole story; not by a separate agent.

| Done when | Verdict |
| --- | --- |
| Every source criterion, as D-6 reads the one on plain HTTP | Met, with the deviations named by the review of the whole story (part 4's result file): a private authority in place of a public one, server addresses refused over plain HTTP |
| The manual's steps lead to a signed-in administrator over HTTPS | Met with certificate files. Not shown: the images built by `docker compose up` itself on a server |
| Two installations share nothing | Met: image check, group `https`; the walk |
| A certificate obtained and renewed from a private authority, and what that leaves unproven is said | Met |
| The image starts on an x64 and an arm64 machine in continuous integration | **Open.** The pull request was marked ready on 2027-01-01 at `49ca57e` and its full run is under way; the result on x64, on a real arm64 machine and for IPv6 is not known here |
| Each entry marked as taken is closed or narrowed | Met, by the `update` lines of `deferred-work.md` and `accepted-limits.md` |
| The program's definition of done (C18) | Open until all checks have passed on the pull request's last commit |

**Left open:**

- Certificates by themselves with a public authority are unproven, and pull request 63 waits for that test. `deferred-work.md`, "story 2.21, part 3", has what it needs and its owner.
- The last fixes, `8d24a2b` and `a2a857f`, were read by no fresh agent: the review of the whole story and CodeRabbit both stopped at `4964036`. They touch the line about `installation.json`, which kept certificates are set aside, and what two pages say of a change whose outcome is not known. The second review of the whole story, after this file, read `418dca7`, which holds them.
- The rest is in `deferred-work.md` and `accepted-limits.md`, with an owner where a later story takes it up.

## Verdict

**Accepted with open items, as of the merge of pull request 63.** Every requirement has evidence but these, which wait for the run on GitHub: E21-REQ-02 on a real arm64 machine, E21-REQ-20 (continuous integration) and E21-REQ-31 with IPv6 turned on.

## Assumptions

- The epic and its tickets are set to done before the merge, as for stories 2.4 and 2.27, so that the records are true at the merge. If it is not merged, they go back.
- The skill has a headless retrospective only propose. The changes were made because the orchestrator asked for them; the product owner can overrule each.
- Why a builder's review passed a fault is read from the records, not asked of the builder.
- The public test's owner before the merge is the product owner, since it needs a server and a name; the entry named story 9.1 alone.
