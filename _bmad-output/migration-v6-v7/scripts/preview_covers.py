# /// script
# dependencies = ["pyyaml"]
# ///
"""Shows which capabilities each build is given, and from what. Changes nothing."""
import sys
sys.dont_write_bytecode = True
from entries import *
from collections import Counter

how = Counter()
for key in BUILDS:
    if "spec" not in STORIES[key]:
        continue
    caps = [c for c, *_ in capabilities(key)]
    got = covers(key)
    for i, (c, o, h) in got.items():
        how[h] += 1
    all_ = {c for v in got.values() for c in v[0]}
    print(key, "caps", len(caps), "rows", len(trace_rows(key)), "uncovered", sorted(set(caps) - all_), "unknown", sorted(all_ - set(caps)),
          {i: v[0] for i, v in got.items() if v[0] or "record" not in v[2]})
print(how)
