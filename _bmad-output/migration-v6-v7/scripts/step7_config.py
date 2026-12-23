# /// script
# dependencies = ["pyyaml"]
# ///
"""Step 7: name the program as the active initiative, remove the emptied folders, and keep the empty archive/ folder."""
import sys, tomllib
sys.dont_write_bytecode = True
from common import *

cfg = ROOT / "_bmad/custom/config.user.toml"
text = cfg.read_text(encoding="utf-8")
if "active_initiative" not in tomllib.loads(text).get("core", {}):
    assert "[core]" not in text
    cfg.write_text(text.rstrip("\n") + f'\n\n[core]\nactive_initiative = "{PROG}"\n', encoding="utf-8")
print(tomllib.loads(cfg.read_text(encoding="utf-8")))

for top in (PA, IMPL, "specs"):
    base = STORE / top
    if not base.exists():
        continue
    left = [p for p in base.rglob("*") if p.is_file()]
    if left:
        raise SystemExit(f"{top} still holds files: {left[:5]}")
    for p in sorted((p for p in base.rglob("*") if p.is_dir()), key=lambda p: -len(p.parts)):
        p.rmdir()  # refuses a folder that is not empty
    base.rmdir()
    print("removed the empty folder", top)
(STORE / "archive").mkdir(exist_ok=True)
(STORE / "archive/.gitkeep").touch()
