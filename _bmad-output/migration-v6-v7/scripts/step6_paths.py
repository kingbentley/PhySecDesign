# /// script
# dependencies = ["pyyaml"]
# ///
"""Step 6: rewrite paths inside the store.

Every moved Markdown file outside archive-v6/ has its relative links recomputed. Living documents also have each full path
that names a moved file rewritten. Historical records (memlogs, review reports, source snapshots, dated evidence) keep
the paths in their prose. A plan's body is never touched: only the paths in its frontmatter change."""
import posixpath, re, sys
sys.dont_write_bytecode = True
from common import *

HISTORY = re.compile(r"(^|/)(\.memlog|sources/|[^/]*review[^/]*\.md$|codacy-fix|ci-speedup|pr-\d|code-review)", re.I)
SPAN = re.compile(r"(?<=`)((?:\.\./)+[A-Za-z0-9_./-]+\.[a-z]+)(?=[`#:])")
FM_PATH = re.compile(r"(?m)^(\s*- |\w+: )([\"']?)((?:\.\./)+[^\"'\n#]+?)([\"']?)[ ]*$")


def is_history(rel):
    return bool(HISTORY.search(rel)) and "app-review" not in rel


def respan(text, old_rel, new_rel, pattern, group):
    old_dir, new_dir = posixpath.dirname(OUT + old_rel), posixpath.dirname(OUT + new_rel)

    def one(m):
        target = posixpath.normpath(posixpath.join(old_dir, m[group]))
        if not (target.startswith(OUT) and (target[len(OUT):] in MOVES or target[len(OUT):] in DIR_MOVES)) and not (ROOT / target).exists():
            return m[0]
        return m[0].replace(m[group], posixpath.relpath(new_target(target), new_dir))
    return pattern.sub(one, text)


def main():
    changed = {"plans": 0, "living": 0, "history": 0}
    for old, new in MOVES.items():
        if "/archive-v6/" in new or not new.endswith(".md") or new.startswith("party-mode/"):
            continue
        path = STORE / new
        text = path.read_bytes().decode("utf-8")
        if new.endswith("-plan.md"):
            end = re.search(r"\n---\r?\n", text).end()
            out = remention(text[:end]) + text[end:]
            kind = "plans"
        else:
            out = relink(text, old, new)
            kind = "history" if is_history(new) else "living"
            head = re.match(r"---\r?\n.*?\n---\r?\n", out, re.S)
            if kind == "history" and head:  # what a record names as its context stays reachable; its prose stays as written
                out = remention(head[0]) + out[head.end():]
            if kind == "living":
                out = respan(remention(out), old, new, SPAN, 1)
                m = re.match(r"---\r?\n.*?\n---\r?\n", out, re.S)
                if m:
                    out = respan(m[0].replace("\r\n", "\n"), old, new, FM_PATH, 3).replace("\n", "\r\n" if "\r\n" in m[0] else "\n") + out[m.end():]
        if out != text:
            path.write_bytes(out.encode("utf-8"))
            changed[kind] += 1
    print("files changed:", changed)


if __name__ == "__main__":
    main()
