# /// script
# dependencies = ["pyyaml"]
# ///
"""Step 9: the path mentions outside the store that the plan lists. AGENTS.md is left to the session that ordered this."""
import sys
sys.dont_write_bytecode = True
from common import *

A = f"{OUT}{PROG}"
ARCH = "architecture-PhySecDesign-2026-11-18"
PROPOSAL = "sprint-change-proposal-2026-12-23-fixes-from-review"
EDITS = {
    "README.md": [("[`_bmad-output/planning-artifacts/`](_bmad-output/planning-artifacts/): product planning documents.",
                   f"[`{A}/`]({A}/): product planning documents and the ticket tree.")],
    ".github/workflows/test.yml": [
        ("(_bmad-output/implementation-artifacts/ci-speedup-2026-11-29.md)", f"({A}/ci-speedup-2026-11-29.md)"),
        ("(_bmad-output/implementation-artifacts/spec-ci-browser-install-retry.md)", "(_bmad-output/backlog/story-ci-browser-install-retry-plan.md)")],
    "docs/user-manual/COVERAGE.md": [
        ("Every story marked `done` in `sprint-status.yaml` at that commit.",
         f"Every story marked `done` in `sprint-status.yaml` at that commit. Since 2026-12-23 a story's status is in the ticket tree, `{A}/tickets/`.")],
    "experiments/README.md": [(f"](../_bmad-output/planning-artifacts/architecture/{ARCH}/architecture.md)", f"](../{A}/{ARCH}/{ARCH}.md)")],
    "experiments/coverage-accuracy/README.md": [(f"](../../_bmad-output/planning-artifacts/{PROPOSAL}.md)", f"](../../{A}/{PROPOSAL}/{PROPOSAL}.md)")],
}
for name, pairs in EDITS.items():
    path = ROOT / name
    raw = path.read_bytes().decode("utf-8")
    for old, new in pairs:
        if new in raw:
            continue
        assert raw.count(old) == 1, (name, old)
        raw = raw.replace(old, new)
    path.write_bytes(raw.encode("utf-8"))
    print("updated", name)
