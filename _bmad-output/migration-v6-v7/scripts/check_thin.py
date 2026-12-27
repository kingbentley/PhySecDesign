# /// script
# dependencies = ["pyyaml"]
# ///
"""Compares each thin epic's Source criteria with the story's text in the archived epics.md, word for word.
Link targets are compared by the file they reach, because the epic file is in another folder."""
import posixpath, re, sys
sys.dont_write_bytecode = True
from common import *

LINKS = re.compile(r"\]\(([^)\s]+)\)")


def reach(text, folder, move):
    def one(m):
        path, sep, anchor = m[1].partition("#")
        if "://" in m[1]:
            return m[0]
        full = posixpath.normpath(posixpath.join(folder, path)) if path else OUT + EPICS_OLD
        return f"]({new_target(full) if move else full}{sep}{anchor})"
    return LINKS.sub(one, text)


same = differ = links = 0
counts = {}
for (n, m), st in STORIES.items():
    if st["status"] == "done":
        continue
    folder = epic_dir(n, m)
    text = (STORE / folder / f"{st['slug']}.md").read_text(encoding="utf-8")
    got = text.split("## Source criteria\n\n", 1)[1].split("\n\n## Done when\n", 1)[0]
    want = st["text"]
    links += len(LINKS.findall(want))
    if reach(got, OUT + folder, False) == reach(want, posixpath.dirname(OUT + EPICS_OLD), True):
        same += 1
        counts[n] = counts.get(n, 0) + len(re.findall(r"(?m)^- ", got))
    else:
        differ += 1
        print("DIFFERS", n, m)
print(f"thin epics: {same} the same, {differ} differ; {links} links compared by target; criteria by initiative: {counts}, total {sum(counts.values())}")
