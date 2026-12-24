#!/usr/bin/env python3
"""Replace specific days of the season, leaving every other day exactly as it is.
Prints counts only — never answers (Dave plays blind).

    python replace_days.py 56,116,169,285            # days by number (#N)
    python replace_days.py 56,116 --dry-run
    python replace_days.py 34,36 --pieces             # score with piecescore.py (Nov 2026)
    python replace_days.py 54-308 --solve             # score with solvescore.py (Nov 21 2026)
    python replace_days.py 34,36 --pieces --rescore 33,35   # also restamp kept days' scores

Each replacement fits its weekday's band (extend.py's BANDS), is single-solution
with today's word lists, blocklist-clean, not shipped/retired/already in the
season, no repeated letter set, and keeps every answer word within the repeat
rules counting the days on BOTH sides (no more than 2 in any 30 days, 8 a season, and
a minimum gap that grows with how odd the word is: 14 days for an everyday word, up
to 120 for the oddest; GAP below). A word coming back in the same spot (same row or
same column) is avoided too, more so the odder the word (SAME_SPOT). Among the puzzles that fit, words used in the 60 days
either side are avoided, the closer the more (Nov 2026: UPDO twice in a few days).
With --pieces, scores come from piecescore.py, and only Sundays may have 8+ single
tiles (8 singles is the Sunday shape; on Nov 5 it made a Thursday play like one),
and fewer dominoes are preferred: each domino past the first counts like two more
repeated answer words when choosing among the puzzles that fit (a preference, not a
rule; any bigger piece, tromino or tetromino, is as good as another).
With --solve, scores come from solvescore.py (a predicted solve time), there's no
domino preference, and a puzzle with fewer than 6 single tiles counts one repeated
word per missing single (Dave, Nov 21: too much of the board was locked in ominos);
only Sundays may have 8+ singles.
Also with --solve (Dec 2026), two more preferences, both costs and never rules:
  aim     each weekday aims at the predicted time of Nov 30-Dec 6, the week Dave
          called solid (AIM_MIN), not just anywhere in its band; and a week that has
          run easy so far leans the next day harder, and the other way round.
  corners an L piece with its bend in a corner costs a little only while the last
          two weeks are over CORNER_SHARE of Ls in corners (players noticed the Ls
          nearly always went there; ~24% would happen by chance).
"""
import datetime, glob, json, pickle, re, sys
from collections import Counter

def _days(arg):                                  # '56,116' or '54-308'
    out = []
    for part in arg.split(','):
        a, _, b = part.partition('-')
        out += list(range(int(a), int(b) + 1)) if b else [int(a)]
    return out
DAYS = _days(sys.argv[1]) if len(sys.argv) > 1 else []
DRY = '--dry-run' in sys.argv
PIECES = '--pieces' in sys.argv
SOLVE = '--solve' in sys.argv
RESCORE = _days(sys.argv[sys.argv.index('--rescore') + 1]) if '--rescore' in sys.argv else []
src = open('extend.py', encoding='utf-8').read()
EPOCH = datetime.date(2026, 10, 8)
BANDS = eval(re.search(r'^BANDS = (\{.*\})$', src, re.M).group(1))      # the same bands as extend.py
WINDOW, WINDOW_MAX, MAX_USES = 30, 2, 8
GAP = {0: 14, 4: 30, 8: 60, 16: 120}             # word points -> fewest days between uses
NEAR = 60                                        # and a softer preference beyond that
SAME_SPOT = {0: 1, 4: 2, 8: 4, 16: 8}            # word points -> cost of reusing a word's spot
AIM_MIN = {0: 1.5, 1: 5.4, 2: 2.8, 3: 9.4, 4: 5.6, 5: 6.0, 6: 14.4}   # Mon..Sun, predicted minutes, Nov 30-Dec 6
AIM_W = float(sys.argv[sys.argv.index('--aim') + 1]) if '--aim' in sys.argv else 0.3    # per score point off
CORNER_SHARE, CORNER_DAYS = 0.3, 14
CORNER_W = float(sys.argv[sys.argv.index('--corner') + 1]) if '--corner' in sys.argv else 2.0  # per L over the share

import generate, wordpoints, piecescore, solvescore
words_of = wordpoints.words_of
multiset = lambda g: ''.join(sorted(''.join(g)))
corner_ls = lambda p: generate.corner_ls([pc['cells'] for pc in p['pieces']])   # (Ls, in corners)
singles = lambda p: sum(1 for pc in p['pieces'] if len(pc['cells']) == 1)
dominoes = lambda p: sum(1 for pc in p['pieces'] if len(pc['cells']) == 2)

S = json.load(open('puzzles.json'))
retired = []
try:
    retired = [l.split() for l in open('retired.txt') if l.strip() and not l.startswith('#')]
except FileNotFoundError:
    pass
SPECIAL = generate.scheduled_days()             # slots a special puzzle took: their puzzle is free again
taken = {tuple(p['solution']) for d, p in enumerate(S) if d not in SPECIAL} | {tuple(g) for g in retired}
ms_taken = {multiset(g) for g in taken}

pool, seen = [], set()
for path in sorted(glob.glob('pool*.pkl')):
    for p in pickle.load(open(path, 'rb')):
        g = tuple(p['solution'])                 # a grid may come cut two ways (newpuzzles_cuts.py)
        cut = (g, str([pc['cells'] for pc in p['pieces']]))
        if cut in seen or g in taken or multiset(g) in ms_taken or p.get('numSolutions') != 1:
            continue
        if not generate.distinct8(list(g)) or not generate.pieces_are_clean(p['solution'], [c['cells'] for c in p['pieces']]):
            continue
        if not all(w in generate.WORDSET for w in words_of(list(g))):
            continue
        if len(generate.count_solutions(list(g), [[tuple(c) for c in pc['cells']] for pc in p['pieces']])) != 1:
            continue
        seen.add(cut); pool.append(wordpoints.rescore(p))
if SOLVE:                                        # ~80 ms each the first time; cached after
    pool = [solvescore.rescore(p) for p in pool]
    solvescore.save_cache()
AIM = {wd: solvescore.score_for(m) for wd, m in AIM_MIN.items()}

def spots_map(exclude):                          # word -> every spot it's been an answer in
    m = {}
    for d, p in enumerate(S):
        if d in exclude or d in SPECIAL: continue
        for w, sp in wordpoints.spots(p['solution']).items(): m.setdefault(w, set()).update(sp)
    return m

def uses_map(exclude):                           # word -> days it's an answer, leaving some days out
    m = {}
    for d, p in enumerate(S):
        if d in exclude or d in SPECIAL: continue
        for w in words_of(p['solution']): m.setdefault(w, []).append(d)
    return m

targets = [n - 1 for n in DAYS if n - 1 not in SPECIAL]   # a special day's slot isn't shown: leave it
S0 = list(S)
for k, d in enumerate(targets):
    todo = set(targets[k:])                      # days already replaced count; the rest don't yet
    used = uses_map(todo)
    spot = spots_map(todo)
    wd = (EPOCH + datetime.timedelta(days=d)).weekday()
    lo, hi = BANDS[wd]
    def ok(p):
        if multiset(p['solution']) in ms_taken: return False
        for w in words_of(p['solution']):
            ds = used.get(w, [])
            if len(ds) + 1 > MAX_USES: return False
            if any(abs(e - d) < GAP[wordpoints.points(w)] for e in ds): return False
            for s in range(d - WINDOW + 1, d + 1):          # every 30-day window holding day d
                if sum(1 for e in ds if s <= e < s + WINDOW) + 1 > WINDOW_MAX: return False
        return True
    if SOLVE:
        near_band = [p for p in pool if (wd == 6 or singles(p) < 8) and ok(p)]
    elif PIECES:                                # the piece score is slow: only near the band
        near_band = []
        for i, p in enumerate(pool):
            if lo - 25 <= p['difficulty'] <= hi + 25 and (wd == 6 or singles(p) < 8) and ok(p):
                if 'piece_log' not in p['difficulty_raw']:
                    pool[i] = p = piecescore.rescore(p)
                near_band.append(p)
    else:
        near_band = [p for p in pool if ok(p)]
    for slack in (0, 4, 8, 14):                 # widen the band only if nothing fits (as extend.py)
        a, b = max(16, lo - slack), min(100, hi + slack)
        cands = [p for p in near_band if a <= p['difficulty'] <= b]
        if cands: break
    if wd == 6: cands = [p for p in cands if singles(p) >= 8] or cands
    mid = (lo + hi) / 2
    reuse = lambda p: sum(len(used.get(w, [])) for w in words_of(p['solution']))
    extra = (lambda p: max(0, 6 - singles(p))) if SOLVE else             (lambda p: 2 * max(0, dominoes(p) - 1)) if PIECES else (lambda p: 0)
    # a use 1 day away counts nearly 2 more repeats; 59 days away, next to nothing
    near = lambda p: sum(2 * (NEAR - abs(e - d)) / NEAR for w in words_of(p['solution'])
                         for e in used.get(w, []) if abs(e - d) < NEAR)
    same = lambda p: sum(SAME_SPOT[wordpoints.points(w)] for w, sp in wordpoints.spots(p['solution']).items()
                         if sp & spot.get(w, set()))
    aim = lambda p: 0
    corners = lambda p: 0
    if SOLVE:
        # aim at that weekday's time from the solid week, plus half of how far this
        # week has run off its aims so far (an easy Tuesday leans Wednesday harder)
        week = [e for e in range(d - wd, d) if e not in SPECIAL]
        carry = sum(S[e]['difficulty'] - AIM[(EPOCH + datetime.timedelta(days=e)).weekday()] for e in week)
        aim = lambda p: AIM_W * abs(p['difficulty'] - AIM[wd] + carry / 2)
        # corner Ls cost only the part that pushes the last two weeks over the share
        recent = [corner_ls(S[e]) for e in range(max(0, d - CORNER_DAYS), d) if e not in SPECIAL]
        n0, c0 = sum(x for x, _ in recent), sum(y for _, y in recent)
        over = lambda n, c: max(0.0, c - CORNER_SHARE * n)
        corners = lambda p: CORNER_W * (over(n0 + corner_ls(p)[0], c0 + corner_ls(p)[1]) - over(n0, c0))
    best = min(cands, key=lambda p: (reuse(p) + extra(p) + near(p) + same(p) + aim(p) + corners(p),
                                     abs(p['difficulty'] - mid)))
    pool.remove(best); ms_taken.add(multiset(best['solution']))
    S[d] = best
    print(f"#{d + 1} ({EPOCH + datetime.timedelta(days=d):%a %b %d}): replaced; score {best['difficulty']} ({best['stars']} star)"
          f", {dominoes(best)} dominoes, {singles(best)} singles, {len(cands)} fitted"
          + (f" (band widened by {slack})" if slack else ''))
for n in RESCORE:                                # kept puzzles, restamped with the piece score
    S[n - 1] = (solvescore if SOLVE else piecescore).rescore(S[n - 1])
    print(f"#{n} ({EPOCH + datetime.timedelta(days=n - 1):%a %b %d}): kept; score {S[n - 1]['difficulty']} ({S[n - 1]['stars']} star)")
if SOLVE and targets:                            # before and after, a week at a time (counts only)
    def summary(P, label):
        ds = [d for d in range(min(targets), max(targets) + 1) if d not in SPECIAL]
        n = sum(corner_ls(P[d])[0] for d in ds); c = sum(corner_ls(P[d])[1] for d in ds)
        mins = [P[d]['difficulty_raw'].get('minutes') or solvescore.rescore(P[d])['difficulty_raw']['minutes'] for d in ds]
        off = [P[d]['difficulty'] - AIM[(EPOCH + datetime.timedelta(days=d)).weekday()] for d in ds]
        weeks = {}
        for d, m in zip(ds, mins): weeks.setdefault((d - (EPOCH + datetime.timedelta(days=d)).weekday()) // 7, []).append(m)
        full = [sum(v) for v in weeks.values() if len(v) == 7]
        uses = Counter(w for d, p in enumerate(P) if d not in SPECIAL for w in words_of(p['solution']))
        print(f'  {label}: repeated answer words over the season {sum(v - 1 for v in uses.values())}')
        print(f'  {label}: Ls in corners {c}/{n} ({c / max(1, n):.0%}); score off its aim: median '
              f'{sorted(map(abs, off))[len(off) // 2]}, mean {sum(off) / len(off):+.1f}; '
              + (f'full weeks {min(full):.0f}-{max(full):.0f} min (solid week: {sum(AIM_MIN.values()):.0f})'
                 if full else 'no full weeks replaced'))
    print('summary over the replaced days:')
    summary(S0, 'before')
    summary(S, 'after ')
if DRY:
    print('dry run: nothing written')
else:
    json.dump(S, open('puzzles.json', 'w'), indent=1)
    generate.emit_site_data(S)
    print(f'wrote puzzles.json ({len(S)} days) and data/puzzles.js')
