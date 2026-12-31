// The music and the voices of a match, from public/sounds/, as tools/extract_sounds.mjs takes them.
// The player tells it with every frame how far the match is, and it sees to what is to be heard.
// A page without the sounds is silent.
import { COMMON, cuesOf, pieceAt } from './model/cues.js';
import { LOOPS_PER_SECOND } from './model/constants.js';

const VERSION = 1;
const HOME = new URL(/* @vite-ignore */ '../sounds/', import.meta.url);
const TALK = 4; // the fastest a match can go for its voices to keep up with it
const INTRO = 75 * LOOPS_PER_SECOND; // how far into the match the music from before the gates may last
const EVEN = -18; // LUFS: louder music is turned down to this. Little of the game's is quieter, and a page can't turn it up
const DUCK = 0.35; // how much of the music is left while somebody speaks
const FADE = { swap: 2500, stop: 350, over: 4000, duck: 300 }; // ms

/** The sounds beside this page, or null. */
export async function openSounds() {
  try {
    const response = await fetch(new URL('manifest.json', HOME), { cache: 'no-cache' });
    const manifest = response.ok ? await response.json() : null;
    return manifest?.version === VERSION ? manifest : null;
  } catch {
    return null; // there are none, or the page is offline
  }
}

// Ears take a sound with a quarter of the strength for about half as loud.
const strength = ({ on, level }) => (on ? (level / 100) ** 2 : 0);
const toward = (from, to, step) => (from < to ? Math.min(to, from + step) : Math.max(to, from - step));

export class Sound {
  #make;
  #manifest = null;
  #model = null;
  #cues = [];
  #decks = []; // the two that music changes over between: {audio, gain, file, piece}
  #deck = 0; // the one in front
  #turns = {}; // piece -> how many have been played
  #voice = null; // {audio, file, speaking: 'cue', 'sample' or null}
  #duck = 1;
  #refused = false; // the browser wants a click or a key before it plays anything
  #trusted = false;
  #broken = new Set(); // files that would not play

  constructor(make = () => new Audio()) {
    this.#make = make;
  }

  /** What there is to play, or null. Three players are all it takes, and they are kept, as some browsers trust only those they know. */
  set manifest(manifest) {
    this.#manifest = manifest;
    if (!manifest || this.#voice) return;
    const audio = () => Object.assign(this.#make(), { preload: 'auto' });
    this.#decks = [0, 1].map(() => ({ audio: audio(), gain: 0, file: null, piece: null }));
    this.#voice = { audio: audio(), file: null, speaking: null };
    for (const deck of this.#decks) {
      deck.audio.addEventListener('ended', () => (deck.file = null)); // the next is chosen with the next frame
      deck.audio.addEventListener('error', () => this.#lost(deck));
    }
    this.#voice.audio.addEventListener('ended', () => (this.#voice.speaking = null));
    this.#voice.audio.addEventListener('error', () => this.#lost(this.#voice));
  }

  #lost(player) {
    if (player.file) this.#broken.add(player.file);
    player.file = player.speaking = null;
  }

  /** A click or a key: from now on the browser lets the page play. */
  allow() {
    this.#refused = false;
    if (this.#trusted || !this.#voice) return;
    this.#trusted = true;
    // Safari trusts a player only once it has been told to load by a click or a key.
    for (const { audio } of [...this.#decks, this.#voice]) if (audio.paused) audio.load();
  }

  /** A match begins, or with null there is none any more. */
  begin(model) {
    this.stop();
    this.#model = model;
    this.#turns = {};
    this.#cues = model ? cuesOf(model) : [];
  }

  /** Silence, at once. */
  stop() {
    for (const deck of this.#decks) {
      deck.audio.pause();
      Object.assign(deck, { gain: 0, file: null, piece: null });
    }
    this.hush();
  }

  /** Whoever speaks stops, as the match has jumped to another moment. */
  hush() {
    if (!this.#voice?.speaking) return;
    this.#voice.audio.pause();
    this.#voice.speaking = null;
  }

  /** Everything holds its breath, such as while the page is out of sight. */
  hold() {
    for (const { audio } of this.#decks) audio.pause();
    this.#voice?.audio.pause();
  }

  #start(player) {
    if (this.#refused || !player.audio.paused) return;
    player.audio.play()?.catch((error) => {
      if (error.name === 'NotAllowedError') this.#refused = true;
    });
  }

  #load(player, file) {
    if (player.file === file) return;
    player.file = file;
    player.audio.src = new URL(file, HOME).href;
  }

  /**
   * Another frame. The match has come from `from` to `time`, which are the same unless it runs.
   * `music` and `voice` are {on, level}, and `listening` is when the viewer sets how loud they are.
   */
  tick({ from, time, rate, side, running, listening, music, voice, elapsed }) {
    if (!this.#manifest || !this.#model) return;
    this.#speak({ from, time, rate, side, running, voice });
    this.#play({ time, running, listening, music, elapsed });
  }

  // The voices

  #fileOf = (cue, side) => {
    const file = this.#manifest.lines[cue.say[side ?? 0]];
    return this.#broken.has(file) ? null : file;
  };

  #speak({ from, time, rate, side, running, voice }) {
    const own = this.#voice;
    const loud = strength(voice);
    own.audio.volume = loud;
    if (!loud) this.hush();
    if (own.speaking) {
      if (running || own.speaking === 'sample') this.#start(own);
      else if (!own.audio.paused) own.audio.pause();
    }
    if (!running || !loud) return;
    const due = this.#cues.filter((cue) => cue.loop > from && cue.loop <= time && (rate <= TALK || cue.last)).at(-1);
    if (due && (!own.speaking || due.last)) {
      const file = this.#fileOf(due, side);
      if (file) this.#say(file, 'cue');
    } else if (!own.speaking) {
      // The next one gets ready ahead of its time.
      const next = this.#cues.find((cue) => cue.loop > time);
      const file = next && this.#fileOf(next, side);
      if (file) this.#load(own, file);
    }
  }

  #say(file, speaking) {
    const own = this.#voice;
    if (own.speaking) own.audio.pause();
    if (own.file === file) own.audio.currentTime = 0;
    this.#load(own, file);
    own.speaking = speaking;
    this.#start(own);
  }

  /** Lets the announcer be heard, for the viewer to judge how loud. */
  sample() {
    const file = this.#manifest && this.#model && this.#fileOf(this.#cues[0], 0);
    if (file) this.#say(file, 'sample');
  }

  // The music

  #filesOf(piece) {
    const { music } = this.#manifest;
    const own = music[this.#model.map.id] ?? music[COMMON];
    return (own?.[piece] ?? []).filter((file) => !this.#broken.has(file));
  }

  /** The piece to be playing now, or null for silence. */
  #wanted(time) {
    const { over } = this.#model;
    const now = this.#decks[this.#deck];
    if (time >= over) return null;
    const piece = pieceAt(this.#model, time);
    if (piece === 'intro') return now.piece ?? (this.#filesOf('intro').length ? 'intro' : 'one');
    // The one from before the gates may finish, unless it was over before they opened.
    if (now.piece === 'intro' && now.file && piece === 'one' && time < this.#model.gates + INTRO) return 'intro';
    return piece;
  }

  /** How much of a file's own strength is left once the music is evened out, as some of it is more than twice as loud. */
  #evened(file) {
    const loudness = this.#manifest.loudness?.[file];
    return loudness > EVEN ? 10 ** ((EVEN - loudness) / 20) : 1;
  }

  #next(piece) {
    const files = this.#filesOf(piece);
    if (!files.length) return null;
    const turn = (this.#turns[piece] ??= this.#model.loops);
    this.#turns[piece]++;
    return files[turn % files.length];
  }

  #play({ time, running, listening, music, elapsed }) {
    const piece = this.#wanted(time);
    const heard = (running || listening) && strength(music) > 0;
    let front = this.#decks[this.#deck];
    if (heard && piece && front.piece !== piece) {
      // Over to the other one, and this one fades.
      const change = front.file !== null;
      if (change) front = this.#decks[(this.#deck = 1 - this.#deck)];
      front.audio.pause();
      Object.assign(front, { piece, gain: change ? 0 : 1, file: null });
      const file = this.#next(piece);
      if (file) this.#load(front, file);
    } else if (heard && piece && !front.file && piece !== 'intro') {
      const file = this.#next(piece);
      if (file) {
        this.#load(front, file);
        front.audio.currentTime = 0;
      }
    }

    this.#duck = toward(this.#duck, this.#voice.speaking ? DUCK : 1, elapsed / FADE.duck);
    for (const deck of this.#decks) {
      const on = heard && deck === front && piece;
      const time = on ? FADE.swap : !heard ? FADE.stop : piece ? FADE.swap : FADE.over;
      deck.gain = toward(deck.gain, on ? 1 : 0, elapsed / time);
      deck.audio.volume = (music.level / 100) ** 2 * this.#evened(deck.file) * deck.gain * this.#duck;
      if (deck.file && deck.gain > 0) this.#start(deck);
      else if (!deck.audio.paused) deck.audio.pause();
      // What has faded for another piece is done with, and what the match has ended begins anew.
      if (!deck.gain && heard && deck.file && (deck !== front || !piece)) Object.assign(deck, { file: null, piece: null });
    }
  }
}
