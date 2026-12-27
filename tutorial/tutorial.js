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
  example: { line: 7, text: 'See <b>WORD</b>? It’s circled, because WORD is in the solution. But there it runs across, not down, and it uses the R of the RD.' },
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
let onBubble = null;
bubble.addEventListener('click', e => {
  if (e.target.closest('a, button')) return;
  if (onBubble) { const f = onBubble; onBubble = null; f(); }
});
// text: a string or a list of paragraphs. more: wait for a tap on the bubble.
// buttons: [{label, href, primary}]
function say(text, { more = false, buttons = null } = {}) {
  const t = bubble.querySelector('.tb-text');
  t.innerHTML = (Array.isArray(text) ? text : [text]).map(p => `<p>${p}</p>`).join('');
  const b = bubble.querySelector('.tb-buttons');
  b.hidden = !buttons;
  b.innerHTML = (buttons || []).map(x =>
    `<a class="btn ${x.primary ? 'primary' : 'ghost'}" href="${x.href}">${x.label}</a>`).join('');
  bubble.classList.toggle('more', more);
  onBubble = null;
  if (t.animate) t.animate([{ opacity: 0, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }],
                           { duration: 260, easing: 'ease-out' });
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
    say: (text, o = {}) => { say(text, o); return o.more ? guard(new Promise(res => { onBubble = res; })) : guard(Promise.resolve()); },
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
  waiters = []; onBubble = null;
  cancelScore(); clearRings(); clearPulses(); lock(false);
  setSelected(null); clearGhost(); clearBadges(); clearScribbles();
  setMenu(false); bubble.style.right = '';
  const d = document.getElementById('drawer');
  d.classList.remove('open', 'peek', 'short');
  document.getElementById('drawerTab').setAttribute('aria-expanded', 'false');
  document.getElementById('dailyLine').innerHTML = `<b>Tutorial ${n}:</b> ${STEPS[n].title}`;
  document.title = `Danagram Tutorial ${n}: ${STEPS[n].title}`;
  if (location.hash !== '#' + n) history.replaceState(null, '', location.pathname + location.search + '#' + n);
  document.getElementById('tutBack').disabled = n === 1;
  document.getElementById('tutNext').disabled = n === LAST;
  const t = runner();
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
document.getElementById('tutNext').addEventListener('click', () => go(step + 1));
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
  await t.say('Hello and welcome to the Danagram, a daily word puzzle!', { more: true });
  t.say('Every day there is a new set of tiles, and your goal is to unscramble them into ' +
        'a crossword, where every Row and every Column makes a word.');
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
  t.say('Go ahead and try moving tiles around to make a <b>WORD</b>. Tap or drag tiles to move them ' +
        'around. Tiles can never be rotated, just moved. (That makes it easier, not harder, trust me!)');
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
  t.say('Now just keep doing that to solve the puzzle!');
  // the first new word: the game's scoring waits while this shows it off
  let found = null;
  while (!found) {
    await t.action();
    await t.wait(260);                                 // let the tiles land
    targetLines().forEach((w, i) => { if (!found && w && WORDSET.has(w) && !h.seen.includes(w)) found = { w, i }; });
  }
  lock(true);
  const W = found.w.toUpperCase();
  playVerdict(lineEls(found.i), true);
  await t.say(`Nice! You spelled <b>${W}</b>! I won’t tell you yet if that’s in today’s solution, ` +
              'but it will go into your word bank', { more: true });
  h.seen.push(found.w); h.found.unshift(found.w);
  root.classList.remove('tut-nodrawer');
  const d = document.getElementById('drawer');
  d.classList.add('open');
  document.getElementById('drawerTab').setAttribute('aria-expanded', 'true');
  renderWordLists(found.w);
  await t.say('so you can remember the words you’ve spelled so far.', { more: true });
  d.classList.remove('open');
  document.getElementById('drawerTab').setAttribute('aria-expanded', 'false');
  await t.wait(350);
  t.say('And what’s that?!');
  const cells = lineCells(found.i);
  const a = cellSpot(...cells[1], 1).getBoundingClientRect(), b = cellSpot(...cells[2], 1).getBoundingClientRect();
  playVerdict(lineEls(found.i), true);
  flyDot({ getBoundingClientRect: () => ({ left: (a.left + b.left) / 2, top: (a.top + b.top) / 2, width: 24, height: 24 }) }, 0);
  await t.wait(1500);
  t.say('That’s right, spelling new words charges up your special power, “Grid Check.” We’ll get ' +
        'to that next, but you’re welcome to keep playing on this step to find more words and crossings.');
  HOOKS.noScore = false;
  lastLines = targetLines();
  lock(false);
  await t.win();
  t.say('Hey great job! That’s the solution! You’ve definitely got the basics and are ready to try ' +
        'today’s puzzle, but there are still some more advanced things to learn, if you’d like.');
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
  await t.say('Now let’s get into the more advanced stuff: the Grid Check! You don’t need it to ' +
              'solve the puzzle, but it will definitely help if you’re stuck on a challenging day!', { more: true });
  const d = document.getElementById('drawer');
  d.classList.add('open');
  await t.say('As you spell new words, and get new crossings, your Grid Check will charge up.', { more: true });
  d.classList.remove('open');
  await t.wait(400);
  for (const [pi, to] of CHECK.moves) await demoMove(t, pi, to);
  while (meterValue() < HINT_THRESHOLD) await t.wait(200);
  await t.wait(1600);
  t.say('Now it’s ready to be used. Hit the button to see what it does');
  pulse('bankCheckBtn');
  await t.checked();
  clearPulses();
  d.classList.remove('open');
  document.getElementById('drawerTab').setAttribute('aria-expanded', 'false');
  await t.say('Words that are circled are in today’s solution, words that are crossed out are real words, ' +
              'but they’re NOT in today’s solution. Don’t let them distract you.', { more: true });
  await t.say('Grid Checks help you gather information and will point you in the right direction, ' +
              'but you have to earn them.', { more: true });
  d.classList.add('open');
  await t.say('You can always check your word bank to revisit your Grid Checked words.', { more: true });
  d.classList.remove('open');
  await t.say('Keep in mind, if a word appears in the solution, it doesn’t mean it appears in the same ' +
              'direction or with the same tiles you used when you checked it.', { more: true });
  const ex = CHECK.example;
  playVerdict(lineEls(ex.line), true);
  await t.say(ex.text, { more: true });
  await t.say('You may not always use it, but a Grid Check is your best friend on challenging days where ' +
              'there are LOTS of potential words to spell. It will help you narrow down your way to the ' +
              'real solution.', { more: true });
  lock(false);
  const go2 = [{ label: 'Starter puzzle', href: STARTER_URL, primary: true },
               { label: 'Today’s puzzle', href: TODAY }];
  await t.say('Now you’re really ready to try one on your own! You can try a good first puzzle, or if ' +
              'you’re up for the challenge, Today’s Puzzle. Challenge depends on the day (Mondays are easy, ' +
              'Sundays are hard)!', { more: true, buttons: go2 });
  t.say('You can also keep going with the tutorial to learn more advanced techniques.', { buttons: go2 });
  pulse('tutNext');
}

async function stepButtons(t) {
  show({ drawer: true, buttons: true });
  load(IDX.main);
  countBoard(state.hints[state.idx]);
  updateSuper();
  fit();
  t.say('Finally, some buttons to help you on your way to solve.');
  pulse('shuffleBtn');
  await t.action('shuffle');
  clearPulses();
  t.say('Shuffle will help you try new configurations to jumpstart your thinking');
  pulse('spreadBtn');
  await t.action('scatter');
  clearPulses();
  t.say('Scatter will move single tiles off the grid, and leave you with only “Ominos.” Placing ' +
        'Ominos first can be a great way to start your way to a solution.');
  pulse('undoBtn');
  await t.action('undo');
  clearPulses();
  t.say('You can always Undo your moves, so don’t be afraid to try new ideas!');
  pulse('redoBtn');
  await t.action('redo');
  clearPulses();
  t.say('You can Redo when you Undo as well.');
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
  const blank = (() => { for (const c of [[0, 0], [0, 5], [5, 0], [5, 5], [0, 2]]) if (!at(...c)) return c; return [0, 0]; })();
  t.say('You don’t actually need the buttons to be able to Undo and Redo. Try double-tapping somewhere blank');
  await t.wait(500);
  if (single >= 0) await demoMove(t, single, [5, 2]);
  lock(false);
  const empty = () => { for (const c of [[0, 1], [0, 4], [5, 4], [5, 1], [0, 3]]) if (!at(...c)) return c; return blank; };
  ring('double', [empty()]);
  await t.action('tap-undo');
  t.say('Triple-tap will Redo');
  ring('triple', [empty()]);
  await t.action('tap-redo');
  t.say('You can also use swipes to move the whole board at once! This will help you rearrange whole ' +
        'rows or columns without breaking up your words');
  const s = empty();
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
    const left = Math.min(...[...document.getElementById('menu').children].map(el => el.getBoundingClientRect().left));
    bubble.style.right = on ? Math.max(0, slot.getBoundingClientRect().right - left + 8) + 'px' : '';
  };
  const item = async (id, text) => {
    setMenu(true); clear(true); clearPulses(); pulse(id);
    await t.say(text, { more: true });
  };
  await t.wait(300);
  await item('themeBtn', 'Switch between light and dark mode');
  await item('timerBtn', 'Show and hide your timer');
  await item('helpBtn', 'Open up instructions, or re-enter this tutorial, or send feedback');
  await item('createBtn', 'Create and share your own Danagrams!');
  clearPulses(); setMenu(false); clear(false);
  t.say(['Okay, now you’re REALLY ready. It’s time to try out a puzzle! You can try the starter puzzle ' +
         'or jump into today’s.',
         'Thanks for making it all the way through the tutorial. If something is still confusing, don’t ' +
         'be afraid to send me (my name’s Dave!) feedback from the Help (?) menu.'],
        { buttons: [{ label: 'Today’s puzzle', href: TODAY, primary: true },
                    { label: 'Starter puzzle', href: STARTER_URL }] });
}

// ------------------------------------------------------------------- start
go(parseInt(location.hash.slice(1), 10) || 1, 0);
})();
