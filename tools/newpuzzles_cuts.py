#!/usr/bin/env python3
"""Like newpuzzles.py, but cuts each grid several ways instead of once.

Dec 2026: the one-solution check keeps far more puzzles whose L pieces hug a
corner (a corner L has few other places to go), so with one cut per grid the
pool came out ~2/3 corner Ls and the picker had little else to choose from.
Here each grid gets up to CUTS random cuts, and up to two of the ones with exactly
one solution go in the pool: the first, as newpuzzles.py would have kept, and the
first with no corner L if that's a different one. Keeping only corner-free cuts
overshot the other way (0% in a trial), so the pool keeps both and
replace_days.py chooses between them (only one cut of a grid can ever be used).

    python newpuzzles_cuts.py SEED BUDGET_SECONDS CUTS OUT.pkl
Prints counts only.
"""
import json, pickle, random, sys, time

import generate
import score as SC
import solvescore

SEED, BUDGET, CUTS, OUT = int(sys.argv[1]), float(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
solvescore.CACHE = OUT + '.solve_cache.json'     # own cache, so runs side by side don't clash; merge after
random.seed(SEED)

words8 = lambda g: set(g) | {''.join(g[r][c] for r in range(4)) for c in range(4)}
multiset = lambda g: ''.join(sorted(''.join(g)))

# never repeat a puzzle players have seen, or one too like it (as newpuzzles.py)
EXCLUDE = {tuple(p["solution"]) for p in json.load(open("puzzles.json"))}
try:
    EXCLUDE |= {tuple(l.split()) for l in open("retired.txt") if l.strip() and not l.startswith("#")}
except FileNotFoundError:
    pass
EX_MS = {multiset(g) for g in EXCLUDE}
EX_WORDS = [words8(g) for g in EXCLUDE]

candidates = [g for g in generate.GRIDS if generate.distinct8(g)]
random.shuffle(candidates)

pool, tried, ls_n, ls_c = [], 0, 0, 0
t0 = time.time()
for grid in candidates:
    if time.time() - t0 > BUDGET:
        break
    if grid in EXCLUDE or multiset(grid) in EX_MS or any(len(words8(grid) & ws) > 2 for ws in EX_WORDS):
        continue
    tried += 1
    good = []
    for k in range(CUTS):
        pieces = generate.fuse(generate.TEMPLATES[(tried + k) % len(generate.TEMPLATES)])
        if pieces is None or not generate.pieces_are_clean(grid, pieces):
            continue
        sols = generate.count_solutions(grid, pieces)
        if len(sols) == 1:
            good.append(pieces)
            if generate.corner_ls(pieces)[1] == 0:
                break                            # a corner-free cut: nothing more to look for
    if not good:
        continue
    keep = [good[0]] + [p for p in good[1:] if generate.corner_ls(p)[1] == 0][:1]
    for pieces in keep:
        n, c = generate.corner_ls(pieces); ls_n += n; ls_c += c
        p = {
            "solution": list(grid),
            "pieces": [{"cells": [list(c) for c in pc],
                        "letters": ''.join(grid[r][c] for r, c in pc)} for pc in pieces],
            "numSolutions": 1,
            "solutionWords": sorted(words8(grid)),
        }
        p.update(SC.score_puzzle(p))
        solvescore.effort(p)                     # the slow part of --solve, done here in parallel
        pool.append(p)
    if len(pool) % 200 < len(keep):
        pickle.dump(pool, open(OUT, "wb")); solvescore.save_cache()
        print(f"{time.time() - t0:5.0f}s: {len(pool)} puzzles from {tried} grids; Ls in corners {ls_c}/{ls_n}", flush=True)

pickle.dump(pool, open(OUT, "wb")); solvescore.save_cache()
print(f"done: tried {tried} grids in {time.time() - t0:.0f}s -> {len(pool)} single-solution puzzles; "
      f"Ls in corners {ls_c}/{ls_n} ({ls_c / max(1, ls_n):.0%})", flush=True)
