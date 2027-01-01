const OCOLORS = ['var(--o1)','var(--o2)','var(--o3)','var(--o4)','var(--o5)','var(--o6)'];

// ------------------------------------------------------------------ the daily
// Danagram #1. PERMANENT once launched — it defines what "#47" means in every
// shared result forever. Soft-launched as "Danagram Test" from Oct 8 2026; full name from Oct 11.
const EPOCH = '2026-10-08';
const LABEL = 'Danagram';        // shown in the share text

const localMidnight = d =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
function epochMs() {
  const [y, m, d] = EPOCH.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}
// Local midnight only: no timezone math, no DST. The device's own date is the input.
function dayIndex() {
  return Math.max(0, Math.round((localMidnight(new Date()) - epochMs()) / 86400000));
}
// ------------------------------------------------------------- page modes
// danagram.fun/tutorial and /starter are copies of index.html (tools/site_pages.py)
// that set PAGE_MODE before the game loads. The tutorial drives this page from
// tutorial/tutorial.js; the starter is one easy puzzle (starter/starter.js).
const PAGE_MODE = (typeof window !== 'undefined' && window.PAGE_MODE) || '';
const TUTORIAL = PAGE_MODE === 'tutorial';
const STARTER = PAGE_MODE === 'starter' && typeof STARTER_PUZZLE !== 'undefined';
// The tutorial listens in here (game.js never sets these itself):
//   noScore  true while it does the scoring's job by hand
//   maxS     a cap on the tile size, so its bubble and buttons fit the screen
//   action   (kind) after a move: 'move' 'undo' 'redo' 'shuffle' 'scatter' 'swipe',
//            and 'tap-undo' / 'tap-redo' for the double- and triple-tap
//   win      (grid) instead of the success card
//   checked  () when a Grid Check has finished
const HOOKS = { noScore: false, maxS: Infinity, action: null, win: null, checked: null };
const told = kind => { if (HOOKS.action) HOOKS.action(kind); };
// ---------------------------------------------------------- custom puzzles
// A link made on the Create page (?p=CODE) adds that puzzle after the daily ones
// and opens it. A code that doesn't decode to a valid, connected puzzle is ignored.
const DAILY_COUNT = PUZZLES.length;
const CUSTOM_CODE = (() => {
  const m = typeof location !== 'undefined' && /[?&]p=([0-9a-z]+)/i.exec(location.search || '');
  return m ? m[1].toLowerCase() : null;
})();
// optional title (&t=) and note for players (&n=), written by the creator
const CUSTOM_TEXT = (() => {
  const q = typeof location !== 'undefined' && typeof URLSearchParams !== 'undefined'
    ? new URLSearchParams(location.search || '') : null;
  const clean = (v, n) => (v || '').replace(/\s+/g, ' ').trim().slice(0, n);
  return { title: q ? clean(q.get('t'), 40) : '', note: q ? (q.get('n') || '').trim().slice(0, 240) : '',
           start: q ? (q.get('s') || '').toLowerCase() : '',
           colors: q ? (q.get('c') || '').toLowerCase() : '' };
})();
const escHtml = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// A puzzle from a Create link's parameters: p (letters and pieces), and optional
// t (title), n (note), s (start position), c (colours). null if it isn't valid.
const PAINT = { 1: 'var(--o1)', 2: 'var(--o2)', 3: 'var(--o3)', 4: 'var(--o4)', 5: 'var(--o5)',
                6: 'var(--o6)', 7: 'var(--o7)', 8: 'var(--o8)', 9: 'var(--o9)', a: 'var(--tile)' };
function puzzleFromLink(q) {
  const code = (q.get('p') || '').toLowerCase();
  if (!code || typeof Solver === 'undefined') return null;
  const d = Solver.decode(code);
  if (!d) return null;
  const rows = [0, 1, 2, 3].map(r => d.letters.slice(r * 4, r * 4 + 4).join(''));
  const groups = new Map();
  d.pieceOf.forEach((p, i) => { if (!groups.has(p)) groups.set(p, []); groups.get(p).push(i); });
  const connected = g => {                       // every piece one orthogonally joined shape
    const seen = new Set([g[0]]), todo = [g[0]];
    while (todo.length) {
      const i = todo.pop();
      [i - 4, i + 4, i % 4 ? i - 1 : -1, i % 4 < 3 ? i + 1 : -1].forEach(j => {
        if (g.includes(j) && !seen.has(j)) { seen.add(j); todo.push(j); }
      });
    }
    return seen.size === g.length;
  };
  if (![...groups.values()].every(connected)) return null;
  // a creator may use a non-word (say, a name): it counts as a word in their puzzle
  Solver.wordsOf(rows).forEach(w => { if (!WORDSET.has(w)) { WORDSET.add(w); WORDS.push(w); } });
  const pieces = [...groups.values()].map(g => ({
    cells: g.map(i => [Math.floor(i / 4), i % 4]), letters: g.map(i => d.letters[i]).join('') }));
  const sols = Solver.solutions(pieces, { limit: 50 });
  const words = new Set(Solver.wordsOf(rows));
  sols.grids.forEach(g => Solver.wordsOf(g).forEach(w => words.add(w)));
  const diff = Solver.difficulty(rows, pieces, sols.grids.length || 1);
  // the starting position (s): one base-36 square (0–35, on the 6×6 board) per
  // piece for its first cell. Ignored unless every piece fits, with no overlaps.
  const startCode = (q.get('s') || '').toLowerCase();
  let start = null;
  if (/^[0-9a-z]+$/.test(startCode) && startCode.length === pieces.length) {
    const taken = new Set();
    start = pieces.map((p, i) => {
      const sq = parseInt(startCode[i], 36), R = Math.floor(sq / 6), C = sq % 6;
      const [r0, c0] = p.cells[0];
      return p.cells.map(([r, c]) => [R + r - r0, C + c - c0]);
    });
    const ok = start.every(cells => cells.every(([r, c]) => {
      const k = r * 6 + c;
      if (r < 0 || r > 5 || c < 0 || c > 5 || taken.has(k)) return false;
      taken.add(k); return true;
    }));
    if (!ok) start = null;
  }
  // colours (c): one code per piece, 0 = automatic (the same list as Create)
  const colorCode = (q.get('c') || '').toLowerCase();
  if (colorCode.length === pieces.length)
    pieces.forEach((p, i) => { if (PAINT[colorCode[i]]) p.paint = PAINT[colorCode[i]]; });
  const clean = (v, n) => (v || '').replace(/\s+/g, ' ').trim().slice(0, n);
  return { solution: rows, pieces, numSolutions: sols.grids.length || 1, solutionWords: [...words],
           difficulty: diff.score, stars: diff.stars, start,
           title: clean(q.get('t'), 40), note: (q.get('n') || '').trim().slice(0, 240),
           ...celebrationFromLink(q) };
}
// The creator's extras: a board theme (th), letters that hop in a wave after the
// solve (h: one hex digit per cell, 0-f, in order), emoji in the confetti (e, up to
// 5) and confetti colours (k: up to 6 hex colours, dash-separated)
function celebrationFromLink(q) {
  const th = (q.get('th') || '').toLowerCase();
  const hexCells = k => /^[0-9a-f]{1,16}$/.test((q.get(k) || '').toLowerCase())
    ? [...q.get(k).toLowerCase()].map(ch => parseInt(ch, 16)) : null;
  const hop = hexCells('h'), introHop = hexCells('ih');      // after the solve / when it opens
  const emoji = splitEmoji(q.get('e') || '');
  const confetti = (q.get('k') || '').toLowerCase().split('-').filter(c => /^[0-9a-f]{6}$/.test(c)).slice(0, 6);
  // custom colours: both modes (dark falls back to light if it's missing)
  const light = typeof decodeColors === 'function' ? decodeColors(q.get('tc')) : null;
  const customTheme = th === 'custom' && light ? { light, dark: decodeColors(q.get('td')) || light } : null;
  return { theme: customTheme ? 'custom' : typeof THEMES !== 'undefined' && THEMES[th] ? th : null, customTheme,
           hop, introHop,
           emoji: emoji.length ? emoji : null, confetti: confetti.length ? confetti.map(c => '#' + c) : null };
}
// up to 5 emoji (or other symbols), never plain letters or digits
function splitEmoji(s) {
  const parts = typeof Intl !== 'undefined' && Intl.Segmenter
    ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].map(x => x.segment)
    : Array.from(s);
  return parts.filter(g => g.trim() && !/^[\w\s.,;:!?'"()-]+$/.test(g)).slice(0, 5);
}
const CUSTOM_IDX = (() => {
  if (STARTER) {                                 // played like a shared puzzle
    PUZZLES.push(Object.assign({}, STARTER_PUZZLE, { custom: true, starter: true }));
    return PUZZLES.length - 1;
  }
  if (!CUSTOM_CODE || typeof URLSearchParams === 'undefined') return -1;
  const P = puzzleFromLink(new URLSearchParams(location.search || ''));
  if (!P) return -1;
  P.custom = true;
  PUZZLES.push(P);
  return PUZZLES.length - 1;
})();

// ------------------------------------------------------------- the calendar
// data/schedule.js: SCHEDULE = { 'YYYY-MM-DD': '<a share link from the Create
// page>' }. On a scheduled date that puzzle is the daily (its #N is the date's);
// it replaces that day's generated puzzle, and every other day stays put (so
// the weekly difficulty pattern holds). The replaced puzzle is free for the
// pickers to use later (tools/generate.py scheduled_days).
const SCHEDULED_DAYS = (() => {                  // day index → the link's parameters
  const out = new Map();
  if (typeof SCHEDULE === 'undefined' || typeof URL === 'undefined' || typeof Solver === 'undefined') return out;
  Object.keys(SCHEDULE).forEach(date => {
    const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(date);
    if (!m) return;
    const day = Math.round((new Date(+m[1], +m[2] - 1, +m[3]).getTime() - epochMs()) / 86400000);
    let q;
    try { q = new URL(SCHEDULE[date], 'https://danagram.fun/').searchParams; } catch (e) { return; }
    if (day >= 0 && Solver.decode((q.get('p') || '').toLowerCase())) out.set(day, q);
  });
  return out;
})();
// the generated puzzle for a day: always that day's own slot
function genIndexForDay(d) { return d; }
const DAY_PUZZLE = new Map();                    // day index → PUZZLES index (scheduled days)
const PUZZLE_DAY = new Map();                    // PUZZLES index → day index (today, yesterday)
function puzzleForDay(d) {
  if (DAY_PUZZLE.has(d)) return DAY_PUZZLE.get(d);
  return Math.min(genIndexForDay(d), DAILY_COUNT - 1);
}
// today's and yesterday's puzzles are the ones a player can reach: build those
[dayIndex(), dayIndex() - 1].forEach(d => {
  if (d < 0 || !SCHEDULED_DAYS.has(d)) return;
  const P = puzzleFromLink(SCHEDULED_DAYS.get(d));
  if (!P) { SCHEDULED_DAYS.delete(d); return; }
  P.scheduled = true;
  PUZZLES.push(P);
  DAY_PUZZLE.set(d, PUZZLES.length - 1);
});
// (yesterday first, so if both land on the last puzzle of a season, today's #N wins)
[dayIndex() - 1, dayIndex()].forEach(d => { if (d >= 0) PUZZLE_DAY.set(puzzleForDay(d), d); });
const dayNumber = idx => (PUZZLE_DAY.has(idx) ? PUZZLE_DAY.get(idx) : idx) + 1;   // the #N
// A word dropped from the list after a puzzle shipped still counts in that puzzle,
// so today's and yesterday's puzzles can always be solved.
[dayIndex(), dayIndex() - 1].forEach(d => {
  const P = d >= 0 && PUZZLES[puzzleForDay(d)];
  if (P && typeof Solver !== 'undefined')
    Solver.wordsOf(P.solution).forEach(w => { if (!WORDSET.has(w)) { WORDSET.add(w); WORDS.push(w); } });
});
const isCustom = idx => idx === CUSTOM_IDX;
// Arranging (?arrange=1, inside the Create page's Start step): just the board and
// its controls. No scoring, saving, stats or timer. Untouched, it shows the
// random start and reshuffles itself now and then; the first real move stops
// that. Every change is posted to the Create page.
const ARRANGE = CUSTOM_IDX >= 0 && /[?&]arrange=1/.test(location.search || '');
// Previewing a celebration (?celebrate=1, from the Create page): the solved board and
// its celebration, with nothing saved or sent, like arranging
const PREVIEW = CUSTOM_IDX >= 0 && /[?&]celebrate=1/.test(location.search || '');
const PREVIEW_INTRO = CUSTOM_IDX >= 0 && /[?&]intro=1/.test(location.search || '');   // the intro hops
const NOSAVE = ARRANGE || PREVIEW || PREVIEW_INTRO;
// the tutorial scores words like the game, but keeps nothing: no saving, stats or timer
const NOKEEP = NOSAVE || TUTORIAL;
// Inside the Create page's Celebration fold-out (&embed=1): just the board, where a tap
// picks the tiles that hop (by the answer cell each tile belongs to), and the page
// says when to play. PICK: 'intro' (the start layout) or 'win' (the solved board).
const EMBED = (PREVIEW || PREVIEW_INTRO) && /[?&]embed=1/.test(location.search || '');
const PICK = EMBED ? (PREVIEW_INTRO ? 'intro' : 'win') : null;
if (EMBED) document.documentElement.classList.add('arrange', 'embed');
let arrangeTouched = ARRANGE && !!PUZZLES[CUSTOM_IDX].start;   // a valid &s= start: already arranged
if (ARRANGE) document.documentElement.classList.add('arrange');
// a shared puzzle isn't the daily: say so in the heading (and the tab)
if (CUSTOM_IDX >= 0) {
  document.documentElement.classList.add('custom-puzzle');
  const h1 = document.querySelector('header h1');
  if (h1 && h1.firstChild && h1.firstChild.nodeType === 3) h1.firstChild.textContent = STARTER ? 'Starter ' : 'Custom ';
  document.title = STARTER ? 'Starter Danagram' : 'Custom Danagram';
}

const S_MAX = 84;
let state = {
  idx: 0,
  mode: 'free',              // 'strict' | 'free'
  pieces: [],                // {letters, cells:[[r,c],...], color, tiles:[el], shape info}
  sel: null,                 // {pi, anchor}
  busy: false,
  revealed: false,
  found: PUZZLES.map(() => new Set()),
  drag: null,                // {pi, anchor, startX, startY, moved}
  tap: { count: 0, timer: null },
  undo: [],
  redo: [],
  sessions: {},              // per-puzzle saved state (cells + undo/redo)
  // Super Check: forming new words and new crossings charges a meter; spending it
  // sorts the words currently on the board into "appears in a solution" / "doesn't".
  // seen = words already scored, crossings = word pairs already scored (see scoreBoard)
  // found = words made but not yet sorted by a grid check (shown gray in the bank)
  hints: PUZZLES.map(() => ({ seen: [], crossings: [], charge: 0, spent: 0,
                              found: [], inList: [], outList: [], history: [] })),
};
// charge points needed per Super Check: 8 through #81, 12 from #82 on (custom
// puzzles go by today's number), so nobody's day changes under them
const HINT_COST_FROM = 82;
function hintCost(idx = state.idx) {
  const n = isCustom(idx) ? dayIndex() + 1 : dayNumber(idx);
  return n >= HINT_COST_FROM ? 12 : 8;
}
let S = 72, GAP = 3;

const board = document.getElementById('board');
const zone = document.getElementById('zone');
const msg = document.getElementById('msg');

// ---------------------------------------------------------------- helpers
const cols = () => state.mode === 'free' ? 6 : 4;
const innerOff = () => state.mode === 'free' ? 1 : 0;
const key = (r, c) => r * 8 + c;

function occupancy() {
  const map = new Map();
  state.pieces.forEach((p, pi) =>
    p.cells.forEach(([r, c], ci) => map.set(key(r, c), { pi, ci })));
  return map;
}

function normShape(cells) {
  const r0 = Math.min(...cells.map(c => c[0]));
  const c0 = Math.min(...cells.map(c => c[1]));
  return cells.map(([r, c]) => [r - r0, c - c0])
              .sort((a, b) => a[0] - b[0] || a[1] - b[1])
              .map(c => c.join(',')).join(';');
}

function setMsg(text, tone) {
  msg.textContent = text;
  msg.className = tone || '';
}

// ------------------------------------------------------- the move engine
// Plans a translation of piece `pi` so its `anchor` cell lands on (tr,tc).
// Displaced pieces are gently nudged to their nearest open, shape-preserving
// spot. A congruent piece sitting exactly on the target is a clean swap.
// Returns {ok:true, moves:{pi:[cells]}, kind, apply} or {ok:false, reason, blockers}.
function planMove(pi, anchor, tr, tc, mode) {
  const P = state.pieces[pi];
  const [ar, ac] = P.cells[anchor];
  const dr = tr - ar, dc = tc - ac;
  if (dr === 0 && dc === 0) return { ok: false, reason: null };

  const n = mode === 'free' ? 6 : 4;
  const nc = P.cells.map(([r, c]) => [r + dr, c + dc]);
  if (nc.some(([r, c]) => r < 0 || c < 0 || r >= n || c >= n))
    return { ok: false, blockers: [], reason: 'That would leave the board.' };

  const occ = occupancy();
  const newSet = new Set(nc.map(([r, c]) => key(r, c)));
  const displaced = new Set();
  nc.forEach(([r, c]) => {
    const hit = occ.get(key(r, c));
    if (hit && hit.pi !== pi) displaced.add(hit.pi);
  });

  const moves = { [pi]: nc };
  if (displaced.size === 0)
    return { ok: true, moves, kind: 'move', apply: applier(moves) };

  // clean congruent swap: one displaced piece sitting exactly on the target
  if (displaced.size === 1) {
    const qi = [...displaced][0], Q = state.pieces[qi];
    const exact = Q.cells.length === nc.length &&
                  Q.cells.every(([r, c]) => newSet.has(key(r, c)));
    if (exact) {
      const qNew = Q.cells.map(([r, c]) => [r - dr, c - dc]);
      if (qNew.every(([r, c]) => r >= 0 && c >= 0 && r < n && c < n)) {
        moves[qi] = qNew;
        return { ok: true, moves, kind: 'swap', apply: applier(moves) };
      }
    }
  }

  // nudge: relocate displaced pieces, preferring the cells the mover vacated
  // (so the whole thing reads like a swap even when several tiles shift).
  const oldSet = new Set(P.cells.map(([r, c]) => key(r, c)));
  const hole = new Set([...oldSet].filter(k => !newSet.has(k)));   // cells P left behind

  const used = new Set();
  state.pieces.forEach((p, idx) => {
    if (idx === pi || displaced.has(idx)) return;
    p.cells.forEach(([r, c]) => used.add(key(r, c)));
  });
  nc.forEach(([r, c]) => used.add(key(r, c)));

  // harder (larger) pieces first
  const order = [...displaced].sort((a, b) =>
    state.pieces[b].cells.length - state.pieces[a].cells.length);
  for (const qi of order) {
    const spot = bestPlacement(state.pieces[qi], used, hole, n);
    if (!spot) return { ok: false, blockers: [...displaced],
                        reason: 'No room to shift that piece.' };
    spot.forEach(([r, c]) => { used.add(key(r, c)); hole.delete(key(r, c)); });
    moves[qi] = spot;
  }
  return { ok: true, moves, kind: 'nudge', apply: applier(moves) };
}

// Best shape-preserving translation of `piece` into free cells, preferring
// placements that fill the vacated `hole` (swap-like), then least movement.
function bestPlacement(piece, used, hole, n) {
  const base = piece.cells;
  const r0 = Math.min(...base.map(c => c[0])), c0 = Math.min(...base.map(c => c[1]));
  const h = Math.max(...base.map(c => c[0])) - r0;
  const w = Math.max(...base.map(c => c[1])) - c0;
  let best = null, bestFill = -1, bestDist = Infinity;
  for (let R = 0; R <= n - 1 - h; R++) {
    for (let C = 0; C <= n - 1 - w; C++) {
      const cells = base.map(([r, c]) => [r - r0 + R, c - c0 + C]);
      if (cells.some(([r, c]) => used.has(key(r, c)))) continue;
      const fill = cells.reduce((a, [r, c]) => a + (hole.has(key(r, c)) ? 1 : 0), 0);
      const dist = Math.abs(R - r0) + Math.abs(C - c0);
      // maximize overlap with the vacated hole, then minimize distance moved
      if (fill > bestFill || (fill === bestFill && dist < bestDist)) {
        bestFill = fill; bestDist = dist; best = cells;
      }
    }
  }
  return best;
}

function applier(moves) {
  return () => {
    for (const idx in moves) state.pieces[idx].cells = moves[idx].map(c => c.slice());
  };
}

// back-compat shim for scramble/tests
function tryMove(pi, anchor, tr, tc, mode) {
  return planMove(pi, anchor, tr, tc, mode);
}

// -------------------------------------------------------------- scramble
// rand: Math.random for a shuffle; a seeded one for a puzzle's starting position.
// clean: keep going until no row or column of the 4×4 spells a word (a straight
// 4-tile piece filling a line is let off: it spells its word wherever it goes)
function scramble(rand = Math.random, clean = false) {
  const P = PUZZLES[state.idx];
  state.pieces.forEach((p, i) => {
    p.cells = P.pieces[i].cells.map(c => c.slice());
  });
  // validity check in the 0-indexed frame the scramble works in (before the
  // free-board shift), so the "not already solved" guard actually fires
  const solvedAt0 = () => {
    const occ = occupancy();
    const g = [];
    for (let r = 0; r < 4; r++) {
      let row = '';
      for (let c = 0; c < 4; c++) {
        const h = occ.get(key(r, c));
        if (!h) return false;
        row += state.pieces[h.pi].letters[h.ci];
      }
      g.push(row);
    }
    for (let i = 0; i < 4; i++) {
      if (!WORDSET.has(g[i])) return false;
      if (!WORDSET.has(g[0][i] + g[1][i] + g[2][i] + g[3][i])) return false;
    }
    return true;
  };
  const wordAt0 = () => {
    const occ = occupancy();
    const word = cells => {
      const hs = cells.map(([r, c]) => occ.get(key(r, c)));
      if (hs.some(h => !h) || hs.every(h => h.pi === hs[0].pi)) return false;
      return WORDSET.has(hs.map(h => state.pieces[h.pi].letters[h.ci]).join(''));
    };
    for (let i = 0; i < 4; i++) {
      if (word([0, 1, 2, 3].map(j => [i, j])) || word([0, 1, 2, 3].map(j => [j, i]))) return true;
    }
    return false;
  };
  let applied = 0, guard = 0;
  while ((applied < 45 || solvedAt0() || (clean && wordAt0())) && guard < 6000) {
    guard++;
    const pi = Math.floor(rand() * state.pieces.length);
    const anchor = Math.floor(rand() * state.pieces[pi].cells.length);
    const tr = Math.floor(rand() * 4), tc = Math.floor(rand() * 4);
    const res = tryMove(pi, anchor, tr, tc, 'strict');
    if (res.ok) { res.apply(); applied++; }
  }
  if (state.mode === 'free') shiftAll(1);
  state.revealed = false;
}

function shiftAll(d) {
  state.pieces.forEach(p => { p.cells = p.cells.map(([r, c]) => [r + d, c + d]); });
}

// ------------------------------------------------------------ validation
function currentGrid() {
  // returns 4x4 letter grid (from inner zone in free mode) or null if incomplete
  const off = innerOff();
  const occ = occupancy();
  const g = [];
  for (let r = 0; r < 4; r++) {
    let row = '';
    for (let c = 0; c < 4; c++) {
      const hit = occ.get(key(r + off, c + off));
      if (!hit) return null;
      row += state.pieces[hit.pi].letters[hit.ci];
    }
    g.push(row);
  }
  return g;
}

function gridIsValidCrossword() {
  const g = currentGrid();
  if (!g) return false;
  for (let i = 0; i < 4; i++) {
    if (!WORDSET.has(g[i])) return false;
    const col = g[0][i] + g[1][i] + g[2][i] + g[3][i];
    if (!WORDSET.has(col)) return false;
  }
  return true;
}

// ------------------------------------------------------------- rendering
function metrics() {
  const avail = Math.min(560, document.getElementById('boardWrap').clientWidth);
  if (avail < 8 * cols()) return;          // not laid out yet (0px wide); a resize will redo this
  S = Math.min(S_MAX, HOOKS.maxS, Math.floor((avail - 8) / cols()));
  GAP = Math.max(2, Math.round(S * 0.045));
  const size = S * cols();
  board.style.width = size + 'px';
  board.style.height = size + 'px';
  // the board's width, so the header, message and (on wide screens) the word bank
  // line up with it rather than with the page
  document.documentElement.style.setProperty('--board-w', size + 'px');
  board.style.backgroundImage = 'none';        // outer scratch area is plain
  // grid lines live only in the inner 4×4 target zone
  zone.style.left = S + 'px'; zone.style.top = S + 'px';
  zone.style.width = (S * 4) + 'px'; zone.style.height = (S * 4) + 'px';
  zone.style.backgroundImage =
    'linear-gradient(rgba(90,110,130,.16) 1px, transparent 1px),' +
    'linear-gradient(90deg, rgba(90,110,130,.16) 1px, transparent 1px)';
  zone.style.backgroundSize = S + 'px ' + S + 'px';
  // nest the zone's corner concentrically inside the corner tiles (inset by GAP)
  zone.style.borderRadius = (Math.round(S * 0.17) + GAP) + 'px';
  board.classList.add('free');
  state.pieces.forEach(styleTiles);
}

function buildTiles() {
  board.querySelectorAll('.tile').forEach(t => t.remove());
  state.pieces.forEach((p, pi) => {
    p.tiles = p.cells.map((cell, ci) => {
      const t = document.createElement('div');
      t.className = 'tile';
      t.dataset.pi = pi; t.dataset.ci = ci;
      t.setAttribute('role', 'button');
      t.tabIndex = 0;
      const span = document.createElement('span');
      span.className = 'letter';
      span.textContent = p.letters[ci];
      t.appendChild(span);
      board.appendChild(t);
      return t;
    });
    styleTiles(p);
  });
  positionTiles();
}

// Static chrome per tile: fused-neighbor bridging, corner radii, seams, edges.
function styleTiles(p) {
  if (!p.tiles) return;
  const rel = normShape2(p.cells);        // relative shape cells as [r,c]
  const has = (r, c) => rel.some(([rr, cc]) => rr === r && cc === c);
  const pi = state.pieces.indexOf(p);
  p.cells.forEach((cell, ci) => {
    const [R, C] = rel[ci];
    const t = p.tiles[ci];
    const up = has(R - 1, C), dn = has(R + 1, C), lf = has(R, C - 1), rt = has(R, C + 1);
    let w = S - 2 * GAP, h = S - 2 * GAP;
    if (rt) w += 2 * GAP;
    if (dn) h += 2 * GAP;
    t.style.width = w + 'px'; t.style.height = h + 'px';
    // Bridging both right and down also fills the little gap square diagonally
    // below-right. That's only right inside a 2×2 block; otherwise (a T or L's
    // inner corner) it pokes out as a bump, so clip it off.
    const g = 2 * GAP;
    t.style.clipPath = (rt && dn && !has(R + 1, C + 1))
      ? `polygon(0 0, 100% 0, 100% calc(100% - ${g}px), calc(100% - ${g}px) calc(100% - ${g}px),` +
        ` calc(100% - ${g}px) 100%, 0 100%)`
      : '';
    const rad = Math.round(S * 0.17);
    t.style.borderRadius = [
      (!up && !lf) ? rad : 0, (!up && !rt) ? rad : 0,
      (!dn && !rt) ? rad : 0, (!dn && !lf) ? rad : 0,
    ].map(v => v + 'px').join(' ');
    t.style.background = p.paint || (p.cells.length > 1 ? p.color : 'var(--tile)');
    // a fused tile is stretched toward its neighbor; re-center the glyph over
    // the true cell center with a compensating margin (leaves seams untouched)
    const letter = t.querySelector('.letter');
    letter.style.fontSize = Math.round(S * 0.42) + 'px';
    letter.style.marginRight = rt ? (2 * GAP) + 'px' : '0';
    letter.style.marginBottom = dn ? (2 * GAP) + 'px' : '0';
    t.dataset.edges = [!up, !rt, !dn, !lf].map(v => v ? 1 : 0).join('');
    chrome(t, false);
    // anchor-highlight geometry: a true square centered on the cell center,
    // which sits at (S/2 - GAP) from the tile origin on both axes regardless
    // of how the tile is stretched to fuse with neighbors.
    const sq = Math.round((S - 2 * GAP) * 0.82);
    t.style.setProperty('--sq', sq + 'px');
    t.style.setProperty('--sqoff', ((S / 2 - GAP) - sq / 2) + 'px');
    // seams between fused cells, centered exactly on the shared boundary
    t.querySelectorAll('.seam').forEach(s => s.remove());
    const bnd = (S - GAP - 0.75);           // boundary offset from tile origin, minus half seam
    if (rt) { const s = document.createElement('i'); s.className = 'seam';
      s.style.cssText = `top:16%;bottom:16%;width:1.5px;left:${bnd}px`; t.appendChild(s); }
    if (dn) { const s = document.createElement('i'); s.className = 'seam';
      s.style.cssText = `left:16%;right:16%;height:1.5px;top:${bnd}px`; t.appendChild(s); }
  });
}

function normShape2(cells) {
  const r0 = Math.min(...cells.map(c => c[0]));
  const c0 = Math.min(...cells.map(c => c[1]));
  return cells.map(([r, c]) => [r - r0, c - c0]);
}

// edge-only borders via inset shadows (so fused pieces read as one silhouette)
function chrome(t, selected) {
  const [up, rt, dn, lf] = t.dataset.edges.split('').map(Number);
  const w = selected ? 2 : 1.25;
  const col = selected
    ? 'color-mix(in srgb, var(--ink) 45%, transparent)'
    : 'var(--tile-line)';
  const sh = [];
  if (up) sh.push(`inset 0 ${w}px 0 ${col}`);
  if (dn) sh.push(`inset 0 -${w}px 0 ${col}`);
  if (lf) sh.push(`inset ${w}px 0 0 ${col}`);
  if (rt) sh.push(`inset -${w}px 0 0 ${col}`);
  t.style.boxShadow = sh.join(',');
}

function positionTiles() {
  state.pieces.forEach(p => {
    p.cells.forEach(([r, c], ci) => {
      p.tiles[ci].style.transform =
        `translate(${c * S + GAP}px, ${r * S + GAP}px)`;
    });
  });
  if (ARRANGE) postArrange();
}
function postArrange() {
  if (window.parent === window) return;
  window.parent.postMessage({ type: 'danagram-arrange', touched: arrangeTouched,
    // each piece's first cell, as a square (0–35) of the 6×6 board
    start: state.pieces.map(p => p.cells[0][0] * 6 + p.cells[0][1]),
    // the content's height (the document itself stretches to fill the frame)
    height: Math.ceil(document.querySelector('.actions').getBoundingClientRect().bottom + window.scrollY + 8) }, '*');
}

function setSelected(sel) {
  state.pieces.forEach((p, pi) => p.tiles && p.tiles.forEach((t, ci) => {
    const on = sel && sel.pi === pi;
    t.classList.toggle('sel', !!on);
    // flag the anchor cell (the one that lands on your tap), including singles
    t.classList.toggle('anchorsel', !!on && sel.anchor === ci);
    chrome(t, !!on);
  }));
  state.sel = sel;
}

// --------------------------------------------------------- undo / redo
function snapshot() {
  return state.pieces.map(p => p.cells.map(c => c.slice()));
}
function restore(snap) {
  state.pieces.forEach((p, i) => { p.cells = snap[i].map(c => c.slice()); });
}
function commit(moves, scoreDelay) {   // push history, apply a planned move
  if (ARRANGE) arrangeTouched = true;            // a real move: this is the creator's start now
  timerOnMove();
  state.undo.push(snapshot());
  if (state.undo.length > 100) state.undo.shift();
  state.redo.length = 0;
  for (const idx in moves) state.pieces[idx].cells = moves[idx].map(c => c.slice());
  positionTiles();
  updateUndoButtons();
  clearBadges(); clearScribbles();
  scheduleScore(scoreDelay);
  saveProgress();
}
function clearHistory() { state.undo.length = 0; state.redo.length = 0; updateUndoButtons(); }
function updateUndoButtons() {
  document.getElementById('undoBtn').disabled = state.undo.length === 0;
  document.getElementById('redoBtn').disabled = state.redo.length === 0;
}
function doUndo() {
  if (!state.undo.length || state.busy) return false;
  timerOnMove();
  state.redo.push(snapshot());
  restore(state.undo.pop());
  setSelected(null); clearGhost(); clearBadges(); clearScribbles(); positionTiles(); updateUndoButtons();
  setMsg('');
  scheduleScore();
  saveProgress();
  told('undo');
  return true;
}
function doRedo() {
  if (!state.redo.length || state.busy) return false;
  timerOnMove();
  state.undo.push(snapshot());
  restore(state.redo.pop());
  setSelected(null); clearGhost(); clearBadges(); clearScribbles(); positionTiles(); updateUndoButtons();
  setMsg('');
  scheduleScore();
  saveProgress();
  told('redo');
  return true;
}
document.getElementById('undoBtn').addEventListener('click', doUndo);
document.getElementById('redoBtn').addEventListener('click', doRedo);
window.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    e.shiftKey ? doRedo() : doUndo();
  }
});

// ------------------------------------------------------------- ghost layer
let ghostPool = [];
function clearGhost() { ghostPool.forEach(g => g.style.opacity = '0'); }

// ✓/✗ verdict badges, shown just past the end of each checked word. Shape-based
// so they read clearly for everyone, including reduced-motion & colorblind players.
let badgePool = [];
function clearBadges() { badgePool.forEach(b => { b.style.opacity = '0'; }); }

// hand-drawn scribble struck through a word that's valid but not in the puzzle
let scribblePool = [];
function clearScribbles() { scribblePool.forEach(s => s.remove()); scribblePool = []; }
function scribblePath(x0, y0, x1, y1) {
  const horiz = Math.abs(x1 - x0) > Math.abs(y1 - y0);
  const segs = 6;
  let d = `M ${x0.toFixed(1)} ${y0.toFixed(1)}`;
  for (let k = 1; k <= segs; k++) {
    const t = k / segs, pt = (k - 0.5) / segs;
    const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
    const mx = x0 + (x1 - x0) * pt, my = y0 + (y1 - y0) * pt;
    const w = (k % 2 ? -1 : 1) * (S * 0.055);
    d += ` Q ${(horiz ? mx : mx + w).toFixed(1)} ${(horiz ? my + w : my).toFixed(1)} ` +
         `${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d;
}
function showScribble(i, off) {
  const NS = 'http://www.w3.org/2000/svg';
  const size = S * cols();
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'scribble');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.style.width = size + 'px'; svg.style.height = size + 'px';
  svg.dataset.line = i;                         // which row or column it marks
  let x0, y0, x1, y1;
  if (i < 4) {                                   // row
    y0 = y1 = (i + off) * S + S / 2;
    x0 = off * S + GAP * 2; x1 = (off + 4) * S - GAP * 2;
  } else {                                       // column
    x0 = x1 = ((i - 4) + off) * S + S / 2;
    y0 = off * S + GAP * 2; y1 = (off + 4) * S - GAP * 2;
  }
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('class', 'scribble-path');
  path.setAttribute('d', scribblePath(x0, y0, x1, y1));
  svg.appendChild(path);
  board.appendChild(svg);
  scribblePool.push(svg);
  drawStroke(path, 420);
}

// a loose, hand-drawn ellipse lassoing a word that IS in the puzzle.
// Smooth cubic segments from real ellipse tangents; the "hand-drawn" quality comes
// from a slight tilt, a low-frequency radius drift, and a small overshoot — not jitter.
function sketchEllipsePath(cx, cy, rx, ry) {
  const tilt = -0.045;                      // a few degrees off-axis
  const start = -0.5, sweep = Math.PI * 2 + 0.42;
  const segs = 8, dt = sweep / segs;
  const drift = t => 1 + Math.sin(t * 0.85 + 0.7) * 0.022;   // gentle, not lumpy
  const rot = (x, y) => [cx + x * Math.cos(tilt) - y * Math.sin(tilt),
                         cy + x * Math.sin(tilt) + y * Math.cos(tilt)];
  const pt = t => rot(Math.cos(t) * rx * drift(t), Math.sin(t) * ry * drift(t));
  const tan = t => {
    const a = drift(t);
    const dx = -Math.sin(t) * rx * a, dy = Math.cos(t) * ry * a;
    return [dx * Math.cos(tilt) - dy * Math.sin(tilt),
            dx * Math.sin(tilt) + dy * Math.cos(tilt)];
  };
  const p0 = pt(start);
  let d = `M ${p0[0].toFixed(1)} ${p0[1].toFixed(1)}`;
  for (let k = 1; k <= segs; k++) {
    const t0 = start + (k - 1) * dt, t1 = start + k * dt;
    const [x0, y0] = pt(t0), [x1, y1] = pt(t1);
    const [dx0, dy0] = tan(t0), [dx1, dy1] = tan(t1);
    const c = dt / 3;
    d += ` C ${(x0 + dx0 * c).toFixed(1)} ${(y0 + dy0 * c).toFixed(1)},` +
         ` ${(x1 - dx1 * c).toFixed(1)} ${(y1 - dy1 * c).toFixed(1)},` +
         ` ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }
  return d;
}
function showCircle(i, off) {
  const NS = 'http://www.w3.org/2000/svg';
  const size = S * cols();
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'scribble');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.style.width = size + 'px'; svg.style.height = size + 'px';
  svg.dataset.line = i;                         // which row or column it marks
  let cx, cy, rx, ry;
  if (i < 4) {                                   // row
    cx = (off + 2) * S; cy = (i + off) * S + S / 2;
    rx = 2 * S - GAP * 1.5; ry = S / 2 - GAP * 1.2;
  } else {                                       // column
    cx = ((i - 4) + off) * S + S / 2; cy = (off + 2) * S;
    rx = S / 2 - GAP * 1.2; ry = 2 * S - GAP * 1.5;
  }
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('class', 'scribble-path circle-path');
  path.setAttribute('d', sketchEllipsePath(cx, cy, rx, ry));
  svg.appendChild(path);
  board.appendChild(svg);
  scribblePool.push(svg);
  drawStroke(path, 560);
}

// shared: animate a path drawing itself
function drawStroke(path, ms) {
  const len = path.getTotalLength ? path.getTotalLength() : 400;
  path.style.strokeDasharray = len;
  path.style.strokeDashoffset = len;
  if (path.animate) path.animate(
    [{ strokeDashoffset: len }, { strokeDashoffset: 0 }],
    { duration: ms, easing: 'ease-out', fill: 'forwards' });
  else path.style.strokeDashoffset = 0;
}

function showBadge(i, kind, off, unique) {
  let b = badgePool[i];
  if (!b) { b = document.createElement('div'); board.appendChild(b); badgePool[i] = b; }
  const size = Math.round(S * 0.5);
  const r = i < 4 ? i + off : off + 4;          // rows → right margin; cols → bottom margin
  const c = i < 4 ? off + 4 : (i - 4) + off;
  b.className = 'verdict-badge ' + kind + (unique ? ' unique' : '');
  b.textContent = kind === 'star' ? '★' : (kind === 'good' ? '✓' : '✗');
  b.style.width = size + 'px'; b.style.height = size + 'px';
  b.style.fontSize = Math.round(size * 0.6) + 'px';
  b.style.left = (c * S + (S - size) / 2) + 'px';
  b.style.top = (r * S + (S - size) / 2) + 'px';
  b.style.opacity = '1';
  if (b.animate) {
    const reduce = window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) b.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
    else b.animate([
      { opacity: 0, transform: 'scale(.4)' },
      { opacity: 1, transform: 'scale(1.15)', offset: 0.7 },
      { opacity: 1, transform: 'scale(1)' },
    ], { duration: 320, easing: 'ease-out' });
  }
}
function drawGhost(moves, movedPi, ok) {
  const PAL = {
    ok:    { fill: 'color-mix(in srgb, var(--accent) 17%, transparent)',    edge: 'color-mix(in srgb, var(--accent) 68%, transparent)' },
    nudge: { fill: 'color-mix(in srgb, var(--ink-soft) 15%, transparent)',  edge: 'color-mix(in srgb, var(--ink-soft) 52%, transparent)' },
    bad:   { fill: 'color-mix(in srgb, var(--bad) 16%, transparent)',       edge: 'color-mix(in srgb, var(--bad) 68%, transparent)' },
  };
  let gi = 0;
  const paint = (cells, kind) => {
    const set = new Set(cells.map(([r, c]) => r + ',' + c));
    const has = (r, c) => set.has(r + ',' + c);
    const { fill, edge } = PAL[kind];
    const rad = Math.round(S * 0.17);
    cells.forEach(([r, c]) => {
      let g = ghostPool[gi];
      if (!g) { g = document.createElement('div'); board.appendChild(g); ghostPool.push(g); }
      g.className = 'move-ghost';
      const up = has(r - 1, c), dn = has(r + 1, c), lf = has(r, c - 1), rt = has(r, c + 1);
      // full-cell size so adjacent cells touch → contiguous silhouette
      g.style.width = S + 'px'; g.style.height = S + 'px';
      g.style.transform = `translate(${c * S}px, ${r * S}px)`;
      g.style.background = fill;
      g.style.borderRadius = [
        (!up && !lf) ? rad : 0, (!up && !rt) ? rad : 0,
        (!dn && !rt) ? rad : 0, (!dn && !lf) ? rad : 0,
      ].map(v => v + 'px').join(' ');
      // draw a 2px border only on outer edges (interior seams stay open)
      const w = 2, sh = [];
      if (!up) sh.push(`inset 0 ${w}px 0 ${edge}`);
      if (!dn) sh.push(`inset 0 -${w}px 0 ${edge}`);
      if (!lf) sh.push(`inset ${w}px 0 0 ${edge}`);
      if (!rt) sh.push(`inset -${w}px 0 0 ${edge}`);
      g.style.boxShadow = sh.join(',');
      g.style.opacity = '1';
      gi++;
    });
  };
  if (ok) {
    for (const idx in moves) paint(moves[idx], +idx === movedPi ? 'ok' : 'nudge');
  } else {
    paint(moves[movedPi] || [], 'bad');
  }
  for (; gi < ghostPool.length; gi++) ghostPool[gi].style.opacity = '0';
}

// ------------------------------------------------------------ interaction
// Shared: convert a client point to a board cell (may be outside the grid).
function pointToCell(clientX, clientY) {
  const rect = board.getBoundingClientRect();
  return [Math.floor((clientY - rect.top) / S), Math.floor((clientX - rect.left) / S)];
}

// preview a move for the currently-selected/dragged piece landing at (tr,tc)
function preview(pi, anchor, tr, tc) {
  const res = planMove(pi, anchor, tr, tc, state.mode);
  if (res.reason === null && !res.ok) { clearGhost(); return; }  // no-op (same spot)
  drawGhost(res.moves || {}, pi, res.ok);
}

const DRAG_THRESHOLD = 4;
const SWIPE_MIN = 30;            // px: a press on empty space that travels this far is a swipe

board.addEventListener('pointerdown', e => {
  stopIntroHops();
  if (state.busy) return;
  e.preventDefault();
  board.setPointerCapture(e.pointerId);
  const [r, c] = pointToCell(e.clientX, e.clientY);
  const inside = r >= 0 && c >= 0 && r < cols() && c < cols();
  const hit = inside ? occupancy().get(key(r, c)) : null;
  // remember the gesture; DON'T change selection yet (a tap may be a move)
  state.drag = {
    pi: hit ? hit.pi : null,
    anchor: hit ? hit.ci : null,
    downR: r, downC: c,
    startX: e.clientX, startY: e.clientY,
    moved: false, dragging: false,
  };
});

board.addEventListener('pointermove', e => {
  const d = state.drag;
  if (!d) {                                   // hover preview when something's selected
    if (state.sel && !state.busy) {
      const [r, c] = pointToCell(e.clientX, e.clientY);
      if (r >= 0 && c >= 0 && r < cols() && c < cols())
        preview(state.sel.pi, state.sel.anchor, r, c);
      else clearGhost();
    }
    return;
  }
  if (d.pi === null) return;                   // press began on empty space: no drag
  const dx = e.clientX - d.startX, dy = e.clientY - d.startY;
  if (!d.dragging && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
  if (!d.dragging) {                            // drag begins → now select the grabbed piece
    d.dragging = true;
    setSelected({ pi: d.pi, anchor: d.anchor });
    board.classList.add('dragging');
  }
  const P = state.pieces[d.pi];
  P.tiles.forEach((tile, ci) => {
    const [r, c] = P.cells[ci];
    tile.classList.add('dragging');
    tile.style.transform = `translate(${c * S + GAP + dx}px, ${r * S + GAP + dy}px)`;
  });
  const [ar, ac] = P.cells[d.anchor];
  const tr = Math.floor((ar * S + S / 2 + dy) / S);
  const tc = Math.floor((ac * S + S / 2 + dx) / S);
  preview(d.pi, d.anchor, tr, tc);
});

function endDrag(e) {
  const d = state.drag;
  if (!d) return;
  state.drag = null;
  try { board.releasePointerCapture(e.pointerId); } catch (err) {}

  if (d.dragging) {                             // a real drag → commit or snap back
    board.classList.remove('dragging');
    const P = state.pieces[d.pi];
    P.tiles.forEach(t => t.classList.remove('dragging'));
    const dx = e.clientX - d.startX, dy = e.clientY - d.startY;
    const [ar, ac] = P.cells[d.anchor];
    const tr = Math.floor((ar * S + S / 2 + dy) / S);
    const tc = Math.floor((ac * S + S / 2 + dx) / S);
    clearGhost();
    const res = planMove(d.pi, d.anchor, tr, tc, state.mode);
    if (res.ok) { commit(res.moves); setSelected(null); setMsg(''); told('move'); }
    else { positionTiles(); if (res.reason) setMsg(res.reason, 'bad'); setSelected(null); }
    return;
  }
  if (d.pi === null) {                           // swipe on empty space → shift that way
    const dx = e.clientX - d.startX, dy = e.clientY - d.startY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) >= SWIPE_MIN) {
      resetTap();
      if (Math.abs(dx) > Math.abs(dy)) doShiftAll(0, Math.sign(dx));
      else doShiftAll(Math.sign(dy), 0);
      return;
    }
  }
  tapAt(d.downR, d.downC);                       // it was a tap
}
board.addEventListener('pointerup', endDrag);
board.addEventListener('pointercancel', e => {
  if (!state.drag) return;
  if (state.drag.dragging) { positionTiles(); setSelected(null); clearGhost(); board.classList.remove('dragging'); }
  state.drag = null;
  try { board.releasePointerCapture(e.pointerId); } catch (err) {}
});

board.addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const t = e.target.closest('.tile');
  if (!t) return;
  e.preventDefault();
  const [r, c] = state.pieces[+t.dataset.pi].cells[+t.dataset.ci];
  tapAt(r, c);
});

// One tap resolves against the current selection:
//  • no selection  → select the piece under the tap
//  • tapping the selected piece again → deselect
//  • otherwise      → move the selected piece so its anchor lands on this cell
//                     (works for empty cells and for swapping onto another piece)
function resetTap() {
  if (state.tap.timer) { clearTimeout(state.tap.timer); state.tap.timer = null; }
  state.tap.count = 0;
}
// Double-tap empty space → undo, triple-tap → redo. Only fires on empty cells
// with nothing selected, so it never interferes with selecting or moving pieces.
function registerEmptyTap() {
  state.tap.count++;
  if (state.tap.timer) clearTimeout(state.tap.timer);
  const n = state.tap.count;
  state.tap.timer = setTimeout(() => {
    state.tap.timer = null; state.tap.count = 0;
    if (n === 2) { if (doUndo()) told('tap-undo'); setMsg('Undo', ''); }
    else if (n >= 3) { if (doRedo()) told('tap-redo'); setMsg('Redo', ''); }
  }, 300);
}

function tapAt(r, c) {
  const hit = occupancy().get(key(r, c));

  if (state.sel) {
    resetTap();
    if (hit && hit.pi === state.sel.pi) {       // tapped selected piece → toggle off
      setSelected(null); clearGhost(); setMsg('');
      return;
    }
    const res = planMove(state.sel.pi, state.sel.anchor, r, c, state.mode);
    clearGhost();
    if (res.ok) { commit(res.moves); setSelected(null); setMsg(''); told('move'); }
    else { if (res.reason) setMsg(res.reason, 'bad'); setSelected(null); }
    return;
  }

  if (hit) {
    resetTap();
    setSelected({ pi: hit.pi, anchor: hit.ci });
    setMsg(state.pieces[hit.pi].cells.length > 1
      ? 'Piece selected — drag it, or tap where it should go.'
      : 'Tile selected — drag it, or tap where it should go.');
    return;
  }

  registerEmptyTap();                            // empty space, nothing selected
}

// ------------------------------------------------------------ Super Check
// Forming new valid words charges a meter. Spending it sorts the words currently
// on the board into "appears in a solution" / "doesn't" — judged against every
// solution, so a confirmed word is never contradicted by a later win.
function boardWords() {
  const g = currentGrid();
  if (!g) return [];
  const out = [];
  for (let i = 0; i < 4; i++) out.push(g[i]);
  for (let i = 0; i < 4; i++) out.push(g[0][i] + g[1][i] + g[2][i] + g[3][i]);
  return out;
}
function meterValue() { return state.hints[state.idx].charge; }
function isSolved(idx = state.idx) { return state.found[idx].size > 0; }

function bumpMeter(points, idx = state.idx) {
  const h = state.hints[idx];
  const before = h.charge;
  h.charge += points;
  updateSuper();
  saveProgress(idx);
  // just earned a Grid Check on the puzzle being played → show it off
  if (idx === state.idx && !isSolved(idx) &&
      Math.floor(h.charge / hintCost(idx)) > Math.floor(before / hintCost(idx)))
    celebrateCharge(before < hintCost(idx) ? (before % hintCost(idx)) / hintCost(idx) : 1);
}

// A Grid Check was just earned: peek the drawer up to the button, let it fill the
// last stretch of blue, then give it a small pop so players know it's there.
function celebrateCharge(fromFrac) {
  const d = document.getElementById('drawer');
  const btn = document.getElementById('bankCheckBtn');
  peekDrawer(2400);
  btn.classList.add('no-anim');
  btn.style.setProperty('--fill', (fromFrac * 100).toFixed(0) + '%');
  void btn.offsetWidth;
  btn.classList.remove('no-anim');
  setTimeout(() => {
    btn.style.setProperty('--fill', '100%');
    if (!btn.animate) return;
    btn.animate([{ transform: 'scale(1)', boxShadow: '0 0 0 0 rgba(0,0,0,0)' },
                 { transform: 'scale(1.09)', offset: 0.45,
                   boxShadow: '0 0 0 6px color-mix(in srgb, var(--charge) 35%, transparent)' },
                 { transform: 'scale(1)', boxShadow: '0 0 0 0 rgba(0,0,0,0)' }],
                { duration: 520, delay: 380, easing: 'cubic-bezier(.3,1.5,.5,1)' });
  }, 320);
}

function pulseSuper() {
  const btn = document.getElementById('bankCheckBtn');
  if (btn && btn.animate) btn.animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }],
    { duration: 300, easing: 'cubic-bezier(.3,1.7,.5,1)' });
}

// a dot flies from where it was earned to the edge of the Grid Check's blue (1 per point)
function flyDot(fromEl, delay) {
  if (!fromEl) return;
  const idx = state.idx;             // the point belongs to this puzzle even if you switch mid-flight
  const bank = state.hints[idx];     // (unless its progress starts over meanwhile: the tutorial's steps)
  setTimeout(() => {
    // the button until it's full, then the line charging the next one
    const line = document.getElementById('nextCharge');
    const toLine = line.classList.contains('show');
    const target = toLine ? line : document.getElementById('bankCheckBtn');
    const f = fromEl.getBoundingClientRect(), t = target.getBoundingClientRect();
    const fill = toLine ? parseFloat(document.getElementById('nextChargeFill').style.width) || 0
                        : parseFloat(target.style.getPropertyValue('--fill')) || 0;
    const cx = f.left + f.width / 2, cy = f.top + f.height / 2;
    const tx = t.left + t.width * Math.min(0.92, Math.max(0.08, fill / 100));
    // the button may still be rising with a peek: aim for where it will settle
    const panelTop = document.getElementById('drawerPanel').getBoundingClientRect().top;
    const ty = t.top + t.height / 2 + (document.getElementById('drawer').classList.contains('peek')
      ? innerHeight - peekHeight() - panelTop : 0);
    const el = document.createElement('div');
    el.className = 'fly-dot';
    // start at the size of the badge it came from, then shrink as it travels
    const startSize = Math.max(20, f.width || 24);
    el.style.width = startSize + 'px'; el.style.height = startSize + 'px';
    el.style.left = cx + 'px'; el.style.top = cy + 'px';
    document.body.appendChild(el);
    const dx = tx - cx, dy = ty - cy;
    const endScale = 12 / startSize;
    const done = () => { el.remove(); if (state.hints[idx] === bank) { bumpMeter(1, idx); pulseSuper(); } };
    if (!el.animate) return done();
    const a = el.animate([
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
      { transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% + ${dy * 0.5}px - 30px)) scale(${((1 + endScale) / 2).toFixed(3)})`,
        opacity: 1, offset: 0.55 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(${endScale.toFixed(3)})`,
        opacity: 0.95 },
    ], { duration: 780, easing: 'cubic-bezier(.32,0,.36,1)' });
    a.onfinish = done; a.oncancel = done;
  }, delay);
}

// Charging happens the moment any board change lands (a move, Shuffle, Scatter,
// undo, redo), not on Check. +1 for each valid word on a row or column of the
// target 4×4 never formed on this puzzle before, and +1 for each new crossing of
// two valid words. A word doesn't count if its end piece runs on past the edge
// of the 4×4 in the same line. A crossing is the two words plus the letter each one shares,
// so EXIT×AXIS at the X scores once, whichever way round it's laid. Words in the
// opening scramble aren't scored up front; they count on the first move if they
// survive it.
// How long a new arrangement has to stay put before it scores. Any move restarts
// the wait. Shuffle waits longer, so mashing it can't farm words you never saw.
const SCORE_DELAY = 300;           // deliberate moves (also lets the .18s tile slide finish)
const SHUFFLE_SCORE_DELAY = 1000;
const SCORE_TICK = 200;            // ms between each word / crossing as it scores

// a crossing tile's letter gives a little pop as it scores
function popLetter(el) {
  if (!el || !el.animate) return;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.animate(reduce ? [{ opacity: 1 }, { opacity: .35 }, { opacity: 1 }]
                    : [{ transform: 'scale(1)' }, { transform: 'scale(1.28)' }, { transform: 'scale(1)' }],
             { duration: 280, easing: 'ease-out' });
}
let scoreTimer = null;
function scheduleScore(delay = SCORE_DELAY) {
  clearTimeout(scoreTimer);
  scoreTimer = setTimeout(scoreBoard, delay);
}
function cancelScore() { clearTimeout(scoreTimer); scoreTimer = null; }

// a 24px stand-in at a board cell for flyDot to launch from
function cellSpot(r, c, off) {
  const b = board.getBoundingClientRect();
  const x = b.left + (c + off) * S + GAP + (S - GAP) / 2;
  const y = b.top + (r + off) * S + GAP + (S - GAP) / 2;
  return { getBoundingClientRect: () => ({ left: x - 12, top: y - 12, width: 24, height: 24 }) };
}

const lineCells = i => [0, 1, 2, 3].map(j => i < 4 ? [i, j] : [j, i - 4]);
// the 8 lines of the target 4×4; null where a line isn't filled or runs on
function targetLines() {
  const off = innerOff(), occ = occupancy();
  // A line is broken if the piece at either end carries on past the grid edge in
  // the same direction: SOLE whose E is fused to a Y below really reads SOLEY.
  // Pieces sticking out sideways, and loose tiles beyond the edge, don't matter.
  const runsOn = (end, beyond) => {
    const a = occ.get(key(end[0] + off, end[1] + off));
    const b = occ.get(key(beyond[0] + off, beyond[1] + off));
    return !!(a && b && a.pi === b.pi);
  };
  const words = [];
  for (let i = 0; i < 8; i++) {
    const cells = lineCells(i);
    let w = '';
    for (const [r, c] of cells) {
      const hit = occ.get(key(r + off, c + off));
      if (!hit) { w = null; break; }
      w += state.pieces[hit.pi].letters[hit.ci];
    }
    const [dr, dc] = i < 4 ? [0, 1] : [1, 0];
    const first = cells[0], last = cells[3];
    if (w && (runsOn(first, [first[0] - dr, first[1] - dc]) ||
              runsOn(last, [last[0] + dr, last[1] + dc]))) w = null;
    words.push(w);
  }
  return words;
}
let lastLines = [];                     // the lines as of the last score, to spot what just formed

function scoreBoard() {
  scoreTimer = null;
  if (NOSAVE || HOOKS.noScore) return;
  const before = lastLines;
  lastLines = targetLines();
  if (state.quietSolve) { state.quietSolve = false; return; }   // Show solution
  const h = state.hints[state.idx];
  const off = innerOff();
  const occ = occupancy();
  const words = lastLines;
  const valid = words.map(w => !!w && WORDSET.has(w));

  // each point is a beat: the new word nods (or the crossing tile pops) as its dot
  // flies off — one at a time, so you can watch the charge tick up
  const letterAt = (r, c) => {
    const hit = occ.get(key(r + off, c + off));
    return state.pieces[hit.pi].tiles[hit.ci].querySelector('.letter');
  };
  const sources = [], newWords = [], repeats = [];
  words.forEach((w, i) => {
    if (!valid[i]) return;
    const cells = lineCells(i);
    if (h.seen.indexOf(w) !== -1) {              // made before: it still nods if it just
      if (before[i] !== w) repeats.push(cells);  // formed here, but earns no dot
      return;
    }
    h.seen.push(w);
    newWords.push(w);
    // launch from the middle of the word
    const a = cellSpot(...cells[1], off).getBoundingClientRect();
    const b = cellSpot(...cells[2], off).getBoundingClientRect();
    sources.push({ spot: { getBoundingClientRect: () => ({
      left: (a.left + b.left) / 2, top: (a.top + b.top) / 2, width: 24, height: 24 }) },
      show: () => playVerdict(cells.map(([r, c]) => letterAt(r, c)), true) });
  });
  repeats.forEach((cells, k) => setTimeout(() =>
    playVerdict(cells.map(([r, c]) => letterAt(r, c)), true), k * SCORE_TICK));
  let newCrossings = 0;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (!valid[r] || !valid[4 + c]) continue;
      // row word crosses at its letter c, column word at its letter r
      const k = [words[r] + ':' + c, words[4 + c] + ':' + r].sort().join('|');
      if (h.crossings.indexOf(k) !== -1) continue;
      h.crossings.push(k);
      newCrossings++;
      const el = letterAt(r, c);
      sources.push({ spot: cellSpot(r, c, off), show: () => popLetter(el) });
    }
  }

  sources.forEach((s, k) => setTimeout(() => { s.show(); flyDot(s.spot, 0); }, k * SCORE_TICK));
  if (newWords.length || sources.length) saveProgress();
  if (newWords.length) {
    // new words go in the bank quietly (gray, unsorted); the drawer peeks so you see them land
    newWords.forEach(w => h.found.unshift(w));
    peekDrawer(Math.max(1600, sources.length * SCORE_TICK + 1500));   // until the dots are in
    renderWordLists(newWords[newWords.length - 1], true);
  }
  if (sources.length) {
    const parts = [];
    if (newWords.length) parts.push((newWords.length === 1 ? 'New word: ' : 'New words: ') +
                                    newWords.map(w => w.toUpperCase()).join(', '));
    if (newCrossings) parts.push(newCrossings === 1 ? 'new crossing'
                                                    : newCrossings + ' new crossings');
    setMsg(parts.join(' · ') + ` — +${sources.length} charge.`, '');
  }

  // solved: finish without needing Check, once the dots have landed
  if (valid.every(Boolean)) {
    timerStop(state.lastMoveMs);         // the time is when the last piece landed, not now
    const g = words.slice(0, 4);
    h.history.push({ mode: 'solve', marks: words.map(() => '✔️') });
    state.busy = true;
    setTimeout(() => { state.busy = false; updateSuper(); onWin(g); },
               sources.length ? (sources.length - 1) * SCORE_TICK + 780 + 200 : 250);
  }
}

// The drawer's whole top edge is one continuous line: flat, then it flares out
// (concave) into slanted sides that rise to a convex-cornered tab, then back down.
// Every blend is a cubic matched to its neighbours' tangents, so the corners and
// the slants flow into each other with no kinks.
function drawerTopPath(W, H) {
  const btn = document.getElementById('drawerTab');
  const tabW = Math.min(W - 60, Math.max(150, btn.offsetWidth || 190));
  const slant = 15;                 // sides splay outward toward the base
  const cx = W / 2;
  const tL = cx - tabW / 2, tR = cx + tabW / 2;      // tab top edge
  const bL = tL - slant, bR = tR + slant;           // tab base (wider)

  const len = Math.hypot(slant, H);
  const uL = [slant / len, -H / len];               // up the left slant
  const uR = [slant / len,  H / len];               // down the right slant
  const flat = [1, 0];
  const RC = 13, RV = 13, DS = 11;                  // concave / convex / along-slant blends

  const f = n => n.toFixed(1);
  const pt = p => `${f(p[0])} ${f(p[1])}`;
  // cubic from p0 leaving along t0, arriving at p1 along t1
  const blend = (p0, t0, p1, t1, k0, k1) =>
    ` C ${pt([p0[0] + t0[0] * k0, p0[1] + t0[1] * k0])},` +
    ` ${pt([p1[0] - t1[0] * k1, p1[1] - t1[1] * k1])}, ${pt(p1)}`;

  const A  = [bL - RC, H];                                   // leave the flat line
  const B  = [bL + uL[0] * DS, H + uL[1] * DS];              // land on the left slant
  const C  = [tL - uL[0] * DS, -uL[1] * DS];                 // leave the slant near the top
  const D  = [tL + RV, 0];                                   // land on the tab's top edge
  const D2 = [tR - RV, 0];                                   // leave the top edge
  const E  = [tR + uR[0] * DS, uR[1] * DS];                  // land on the right slant
  const F  = [bR - uR[0] * DS, H - uR[1] * DS];              // leave the right slant
  const G  = [bR + RC, H];                                   // rejoin the flat line

  let d = `M 0 ${f(H)} L ${pt(A)}`;
  d += blend(A, flat, B, uL, RC * 0.62, DS * 0.62);          // concave flare up
  d += ` L ${pt(C)}`;                                        // straight up the slant
  d += blend(C, uL, D, flat, DS * 0.62, RV * 0.62);          // convex top-left corner
  d += ` L ${pt(D2)}`;                                       // across the tab top
  d += blend(D2, flat, E, uR, RV * 0.62, DS * 0.62);         // convex top-right corner
  d += ` L ${pt(F)}`;                                        // straight down the slant
  d += blend(F, uR, G, flat, DS * 0.62, RC * 0.62);          // concave flare back down
  d += ` L ${f(W)} ${f(H)}`;
  return d;
}
function layoutDrawer() {
  const top = document.getElementById('drawerTop');
  if (!top || !top.clientWidth) return;
  const W = top.clientWidth, H = 42;
  const svg = document.getElementById('drawerTopSvg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const d = drawerTopPath(W, H);
  document.getElementById('drawerFillPath').setAttribute('d', d + ' Z');
  document.getElementById('drawerEdgePath').setAttribute('d', d);
}

// Word bank order, the player's pick (remembered): 'abc' = alphabetical (the
// default), 'recent' = newest made first. Applies to all three lists. (During a Grid Check the
// sorted lists run ticker-style instead: each word drops in at the top.)
const BANK_SORT_KEY = 'danagram_bank_sort';
const bankSort = () => store.get(BANK_SORT_KEY) === 'recent' ? 'recent' : 'abc';
// the switch itself: small text in the Found header line (or its own line when
// there's no Found list), the active one bold and underlined
function bankSortHtml() {
  const b = (k, label) => `<button data-sort="${k}" aria-pressed="${bankSort() === k}"` +
    `${bankSort() === k ? ' class="on"' : ''}>${label}</button>`;
  return `<span class="bank-sort" role="group" aria-label="Sort words">${b('abc', 'A–Z')}` +
    `<i aria-hidden="true">·</i>${b('recent', 'Recent')}</span>`;
}
document.getElementById('wordLists').addEventListener('click', e => {
  const b = e.target.closest('button[data-sort]');
  if (!b || b.dataset.sort === bankSort()) return;
  store.set(BANK_SORT_KEY, b.dataset.sort);
  renderWordLists();
});
function renderWordLists(justAdded, newestFirst) {
  const h = state.hints[state.idx];
  const el = document.getElementById('wordLists');
  const made = new Map(h.seen.map((w, i) => [w, i]));      // when each word was first made
  const when = w => made.has(w) ? made.get(w) : -1;
  const sorted = arr => bankSort() === 'abc' ? arr.slice().sort()
                                             : arr.slice().sort((a, b) => when(b) - when(a));
  const order = arr => newestFirst ? arr.slice().reverse() : sorted(arr);
  const mk = (cls, title, arr, id) => arr.length
    ? `<div class="wl ${cls}" ${id ? 'id="' + id + '"' : ''}><h4>${title}</h4><ul>` +
      order(arr).map(w => `<li${w === justAdded ? ' data-new="1"' : ''}>${w.toUpperCase()}</li>`).join('') +
      '</ul></div>'
    : '';
  const total = h.inList.length + h.outList.length;
  const found = h.found.length
    ? `<div class="wl found"><h4><span>Found <span class="wl-count">${h.found.length + total}</span></span>` +
      `${bankSortHtml()}</h4><ul>` +
      sorted(h.found).map(w => `<li${w === justAdded ? ' data-new="1"' : ''}>${w.toUpperCase()}</li>`).join('') +
      '</ul></div>'
    : '';
  el.innerHTML = total || h.found.length
    ? (found || `<div class="wl-sortline">${bankSortHtml()}</div>`) +
      mk('in', 'In the solution', h.inList, 'wlIn') + mk('out', 'Not in the solution', h.outList, 'wlOut')
    : '<p class="wl-empty">Find new words to charge up a Grid Check. Use it to see ' +
      'if any of the words on your board are in today’s solution, and if you’re on the right track.</p>';
  const fresh = el.querySelector('[data-new]');
  // while peeking, the window beneath the Grid Check scrolls to where the word landed
  if (fresh && document.getElementById('drawer').classList.contains('peek')) {
    const panel = document.getElementById('drawerPanel');
    const bar = document.querySelector('.bank-actions').getBoundingClientRect();
    const f = fresh.getBoundingClientRect();
    panel.scrollTop += f.top - bar.bottom - Math.max(2, peekHeight() - bar.height - f.height - 2);
  }
  if (fresh && fresh.animate) {
    if (fresh.closest('.found')) {
      // a word you just made: slips in quietly
      fresh.animate([{ transform: 'translateY(-8px)', opacity: 0 }, { transform: 'none', opacity: 1 }],
                    { duration: 450, easing: 'ease-out' });
    } else {
      // a word a grid check just sorted: drops in with a blue flash
      fresh.animate([
        { transform: 'translateY(-18px)', opacity: 0,
          backgroundColor: 'color-mix(in srgb, var(--charge) 30%, transparent)' },
        { transform: 'translateY(0)', opacity: 1,
          backgroundColor: 'color-mix(in srgb, var(--charge) 30%, transparent)', offset: 0.45 },
        { transform: 'translateY(0)', opacity: 1, backgroundColor: 'transparent' },
      ], { duration: 950, easing: 'cubic-bezier(.3,1.2,.5,1)' });
    }
  }

  // the drawer is always there; empty, it explains how to fill it
  document.getElementById('drawer').classList.toggle('has-words', total > 0);
  document.body.classList.add('has-drawer');
  // counts as marks: gray = every word found (checked or not), circled = in the
  // puzzle, struck = not in it. Zeros are left out.
  const ni = h.inList.length, no = h.outList.length, nf = h.found.length + ni + no;
  document.getElementById('drawerTabLabel').innerHTML = 'Word bank' + (nf + ni + no
    ? `<span class="tab-counts" aria-label="${nf} found, ${ni} in the solution, ${no} not">` +
      (nf ? `<span class="tc-found">${nf}</span>` : '') +
      (ni ? `<span class="tc-in">${ni}</span>` : '') +
      (no ? `<span class="tc-out">${no}</span>` : '') + '</span>'
    : '');
  layoutDrawer();
}
// ------------------------------------------ Check / grid check button states
// Button labels are split into letters so they can ripple while they work.
function splitLetters(el) {
  if (!el) return [];
  const t = el.textContent;
  el.textContent = '';
  [...t].forEach(ch => {
    const s = document.createElement('span');
    s.className = 'ltr';
    s.textContent = ch === ' ' ? ' ' : ch;     // inline-block would swallow a plain space
    el.appendChild(s);
  });
  return [...el.querySelectorAll('.ltr')];
}
const BANK_LTRS = splitLetters(document.getElementById('bankCheckLabel'));
const BANK_LTRS_OVER = splitLetters(document.getElementById('bankCheckLabelOver'));  // its white copy
const CHECK_LTRS = splitLetters(document.getElementById('checkLabel'));

let btnAnims = [];

// iOS Safari won't reliably apply :active, so drive the pressed look from pointer
// events.
function wirePress(btn, target) {
  if (!btn || !target || !btn.addEventListener) return;
  const on = () => { if (!btn.disabled) target.classList.add('pressed'); };
  const off = () => target.classList.remove('pressed');
  btn.addEventListener('pointerdown', on);
  btn.addEventListener('pointerup', off);
  btn.addEventListener('pointercancel', off);
  btn.addEventListener('pointerleave', off);
  btn.addEventListener('blur', off);
}
wirePress(document.getElementById('submitBtn'), document.getElementById('submitBtn'));
wirePress(document.getElementById('bankCheckBtn'), document.getElementById('bankCheckBtn'));

function stopBtnAnims() {
  btnAnims.forEach(a => { try { a.cancel(); } catch (e) {} });
  btnAnims = [];
  [...BANK_LTRS, ...BANK_LTRS_OVER, ...CHECK_LTRS].forEach(el => { el.style.transform = ''; });
  const lbl = document.getElementById('checkLabel');
  if (lbl) lbl.style.transform = '';
}
// Height over time for a real jump is a parabola: y = -4h·t(1-t). Sampling it and
// interpolating linearly gives the true curve, rather than approximating with easing.
function jumpFrames(h, steps) {
  const out = [];
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    out.push({ t, y: -4 * h * t * (1 - t) });
  }
  return out;
}

function setBtnState(mode) {              // '' | 'checking' | 'supering'
  const g = document.getElementById('checkGroup');
  g.classList.toggle('checking', mode === 'checking');
  g.classList.toggle('supering', mode === 'supering');
  stopBtnAnims();
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  if (mode === 'checking') {
    // Check alone is working: the word jumps on a parabolic arc, then lands and rests
    const lbl = document.getElementById('checkLabel');
    if (lbl && lbl.animate) {
      const JUMP = 470, REST = 150, CYCLE = JUMP + REST;
      const kf = jumpFrames(5, 14).map(f => ({
        transform: `translateY(${f.y.toFixed(2)}px)`,
        offset: +((f.t * JUMP) / CYCLE).toFixed(4),
        easing: 'linear',
      }));
      kf.push({ transform: 'translateY(0)', offset: 1, easing: 'linear' });
      btnAnims.push(lbl.animate(kf, { duration: CYCLE, iterations: Infinity }));
    }
  } else if (mode === 'supering') {
    // ripple every letter of "Grid Check" in sequence, then pause briefly and repeat
    const all = BANK_LTRS;
    const LIFT = 400, STAGGER = 81, PAUSE = 100;      // 80% of the old speed
    const wave = (all.length - 1) * STAGGER + LIFT;
    const CYCLE = wave + PAUSE;
    all.forEach((el, i) => {
      if (!el.animate) return;
      const s = i * STAGGER;
      const kf = [];
      if (s > 0) kf.push({ transform: 'translateY(0)', offset: 0, easing: 'linear' });
      jumpFrames(6, 10).forEach(f => kf.push({
        transform: `translateY(${f.y.toFixed(2)}px)`,
        offset: +((s + f.t * LIFT) / CYCLE).toFixed(4),
        easing: 'linear',
      }));
      kf.push({ transform: 'translateY(0)', offset: 1, easing: 'linear' });
      // the white copy of the label ripples in step
      [el, BANK_LTRS_OVER[i]].forEach(l => {
        if (l) btnAnims.push(l.animate(kf, { duration: CYCLE, iterations: Infinity }));
      });
    });
  }
}

// The bar under the word bank label fills toward the next Grid Check and is full
// gold once one is ready. The Grid Check button in the drawer shows the same fill,
// plus ×N when several are banked.
function updateSuper() {
  const v = meterValue();
  const solved = isSolved();
  const stacks = Math.floor(v / hintCost());
  const ready = stacks >= 1;
  // solved: the button turns purple and becomes Show solution
  const pct = ((ready || solved ? 1 : (v % hintCost()) / hintCost()) * 100).toFixed(0) + '%';
  document.getElementById('drawerTab').classList.toggle('charged', ready && !solved);
  document.getElementById('drawerTab').classList.toggle('solved', solved);
  const badge = document.getElementById('bankCheckBadge');   // ×N lives on the button only
  badge.textContent = '×' + stacks;
  badge.classList.toggle('show', stacks >= 2 && !solved);
  document.getElementById('nextCharge').classList.toggle('show', ready && !solved);
  document.getElementById('nextChargeFill').style.width =
    (ready ? (v % hintCost()) / hintCost() * 100 : 0).toFixed(0) + '%';
  const btn = document.getElementById('bankCheckBtn');
  btn.classList.toggle('solution', solved);
  // uncharged still takes a tap (it shakes and explains); only a running check blocks it
  btn.disabled = state.busy;
  btn.classList.toggle('uncharged', !ready && !solved);
  btn.setAttribute('aria-disabled', !ready && !solved ? 'true' : 'false');
  btn.style.setProperty('--fill', pct);
  if (ready || solved) setBankHint('');        // a hint about charging is stale now
  renderWordLists();
}
// The line under Grid Check stays empty until a tap needs explaining; at rest it's
// below the strip, so the drawer peeks up for a moment to show it.
function setBankHint(t) {
  document.getElementById('bankHint').textContent = t;
  if (t) peekDrawer(3200, true);
}

// Grid Check (was Super Check). Its feedback goes in the drawer, since
// the open drawer covers the message line.
function doSuperCheck() {
  if (isSolved()) { showSolution(); return; }
  if (state.busy) return;
  const v = meterValue();
  if (v < hintCost()) {                    // not charged yet: shake, then say why
    shakeButton(document.getElementById('bankCheckBtn'));
    setBankHint(`Make new words to charge it (${v} of ${hintCost()}).`);
    return;
  }
  const say = setBankHint;
  if (!currentGrid()) {                       // gaps in the 4×4: show where
    say('Fill the 4×4 first.');
    flashEmptySquares();
    return;
  }
  const words = boardWords().filter(w => WORDSET.has(w));
  if (!words.length) { say('Make some words in the 4×4 first.'); return; }
  const h = state.hints[state.idx];
  const unsorted = words.filter(w =>
    h.inList.indexOf(w) === -1 && h.outList.indexOf(w) === -1);
  if (!unsorted.length) { say('Those are already sorted — try some new words.'); return; }
  runCheck(true);
}
document.getElementById('bankCheckBtn').addEventListener('click', doSuperCheck);

function shakeButton(el) {
  if (!el.animate) return;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.animate(reduce ? [{ opacity: 1 }, { opacity: .5 }, { opacity: 1 }]
                    : [{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)', offset: .2 },
                       { transform: 'translateX(7px)', offset: .4 }, { transform: 'translateX(-5px)', offset: .6 },
                       { transform: 'translateX(5px)', offset: .8 }, { transform: 'translateX(0)' }],
             { duration: 360, easing: 'ease-in-out' });
}

// Lower the drawer so the board shows, then blink the empty squares of the 4×4.
function flashEmptySquares() {
  const d = document.getElementById('drawer');
  d.classList.remove('open');                    // a peek showing the hint can stay
  document.getElementById('drawerTab').setAttribute('aria-expanded', 'false');
  const off = innerOff(), occ = occupancy();
  const size = S - 2 * GAP;
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    if (occ.has(key(r + off, c + off))) continue;
    const el = document.createElement('div');
    el.className = 'empty-flash';
    Object.assign(el.style, { left: ((c + off) * S + GAP) + 'px', top: ((r + off) * S + GAP) + 'px',
      width: size + 'px', height: size + 'px', borderRadius: Math.round(S * 0.17) + 'px', opacity: 0 });
    board.appendChild(el);
    if (!el.animate) { setTimeout(() => el.remove(), 900); continue; }
    const a = el.animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }, { opacity: 1 }, { opacity: 0 }],
                         { duration: 1100, delay: 250, easing: 'ease-in-out' });
    a.onfinish = a.oncancel = () => el.remove();
  }
}

// After solving, the drawer button puts the pieces back into the solution — an
// ordinary undoable move that doesn't score — then brings the share card back up.
function showSolution() {
  if (state.busy) return;
  const P = PUZZLES[state.idx], off = innerOff();
  const moves = {};
  P.pieces.forEach((p, i) => { moves[i] = p.cells.map(([r, c]) => [r + off, c + off]); });
  const d = document.getElementById('drawer');
  d.classList.remove('open', 'peek');
  document.getElementById('drawerTab').setAttribute('aria-expanded', 'false');
  // already showing the answer? (compare letters: two identical tiles swapped look the same)
  const grid = currentGrid();
  const inPlace = !!grid && grid.join('') === P.solution.join('') &&
    state.pieces.every(p => p.cells.every(([r, c]) => r >= off && c >= off && r < off + 4 && c < off + 4));
  if (!inPlace) {
    setSelected(null); clearGhost();
    state.quietSolve = true;
    commit(moves);
    setMsg('Here’s the solution.', '');
  }
  // then, once the pieces have settled, the share card
  setTimeout(() => {
    if (!isSolved()) return;
    document.getElementById('cardTitle').textContent = 'Congratulations!';
    document.getElementById('cardBody').textContent = '';
    document.getElementById('cardWords').textContent = '';
    openWinCard();
  }, inPlace ? 250 : 900);
}

document.getElementById('drawerTab').addEventListener('click', () => {
  const d = document.getElementById('drawer');
  clearTimeout(peekTimer);
  d.classList.remove('peek');
  const open = d.classList.toggle('open');
  document.getElementById('drawerPanel').scrollTop = 0;       // the Grid Check on top
  if (open) setBankHint('');
  document.getElementById('drawerTab').setAttribute('aria-expanded', open ? 'true' : 'false');
});

// Crack the closed drawer open for a moment so a newly found word can be seen landing.
let peekTimer = null;
function peekDrawer(ms = 1600, forHint = false) {
  const d = document.getElementById('drawer');
  if (d.classList.contains('open')) return;
  if (!forHint) setBankHint('');                 // a stale hint would crowd the words out
  d.classList.toggle('short', forHint);
  d.classList.add('peek');
  clearTimeout(peekTimer);
  peekTimer = setTimeout(() => {
    if (state.busy) return;
    d.classList.remove('peek', 'short');
    setBankHint('');
    document.getElementById('drawerPanel').scrollTop = 0;     // back to the resting strip
  }, ms);
}
function peekHeight() {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--peek-h'));
}

// ---------------------------------------------------------------- submit
// Verdict animation driven by the Web Animations API, so it replays reliably on
// every Check (the CSS class + reflow-restart trick silently fails on iOS/WebKit).
// Reduced-motion users get a gentle opacity pulse instead of a translate.
function playVerdict(letters, ok) {
  const reduce = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  letters.forEach(el => {
    if (!el || !el.animate) return;
    if (reduce) {
      el.animate([{ opacity: 1 }, { opacity: 0.3 }, { opacity: 1 }],
                 { duration: 440, easing: 'ease-in-out' });
    } else if (ok) {
      el.animate([
        { transform: 'translateY(0)' },
        { transform: 'translateY(-11px)', offset: 0.3 },
        { transform: 'translateY(3px)', offset: 0.6 },
        { transform: 'translateY(0)' },
      ], { duration: 400, easing: 'ease-in-out' });
    } else {
      el.animate([
        { transform: 'translateX(0)' },
        { transform: 'translateX(-7px)', offset: 0.2 },
        { transform: 'translateX(7px)', offset: 0.4 },
        { transform: 'translateX(-5px)', offset: 0.6 },
        { transform: 'translateX(5px)', offset: 0.8 },
        { transform: 'translateX(0)' },
      ], { duration: 360, easing: 'ease-in-out' });
    }
  });
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// Shared verdict sequence. Normal Check: words nod/shake with a ✓/✗ (it no longer
// charges the meter — scoreBoard does that as words are made).
// Super Check: same animation, but words are starred and fly into the word lists.
async function runCheck(superMode) {
  if (state.busy) return;
  setSelected(null); clearGhost(); clearBadges(); clearScribbles();

  if (state.mode === 'free') {
    const off0 = innerOff();
    const stray = [];
    state.pieces.forEach(p => p.cells.forEach(([r, c], ci) => {
      if (r < off0 || c < off0 || r >= off0 + 4 || c >= off0 + 4) stray.push(p.tiles[ci]);
    }));
    if (stray.length) {
      stray.forEach(t => {
        t.classList.remove('jolt'); void t.offsetWidth; t.classList.add('jolt');
        const old = t.style.boxShadow;
        t.style.boxShadow = 'inset 0 0 0 3px color-mix(in srgb, var(--ink) 55%, transparent)';
        setTimeout(() => { t.style.boxShadow = old; }, 900);
      });
      setMsg(stray.length + (stray.length === 1 ? ' letter is' : ' letters are') +
             ' outside the grid.', '');
      return;
    }
  }

  const g = currentGrid();
  if (!g) return;
  const off = innerOff();
  const occ = occupancy();
  const lineLetters = i => {
    const cells = [];
    for (let j = 0; j < 4; j++)
      cells.push(i < 4 ? [i + off, j + off] : [j + off, (i - 4) + off]);
    return cells.map(([r, c]) => {
      const h = occ.get(key(r, c));
      return state.pieces[h.pi].tiles[h.ci].querySelector('.letter');
    });
  };

  const h = state.hints[state.idx];
  const solWords = new Set(PUZZLES[state.idx].solutionWords || []);
  const words = [];
  for (let i = 0; i < 8; i++)
    words.push(i < 4 ? g[i] : g[0][i-4] + g[1][i-4] + g[2][i-4] + g[3][i-4]);

  // record what happened this check, for the win summary / share text
  // (new words charge the meter as they're made — see scoreBoard — not here)
  h.history.push({
    mode: superMode ? 'super' : 'check',
    marks: words.map(w => {
      const okw = WORDSET.has(w), inS = solWords.has(w);
      if (superMode) return inS ? '⭐' : (okw ? '〰️' : '✖️');
      return okw ? '✔️' : '✖️';
    }),
  });

  state.busy = true;
  updateSuper();
  setBtnState(superMode ? 'supering' : 'checking');

  let good = 0;
  const ANIM = 385, PAUSE = 150, STEP = ANIM + PAUSE;
  // Super Check paces each word out in three beats so nothing lands on top of anything else
  const NOD_BEAT = 430, MARK_BEAT = 480, BANK_BEAT = 400;
  const flown = new Set();

  for (let i = 0; i < 8; i++) {
    const word = words[i];
    const ok = WORDSET.has(word);
    const inSol = solWords.has(word);
    if (ok) good++;
    const letters = lineLetters(i);
    playVerdict(letters, ok);

    showBadge(i, superMode ? (inSol ? 'star' : (ok ? 'good' : 'bad')) : (ok ? 'good' : 'bad'), off, false);
    setMsg((i < 4 ? 'Row ' + (i + 1) : 'Column ' + (i - 3)) + ': ' + word.toUpperCase() +
           (superMode ? (inSol ? ' ★ in the solution' : (ok ? ' ✓ not in the solution' : ' — not a word'))
                      : (ok ? ' ✓' : '')), '');

    if (superMode) {
      // three distinct beats so each moment lands on its own: nod → mark → bank
      await sleep(NOD_BEAT);
      if (ok) {
        inSol ? showCircle(i, off) : showScribble(i, off);
        await sleep(MARK_BEAT);
      }
      if (ok && !flown.has(word) &&
          h.inList.indexOf(word) === -1 && h.outList.indexOf(word) === -1) {
        flown.add(word);
        (inSol ? h.inList : h.outList).push(word);
        const f = h.found.indexOf(word);
        if (f !== -1) h.found.splice(f, 1);      // sorted now, so it leaves Found
        const d = document.getElementById('drawer');
        d.classList.remove('open', 'short');
        clearTimeout(peekTimer);
        d.classList.add('peek');                 // crack it open just enough to see it land
        renderWordLists(word, true);             // newest on top, ticker-style
        await sleep(BANK_BEAT);
      }
      if (!ok) await sleep(PAUSE);
      continue;
    }

    await sleep(STEP);
  }

  await sleep(450);
  state.busy = false;
  setBtnState('');
  saveProgress();
  document.querySelectorAll('.letter').forEach(el => el.classList.remove('nod', 'shake'));

  if (superMode) {
    h.charge = Math.max(0, h.charge - hintCost());
    h.spent++;
    h.inList.sort(); h.outList.sort();
    updateSuper();
    const d = document.getElementById('drawer');
    d.classList.remove('peek');
    d.classList.add('open');                     // settle into the full list
    document.getElementById('drawerTab').setAttribute('aria-expanded', 'true');
    document.getElementById('drawerPanel').scrollTop = 0;
    setMsg('Grid checked — ★ words are in the solution.', '');
    if (HOOKS.checked) HOOKS.checked();
  } else {
    updateSuper();
    if (good === 8) onWin(g);
    else setMsg(good + ' of 8 words check out. Keep going!', '');
  }
}
document.getElementById('submitBtn').addEventListener('click', () => runCheck(false));

// ------------------------------------------------- win summary / share text
// One line per Grid Check used, then the solving line: ➡️ four row marks, ⬇️ four
// column marks. Grid Check marks: ⭐ in the puzzle, 〰️ a word but not in the
// puzzle, ✖️ not a word; the solving line is all ⭐. Then the count of Grid Checks
// and of words found. The summary is made once, at the first solve, and stays as
// it was however the puzzle is played after that. The solve time (only if the
// player switches it on) and the link are added when it's shown or shared.
function buildSummary() {
  const h = state.hints[state.idx];
  const line = e => '➡️' + e.marks.slice(0, 4).join('') + '⬇️' + e.marks.slice(4).join('');
  const lines = h.history.filter(e => e.mode === 'super').map(line);
  const last = h.history[h.history.length - 1];
  if (last && last.marks.every(m => m === '✔️'))     // the solve: every word is in the puzzle
    lines.push(line({ marks: last.marks.map(() => '⭐') }));
  const s = h.history.filter(e => e.mode === 'super').length;
  // extra words: every distinct word made, minus the puzzle's own (usually 8, fewer
  // if a word repeats), so it reads as what the player found beyond the answer
  const own = new Set(Solver.wordsOf(PUZZLES[state.idx].solution)).size;
  const n = Math.max(0, h.seen.length - own);
  return { lines, count: `${s} Grid Check${s === 1 ? '' : 's'} · +${n} word${n === 1 ? '' : 's'} found` };
}
function summary() {
  const h = state.hints[state.idx];
  const s = h.summary || buildSummary();
  // summaries saved before the 🎉 line was dropped still carry it
  return { lines: s.lines.filter(l => l !== '🎉'), count: s.count };
}
const SHARE_TIME_KEY = 'danagram_share_time';
// the solve time, but only once the player has chosen to share it
function sharedTime() {
  const t = timerOf(state.idx);
  return t.done && store.get(SHARE_TIME_KEY) ? '⏱ ' + fmtTime(t.ms) : '';
}
// a custom puzzle's theme and celebration, passed through to links shared from it
function extrasParam() {
  const q = typeof URLSearchParams !== 'undefined' ? new URLSearchParams(location.search || '') : null;
  if (!q) return '';
  return ['th', 'tc', 'td', 'h', 'ih', 'e', 'k'].filter(k => q.get(k)).map(k => '&' + k + '=' + encodeURIComponent(q.get(k))).join('');
}
function shareTitle() {
  if (!isCustom(state.idx)) return `${LABEL} #${dayNumber(state.idx)}`;
  if (STARTER) return 'Starter Danagram';
  return CUSTOM_TEXT.title ? `Danagram: “${CUSTOM_TEXT.title}”` : 'Custom Danagram';
}
function shareLink() {                           // https:// makes every app link it
  if (!isCustom(state.idx)) return 'https://danagram.fun';
  if (STARTER) return 'https://danagram.fun/starter';
  return 'https://danagram.fun/?p=' + CUSTOM_CODE +
    (PUZZLES[CUSTOM_IDX].start ? '&s=' + CUSTOM_TEXT.start : '') +
    (PUZZLES[CUSTOM_IDX].pieces.some(p => p.paint) ? '&c=' + CUSTOM_TEXT.colors : '') +
    extrasParam() +
    (CUSTOM_TEXT.title ? '&t=' + encodeURIComponent(CUSTOM_TEXT.title) : '') +
    (CUSTOM_TEXT.note ? '&n=' + encodeURIComponent(CUSTOM_TEXT.note) : '');
}
function shareText() {
  const s = summary(), t = sharedTime();
  return `${shareTitle()}\n` + s.lines.join('\n') + '\n' + s.count +
         (t ? '\n' + t : '') + '\n' + shareLink();
}
function renderShare(animate = true) {
  const el = document.getElementById('shareBlock');
  const s = summary(), t = sharedTime();
  // the switch only appears when there's a recorded time to share
  const row = document.getElementById('shareTimeRow');
  row.hidden = !timerOf(state.idx).done;
  document.getElementById('shareTime').checked = !!store.get(SHARE_TIME_KEY);
  if (!s.lines.length) { el.className = ''; el.innerHTML = ''; return; }
  el.innerHTML =
    `<div class="share-title">${shareTitle()}</div>` +
    s.lines.map(l => `<div class="share-line">${l}</div>`).join('') +
    `<div class="share-count">${s.count}</div>` +
    (t ? `<div class="share-count share-timeline">${t}</div>` : '');
  el.className = 'show';
  if (!animate) return;
  el.querySelectorAll('.share-title, .share-line, .share-count').forEach((n, k) => {
    if (!n.animate) return;
    n.style.opacity = '0';
    n.animate([{ opacity: 0, transform: 'translateY(-7px)' },
               { opacity: 1, transform: 'translateY(0)' }],
              { duration: 320, delay: 120 + k * 150, easing: 'cubic-bezier(.3,1.3,.5,1)',
                fill: 'forwards' });
  });
}
// iPadOS Safari reports itself as "Macintosh", so UA alone isn't enough.
const IS_TOUCH = (navigator.maxTouchPoints || 0) > 1;
const IS_MOBILE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '') ||
                  (IS_TOUCH && /Macintosh/i.test(navigator.userAgent || ''));
const IS_IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent || '') ||
               (IS_TOUCH && /Macintosh/i.test(navigator.userAgent || ''));

// Clipboard with a fallback: navigator.clipboard needs a secure context and is
// blocked in some webviews/iframes, so fall back to a hidden textarea + execCommand.
// Returns whether the copy actually succeeded (so we never claim a false "Copied!").
async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) { /* fall through */ }
  // execCommand is unreliable on iOS — it can return true without copying — so
  // callers on iOS should not rely on this path.
  if (IS_IOS) return false;
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;left:-9999px;top:50%;width:200px;height:60px;' +
                       'font-size:16px;opacity:0.01;border:0;padding:0;';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (e) { return false; }
}

function flashBtn(btn, msg) {
  const old = btn.dataset.label || btn.textContent;
  btn.dataset.label = old;
  btn.textContent = msg;
  setTimeout(() => { btn.textContent = btn.dataset.label; }, 1500);
}

// Last resort when both the share sheet and clipboard are unavailable (common in
// embedded webviews): show the text selected, so it can be copied by hand.
function revealForManualCopy(text, why) {
  const ta = document.getElementById('shareFallback');
  ta.value = text;
  ta.classList.add('show');
  const note = document.getElementById('shareNote');
  note.textContent = why || '';
  note.classList.toggle('show', !!why);
  ta.focus();
  try { ta.setSelectionRange(0, text.length); } catch (e) {}
}

async function shareOrCopy(text, btn) {
  if (IS_MOBILE) {
    // 1. Native share sheet
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;      // user dismissed
        revealForManualCopy(text, 'share blocked: ' + ((e && e.name) || 'error'));
        flashBtn(btn, 'Select the text above');
        return;
      }
    }
    // 2. Clipboard API only — execCommand lies on iOS (returns true, copies nothing)
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        flashBtn(btn, 'Copied!');
        return;
      }
    } catch (e) { /* fall through */ }
    // 3. Always leave a way out
    revealForManualCopy(text, window.isSecureContext
      ? 'sharing unavailable in this browser'
      : 'needs https — open danagram.fun, not a local file');
    flashBtn(btn, 'Select the text above');
    return;
  }
  // Desktop: clipboard (with execCommand fallback), then manual
  if (await copyText(text)) { flashBtn(btn, 'Copied!'); return; }
  revealForManualCopy(text, 'clipboard blocked here');
  flashBtn(btn, 'Select the text above');
}

document.getElementById('shareTime').addEventListener('change', e => {
  store.set(SHARE_TIME_KEY, e.target.checked);
  renderShare(false);
});
document.getElementById('shareBtn').addEventListener('click', () => {
  shareOrCopy(shareText(), document.getElementById('shareBtn'));
});

// a burst of confetti on a genuine solve
function confetti(P = PUZZLES[state.idx]) {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const theme = P && P.theme && typeof THEMES !== 'undefined' ? THEMES[P.theme] : null;
  const own = P && P.customTheme ? ['--o1', '--o2', '--o3', '--o4', '--o5'].map(k => P.customTheme.light[k]) : null;
  const COLORS = (P && P.confetti) || (theme && theme.confetti) || own ||
                 ['var(--gold)', 'var(--accent)', 'var(--good)', 'var(--o1)', 'var(--o2)', 'var(--o4)', 'var(--o6)'];
  const EMOJI = (P && P.emoji) || [];
  const N = 70;
  const originX = window.innerWidth / 2;
  const originY = window.innerHeight * 0.38;
  for (let i = 0; i < N; i++) {
    const el = document.createElement('div');
    el.className = 'confetti';
    if (EMOJI.length && i % 3 === 0) {                   // every third piece: one of the creator's emoji
      el.textContent = EMOJI[(i / 3 | 0) % EMOJI.length];
      el.style.fontSize = (18 + Math.random() * 10).toFixed(0) + 'px';
      el.style.lineHeight = '1';
    } else {
      el.style.background = COLORS[i % COLORS.length];
      const w = (6 + Math.random() * 6) * 0.8;           // 80% of original size
      el.style.width = w.toFixed(1) + 'px';
      el.style.height = ((w * 0.45 + Math.random() * 7) * 0.8).toFixed(1) + 'px';
      if (Math.random() < 0.28) el.style.borderRadius = '50%';
    }
    el.style.left = (originX + (Math.random() - 0.5) * 90) + 'px';
    el.style.top = originY + 'px';
    document.body.appendChild(el);
    if (!el.animate) { el.remove(); continue; }
    const ang = Math.random() * Math.PI * 2;
    const dist = (80 + Math.random() * 240) * 0.8;       // 80% initial velocity
    const dx = Math.cos(ang) * dist;
    const dy = Math.sin(ang) * dist - 112;               // biased upward on the burst
    const fall = window.innerHeight * 0.72 + Math.random() * 220;
    const rot = (Math.random() - 0.5) * 760;
    const T = (x, y, r) =>
      `translate(-50%,-50%) translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) rotate(${r.toFixed(0)}deg)`;
    const a = el.animate([
      // burst outward, decelerating hard
      { transform: T(0, 0, 0), opacity: 1, offset: 0,
        easing: 'cubic-bezier(.12,.75,.35,1)' },
      // long, slow drift down — decelerating rather than accelerating
      { transform: T(dx, dy, rot * 0.4), opacity: 1, offset: 0.2,
        easing: 'cubic-bezier(.25,.5,.35,1)' },
      { transform: T(dx * 1.15, dy + fall * 0.86, rot * 0.85), opacity: 1, offset: 0.86 },
      { transform: T(dx * 1.25, dy + fall, rot), opacity: 0, offset: 1 },
    ], { duration: 3400 + Math.random() * 1900 });
    const done = () => el.remove();
    a.onfinish = done; a.oncancel = done;
  }
}

function onWin(g) {
  if (HOOKS.win) { HOOKS.win(g); return; }
  const gs = g.join('');
  const found = state.found[state.idx];
  const cardT = document.getElementById('cardTitle');
  const cardB = document.getElementById('cardBody');
  document.getElementById('cardWords').textContent = '';
  let celebrate = false;

  if (state.revealed) {
    cardT.textContent = 'Revealed';
    cardB.textContent = 'Shuffle and solve it yourself to make it count.';
  } else if (found.has(gs)) {
    cardT.textContent = 'Déjà vu!';
    cardB.textContent = 'You already solved this one.';
  } else {
    found.add(gs);
    cardT.textContent = 'Congratulations!';
    cardB.textContent = '';
    celebrate = true;
  }
  // freeze the success summary at the first real solve
  const h = state.hints[state.idx];
  if (!state.revealed) { timerStop(state.lastMoveMs); sendPlay(true); }
  if (!h.summary && !state.revealed) h.summary = buildSummary();
  updateMeta();
  updateSuper();                       // Grid Check → Show solution
  saveProgress();
  if (celebrate) noteEarned();
  const P = PUZZLES[state.idx];
  if (celebrate && P.hop && P.hop.length) {
    confetti(P);
    hopWave(P.hop).then(openWinCard);  // the creator's letters hop, then the card
    return;
  }
  openWinCard();
  if (celebrate) confetti(P);
}
// The creator's chosen letters hop one after another, a real parabola each
// (y = -4h·t(1-t), sampled), with a little squash on landing. Cells are 0-15 of the
// target 4×4. Resolves when the last one lands (at once under reduced motion).
// height is a fraction of a tile.
const hopAnims = [];
let introHopRun = 0;                             // bumped to stop the intro hops
function hopWave(cells, byTile = false, height = 0.42) {
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return Promise.resolve();
  const off = innerOff(), occ = occupancy(), STEP = 150, DUR = 560, H = Math.round(S * height);
  // byTile: the tile that belongs at that cell of the answer, wherever it is now
  const owner = new Map();
  PUZZLES[state.idx].pieces.forEach((p, pi) => p.cells.forEach(([r, c], ci) => owner.set(r * 4 + c, { pi, ci })));
  const frames = [];
  for (let k = 0; k <= 10; k++) {
    const t = k / 10;
    frames.push({ transform: `translateY(${(-4 * H * t * (1 - t)).toFixed(1)}px)`, offset: t * 0.85 });
  }
  frames.push({ transform: 'translateY(0) scale(1.12, .86)', offset: 0.93 });
  frames.push({ transform: 'translateY(0) scale(1, 1)', offset: 1 });
  let last = 0;
  cells.forEach((cell, n) => {
    const hit = byTile ? owner.get(cell) : occ.get(key(Math.floor(cell / 4) + off, cell % 4 + off));
    const tile = hit && state.pieces[hit.pi].tiles[hit.ci];
    const letter = tile && tile.querySelector('.letter');
    if (!letter || !letter.animate) return;
    const a = letter.animate(frames, { duration: DUR, delay: n * STEP, easing: 'linear' });
    hopAnims.push(a);
    a.onfinish = () => { const i = hopAnims.indexOf(a); if (i !== -1) hopAnims.splice(i, 1); };
    last = n * STEP + DUR;
  });
  return new Promise(res => setTimeout(res, last + 250));
}
// The intro hops: half height, again and again with a rest between, until the
// player touches the board (or the puzzle changes)
const INTRO_HOP_H = 0.21, INTRO_HOP_REST = 1400;
function introHops(P, idx, first) {
  const run = ++introHopRun;
  const wave = () => {
    if (run !== introHopRun || state.idx !== idx || isSolved()) return;
    hopWave(P.introHop, true, INTRO_HOP_H).then(() => {
      if (first) { first(); first = null; }
      if (run === introHopRun) setTimeout(wave, INTRO_HOP_REST);
    });
  };
  wave();
}
function stopIntroHops() {
  introHopRun++;
  hopAnims.splice(0).forEach(a => a.cancel());
}
// When a puzzle is on screen with no card over the board (how to play, the creator's
// note), its intro hops play (on opening only) and then the clock starts.
function boardReady(withHops) {
  const idx = state.idx, P = PUZZLES[idx];
  if (isSolved() || NOKEEP) return;
  const covered = () => ['helpOverlay', 'introOverlay', 'overlay', 'feedbackOverlay', 'noteOverlay']
    .some(id => { const el = document.getElementById(id); return el && el.classList.contains('show'); });
  const go = () => {
    if (state.idx !== idx) return;                       // moved on to another puzzle
    if (covered()) { setTimeout(go, 300); return; }
    if (!withHops || !P.introHop || !P.introHop.length) { timerStart(); return; }
    setTimeout(() => introHops(P, idx, () => { if (state.idx === idx) timerStart(); }), 450);
  };
  go();
}
// ?intro=1: the start position and its intro hops; tap the board to replay
function setupIntroPreview() {
  const P = PUZZLES[state.idx];
  document.getElementById('helpOverlay').classList.remove('show');
  document.getElementById('introOverlay').classList.remove('show');
  if (EMBED) { setupPick(); return; }
  const play = () => { if (P.introHop) hopWave(P.introHop, true, INTRO_HOP_H); };
  setMsg('Intro preview. Tap the board to play it again.');
  setTimeout(play, 500);
  document.getElementById('board').addEventListener('click', play);
}
// Embedded in the Create page: tap tiles to pick the hop order (numbered badges), and
// play on request. Moves are switched off: every touch on the board is caught first.
function setupPick() {
  const P = PUZZLES[state.idx];
  let cells = ((PICK === 'intro' ? P.introHop : P.hop) || []).slice();
  const cellOf = (pi, ci) => { const [r, c] = P.pieces[pi].cells[ci]; return r * 4 + c; };
  const badges = () => state.pieces.forEach((p, pi) => p.tiles.forEach((t, ci) => {
    let b = t.querySelector('.hop-badge');
    const n = cells.indexOf(cellOf(pi, ci));
    if (n < 0) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('span'); b.className = 'hop-badge'; t.appendChild(b); }
    b.textContent = n + 1;
  }));
  const post = msg => { if (window.parent !== window) window.parent.postMessage(msg, '*'); };
  const size = () => post({ type: 'danagram-embed', height:
    Math.ceil(document.getElementById('msg').getBoundingClientRect().bottom + window.scrollY + 6) });
  const wrap = document.getElementById('boardWrap');
  ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'dblclick'].forEach(ev =>
    wrap.addEventListener(ev, e => { e.stopPropagation(); e.preventDefault(); }, true));
  wrap.addEventListener('click', e => {
    e.stopPropagation();
    const tile = e.target.closest('.tile');
    if (!tile) return;
    const pi = state.pieces.findIndex(p => p.tiles.includes(tile));
    const cell = cellOf(pi, state.pieces[pi].tiles.indexOf(tile));
    const at = cells.indexOf(cell);
    if (at > -1) cells.splice(at, 1); else cells.push(cell);
    badges();
    post({ type: 'danagram-hops', which: PICK, cells });
  }, true);
  window.addEventListener('message', e => {
    if (e.source !== window.parent || !e.data) return;
    if (e.data.type === 'danagram-hops-set') { cells = (e.data.cells || []).slice(); badges(); }
    if (e.data.type === 'danagram-play') {
      if (e.data.emoji) P.emoji = e.data.emoji.length ? e.data.emoji : null;
      if (e.data.confetti) P.confetti = e.data.confetti.length ? e.data.confetti : null;
      if (PICK === 'intro') hopWave(cells, true, INTRO_HOP_H);
      else { confetti(P); hopWave(cells); }
    }
  });
  setMsg(PICK === 'intro' ? 'Your start. Tap tiles in the order they should hop.'
                          : 'Solved. Tap tiles in the order they should hop.');
  badges(); size();
  window.addEventListener('resize', size);
}
// ?celebrate=1: show the puzzle solved and play its celebration; tap the board to replay
function setupPreview() {
  const P = PUZZLES[state.idx], off = innerOff();
  P.pieces.forEach((p, i) => { state.pieces[i].cells = p.cells.map(([r, c]) => [r + off, c + off]); });
  positionTiles();
  document.getElementById('helpOverlay').classList.remove('show');
  document.getElementById('introOverlay').classList.remove('show');
  if (EMBED) { setupPick(); return; }
  const play = () => { confetti(P); if (P.hop && P.hop.length) hopWave(P.hop); };
  setMsg('Celebration preview. Tap the board to play it again.');
  setTimeout(play, 500);
  document.getElementById('board').addEventListener('click', play);
}

// -------------------------------------------------------------- storage
const store = {
  mem: {},
  get(k) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; }
           catch (e) { return this.mem[k] || null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); }
              catch (e) { this.mem[k] = v; } },
};

// ------------------------------------------------------------ saved progress
// Each puzzle's progress is kept in localStorage so a reload, a closed tab or a
// phone killing the page doesn't lose it: the board and its undo/redo, the word
// bank, charge, check history, solved grids and the frozen success summary.
// Entries are keyed by the puzzle's answer, not its number, so regenerating the
// puzzle bank can't attach old progress to a different puzzle. Only the most
// recently played puzzles are kept.
const PROGRESS_KEY = 'danagram_progress_v1';
const PROGRESS_KEEP = 30;
const UNDO_KEEP = 30;                  // undo/redo steps kept per puzzle across reloads
const puzzleKey = idx => PUZZLES[idx].solution.join('');
const dirtyPuzzles = new Set();
let progressTimer = null;

function saveProgress(idx = state.idx) {
  if (NOKEEP) return;
  dirtyPuzzles.add(idx);
  clearTimeout(progressTimer);
  progressTimer = setTimeout(flushProgress, 250);
}
function flushProgress() {
  clearTimeout(progressTimer); progressTimer = null;
  if (timerFrom !== null) { timerPause(); timerResume(); }   // bank the running stretch
  if (!dirtyPuzzles.size) return;
  saveSession();                               // the puzzle on screen
  const all = store.get(PROGRESS_KEY) || {};
  dirtyPuzzles.forEach(idx => {
    const sess = state.sessions[idx];
    all[puzzleKey(idx)] = {
      t: Date.now(),
      cells: sess ? sess.cells : null,
      undo: sess ? sess.undo.slice(-UNDO_KEEP) : [],
      redo: sess ? sess.redo.slice(-UNDO_KEEP) : [],
      hints: state.hints[idx],
      solved: [...state.found[idx]],
    };
  });
  dirtyPuzzles.clear();
  const keys = Object.keys(all).sort((a, b) => all[b].t - all[a].t);
  keys.slice(PROGRESS_KEEP).forEach(k => { delete all[k]; });
  store.set(PROGRESS_KEY, all);
}
function restoreProgress() {
  const all = store.get(PROGRESS_KEY) || {};
  PUZZLES.forEach((P, idx) => {
    const e = all[puzzleKey(idx)];
    if (!e) return;
    // only trust boards whose pieces still match this puzzle's pieces
    const fits = cells => Array.isArray(cells) && cells.length === P.pieces.length &&
      cells.every((cs, i) => Array.isArray(cs) && cs.length === P.pieces[i].cells.length);
    if (fits(e.cells)) state.sessions[idx] = {
      cells: e.cells, undo: (e.undo || []).filter(fits), redo: (e.redo || []).filter(fits),
    };
    if (e.hints) Object.assign(state.hints[idx], e.hints);
    if (Array.isArray(e.solved)) state.found[idx] = new Set(e.solved);
  });
}
// phones can kill a backgrounded page without warning, so write on the way out
document.addEventListener('visibilitychange', () => { if (document.hidden) flushProgress(); });
window.addEventListener('pagehide', flushProgress);
// The puzzles load once, with the page, but the day comes from the clock. A tab
// left open for days (Safari resumes it rather than reloading) would show a new
// day from an old puzzle file: after the Dec 16 2026 re-pick, ~1 play in 8 of the
// changed days got the old puzzle. So a page coming back on a new day reloads;
// its progress was written when it was hidden.
const LOADED_DAY = dayIndex();
const reloadIfNewDay = () => { if (!NOKEEP && dayIndex() !== LOADED_DAY) location.reload(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) reloadIfNewDay(); });
window.addEventListener('pageshow', e => { if (e.persisted) reloadIfNewDay(); });   // back/forward cache

// ---------------------------------------------------------------- theme
// Follows the phone's light/dark setting until the player picks one with the
// sun/moon button; their pick is remembered. (index.html applies it pre-paint.)
const THEME_KEY = 'danagram_theme';
const darkQuery = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
let forceDark = null;                            // arranging: the Create page shows the mode it's editing
function applyTheme() {
  const pick = store.get(THEME_KEY);
  const dark = forceDark !== null ? forceDark : pick ? pick === 'dark' : !!(darkQuery && darkQuery.matches);
  document.documentElement.classList.toggle('dark', dark);
  document.getElementById('themeColor').setAttribute('content', dark ? '#12171D' : '#EDF1F4');
  const b = document.getElementById('themeBtn');
  b.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  b.title = dark ? 'Light mode' : 'Dark mode';
  // a puzzle with its own light and dark colours follows the switch
  const P = PUZZLES[state.idx];
  if (P && P.theme === 'custom' && typeof applyBoardTheme === 'function')
    applyBoardTheme(document.getElementById('boardWrap'), P.theme, P.customTheme);
}
document.getElementById('themeBtn').addEventListener('click', () => {
  store.set(THEME_KEY, document.documentElement.classList.contains('dark') ? 'light' : 'dark');
  applyTheme();
});
if (darkQuery) {
  const follow = () => { if (!store.get(THEME_KEY)) applyTheme(); };
  if (darkQuery.addEventListener) darkQuery.addEventListener('change', follow);
  else if (darkQuery.addListener) darkQuery.addListener(follow);    // older Safari
  // switching modes in Settings usually happens with the page in the background
  document.addEventListener('visibilitychange', () => { if (!document.hidden) follow(); });
}
applyTheme();

// ---------------------------------------------------------- anonymous stats
// One row per play in a Google Sheet, via an Apps Script web app
// (tools/stats_apps_script.gs). Each play gets a random id, fresh for every
// puzzle, so plays can't be linked to each other or to anyone. The row is made on
// the timer's start and updated whenever the player leaves the page, switches puzzle,
// or finishes — so a give-up still records how far it got. The puzzle is named by
// a short hash, never its answer. Off if STATS_URL is empty, or for a browser
// that switched it off on the Tools & Tips page or opened the page with ?notrack=1.
let STATS_URL = 'https://script.google.com/macros/s/AKfycbyuqYGR6T8Lah9ln1DV__2aXI-b7f2ipVJx62r5kS4WSvIfMJoHsajgcSFRDoKlktfs/exec';
const NOTRACK_KEY = 'danagram_notrack';
if (/[?&]notrack=1/.test(location.search || '')) store.set(NOTRACK_KEY, true);
// the switch on the Tools & Tips page: off = nothing more is sent from this browser
const statsOptIn = document.getElementById('statsOptIn');
statsOptIn.checked = !store.get(NOTRACK_KEY);
statsOptIn.addEventListener('change', () => store.set(NOTRACK_KEY, !statsOptIn.checked));
try { localStorage.removeItem('danagram_stats_sent'); } catch (e) {}   // from the start/finish version
const versionEl = document.querySelector('.help-version');
const APP_VERSION = versionEl ? versionEl.textContent.trim() : '';

function puzzleHash(idx) {                     // FNV-1a of the answer, as 8 hex digits
  let h = 0x811c9dc5;
  for (const ch of puzzleKey(idx)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
function randomHex(bytes) {
  const a = new Uint8Array(bytes);
  if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
  else for (let i = 0; i < bytes; i++) a[i] = Math.floor(Math.random() * 256);
  return [...a].map(x => x.toString(16).padStart(2, '0')).join('');
}
function localDay(d = new Date()) {
  const two = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}
// Send (or update) this puzzle's row. finished=true once, at the first real solve.
function sendPlay(finished = false, idx = state.idx) {
  if (NOKEEP || STARTER) return;              // the starter isn't a daily or a shared puzzle
  if (!STATS_URL || store.get(NOTRACK_KEY)) return;
  const h = state.hints[idx], t = timerOf(idx);
  if (!t.started || h.statsDone) return;       // nothing played yet / final row already sent
  if (t.done && !finished) return;
  if (!h.play) { h.play = randomHex(8); h.playDay = localDay(); }
  const body = JSON.stringify({
    play: h.play, status: finished ? 'finished' : 'playing',
    test: isCustom(idx) ? 0 : dayNumber(idx), puzzle: puzzleHash(idx), day: h.playDay,
    yesterday: dayIndex() > 0 && idx === puzzleForDay(dayIndex() - 1),
    seconds: Math.round(timerNow(idx) / 1000),
    moves: h.moves || 0, shuffles: h.shuffles || 0,
    words: h.seen.length, crossings: h.crossings.length,
    grid_checks: h.history.filter(e => e.mode === 'super').length,
    app: !!((window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone),
    dark: document.documentElement.classList.contains('dark'),
    version: APP_VERSION,
  });
  if (body === h.statsLast) return;            // nothing new since the last update
  h.statsLast = body;
  if (finished) h.statsDone = true;
  saveProgress(idx);
  postStats(body);
}
// text/plain keeps it a "simple" request (no CORS preflight); sendBeacon still goes
// through when the page is being hidden or closed
function postStats(body) {
  try {
    if (navigator.sendBeacon && navigator.sendBeacon(STATS_URL, new Blob([body], { type: 'text/plain' }))) return;
  } catch (e) {}
  try {
    fetch(STATS_URL, { method: 'POST', mode: 'no-cors', keepalive: true,
                       headers: { 'Content-Type': 'text/plain' }, body });
  } catch (e) {}
}

// ------------------------------------------------- rate the difficulty
// After a solve the win card asks "How hard was it?" (1-5 stars), then shows
// Danagram's own score beside the player's. The rating is kept with the puzzle's
// progress and added to its stats row (same play id), to calibrate the scoring.
function calcDifficulty(idx) {
  const P = PUZZLES[idx];
  if (!P._calc) {
    const raw = P.difficulty_raw || {};
    P._calc = raw.score === 'solve-2026-11'  // a predicted solve time (tools/solvescore.py)
      ? { score: P.difficulty, stars: Solver.starsFor(P.difficulty), minutes: raw.minutes }
      : 'word_points' in raw                   // the Oct 2026 model (spatial + words)
      ? { score: P.difficulty, stars: Solver.starsFor(P.difficulty), board: raw.spatial, words: raw.word_points }
      : (d => ({ score: d.score, stars: d.stars, board: d.spatial, words: d.wordPoints }))(
          Solver.difficulty(P.solution, P.pieces, P.numSolutions || 1));
  }
  return P._calc;
}
const starText = n => n >= 6 ? '<span class="st">★★★★★+</span>'
  : `<span class="st">${'★'.repeat(n)}<span class="off">${'★'.repeat(Math.max(0, 5 - n))}</span></span>`;
function renderRating() {
  const box = document.getElementById('rateBlock');
  box.hidden = !isSolved();
  if (box.hidden) return;
  const h = state.hints[state.idx], rated = h.rating != null;
  document.getElementById('rateQ').hidden = rated;
  document.getElementById('rateStars').hidden = rated;
  const rev = document.getElementById('rateReveal');
  rev.hidden = !rated;
  if (!rated) {
    document.querySelectorAll('#rateStars button').forEach(b => b.classList.remove('on'));
    return;
  }
  const c = calcDifficulty(state.idx);
  rev.innerHTML = `<div>You ${starText(h.rating)}</div>` +
    `<div>Danagram ${starText(c.stars)} ${c.score}</div>` +
    (c.minutes != null ? '' : `<small>board ${c.board} + words ${c.words}</small>`);
}
function sendRating(idx) {
  if (NOKEEP || STARTER || !STATS_URL || store.get(NOTRACK_KEY)) return;
  const h = state.hints[idx], t = timerOf(idx), c = calcDifficulty(idx);
  if (!h.play) { h.play = randomHex(8); h.playDay = localDay(); }
  postStats(JSON.stringify({
    play: h.play, status: 'finished',
    test: isCustom(idx) ? 0 : dayNumber(idx), puzzle: puzzleHash(idx), day: h.playDay,
    yesterday: dayIndex() > 0 && idx === puzzleForDay(dayIndex() - 1),
    seconds: Math.round(t.ms / 1000),
    moves: h.moves || 0, shuffles: h.shuffles || 0,
    words: h.seen.length, crossings: h.crossings.length,
    grid_checks: h.history.filter(e => e.mode === 'super').length,
    app: !!((window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone),
    dark: document.documentElement.classList.contains('dark'),
    version: APP_VERSION,
    rating: h.rating, calc_score: c.score, calc_stars: c.stars,
  }));
}
// hovering/pressing previews the stars up to that one; a tap rates
const rateBtns = [...document.querySelectorAll('#rateStars button')];
const previewRate = n => rateBtns.forEach(b => b.classList.toggle('on', +b.dataset.r <= n));
rateBtns.forEach(b => {
  b.addEventListener('mouseenter', () => previewRate(+b.dataset.r));
  b.addEventListener('click', () => {
    const h = state.hints[state.idx];
    if (h.rating != null || !isSolved()) return;
    h.rating = +b.dataset.r;
    saveProgress();
    sendRating(state.idx);
    renderRating();
  });
});
document.getElementById('rateStars').addEventListener('mouseleave', () => previewRate(0));
// leaving the page is the moment a give-up happens, so record progress then
document.addEventListener('visibilitychange', () => { if (document.hidden) sendPlay(); });
window.addEventListener('pagehide', () => sendPlay());

// ------------------------------------------------------------- solve timer
// Active play time: starts once the board is uncovered (boardReady), pauses while the page is hidden
// or another puzzle is on screen, and stops at the move that places the last
// piece. Kept per puzzle in hints.time, so it's saved with the rest of progress.
let timerFrom = null;                  // performance.now() when the current stretch began
function timerOf(idx) {
  const h = state.hints[idx];
  if (!h.time) h.time = { ms: 0, started: false, done: false };
  return h.time;
}
function timerNow(idx = state.idx) {
  const t = timerOf(idx);
  return t.ms + (idx === state.idx && timerFrom !== null ? performance.now() - timerFrom : 0);
}
function timerPause() {
  if (timerFrom === null) return;
  timerOf(state.idx).ms += performance.now() - timerFrom;
  timerFrom = null;
}
function timerResume() {
  const t = timerOf(state.idx);
  if (t.started && !t.done && !document.hidden && timerFrom === null) timerFrom = performance.now();
}
function timerOnMove() {
  stopIntroHops();
  if (NOKEEP) return;
  const t = timerOf(state.idx);
  if (t.done || isSolved()) return;
  const h = state.hints[state.idx];
  h.moves = (h.moves || 0) + 1;                // every board change until it's solved
  timerStart();                                 // a move before the board was ready
  state.lastMoveMs = timerNow();
}
function timerStart() {
  if (NOKEEP) return;
  const t = timerOf(state.idx);
  if (t.started || t.done || isSolved()) return;
  t.started = true; timerResume(); renderTimer();   // the pill starts ticking
  sendPlay();                                   // the play's row starts here
}
function timerStop(atMs) {
  const t = timerOf(state.idx);
  if (t.done || !t.started) return;
  t.ms = atMs != null ? atMs : timerNow();
  t.done = true;
  timerFrom = null;
  renderTimer();
}
function fmtTime(ms) {
  const s = Math.floor(ms / 1000), hh = Math.floor(s / 3600), mm = Math.floor(s / 60) % 60;
  const ss = String(s % 60).padStart(2, '0');
  return hh ? `${hh}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}
// the header pill: shown or folded away at the player's choice (remembered)
const TIMER_SHOWN_KEY = 'danagram_timer_shown';
let timerTick = null, lastTimerFit = '';
function renderTimer() {
  const btn = document.getElementById('timerBtn');
  const open = !!store.get(TIMER_SHOWN_KEY);
  btn.classList.toggle('open', open);
  btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  btn.setAttribute('aria-label', open ? 'Hide timer' : 'Show timer');
  const t = timerOf(state.idx);
  const text = isSolved() && !t.started ? '–:––' : fmtTime(timerNow());
  document.getElementById('timerText').textContent = text;
  btn.classList.toggle('long', text.length > 5);
  // refit the date line only when the pill's size changes, not on every tick —
  // rebuilding it would swap out the ‹ › buttons under a finger
  const fit = (open ? 'open' : 'shut') + text.length;
  if (fit !== lastTimerFit) { lastTimerFit = fit; fitDailyLine(); }
  clearInterval(timerTick); timerTick = null;
  if (open && t.started && !t.done) timerTick = setInterval(renderTimer, 500);
}
document.getElementById('timerBtn').addEventListener('click', () => {
  store.set(TIMER_SHOWN_KEY, !store.get(TIMER_SHOWN_KEY));
  renderTimer();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) timerPause(); else { timerResume(); renderTimer(); }
});

// ------------------------------------------------------------ success card
function openWinCard() {
  state.drag = null;
  try { board.releasePointerCapture && board.releasePointerCapture(); } catch (err) {}
  const fb = document.getElementById('shareFallback');
  fb.classList.remove('show'); fb.value = '';
  document.getElementById('shareNote').classList.remove('show');
  renderShare();
  renderRating();
  startCountdown();
  renderNote();
  document.getElementById('overlay').classList.add('show');
}

document.getElementById('closeCard').addEventListener('click', () => {
  document.getElementById('overlay').classList.remove('show');
  stopCountdown();
});

// --------------------------------------------------------------- controls
function updateMeta() {
  const solved = state.found[state.idx].size > 0;
  document.getElementById('puzzleLabel').innerHTML =
    `Puzzle ${state.idx + 1} of ${PUZZLES.length}` + (solved ? ' <span class="solved">✓</span>' : '');
}

function deepCells(cellsPerPiece) {
  return cellsPerPiece.map(pc => pc.map(c => c.slice()));
}
function saveSession() {
  if (!state.pieces.length) return;
  state.sessions[state.idx] = {
    cells: state.pieces.map(p => p.cells.map(c => c.slice())),
    undo: state.undo.map(deepCells),
    redo: state.redo.map(deepCells),
  };
}

function loadPuzzle(idx, withHops = false) {
  stopIntroHops();
  if (state.pieces.length) sendPlay();           // update the row of the puzzle we're leaving
  saveSession();                                 // preserve the puzzle we're leaving
  cancelScore();                                 // a pending score belongs to that puzzle
  timerPause();                                  // and so does the running clock
  state.idx = (idx + PUZZLES.length) % PUZZLES.length;
  state.mode = 'free';
  const P = PUZZLES[state.idx];
  if (typeof applyBoardTheme === 'function') applyBoardTheme(document.getElementById('boardWrap'), P.theme, P.customTheme);
  state.pieces = P.pieces.map((p, i) => ({
    letters: p.letters,
    paint: p.paint,
    cells: p.cells.map(c => c.slice()),
    color: OCOLORS[
      P.pieces.filter((q, j) => j < i && q.letters.length > 1).length % OCOLORS.length],
  }));
  setSelected(null); clearGhost(); clearBadges(); clearScribbles();

  const sess = state.sessions[state.idx];
  if (sess && sess.cells.length === state.pieces.length) {   // returning → restore progress
    state.pieces.forEach((p, i) => { p.cells = sess.cells[i].map(c => c.slice()); });
    state.undo = sess.undo.map(deepCells);
    state.redo = sess.redo.map(deepCells);
  } else {                                       // first visit → the puzzle's starting position
    state.undo = []; state.redo = [];
    startPosition();
    saveProgress();
  }

  buildTiles();
  metrics();
  positionTiles();
  updateUndoButtons();
  updateMeta();
  updateSuper();
  timerResume();
  renderTimer();
  setMsg('Drag a piece, or tap it then tap a destination. Double-tap empty space to undo.');
  lastLines = targetLines();
  setTimeout(() => boardReady(withHops), 0);    // after any card the caller puts up
}

document.getElementById('prevBtn').addEventListener('click', () => !state.busy && loadPuzzle(state.idx - 1));
document.getElementById('nextBtn').addEventListener('click', () => !state.busy && loadPuzzle(state.idx + 1));
// Every player starts from the same position, like a newspaper puzzle: a puzzle's
// own start (P.start: cells per piece, on the 6×6 board) if it has one, otherwise a
// scramble seeded by the puzzle itself.
function seededRand(seed) {                      // mulberry32
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// From #34 (Nov 10 2026) a seeded start shows no words; earlier days keep the
// starts players already have.
const CLEAN_START_FROM = 33;
function startPosition() {
  const P = PUZZLES[state.idx];
  if (Array.isArray(P.start) && P.start.length === state.pieces.length) {
    state.pieces.forEach((p, i) => { p.cells = P.start[i].map(c => c.slice()); });
    state.revealed = false;
    return;
  }
  scramble(seededRand(parseInt(puzzleHash(state.idx), 16)), state.idx >= CLEAN_START_FROM);
}

// Shuffle the current arrangement with random legal moves — one undo reverts it.
function doShuffle() {
  if (state.busy) return;
  setSelected(null); clearGhost();
  if (!isSolved()) { const h = state.hints[state.idx]; h.shuffles = (h.shuffles || 0) + 1; }
  const orig = snapshot();
  scramble();                                    // same packed-into-the-4×4 randomization
                                                   // used to set up a fresh puzzle
  const moves = {};
  state.pieces.forEach((p, i) => { moves[i] = p.cells.map(c => c.slice()); });
  restore(orig);                                 // rewind, then commit as a single undo step
  commit(moves, SHUFFLE_SCORE_DELAY);
  setMsg('Shuffled.');
  told('shuffle');
}
document.getElementById('shuffleBtn').addEventListener('click', doShuffle);

// Spread single tiles out to the perimeter, leaving the ominos in the middle.
function doSpread() {
  if (state.busy) return;
  setSelected(null); clearGhost();
  const N = 6;
  const isPerim = (r, c) => r === 0 || c === 0 || r === N - 1 || c === N - 1;
  const perim = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (isPerim(r, c)) perim.push([r, c]);

  const used = new Set();
  state.pieces.forEach(p => { if (p.cells.length > 1) p.cells.forEach(([r, c]) => used.add(key(r, c))); });

  const moves = {};
  // singles already on the perimeter claim their spot first (they tend to stay),
  // then inner singles fill the nearest remaining edge cells
  const order = state.pieces
    .map((p, i) => ({ p, i }))
    .filter(o => o.p.cells.length === 1)
    .sort((a, b) => (isPerim(b.p.cells[0][0], b.p.cells[0][1]) ? 1 : 0) -
                    (isPerim(a.p.cells[0][0], a.p.cells[0][1]) ? 1 : 0));
  order.forEach(({ p, i }) => {
    const [sr, sc] = p.cells[0];
    let best = null, bd = Infinity;
    for (const [r, c] of perim) {
      if (used.has(key(r, c))) continue;
      const d = Math.abs(r - sr) + Math.abs(c - sc);
      if (d < bd) { bd = d; best = [r, c]; }
    }
    if (!best) best = [sr, sc];
    used.add(key(best[0], best[1]));
    moves[i] = [best.slice()];
  });
  state.pieces.forEach((p, i) => { if (!(i in moves)) moves[i] = p.cells.map(c => c.slice()); });
  commit(moves);                                 // current state unchanged → single undo reverts
  setMsg('Singles pushed to the edges — try placing the ominos first.');
  told('scatter');
}
document.getElementById('spreadBtn').addEventListener('click', doSpread);

// Shift toward an edge of the 6×6 board. Rows move whole (columns, for a sideways
// swipe), and a piece that spans rows ties them together into a band. Each swipe
// does the first of these that applies:
//   1. nothing touches that edge → everything steps one space;
//   2. the band touching the edge wraps to the far side (wrapEdgeBand).
// Nothing falls into a gap on its own: an empty row travels with the rest.
// One shift = one undo step.
function doShiftAll(dr, dc) {
  if (state.busy) return;
  setSelected(null); clearGhost();
  const N = 6;
  const horiz = dc !== 0, s = horiz ? dc : dr;
  // positions along the shift axis, counted so the target edge is N-1
  const pos = ([r, c]) => { const a = horiz ? c : r; return s > 0 ? a : N - 1 - a; };
  const step = ([r, c], d) => horiz ? [r, c + d * s] : [r + d * s, c];  // d steps toward the edge
  const lines = state.pieces.map(p => p.cells.map(pos));
  const moves = {};

  if (Math.max(...lines.flat()) < N - 1) {
    state.pieces.forEach((p, i) => { moves[i] = p.cells.map(c => step(c, 1)); });
  } else if (!wrapEdgeBand(lines, step, moves)) {
    playVerdict(state.pieces.flatMap(p => p.tiles.map(t => t.querySelector('.letter'))), false);
    setMsg('No room to wrap that way.', '');
    return;
  }
  commit(moves);
  setMsg('');
  told('swipe');
}

// doShiftAll step 2: the band of rows touching the edge wraps to the far side.
// Everything else moves toward the edge together, one space or as few more as it
// takes to make room, and the band drops in from the far side until any of its
// tiles meets a tile (never lower than the lowest of them). Fills `moves`; false
// if the band is the whole board, or holds every tile and is too deep to land
// clear of where it was (it would only step backwards).
function wrapEdgeBand(lines, step, moves) {
  const N = 6;
  let top = N - 1;                             // the band is rows top..N-1
  for (let grew = true; grew; ) {
    grew = false;
    lines.forEach(ls => {
      const lo = Math.min(...ls);
      if (Math.max(...ls) >= top && lo < top) { top = lo; grew = true; }
    });
  }
  if (top === 0) return false;
  const band = lines.map(ls => Math.min(...ls) >= top);
  const at = (i, d) => state.pieces[i].cells.map(c => step(c, d));
  const rest = lines.flatMap((ls, i) => band[i] ? [] : ls);
  if (!rest.length && 2 * (N - top) > N) return false;
  for (let k = 1; ; k++) {
    const occ = new Set();
    state.pieces.forEach((p, i) => { if (!band[i]) at(i, k).forEach(([r, c]) => occ.add(key(r, c))); });
    // d = how far the band moves toward the edge: -top puts its first row on the far
    // edge; its last row may go no lower than the lowest tile of the rest
    const floor = rest.length ? Math.max(...rest) + k : N - 1 - top;
    const fits = d => N - 1 + d <= floor && state.pieces.every((p, i) =>
      !band[i] || at(i, d).every(([r, c]) => !occ.has(key(r, c))));
    let d = -top;
    if (!fits(d)) continue;
    while (fits(d + 1)) d++;
    state.pieces.forEach((p, i) => { moves[i] = at(i, band[i] ? d : k); });
    return true;
  }
}

// Internal only (no UI): kept so tooling/tests can view the packed 4×4 window.
function setMode(mode) {
  if (state.busy || mode === state.mode) return;
  if (mode === 'strict') {
    const off = 1;
    const outside = state.pieces.some(p =>
      p.cells.some(([r, c]) => r < off || c < off || r >= off + 4 || c >= off + 4));
    if (outside) return;
    shiftAll(-1);
  } else {
    shiftAll(1);
  }
  state.mode = mode;
  setSelected(null); clearGhost(); clearHistory();
  metrics(); positionTiles();
}

window.addEventListener('resize', () => { metrics(); positionTiles(); clearBadges(); clearScribbles(); layoutDrawer(); });

// ------------------------------------------------------------------ the daily
function dailyIdx() { return puzzleForDay(dayIndex()); }
function seasonOver() { return !DAY_PUZZLE.has(dayIndex()) && genIndexForDay(dayIndex()) >= DAILY_COUNT; }

// Today's puzzle, or yesterday's: the chevrons step one day back and return.
function shownDay() { return dayIndex() - (state.dayBack && dayIndex() > 0 ? 1 : 0); }
function renderDaily() {
  if (isCustom(state.idx)) {
    const today = '<a class="day-link" href="' + (STARTER ? './' : location.pathname) + '">Today’s Danagram ›</a>';
    const { title, note } = CUSTOM_TEXT;
    const name = t => `<button class="day-title" id="customInfo"${note || title ? '' : ' disabled'}>` +
      `<b>${escHtml(t)}</b>${note ? ' <span class="info-i" aria-hidden="true">i</span>' : ''}</button>`;
    const own = STARTER ? 'Starter puzzle' : title || 'Custom puzzle';
    dailyLines = { full: name(own) + ' · ' + today,
                   short: name(STARTER ? 'Starter' : title || 'Custom') + ' · ' + today };
    fitDailyLine();
    return;
  }
  const back = state.dayBack && dayIndex() > 0;
  const day = new Date();
  if (back) day.setDate(day.getDate() - 1);
  const line = date =>
    (!back && dayIndex() > 0
      ? '<button class="day-nav" id="dayPrev" aria-label="Play yesterday’s puzzle">‹</button>' : '') +
    `<b>#${shownDay() + 1}</b> · ${date}` +
    (!back && seasonOver() ? ' · last one for now' : '') +
    (back ? '<button class="day-nav" id="dayNext" aria-label="Back to today’s puzzle">›</button>' : '');
  const shortDate = day.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  // a calendar puzzle keeps its title in the line (the intro card shows only once);
  // tapping it brings the card back
  const P = PUZZLES[puzzleForDay(shownDay())];
  if (P && P.scheduled && P.title) {
    const name = `<button class="day-title" id="dayInfo"><b>${escHtml(P.title)}</b></button>`;
    dailyLines = { full: line(name + ' · ' + shortDate), short: line(name) };
  } else dailyLines = {
    full: line(day.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })),
    short: line(shortDate),
  };
  fitDailyLine();
}
// The full date unless the open timer pill (top left) would touch it; then "Wed, Sep 30".
let dailyLines = null;
function fitDailyLine() {
  if (!dailyLines) return;
  const el = document.getElementById('dailyLine');
  el.innerHTML = dailyLines.full;
  const btn = document.getElementById('timerBtn');
  if (!btn.classList.contains('open')) return;
  // the pill hangs under ☰ (top right) and grows leftward: where its left edge ends
  // up once fully open (it may still be animating)
  const pillLeft = btn.getBoundingClientRect().right - (8 + 16 + 5 +
                   document.getElementById('timerText').scrollWidth + 8 + 2);
  const r = document.createRange(); r.selectNodeContents(el);
  if (r.getBoundingClientRect().right > pillLeft - 8) el.innerHTML = dailyLines.short;
}
window.addEventListener('resize', fitDailyLine);
document.getElementById('dailyLine').addEventListener('click', e => {
  if (e.target.closest('#customInfo')) { showIntro(); return; }
  if (e.target.closest('#dayInfo')) { showIntro(PUZZLES[puzzleForDay(shownDay())]); return; }
  const b = e.target.closest('.day-nav');
  if (!b || state.busy) return;
  state.dayBack = b.id === 'dayPrev';
  renderDaily();
  loadPuzzle(puzzleForDay(shownDay()));
});

function msToMidnight() {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next - now;
}
function fmtCountdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}` +
         `:${String(s % 60).padStart(2, '0')}`;
}
let countdownTimer = null;
function startCountdown() {
  stopCountdown();
  const el = document.getElementById('nextIn');
  if (!el) return;
  if (STARTER) {
    el.innerHTML = '<a class="btn primary to-today" href="./">Try today’s Danagram</a>';
    el.classList.add('show');
    return;
  }
  const tick = () => {
    if (seasonOver()) { el.textContent = 'That’s the last puzzle of the season — more soon.'; return; }
    el.textContent = 'Next Danagram in ' + fmtCountdown(msToMidnight());
  };
  tick();
  el.classList.add('show');
  countdownTimer = setInterval(tick, 1000);
}
function stopCountdown() {
  if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
  const el = document.getElementById('nextIn');
  if (el) el.classList.remove('show');
}

// ------------------------------------------------------------- how to play
const HELP_SEEN = 'danagram_help_seen';
function showHelpPage(n) {
  [1, 2, 3].forEach(k =>
    document.getElementById('helpPage' + k).classList.toggle('active', k === n));
}
function showHelp() {
  document.getElementById('helpOverlay').classList.add('show');
  showHelpPage(1);
}
// The first time help is closed, the menu opens for a moment with its ? lit up,
// then folds away: that's where help lives.
function hideHelp() {
  const ov = document.getElementById('helpOverlay');
  const first = !store.get(HELP_SEEN) && ov.classList.contains('show');
  store.set(HELP_SEEN, 1);
  ov.classList.remove('show');
  if (!first) return;
  const help = document.getElementById('helpBtn');
  setTimeout(() => {
    setMenu(true);
    help.classList.add('landed');
    setTimeout(() => { help.classList.remove('landed'); setMenu(false); }, 1400);
  }, 250);
}
document.getElementById('helpBtn').addEventListener('click', () => { setMenu(false); showHelp(); });

// ------------------------------------------------------------- feedback
// "Have feedback?" (win card, last help page) opens a heads-up first: the form
// is a Google Form, in a new tab, so the game stays where it was.
const feedbackOv = document.getElementById('feedbackOverlay');
document.querySelectorAll('.feedback-link').forEach(b =>
  b.addEventListener('click', () => feedbackOv.classList.add('show')));
document.getElementById('feedbackCancel').addEventListener('click', () => feedbackOv.classList.remove('show'));
document.getElementById('feedbackGo').addEventListener('click', () => feedbackOv.classList.remove('show'));
feedbackOv.addEventListener('click', e => { if (e.target === feedbackOv) feedbackOv.classList.remove('show'); });

// ------------------------------------------------- the New Year's note
// The first puzzle a player finishes from Jan 1 to 7, 2027 brings an envelope, sitting
// on the win card; a tap opens it to Dave's letter. It waits there until it's opened, and
// after that it's a small link on the win card for the rest of the week.
// ?note=1 brings it on any date, without using it up.
const NOTE_KEY = 'danagram_note_2027';           // 'due' once earned, 'read' once opened
const NOTE_PREVIEW = /[?&]note=1/.test(location.search || '');
const noteOv = document.getElementById('noteOverlay');
function noteSeason() {
  const d = new Date();
  return !STARTER && !NOKEEP && d.getFullYear() === 2027 && d.getMonth() === 0 && d.getDate() <= 7;
}
function noteEarned() {
  if (noteSeason() && !store.get(NOTE_KEY)) store.set(NOTE_KEY, 'due');
}
function renderNote() {
  const at = NOTE_PREVIEW ? 'due' : noteSeason() && store.get(NOTE_KEY);
  const perch = document.getElementById('notePerch');
  perch.hidden = at !== 'due';
  perch.style.visibility = '';
  document.getElementById('winWrap').classList.toggle('perched', !perch.hidden);
  document.getElementById('noteAgain').hidden = at !== 'read';
}
// the flap swings up, the letter slides out, and then it fills the card
function openEnvelope() {
  if (noteOv.classList.contains('show')) return;
  if (!NOTE_PREVIEW) store.set(NOTE_KEY, 'read');
  document.getElementById('notePerch').style.visibility = 'hidden';   // it's the one opening
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { showLetter(); return; }
  noteOv.classList.remove('open');
  document.getElementById('noteEnvelope').hidden = false;
  document.getElementById('noteLetter').hidden = true;
  noteOv.classList.add('show');
  setTimeout(() => { if (noteOv.classList.contains('show')) showLetter(); }, 1400);
}
function showLetter() {
  document.getElementById('noteEnvelope').hidden = true;
  document.getElementById('noteLetter').hidden = false;
  noteOv.classList.add('show', 'open');
  const body = document.getElementById('noteBody');
  body.scrollTop = 0;
  body.focus({ preventScroll: true });
  noteMore();
}
// the bottom edge fades while there's more to read
function noteMore() {
  const b = document.getElementById('noteBody');
  b.classList.toggle('more', b.scrollHeight - b.clientHeight - b.scrollTop > 4);
}
function closeNote() {                           // back to the win card, which never left
  noteOv.classList.remove('show');
  renderNote();
}
document.getElementById('notePerch').addEventListener('click', openEnvelope);
document.getElementById('noteBody').addEventListener('scroll', noteMore, { passive: true });
window.addEventListener('resize', noteMore);
document.getElementById('noteClose').addEventListener('click', closeNote);
document.getElementById('noteShare').addEventListener('click', closeNote);     // the win card is the share card
document.getElementById('noteAgain').addEventListener('click', showLetter);
noteOv.addEventListener('click', e => { if (e.target === noteOv) closeNote(); });

// ---------------------------------------------------------------- the menu
function setMenu(open) {
  const m = document.getElementById('menu');
  if (m.classList.contains('open') === open) return;   // no change: touch nothing (see below)
  m.classList.toggle('open', open);
  document.getElementById('menuBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
  document.getElementById('menuBtn').setAttribute('aria-label', open ? 'Close menu' : 'Menu');
  fitDailyLine();
}
document.getElementById('menuBtn').addEventListener('click', () =>
  setMenu(!document.getElementById('menu').classList.contains('open')));
// A tap anywhere else folds it, on click rather than pointerdown, and only if it's
// open. iOS cancels a tap's click if the page changes as the touch starts (it
// takes it for a hover), so redrawing on every pointerdown broke every button.
document.addEventListener('click', e => {
  const t = e.target;
  if (document.getElementById('menu').classList.contains('open') &&
      !(t && t.closest && t.closest('#menu, [data-keep-menu]'))) setMenu(false);
}, true);
document.getElementById('closeHelp').addEventListener('click', hideHelp);
document.getElementById('closeHelp2').addEventListener('click', hideHelp);
document.getElementById('closeHelp3').addEventListener('click', hideHelp);
document.getElementById('helpClose').addEventListener('click', hideHelp);
document.getElementById('toTipsBtn').addEventListener('click', () => showHelpPage(2));
document.getElementById('toPage1Btn').addEventListener('click', () => showHelpPage(1));
document.getElementById('toPage3Btn').addEventListener('click', () => showHelpPage(3));
document.getElementById('toPage2Btn').addEventListener('click', () => showHelpPage(2));
document.getElementById('helpOverlay').addEventListener('click', (e) => {
  if (e.target.id === 'helpOverlay') hideHelp();
});

// --------------------------------------------------------------------- init
// ?dev=1 keeps the puzzle nav visible for playtesting the whole bank
const DEV = typeof location !== 'undefined' && /[?&]dev=1/.test(location.search || '');
if (!DEV) {
  // hide the whole nav row, not just its contents, or its margin still takes room
  const meta = document.querySelector('.meta');
  if (meta) meta.style.display = 'none';
}
if (!NOKEEP) restoreProgress();
if (TUTORIAL) store.set(HELP_SEEN, 1);           // the tutorial is the how-to; it starts itself
// a scheduled daily with a title or note: show it once, on the first visit
const introFirst = (() => {
  const P = PUZZLES[dailyIdx()];
  return CUSTOM_IDX < 0 && !DEV && P && P.scheduled && (P.title || P.note) && !state.sessions[dailyIdx()];
})();
if (CUSTOM_IDX >= 0) state.idx = CUSTOM_IDX;     // so renderDaily shows the custom line
if (!TUTORIAL) {
  renderDaily();
  loadPuzzle(CUSTOM_IDX >= 0 ? CUSTOM_IDX : DEV ? 0 : dailyIdx(), true);
}
// a custom puzzle with a title or note opens with the creator's card (then help, if new)
function showIntro(P = PUZZLES[state.idx]) {
  const scheduled = !!(P && P.scheduled);
  document.querySelector('.intro-kicker').textContent =
    scheduled ? 'Today’s Danagram' : 'A Danagram made by a player';
  document.getElementById('introTitle').textContent =
    (scheduled ? P.title : CUSTOM_TEXT.title) || (scheduled ? 'Danagram #' + dayNumber(state.idx) : 'Custom Danagram');
  const note = document.getElementById('introNote');
  note.textContent = scheduled ? P.note : CUSTOM_TEXT.note;
  note.hidden = !note.textContent;
  document.getElementById('introOverlay').classList.add('show');
}
document.getElementById('introPlay').addEventListener('click', () => {
  document.getElementById('introOverlay').classList.remove('show');
  if (!store.get(HELP_SEEN)) showHelp();
});
if (NOTE_PREVIEW && !TUTORIAL && isSolved()) {    // solved already: straight to the win card
  document.getElementById('cardTitle').textContent = 'Congratulations!';
  document.getElementById('cardBody').textContent = '';
  openWinCard();
}
if (TUTORIAL) { /* tutorial/tutorial.js takes it from here */ }
else if (ARRANGE) setupArrange();
else if (PREVIEW) setupPreview();
else if (PREVIEW_INTRO) setupIntroPreview();
else if (isCustom(state.idx) && (CUSTOM_TEXT.title || CUSTOM_TEXT.note)) showIntro();
else if (introFirst) showIntro();
else if (!store.get(HELP_SEEN)) showHelp();

function setupArrange() {
  const say = () => setMsg(arrangeTouched
    ? 'This is where players will start. Drag, shuffle, undo: it’s all the game’s controls.'
    : 'Players get a random start. Move any piece to set your own.');
  say();
  // untouched: a fresh random layout every few seconds (not undoable, not a move)
  setInterval(() => {
    if (arrangeTouched || state.busy || state.drag || state.sel || document.hidden) return;
    scramble();
    positionTiles();
  }, 2600);
  window.addEventListener('message', e => {
    if (e.source !== window.parent || !e.data || e.data.type !== 'danagram-arrange-reset') return;
    arrangeTouched = false;                      // back to a random start
    PUZZLES[state.idx].start = null;
    clearHistory(); setSelected(null); clearGhost();
    startPosition(); positionTiles(); say();
  });
  let said = arrangeTouched;
  document.addEventListener('pointerup', () => {   // the first move changes the caption
    setTimeout(() => { if (arrangeTouched && !said) { said = true; say(); } postArrange(); }, 50);
  });
  window.addEventListener('resize', postArrange);
  // the Create page's Colors, live: the theme, each piece's paint, which mode to
  // show, and whether a tap paints (the page says which piece) rather than moves
  let brush = false;
  window.addEventListener('message', e => {
    if (e.source !== window.parent || !e.data || e.data.type !== 'danagram-colours') return;
    const P = PUZZLES[state.idx], code = e.data.paints || '';
    P.theme = e.data.theme; P.customTheme = e.data.customTheme;
    state.pieces.forEach((p, i) => { p.paint = PAINT[code[i]] || undefined; P.pieces[i].paint = p.paint; styleTiles(p); });
    forceDark = typeof e.data.dark === 'boolean' ? e.data.dark : null;
    applyTheme();
    if (typeof applyBoardTheme === 'function') applyBoardTheme(document.getElementById('boardWrap'), P.theme, P.customTheme);
    if (!!e.data.brush !== brush) {
      brush = !!e.data.brush;
      if (brush) { setSelected(null); clearGhost(); }
      if (brush) setMsg('Tap pieces to paint them.'); else say();
    }
  });
  const wrap = document.getElementById('boardWrap');
  ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'dblclick'].forEach(ev =>
    wrap.addEventListener(ev, e => { if (brush) { e.stopPropagation(); e.preventDefault(); } }, true));
  wrap.addEventListener('click', e => {
    if (!brush) return;
    e.stopPropagation();
    const tile = e.target.closest('.tile');
    if (tile) window.parent.postMessage({ type: 'danagram-paint', piece: +tile.dataset.pi }, '*');
  }, true);
  postArrange();
}
