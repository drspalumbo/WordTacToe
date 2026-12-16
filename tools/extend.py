#!/usr/bin/env python3
"""Add puzzles to the END of the season, one day at a time, without touching the
days already scheduled. Prints counts only — never answers (Dave plays blind).

Usage:
    python extend.py 300                # append 300 days
    python extend.py 300 --from 9       # re-pick from day #9 on (keeps #1-#8 exactly)
    python extend.py 300 --dry-run      # report what it would do, write nothing
    python extend.py 300 --solve        # score by predicted solve time (as replace_days.py --solve)

Each new day gets a puzzle in its weekday's difficulty band (BANDS below;
Sunday prefers 8+ single tiles), from every pool*.pkl here, with:
  - exactly one solution, and pieces that pass the omino blocklist
  - nothing already shipped or retired, and no repeated 16-letter multiset
  - no answer word more than WINDOW_MAX times in any WINDOW days (a rolling window)
With --solve (the scoring the season uses since Nov 21 2026), as replace_days.py
--solve: scores come from solvescore.py, only Sundays may have 8+ single tiles, a
puzzle with fewer than 6 singles counts one repeated word per missing single, and
two more preferences, both costs and never rules (Dec 2026):
  aim     each weekday aims at the predicted time of Nov 30-Dec 6, the week Dave
          called solid (AIM_MIN), leaning against how far the week has run off so far
  corners an L with its bend in a corner costs a little only while the last two
          weeks are over CORNER_SHARE of Ls in corners (~24% would happen by chance)
Writes puzzles.json and the scrambled ../data/puzzles.js.
"""
import datetime, glob, json, pickle, sys
from collections import Counter

N = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 300
DRY = '--dry-run' in sys.argv
EPOCH = datetime.date(2026, 10, 8)              # Danagram #1 (game.js EPOCH)
WINDOW, WINDOW_MAX = 30, 2                      # an answer word: at most twice in any 30 days,
# a word comes back no sooner than GAP days, by how odd it is (word points: an everyday
# word 0, the oddest 16), and is avoided within NEAR days
GAP, NEAR = {0: 14, 4: 30, 8: 60, 16: 120}, 60
SAME_SPOT = {0: 1, 4: 2, 8: 4, 16: 8}           # and kept out of its old spots (row/column), oddest most
# and at most MAX_USES times in the whole season (--max-uses K to change; 8 fills 300 days)
MAX_USES = int(sys.argv[sys.argv.index('--max-uses') + 1]) if '--max-uses' in sys.argv else 8
# weekday (Mon=0) -> score band. A score is spatial + word points (wordpoints.py);
# stars (Oct 25 2026): 16-30 1*, 31-50 2*, 51-70 3*, 71-85 4*, 86-100 5*; under 16 is
# too easy and over 100 is for special challenges, so regular days stay in 16-100.
# Dave's week (Oct 15 2026): Mon 1*, Tue 3*, Wed 2*, Thu 4*, Fri 3*, Sat 4*, Sun 5*.
BANDS = {0: (16, 30), 1: (51, 70), 2: (31, 50), 3: (71, 85), 4: (51, 70), 5: (71, 85), 6: (86, 100)}
SCORE_MIN, SCORE_MAX = 16, 100
FROM = int(sys.argv[sys.argv.index('--from') + 1]) if '--from' in sys.argv else None
SOLVE = '--solve' in sys.argv
AIM_MIN = {0: 1.5, 1: 5.4, 2: 2.8, 3: 9.4, 4: 5.6, 5: 6.0, 6: 14.4}   # Mon..Sun, predicted minutes, Nov 30-Dec 6
AIM_W = float(sys.argv[sys.argv.index('--aim') + 1]) if '--aim' in sys.argv else 0.3    # per score point off
CORNER_SHARE, CORNER_DAYS = 0.3, 14
CORNER_W = float(sys.argv[sys.argv.index('--corner') + 1]) if '--corner' in sys.argv else 2.0  # per L over the share

import generate                                 # word lists, blocklist, emit_site_data
import wordpoints                                # familiarity: word points and stars
import solvescore                                # --solve: predicted solve time

words_of = lambda g: set(g) | {''.join(g[r][c] for r in range(4)) for c in range(4)}
multiset = lambda g: ''.join(sorted(''.join(g)))
singles = lambda p: sum(1 for pc in p['pieces'] if len(pc['cells']) == 1)
corner_ls = lambda p: generate.corner_ls([pc['cells'] for pc in p['pieces']])   # (Ls, in corners)

season = json.load(open('puzzles.json'))
if FROM:                                        # re-pick: keep days #1..#FROM-1 exactly
    season = season[:FROM - 1]
retired = []
try:
    retired = [l.split() for l in open('retired.txt') if l.strip() and not l.startswith('#')]
except FileNotFoundError:
    pass
SPECIAL = generate.scheduled_days()             # slots a special puzzle took: their puzzle is free again
used_grids = {tuple(p['solution']) for d, p in enumerate(season) if d not in SPECIAL} | {tuple(g) for g in retired}
used_ms = {multiset(g) for g in used_grids}

# every pool, deduplicated, filtered
pool, seen = [], set()
for path in sorted(glob.glob('pool*.pkl')):
    for p in pickle.load(open(path, 'rb')):
        g = tuple(p['solution'])                 # a grid may come cut two ways (newpuzzles_cuts.py)
        cut = (g, str([pc['cells'] for pc in p['pieces']]))
        if cut in seen or g in used_grids or multiset(g) in used_ms:
            continue
        if p.get('numSolutions') != 1 or not generate.distinct8(list(g)):
            continue
        if not generate.pieces_are_clean(p['solution'], [pc['cells'] for pc in p['pieces']]):
            continue
        # re-check against today's word lists (they change as words are reviewed):
        # every answer a puzzle word, and still exactly one solution
        if not all(w in generate.WORDSET for w in words_of(list(g))):
            continue
        if len(generate.count_solutions(list(g), [[tuple(c) for c in pc['cells']] for pc in p['pieces']])) != 1:
            continue
        seen.add(cut)
        pool.append(p)
print(f'pool: {len(pool)} usable puzzles (from {len(glob.glob("pool*.pkl"))} pool files)')
pool = [wordpoints.rescore(p) for p in pool]     # difficulty = spatial + word points
if SOLVE:                                        # ~80 ms each the first time; cached after
    pool = [solvescore.rescore(p) for p in pool]
    solvescore.save_cache()
AIM = {wd: solvescore.score_for(m) for wd, m in AIM_MIN.items()}

# word history so far (the season's existing days count toward spacing and uses)
days_used, uses, spot = {}, Counter(), {}      # word -> the days it's an answer, its spots
for day, p in enumerate(season):
    if day in SPECIAL: continue
    for w in words_of(p['solution']):
        days_used.setdefault(w, []).append(day); uses[w] += 1
    for w, sp in wordpoints.spots(p['solution']).items(): spot.setdefault(w, set()).update(sp)

added, widened, ms_taken = [], 0, set(used_ms)
start = len(season)
for day in range(start, start + N):
    wd = (EPOCH + datetime.timedelta(days=day)).weekday()
    lo, hi = BANDS[wd]
    def ok(p):
        if multiset(p['solution']) in ms_taken:
            return False
        if SOLVE and wd != 6 and singles(p) >= 8:   # 8+ singles is the Sunday shape
            return False
        for w in words_of(p['solution']):
            recent = sum(1 for d in days_used.get(w, ()) if day - d < WINDOW)
            if recent + 1 > WINDOW_MAX or uses[w] + 1 > MAX_USES:
                return False
            if any(day - d < GAP[wordpoints.points(w)] for d in days_used.get(w, ())):
                return False
        return True
    best = None
    for slack in (0, 4, 8, 14, 24, 100):        # widen the band only if nothing fits
        a, b = max(SCORE_MIN, lo - slack), min(SCORE_MAX, hi + slack)   # never too easy or special
        cands = [p for p in pool if a <= p['difficulty'] <= b and ok(p)]
        if wd == 6 and slack < 100:             # Sunday: the showcase, lots of single tiles
            cands = [p for p in cands if singles(p) >= 8] or cands
        if cands:
            mid = (lo + hi) / 2
            # within the band, fresh words matter more than hitting the exact middle:
            # fewest earlier uses of its 8 words first, then nearest the middle
            # (a use in the last 60 days adds up to 2 more, the more recent the more)
            near = lambda p: sum(2 * (NEAR - (day - d)) / NEAR for w in words_of(p['solution'])
                                 for d in days_used.get(w, ()) if day - d < NEAR)
            same = lambda p: sum(SAME_SPOT[wordpoints.points(w)] for w, sp in wordpoints.spots(p['solution']).items()
                                 if sp & spot.get(w, set()))
            extra = aim = corners = lambda p: 0
            if SOLVE:
                at = lambda e: season[e] if e < start else added[e - start]
                extra = lambda p: max(0, 6 - singles(p))
                # aim at the solid week's time for this weekday, plus half of how far
                # this week has run off its aims so far (an easy Tuesday leans Wednesday harder)
                carry = sum(at(e)['difficulty'] - AIM[(EPOCH + datetime.timedelta(days=e)).weekday()]
                            for e in range(day - wd, day) if e not in SPECIAL)
                aim = lambda p: AIM_W * abs(p['difficulty'] - AIM[wd] + carry / 2)
                # corner Ls cost only the part that pushes the last two weeks over the share
                recent = [corner_ls(at(e)) for e in range(max(0, day - CORNER_DAYS), day) if e not in SPECIAL]
                n0, c0 = sum(x for x, _ in recent), sum(y for _, y in recent)
                over = lambda n, c: max(0.0, c - CORNER_SHARE * n)
                corners = lambda p: CORNER_W * (over(n0 + corner_ls(p)[0], c0 + corner_ls(p)[1]) - over(n0, c0))
            best = min(cands, key=lambda p: (sum(uses[w] for w in words_of(p['solution'])) + near(p) + same(p)
                                             + extra(p) + aim(p) + corners(p),
                                             abs(p['difficulty'] - mid)))
            widened += slack > 0
            break
    if best is None:
        print(f'  ran out of puzzles at day #{day + 1}')
        break
    pool.remove(best)
    added.append(best)
    ms_taken.add(multiset(best['solution']))
    for w in words_of(best['solution']):
        days_used.setdefault(w, []).append(day); uses[w] += 1
    for w, sp in wordpoints.spots(best['solution']).items(): spot.setdefault(w, set()).update(sp)

# report: counts only
first = EPOCH + datetime.timedelta(days=start)
last = EPOCH + datetime.timedelta(days=start + len(added) - 1)
print(f'added {len(added)} days: #{start + 1} ({first:%a %b %d}) to #{start + len(added)} ({last:%a %b %d %Y})')
print(f'days whose band had to widen: {widened}')
names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
for wd in range(7):
    ds = [p['difficulty'] for i, p in enumerate(added)
          if (EPOCH + datetime.timedelta(days=start + i)).weekday() == wd]
    if ds:
        print(f'  {names[wd]}: {len(ds):3d} puzzles, difficulty {min(ds)}-{max(ds)} '
              f'(band {BANDS[wd][0]}-{BANDS[wd][1]}), median {sorted(ds)[len(ds) // 2]}')
if SOLVE and added:
    n = sum(corner_ls(p)[0] for p in added); c = sum(corner_ls(p)[1] for p in added)
    off = sorted(abs(p['difficulty'] - AIM[(EPOCH + datetime.timedelta(days=start + i)).weekday()])
                 for i, p in enumerate(added))
    print(f'  Ls in corners {c}/{n} ({c / max(1, n):.0%}); score off its aim: median {off[len(off) // 2]}')
stars = Counter(p['stars'] for p in added)
if not SOLVE:                                    # word-point scoring only
    wp = Counter(p['difficulty_raw']['word_points'] for p in added)
    print('  word points per day: ' + ', '.join(f'{k}: {wp[k]}' for k in sorted(wp)))
    for wd in range(7):                              # where the unfamiliar (<60% known) words land
        un = Counter(sum(1 for w in words_of(p['solution']) if wordpoints.known(w) < .6)
                     for i, p in enumerate(added) if (EPOCH + datetime.timedelta(days=start + i)).weekday() == wd)
        print(f'  {names[wd]} words under 60% known: ' + ', '.join(f'{k}: {un[k]} days' for k in sorted(un)))
    print(f"  days a star higher than their board alone: "
          f"{sum(1 for p in added if wordpoints.stars(p['difficulty_raw']['spatial']) < p['stars'])}")
print('  stars:', ', '.join(f'{s}★ {stars[s]}' for s in sorted(stars)))
total = season + added
words_all = Counter(w for p in total for w in words_of(p['solution']))
reuse = Counter(words_all.values())
print(f'  distinct answer words: {len(words_all)}; times used: ' +
      ', '.join(f'{k}x {reuse[k]}' for k in sorted(reuse)))
print(f'  puzzles left in the pool: {len(pool)}')

if DRY:
    print('dry run: nothing written')
else:
    json.dump(total, open('puzzles.json', 'w'), indent=1)
    generate.emit_site_data(total)
    import os
    print(f'wrote puzzles.json ({len(total)} days) and data/puzzles.js '
          f'({os.path.getsize("../data/puzzles.js") // 1024} KB)')
