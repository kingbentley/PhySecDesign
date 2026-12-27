# /// script
# dependencies = ["pyyaml"]
# ///
"""Step 5: the implementation folder and the epics workspace: numbered and pull request records into their epics, three
standalone records into backlog/, evidence into the program folder, and the version 6 tracking files into archive-v6/."""
import re, sys
sys.dont_write_bytecode = True
from common import *
from entries import *

git_move([r for r in MOVES if r.startswith(IMPL + "/") or r.startswith(f"{PA}/epics/")])

for key, rows in BUILDS.items():
    records = [r for r in rows if r["rel"].startswith(IMPL)]
    if records:
        write_entries(key, rows, "")
        for r in records:
            convert_plan(key, r)

for name, slug in STANDALONE.items():
    rel = f"{IMPL}/{name}"
    fm, body = frontmatter(src(rel))
    intent = re.search(r"(?ms)^## Intent\s*\n(.*?)(?=^</frozen|^## )", body)[1].strip()
    leaf = f"backlog/story-{slug}.md"
    write(leaf, "\n".join([
        fm_block({"type": "story", "title": po(str(fm["title"])), "after": []}),
        f"# {po(str(fm['title']))}\n", "## Description\n", relink(po(intent), rel, leaf) + "\n", "## Requirements\n",
        "Verify: the change does what the approach above says. The version 6 record states no separate criteria; its Implementation Notes say what was checked.\n",
        "## References\n", f"- plan — {OUT}backlog/story-{slug}-plan.md"]))
    convert_plan(None, {"id": f"story-{slug}", "rel": rel, "new": f"backlog/story-{slug}-plan.md", "fm": fm})
print("records placed:", sum(r["rel"].startswith(IMPL) for rows in BUILDS.values() for r in rows), "and", len(STANDALONE), "standalone")
