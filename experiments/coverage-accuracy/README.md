# Coverage accuracy: zone percentages and the Target met rule

Run on 2026-12-23 in a cloud container (Intel Xeon 2.30 GHz, 4 cores, Node 22.24.0, Python 3.13, Shapely 2.2.0) against the coverage code on `develop` at commit 9ce2b52. Nothing here is part of the application, and no application file was changed. The layouts are invented, so the error rates below describe these layouts and are not rates for real sites.

## Questions and answers

| Question | Answer |
| --- | --- |
| Is the camera model right? | **Yes, as a flat-floor model.** The review that led to this study found no disagreement with a separate ray model in about 63,000 random points. |
| Are zone percentages within the 2 points NFR-4 allows? | **Not for small zones.** At today's 0.75 m spacing, 64.5% of partly covered entrance zones were more than 2 points out, the worst by 19.4. Partly covered zones in halls and yards were within 2 points 99% of the time. |
| Does the rule in story 2.13 (choice CB-15) work? | **No.** It can show Target met against a 90% target for 1 of 284 zones that are completely covered, starting from the 1 m squares the story allows, and for 83 starting from 0.25 m. |
| Is there a method that does work? | **Yes.** Splitting only the squares that are not settled gave the right verdict in 5,994 of 6,000 ordinary tests, called the other 6 uncertain, and was never wrong. |
| Is it fast enough? | **Yes.** 60 cameras and 20 zones took 0.05 to 0.15 s for verdicts, and 0.7 s when every zone was made to sit within 0.15 points of its target. The target is 10 s. |

## Why sampling goes wrong

The app tests one point in each 0.75 m square and gives the whole square that answer. A 2 m doorway is under three squares wide, so one square is a large share of it. Two examples with answers that can be checked by hand:

| 2 x 2 m zone | True | App |
| --- | --- | --- |
| Half covered | 50% | 37.5% |
| The view stops 1.78 m across | 89% | 100%, shown as meeting a 90% target |

## Method

Every edge that matters in this model is a straight line on the floor: the sides of the view, the distance at which a detail level ends, and the outline of a shadow. Only the range limit is a circle. Two things follow.

- **The exact answer can be calculated.** `reference.py` builds each view and shadow as polygons with the GEOS geometry library, in Python, without using the app's code. It matches 20 answers worked out by hand to 13 decimal places. A second calculation in the same file crosses 3D sight lines with walls by brute force; over 1,520 layouts the two differ by at most 0.21 points, which is the coarseness of the second one.
- **A square can be proved, not sampled.** A view has no inward corners, so a square whose corners are all inside it lies wholly inside it. Clear corners do not show that a square is clear of a shadow, since a narrow one can cross its middle; it is clear only when one straight edge of the shadow has the whole square on its far side. `bounded.mjs` settles squares this way, starting at 1 m or finer, and splits only the ones it cannot settle. It returns the least and the most the zone can achieve.

The layouts in `make-cases.mjs` are 20 hand-worked cases and 1,500 generated ones: entrances, rooms, halls, outdoor areas, awkward ones (thin, L-shaped, notched and triangular zones, walls through the zone, walls almost as tall as the camera), and cameras mounted from 2 mm to 30 cm off a wall or building. Plans are turned to random angles, as they are when laid over a map.

## Accuracy

Share of partly covered zones more than 2 points out, with the largest error in points. 1,159 zones; the 341 zones wholly covered or not covered at all are left out, because the app's grid gets those right at every spacing.

| Method | Entrance | Room | Hall | Outdoor | Awkward | Near a wall | All |
| --- | --- | --- | --- | --- | --- | --- | --- |
| App's grid, 1 m | 69.4% (26.5) | 33.5% (13.0) | 5.2% (3.9) | 1.5% (3.0) | 45.6% (25.4) | 19.3% (7.2) | 27.9% |
| **App's grid, 0.75 m (today)** | **64.5% (19.4)** | **15.8% (4.8)** | **0.6% (2.8)** | **1.0% (2.6)** | **28.8% (16.3)** | **10.5% (4.4)** | **17.9%** |
| App's grid, 0.5 m | 38.7% (9.0) | 3.0% (4.7) | 0% (1.2) | 0% (0.8) | 16.8% (8.8) | 1.2% (3.0) | 8.3% |
| App's grid, 0.25 m | 6.5% (4.7) | 0% (1.1) | 0% (0.4) | 0% (0.8) | 2.7% (3.0) | 0% (1.0) | 1.2% |
| Area of the outlines drawn on the map, 0.75 m | 8.1% (11.9) | 1.1% (2.3) | 0% (1.0) | 0% (0.9) | 2.7% (3.6) | 0% (1.8) | 1.6% |
| Area of the outlines, 0.25 m | 0% (0.8) | 0% (0.3) | 0% (0.2) | 0% (0.1) | 0% (1.0) | 0% (0.9) | 0% |
| **Bounded, limits 1 point apart** | **0% (0.4)** | **0% (0.3)** | **0% (0.3)** | **0% (0.0)** | **0% (0.4)** | **0% (0.4)** | **0%** |

In the 0.25 m rows, 3 outdoor zones ran at up to 0.264 m, because the app stops at 20,000 squares.

The bounded method stops when its limits are close enough, so its small error is by design. What had to be shown is that the limits are true: the exact answer was inside them in all 1,520 layouts.

A finer grid alone does not fix it: even 0.25 m missed on entrances. Measuring the drawn outlines at 0.25 m stayed within the tolerance here, but it cannot say how sure it is, so it cannot support a rule such as Target met.

## The Target met rule

| Rule | Right | False "met" | False "short" | Uncertain |
| --- | --- | --- | --- | --- |
| ***1,500 zones against targets of 50, 75, 90 and 95%*** | | | | |
| App today, grid at 0.75 m | 98.5% | 41 | 48 | 0 |
| App's grid at 0.25 m | 99.7% | 15 | 6 | 0 |
| Flag anything within 2 points (the alternative listed for CB-15) | 94.6% | 12 | 20 | 291 |
| CB-15 as written, from 1 m | 44.8% | 0 | 0 | 3,310 |
| CB-15 as written, from 0.25 m | 78.8% | 0 | 0 | 1,271 |
| CB-15 without the zone's own edge, from 0.25 m | 94.7% | 0 | 0 | 319 |
| **Proposed** | **99.9%** | **0** | **0** | **6** |
| ***284 wholly covered zones, target 90%*** | | | | |
| CB-15 as written, from 1 m | 0.4% | 0 | 0 | 283 |
| CB-15 as written, from 0.25 m | 29.2% | 0 | 0 | 201 |
| **Proposed** | **100%** | **0** | **0** | **0** |
| ***248 zones 95 to 99.999% covered, target 100%*** | | | | |
| App today, grid at 0.75 m | 79.4% | 51 | 0 | 0 |
| **Proposed** | **100%** | **0** | **0** | **0** |
| ***Hard: targets 0.3, 1 and 3 points either side of the true value, 6,036 verdicts*** | | | | |
| App today, grid at 0.75 m | 79.2% | 633 | 623 | 0 |
| App's grid at 0.25 m | 95.1% | 145 | 150 | 0 |
| CB-15 as written, from 0.25 m | 11.2% | 0 | 0 | 5,359 |
| **Proposed** | **100%** | **0** | **0** | **0** |
| ***Very hard: 0.05 points either side, 460 verdicts*** | | | | |
| App today, grid at 0.75 m | 52.2% | 114 | 106 | 0 |
| **Proposed** | **91.7%** | **0** | **0** | **38** |

The proposed rule stops when its limits are 0.1 points apart, so some answers in the last set are bound to be uncertain. `target-rule.mjs` prints every rule for every set.

CB-15 is safe, in that it never claims a target that is not met. It fails because it counts every square cut by the zone's own edge as a failure. Those squares are not in doubt: the part inside the zone can be measured. In a small zone, or one turned against the grid, they are most of the zone. Smaller squares help, but at 0.25 m it still left 71% of wholly covered zones uncertain.

**A target of 100% needs its own ending.** Where a wall crosses a zone, a sliver under 1 mm wide beside it can never be settled, although the zone is wholly covered. This held up 20 of the 284 zones, each already proved to at least 99.95%. The proposed rule therefore accepts 100% when at least 99.9% is proved and nothing is proved to fail. It made no mistake on the 248 zones that fall just short.

## Speed at the acceptance size

60 cameras and 20 zones, half of them entrance-sized, using experiment R2's floor. Medians on this machine, one thread.

| Floor | 20 verdicts against 90% | 20 verdicts, each 0.15 points from its target | 20 percentages, limits 0.5 points apart | The app's 20 percentages today, at 0.75 m |
| --- | --- | --- | --- | --- |
| 140 x 100 m, 280 wall edges | 48 ms | 731 ms | 379 ms | 29 ms |
| 140 x 100 m, 940 wall edges | 151 ms | 627 ms | 348 ms | 38 ms |
| 300 x 200 m, 280 wall edges | 47 ms | 92 ms | 57 ms | 17 ms |

The first run after starting took 40 to 138 ms for the verdicts. The new method is slower than the app's own calculation, by up to about 13 times for percentages, and still well inside 10 s.

The whole-floor percentage from the app's grid at 1 m was inside the proved limits on all three floors, so the floor total does not need the new method. Proving it to 1 point took 0.6 to 2.9 s, against 0.04 to 0.13 s for the grid.

## Proposed changes

Kevin approved these on 2026-12-23 through the [sprint change proposal](../../_bmad-output/program-physecdesign/sprint-change-proposal-2026-12-23-fixes-from-review/sprint-change-proposal-2026-12-23-fixes-from-review.md), and they are in the epics. The text below is the study's proposal, kept as written; `epics.md` has the wording in force.

**Story 2.13.** Replace the four criteria from "Target met is shown only when" to "with both percentages" with:

> - A zone's result is calculated as two percentages: the least and the most the zone can achieve, given the cameras, walls and target height entered. A part of the zone counts towards the least only when all of it is shown to qualify, and is left out of the most only when none of it does. A square cut by the zone's edge counts for the part inside the zone. (CB-15)
> - Target met is shown only when the least reaches the target. Shortfall is shown only when the most is below it.
> - While neither holds, the undecided parts are divided further, until the result is decided or the two percentages are within 0.1 percentage points of each other.
> - A target of 100% is met when at least 99.9% is proved and no part, down to squares 1 mm across, is proved to fail.
> - If the result is still undecided, it is shown as Uncertain near target with both percentages.
> - The percentage shown for a zone comes from limits no more than 0.5 percentage points apart.

**Choice CB-15.** "Target met and Shortfall are decided by the least and the most the zone can achieve, dividing undecided parts until the result is decided or the limits are 0.1 points apart, then Uncertain near target."

**Story 2.14.** Zones start at 1 m squares or finer, as NFR-4 asks, and are divided further. The spacing shown with a zone's result becomes its accuracy, for example "within 0.5 points". Whole-floor totals keep the 1 m grid.

**Stories 10.1 and 10.3.** Use this folder's cases and `reference.py` as the independent zone reference, and run the comparison when story 2.13 is built instead of waiting for story 10.3.

## Other faults found in the coverage code

Reproduced on the same commit; none is fixed here.

- A wall traced 5 cm in front of a wall-mounted camera hides everything, with no warning. The same wall 5 cm behind it hides nothing.
- The amber area under a camera is drawn too small: 4.5 m² where the model gives 7.5 m², for a 3 m camera with the default lens. The comment beside it calls it conservative.
- In combined coverage, a camera whose view never reaches the floor counts as included, with no warning.

## How this was checked

A separate reviewer was given the code without these conclusions and asked to break it. It found four faults, which have been fixed or noted here, and showed that the first comparison was hard on CB-15 because it tried only 1 m squares.

- **A tall wall within a few centimetres of the lens could stop casting a shadow.** The reference had the same fault, so comparing the two did not show it. Both are fixed, and the layouts now include cameras mounted close to walls.
- **A camera exactly on the face of a taller solid was treated differently on different faces.** It now follows the app, which counts it as inside.
- **A solid exactly as tall as the target plane** now hides its own footprint, as in the app.
- Coordinates in the millions of metres lose precision, and the square limit does not cap the first grid. Both are noted in `bounded.mjs`.

After the fixes, the reviewer's own stress test (`stress/`) ran 84,557 random layouts and 12.3 million points without a wrong verdict. It leaves out solids exactly as tall as the target plane, where its checker does not follow the app's rule; those were compared with the app directly, at 40,000 points, with no difference.

## Limits

- The study shows the percentages match the model. It does not show the model matches a real camera: there is no lens distortion, lighting, focus or terrain in it, and a wall or camera drawn in the wrong place moves the result too.
- The detail levels are those of IEC 62676-4:2014. Different levels would move the lines, not change the method.
- `bounded.mjs` is an experiment, not production code. It handles one level per zone and has not run in a Web Worker or on a phone.

## Run it

    node make-cases.mjs                                        # writes cases.json, the same every time
    pip install shapely numpy
    OMP_NUM_THREADS=1 python3 -I reference.py                  # about 10 s; writes reference.json
    node compare.mjs                                           # about 1 minute on 4 cores
    node target-rule.mjs                                       # about 45 s
    node timing.mjs                                            # about 45 s; run it on its own
    cd stress && node fuzz.mjs 1 50                            # seed and seconds
