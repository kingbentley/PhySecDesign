"""Shared parts of the version 6 to version 7 migration.

Sources are always read from the backup, so that a step can be read and repeated after the files have moved.
`MOVES` maps every version 6 path (relative to `_bmad-output/`) to its version 7 path.
"""
import json, os, posixpath, re, subprocess, sys
from pathlib import Path

import yaml

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parents[3]
STORE = ROOT / "_bmad-output"
BACKUP = ROOT / ".v6-v7-migration-backup-20261223-0925" / "_bmad-output"
PROG = "program-physecdesign"
PROGRAM = STORE / PROG
UV = r"C:\Users\Kevin\.local\bin\uv.exe"
EPICS_OLD = "planning-artifacts/epics/epics-PhySecDesign-2026-11-18/epics.md"
SHORT = {1: "accounts", 2: "shared-project", 3: "workspace", 4: "design-and-issue", 5: "field-work", 6: "existing-sites",
         7: "modelling", 8: "backups", 9: "updates", 10: "acceptance", 11: "ai-agents", 12: "fixes"}
STOP = {"a", "an", "and", "the", "on", "for", "s", "of", "in", "to", "with", "by", "or", "when", "from", "as", "at"}


def src(rel):
    return (BACKUP / rel).read_text(encoding="utf-8")


def cut(s, limit=32):
    if len(s) <= limit:
        return s
    parts = s[:limit + 1].rsplit("-", 1)[0].split("-")
    while parts[-1] in STOP:
        parts.pop()
    return "-".join(parts)


def idkey(i):
    m = re.match(r"(\d+)(.*)", str(i))
    return int(m[1]), m[2]


def v7id(i):
    """An entry id as TOML and frontmatter write it: a number, or a quoted id with letters."""
    i = str(i).replace("-", "")
    return int(i) if i.isdigit() else i


def frontmatter(text):
    text = text.replace("\r\n", "\n")
    m = re.match(r"^---\n(.*?)\n---\n?", text, re.S)
    return (yaml.safe_load(m[1]) or {}, text[m.end():]) if m else ({}, text)


# ---- version 6 sources ----------------------------------------------------------------------------------------------
SPRINT = yaml.safe_load(src("implementation-artifacts/sprint-status.yaml"))["development_status"]
KEYMAP = json.loads((ROOT / "_bmad/custom/jira-key-map.json").read_text(encoding="utf-8"))
# Read on 2026-12-23 from Jira by label; the key map lacks them.
EXTRA_KEYS = {(1, 20): "SCRUM-352", (1, 21): "SCRUM-353", (12, 1): "SCRUM-412", (12, 2): "SCRUM-413"}
EPICS_TEXT = src(EPICS_OLD)


def parse_epics():
    epics, stories, cur = {}, {}, None
    for block in re.split(r"(?m)^(?=## |### )", EPICS_TEXT):
        head, _, body = block.partition("\n")
        m = re.match(r"^## Epic (\d+): (.+)$", head)
        if m:
            cur = int(m[1])
            paras = {k: v.strip() for k, v in re.findall(r"\*\*(Outcome|Depends on|Why here)\.\*\*(.*)", body)}
            epics[cur] = {"title": m[2].strip(), **paras}
            continue
        m = re.match(r"^### Story (\d+)\.(\d+): (.+)$", head)
        if m:
            stories[(int(m[1]), int(m[2]))] = {"title": m[3].strip(), "text": body.strip("\n")}
    return epics, stories


EPICS, STORIES = parse_epics()
for _k, _v in SPRINT.items():
    _m = re.match(r"^(\d+)-(\d+)-(.+)$", _k)
    if _m:
        STORIES[(int(_m[1]), int(_m[2]))].update(key=_k, status=_v, slug="epic-" + cut(_m[3]))
for _d in sorted((BACKUP / "specs").iterdir()):
    _m = re.match(r"^spec-story-(\d+)-(\d+)-(.+)$", _d.name)
    STORIES[(int(_m[1]), int(_m[2]))]["spec"] = _d.name


def jira(n, m=None):
    if m is None:
        return KEYMAP["epics"].get(f"epic-{n}", "")
    return KEYMAP["stories"].get(STORIES[(n, m)]["key"]) or EXTRA_KEYS.get((n, m), "")


def initiative(n):
    return f"initiative-{SHORT[n]}"


def epic_dir(n, m):
    return f"{PROG}/tickets/{initiative(n)}/tickets/{STORIES[(n, m)]['slug']}"


# ---- requirements ---------------------------------------------------------------------------------------------------
PRD_OLD = "planning-artifacts/prds/prd-PhySecDesign-2026-11-16/prd.md"


def requirements():
    """[(source id, the PRD's line, {(epic, story), ...})] in the coverage table's order."""
    prd = src(PRD_OLD)
    lines = {}
    for i, title, rest in re.findall(r"^(?:- )?\*\*((?:FR|NFR)-\d+) — (.*?)\*\*(.*)$", prd, re.M):
        lines[i] = f"{title}{rest}".strip()
    for i, title, rest in re.findall(r"^\| (SM-\d+) — (.*?) \| (.*?) \|$", prd, re.M):
        lines[i] = f"{title}. {rest}"
    table = EPICS_TEXT.split("## Requirement coverage", 1)[1].split("**Experiments**", 1)[0]
    out = []
    for i, refs in re.findall(r"^\| ((?:FR|NFR|SM)-\d+)[^|]*\| ([^|]+)\|$", table, re.M):
        text = lines[i]
        if text.endswith(":"):
            text += " (the list follows in the PRD)"
        out.append((i, text, {tuple(int(x) for x in r.split(".")) for r in re.findall(r"\d+\.\d+", refs)}))
    return out


REQS = requirements()  # program R<n> is REQS[n - 1]


def init_reqs(n):
    """[(initiative R number, program R number, source id, line, stories)] for one initiative."""
    out = []
    for p, (i, text, refs) in enumerate(REQS, 1):
        mine = {r for r in refs if r[0] == n}
        if mine:
            out.append((len(out) + 1, p, i, text, mine))
    return out


# ---- builds ---------------------------------------------------------------------------------------------------------
IMPL = "implementation-artifacts"
PR_STORY = {"12": (1, 4), "20": (1, 9), "21": (1, 10)}
STANDALONE = {"spec-ci-browser-install-retry.md": "ci-browser-install-retry",
              "spec-notice-readable-over-window.md": "notice-readable-over-window",
              "spec-scrum-312-small-fixes.md": "scrum-312-small-fixes"}


def created_of(rel):
    return str(frontmatter(src(rel))[0].get("created", "9999"))


def builds():
    """{(n, m): [build, ...]} in entry order. A build holds id, v6 path, plan name and, when listed, its stories.yaml line."""
    out = {}
    records = {}
    for f in sorted(os.listdir(BACKUP / IMPL)):
        if not f.startswith("spec-") or f in STANDALONE:
            continue
        m = re.match(r"spec-pr-(\d+)-(.+)\.md$", f)
        if m:
            records.setdefault(PR_STORY[m[1]], []).append((f, f"pr-{m[1]}-{m[2]}"))
            continue
        m = re.match(r"spec-(\d+)-(\d+)-(.+)\.md$", f)
        records.setdefault((int(m[1]), int(m[2])), []).append((f, m[3]))
    for key, st in STORIES.items():
        rows, used = [], set()
        if "spec" in st:
            base = f"specs/{st['spec']}"
            listed = yaml.safe_load(src(f"{base}/stories.yaml"))
            files = sorted(f for f in os.listdir(BACKUP / base / "stories") if f.endswith(".md"))
            taken = {}
            for e in sorted(listed, key=lambda e: -len(str(e["id"]))):
                taken[str(e["id"])] = next(f for f in files if f.startswith(f"{e['id']}-") and f not in taken.values())
            for e in listed:
                i = str(e["id"])
                rows.append({"id": v7id(i), "v6_id": i, "rel": f"{base}/stories/{taken[i]}",
                             "stem": taken[i][len(i) + 1:-3], "line": e})
                used.add(str(v7id(i)))
            for f in files:
                if f in taken.values():
                    continue
                own = re.match(r"^(\d+[a-z]?)-", f)
                rows.append({"id": v7id(own[1]) if own and own[1] not in used else None, "rel": f"{base}/stories/{f}",
                             "stem": re.sub(r"^\d+\w?-", "", f[:-3])})
        for f, stem in sorted(records.get(key, []), key=lambda r: (created_of(f"{IMPL}/{r[0]}"), r[0])):
            rows.append({"id": 1 if key == (1, 1) else None, "rel": f"{IMPL}/{f}", "stem": stem})
        used |= {str(r["id"]) for r in rows if r["id"] is not None}
        nxt = max([idkey(u)[0] for u in used] + [0]) + 1
        for r in rows:
            if r["id"] is None:
                r["id"] = nxt
                nxt += 1
            r["plan"] = f"story-{r['stem']}-plan.md"
            r["new"] = f"{epic_dir(*key)}/tickets/{r['plan']}"
            r["fm"] = frontmatter(src(r["rel"]))[0]
        if rows:
            assert len({str(r["id"]) for r in rows}) == len(rows) == len({r["plan"] for r in rows}), key
            out[key] = rows
    return out


BUILDS = builds()

# ---- every move ----------------------------------------------------------------------------------------------------
PA = "planning-artifacts"
DOC_DIRS = {f"{PA}/prds/prd-PhySecDesign-2026-11-16": "prd.md",
            f"{PA}/ux/ux-PhySecDesign-2026-11-18": "ux-design-specification.md",
            f"{PA}/architecture/architecture-PhySecDesign-2026-11-18": "architecture.md",
            f"{PA}/research/domain-installer-checklists-2026-12-04": "research.md"}
FLAT_DOCS = [f"{PA}/research/app-review-2026-12-23.md", f"{PA}/implementation-readiness.md"] + sorted(
    f"{PA}/{f}" for f in os.listdir(BACKUP / PA) if f.startswith("sprint-change-proposal-"))
EVIDENCE = ["accepted-limits.md", "deferred-work.md", "ci-speedup-2026-11-29.md", "codacy-fix-2026-11-29.md", "codacy-fix-2026-11-30.md"]


def all_sources():
    return sorted(p.relative_to(BACKUP).as_posix() for p in BACKUP.rglob("*") if p.is_file())


def build_moves():
    moves = {}
    plan_of = {r["rel"]: r["new"] for rows in BUILDS.values() for r in rows}
    spec_of = {st["spec"]: epic_dir(*k) for k, st in STORIES.items() if "spec" in st}
    for rel in all_sources():
        new = None
        for d, main in DOC_DIRS.items():
            if rel.startswith(d + "/"):
                name = d.rsplit("/", 1)[1]
                tail = rel[len(d) + 1:]
                new = f"{PROG}/{name}/{name + '.md' if tail == main else tail}"
        if rel in FLAT_DOCS:
            stem = rel.rsplit("/", 1)[1][:-3]
            new = f"{PROG}/{stem}/{stem}.md"
        elif rel.startswith(f"{PA}/epics/"):
            new = f"{PROG}/archive-v6/{rel[len(PA) + 7:]}"
        elif rel in plan_of:
            new = plan_of[rel]
        elif rel.startswith("specs/"):
            _, d, tail = rel.split("/", 2)
            new = f"{PROG}/archive-v6/{rel}" if tail in ("SPEC.md", "stories.yaml") else f"{spec_of[d]}/{tail}"
        elif rel.startswith(IMPL + "/"):
            name = rel[len(IMPL) + 1:]
            if name in STANDALONE:
                new = f"backlog/story-{STANDALONE[name]}-plan.md"
            elif name in EVIDENCE:
                new = f"{PROG}/{name}"
            elif name in ("sprint-status.yaml", "epic-1-context.md"):
                new = f"{PROG}/archive-v6/{name}"
        elif rel.startswith("party-mode/"):
            new = rel
        assert new, f"no target for {rel}"
        moves[rel] = new
    assert len(set(moves.values())) == len(moves)
    return moves


MOVES = build_moves()
# Folders that a mention can name as a whole.
DIR_MOVES = {**{d: f"{PROG}/{d.rsplit('/', 1)[1]}" for d in DOC_DIRS},
             f"{PA}/epics/epics-PhySecDesign-2026-11-18": f"{PROG}/archive-v6/epics-PhySecDesign-2026-11-18",
             **{f"specs/{st['spec']}": epic_dir(*k) for k, st in STORIES.items() if "spec" in st}}

DIR_MOVES.update({f"specs/{st['spec']}/stories": f"{epic_dir(*k)}/tickets" for k, st in STORIES.items() if "spec" in st})
for _d in {posixpath.dirname(o) for o in MOVES}:  # folders inside a document folder keep their place in it
    for _top in DOC_DIRS:
        if _d.startswith(_top + "/"):
            DIR_MOVES[_d] = DIR_MOVES[_top] + _d[len(_top):]


# ---- links and paths -----------------------------------------------------------------------------------------------
LINK = re.compile(r"(\]\()(<[^>\n]+>|[^)\s]+)((?:\s+\"[^\"]*\")?\))")
OUT = "_bmad-output/"


def new_target(old_repo_path):
    """The repository path a version 6 repository path has now."""
    if old_repo_path.startswith(OUT):
        rel = old_repo_path[len(OUT):].rstrip("/")
        if rel in MOVES:
            return OUT + MOVES[rel]
        if rel in DIR_MOVES:
            return OUT + DIR_MOVES[rel]
    return old_repo_path


def relink(text, old_rel, new_rel):
    """Recompute each relative Markdown link of a file (or a piece of one) that moves from old_rel to new_rel."""
    old_dir, new_dir = posixpath.dirname(OUT + old_rel), posixpath.dirname(OUT + new_rel)

    def one(m):
        raw = m[2].strip("<>")
        if re.match(r"^[a-z][a-z0-9+.-]*:", raw, re.I) or raw.startswith("/"):
            return m[0]
        path, sep, anchor = raw.partition("#")
        if not path:
            if old_rel.rsplit("/", 1)[1] == new_rel.rsplit("/", 1)[1] or MOVES.get(old_rel) == new_rel:
                return m[0]
            path = posixpath.basename(old_rel)  # an anchor lifted out of its document
        line = re.search(r":\d+(?:-\d+)?$", path)
        suffix = line[0] if line else ""
        target = posixpath.normpath(posixpath.join(old_dir, path[:len(path) - len(suffix)]))
        if new_target(target) == target and not (ROOT / target).exists():
            return m[0]  # dead before the migration (most are quotations of text meant for another folder): kept as written
        out = posixpath.relpath(new_target(target), new_dir) + ("/" if path.endswith("/") else "") + suffix + sep + anchor
        return m[1] + (f"<{out}>" if m[2].startswith("<") else out) + m[3]

    return LINK.sub(one, text)


MENTION = re.compile(r"_bmad-output/(?:planning-artifacts|implementation-artifacts|specs)/[A-Za-z0-9_./-]*[A-Za-z0-9_-]")


def remention(text):
    """Rewrite each full path that names a moved file or folder. Anything else is left as written."""
    return MENTION.sub(lambda m: new_target(m[0]), text)


# ---- writing -------------------------------------------------------------------------------------------------------
def q(v):
    return json.dumps(v, ensure_ascii=False)


def toml_value(v):
    if isinstance(v, dict):
        return "{ " + ", ".join(f"{k} = {toml_value(x)}" for k, x in v.items()) + " }"
    if isinstance(v, list):
        return "[" + ", ".join(toml_value(x) for x in v) + "]"
    return q(v)


def toml_table(kind, row):
    return f"[[{kind}]]\n" + "".join(f"{k} = {toml_value(v)}\n" for k, v in row.items())


def fm_block(fields):
    return "---\n" + "".join(f"{k}: {v if k in ('type', 'status', 'created') else q(v)}\n" for k, v in fields.items()) + "---\n"


def write(rel, text):
    p = STORE / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text.rstrip("\n") + "\n", encoding="utf-8", newline="\n")


def po(text):
    """The product owner, not a name, in every file this migration writes."""
    text = text.replace("Kevin, the product owner", "the product owner")
    text = re.sub(r"(^|[.:?!]\s+|\n\s*(?:[-*]\s+)?)Kevin\b", lambda m: m[1] + "The product owner", text)
    return re.sub(r"\bKevin\b", "the product owner", text)


def plain(text):
    return " ".join(text.split())


# ---- git -----------------------------------------------------------------------------------------------------------
def git(*args, check=True):
    r = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8")
    if check and r.returncode:
        raise SystemExit(f"git {args[0]} failed: {r.stderr}")
    return r.stdout


def git_move(rels):
    """`git mv` each source to its place in MOVES; files that keep their name go together."""
    together = {}
    for rel in rels:
        new = MOVES[rel]
        if (STORE / new).exists() and not (STORE / rel).exists():
            continue
        (STORE / new).parent.mkdir(parents=True, exist_ok=True)
        if posixpath.basename(rel) == posixpath.basename(new):
            together.setdefault(posixpath.dirname(new), []).append(rel)
        else:
            git("mv", "--", OUT + rel, OUT + new)
    for d, files in together.items():
        for i in range(0, len(files), 60):
            git("mv", "--", *(OUT + f for f in files[i:i + 60]), OUT + d + "/")
