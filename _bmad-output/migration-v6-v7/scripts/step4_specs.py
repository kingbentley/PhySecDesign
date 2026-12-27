# /// script
# dependencies = ["pyyaml"]
# ///
"""Step 4: the 20 spec folders. SPEC.md becomes the epic file, stories.yaml the entries, each build file a plan; the other
files move beside the epic file, and SPEC.md and stories.yaml go to archive-v6/ unchanged."""
import posixpath, re, sys
sys.dont_write_bytecode = True
from common import *
from data import *
from entries import *
import step3_tree as tree

NOT_RULES = {"Why", "Capabilities", "Constraints", "Non-goals", "Access and restore", "Limits recorded", "Success signal", "Assumptions"}
IN_ARCHIVE = re.compile(r"^(Decisions|Notes for|Deferred-work|Code Map|A deployed run)")


def bullets(text):
    return re.sub(r"\n{2,}(?=- )", "\n", text.strip())


def companion_paths(spec_rel):
    head = src(spec_rel).split("\n---\n", 1)[0]  # some status lines are not valid YAML, so the lists are read as lines
    lists = {k: re.findall(r"(?m)^  - (.+?)\s*$", v) for k, v in re.findall(r"(?m)^(companions|sources):[^\n]*\n((?:  - .*(?:\n|\Z))*)", head + "\n")}
    base = posixpath.dirname(OUT + spec_rel)
    where = lambda p: new_target(posixpath.normpath(posixpath.join(base, p)))
    return [where(p) for p in lists.get("companions", [])], [where(p) for p in lists.get("sources", [])]


def render(key):
    n, m = key
    st = STORIES[key]
    spec_rel = f"specs/{st['spec']}/SPEC.md"
    rel = f"{epic_dir(n, m)}/{st['slug']}.md"
    secs = sections(src(spec_rel))
    by = dict(secs)
    beside = sorted(OUT + new for old, new in MOVES.items()
                    if old.startswith(f"specs/{st['spec']}/") and "/stories/" not in old and new.startswith(epic_dir(n, m) + "/"))
    named, sources = companion_paths(spec_rel)
    companions = beside + [c for c in named if c not in beside]
    archived = OUT + MOVES[spec_rel]
    s = po(tree.sentence(st))
    fix = lambda t: relink(po(t), spec_rel, rel)
    reqs = []
    for r, (c, intent, success) in enumerate(capabilities(key), 1):
        lines = f"- R{r} (CAP-{c}): {intent} Success: {success.strip()}".split("\n")
        depth = min([len(x) - len(x.lstrip()) for x in lines[1:] if x.strip()] + [99])
        reqs.append("\n".join([lines[0].rstrip()] + ["  " + x[depth:] for x in lines[1:] if x.strip()]))
    body = [fm_block(tree.epic_head(n, m, status="done", sources=[archived, tree.EPICS_NEW, *(x for x in sources if x != tree.EPICS_NEW)],
                                    companions=companions)),
            f"# Story {n}.{m}: {st['title']}\n", "## Description\n", s + "\n", fix(by["Why"]).strip() + "\n",
            "## Outcome\n", tree.outcome(s) + "\n", "## Requirements\n", *(fix(r) for r in reqs),
            "\n## Constraints\n", fix(bullets(by["Constraints"]))]
    for h, text in secs:
        if h and h not in NOT_RULES and not IN_ARCHIVE.match(h):
            body.append(f"\n### {po(h)}\n\n{fix(text).strip()}")
    body += ["\n## Done when\n", fix(bullets(by["Success signal"])) if by["Success signal"].strip().startswith("- ") else "- " + fix(by["Success signal"]).strip()]
    body += ["\n## Boundaries\n", fix(bullets(by["Non-goals"]))]
    for h in ("Access and restore", "Limits recorded"):
        if by.get(h, "").strip():
            body.append(f"\n### {h}\n\n{fix(by[h]).strip()}")
    kinds = lambda p: "companion" if p in beside else "architecture" if "/architecture-" in p else "ux" if "/ux-" in p else "source"
    body += ["\n## References\n", *tree.epic_refs(n, m), f"- spec (version 6, with its decisions and code map where it had them) — {archived}",
             *(f"- {kinds(c)} — {c}" for c in companions if c != tree.EPICS_NEW),
             *(f"- source — {x}" for x in sources if x != tree.EPICS_NEW)]
    notes = tree.waits(n, m) + [f"- Assumption: {x[2:]}" for x in re.sub(r"\n(?!- )\s*", " ", bullets(fix(by["Assumptions"]))).split("\n") if x.startswith("- ")]
    body += ["\n## Notes\n", *notes]
    write(rel, "\n".join(body))


if __name__ == "__main__":
    git_move([r for r in MOVES if r.startswith("specs/")])
    for key, rows in BUILDS.items():
        if "spec" not in STORIES[key]:
            continue
        render(key)
        listed = [r for r in rows if r["rel"].startswith("specs/")]
        write_entries(key, listed, "")
        for r in listed:
            convert_plan(key, r)
    print("spec folders converted:", sum("spec" in s for s in STORIES.values()))
