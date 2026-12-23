# /// script
# dependencies = ["pyyaml"]
# ///
"""Item 5: `tickets.py find` returns the plan of every build, asked for by its reference inside its initiative (18.4b)."""
import subprocess, sys
from concurrent.futures import ThreadPoolExecutor
sys.dont_write_bytecode = True
from common import *


def find(job):
    key, r = job
    a = [sys.executable, str(ROOT / "_bmad/method/scripts/tickets.py"), "--project-root", str(ROOT), "find", str(STORE / PROG / "tickets" / initiative(key[0])), f"{key[1]}.{r['id']}"]
    p = subprocess.run(a, cwd=ROOT, capture_output=True, text=True, encoding="utf-8")
    return key, r["id"], p.returncode, r["plan"] in p.stdout, (p.stdout + p.stderr)[:200]


jobs = [(k, r) for k, rows in BUILDS.items() for r in rows]
with ThreadPoolExecutor(8) as ex:
    res = list(ex.map(find, jobs))
bad = [x for x in res if x[2] or not x[3]]
print(f"find: {len(res) - len(bad)} of {len(res)} builds returned with their plan", *bad[:5], sep="\n")
