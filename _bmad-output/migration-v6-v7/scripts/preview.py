# /// script
# dependencies = ["pyyaml"]
# ///
"""Prints counts from the mapping and compares the folder and plan names with the plan's tables. Changes nothing."""
import re, sys
sys.dont_write_bytecode = True
from common import *

plan = (STORE / "migration-v6-v7/migration-v6-v7.md").read_text(encoding="utf-8")
tree = plan.split("## The tree in full", 1)[1]
bad = 0
for (n, m), slug, title, jk, count in re.findall(r"^\| ((?:\d+)\.(?:\d+)) \| `(epic-[^`]+)` \| (.*?) \| [^|]+ \| ([^|]+) \| ?(\d*) ?\|$", tree, re.M) and [
        ((int(a.split(".")[0]), int(a.split(".")[1])), b, c, d.strip(), e)
        for a, b, c, d, e in re.findall(r"^\| (\d+\.\d+) \| `(epic-[^`]+)` \| (.*?) \| [^|]+ \| ([^|]+) \| ?(\d*) ?\|$", tree, re.M)]:
    st = STORIES[(n, m)]
    if st["slug"] != slug or st["title"] != title or (jira(n, m) != jk and jk != "none"):
        bad += 1; print("DIFFERS", n, m, st["slug"], slug, jira(n, m), jk)
names = {(a, p) for a, p in re.findall(r"^\| (\d+\.\d+)\.\w+ \| .*? \| `(story-[^`]+)` \|", tree, re.M)}
mine = {(f"{k[0]}.{k[1]}", r["plan"]) for k, rows in BUILDS.items() for r in rows if r["rel"].startswith("specs/")}
print("plan names only in the plan:", names - mine, "only here:", mine - names)
print("stories", len(STORIES), "epics", len(EPICS), "requirements", len(REQS), "files", len(MOVES), "differs", bad)
print("entries", sum(len(r) for r in BUILDS.values()), "longest", max(len(OUT + v) for v in MOVES.values()))
for k, rows in BUILDS.items():
    print(k, [r["id"] for r in rows], [(r["id"], r["stem"]) for r in rows if "line" not in r])
