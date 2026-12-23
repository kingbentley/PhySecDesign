# /// script
# dependencies = ["pyyaml"]
# ///
"""Step 2: create the program folder and move the documents. Paths inside them are rewritten in step 6."""
import re, sys
sys.dont_write_bytecode = True
from common import *

TYPES = {"prd-": "prd", "ux-": "ux", "architecture-": "architecture", "domain-": "domain", "app-review-": "app-review",
         "implementation-readiness": "implementation-readiness", "sprint-change-proposal-": "sprint-change-proposal"}

git_move([r for r in MOVES if r in FLAT_DOCS or any(r.startswith(d + "/") for d in DOC_DIRS)])

for rel in FLAT_DOCS + [f"{d}/{main}" for d, main in DOC_DIRS.items()]:
    path = STORE / MOVES[rel]
    raw = path.read_bytes().decode("utf-8")
    nl = "\r\n" if "\r\n" in raw else "\n"
    fm, _ = frontmatter(raw)
    want = {"type": next(t for p, t in TYPES.items() if path.stem.startswith(p)),
            "title": re.search(r"^# (.+?)\s*$", raw, re.M)[1],
            "created": str(fm.get("date") or (re.search(r"\d{4}-\d\d-\d\d", path.stem) or ["2026-11-18"])[0])}
    add = [f"{k}: {q(v) if k == 'title' else v}" for k, v in want.items() if k not in fm]
    if fm:
        raw = raw.replace("---" + nl, "---" + nl + "".join(a + nl for a in add), 1) if add else raw
    else:
        raw = nl.join(["---", *add, "---", "", ""]) + raw
    path.write_bytes(raw.encode("utf-8"))
    print(path.name, add)
