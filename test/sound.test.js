import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { LINES, MUSIC, cuesOf, pieceAt, spoken } from '../src/model/cues.js';
import { Sound } from '../src/sound.js';
import { piecesOf, readMusic, takeSounds } from '../tools/extract/sounds.mjs';
import { Source } from '../tools/extract/source.mjs';
import { options } from '../tools/extract_sounds.mjs';

const GATES = 1000;
const modelOf = (rest = {}) => ({
  gates: GATES, loops: 20000, over: 19000, map: { id: 'CursedHollow' }, spans: [], structures: [],
  events: [{ loop: 19000, type: 'core', team: 1 }],
  teams: [{ levels: [{ loop: 0, level: 1 }, { loop: 9000, level: 10 }] }, { levels: [{ loop: 0, level: 1 }, { loop: 15000, level: 20 }] }],
  ...rest,
});
const span = (from, key, team = null) => ({ from, to: from + 100, key, team });
const building = (kind, team, died = null) => ({ kind, team, died });
const objective = (loop, key, team) => ({ loop, type: 'objective', key, team });

// What is said, and when

test('the announcer opens the match and names the winner', () => {
  const cues = cuesOf(modelOf());
  assert.deepEqual(cues.map(({ loop, say }) => [loop, say[0]]), [[1000, 'Default_GameStart00'], [19000, 'Default_Ending_Red00']]);
  assert.equal(cues.at(-1).last, true);
  assert.equal(cuesOf(modelOf({ events: [] })).length, 1, 'nobody won a match that was left');
});

test('objectives are announced once each, with another line the next time', () => {
  const spans = [span(2000, 'tribute.soon'), span(2500, 'tribute.up'), span(5000, 'tribute.up'), span(6000, 'temple.1'), span(6000, 'temple.2'), span(9000, 'temple.3')];
  const said = cuesOf(modelOf({ spans, events: [objective(3000, 'tribute', 0), objective(5500, 'cursed.1', 0)] })).slice(1);
  assert.deepEqual(said.map((cue) => cue.loop), [2000, 2500, 5000, 5500, 6000, 9000]);
  assert.ok(LINES['tribute.up'].includes(said[1].say[0]) && LINES['tribute.up'].includes(said[2].say[0]));
  assert.notEqual(said[1].say[0], said[2].say[0]);
  assert.ok(LINES['cursed!'].includes(said[3].say[0]));
  assert.ok(LINES.temple.includes(said[4].say[0]));
});

test('a line can be about a team, or for one', () => {
  const events = [objective(2000, 'protector', 1), objective(4000, 'webweavers.0', 0)];
  const spans = [span(6000, 'altar'), span(8000, 'terror.1', 1)];
  const said = cuesOf(modelOf({ events, spans })).slice(1);
  assert.equal(said.length, 3, 'a champion on its way says nothing');
  assert.deepEqual(said[0].say, [LINES['protector!'].red[0], LINES['protector!'].red[0]]);
  assert.ok(LINES['webweavers!'].blue.includes(said[1].say[1]));
  assert.ok(said[2].say[0].includes('RavenKing') && said[2].say[1].includes('Necromancer'));
});

test('a fort or a keep goes to the team that brought it down', () => {
  const structures = [building('keep', 0, 6000), building('fort', 1, 3000), building('fort', 0), building('tower', 0, 2000), building('core', 0, 19000), building('keep', 1, 19000)];
  assert.deepEqual(cuesOf(modelOf({ structures })).slice(1, -1), [
    { loop: 3000, say: ['Default_OutpostDestroy_Blue00', 'Default_OutpostDestroy_Blue00'] },
    { loop: 6000, say: ['Default_KeepDestroy_Red00', 'Default_KeepDestroy_Red00'] },
  ]);
});

test('the music goes by the highest level of either team', () => {
  assert.deepEqual([0, 999, 1000, 8999, 9000, 15000].map((loop) => pieceAt(modelOf(), loop)), ['intro', 'intro', 'one', 'one', 'ten', 'twenty']);
});

// Playing it

class FakeAudio {
  paused = true;
  volume = 1;
  heard = {};
  plays = [];
  #src = '';
  get src() { return this.#src; }
  set src(src) { this.#src = src; this.ended = false; }
  set currentTime(time) { this.ended = false; }
  addEventListener(type, act) { this.heard[type] = act; }
  play() {
    if (FakeAudio.refuses) return Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' }));
    this.paused = this.ended = false;
    this.plays.push(this.src.split('/').at(-1));
    return Promise.resolve();
  }
  pause() { this.paused = true; }
  load() {}
  /** Browsers tell of the end a moment after it. */
  end() { this.paused = this.ended = true; }
  finish() { this.end(); this.heard.ended(); }
}

const MANIFEST = {
  music: { CursedHollow: { intro: ['music/i.mp3'], one: ['music/a.mp3', 'music/b.mp3'], ten: ['music/c.mp3'], twenty: ['music/d.mp3'] } },
  lines: Object.fromEntries(spoken().map((line) => [line, `voice/${line}.mp3`])),
  effects: { fall: ['effects/1.mp3', 'effects/2.mp3'] },
};

function stage(model = modelOf(), manifest = MANIFEST) {
  const audios = [];
  const sound = new Sound(() => (audios.push(new FakeAudio()), audios.at(-1)));
  sound.manifest = manifest;
  sound.begin(model);
  let time = 760;
  const settings = { rate: 1, side: null, running: true, listening: false, music: { on: true, level: 100 }, voice: { on: true, level: 100 }, effects: { on: true, level: 100 } };
  const go = (to, patch = {}, frames = 1, from = time) => {
    for (let n = 0; n < frames; n++) sound.tick({ ...settings, ...patch, from: n ? to : from, time: to, elapsed: 100 });
    time = to;
  };
  const [one, two, voice, effect] = audios;
  const playing = () => [one, two].filter((a) => !a.paused).map((a) => a.src.split('/').at(-1));
  return { sound, go, one, two, voice, effect, playing };
}

test('the music opens with the intro and then goes round', () => {
  const { go, one, playing } = stage();
  go(761);
  assert.deepEqual(playing(), ['i.mp3']);
  go(1100);
  assert.deepEqual(playing(), ['i.mp3'], 'the intro may finish');
  one.finish();
  go(1200);
  const [first] = playing();
  one.finish();
  go(1300);
  assert.deepEqual([first, playing()[0]].sort(), ['a.mp3', 'b.mp3']);
});

test('another level changes the music over, and the end fades it out', () => {
  const { sound, go, one, two, playing } = stage();
  go(5000);
  assert.equal(playing().length, 1);
  go(9001);
  assert.equal(playing().length, 2, 'both for a while');
  go(9002, {}, 40);
  assert.deepEqual(playing(), ['c.mp3']);
  go(19001, {}, 60);
  assert.deepEqual(playing(), []);
  sound.hush();
  go(9500, {}, 40);
  assert.deepEqual(playing(), ['c.mp3'], 'and back again');
  assert.equal(Math.max(one.volume, two.volume), 1);
});

test('loud music is turned down to the rest, and quiet music is left alone', () => {
  const { go, one, two } = stage(modelOf(), { ...MANIFEST, loudness: { 'music/i.mp3': -20, 'music/c.mp3': -8 } });
  go(761);
  assert.equal(one.volume, 1);
  go(9001, { voice: { on: false, level: 0 } }, 40);
  const now = [one, two].find((a) => !a.paused);
  assert.equal(now.volume.toFixed(3), (10 ** (-10 / 20)).toFixed(3));
});

test('a battleground without music of its own gets the common one', () => {
  const { go, playing } = stage(modelOf({ map: { id: 'LostCavern' } }));
  go(761);
  assert.deepEqual(playing(), ['i.mp3']);
});

test('the music stops with the match, and when it is turned off', () => {
  const { go, playing } = stage();
  go(5000);
  go(5000, { running: false }, 10);
  assert.deepEqual(playing(), []);
  go(5000, { running: false, listening: true }, 10);
  assert.equal(playing().length, 1, 'but not while the viewer sets it');
  go(5001, { music: { on: false, level: 100 } }, 10);
  assert.deepEqual(playing(), []);
});

test('voices speak as the match gets there, and the music makes room', () => {
  const { sound, go, one, voice } = stage();
  go(999);
  assert.equal(voice.plays.length, 0);
  go(1001);
  assert.deepEqual(voice.plays, ['Default_GameStart00.mp3']);
  go(1002, {}, 10);
  assert.ok(one.volume < 0.5);
  go(1002, { running: false });
  assert.ok(voice.paused);
  go(1003);
  assert.ok(!voice.paused);
  voice.finish();
  go(1004, {}, 10);
  assert.equal(one.volume, 1);
  sound.hush();
  go(1500, {}, 1, 1500);
  assert.equal(voice.plays.length, 2, 'a jump past a line leaves it out');
});

test('a line waits for the one before it, but not for long', () => {
  const structures = [building('fort', 0, 2000), building('fort', 1, 2010), building('keep', 0, 3000), building('keep', 1, 3010)];
  const { go, voice } = stage(modelOf({ structures }));
  go(1999, {}, 1, 1999);
  go(2001);
  go(2011);
  assert.deepEqual(voice.plays, ['Default_OutpostDestroy_Red00.mp3']);
  voice.finish();
  go(2030);
  assert.deepEqual(voice.plays.slice(1), ['Default_OutpostDestroy_Blue00.mp3']);
  voice.finish();
  go(2999);
  go(3001);
  go(3011);
  go(3200);
  voice.finish();
  go(3201);
  assert.deepEqual(voice.plays.slice(2), ['Default_KeepDestroy_Red00.mp3']);
});

test('nothing begins again between its end and the word of it', () => {
  const { go, one, voice, effect } = stage(modelOf({ structures: [building('fort', 0, 2000)] }));
  go(1999, {}, 1, 1999);
  go(2001);
  const players = [one, voice, effect];
  const before = players.map((player) => player.plays.length);
  for (const player of players) player.end();
  go(2002);
  assert.deepEqual(players.map((player) => player.plays.length), before);
});

test('forts and keeps crumble, as loud as the effects are', () => {
  const structures = [building('fort', 0, 2000), building('keep', 0, 3000), building('keep', 1, 4000)];
  const { sound, go, effect } = stage(modelOf({ structures }));
  go(1999);
  go(2001, { voice: { on: false, level: 80 }, effects: { on: true, level: 50 } });
  assert.deepEqual([effect.plays, effect.volume], [['1.mp3'], 0.25]);
  go(2001, { running: false });
  assert.ok(effect.paused, 'it waits while the match does');
  go(2002);
  effect.finish();
  go(3001);
  assert.equal(effect.plays.at(-1), '2.mp3');
  sound.hush();
  assert.ok(effect.paused);
  const before = effect.plays.length;
  go(4001, { effects: { on: false, level: 100 } });
  assert.equal(effect.plays.length, before);
});

test('sounds from before there were effects still play', () => {
  const { effects, ...older } = MANIFEST;
  const { sound, go, voice, effect } = stage(modelOf({ structures: [building('fort', 0, 2000)] }), older);
  go(2001);
  sound.sample('effects');
  assert.ok(effects && voice.plays.length === 1 && effect.plays.length === 0);
});

test('a fast match keeps quiet, but for its end', () => {
  const spans = [span(2000, 'tribute.up')];
  const { go, voice } = stage(modelOf({ spans }));
  go(3000, { rate: 8 });
  assert.equal(voice.plays.length, 0);
  go(19010, { rate: 16 });
  assert.deepEqual(voice.plays, ['Default_Ending_Red00.mp3']);
});

test('a browser that wants a click first gets one', async () => {
  const { sound, go, playing } = stage();
  FakeAudio.refuses = true;
  go(5000);
  await null;
  await null;
  FakeAudio.refuses = false;
  go(5001);
  assert.deepEqual(playing(), []);
  sound.allow();
  go(5002);
  assert.equal(playing().length, 1);
});

test('a page without sounds stays silent', () => {
  const sound = new Sound(() => assert.fail('nothing to play'));
  sound.manifest = null;
  sound.begin(modelOf());
  sound.tick({ from: 0, time: 2000 });
  sound.allow();
  sound.sample();
  sound.begin(null);
});

// Taking it from the game

const GAME = {
  'mods/heroesdata.stormmod/base.stormdata/gamedata/soundtrackdata.xml': `
    <CSoundtrack default="1" id="Music"/>
    <CSoundtrack id="MX_RavensCourt_Intro" parent="Music"><CueArray><MasterLayer Sound="MX_Ravens_Intro"/></CueArray></CSoundtrack>
    <CSoundtrack id="MX_RavensCourt_LVL_1" parent="Music"><CueArray><MasterLayer Sound="MX_Ravens_One"/></CueArray></CSoundtrack>
    <CSoundtrack id="MX_RavensCourt_LVL_10" parent="Music"><CueArray><MasterLayer Sound="MX_Gone"/></CueArray></CSoundtrack>
    <CSoundtrack id="MX_AlteracPass_LVL01" parent="Music"><CueArray><MasterLayer Sound="MX_Ravens_One"/></CueArray></CSoundtrack>`,
  'mods/heroesdata.stormmod/base.stormdata/gamedata/sounddata.xml': `
    <CSound id="MX_Ravens_Intro" parent="MUSIC"><AssetArray File="Assets\\Music\\Intro.ogg" FacialGroup=""/></CSound>
    <CSound id="MX_Empty" parent="MUSIC"/>
    <CSound id="MX_Ravens_One" parent="MUSIC"><File value="Assets\\Music\\One.ogg"/><File value="Assets\\Music\\Two.ogg"/><File value="Assets\\Music\\Three.ogg"/></CSound>`,
  'mods/heroes.stormmod/base.stormassets/assets/music/intro.ogg': 'intro',
  'mods/heroes.stormmod/base.stormassets/assets/music/one.ogg': 'one',
  'mods/heroes.stormmod/base.stormassets/assets/music/two.ogg': 'two',
  'mods/heroesdata.stormmod/enus.stormdata/localizeddata/sounds/vo/default_gamestart00.ogg': null,
  'mods/heroesdata.stormmod/dede.stormdata/localizeddata/sounds/vo/default_gamestart00.ogg': 'los',
  'mods/heroes.stormmod/base.stormassets/assets/sounds/ui/ui_game_fort_death02.wav': 'crumble',
};
const game = () => new Source(Object.keys(GAME), async (path) => {
  if (GAME[path] === null) throw new Error('not installed');
  return Buffer.from(GAME[path]);
}, 'a made-up game');

test('the soundtracks of the game lead to files', async () => {
  const music = await readMusic(game());
  assert.deepEqual(piecesOf(music, 'RavensCourt', 2), {
    intro: ['Assets\\Music\\Intro.ogg'], one: ['Assets\\Music\\One.ogg', 'Assets\\Music\\Two.ogg'], ten: [], twenty: [],
  });
  assert.equal(piecesOf(music, 'AlteracPass', 3).one.length, 3);
});

test('the sounds are taken once each, and what is missing is told', async () => {
  const out = mkdtempSync(join(tmpdir(), 'sounds-'));
  try {
    const encode = async (data, to) => writeFileSync(to, data);
    const measure = async (path) => (path.endsWith('two.mp3') ? null : -12.5);
    const { missing, music, voice, effects, bytes } = await takeSounds({ source: game(), out, encode, measure });
    const manifest = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
    assert.deepEqual(manifest.music, {
      AlteracPass: { one: ['music/one.mp3', 'music/two.mp3'] },
      CursedHollow: { intro: ['music/intro.mp3'], one: ['music/one.mp3', 'music/two.mp3'] },
    });
    assert.deepEqual(manifest.loudness, { 'music/intro.mp3': -12.5, 'music/one.mp3': -12.5 }, 'of the music alone');
    assert.deepEqual(manifest.lines, { Default_GameStart00: 'voice/default_gamestart00.mp3' });
    assert.equal(readFileSync(join(out, 'voice/default_gamestart00.mp3'), 'utf8'), 'los', 'in the language that is installed');
    assert.deepEqual(manifest.effects, { fall: ['effects/ui_game_fort_death02.mp3'] });
    assert.deepEqual([music, voice, effects, bytes], [3, 1, 1, 21]);
    assert.ok(missing.includes('CursedHollow, ten') && missing.includes('Default_Ending_Red00'));
  } finally {
    rmSync(out, { recursive: true });
  }
});

test('the script takes the folder and how much music to have', () => {
  assert.deepEqual(options(['C:\\Games', '--variants', '1']), { game: 'C:\\Games', variants: 1 });
  assert.throws(() => options(['--variants']), /number/);
  assert.throws(() => options(['--loud']), /--loud/);
});

test('every battleground has music, and lines go by the game\'s own names', () => {
  const { maps } = JSON.parse(readFileSync(new URL('../text/enUS.json', import.meta.url), 'utf8'));
  for (const id of Object.keys(MUSIC)) assert.ok(maps[id], id);
  for (const line of spoken()) assert.match(line, /^Default_\w+00$|^\w+_\w+_\d{3}$/);
});
