# /// script
# dependencies = ["pyyaml"]
# ///
"""Step 3: the program file, the twelve initiatives, every epic table, and the epic files of stories without a spec folder
(158 thin ones and story 1.1). The 20 stories with a spec folder get their files in step 4, from SPEC.md."""
import re, sys
sys.dont_write_bytecode = True
from common import *
from data import *

P = f"{OUT}{PROG}"
PRD = f"{P}/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md"
UX = f"{P}/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md"
ARCH = f"{P}/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"
EPICS_NEW = OUT + MOVES[EPICS_OLD]


def prd_line(text, new_rel):
    return relink(text, PRD_OLD, new_rel)


def sentence(st):
    return st["text"].split("\n", 1)[0].strip()


def outcome(text):
    m = re.search(r", so that (.+)$", text)
    return m[1][0].upper() + m[1][1:] if m else text


def program():
    rel = f"{PROG}/{PROG}.md"
    prd = src(PRD_OLD)
    intro = re.search(r"^Site Survey Design is a web application.*$", prd, re.M)[0]
    sms = [r for r in REQS if r[0].startswith("SM-")]
    body = [
        fm_block({"type": "program", "title": "Site Survey Design", "sources": [PRD], "companions": [ARCH, UX],
                  "status": "in-progress"}),
        "# Site Survey Design\n", "## Description\n", prd_line(intro, rel) + "\n",
        "Version 6 called each initiative here an epic, each epic a story, and each story a build spec. Titles keep the version 6 words.\n",
        "## Outcome\n",
        "Physical security professionals take a property from first design to closeout, and to later changes, in one shared project, on Cloudflare or on their own server.\n",
        "## Requirements\n",
        f"One line per requirement in the \"Requirement coverage\" table of the archived `epics.md`, in its order and in the PRD's words. The PRD holds the full text of each.\n",
        *(f"- R{n} ({i}): {prd_line(t, rel)}" for n, (i, t, _) in enumerate(REQS, 1)),
        "\n## Constraints\n",
        f"Short names only. The rules are written out in {EPICS_NEW}, sections \"Standing rules\" and \"Definition of done\".\n",
        *(f"- C{n} (standing rule {n}): {r}" for n, r in enumerate(RULES, 1)),
        "- C18 (definition of done): what must pass before a story is done",
        "\n## Done when\n",
        *(f"- {i}: {prd_line(t, rel)}" for i, t, _ in sms),
        "\n## Boundaries\n",
        "- This is a proof of concept. The PRD's performance and size figures are acceptance targets for it, not commitments for a production service.",
        "- Limits accepted until after the proof of concept are in `accepted-limits.md`; work put off to a named story is in `deferred-work.md`.",
        "\n## References\n",
        f"- prd — {PRD}", f"- ux — {UX}", f"- architecture — {ARCH}",
        f"- epics (version 6, history) — {EPICS_NEW}",
        *(f"- {'research' if 'research/' in r else 'sprint change proposal' if 'sprint-change' in r else 'readiness'} — {OUT}{MOVES[r]}" for r in FLAT_DOCS),
        f"- research — {P}/domain-installer-checklists-2026-12-04/domain-installer-checklists-2026-12-04.md",
        f"- accepted limits — {P}/accepted-limits.md", f"- deferred work — {P}/deferred-work.md",
        "\n## Notes\n",
        f"- Decision: 2026-12-23, the product owner chose to shift every version 6 level by one; see {OUT}migration-v6-v7/migration-v6-v7.md.",
    ]
    write(rel, "\n".join(body))
    tables = []
    for n, e in EPICS.items():
        row = {"id": n, "slug": initiative(n), "title": f"Epic {n}: {e['title']}", "description": po(re.split(r"(?<=\.) ", e["Outcome"])[0]),
               "covers": [f"R{p}" for _, p, *_ in init_reqs(n)]}
        if n in INITIATIVE_AFTER:
            row["after"] = [{"initiative": k, "needs": v} for k, v in INITIATIVE_AFTER[n].items()]
        tables.append(toml_table("initiative", row))
    write(f"{PROG}/tickets/tickets.toml", "# The twelve version 6 epics, in build order. An id is the version 6 epic's number.\n\n" + "\n".join(tables))


def initiatives():
    for n, e in EPICS.items():
        slug = initiative(n)
        rel = f"{PROG}/tickets/{slug}/{slug}.md"
        reqs = init_reqs(n)
        fields = {"tracker_id": jira(n), "type": "initiative", "title": f"Epic {n}: {e['title']}", "parent": PROG,
                  "covers": [f"R{p}" for _, p, *_ in reqs], "after": [initiative(k) for k in INITIATIVE_AFTER.get(n, {})]}
        if n == 12:
            fields["tracker_id"] = "SCRUM-311"
        if SPRINT.get(f"epic-{n}") == "done":
            fields["status"] = "done"
        body = [fm_block(fields), f"# Epic {n}: {e['title']}\n", "## Description\n",
                f"**Depends on.** {relink(po(e['Depends on']), EPICS_OLD, rel)}\n", f"**Why here.** {relink(po(e['Why here']), EPICS_OLD, rel)}\n",
                "## Outcome\n", relink(po(e["Outcome"]), EPICS_OLD, rel) + "\n", "## Requirements\n",
                *(f"- R{r} (parent R{p}): {i}, {prd_line(t, rel)}" for r, p, i, t, _ in reqs),
                "\n## Constraints\n", f"All eighteen constraints of the parent bind this initiative: {P}/{PROG}.md, section Constraints.",
                "\n## Done when\n", *(f"- {d}" for d in DONE_WHEN[n]),
                "\n## Boundaries\n",
                "- A requirement line that other initiatives also cover is met here only as far as the epics below take it; the parent's `tickets.toml` shows who shares it.",
                "\n## References\n", f"- parent — {P}/{PROG}.md, section Requirements",
                f"- source — {EPICS_NEW}, section \"Epic {n}: {e['title']}\"", "\n## Notes\n",
                "- Assumption: the `Done when` list was proposed on 2026-12-23 from the requirement lines and waits for the product owner to confirm it."]
        body += [f"- Waits on {initiative(k)} because: it needs {v}." for k, v in INITIATIVE_AFTER.get(n, {}).items()]
        if n == 12:
            body.append("- Decision: 2026-12-23, story 12.1 is built before story 2.1, and story 12.2 alongside Epic 2.")
        write(rel, "\n".join(body))
        tables = []
        for (a, m), st in STORIES.items():
            if a != n:
                continue
            row = {"id": m, "slug": st["slug"], "title": f"Story {n}.{m}: {st['title']}", "description": po(sentence(st)),
                   "covers": epic_covers(n, m), "v6_key": st["key"]}
            if (n, m) in EPIC_AFTER:
                row["after"] = [{"epic": k, "needs": v} for k, v in EPIC_AFTER[(n, m)].items()]
            tables.append(toml_table("epic", row))
        write(f"{PROG}/tickets/{slug}/tickets/tickets.toml",
              f"# The version 6 stories of Epic {n}, in build order. An id is the story's number within the epic.\n\n" + "\n".join(tables))


def epic_covers(n, m):
    return [f"R{r}" for r, *_, refs in init_reqs(n) if (n, m) in refs]


def epic_head(n, m, **extra):
    st = STORIES[(n, m)]
    return {"tracker_id": jira(n, m), "type": "epic", "title": f"Story {n}.{m}: {st['title']}", "parent": initiative(n),
            "covers": epic_covers(n, m), "sources": [EPICS_NEW], "companions": [],
            "after": [STORIES[(n, k)]["slug"] for k in EPIC_AFTER.get((n, m), {})], **extra}


def epic_refs(n, m):
    st = STORIES[(n, m)]
    return [f"- parent — {P}/tickets/{initiative(n)}/{initiative(n)}.md, section Requirements"
            + (f", {', '.join(epic_covers(n, m))}" if epic_covers(n, m) else ""),
            f"- source — {EPICS_NEW}, section \"Story {n}.{m}: {st['title']}\""]


def waits(n, m):
    return [f"- Waits on {STORIES[(n, k)]['slug']} because: it needs {v}." for k, v in EPIC_AFTER.get((n, m), {}).items()]


def thin(n, m):
    st = STORIES[(n, m)]
    rel = f"{epic_dir(n, m)}/{st['slug']}.md"
    s = po(sentence(st))
    body = [fm_block(epic_head(n, m, refined=False)), f"# Story {n}.{m}: {st['title']}\n", "## Description\n", s + "\n",
            "## Outcome\n", outcome(s) + "\n", "## Source criteria\n",
            relink(st["text"], EPICS_OLD, rel), "\n## Done when\n",
            "- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.",
            "\n## Boundaries\n", "- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.",
            "\n## References\n", *epic_refs(n, m)]
    w = waits(n, m)
    if w:
        body += ["\n## Notes\n", *w]
    write(rel, "\n".join(body))


def first_story():
    """Story 1.1 was built from its text in epics.md, without a spec folder."""
    n, m = 1, 1
    st = STORIES[(n, m)]
    rel = f"{epic_dir(n, m)}/{st['slug']}.md"
    reqs, group, notes = [], "", []
    for line in st["text"].split("\n"):
        g = re.match(r"^\*\*(.+)\*\*$", line)
        if g:
            group = g[1]
        elif line.startswith("- "):
            reqs.append(f"- R{len(reqs) + 1} ({group}): {line[2:]}")
        elif line.startswith("Notes: "):
            notes.append(line[7:])
    covers_line = re.search(r"^Covers: (.*)$", st["text"], re.M)[1]
    s = po(sentence(st))
    body = [fm_block(epic_head(n, m, status="done")), f"# Story {n}.{m}: {st['title']}\n", "## Description\n", s + "\n", f"Covers: {covers_line}\n",
            "## Outcome\n", outcome(s) + "\n", "## Requirements\n", *(relink(po(r), EPICS_OLD, rel) for r in reqs),
            "\n## Constraints\n", f"The parent's constraints: {P}/{PROG}.md, section Constraints.",
            "\n## Done when\n", "- Every requirement above is met. The story was built and merged in version 6.",
            "\n## Boundaries\n", *(f"- {relink(po(x), EPICS_OLD, rel)}" for x in notes),
            "\n## References\n", *epic_refs(n, m)]
    write(rel, "\n".join(body))
    return len(reqs)


if __name__ == "__main__":
    program()
    initiatives()
    first_story()
    done = 1
    for key, st in STORIES.items():
        if st["status"] != "done":
            thin(*key)
            done += 1
    print("epic files written:", done)
