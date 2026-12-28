// The tutorial: danagram.fun/tutorial, and #1–#7 for each step (danagram.fun/tutorial#4).
// It's the real game, one idea at a time. A speech bubble above the board talks you
// through each step, rings show where to tap, and ‹ Back · End tutorial · Next ›
// stand where the game's buttons go. Nothing is saved or sent (game.js: NOKEEP);
// the game's own scoring, word bank and Grid Check do the work, switched on step by
// step through game.js's HOOKS.
(() => {
// ----------------------------------------------------------------- puzzles
// None of these is ever a daily (tools/retired.txt). Cells are [row, col] of the
// answer; starts are [row, col] on the 6×6 board (the answer's 4×4 is rows 1–4,
// columns 1–4).
// step 1: it solves itself
const DEMO = {"solution":["show","none","open","west"],"pieces":[
  {"cells":[[0,1],[0,2],[1,2],[2,2]],"letters":"hone"},
  {"cells":[[3,1],[3,2],[3,3]],"letters":"est"},
  {"cells":[[1,3],[2,3]],"letters":"en"},
  {"cells":[[0,0],[1,0]],"letters":"sn"},
  {"cells":[[1,1],[2,1]],"letters":"op"},
  {"cells":[[0,3]],"letters":"w"},
  {"cells":[[3,0]],"letters":"w"},
  {"cells":[[2,0]],"letters":"o"}],"numSolutions":1,"solutionWords":["hope","none","ones","open","show","snow","went","west"]};
// The main puzzle: WORD on top, as a W, an O and an RD (pieces 0, 1, 2).
const MAIN = {"solution":["word","area","scar","part"],"pieces":[
  {"cells":[[0,0]],"letters":"w"},
  {"cells":[[0,1]],"letters":"o"},
  {"cells":[[0,2],[0,3]],"letters":"rd"},
  {"cells":[[1,1],[2,1],[2,2],[2,3]],"letters":"rcar"},
  {"cells":[[1,0],[2,0],[3,0],[3,1]],"letters":"aspa"},
  {"cells":[[3,2],[3,3]],"letters":"rt"},
  {"cells":[[1,2]],"letters":"e"},
  {"cells":[[1,3]],"letters":"a"}],"numSolutions":1,"solutionWords":["area","dart","orca","part","rear","scar","wasp","word"]};
const MAIN_START = [[[1,1]],[[1,2]],[[1,3],[1,4]],[[3,2],[4,2],[4,3],[4,4]],[[2,0],[3,0],[4,0],[4,1]],[[2,3],[2,4]],[[3,4]],[[2,1]]];      // step 3: WORD in the top row, the rest scrambled
// step 4: a board a few swaps short of the one the Grid Check sorts, the swaps (each a
// piece and where its first tile goes), and a word the check circles that runs the
// other way in the answer
const CHECK = {
  start: [[[2,3]],[[1,3]],[[4,3],[4,4]],[[2,2],[3,2],[3,3],[3,4]],[[2,1],[3,1],[4,1],[4,2]],[[1,1],[1,2]],[[1,4]],[[2,4]]],
  moves: [[0,[1,4]],[1,[2,4]]],
  points: 6,
  example: { line: 7, text: 'See <b>WORD</b>? It’s <strong>circled</strong>, because WORD is in the solution. But there it <strong>runs across, not down</strong>, and it uses <strong>the R of the RD</strong>.' },
};

const STEPS = [null,
  { title: 'The Game and Your Goal', run: stepGoal },
  { title: 'Moving Tiles', run: stepMoving },
  { title: 'Finding Words', run: stepWords },
  { title: 'Grid Check', run: stepCheck },
  { title: 'Helpful Buttons', run: stepButtons },
  { title: 'Gestures', run: stepGestures },
  { title: 'The Menu', run: stepMenu },
];
const LAST = STEPS.length - 1;
const TODAY = './', STARTER_URL = 'starter/';    // from the site root (the page's <base>)

// ------------------------------------------------------------- the page
const root = document.documentElement;
root.classList.add('tutorial');
const bubble = document.createElement('div');
bubble.id = 'tutBubble';
bubble.dataset.keepMenu = '1';                     // tapping it leaves the menu open (step 7)
bubble.setAttribute('aria-live', 'polite');
bubble.innerHTML = '<div class="tb-text"></div><div class="tb-buttons" hidden></div>' +
                   '<span class="tb-more" aria-hidden="true">›</span>';
const slot = document.createElement('div');
slot.id = 'tutSay';
slot.appendChild(bubble);
document.getElementById('boardWrap').before(slot);
const nav = document.createElement('div');
nav.id = 'tutNav';
nav.dataset.keepMenu = '1';
nav.innerHTML = '<button class="btn" id="tutBack">‹ Back</button>' +
                '<button class="btn" id="tutEnd">End tutorial</button>' +
                '<button class="btn" id="tutNext">Next ›</button>';
document.querySelector('.actions').after(nav);
['tutBack', 'tutEnd', 'tutNext'].forEach(id => wirePress(document.getElementById(id), document.getElementById(id)));

// puzzles join the game's list (and its per-puzzle state) at the end
const freshHints = () => ({ seen: [], crossings: [], charge: 0, spent: 0,
                            found: [], inList: [], outList: [], history: [] });
function addPuzzle(P) {
  PUZZLES.push(P); state.found.push(new Set()); state.hints.push(freshHints());
  return PUZZLES.length - 1;
}
const IDX = {
  demo: addPuzzle(DEMO),
  main: addPuzzle(MAIN),
  // step 2: just the top row's three pieces
  word: addPuzzle({ solution: MAIN.solution, pieces: MAIN.pieces.slice(0, 3),
                    numSolutions: 1, solutionWords: [] }),
};
// the game counts the answers' words even if they leave the word list
[DEMO, MAIN].forEach(P => Solver.wordsOf(P.solution).forEach(w => {
  if (!WORDSET.has(w)) { WORDSET.add(w); WORDS.push(w); }
}));

// a fresh copy of a puzzle, from a given start (cells per piece on the 6×6 board)
function load(idx, start) {
  state.busy = false;
  state.pieces = [];                               // so loadPuzzle keeps nothing of the last board
  delete state.sessions[idx];
  state.hints[idx] = freshHints();
  state.found[idx] = new Set();
  PUZZLES[idx].start = start ? start.map(cs => cs.map(c => c.slice())) : null;
  loadPuzzle(idx);
  lastLines = targetLines();
}
const at = (r, c) => occupancy().get(key(r, c));    // board cell → {pi, ci}
const letterEl = (r, c) => { const h = at(r, c); return h && state.pieces[h.pi].tiles[h.ci].querySelector('.letter'); };
// the letters of one of the 4×4's lines (0–3 rows, 4–7 columns)
const lineEls = i => lineCells(i).map(([r, c]) => letterEl(r + 1, c + 1));
function lock(on) { board.classList.toggle('tut-lock', on); }

// what's on the board counts as already made: no points for it later
function countBoard(h) {
  const w = targetLines(), ok = w.map(x => !!x && WORDSET.has(x));
  w.forEach((x, i) => { if (ok[i] && !h.seen.includes(x)) { h.seen.push(x); h.found.unshift(x); } });
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    if (!ok[r] || !ok[4 + c]) continue;
    const k = [w[r] + ':' + c, w[4 + c] + ':' + r].sort().join('|');
    if (!h.crossings.includes(k)) h.crossings.push(k);
  }
  lastLines = w;
}

// --------------------------------------------------- the bubble and its taps
// The bubble talks about one thing at a time and points at it. say()'s options:
//   more     wait for a tap on the bubble (or Next) before going on
//   at       what it's about, for the tail to point at: an element's id, an element,
//            a board cell [row, col] (or between cells), or a function giving one
//   float    sit beside that, above or below it (where there's room), not in the
//            bubble's own place above the board
//   center   in front of the middle of the board, no tail (a hello)
//   lit      lines of the 4×4 (0–3 rows, 4–7 columns) to keep bright; the rest fades
//   spot     like at: everything but this darkens
//   after    the sentence so far: shown softer, with the text carrying on from it
//   buttons  [{label, href, primary}]
let onBubble = null, said = {};
function advance() {
  if (!onBubble) return false;
  const f = onBubble; onBubble = null; updateNav(); f();
  return true;
}
bubble.addEventListener('click', e => { if (!e.target.closest('a, button')) advance(); });
function say(text, o = {}) {
  said = o;
  const t = bubble.querySelector('.tb-text');
  t.innerHTML = o.after ? `<p><span class="tb-said">${o.after}</span> <span class="tb-new">${text}</span></p>`
                        : (Array.isArray(text) ? text : [text]).map(p => `<p>${p}</p>`).join('');
  const b = bubble.querySelector('.tb-buttons');
  b.hidden = !o.buttons;
  b.innerHTML = (o.buttons || []).map(x =>
    `<a class="btn ${x.primary ? 'primary' : 'ghost'}" href="${x.href}">${x.label}</a>`).join('');
  bubble.classList.toggle('more', !!o.more);
  onBubble = null;
  light(o.lit);
  spot(o.spot);
  place();
  setTimeout(() => { if (said === o) { place(); spot(o.spot); } }, 380);   // after a drawer or menu has moved
  const fresh = o.after ? t.querySelector('.tb-new') : t;
  if (fresh.animate) fresh.animate([{ opacity: 0, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }],
                           { duration: 260, easing: 'ease-out' });
}
function rectOf(x) {
  if (typeof x === 'function') x = x();
  if (typeof x === 'string') x = document.getElementById(x);
  if (Array.isArray(x)) {                          // a board cell
    const b = board.getBoundingClientRect(), [r, c] = x;
    return { left: b.left + c * S, top: b.top + r * S, right: b.left + (c + 1) * S, bottom: b.top + (r + 1) * S,
             width: S, height: S };
  }
  return x && x.getBoundingClientRect ? x.getBoundingClientRect() : null;
}
// where a line's verdict mark sits: past the end of a row, below a column
const markOf = i => i < 4 ? [i + 1, 5] : [5, i - 3];
function place() {
  const r = rectOf(said.at);
  bubble.classList.remove('float', 'center', 'tail-up', 'tail-down', 'tail-right');
  ['left', 'top', 'width', '--tail-x', '--tail-y'].forEach(k => bubble.style.removeProperty(k));
  if (said.center) {
    const bd = board.getBoundingClientRect();
    bubble.classList.add('float', 'center');
    const w = Math.min(bubble.offsetWidth, 300, bd.width - 24);
    bubble.style.width = w + 'px';
    bubble.style.left = bd.left + (bd.width - w) / 2 + 'px';
    bubble.style.top = bd.top + (bd.height - bubble.offsetHeight) / 2 + 'px';
    return;
  }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  if (!said.float) {
    // in its place above the board: sitting on the board, under what it's about (or centred)
    const sl = slot.getBoundingClientRect(), w = bubble.offsetWidth, h = bubble.offsetHeight;
    const x = r ? r.left + r.width / 2 - sl.left - w / 2 : (sl.width - w) / 2;
    const room = parseFloat(bubble.style.maxWidth) || sl.width;   // (step 7 keeps it clear of the menu)
    bubble.style.left = clamp(x, 0, room - w) + 'px';
    // something off to the side (the menu): level with it, so the tail can point across
    const side = r && r.left + r.width / 2 > sl.left + room;
    bubble.style.top = (side ? clamp(r.top + r.height / 2 - sl.top - h / 2, 0, Math.max(0, sl.height - h))
                             : Math.max(0, sl.height - h)) + 'px';
  }
  if (!r) return;
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  if (said.float) {
    bubble.classList.add('float');
    const w = Math.min(bubble.offsetWidth, 340, innerWidth - 24);
    bubble.style.width = w + 'px';
    const h = bubble.offsetHeight, left = clamp(cx - w / 2, 12, innerWidth - w - 12);
    const room = { up: r.top - 8, down: innerHeight - r.bottom - 8 };
    const above = room.up >= h + 14 && (room.up >= room.down || room.down < h + 14);
    bubble.style.left = left + 'px';
    bubble.style.top = clamp(above ? r.top - 14 - h : r.bottom + 14, 8, innerHeight - h - 8) + 'px';
    bubble.classList.add(above ? 'tail-down' : 'tail-up');
    bubble.style.setProperty('--tail-x', clamp(cx - left, 22, w - 22) + 'px');
    return;
  }
  const b = bubble.getBoundingClientRect();
  if (cx > b.right - 4) {                          // off to the side (the menu)
    bubble.classList.add('tail-right');
    bubble.style.setProperty('--tail-y', clamp(cy - b.top, 18, b.height - 18) + 'px');
  } else {
    bubble.classList.add(cy < b.top ? 'tail-up' : 'tail-down');
    bubble.style.setProperty('--tail-x', clamp(cx - b.left, 22, b.width - 22) + 'px');
  }
}
const replace = () => { place(); spot(said.spot); };
window.addEventListener('resize', () => setTimeout(replace, 0));
document.getElementById('drawer').addEventListener('transitionend', replace);   // the word bank has moved
// lines of the 4×4 stay bright (their tiles, marks and ✓/✗/★), the rest fades
function light(lines) {
  board.classList.toggle('tut-dim', !!lines);
  const lit = new Set();
  (lines || []).forEach(i => lineCells(i).forEach(([r, c]) => {
    const h = at(r + 1, c + 1); if (h) lit.add(state.pieces[h.pi].tiles[h.ci]);
  }));
  board.querySelectorAll('.tile').forEach(el => el.classList.toggle('tut-lit', lit.has(el)));
  board.querySelectorAll('.scribble').forEach(el => el.classList.toggle('tut-lit', !!lines && lines.includes(+el.dataset.line)));
  badgePool.forEach((el, i) => el && el.classList.toggle('tut-lit', !!lines && lines.includes(i)));
}
// a spotlight: the screen darkens around one thing
const spotEl = document.createElement('div');
spotEl.className = 'tut-spot';
document.body.appendChild(spotEl);
function spot(x) {
  const r = x ? rectOf(x) : null;
  spotEl.classList.toggle('on', !!r);
  if (!r) return;
  const pad = 7;
  Object.assign(spotEl.style, { left: (r.left - pad) + 'px', top: (r.top - pad) + 'px',
    width: (r.width + 2 * pad) + 'px', height: (r.height + 2 * pad) + 'px' });
}

// ----------------------------------------------------------- running a step
// Each step is an async function. Going to another step starts a new run; the old
// one stops at its next wait (STOP is thrown, and swallowed).
const STOP = {};
let run = 0, waiters = [];
function runner() {
  const id = ++run;
  const guard = p => p.then(v => { if (id !== run) throw STOP; return v; });
  const until = test => guard(new Promise(res => waiters.push({ test, res })));
  return {
    wait: ms => guard(new Promise(res => setTimeout(res, ms))),
    // say it, and with more: true, wait for the tap
    say: (text, o = {}) => {
      say(text, o);
      if (!o.more) { updateNav(); return guard(Promise.resolve()); }
      const p = guard(new Promise(res => { onBubble = res; }));
      updateNav();
      return p;
    },
    // say it, and go on at a tap / Next or when the player does one of these
    moreOr: (text, o, ...kinds) => {
      say(text, Object.assign({}, o, { more: true }));
      let done = false;
      const p = guard(new Promise(res => {
        const finish = () => { if (done) return; done = true; if (onBubble === finish) onBubble = null; updateNav(); res(); };
        onBubble = finish;
        waiters.push({ test: e => e.type === 'action' && kinds.includes(e.kind), res: finish });
      }));
      updateNav();
      return p;
    },
    action: (...kinds) => until(e => e.type === 'action' && (!kinds.length || kinds.includes(e.kind))),
    win: () => until(e => e.type === 'win'),
    checked: () => until(e => e.type === 'checked'),
  };
}
function emit(e) {
  const now = waiters; waiters = [];
  now.forEach(w => { if (w.test(e)) w.res(e); else waiters.push(w); });
}
HOOKS.action = kind => setTimeout(() => emit({ type: 'action', kind }), 0);
HOOKS.checked = () => emit({ type: 'checked' });
HOOKS.win = g => {
  state.found[state.idx].add(g.join(''));
  celebrate().then(() => emit({ type: 'win', grid: g }));
};

let step = 0;
function go(n, from = step) {
  if (state.busy) return;
  n = Math.max(1, Math.min(LAST, n | 0 || 1));
  step = n;
  waiters = []; onBubble = null; said = {};
  cancelScore(); clearRings(); clearPulses(); lock(false); light(null); spot(null); place();
  document.querySelectorAll('.tut-dot').forEach(el => el.remove());
  setSelected(null); clearGhost(); clearBadges(); clearScribbles();
  setMenu(false); bubble.style.maxWidth = '';
  const d = document.getElementById('drawer');
  d.classList.remove('open', 'peek', 'short');
  document.getElementById('drawerTab').setAttribute('aria-expanded', 'false');
  document.getElementById('dailyLine').innerHTML = `<b>Tutorial ${n}:</b> ${STEPS[n].title}`;
  document.title = `Danagram Tutorial ${n}: ${STEPS[n].title}`;
  if (location.hash !== '#' + n) history.replaceState(null, '', location.pathname + location.search + '#' + n);
  document.getElementById('tutBack').disabled = n === 1;
  const t = runner();
  updateNav();
  STEPS[n].run(t, from).catch(e => { if (e !== STOP) throw e; });
}
// which parts of the game a step shows
function show({ drawer = false, buttons = false, menu = false } = {}) {
  root.classList.toggle('tut-nodrawer', !drawer);
  root.classList.toggle('tut-nobuttons', !buttons);
  root.classList.toggle('tut-dropnav', buttons);
  root.classList.toggle('tut-nomenu', !menu);
  HOOKS.noScore = !drawer;
}
document.getElementById('tutBack').addEventListener('click', () => go(step - 1));
// Next reads on first: the next line of this step, if one is waiting; then the next step
document.getElementById('tutNext').addEventListener('click', () => { if (!advance()) go(step + 1); });
function updateNav() { document.getElementById('tutNext').disabled = step === LAST && !onBubble; }
document.getElementById('tutEnd').addEventListener('click', () => { location.href = TODAY; });
window.addEventListener('hashchange', () => {
  const n = parseInt(location.hash.slice(1), 10);
  if (n && n !== step) go(n);
});

// The board as big as fits: the page may not scroll, and the bubble and the extra
// row of buttons take room the game doesn't need. Marks from a Grid Check are
// redrawn at the new size.
function fit() {
  const before = S;
  HOOKS.maxS = Infinity; metrics();
  for (let k = 0; k < 3; k++) {                  // (the header narrows with the board, so check again)
    const over = document.body.scrollHeight - window.innerHeight;
    if (over <= 0) break;
    HOOKS.maxS = Math.max(30, S - Math.ceil(over / cols())); metrics();
  }
  positionTiles(); layoutDrawer();
  if (S !== before && document.querySelector('.scribble')) redrawMarks();
}
window.addEventListener('resize', () => setTimeout(fit, 0));
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);   // the heading's font changes its height
function redrawMarks() {
  clearScribbles();
  const h = state.hints[state.idx];
  targetLines().forEach((w, i) => {
    if (h.inList.includes(w)) showCircle(i, 1);
    else if (h.outList.includes(w)) showScribble(i, 1);
  });
}

// --------------------------------------------------------- rings and pulses
// A ring that shows a gesture on the board, over and over until cleared.
// kind: 'taps' (one tap at each point in turn), 'double', 'triple', 'swipe' (press
// at the first point, slide to the second). Points are board cells [row, col].
let rings = [];
function clearRings() { rings.forEach(r => r.remove()); rings = []; }
function ring(kind, points) {
  clearRings();
  const el = document.createElement('div');
  el.className = 'tut-tap';
  board.appendChild(el);
  rings.push(el);
  if (!el.animate) return;
  const xy = ([r, c]) => [c * S + S / 2, r * S + S / 2];
  const T = (p, s) => `translate(${xy(p)[0]}px, ${xy(p)[1]}px) scale(${s})`;
  const f = [];
  const kf = (o, p, s, op = 1) => f.push({ offset: o, transform: T(p, s), opacity: op });
  const [a, b] = points;
  kf(0, a, 1.4, 0); kf(0.08, a, 1);
  if (kind === 'swipe') {
    kf(0.16, a, 0.78); kf(0.5, b, 0.78); kf(0.58, b, 1); kf(0.7, b, 1.3, 0);
  } else if (kind === 'taps') {
    let o = 0.12;
    points.forEach((p, i) => {
      if (i) { kf(o + 0.16, p, 1); o += 0.16; }
      kf(o + 0.06, p, 0.75); kf(o + 0.13, p, 1); o += 0.13;
    });
    kf(o + 0.12, points[points.length - 1], 1.3, 0);
  } else {
    const n = kind === 'triple' ? 3 : 2;
    let o = 0.12;
    for (let i = 0; i < n; i++) { kf(o + 0.04, a, 0.75); kf(o + 0.09, a, 1); o += 0.1; }
    kf(o + 0.12, a, 1.3, 0);
  }
  kf(1, kind === 'swipe' ? b : points[points.length - 1], 1.3, 0);
  el.animate(f, { duration: kind === 'taps' ? 1300 + 900 * points.length : 2400,
                  iterations: Infinity, easing: 'ease-in-out' });
}
let pulsing = [];
function pulse(...ids) {
  ids.forEach(id => { const el = document.getElementById(id); if (el) { el.classList.add('tut-pulse'); pulsing.push(el); } });
}
function clearPulses() { pulsing.forEach(el => el.classList.remove('tut-pulse')); pulsing = []; }

// ------------------------------------------------------------- celebrations
// every word of the answer nods in turn, rows then columns, then the confetti
async function celebrate() {
  for (let i = 0; i < 8; i++) { playVerdict(lineEls(i), true); await sleep(170); }
  await sleep(250);
  confetti(PUZZLES[state.idx]);
  await sleep(500);
}

// the player's move as the ring shows it: a tap on the piece, a tap on the target
async function demoMove(t, pi, to) {
  const from = state.pieces[pi].cells[0];
  ring('taps', [from, to]);
  await t.wait(1500);
  clearRings();
  const res = planMove(pi, 0, to[0], to[1], state.mode);
  if (res.ok) commit(res.moves);
  await t.wait(400);
}

// ------------------------------------------------------------------- steps
async function stepGoal(t) {
  show();
  load(IDX.demo);
  lock(true);
  fit();
  await t.say('Hello and welcome to the <strong>Danagram</strong>, a <strong>daily word puzzle</strong>!', { more: true, center: true });
  t.say('Every day there is a new set of tiles, and your goal is to <strong>unscramble</strong> them into ' +
        '<strong>a crossword</strong>, where <strong>every Row and every Column makes a word</strong>.');
  await t.wait(2600);
  // the puzzle solves itself, biggest pieces first, each one sliding to its place
  const P = PUZZLES[state.idx];
  const order = P.pieces.map((p, i) => i).sort((a, b) => P.pieces[b].cells.length - P.pieces[a].cells.length);
  for (const i of order) {
    const [r, c] = P.pieces[i].cells[0];
    const cur = state.pieces[i].cells[0];
    if (cur[0] === r + 1 && cur[1] === c + 1) continue;
    const res = planMove(i, 0, r + 1, c + 1, 'free');
    if (res.ok) res.apply();
    else state.pieces[i].cells = P.pieces[i].cells.map(([rr, cc]) => [rr + 1, cc + 1]);
    positionTiles();
    await t.wait(380);
  }
  await t.wait(350);
  await celebrate();
  pulse('tutNext');
}

async function stepMoving(t, from) {
  show();
  if (from === 1 && state.idx === IDX.demo) {          // the demo's tiles fall away
    lock(true);
    state.pieces.forEach((p, i) => p.tiles.forEach(el => el.animate && el.animate(
      [{ transform: el.style.transform, opacity: 1 },
       { transform: el.style.transform + ' translateY(60px) scale(.7)', opacity: 0 }],
      { duration: 380, delay: i * 25, easing: 'ease-in', fill: 'forwards' })));
    await t.wait(560);
  }
  // R D, W, O across the top row of the 4×4
  load(IDX.word, [[[1, 3]], [[1, 4]], [[1, 1], [1, 2]]]);
  lock(false);
  fit();
  state.pieces.forEach((p, i) => p.tiles.forEach(el => el.animate && el.animate(
    [{ transform: el.style.transform + ' scale(.4)', opacity: 0 }, { transform: el.style.transform, opacity: 1 }],
    { duration: 380, delay: 120 + i * 90, easing: 'cubic-bezier(.3,1.4,.5,1)', fill: 'backwards' })));
  t.say('Go ahead and try moving tiles around to make a <b>WORD</b>. <strong>Tap or drag</strong> tiles to move them ' +
        'around. Tiles can <strong>never be rotated</strong>, just moved. (That makes it easier, not harder, trust me!)',
        { at: [1, 2.5] });
  await t.wait(1600);
  ring('taps', [state.pieces[0].cells[0], [1, 1]]);       // tap the W, then the first square
  const spelled = () => {
    for (let r = 0; r < 6; r++) for (let c = 0; c <= 2; c++) {
      const s = [0, 1, 2, 3].map(k => { const h = at(r, c + k); return h ? state.pieces[h.pi].letters[h.ci] : ' '; }).join('');
      if (s === 'word') return [r, c];
    }
    return null;
  };
  let spot = null;
  while (!(spot = spelled())) { await t.action(); clearRings(); }
  lock(true);
  await t.wait(250);
  playVerdict([0, 1, 2, 3].map(k => letterEl(spot[0], spot[1] + k)), true);
  await t.wait(650);
  // into the top row of the 4×4, then the rest of the puzzle drops in around it
  const [dr, dc] = [1 - spot[0], 1 - spot[1]];
  if (dr || dc) {
    state.pieces.forEach(p => { p.cells = p.cells.map(([r, c]) => [r + dr, c + dc]); });
    positionTiles();
    await t.wait(450);
  }
  go(3, 2);
}

async function stepWords(t, from) {
  show();
  load(IDX.main, MAIN_START);
  const h = state.hints[state.idx];
  countBoard(h);                                       // WORD is in the bank already
  h.charge = 1;
  updateSuper();
  fit();
  // everything but WORD drops in from above
  state.pieces.forEach((p, i) => {
    if (i < 3) return;
    p.tiles.forEach(el => el.animate && el.animate(
      [{ transform: el.style.transform + ' translateY(-260px)', opacity: 0 },
       { transform: el.style.transform, opacity: 1 }],
      { duration: 560, delay: 80 + (i - 3) * 75, easing: 'cubic-bezier(.3,1.2,.5,1)', fill: 'backwards' }));
  });
  await t.wait(900);
  t.say('Now just keep doing that to <strong>solve the puzzle</strong>!');
  // the first new word: the game's scoring waits while this shows it off
  const newWord = () => {
    let f = null;
    targetLines().forEach((w, i) => { if (!f && w && WORDSET.has(w) && !h.seen.includes(w)) f = { w, i }; });
    return f;
  };
  let found;
  while (!(found = newWord())) { await t.action(); await t.wait(260); }   // (let the tiles land)
  lock(true);
  const W = found.w.toUpperCase();
  playVerdict(lineEls(found.i), true);
  const nice = `Nice! You spelled <b>${W}</b>! I won’t tell you yet if that’s in today’s solution, ` +
               'but it will go into your <strong>word bank</strong>';
  await t.say(nice, { more: true, lit: [found.i], at: markOf(found.i) });
  h.seen.push(found.w); h.found.unshift(found.w);
  root.classList.remove('tut-nodrawer');
  const d = document.getElementById('drawer');
  d.classList.add('open');
  document.getElementById('drawerTab').setAttribute('aria-expanded', 'true');
  renderWordLists(found.w);
  await t.say('so you can <strong>remember the words</strong> you’ve spelled so far.',
              { more: true, float: true, at: 'drawerTab', after: nice });
  d.classList.remove('open');
  document.getElementById('drawerTab').setAttribute('aria-expanded', 'false');
  said = {}; place();                              // back above the board, the words still showing
  await t.wait(400);
  // a blue dot pops out of the word and hangs there, in front of the board
  const cells = lineCells(found.i);
  const a = cellSpot(...cells[1], 1).getBoundingClientRect(), b = cellSpot(...cells[2], 1).getBoundingClientRect();
  const dot = document.createElement('div');
  dot.className = 'fly-dot tut-dot';
  Object.assign(dot.style, { left: (a.left + b.left) / 2 + 12 + 'px', top: (a.top + b.top) / 2 + 12 + 'px' });
  document.body.appendChild(dot);
  playVerdict(lineEls(found.i), true);
  if (dot.animate) dot.animate(
    [{ transform: 'translate(-50%,-50%) scale(0)' },
     { transform: `translate(-50%,-50%) translateY(${-S * 0.8}px) scale(1.3)`, offset: 0.7 },
     { transform: `translate(-50%,-50%) translateY(${-S * 0.7}px) scale(1)` }],
    { duration: 650, easing: 'cubic-bezier(.3,1.3,.5,1)', fill: 'forwards' });
  await t.wait(650);
  await t.say('And what’s that?!', { more: true, at: dot, spot: dot });
  // into the Grid Check it goes
  const dotAt = dot.getBoundingClientRect();
  dot.remove();
  flyDot({ getBoundingClientRect: () => dotAt }, 0);
  spot('bankCheckBtn');
  await t.wait(900);
  await t.say('That’s right, <strong>spelling new words charges up</strong> your special power, “<strong>Grid Check</strong>.”',
              { more: true, float: true, at: 'bankCheckBtn', spot: 'bankCheckBtn' });
  t.say('We’ll get to that next, but you’re welcome to keep playing on this step to <strong>find more words</strong> ' +
        'and crossings.');
  HOOKS.noScore = false;
  lastLines = targetLines();
  lock(false);
  await t.win();
  t.say('Hey great job! <strong>That’s the solution!</strong> You’ve definitely got the basics and are <strong>ready to try</strong> ' +
        '<strong>today’s puzzle</strong>, but there are still some more advanced things to learn, if you’d like.');
  pulse('tutNext', 'tutEnd');
}

async function stepCheck(t) {
  show({ drawer: true });
  load(IDX.main, CHECK.start);
  const h = state.hints[state.idx];
  countBoard(h);
  if (!h.seen.includes('word')) { h.seen.push('word'); h.found.push('word'); }
  // charged so that the swaps below fill it
  h.charge = Math.max(1, HINT_THRESHOLD - CHECK.points);
  updateSuper();
  lock(true);
  fit();
  const gc = { float: true, at: 'bankCheckBtn', spot: 'bankCheckBtn' };
  await t.say('Now let’s get into the more advanced stuff: the <strong>Grid Check</strong>! You <strong>don’t need it</strong> to ' +
              'solve the puzzle, but it will definitely <strong>help if you’re stuck</strong> on a challenging day!', { more: true, ...gc });
  const d = document.getElementById('drawer');
  d.classList.add('open');
  const charging = 'As you spell <strong>new words</strong>, and get <strong>new crossings</strong>, your Grid Check will <strong>charge up</strong>.';
  await t.say(charging, { more: true, ...gc });
  d.classList.remove('open');
  t.say(charging);
  await t.wait(400);
  for (const [pi, to] of CHECK.moves) await demoMove(t, pi, to);
  while (meterValue() < HINT_THRESHOLD) await t.wait(200);
  await t.wait(1600);
  t.say('Now it’s ready to be used. <strong>Hit the button</strong> to see what it does', { float: true, at: 'bankCheckBtn' });
  pulse('bankCheckBtn');
  await t.checked();
  clearPulses();
  d.classList.remove('open');
  document.getElementById('drawerTab').setAttribute('aria-expanded', 'false');
  // the marks one kind at a time, the rest faded
  const lines = targetLines(), sorted = l => lines.map((w, i) => l.includes(w) ? i : -1).filter(i => i >= 0);
  const circled = sorted(h.inList), crossed = sorted(h.outList);
  await t.say('Words that are <strong>circled</strong> are <strong>in today’s solution</strong>,',
              { more: true, lit: circled, at: markOf(circled[circled.length - 1]) });
  await t.say('words that are <strong>scribbled out</strong> are real words, but they’re <strong>NOT in today’s solution</strong>. Don’t let ' +
              'them distract you.', { more: true, lit: crossed, at: markOf(crossed[0]),
                                      after: 'Words that are <strong>circled</strong> are <strong>in today’s solution</strong>,' });
  await t.say('Grid Checks help you <strong>gather information</strong> and will <strong>point you in the right direction</strong>, ' +
              'but you have to <strong>earn them</strong>.', { more: true });
  d.classList.add('open');
  await t.say('You can always <strong>check your word bank</strong> to revisit your Grid Checked words.',
              { more: true, float: true, at: 'drawerTab' });
  d.classList.remove('open');
  await t.say('Keep in mind, if a word appears in the solution, it <strong>doesn’t mean</strong> it appears in the same ' +
              '<strong>direction</strong> or with the <strong>same tiles</strong> you used when you checked it.', { more: true });
  const ex = CHECK.example;
  playVerdict(lineEls(ex.line), true);
  await t.say(ex.text, { more: true, lit: [ex.line], at: markOf(ex.line) });
  await t.say('You may not always use it, but a Grid Check is your <strong>best friend on challenging days</strong> where ' +
              'there are LOTS of potential words to spell. It will help you narrow down your way to the ' +
              'real solution.', { more: true });
  lock(false);
  const go2 = [{ label: 'Starter puzzle', href: STARTER_URL, primary: true },
               { label: 'Today’s puzzle', href: TODAY }];
  await t.say('Now you’re really ready to try one on your own! You can try <strong>a good first puzzle</strong>, or if ' +
              'you’re up for the challenge, <strong>Today’s Puzzle</strong>. Challenge depends on the day (<strong>Mondays are easy</strong>, ' +
              '<strong>Sundays are hard</strong>)!', { more: true, buttons: go2 });
  t.say('You can also keep going with the tutorial to learn <strong>more advanced techniques</strong>.', { buttons: go2 });
  pulse('tutNext');
}

async function stepButtons(t) {
  show({ drawer: true, buttons: true });
  load(IDX.main);
  countBoard(state.hints[state.idx]);
  updateSuper();
  fit();
  const by = id => ({ float: true, at: id });
  // each button pulses; pressing it (or Next) brings up what it does
  pulse('shuffleBtn');
  await t.moreOr('Now, check out these <strong>helpful buttons</strong>', by('shuffleBtn'), 'shuffle');
  clearPulses(); pulse('spreadBtn');
  await t.moreOr('<strong>Shuffle</strong> will help you <strong>try new configurations</strong> to jumpstart your thinking', by('shuffleBtn'), 'scatter');
  clearPulses(); pulse('undoBtn');
  await t.moreOr('<strong>Scatter</strong> will move <strong>single tiles off the grid</strong>, and leave you with only “Ominos.” Placing ' +
                 '<strong>Ominos first</strong> can be a great way to start your way to a solution.', by('spreadBtn'), 'undo');
  clearPulses(); pulse('redoBtn');
  await t.moreOr('You can always <strong>Undo</strong> your moves, so don’t be afraid to try new ideas!', by('undoBtn'), 'redo');
  clearPulses();
  t.say('After you Undo, you can <strong>Redo</strong> as well.', by('redoBtn'));
  pulse('tutNext');
}

async function stepGestures(t) {
  show({ drawer: true, buttons: true });
  load(IDX.main);
  countBoard(state.hints[state.idx]);
  updateSuper();
  fit();
  // something to undo: a single tile out to the edge of the board
  lock(true);
  const single = state.pieces.findIndex(p => p.cells.length === 1 && p.cells[0][0] >= 1 && p.cells[0][0] <= 4);
  const blank = (() => { for (const c of [[5, 0], [5, 5], [0, 0], [0, 5]]) if (!at(...c)) return c; return [5, 0]; })();
  const gestures = 'You don’t actually need the buttons to be able to Undo and Redo. Try <strong>double-tapping</strong> somewhere blank';
  t.say(gestures);
  await t.wait(500);
  if (single >= 0) await demoMove(t, single, [0, 2]);   // up top: the gestures go below, by the thumb
  lock(false);
  // the board's bottom edge, where a thumb is
  const empty = () => { for (const c of [[5, 1], [5, 4], [5, 2], [5, 3], [0, 1], [0, 4]]) if (!at(...c)) return c; return blank; };
  let e = empty();
  t.say(gestures, { at: e });
  ring('double', [e]);
  await t.action('tap-undo');
  e = empty();
  t.say('<strong>Triple-tap</strong> will Redo', { at: e });
  ring('triple', [e]);
  await t.action('tap-redo');
  const s = empty();
  t.say('You can also use <strong>swipes</strong> to <strong>move the whole board</strong> at once! This will help you rearrange whole ' +
        'rows or columns without breaking up your words', { at: [s[0], s[1] < 3 ? s[1] + 1 : s[1] - 1] });
  ring('swipe', [s, [s[0], s[1] < 3 ? s[1] + 2 : s[1] - 2]]);
  await t.action('swipe');
  clearRings();
  pulse('tutNext');
}

async function stepMenu(t) {
  show({ drawer: true, buttons: true, menu: true });
  load(IDX.main);
  countBoard(state.hints[state.idx]);
  updateSuper();
  fit();
  // the open menu hangs down beside the heading: the bubble stops short of it
  const clear = on => {
    // (its buttons are still growing in: measure the menu's column, and the timer pill if it's out)
    const timer = document.getElementById('timerBtn');
    const left = Math.min(document.getElementById('menu').getBoundingClientRect().left,
                          timer.classList.contains('open') ? timer.getBoundingClientRect().left : Infinity);
    bubble.style.maxWidth = on ? Math.max(120, left - 8 - slot.getBoundingClientRect().left) + 'px' : '';
  };
  const item = async (id, text) => {
    setMenu(true); clear(true); clearPulses(); pulse(id);
    await t.say(text, { more: true, at: id });
  };
  await t.wait(300);
  pulse('menuBtn');
  const opened = () => told('menu');
  document.getElementById('menuBtn').addEventListener('click', opened);
  await t.moreOr('Finally, let’s go through the <strong>menu</strong>', { at: 'menuBtn' }, 'menu')
    .finally(() => document.getElementById('menuBtn').removeEventListener('click', opened));
  await item('themeBtn', 'Switch between <strong>light and dark mode</strong>');
  await item('timerBtn', 'Show and hide your <strong>timer</strong>');
  await item('helpBtn', 'Open up <strong>instructions</strong>, or <strong>re-enter this tutorial</strong>, or <strong>send feedback</strong>');
  await item('createBtn', '<strong>Create and share</strong> your own Danagrams!');
  clearPulses(); setMenu(false); clear(false);
  t.say(['Okay, now you’re <strong>REALLY ready</strong>. It’s time to try out a puzzle! You can try the <strong>starter puzzle</strong> ' +
         'or jump into <strong>today’s</strong>.',
         'Thanks for making it all the way through the tutorial. If something is still confusing, don’t ' +
         'be afraid to send me (my name’s Dave!) <strong>feedback from the Help (?) menu</strong>.'],
        { buttons: [{ label: 'Today’s puzzle', href: TODAY, primary: true },
                    { label: 'Starter puzzle', href: STARTER_URL }] });
}

// ------------------------------------------------------------------- start
go(parseInt(location.hash.slice(1), 10) || 1, 0);
})();
