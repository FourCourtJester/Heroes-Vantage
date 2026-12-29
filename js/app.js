// Ties the page together: opens a replay, keeps the clock, and redraws from it.
import { BLUE, LOOPS_PER_SECOND, RED } from './model/constants.js';
import { deathAt, whereIs } from './model/moment.js';
import { artFor, dropPack, keepPack, openPack, paintingFor } from './pack.js';
import { locale, locales, mapName, startText, t, useLocale, writePage } from './text.js';
import { Camera } from './view/camera.js';
import { Cover } from './view/cover.js';
import { usePictures } from './view/dom.js';
import { Hud } from './view/hud.js';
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
let gliding = false; // the camera is still on its way to whoever it follows
let worker = null;
let held = false; // the scoreboard is up for as long as Tab is down
let pinned = false; // or until it is put away
let touring = false; // the keyboard is moving through the controls
let locked = false; // the camera stays on whoever is picked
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
  time = Math.max(0, Math.min(model.loops, model.gates - 10 * LOOPS_PER_SECOND));
  camera.box = bounds;
  layout();
  camera.flyTo(camera.home(), 0, true);
  setRate(1);
  setPlaying(true);
  document.activeElement?.blur();
  cover.lift(calm.matches);
}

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
  const busy = document.querySelector('#replay-box:hover');
  document.body.classList.toggle('idle', playing && !busy && now - lastMove > IDLE_MS);
  if (!dirty) return;
  dirty = false;
  map.draw(time, devicePixelRatio || 1, rate, calm.matches);
  hud.update(time, rate, calm.matches);
  if (held || pinned) scoreboard.update(time);
}

function seek(loop) {
  time = Math.max(0, Math.min(model.loops, loop));
  dirty = true;
}

function setPlaying(on) {
  if (on && model && time >= model.loops) time = Math.max(0, model.gates - 10 * LOOPS_PER_SECOND);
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
  const [top, bottom] = [$('top').offsetHeight, $('replay-box').offsetHeight];
  $('hud').style.setProperty('--under', `${top + 10}px`);
  $('hud').style.setProperty('--over', `${bottom + 24}px`);
  // On a phone on its side the teams stand beside the map, and the objective beside the clock.
  if (low.matches) camera.resize(width, height, { top: top + 4, bottom: bottom + 8, side: document.querySelector('.roster').offsetWidth + 8 });
  else camera.resize(width, height, { top: top + 48, bottom: bottom + 22, side: width * 0.02 }); // clear of the objective line too
  hud.drawMarks(ratio);
  dirty = true;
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
$('open').addEventListener('click', () => $('file').click());
$('seek').addEventListener('input', (e) => seek(Number(e.target.value)));
$('timeline').addEventListener('pointermove', (e) => hud.hint(e.clientX - $('timeline').getBoundingClientRect().left));
$('timeline').addEventListener('pointerleave', () => hud.hint(null));
$('full').hidden = !document.fullscreenEnabled;

const KEYS = {
  ' ': () => setPlaying(!playing),
  k: () => setPlaying(!playing),
  ArrowLeft: () => seek(time - SKIP),
  ArrowRight: () => seek(time + SKIP),
  '-': () => shiftRate(-1),
  '+': () => shiftRate(1),
  '=': () => shiftRate(1),
  0: goHome,
  l: () => setLock(!locked),
  f: toggleFull,
  v: () => setSide(map.side === null ? BLUE : map.side === BLUE ? RED : null),
  Escape: () => (held || pinned ? showScores(false, false) : drop()),
};

addEventListener('keydown', (e) => {
  if (!model || !$('landing').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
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
  KEYS[key]();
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
document.body.classList.remove('wordless');
findPack();

const resized = new ResizeObserver(layout);
resized.observe(document.documentElement);
resized.observe($('top')); // its height depends on the language and on what is showing
document.fonts.ready.then(() => (dirty = true));
requestAnimationFrame(frame);
