// The replay player behind the page: it opens replays, keeps the clock, and owns the map and
// the camera. The page in ui/ draws `state` and calls the methods here.
//
// There are two ways to follow along. `state` changes a few times a minute, and every change
// makes a new object. The time moves with every frame, so it stays out of `state`: whatever
// depends on it listens for the frame instead. See hooks.js.
import { flushSync } from 'react-dom';
import { BLUE, LOOPS_PER_SECOND, RED } from './model/constants.js';
import { aboutAt } from './model/about.js';
import { clamp } from './model/maths.js';
import { deathAt, whereIs } from './model/moment.js';
import { linkIn, readLink } from './link.js';
import { artFor, frontFor, letterFrom, openPack, paintingFor } from './pack.js';
import { recall, remember } from './store.js';
import { chooseLocale, locale, startText, wantTalents, wantTips } from './text.js';
import { ending } from './ending.js';
import { Sound, openSounds } from './sound.js';
import { twice } from './twice.js';
import { Camera } from './view/camera.js';
import { MapView } from './view/map.js';
import { seated } from './view/names.js';

export const RATES = [0.5, 1, 2, 4, 8, 16];
const SKIP = 10 * LOOPS_PER_SECOND;
const IDLE_MS = 2800;
const LIFT_MS = 500; // as long as the cover takes to fade, in ui/Cover.jsx
const LEAD = 2 * LOOPS_PER_SECOND;
const TAB = { up: 19, down: 27 }; // how far the box's tab stands out above it, and above the screen's edge
const ROOM = 48; // between the top bar and the map, which the objective line fits into, and between the map and the tab
const LOUD = 40; // per cent, so that nobody is startled, until the viewer says otherwise
const LOW = '(max-height: 500px) and (min-width: 560px)'; // `sideways:` in styles.css

const loudness = (what) => ({
  on: recall(what) !== 'off',
  level: clamp(Number(recall(`${what}-volume`) ?? LOUD) || 0, 0, 100),
});

class Player {
  state = {
    locale: null, // null until there are words to show
    tips: null, // the language that what abilities do is loaded in
    talents: null, // and the one that the talents are
    broken: false, // the words did not load
    landing: true, // the first page is up
    busy: false, // it is out of reach, as something is being read
    progress: null, // {stage, stages} of the replay being opened
    problem: null, // the key of what went wrong
    link: null, // the address last asked for, if it was one
    cover: null, // {map, painting, lifting}
    pack: null, // the game's own pictures, if there are any
    front: null, // the address of the one behind the first page
    model: null,
    art: null,
    playing: false,
    idle: false, // the pointer rests over a match that runs
    rate: 1,
    picked: null, // the hero body that stands out
    following: false, // the camera stays on the hero picked out
    side: null, // the team whose view is shown
    about: null, // {thing, pinned}: what on the map has its card up, and whether it stays
    held: false, // the scoreboard is up for as long as Tab is down
    pinned: false, // or until it is put away
    sheet: 'stats', // which of its pages is open; 'talents' is the other
    final: false, // it shows how the match ended, whatever the time
    ended: false, // the match is over, and so is the victory
    sort: null, // {key, up}: the column it is sorted by, or null for team by team
    help: false, // the help is up
    menu: null, // the page of the menu that is up: 'main' or 'objectives'
    boxUp: recall('box') !== 'down', // the replay box is there, not put away
    paneUp: false, // whoever is picked has their panel open
    page: 'overview', // which of its pages is open; 'log' is the other
    spoilers: recall('spoilers') !== 'hidden', // the timeline tells how the match goes
    sounds: null, // the game's own sounds, if there are any
    music: loudness('music'), // {on, level}, the level in per cent
    voice: loudness('voice'), // the same for the announcer and everybody else who speaks
    effects: loudness('effects'), // and for what nobody speaks, such as a fort that falls
  };

  time = 0; // game loops; the only clock there is
  seen = 0; // the furthest point watched so far
  camera = new Camera();
  map = null;
  parts = {}; // the elements that say how much room the map has
  calm = matchMedia('(prefers-reduced-motion: reduce)');

  #low = matchMedia(LOW);
  #dirty = true;
  #lastFrame = 0;
  #lastMove = 0;
  #second = twice();
  #ending = ending();
  #sound = new Sound();
  #sheet = null; // what the scoreboard was like before the match ended on it
  #gliding = false; // the camera is still on its way to whoever it follows
  #waiting = false; // for the help or the menu to close, and the match to go on
  #halted = false; // the match goes on once the cover is off it again
  #before = null; // the view to go back to from the whole map
  #worker = null;
  #coverTurn = 0; // tells a painting that comes late that it is no longer wanted
  #lifting = 0;
  #watchers = new Set(); // of the state
  #listeners = new Set(); // for the frame

  set(patch) {
    if (Object.keys(patch).every((key) => Object.is(this.state[key], patch[key]))) return;
    this.state = { ...this.state, ...patch };
    this.#dirty = true;
    for (const watcher of [...this.#watchers]) watcher();
  }

  watchState = (watcher) => {
    this.#watchers.add(watcher);
    return () => this.#watchers.delete(watcher);
  };

  /** Calls `listener` whenever the match, or the way it is shown, has moved on. */
  onFrame = (listener) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** Gives the player its canvas and sets it going. Returns how to stop it again. */
  start(canvas) {
    this.map = new MapView(canvas, this.camera);
    let next = 0;
    const frame = (now) => {
      next = requestAnimationFrame(frame);
      this.#frame(now);
    };
    next = requestAnimationFrame(frame);
    document.fonts.ready.then(() => this.redraw());
    const off = new AbortController();
    const on = (target, type, act) => target.addEventListener(type, act, { signal: off.signal, capture: true });
    for (const type of ['pointerdown', 'pointerup', 'keydown']) on(window, type, () => this.#sound.allow());
    on(document, 'visibilitychange', () => document.hidden && this.#sound.hold()); // no frames come then
    return () => {
      cancelAnimationFrame(next);
      off.abort();
      this.#sound.stop();
    };
  }

  /** Loads the words, and looks for the game's pictures. */
  async load() {
    try {
      await startText();
      this.set({ locale });
    } catch (error) {
      console.error(error);
      this.set({ broken: true });
    }
    await Promise.all([this.#findPack(), this.#findSounds()]);
  }

  /** Whether the portraits stand along the edges of the screen. */
  get low() {
    return this.#low.matches;
  }

  redraw() {
    this.#dirty = true;
  }

  async #loadTips() {
    try {
      this.set({ tips: await wantTips() });
    } catch (error) {
      console.error(error); // abilities then have their names alone
    }
  }

  async loadTalents() {
    try {
      this.set({ talents: await wantTalents() });
    } catch (error) {
      console.error(error); // their pictures are there all the same
    }
  }

  // Opening a replay

  open(file) {
    if (!file) return;
    this.set({ link: null });
    this.#read(() => file.arrayBuffer());
  }

  /** The replay a link leads to. */
  openLink(text) {
    const address = linkIn(text);
    this.set({ link: address });
    if (address) this.#read(() => readLink(address));
    else this.set({ problem: 'error.link' });
  }

  /** A match that is on goes on until the battleground of the next one is known, and is there again if that can't be read. */
  #read(bytes) {
    this.#worker?.terminate();
    this.#uncover();
    this.#cover({ help: false, menu: null });
    this.set({ landing: !this.state.model, busy: true, problem: null, progress: { stage: 0 } });
    this.#loadTips();
    const job = (this.#worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }));
    const fail = (problem) => {
      if (job !== this.#worker) return;
      this.#uncover();
      this.set({ landing: !this.state.model, busy: false, problem, progress: null });
      job.terminate();
    };
    const match = {};
    job.onmessage = async ({ data }) => {
      if (job !== this.#worker) return;
      if (data.error) return fail(data.error);
      if (data.stage) {
        this.set({ progress: { stage: data.stage, stages: data.stages } });
        if (data.map) this.#showCover(data.map);
        return;
      }
      Object.assign(match, data);
      if (data.model) {
        match.art = await artFor(this.state.pack, data.model);
        if (job !== this.#worker) return;
        if (!match.art?.ground) return job.postMessage('paint'); // and it comes back with `ground`
      }
      job.terminate();
      this.#begin(match);
    };
    job.onerror = () => fail('error.load');
    bytes().then(
      (buffer) => job.postMessage(buffer, [buffer]),
      (error) => fail(error.key ?? 'error.open')
    );
  }

  /** Puts away what was said about a replay that could not be opened. */
  forgive() {
    this.set({ problem: null });
  }

  #begin({ model, bounds, ground, art }) {
    const { map, camera } = this;
    this.#halted = false;
    map.show(model, art, ground);
    map.picked = null;
    map.side = null;
    camera.release();
    camera.box = bounds;
    this.#before = null;
    this.#ending.reset();
    this.#sound.begin(model);
    this.time = this.seen = this.#opening(model);
    // Its panels have to be there before the map can be fitted between them.
    flushSync(() =>
      this.set({
        model, art, landing: false, busy: false, progress: null, rate: 1, playing: true, idle: false,
        picked: null, paneUp: false, following: false, side: null, about: null, held: false, pinned: false, final: false, ended: false, help: false, menu: null,
      })
    );
    this.#lastMove = performance.now();
    this.layout();
    camera.flyTo(camera.home(), 0, true);
    document.activeElement?.blur();
    this.#liftCover();
  }

  /** Before the gates open by as long as it takes to read what the battleground is about. */
  #opening = ({ loops, gates }) => Math.max(0, Math.min(loops, gates - 15 * LOOPS_PER_SECOND));

  async #showCover(map) {
    this.#dropCover();
    const turn = this.#coverTurn;
    this.#halted = this.state.playing;
    this.set({ cover: { map, painting: null, lifting: false }, landing: false, playing: false });
    const painting = await paintingFor(this.state.pack, map);
    if (painting && turn === this.#coverTurn) this.set({ cover: { ...this.state.cover, painting } });
  }

  /** Takes the cover off the match that was on before. */
  #uncover() {
    this.#dropCover();
    if (this.#halted) this.setPlaying(true);
    this.#halted = false;
  }

  /** Clears the way to the match, gently unless the viewer wants no movement. */
  #liftCover() {
    if (this.calm.matches || !this.state.cover) return this.#dropCover();
    this.set({ cover: { ...this.state.cover, lifting: true } });
    this.#lifting = setTimeout(() => this.#dropCover(), LIFT_MS);
  }

  #dropCover() {
    clearTimeout(this.#lifting);
    this.#coverTurn++;
    this.set({ cover: null });
  }

  // The clock

  #frame(now) {
    const elapsed = Math.min(250, now - this.#lastFrame);
    this.#lastFrame = now;
    const { map, camera, calm } = this;
    const { model, playing, rate, picked, following } = this.state;
    if (!model) return;
    if (this.#gliding) this.#dirty = true;
    this.#gliding = false;
    const from = this.time;
    if (playing) {
      this.time += (elapsed / 1000) * LOOPS_PER_SECOND * rate;
      this.#dirty = true;
      if (this.time >= model.loops) {
        this.time = model.loops;
        this.setPlaying(false);
      }
    }
    this.#end(elapsed);
    this.#listen(from, elapsed);
    if (camera.tween) {
      camera.update(now);
      this.#dirty = true;
    }
    if (this.#dirty && following) {
      const at = this.#placeOf(picked);
      if (at && camera.follow(at, now, calm.matches)) this.#gliding = true;
    }
    this.set({ idle: this.state.playing && now - this.#lastMove > IDLE_MS });
    if (!this.#dirty) return;
    this.#dirty = false;
    this.seen = Math.max(this.seen, this.time);
    map.draw(this.time, devicePixelRatio || 1, { rate, calm: calm.matches, asked: this.state.about?.thing });
    this.#lookAround();
    for (const listener of [...this.#listeners]) listener();
  }

  /** Puts up the card of what is under the pointer, and takes down that of what is gone. */
  #lookAround() {
    const { about, model } = this.state;
    if (about?.pinned && aboutAt(model, about.thing, this.time)) return;
    const { map } = this;
    const { thing } = map.under(map.hover);
    if (about?.pinned || thing !== (about?.thing ?? null)) this.set({ about: thing && { thing, pinned: false } });
  }

  /** Keeps the card of something on the map up, or puts away the one that is. */
  ask(thing) {
    const { about } = this.state;
    const again = about?.pinned && about.thing === thing;
    this.set({ about: thing && !again ? { thing, pinned: true } : null });
  }

  /** The viewer is at the controls. */
  stir = () => {
    this.#lastMove = performance.now();
  };

  /** The match ends on the scoreboard, once the victory has been seen. Going back puts things as they were. */
  #end(elapsed) {
    const { model, playing, help, menu, pinned, final, sheet } = this.state;
    const running = (playing || this.time >= model.loops) && !help && !menu;
    const what = this.#ending.tick(this.time >= model.over, running ? elapsed : 0);
    if (what === 'end') {
      this.#sheet = { pinned, final, sheet };
      this.set({ pinned: true, final: true, sheet: 'stats', ended: true });
    } else if (what === 'back') this.set({ ...this.#sheet, ended: false });
  }

  #listen(from, elapsed) {
    const { model, playing, help, menu, rate, side, music, voice, effects } = this.state;
    const running = (playing || this.time >= model.loops) && !help && !menu;
    this.#sound.tick({ from, time: this.time, rate, side, running, listening: !!menu, music, voice, effects, elapsed });
  }

  /** Turns the music, the voices or the effects on or off. `what` is 'music', 'voice' or 'effects'. */
  toggleSound(what) {
    if (!this.state.sounds) return;
    const { level, on } = this.state[what];
    // Turned on, it is to be heard.
    this.#setSound(what, { on: !on, level: on || level ? level : LOUD });
    if (what !== 'music' && !on) this.#sound.sample(what);
  }

  setLoudness(what, level) {
    this.#setSound(what, { on: true, level });
  }

  /** The voices and the effects are heard only now and then, so the viewer gets to hear one. */
  trySound(what) {
    this.#sound.sample(what);
  }

  #setSound(what, { on, level }) {
    remember(what, on ? 'on' : 'off');
    remember(`${what}-volume`, level);
    this.set({ [what]: { on, level } });
  }

  seek(loop) {
    this.#sound.hush();
    this.time = clamp(loop, 0, this.state.model.loops);
    this.redraw();
  }

  /** Shows how something came about: that very moment, or with the match running what led up to it. */
  relive(loop, body) {
    this.seek(this.state.playing ? loop - LEAD : loop);
    if (body) this.goTo(body);
  }

  skip(times) {
    this.seek(this.time + times * SKIP);
  }

  seekStart() {
    this.seek(this.#opening(this.state.model));
  }

  setPlaying(playing) {
    const { model } = this.state;
    if (playing && model && this.time >= model.loops) this.time = this.#opening(model);
    this.stir();
    this.set({ playing });
  }

  togglePlaying() {
    this.setPlaying(!this.state.playing);
  }

  shiftRate(by) {
    const { rate } = this.state;
    this.set({ rate: RATES[clamp(RATES.indexOf(rate) + by, 0, RATES.length - 1)] });
  }

  /**
   * Where the timeline ends: with the match or, with spoilers hidden, with what has been
   * watched of it, as the place of the handle would tell how much is left.
   */
  get end() {
    return this.state.spoilers ? this.state.model.loops : Math.max(this.seen, this.time);
  }

  // The view

  /** Fits the map between the panels. */
  layout = () => {
    const { map, camera, parts } = this;
    if (!this.state.model) return;
    const { clientWidth: width, clientHeight: height } = map.canvas;
    const ratio = devicePixelRatio || 1;
    map.canvas.width = Math.round(width * ratio);
    map.canvas.height = Math.round(height * ratio);
    // Only the box's tab is left of it when it is put away.
    const [top, bottom] = [parts.top.offsetHeight, this.state.boxUp ? parts.box.offsetHeight : 0];
    const tab = this.state.boxUp ? bottom + TAB.up : TAB.down; // the tab's upper edge
    parts.hud.style.setProperty('--under', `${top + 10}px`);
    parts.hud.style.setProperty('--box', `${bottom}px`);
    parts.hud.style.setProperty('--column', `${parts.top.offsetWidth}px`); // everything in the middle is as wide as the top bar
    // On a phone on its side the teams stand beside the map, and the objective beside the clock.
    if (this.low) camera.resize(width, height, { top: top + 4, bottom: bottom + 8, side: parts.roster.offsetWidth + 8 });
    else camera.resize(width, height, { top: top + ROOM, bottom: tab + ROOM, side: width * 0.02 });
    this.redraw();
  };

  /**
   * Opens the panel on a player's hero, or puts it away when it is open on them. The view stays
   * where it is, unless it follows someone.
   */
  inspect(player) {
    const { picked, following, paneUp, about } = this.state;
    const theirs = player.bodies.includes(picked);
    if (theirs && paneUp && !about?.pinned) return this.showPane(false);
    if (!theirs && following) this.goToHero(player);
    else this.#pick(theirs ? picked : this.#bodyOf(player));
    this.redraw();
    return this.showPane(true);
  }

  /** The same for the hero picked out or under the pointer. */
  toggleInspect() {
    const body = this.state.picked ?? this.map.heroAt(this.map.hover)?.body;
    const player = body && this.state.model.players.find((p) => p.bodies.includes(body));
    if (player) this.inspect(player);
  }

  showPane(paneUp) {
    this.set({ paneUp });
  }

  openPage(page) {
    this.set({ page });
  }

  /** Brings the replay box up, or puts it away until it is wanted again. */
  toggleBox() {
    const boxUp = !this.state.boxUp;
    remember('box', boxUp ? 'up' : 'down');
    const { camera, parts } = this;
    if (!boxUp && parts.box.contains(document.activeElement)) parts.tab.focus();
    this.set({ boxUp });
    const { x, y, zoom } = camera;
    this.layout();
    if (!camera.isHome() || camera.tween) return;
    // The whole map glides into the room it now has.
    Object.assign(camera, { x, y, zoom });
    this.#flyTo(camera.home());
  }

  /** Tells how long the match is and what happens in it, or keeps both to itself. */
  toggleSpoilers() {
    const spoilers = !this.state.spoilers;
    remember('spoilers', spoilers ? 'shown' : 'hidden');
    this.seen = this.time; // whatever lies ahead is unwatched from here on
    this.set({ spoilers });
  }

  /** Marks one hero to stand out in a crowd, or none. */
  /** Picks a hero out, or nobody. An open panel moves along to the next hero, but never opens by itself. */
  #pick(picked) {
    this.map.picked = picked;
    const { about, paneUp } = this.state;
    this.set({ picked, paneUp: paneUp && picked !== null, about: about?.pinned ? null : about });
  }

  /** Where a hero body is, or lies, or will first appear. */
  #placeOf(body) {
    const { model } = this.state;
    const { team } = model.players.find((p) => p.bodies.includes(body));
    return whereIs(body, model.step, this.time) ?? model.teams[team].hall;
  }

  /** Picks a hero out and goes to them. Whoever follows another hero follows this one from here on. */
  goTo(body) {
    this.#pick(body);
    const at = this.#placeOf(body);
    if (this.state.following) this.camera.release(); // to glide over to someone new
    else if (at) this.camera.lookAt(at, performance.now(), this.calm.matches);
    this.redraw();
  }

  /** On a phone whoever is picked goes beside the panel, `room` being where that is, or null without one. */
  cover(room) {
    const { width, height, inset } = this.camera;
    const aside = { x: 0, y: 0 };
    if (room && this.low) aside.x = (room.right - inset.side) / 2;
    else if (room && room.width > width * 0.8) aside.y = (inset.top + room.top - height) / 2;
    this.camera.shift(aside, performance.now(), this.calm.matches);
    this.redraw();
  }

  /** Of a hero with several bodies, the first that is alive. */
  #bodyOf(player) {
    return player.bodies.find((b) => !deathAt(b.deaths, this.time)) ?? player.bodies[0];
  }

  goToHero(player) {
    this.goTo(this.#bodyOf(player));
  }

  /** What a click on a hero's portrait or line does: goes to them, and the second of two follows. */
  clickHero(player, click) {
    if (this.#second(click) && player.bodies.includes(this.state.picked)) this.follow(this.state.picked);
    else this.goToHero(player);
  }

  /** Picks nobody. */
  unpick() {
    this.letGo();
    this.#pick(null);
  }

  /** Watches as the player in one seat does: their hero, and only what their team can see. */
  watch(seat) {
    const player = seated(this.state.model)[seat];
    if (!player) return;
    this.goToHero(player);
    this.setSide(player.team);
  }

  /** Watches as nobody in particular. */
  watchAll() {
    this.setSide(null);
    this.unpick();
  }

  /** Shows the match as one team sees it, or everything when `side` is null. */
  setSide(side) {
    this.map.side = side;
    this.set({ side });
  }

  nextSide() {
    const { side } = this.state;
    this.setSide(side === null ? BLUE : side === BLUE ? RED : null);
  }

  /** Stays with a hero wherever they go. */
  follow(body) {
    this.camera.release();
    this.#pick(body);
    this.set({ following: true });
    this.redraw();
  }

  /** Lets go of the hero being followed, or follows the one picked out or under the pointer. */
  toggleFollow() {
    const { following, picked } = this.state;
    const body = picked ?? this.map.heroAt(this.map.hover)?.body;
    if (following) this.letGo();
    else if (body) this.follow(body);
  }

  /** Stops following, and leaves the camera where it is. */
  letGo() {
    if (!this.state.following) return;
    this.camera.release();
    this.set({ following: false });
  }

  goHome() {
    this.letGo();
    this.#flyTo(this.camera.home());
  }

  /** Out to the whole map, and back to where it was. */
  stepBack() {
    const { camera } = this;
    const { picked, following } = this.state;
    const before = this.#before;
    if (!camera.isHome()) {
      this.#before = { x: camera.x, y: camera.y, zoom: camera.zoom, followed: following && picked };
      this.goHome();
    } else if (before) {
      if (before.followed && before.followed === picked) this.follow(picked);
      else this.#flyTo({ x: before.x, y: before.y, zoom: before.zoom });
      this.#before = null;
    }
  }

  zoomBy(factor, x = this.camera.width / 2, y = this.camera.height / 2) {
    this.camera.zoomAt(x, y, factor);
    this.redraw();
  }

  #flyTo(target) {
    this.camera.flyTo(target, performance.now(), this.calm.matches);
    this.redraw();
  }

  showScores(held, pinned) {
    this.set({ held, pinned });
  }

  /** The help and the menu cover the match, so that waits for as long as either is up. */
  #cover(patch) {
    const covered = () => this.state.help || !!this.state.menu;
    const before = covered();
    this.set(patch);
    if (covered() === before) return;
    if (!before) this.#waiting = this.state.playing;
    if (this.#waiting) this.setPlaying(before);
  }

  toggleHelp(help = !this.state.help) {
    this.#cover({ help, menu: null });
  }

  /** Opens a page of the menu, or closes it when `menu` is null. */
  showMenu(menu) {
    this.#cover({ menu, help: false });
  }

  /** Puts away whatever is in front of the map, or lets go of the hero picked out, or else brings up the menu. */
  escape() {
    const { held, pinned, about, picked, problem } = this.state;
    if (problem) this.forgive();
    else if (held || pinned) this.showScores(false, false);
    else if (about?.pinned) this.ask(null);
    else if (picked) this.unpick();
    else this.showMenu('main');
  }

  /** Back to the first page, with the match put away. */
  leave() {
    this.#sound.begin(null);
    this.map.picked = null;
    this.set({
      model: null, art: null, landing: true, playing: false, picked: null, following: false, side: null,
      about: null, held: false, pinned: false, help: false, menu: null, problem: null,
    });
  }

  // The game's own pictures

  async #findPack() {
    const pack = await openPack();
    this.set({ pack });
    frontFor(pack).then((front) => this.set({ front }));
    await letterFrom(pack);
    this.map.widths.clear(); // of labels, as measured in the lettering before
    this.layout();
  }

  async #findSounds() {
    const sounds = await openSounds();
    this.#sound.manifest = sounds;
    this.set({ sounds });
  }

  // Language

  async speak(code) {
    try {
      await chooseLocale(code);
    } catch (error) {
      console.error(error); // the words on screen stay as they were
      return;
    }
    if (this.state.model) this.map.name(this.state.model);
    this.set({ locale });
    if (this.state.model) this.#loadTips();
  }
}

export const player = new Player();
if (import.meta.env?.DEV) window.player = player; // to look around with in the console
