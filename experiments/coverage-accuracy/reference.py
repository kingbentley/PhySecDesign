"""Exact zone percentages, written without reading the application's code path.

Two separate calculations of the same flat-floor camera model:
  exact    polygon geometry (Shapely/GEOS): view, detail limit and shadows as polygons, unioned.
  rays     a 3D check by brute force: project points through a pinhole, cross sight lines with walls.
Writes reference.json. Usage: python3 -I reference.py   (needs shapely and numpy)
"""
import json, math, os
from multiprocessing import Pool
import numpy as np
from shapely import MultiPoint, Point, Polygon, union_all

HERE = os.path.dirname(os.path.abspath(__file__))
LEVEL = {"detect": 25, "observe": 63, "recognize": 125, "identify": 250}  # px/m, IEC 62676-4:2014
FAR = 2000.0

def axes(c):
    b, t = math.radians(c["bearing"]), math.radians(c["tilt"])
    ahead = np.array([math.sin(b) * math.cos(t), math.cos(b) * math.cos(t), -math.sin(t)])
    right = np.array([math.cos(b), -math.sin(b), 0.0])
    return ahead, right, np.cross(right, ahead)

def keep(poly, n, d):
    """The part of poly where n.x*x + n.y*y + d >= 0."""
    size = math.hypot(n[0], n[1])
    if size * 1e7 < max(abs(d), 1e-3):  # over 10,000 km away: the whole plane is on one side
        return poly if d >= 0 else Polygon()
    u = np.array(n[:2]) / size
    foot, along = -u * d / size, np.array([-u[1], u[0]])
    # The line can lie kilometres away when an edge of the view is almost level with the horizon.
    far = 2 * (FAR + abs(d) / size)
    return poly.intersection(Polygon([foot + along * far, foot - along * far, foot - along * far + u * far, foot + along * far + u * far]))

def view(c, plane, level):
    """Where the camera sees the plane at the level or better, before walls."""
    ahead, right, up = axes(c)
    eye = np.array([c["x"], c["y"], c["height"]])
    half_w = c["sensorWidth"] / 2 / c["lens"]
    half_h = half_w / c["aspectRatio"]
    # Range is a circle: a 2,880-sided polygon of equal area.
    n = 2880
    r = c["range"] * math.sqrt(2 * math.pi / (n * math.sin(2 * math.pi / n)))
    area = Polygon([(c["x"] + r * math.cos(2 * math.pi * i / n), c["y"] + r * math.sin(2 * math.pi * i / n)) for i in range(n)])
    # The four side planes of the viewing pyramid, from its corner rays.
    rays = [ahead + sx * half_w * right + sy * half_h * up for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for i in range(4):
        normal = np.cross(rays[i], rays[(i + 1) % 4])
        if normal @ ahead < 0:
            normal = -normal
        area = keep(area, normal, normal[2] * (plane - eye[2]) - normal[0] * eye[0] - normal[1] * eye[1])
    # In front of the lens, and close enough along the lens axis for the pixel density.
    at_plane = ahead[2] * (plane - eye[2]) - ahead[0] * eye[0] - ahead[1] * eye[1]
    area = keep(area, ahead, at_plane)
    furthest = c["imageWidth"] / (2 * half_w) / LEVEL[level]
    return keep(area, -ahead, furthest - at_plane)

def shadow(c, b, plane):
    """What a barrier hides on the plane, as polygons."""
    top, h = b["height"], c["height"]
    if top < plane - 1e-8:
        return []  # a lid exactly at the target plane hides its own footprint, as the app has it
    eye = np.array([c["x"], c["y"]])
    pts = [np.array(p) for p in b["points"]]
    body = Polygon(pts) if b["kind"] == "obstacle" else None
    if body is not None and top >= h and body.distance(Point(eye)) <= 1e-8:  # inside it, or on its face
        return [Polygon([(eye[0] - FAR, eye[1] - FAR), (eye[0] + FAR, eye[1] - FAR), (eye[0] + FAR, eye[1] + FAR), (eye[0] - FAR, eye[1] + FAR)])]
    # The sight line over the top edge meets the plane this many times further out than the edge.
    reach = (h - plane) / (h - top) if top < h else None
    out = [body] if body is not None else []
    pairs = zip(pts, pts[1:] + pts[:1]) if b["kind"] == "obstacle" else zip(pts, pts[1:])
    for p, q in pairs:
        if reach is not None:
            ends = [eye + (e - eye) * max(reach, 1) for e in (p, q)]
        else:
            # No far end. Close it with an arc, not a chord: a chord passes close by a wall near the lens.
            u, v = p - eye, q - eye
            across = u[0] * v[1] - u[1] * v[0]
            if abs(across) < 1e-12:
                continue
            start, sweep = math.atan2(u[1], u[0]), math.atan2(across, u @ v)
            ends = [eye + FAR * np.array([math.cos(start + sweep * i / 90), math.sin(start + sweep * i / 90)]) for i in range(91)]
        hull = MultiPoint([p, q, *ends]).convex_hull
        if hull.geom_type == "Polygon":
            out.append(hull)
    return out

def exact(case):
    zone = Polygon(case["zone"])
    seen = []
    for c in case["cameras"]:
        v = view(c, case["targetHeight"], case["level"]).intersection(zone)
        if v.is_empty:
            continue
        dark = [s for b in case["barriers"] for s in shadow(c, b, case["targetHeight"])]
        seen.append(v.difference(union_all(dark)) if dark else v)
    return 100 * union_all(seen).area / zone.area if seen else 0.0

def crosses(eye, target, a, b, low, high):
    """Do sight lines eye->target (N x 3) pass through the upright panel a-b between two heights?"""
    d = target - eye
    n = np.array([-(b[1] - a[1]), b[0] - a[0]])
    along = d[:, :2] @ n
    with np.errstate(divide="ignore", invalid="ignore"):
        t = ((np.array(a) - eye[:2]) @ n) / along
        p = eye + d * t[:, None]
        s = ((p[:, :2] - np.array(a)) @ (np.array(b) - np.array(a))) / float((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2)
    return (t > 0) & (t < 1) & (s >= 0) & (s <= 1) & (p[:, 2] <= high) & (p[:, 2] >= low)

def inside(pts, ring):
    hit = np.zeros(len(pts), bool)
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        if y1 != y2:
            hit ^= ((y1 > pts[:, 1]) != (y2 > pts[:, 1])) & (pts[:, 0] < (x2 - x1) * (pts[:, 1] - y1) / (y2 - y1) + x1)
    return hit

def rays(case, count=40000):
    ring = case["zone"]
    lo, hi = np.min(ring, 0), np.max(ring, 0)
    side = math.sqrt((hi - lo).prod() / count)
    gx, gy = np.meshgrid(np.arange(lo[0] + side / 2, hi[0], side), np.arange(lo[1] + side / 2, hi[1], side))
    pts = np.c_[gx.ravel(), gy.ravel()]
    pts = pts[inside(pts, ring)]
    target = np.c_[pts, np.full(len(pts), case["targetHeight"])]
    good = np.zeros(len(pts), bool)
    for c in case["cameras"]:
        ahead, right, up = axes(c)
        eye = np.array([c["x"], c["y"], c["height"]])
        v = target - eye
        depth = v @ ahead
        half_w = c["sensorWidth"] / 2 / c["lens"]
        with np.errstate(divide="ignore", invalid="ignore"):
            ok = (depth > 0) & (np.abs(v @ right / depth) <= half_w) & (np.abs(v @ up / depth) <= half_w / c["aspectRatio"])
            ok &= c["imageWidth"] / (2 * half_w * depth) >= LEVEL[case["level"]]
        ok &= np.hypot(v[:, 0], v[:, 1]) <= c["range"]
        for b in case["barriers"]:
            p = b["points"]
            for a, q in (zip(p, p[1:] + p[:1]) if b["kind"] == "obstacle" else zip(p, p[1:])):
                ok &= ~crosses(eye, target, a, q, 0, b["height"])
            if b["kind"] == "obstacle" and b["height"] >= c["height"] and Polygon(p).distance(Point(eye[:2])) <= 1e-8:
                ok &= False
            if b["kind"] == "obstacle":
                # Through the lid, or ending inside the body.
                if b["height"] >= case["targetHeight"]:
                    ok &= ~inside(pts, p)
                if case["targetHeight"] < b["height"] < c["height"]:
                    k = (c["height"] - b["height"]) / (c["height"] - case["targetHeight"])
                    ok &= ~inside(eye[:2] + v[:, :2] * k, p)
        good |= ok
    return 100 * good.mean()

def measure(case):
    return float(exact(case)), float(rays(case))

if __name__ == "__main__":
    cases = json.load(open(os.path.join(HERE, "cases.json")))
    result, worst_hand, gaps = {}, 0, []
    with Pool() as pool:
        both = pool.map(measure, cases, chunksize=20)
    for case, (e, r) in zip(cases, both):
        gaps.append((abs(e - r), case["id"], e, r))
        if "expected" in case:
            worst_hand = max(worst_hand, abs(e - case["expected"]))
            print(f'{case["id"]:26s} by hand {case["expected"]:9.4f}  exact {e:9.4f}  rays {r:8.3f}')
        result[case["id"]] = round(e, 6)
    json.dump(result, open(os.path.join(HERE, "reference.json"), "w"), indent=0)
    gaps.sort(reverse=True)
    print(f"largest difference from the hand answers: {worst_hand:.2e} points")
    print(f"exact against rays, {len(gaps)} cases: median {np.median([g[0] for g in gaps]):.3f}, largest", [(g[1], round(g[2], 2), round(g[3], 2)) for g in gaps[:12]])
    v = np.array([result[c["id"]] for c in cases if c["group"] != "hand"])
    print("spread of true values: 0%:", int((v < .01).sum()), " 1-99%:", int(((v > 1) & (v < 99)).sum()), " 100%:", int((v > 99.99).sum()), " 85-95%:", int(((v > 85) & (v < 95)).sum()))
