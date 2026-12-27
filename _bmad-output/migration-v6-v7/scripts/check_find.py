# /// script
# dependencies = ["pyyaml"]
# ///
"""Item 5: `tickets.py find` returns the plan of every build, asked for by its reference inside its initiative (18.4b)."""
import contextlib, importlib.util, io, sys
sys.dont_write_bytecode = True
from common import *

path = ROOT / "_bmad/method/scripts/tickets.py"
sys.path.insert(0, str(path.parent))
spec = importlib.util.spec_from_file_location("tickets", path)
tool = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tool)  # one process for all the calls; a process for each is slow on this machine
bad, n = [], 0
for key, rows in BUILDS.items():
    folder = f"_bmad-output/{PROG}/tickets/{initiative(key[0])}"
    for r in rows:
        sys.argv = ["tickets.py", "--project-root", str(ROOT), "find", folder, f"{key[1]}.{r['id']}"]
        out = io.StringIO()
        try:
            with contextlib.redirect_stdout(out):
                code = tool.main()
        except SystemExit as e:
            code = e.code
        n += 1
        if code or not str(json.loads(out.getvalue()).get("plan", "")).endswith(r["plan"]):
            bad.append((key, r["id"], code, out.getvalue()[:200]))
print(f"find: {n - len(bad)} of {n} builds returned with their plan", *bad[:5], sep="\n")
