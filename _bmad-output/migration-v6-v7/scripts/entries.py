"""Entries and plans: what steps 4 and 5 both need."""
import re
from common import *
from data import AFTER, CAPS

STATUS = {"done": "done", "ready-for-dev": "ready-for-dev", "draft": "draft", "in-progress": "in-progress", "review": "in-review"}
# The plan's ruled statuses. Story 1.11's builds 2 to 7 were each confirmed against the merged history on 2026-12-23.
CONFIRMED_1_11 = {2: "9232a4e", 3: "3f4da79", 4: "a3a2f5e", 5: "5aa0cbe", 6: "f5decc0", 7: "1582022"}
RULED = {**{((1, 11), i): "done" for i in CONFIRMED_1_11}, ((1, 7), 5): "dropped", ((1, 18), "4b"): "dropped"}
REVIEW_120 = f"{IMPL}/spec-1-20-whole-story-review-1.md"  # the one record with no frontmatter


def sections(text):
    """[(heading or None, body)] of a SPEC.md after its frontmatter."""
    body = text.split("\n---\n", 1)[1]
    parts = re.split(r"(?m)^## (.+)\n", body)
    return [(None, parts[0])] + list(zip(parts[1::2], parts[2::2]))


def capabilities(key):
    """[(number, [intent lines], [success lines])]"""
    text = dict(sections(src(f"specs/{STORIES[key]['spec']}/SPEC.md")))["Capabilities"]
    out = []
    for n, body in re.findall(r"(?ms)^- \*\*CAP-(\d+)\*\*[^\n]*\n(.*?)(?=^- \*\*CAP-|\Z)", text):
        m = re.match(r"(?s)\s*- \*\*intent:\*\*\s*(.*?)\n\s*- \*\*success:\*\*[ ]?(.*)\Z", body.rstrip())
        out.append((int(n), m[1].strip(), m[2].rstrip()))
    return out


def ids_in(cell, ids):
    """The build ids a trace cell names. Text in brackets is a remark; `1-4` is a range in list order."""
    cell = re.sub(r"\([^)]*\)", "", cell).replace("–", "-")
    ids = [str(i) for i in ids]
    out = []
    if re.search(r"\ball\b", cell):
        return ids
    for a, b in re.findall(r"\b(\d+[a-z]?\d?)(?:\s*-\s*(\d+[a-z]?\d?))?\b", cell):
        if b and a in ids and b in ids:
            out += ids[ids.index(a):ids.index(b) + 1]
        elif a in ids:
            out.append(a)
    return out


def numbers(text):
    """Criterion numbers in "criteria 1, 2-4, 11a"."""
    out = []
    for a, b in re.findall(r"(\d+[a-z]?)(?:\s*[-–]\s*(\d+))?", text):
        out += [str(x) for x in range(int(a), int(b) + 1)] if b and a.isdigit() else [a]
    return out


def trace_rows(key):
    """[(criterion number, [capabilities], [owner ids], [supporting ids])] from acceptance-trace.md."""
    ids = [r["id"] for r in BUILDS[key] if "line" in r]
    by_crit = {}
    for n, intent, success in capabilities(key):
        for m in re.findall(r"\(criteri(?:a|on) ([^)]*)\)", success):
            for c in numbers(m):
                by_crit.setdefault(c, []).append(n)
    rows, head = [], []
    for line in src(f"specs/{STORIES[key]['spec']}/acceptance-trace.md").split("\n"):
        if not line.startswith("|"):
            continue
        cells = [c.strip() for c in re.split(r"(?<!\\)\|", line.strip().strip("|"))]
        if cells[0] == "#":
            head = [re.sub(r"[^a-z]", "", c.lower()) for c in cells]
            continue
        if not head or not re.match(r"^\**\d+[a-z]?\**$", cells[0]) or len(cells) < 3:
            continue
        get = lambda *names: next((cells[i] for i, h in enumerate(head) if h.startswith(names) and i < len(cells)), "")
        crit = cells[0].strip("*")
        cap = get("cap")
        caps = [int(x) for x in re.findall(r"\d+", cap)] if cap else by_crit.get(crit, [])
        rows.append((crit, caps, ids_in(get("owner", "spec"), ids), ids_in(get("support", "contrib"), ids)))
    return rows


def said(text):
    """Capabilities in the build file's own "Covers ..." sentence."""
    m = re.search(r"\bCovers ((?:(?!\n\n)[^;])*?CAP-(?:(?!\n\n)[^;.]|\.(?!\s))*)", text)
    if not m:
        return []
    out = []
    for a, b in re.findall(r"CAP-(\d+)(?: to CAP-(\d+))?", m[1]):
        out += range(int(a), int(b or a) + 1)
    return sorted(set(out))


def intake(key):
    """(the capability "deferred items are met", {builds that a row of deferred-intake.md marked Taken names})"""
    cap = next((c for c, intent, _ in capabilities(key) if re.search(r"(?i)deferred", intent) or "deferred to this story" in intent), None)
    path = f"specs/{STORIES[key]['spec']}/deferred-intake.md"
    if cap is None or path not in MOVES:
        return None, set()
    ids = [str(r["id"]) for r in BUILDS[key] if "line" in r]
    out = set()
    for line in src(path).split("\n"):
        if line.startswith("|") and re.search(r"\bTaken\b", line):
            for m in re.findall(r"\b(?:specs?|builds?) ((?:\d+[a-z]?\d?(?:, | and |, and | to |-|–)?)+)", re.split(r"\bTaken\b", line, maxsplit=1)[1]):
                out |= set(ids_in(m.replace(" to ", "-"), ids))
    return cap, out


def covers(key):
    """{build id: ([capability numbers], [owned criteria], how it was found)}"""
    rows = trace_rows(key)
    deferred, takers = intake(key)
    claimed = {c for _, caps, *_ in rows for c in caps}
    out = {}
    for r in BUILDS[key]:
        if "line" not in r:
            out[str(r["id"])] = ([], [], "a fix or review record; it claims no capability")
            continue
        i = str(r["id"])
        owned = [c for c, _, o, _ in rows if i in o]
        explicit = CAPS.get(key, {}).get(r["id"])
        how = "read by hand"
        if explicit is None:
            explicit, how = said(src(r["rel"])), "the build file's own sentence"
        if not explicit and how != "read by hand":
            explicit = sorted({c for _, caps, o, _ in rows if i in o for c in caps})
            how = "the criteria it owns in the acceptance trace"
            if not explicit:
                explicit = sorted({c for _, caps, _, s in rows if i in s for c in caps})
                how = "the criteria it supports in the acceptance trace"
        if not explicit and how != "read by hand":
            m = re.search(r"(?:Owns|Supports) criteri(?:a|on) ([^.;]*)", plain(r["line"]["description"]))
            crits = numbers(m[1]) if m else []
            explicit = sorted({c for x, caps, *_ in rows if x in crits for c in caps})
            how = "the criteria its description names"
        if deferred and deferred not in claimed and i in takers:
            explicit = sorted({*explicit, deferred})
        out[i] = (explicit, owned, how if explicit else "names no capability")
    return out


def first_sentences(text, limit=300):
    text = po(plain(text))
    out = ""
    for s in re.split(r"(?<=[.!?:])\s+(?=[A-Z`(\"])", text):
        if out and len(out) + len(s) > limit:
            break
        out = f"{out} {s}".strip()
    return out if len(out) <= 600 else out[:600].rsplit(" ", 1)[0] + " ..."


def intent_of(rel):
    text = src(rel)
    m = re.search(r"\*\*Problem[^*]*\*\*\s*(.*)", text) or re.search(r"(?m)^## Intent.*?\n+(.*)", text)
    return first_sentences(m[1])


def title_of(r):
    if r["rel"] == REVIEW_120:
        return "Story 1.20 (theme tokens): whole-story review"
    return po(r["line"]["title"] if "line" in r else str(r["fm"]["title"]))


def entry_table(key, r, caps, r_of):
    i = r["id"]
    numbers_, owned, _ = caps
    if r["rel"] == REVIEW_120:
        desc = "A review of the whole of story 1.20 before its pull request. It recommended the pull request as it was; build 8 fixed its low findings."
        verify = "The report records the acceptance criteria checked and the commands run, with their results."
    else:
        desc = po(plain(r["line"]["description"])) if "line" in r else intent_of(r["rel"])
        verify = "The acceptance criteria and the checks in the plan pass."
        if owned:
            verify = (f"{'Criteria' if len(owned) > 1 else 'Criterion'} {', '.join(owned)} of the epic's acceptance-trace.md "
                      f"{'pass' if len(owned) > 1 else 'passes'}, with the plan's own checks.")
    row = {"id": i, "type": "story", "title": title_of(r), "description": desc, "verify": verify,
           "covers": [r_of[c] for c in numbers_], "after": AFTER.get(key, {}).get(i, [])}
    if "line" not in r:
        row["v6_key"] = r["rel"].rsplit("/", 1)[1][:-3]
    elif str(i) != r["v6_id"]:
        row["v6_key"] = r["v6_id"]
    return toml_table("entry", row)


def write_entries(key, rows, note):
    st = STORIES[key]
    caps = covers(key) if "spec" in st else None
    if caps is None:
        n = len(re.findall(r"(?m)^- ", st["text"]))
        caps, r_of = {"1": (list(range(1, n + 1)), [], "")}, {k: f"R{k}" for k in range(1, n + 1)}
    else:
        r_of = {c: f"R{k}" for k, (c, *_) in enumerate(capabilities(key), 1)}
    tables = [entry_table(key, r, caps[str(r["id"])], r_of) for r in rows]
    write(f"{epic_dir(*key)}/tickets/tickets.toml", f"# The builds of story {key[0]}.{key[1]}, in build order. Each plan beside this file owns its status.\n{note}\n" + "\n".join(tables))


def convert_plan(key, r):
    """Frontmatter only, on the file's own bytes: the body and the newlines stay as they are."""
    path = STORE / r["new"]
    raw = src_bytes(r["rel"])
    nl = b"\r\n" if b"\r\n" in raw else b"\n"
    ticket = f"ticket: {q(r['id']) if isinstance(r['id'], str) else r['id']}".encode()
    if r["rel"] == REVIEW_120:
        head = [b"---", ticket, f"title: {q(title_of(r))}".encode(), b"type: chore", b"created: 2026-12-12", b"status: done", b"---", b""]
        path.write_bytes(nl.join(head) + raw)
        return "done"
    lines = raw.split(nl)
    end = lines.index(b"---", 1)
    status = STATUS[str(r["fm"]["status"])]
    status = RULED.get((key, r["id"]), status)
    out = [b"---", ticket]
    for line in lines[1:end]:
        if line.startswith(b"status:"):
            line = f"status: '{status}'".encode()
        elif line.startswith(b"baseline_commit:"):
            line = b"baseline_revision:" + line[len(b"baseline_commit:"):]
        elif line.startswith(b"type:") and r["fm"]["type"] == "acceptance":
            out.append(b"type: 'chore'")
            line = b"v6_type: 'acceptance'"
        out.append(line)
    path.write_bytes(nl.join(out + lines[end:]))
    return status


def src_bytes(rel):
    return (BACKUP / rel).read_bytes()
