// Ties the page together: opens a replay, keeps the clock, and redraws from it.
import { BLUE, LOOPS_PER_SECOND, RED } from './model/constants.js';
import { deathAt, whereIs } from './model/moment.js';
import { keyName } from './keys.js';
import { artFor, dropPack, keepPack, openPack, paintingFor } from './pack.js';
import { recall, remember } from './store.js';
import { locale, locales, mapName, startText, t, useLocale, writePage } from './text.js';
import { Camera } from './view/camera.js';
import { Cover } from './view/cover.js';
import { usePictures } from './view/dom.js';
import { Hud, seated } from './view/hud.js';
import { MapView } from './view/map.js';
import { Scoreboard } from './view/scoreboard.js';

const RATES = [0.5, 1, 2, 4, 8, 16];
const SKIP = 10 * LOOPS_PER_SECOND;
const IDLE_MS = 2800;
const HOLD_MS = 400; // how long a press on a hero is before it holds the camera on them
const LOW = '(max-height: 500px) and (min-width: 560px)'; // a phone on its side, as in the stylesheet

const $ = (id) => document.getElementById(id);
const canvas = $('map');
const camera = new Camera();
const map = new MapView(canvas, camera);
const hud = new Hud(goToHero, () => setLock(!locked));
const scoreboard = new Scoreboard($('scoreboard'), goToHero);
const cover = new Cover($('cover'));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const low = matchMedia(LOW);

let model = null;
let time = 0; // game loops; the only clock there is
let rate = 1;
let playing = false;
let dirty = true;
let lastFrame = 0;
let lastMove = 0;
let seen = 0; // the furthest point watched so far
let gliding = false; // the camera is still on its way to whoever it follows
let worker = null;
let held = false; // the scoreboard is up for as long as Tab is down
let pinned = false; // or until it is put away
let touring = false; // the keyboard is moving through the controls
let locked = false; // the camera stays on whoever is picked
let before = null; // the view to go back to from the whole map
let boxUp = recall('box') !== 'down'; // the replay box is there, not put away
let spoilers = recall('spoilers') !== 'hidden'; // the timeline tells how the match goes
let pack = null; // the game's own pictures, if the viewer has them
let problem = null; // the key of what went wrong opening a replay

// Opening a replay

function open(file) {
  if (!file) return;
  setPlaying(false);
  worker?.terminate();
  cover.drop();
  $('landing').hidden = false;
  tellProblem(null);
  $('status').textContent = t('loading');
  document.body.classList.add('loading');
  const job = (worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }));
  const fail = (key) => {
    if (job !== worker) return;
    cover.drop();
    $('landing').hidden = false;
    $('status').textContent = '';
    tellProblem(key);
    document.body.classList.remove('loading');
    job.terminate();
  };
  job.onmessage = async ({ data }) => {
    if (job !== worker) return;
    if (data.error) fail(data.error);
    else if (data.stage) {
      const status = `${t('loading')} ${data.stage}/${data.stages}`;
      $('status').textContent = status;
      if (data.map) {
        cover.show(mapName(data.map), paintingFor(pack, data.map));
        $('landing').hidden = true;
      }
      cover.tell(status, data.stage / data.stages);
    } else {
      job.terminate();
      const art = await artFor(pack, data.model);
      if (job === worker) start(data, art);
    }
  };
  job.onerror = () => fail('error.load');
  file.arrayBuffer().then(
    (buffer) => job.postMessage(buffer, [buffer]),
    () => fail('error.open')
  );
}

function tellProblem(key) {
  problem = key;
  $('problem').textContent = key ? t(key) : '';
}

function start({ model: next, bounds, ground }, art) {
  model = next;
  usePictures(art);
  art?.release();
  map.show(model, ground, art);
  hud.show(model);
  scoreboard.show(model);
  showScores(false, false);
  setSide(null);
  pick(null);
  setLock(false);
  $('landing').hidden = true;
  $('hud').hidden = false;
  canvas.hidden = false;
  document.body.classList.remove('loading');
  $('status').textContent = '';
  before = null;
  time = seen = opening();
  camera.box = bounds;
  layout();
  camera.flyTo(camera.home(), 0, true);
  setRate(1);
  setPlaying(true);
  document.activeElement?.blur();
  cover.lift(calm.matches);
}

/** Ten seconds before the gates open. */
const opening = () => Math.max(0, Math.min(model.loops, model.gates - 10 * LOOPS_PER_SECOND));

// The clock

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.min(250, now - lastFrame);
  lastFrame = now;
  if (!model) return;
  if (gliding) dirty = true;
  gliding = false;
  if (playing) {
    time += (elapsed / 1000) * LOOPS_PER_SECOND * rate;
    if (time >= model.loops) {
      time = model.loops;
      setPlaying(false);
    }
    dirty = true;
  }
  if (camera.tween) {
    camera.update(now);
    dirty = true;
  }
  if (dirty && locked && map.picked) {
    const at = placeOf(map.picked);
    if (at && camera.follow(at, now, calm.matches)) gliding = true;
  }
  document.body.classList.toggle('idle', playing && now - lastMove > IDLE_MS); // the pointer goes, and nothing else
  if (!dirty) return;
  dirty = false;
  seen = Math.max(seen, time);
  hud.watched(spoilers ? null : seen);
  map.draw(time, devicePixelRatio || 1, rate, calm.matches);
  hud.update(time, rate, calm.matches);
  if (held || pinned) scoreboard.update(time);
}

function seek(loop) {
  time = Math.max(0, Math.min(model.loops, loop));
  dirty = true;
}

function setPlaying(on) {
  if (on && model && time >= model.loops) time = opening();
  playing = on;
  dirty = true;
  lastMove = performance.now();
  document.body.classList.toggle('playing', on);
  $('play').dataset.label = on ? 'pause' : 'play';
  writePage($('play').parentElement);
}

function setRate(next) {
  rate = next;
  dirty = true;
  $('rate').textContent = `${rate}×`;
  $('pace').textContent = rate === 1 ? '' : `${rate}×`;
  $('slower').disabled = rate === RATES[0];
  $('faster').disabled = rate === RATES.at(-1);
}

const shiftRate = (by) => setRate(RATES[Math.max(0, Math.min(RATES.length - 1, RATES.indexOf(rate) + by))]);

// The view

function layout() {
  if (!model) return;
  const { clientWidth: width, clientHeight: height } = canvas;
  const ratio = devicePixelRatio || 1;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  // Only the box's tab is left of it when it is put away.
  const [top, bottom] = [$('top').offsetHeight, boxUp ? $('replay-box').offsetHeight : 0];
  $('hud').style.setProperty('--under', `${top + 10}px`);
  $('hud').style.setProperty('--box', `${bottom}px`);
  // On a phone on its side the teams stand beside the map, and the objective beside the clock.
  if (low.matches) camera.resize(width, height, { top: top + 4, bottom: bottom + 8, side: document.querySelector('.roster').offsetWidth + 8 });
  else camera.resize(width, height, { top: top + 48, bottom: bottom + 22, side: width * 0.02 }); // clear of the objective line too
  hud.drawMarks(ratio);
  dirty = true;
}

/** Brings the replay box up, or puts it away until it is wanted again. */
function setBox(up) {
  boxUp = up;
  remember('box', up ? 'up' : 'down');
  const box = $('replay-box');
  if (!up && box.contains(document.activeElement)) $('tab').focus();
  showBox();
  if (!model) return;
  const { x, y, zoom } = camera;
  layout();
  if (!camera.isHome() || camera.tween) return;
  // The whole map glides into the room it now has.
  Object.assign(camera, { x, y, zoom });
  flyTo(camera.home());
}

function showBox() {
  $('replay-box').inert = !boxUp;
  $('tab').setAttribute('aria-expanded', boxUp);
  document.body.classList.toggle('tucked', !boxUp);
}

/** Tells how long the match is and what happens in it, or keeps both to itself. */
function setSpoilers(on) {
  spoilers = on;
  remember('spoilers', on ? 'shown' : 'hidden');
  seen = time; // whatever lies ahead is unwatched from here on
  showSpoilers();
  dirty = true;
}

function showSpoilers() {
  $('spoilers').setAttribute('aria-pressed', !spoilers);
  $('spoilers-first').checked = !spoilers;
}

/** Marks one hero to stand out in a crowd, or none. */
function pick(body) {
  map.picked = body;
  hud.pick(body);
  scoreboard.pick(body);
  dirty = true;
}

/** Where a hero body is, or lies, or will first appear. */
function placeOf(body) {
  const { team } = model.players.find((p) => p.bodies.includes(body));
  return whereIs(body, model.step, time) ?? model.teams[team].hall;
}

/** Picks a hero out and goes to them: once, or for as long as the camera is locked. */
function goTo(body) {
  pick(body);
  const at = placeOf(body);
  if (locked) camera.release(); // to glide over to someone new
  else if (at) flyTo({ x: at.x, y: at.y, zoom: camera.jumpZoom() });
}

/** Picks nobody. */
function drop() {
  letGo();
  pick(null);
}

/** Of a hero with several bodies, the first that is alive. */
function goToHero(player) {
  goTo(player.bodies.find((b) => !deathAt(b.deaths, time)) ?? player.bodies[0]);
}

/** Watches as the player in one seat does: their hero, and only what their team can see. */
function watch(seat) {
  const player = seated(model)[seat];
  if (!player) return;
  goToHero(player);
  setSide(player.team);
}

/** Watches as nobody in particular. */
function watchAll() {
  setSide(null);
  drop();
}

/** With nobody picked, the lock waits for whoever is picked next. */
function setLock(on) {
  locked = on;
  camera.release();
  hud.lock(on);
  dirty = true;
}

/** Lets go of whoever is being followed. */
const letGo = () => locked && map.picked && setLock(false);

function goHome() {
  letGo();
  flyTo(camera.home());
}

/** Out to the whole map, and back to where it was. */
function stepBack() {
  if (!camera.isHome()) {
    const { x, y, zoom } = camera;
    before = { x, y, zoom, held: locked && !!map.picked };
    goHome();
  } else if (before) {
    if (before.held && map.picked) setLock(true);
    else flyTo({ x: before.x, y: before.y, zoom: before.zoom });
    before = null;
  }
}

function zoomBy(factor) {
  camera.zoomAt(camera.width / 2, camera.height / 2, factor);
  dirty = true;
}

function flyTo(target) {
  camera.flyTo(target, performance.now(), calm.matches);
  dirty = true;
}

function showScores(hold, pin) {
  [held, pinned] = [hold, pin];
  const on = held || pinned;
  $('scoreboard').hidden = !on;
  $('scores').setAttribute('aria-expanded', on);
  document.body.classList.toggle('scores', on);
  dirty = true;
}

/** Shows the match as one team sees it, or everything when `side` is null. */
function setSide(side) {
  map.side = side;
  for (const team of [BLUE, RED]) $(`see-${team}`).setAttribute('aria-pressed', team === side);
  dirty = true;
}

function toggleFull() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(() => {});
}

// Pointer: drag to pan, pinch or wheel to zoom, click a hero to go there, hold to stay there

const pointers = new Map();
let travelled = 0;
let holding = 0; // the timer of a press that may become a hold
let kept = false; // it did, so the rest of the press does nothing

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  clearTimeout(holding);
  if (pointers.size > 1) return;
  travelled = 0;
  kept = false;
  const hero = e.button === 0 && map.heroAt([e.clientX, e.clientY]);
  if (!hero) return;
  holding = setTimeout(() => {
    if (travelled > 4) return;
    kept = true;
    setLock(true);
    goTo(hero.body);
  }, HOLD_MS);
});

canvas.addEventListener('pointermove', (e) => {
  const spot = [e.clientX, e.clientY];
  const before = pointers.get(e.pointerId);
  if (before) {
    const [dx, dy] = [spot[0] - before[0], spot[1] - before[1]];
    travelled += Math.hypot(dx, dy);
    if (pointers.size === 2) {
      const other = [...pointers].find(([id]) => id !== e.pointerId)[1];
      const was = Math.hypot(before[0] - other[0], before[1] - other[1]);
      const is = Math.hypot(spot[0] - other[0], spot[1] - other[1]);
      if (!camera.trail) camera.panBy(dx / 2, dy / 2);
      if (was > 0) camera.zoomAt((spot[0] + other[0]) / 2, (spot[1] + other[1]) / 2, is / was);
    } else if (travelled > 4 && !kept) {
      letGo();
      camera.panBy(dx, dy);
      canvas.classList.add('dragging');
    }
    pointers.set(e.pointerId, spot);
  }
  map.hover = e.pointerType === 'touch' ? null : spot;
  canvas.classList.toggle('on-hero', !!map.heroAt(map.hover));
  dirty = true;
});

for (const type of ['pointerup', 'pointercancel']) {
  canvas.addEventListener(type, (e) => {
    clearTimeout(holding);
    const click = type === 'pointerup' && pointers.size === 1 && travelled <= 4 && !kept;
    const hero = click && map.heroAt([e.clientX, e.clientY]);
    pointers.delete(e.pointerId);
    canvas.classList.remove('dragging');
    if (hero) goTo(hero.body);
    else if (click) drop();
  });
}

canvas.addEventListener('pointerleave', () => {
  map.hover = null;
  dirty = true;
});

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const lines = e.deltaMode === 1 ? 30 : 1;
  camera.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * lines * 0.0016));
  dirty = true;
}, { passive: false });

// Controls

for (const type of ['pointermove', 'pointerdown', 'keydown']) {
  addEventListener(type, () => (lastMove = performance.now()), { passive: true });
}
$('play').addEventListener('click', () => setPlaying(!playing));
$('slower').addEventListener('click', () => shiftRate(-1));
$('faster').addEventListener('click', () => shiftRate(1));
$('home').addEventListener('click', goHome);
$('lock').addEventListener('click', () => setLock(!locked));
$('full').addEventListener('click', toggleFull);
$('scores').addEventListener('click', () => showScores(false, !pinned));
for (const team of [BLUE, RED]) $(`see-${team}`).addEventListener('click', () => setSide(map.side === team ? null : team));
$('tab').addEventListener('click', () => setBox(!boxUp));
$('spoilers').addEventListener('click', () => setSpoilers(!spoilers));
$('spoilers-first').addEventListener('change', (e) => setSpoilers(!e.target.checked));
$('open').addEventListener('click', () => $('file').click());
$('seek').addEventListener('input', (e) => seek(Number(e.target.value)));
$('timeline').addEventListener('pointermove', (e) => hud.hint(e.clientX - $('timeline').getBoundingClientRect().left));
$('timeline').addEventListener('pointerleave', () => hud.hint(null));
$('full').hidden = !document.fullscreenEnabled;

// The game's own keys for watching a replay, and a few of a browser's habits. The game hides
// the timeline with Ctrl+T, which a browser keeps for itself, so here it is T alone.
const KEYS = {
  p: () => setPlaying(!playing),
  ' ': () => setPlaying(!playing),
  k: () => setPlaying(!playing),
  b: () => seek(time - SKIP),
  f: () => seek(time + SKIP),
  ArrowLeft: () => seek(time - SKIP),
  ArrowRight: () => seek(time + SKIP),
  '-': () => shiftRate(-1),
  '=': () => shiftRate(1),
  '+': () => shiftRate(1),
  'Ctrl+e': () => seek(opening()),
  t: () => setBox(!boxUp),
  s: () => setSpoilers(!spoilers),
  e: watchAll,
  v: () => setSide(map.side === null ? BLUE : map.side === BLUE ? RED : null),
  Backspace: drop,
  c: () => setLock(!locked),
  l: () => setLock(!locked),
  z: stepBack,
  Home: goHome,
  PageUp: () => zoomBy(1 / 1.25),
  PageDown: () => zoomBy(1.25),
  'Alt+Enter': toggleFull,
  Escape: () => (held || pinned ? showScores(false, false) : drop()),
};
for (let seat = 0; seat < 10; seat++) KEYS[(seat + 1) % 10] = () => watch(seat);

// The rest act once, however long they are held.
const REPEATS = ['b', 'f', 'ArrowLeft', 'ArrowRight', '-', '=', '+', 'PageUp', 'PageDown'];

addEventListener('keydown', (e) => {
  if (!model || !$('landing').hidden || e.target.closest?.('select')) return;
  const key = keyName(e);
  if (key === 'Tab') {
    // Tab holds the scoreboard up, as in the game. Shift+Tab steps into the controls, and
    // from there Tab moves on as it does on any page, until the keyboard leaves them again.
    if (e.shiftKey) touring = true;
    if (touring) return;
    e.preventDefault();
    if (!e.repeat) showScores(true, pinned);
    return;
  }
  // Space on a focused button already presses that button.
  if (key === ' ' && e.target.closest?.('button')) return;
  if (!KEYS[key]) return;
  e.preventDefault();
  if (!e.repeat || REPEATS.includes(key)) KEYS[key]();
});

addEventListener('keyup', (e) => {
  if (e.key === 'Tab' && held) showScores(false, false);
});
addEventListener('blur', () => held && showScores(false, pinned));
addEventListener('pointerdown', () => (touring = false));
// A button clicked with the mouse gives the keyboard back, so its keys work as before.
addEventListener('click', (e) => e.detail && e.target.closest?.('#hud button')?.blur());
addEventListener('focusout', (e) => {
  if (!e.relatedTarget) touring = false;
});

$('file').addEventListener('change', (e) => {
  open(e.target.files[0]);
  e.target.value = '';
});
addEventListener('dragover', (e) => {
  e.preventDefault();
  document.body.classList.add('dragover');
});
addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) document.body.classList.remove('dragover');
});
addEventListener('drop', (e) => {
  e.preventDefault();
  document.body.classList.remove('dragover');
  open(e.dataTransfer.files[0]);
});

// The game's own pictures

async function findPack() {
  pack = await openPack();
  $('pack').hidden = !!pack && !pack.kept; // one beside the page needs no looking after
  $('pack-none').hidden = !!pack;
  $('pack-kept').hidden = !pack;
}

/** Changes what is kept, with the panel out of reach until it is done. */
async function changePack(change) {
  tellProblem(null);
  document.body.classList.add('loading');
  try {
    if ((await change()) === false) tellProblem('error.pack');
  } catch (error) {
    console.error(error);
    tellProblem('error.keep');
  }
  await findPack();
  document.body.classList.remove('loading');
}

$('pack-choose').addEventListener('click', () => $('pack-folder').click());
$('pack-folder').addEventListener('change', (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  if (files.length) changePack(() => keepPack(files));
});
$('pack-drop').addEventListener('click', () => changePack(async () => void (await dropPack())));

// Language

function writeWords() {
  writePage();
  tellProblem(problem);
  if (!model) return;
  map.name(model);
  hud.show(model);
  scoreboard.show(model);
  pick(map.picked);
  hud.lock(locked);
  layout();
}

for (const picker of document.querySelectorAll('.language select')) {
  picker.addEventListener('change', async () => {
    try {
      await useLocale(picker.value);
      writeWords();
    } catch (error) {
      console.error(error); // the words on screen stay as they were
    }
    for (const other of document.querySelectorAll('.language select')) other.value = locale;
    picker.blur(); // back to the keys of the page
  });
}

try {
  await startText();
} catch (error) {
  console.error(error);
  $('problem').textContent = 'Part of this page did not load. Check your connection and reload the page.';
}
for (const picker of document.querySelectorAll('.language select')) {
  picker.append(...Object.entries(locales).map(([code, name]) => new Option(name, code)));
  picker.value = locale;
}
writeWords();
showBox();
showSpoilers();
document.body.classList.remove('wordless');
findPack();

const resized = new ResizeObserver(layout);
resized.observe(document.documentElement);
resized.observe($('top')); // its height depends on the language and on what is showing
document.fonts.ready.then(() => (dirty = true));
requestAnimationFrame(frame);
