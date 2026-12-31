'use strict';

const KEY = 'shut-the-box-scorer';
const FACES = ['🐸', '🐰', '🦊', '🐻', '🐼', '🐥', '🐨', '🐙', '🦄', '🐢', '🐷', '🦉'];
const app = document.getElementById('app');

// rounds[r][p] is player p's score in round r. draft holds the unsaved text inputs.
let state = { phase: 'setup', players: [], rounds: [], draft: [] };
let editing = null; // { index, draft } while fixing an earlier round

try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  if (saved && Array.isArray(saved.players) && Array.isArray(saved.rounds)) state = { ...state, ...saved };
} catch { /* no usable save, start fresh */ }

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ }
}

// Tiny element builder. Text always goes in as text nodes, so names can't inject HTML.
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el) el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter(k => k != null && k !== false));
  return el;
}
const face = p => h('span', { className: 'face', 'aria-hidden': 'true' }, p.face);
const say = text => { document.getElementById('status').textContent = text; };
const totalFor = i => state.rounds.reduce((sum, r) => sum + r[i], 0);

function standings() {
  return state.players
    .map((player, i) => ({ player, total: totalFor(i) }))
    .sort((a, b) => a.total - b.total);
}

function update(changes) {
  Object.assign(state, changes);
  save();
  render();
}

function render() {
  const view = { setup: setupView, play: playView, done: doneView }[state.phase] || setupView;
  app.replaceChildren(...view().filter(Boolean));
}

/* ---------- Setup ---------- */

function addPlayer(name) {
  const used = state.players.map(p => p.face);
  const next = FACES.find(f => !used.includes(f)) || FACES[state.players.length % FACES.length];
  update({ players: [...state.players, { name, face: next }] });
}

function setupView() {
  const input = h('input', {
    id: 'new-name', placeholder: 'Player name', maxLength: 20,
    autocomplete: 'off', autocapitalize: 'words', 'aria-label': 'Player name', enterKeyHint: 'done',
  });
  const add = e => {
    e.preventDefault();
    const name = input.value.trim();
    if (name) { addPlayer(name); say(`${name} added`); }
    document.getElementById('new-name').focus();
  };
  const start = () => {
    // Include a name that was typed but not added yet.
    const name = input.value.trim();
    if (name) addPlayer(name);
    if (!state.players.length) return;
    update({ phase: 'play', rounds: [], draft: [] });
    scrollTo(0, 0);
  };
  const startBtn = h('button', { className: 'btn main', onclick: start }, 'Start game');
  const check = () => { startBtn.disabled = !state.players.length && !input.value.trim(); };
  input.addEventListener('input', check);
  check();

  return [h('section', { className: 'card' },
    h('h2', {}, "Who's playing?"),
    state.players.length > 0 && h('ul', { className: 'list' }, state.players.map((p, i) =>
      h('li', { className: 'row' }, face(p), h('span', { className: 'name' }, p.name),
        h('button', {
          className: 'icon', 'aria-label': `Remove ${p.name}`,
          onclick: () => update({ players: state.players.filter((_, j) => j !== i) }),
        }, '×')))),
    h('form', { className: 'add', onsubmit: add }, input, h('button', { className: 'btn' }, 'Add')),
    startBtn)];
}

/* ---------- Playing ---------- */

function scoreForm() {
  const draft = editing ? editing.draft : state.draft;
  const number = (editing ? editing.index : state.rounds.length) + 1;
  const error = h('p', { className: 'error', role: 'alert' });
  const set = (i, value) => { draft[i] = value; error.textContent = ''; save(); };

  const inputs = state.players.map((p, i) => h('input', {
    className: 'score', inputMode: 'numeric', maxLength: 3, autocomplete: 'off', placeholder: '–',
    value: draft[i] ?? '', 'aria-label': `${p.name}'s score`, enterKeyHint: 'next',
    oninput: e => { e.target.value = e.target.value.replace(/\D/g, ''); set(i, e.target.value); },
  }));

  // Pressing Enter also lands here, so it hops to the next empty score until all are in.
  const submit = e => {
    e.preventDefault();
    const missing = inputs.findIndex(el => el.value === '');
    if (missing >= 0) {
      error.textContent = `${state.players[missing].name} still needs a score.`;
      inputs[missing].focus();
      return;
    }
    const scores = inputs.map(el => Number(el.value));
    if (editing) {
      const { index } = editing;
      editing = null;
      update({ rounds: state.rounds.map((r, j) => (j === index ? scores : r)) });
    } else {
      update({ rounds: [...state.rounds, scores], draft: [] });
    }
    say(`Round ${number} saved`);
    scrollTo(0, 0);
  };

  const removeRound = () => {
    if (!confirm(`Delete round ${number}?`)) return;
    const { index } = editing;
    editing = null;
    update({ rounds: state.rounds.filter((_, j) => j !== index) });
  };

  return h('form', { className: 'card', id: 'score-form', onsubmit: submit },
    h('h2', {}, editing ? `Fix round ${number}` : `Round ${number}`),
    h('p', {}, 'Add up the tiles left standing.'),
    h('ul', { className: 'list' }, state.players.map((p, i) =>
      h('li', { className: 'row' }, face(p), h('span', { className: 'name' }, p.name),
        h('button', {
          type: 'button', className: 'btn shut', 'aria-label': `${p.name} shut the box, score 0`,
          onclick: () => { inputs[i].value = '0'; set(i, '0'); },
        }, 'Shut!'),
        inputs[i]))),
    error,
    h('button', { className: 'btn main' }, editing ? 'Save changes' : 'Save round'),
    editing && h('div', { className: 'actions' },
      h('button', { type: 'button', className: 'btn', onclick: () => { editing = null; render(); } }, 'Cancel'),
      h('button', { type: 'button', className: 'btn', onclick: removeRound }, 'Delete round')));
}

function scoreboard(title) {
  const ranked = standings();
  const best = ranked[0].total;
  return h('section', { className: 'card' },
    h('h2', {}, title),
    h('p', {}, 'Lowest total wins.'),
    h('ol', { className: 'list' }, ranked.map(({ player, total }) =>
      h('li', { className: state.rounds.length && total === best ? 'row lead' : 'row' },
        face(player), h('span', { className: 'name' }, player.name),
        h('span', { className: 'total' }, String(total))))));
}

function roundsTable(editable) {
  if (!state.rounds.length) return null;
  const edit = index => {
    editing = { index, draft: state.rounds[index].map(String) };
    render();
    document.getElementById('score-form').scrollIntoView();
  };
  return h('section', { className: 'card' },
    h('h2', {}, 'Rounds'),
    editable && h('p', {}, 'Tap a round number to fix it.'),
    h('div', { className: 'scroll' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Round'),
        state.players.map(p => h('th', { scope: 'col' }, face(p), p.name)))),
      h('tbody', {}, state.rounds.map((r, i) => h('tr', {},
        h('th', { scope: 'row' }, editable
          ? h('button', { className: 'edit', 'aria-label': `Fix round ${i + 1}`, onclick: () => edit(i) }, String(i + 1))
          : String(i + 1)),
        r.map(s => h('td', { className: s === 0 ? 'zero' : '' }, String(s)))))))));
}

function newGame() {
  if (state.phase === 'play' && state.rounds.length && !confirm('Start over? These scores will be cleared.')) return;
  editing = null;
  update({ phase: 'setup', rounds: [], draft: [] });
  scrollTo(0, 0);
}

function finish() {
  const unsaved = editing || state.draft.some(Boolean);
  if (unsaved && !confirm("Finish now? Scores you haven't saved won't count.")) return;
  editing = null;
  update({ phase: 'done', draft: [] });
  scrollTo(0, 0);
}

function playView() {
  return [
    scoreboard('Running total'),
    scoreForm(),
    roundsTable(true),
    h('div', { className: 'actions' },
      h('button', { className: 'btn', onclick: newGame }, 'New game'),
      state.rounds.length > 0 && h('button', { className: 'btn', onclick: finish }, 'Finish game')),
  ];
}

/* ---------- Finished ---------- */

function doneView() {
  const ranked = standings();
  const winners = ranked.filter(r => r.total === ranked[0].total).map(r => r.player);
  const names = winners.map(p => p.name).join(' & ');
  const playAgain = () => {
    update({ phase: 'play', rounds: [], draft: [] });
    scrollTo(0, 0);
  };
  return [
    h('section', { className: 'card winner' },
      h('span', { className: 'face', 'aria-hidden': 'true' }, winners.map(p => p.face).join('')),
      h('h2', {}, winners.length > 1 ? `${names} tie!` : `${names} wins!`),
      h('button', { className: 'btn main', onclick: playAgain }, 'Play again'),
      h('div', { className: 'actions' },
        h('button', { className: 'btn', onclick: () => update({ phase: 'play' }) }, 'Back to scores'),
        h('button', { className: 'btn', onclick: newGame }, 'Change players'))),
    scoreboard('Final scores'),
    roundsTable(false),
  ];
}

/* ---------- Header tiles, just for fun ---------- */

document.getElementById('tiles').append(...Array.from({ length: 9 }, (_, i) =>
  h('button', {
    className: 'tile', 'aria-pressed': 'false',
    onclick: e => {
      const down = e.currentTarget.classList.toggle('down');
      e.currentTarget.setAttribute('aria-pressed', String(down));
    },
  }, String(i + 1))));

render();
