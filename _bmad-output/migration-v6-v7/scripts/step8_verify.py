# /// script
# dependencies = ["pyyaml"]
# ///
"""Step 8: the checklist items a script can check. Prints one block per item; changes nothing."""
import hashlib, posixpath, re, subprocess, sys, tomllib
from concurrent.futures import ThreadPoolExecutor
sys.dont_write_bytecode = True
from common import *
from entries import CONFIRMED_1_11, REVIEW_120, RULED
from step6_paths import is_history

TOOL = ROOT / "_bmad/method/scripts/tickets.py"


def tickets(*args):
    r = subprocess.run([sys.executable, str(TOOL), "--project-root", str(ROOT), *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8")
    try:
        return r.returncode, json.loads(r.stdout or r.stderr)
    except json.JSONDecodeError:
        return r.returncode, {"raw": (r.stdout + r.stderr)[:500]}


def item(n, *lines):
    print(f"\n[{n}]", *lines, sep="\n  ")


read = lambda p: p.read_bytes().decode("utf-8")
files = {p.relative_to(STORE).as_posix() for p in STORE.rglob("*") if p.is_file()}

# 1 and 16: every source file is accounted for; the backup is whole and in no commit
missing = [o for o, n in MOVES.items() if n not in files]
written = sorted(files - set(MOVES.values()))
kinds = {}
for f in written:
    k = "migration folder" if f.startswith("migration-") else "tickets.toml" if f.endswith("tickets.toml") else "epic file" if "/epic-" in f else \
        "initiative or program file" if f.endswith(".md") and f.startswith(PROG) else f
    kinds[k] = kinds.get(k, 0) + 1
placed = {}
for n in MOVES.values():
    k = "archive-v6" if "/archive-v6/" in n else n.split("/", 1)[0]
    placed[k] = placed.get(k, 0) + 1
item(1, f"{len(MOVES)} source files, {len(missing)} missing: {missing}", f"placed: {placed}", f"written new: {kinds}",
     f"old folders left: {[d for d in (PA, IMPL, 'specs') if (STORE / d).exists()]}")
size = [(p.stat().st_size) for p in BACKUP.rglob("*") if p.is_file()]
commits = git("log", "--format=", "--name-only", "e3fc850..HEAD").split("\n")
item(16, f"backup: {len(size)} files, {sum(size):,} bytes", f"commits naming the backup, .enola, .claude, _bmad or the PDF: {[c for c in set(commits) if re.match(r'^(.v6|.enola|.claude|_bmad/|.Site)', c)]}",
     f"tracked under the backup: {git('ls-files', '.v6-v7-migration-backup-20261223-0925').split()}")

# archived files are the backup's bytes
diff = [o for o, n in MOVES.items() if "/archive-v6/" in n and n in files and (STORE / n).read_bytes().replace(b"\r\n", b"\n") != (BACKUP / o).read_bytes().replace(b"\r\n", b"\n")]
item("1b", f"archived files that differ from the backup: {diff}")

# 2 and 3
docs = {}
for d, main in DOC_DIRS.items():
    name = d.rsplit("/", 1)[1]
    n = sum(o.startswith(d + "/") for o in MOVES)
    docs[name] = (n, sum(f.startswith(f"{PROG}/{name}/") for f in files), f"{PROG}/{name}/{name}.md" in files)
fm_bad = [n for n in [MOVES[r] for r in FLAT_DOCS] + [f"{PROG}/{x}/{x}.md" for x in docs] if not {"type", "title", "created"} <= set(frontmatter(read(STORE / n))[0])]
item(2, f"(files before, files now, main file present): {docs}", f"main files without type, title or created: {fm_bad}", f"backlog {(STORE / 'backlog').is_dir()}, archive {(STORE / 'archive').is_dir()}")
item(3, [n for n in sorted(files) if re.search(r"/(sprint-change-proposal-[^/]+)/\1\.md$", n)])

# 4 and 5
folders = [f"_bmad-output/{PROG}"] + [f"_bmad-output/{PROG}/tickets/{initiative(n)}" for n in EPICS]
with ThreadPoolExecutor(6) as ex:
    status = list(ex.map(lambda f: tickets("status", f), folders))
    trace = list(ex.map(lambda f: tickets("trace", f), folders))
total = entries = 0
lines = [f"program: exit {status[0][0]}, {len(status[0][1].get('initiatives', []))} initiatives, problems {status[0][1].get('problems')}"]
for (code, s), n in zip(status[1:], EPICS):
    eps = s.get("epics", [])
    total += len(eps)
    entries += s.get("counts", {}).get("total", 0)
    lines.append(f"{initiative(n)}: exit {code}, {len(eps)} epics, {sum(e.get('status') == 'done' for e in eps)} done, counts {s.get('counts')}, problems {s.get('problems')} {s.get('error', '')}")
item(4, *lines, f"epics in all: {total}; stories in all: {entries}; expected {len(STORIES)} and {sum(map(len, BUILDS.values()))}")

wrong = []
for key, rows in BUILDS.items():
    base = STORE / epic_dir(*key) / "tickets"
    toml = tomllib.loads(read(base / "tickets.toml"))["entry"]
    plans = {p.name: frontmatter(read(p))[0] for p in base.glob("*-plan.md")}
    if [e["id"] for e in toml] != [r["id"] for r in rows] or len(plans) != len(rows) or {str(p["ticket"]) for p in plans.values()} != {str(r["id"]) for r in rows}:
        wrong.append(key)
item(5, f"epics whose entries, plans and builds do not match one to one: {wrong}")

# 6 and 8
changed, base_bad, st = [], [], {}
none_, types = [], {}
for key, rows in BUILDS.items():
    for r in rows:
        old, new = (BACKUP / r["rel"]).read_bytes().decode("utf-8"), read(STORE / r["new"])
        ofm, obody = (({}, old) if r["rel"] == REVIEW_120 else (r["fm"], old.split("---", 2)[2]))
        nfm = frontmatter(new)[0]
        nbody = new.split("---", 2)[2]
        if r["rel"] == REVIEW_120:
            nbody = nbody.split("\n", 1)[1]
        if obody.replace("\r\n", "\n") != nbody.replace("\r\n", "\n"):
            changed.append(r["new"])
        if ofm.get("baseline_commit") != nfm.get("baseline_revision") or "baseline_commit" in nfm:
            base_bad.append(r["new"])
        if not nfm.get("baseline_revision"):
            none_.append(f"{key[0]}.{key[1]}.{r['id']}")
        want = RULED.get((key, r["id"])) or {"review": "in-review"}.get(ofm.get("status", "done"), ofm.get("status", "done"))
        if nfm["status"] != want:
            base_bad.append(("status", r["new"]))
        st[nfm["status"]] = st.get(nfm["status"], 0) + 1
        types[nfm["type"]] = types.get(nfm["type"], 0) + 1
item(6, f"plans whose body differs from the backup: {changed}", "thin epics: see check_thin.py")
item(8, f"statuses {st}, types {types}", f"baseline or status not as the source and the rulings say: {base_bad}", f"no baseline recorded ({len(none_)}): {', '.join(none_)}")

# 7
item(7, {n: frontmatter(read(STORE / PROG / "tickets" / initiative(n) / f"{initiative(n)}.md"))[0].get("status", "unset") for n in EPICS})


# 9
def gaps(t, path=""):
    out = []
    here = path + "/" + str(t.get("folder", ""))
    for k in ("uncovered_ids", "dangling_covers", "covers_drift", "unmapped_okrs"):
        if t.get(k):
            out.append((here, k, t[k]))
    for k in ("epics", "initiatives"):
        for c in t.get(k) or []:
            out += gaps(c, here)
    return out


found = [g for c, t in trace[1:] for g in gaps(t)] + gaps({k: v for k, v in trace[0][1].items() if k not in ("epics", "initiatives")})
item(9, f"trace exit codes {[c for c, _ in trace]}; clean {[t.get('clean') for _, t in trace]}", f"uncovered, dangling or drifting: {len(found)}", *found[:20],
     f"coverage rows with no epic: {[i for i, _, refs in REQS if not refs]}")
why = {}
print(json.dumps(next(e for c, x in trace[1:] for e in x["epics"] if e["folder"].endswith("sign-out")), ensure_ascii=False)[:900])
for c, t in trace[1:]:
    for e in t.get("epics", []):
        for k, v in e.items():
            if v and k not in ("folder", "container_type", "declared_ids", "clean", "covers", "epics", "parked_ids", "declared_invariants", "okr_coverage"):
                why.setdefault(k, []).append(e["folder"])
item("9b", {k: (len(v), v[:3]) for k, v in why.items()})

# 10
item(10, [f for f in files if re.search(r"(^|/)spec-[^/]+/spec-[^/]+\.md$", f) and "/archive-v6/" not in f])

# 11
dead, dead_before, left, fmdead, odd = [], [], {}, [], []
back = {n: o for o, n in MOVES.items()}
for f in sorted(files):
    if not f.endswith(".md") or "/archive-v6/" in f or f.startswith(("migration-", "party-mode")):
        continue
    text = read(STORE / f)
    old = back.get(f)
    for m in LINK.finditer(text):
        raw = m[2].strip("<>").split("#")[0]
        if not raw or re.match(r"^[a-z][a-z0-9+.-]*:", raw, re.I):
            continue
        if not (ROOT / posixpath.normpath(posixpath.join(posixpath.dirname(OUT + f), raw))).exists():
            was = None
            if old:
                olds = [x[2].strip("<>").split("#")[0] for x in LINK.finditer((BACKUP / old).read_bytes().decode("utf-8"))]
                idx = [x[2] for x in LINK.finditer(text)].index(m[2])
                p = posixpath.normpath(posixpath.join(posixpath.dirname(OUT + old), olds[idx]))
                was = p[len(OUT):] in MOVES or p[len(OUT):] in DIR_MOVES or (not p.startswith(OUT) and (ROOT / p).exists()) or (BACKUP / p[len(OUT):]).exists() and p.startswith(OUT)
            (dead_before if was is False else dead).append(f"{f} -> {raw}")
    for m in re.finditer(r"_bmad-output/(?:planning-artifacts|implementation-artifacts|specs)\b[^\s`)'\"]*", text):
        end = text.find("\n---", 4) if text.startswith("---") else -1
        k = ("plan frontmatter" if m.start() < end else "plan body") if f.endswith("-plan.md") else "history" if is_history(f) else "living"
        left.setdefault(k, []).append(f"{f}: {m[0]}")
    try:
        fm = frontmatter(text)[0]
    except yaml.YAMLError:
        fm = {}  # some version 6 memlogs have a title line that is not valid YAML
        odd.append(f)
    for k in ("sources", "companions", "context", "inputDocuments"):
        for v in fm.get(k) or [] if isinstance(fm.get(k), list) else []:
            v = str(v).split("#")[0].split(" (")[0].replace("{project-root}/", "")
            if "/" in v and "://" not in v and not (ROOT / v).exists() and not (STORE / posixpath.dirname(f) / v).exists():
                fmdead.append(f"{f} [{k}] {v}")
    if re.search(r"/(epic|initiative|program)-[^/]+\.md$", f):
        for m in re.finditer(r"(?m)^- [a-z][^\n]*? — (_bmad-output/[^\s,]+|site-studio/[^\s,]+)", text):
            if not (ROOT / m[1]).exists():
                fmdead.append(f"{f} [References] {m[1]}")
item(11, f"links the migration broke: {len(dead)}", *dead, f"links already dead in version 6: {len(dead_before)}", *dead_before,
     f"dead sources, companions, context or References: {len(fmdead)}", *fmdead[:20], f"old paths left in text: { {k: len(v) for k, v in left.items()} }", *left.get("living", []), *left.get("plan frontmatter", [])[:10],
     f"files whose version 6 frontmatter is not valid YAML, unchanged: {len(odd)}", *odd)

# 13 to 15
cfg = [tomllib.loads(read(ROOT / "_bmad" / p)) for p in ("config.toml", "custom/config.user.toml")]
item(13, f"active_initiative {cfg[1].get('core')}, output_folder {cfg[0].get('core', {}).get('output_folder')}", str(tickets("status"))[:200])
toml = "\n".join(read(p) for p in (ROOT / "_bmad").rglob("*.toml") if "config" in p.name)
item(14, [m for m in re.findall(r".*(?:planning-artifacts|implementation-artifacts|planning_artifacts|implementation_artifacts|_bmad-output/specs).*", toml)])
item(15, f"workspace setting: {git('config', '--get', 'bmad.workspace', check=False).strip() or 'none'}", f"remotes: {git('remote').split()}")
