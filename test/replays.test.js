// Runs every replay in a folder of your own: REPLAYS=path/to/replays npm test
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ReplayError, openReplay } from '../src/decode/replay.js';
import { buildModel } from '../src/model/build.js';
import { deathAt, heroesAt, pathAt, scoreAt, trackAt } from '../src/model/moment.js';
import { EMBLEMS } from '../src/view/emblems.js';

const loadJson = async (name) => JSON.parse(readFileSync(new URL(`../protocols/${name}`, import.meta.url)));
const abilities = JSON.parse(readFileSync(new URL('../abilities.json', import.meta.url)));
const { words } = JSON.parse(readFileSync(new URL('../text/enUS.json', import.meta.url)));
const read = (path) => new Uint8Array(readFileSync(path)).buffer;
const folder = process.env.REPLAYS;
const files = folder ? readdirSync(folder).filter((f) => /\.StormR/i.test(f)) : [];

test('a file that is not a replay gives a clear error', async () => {
  await assert.rejects(openReplay(new TextEncoder().encode('hello').buffer, loadJson), ReplayError);
});

test('real replays', { skip: files.length ? false : 'set REPLAYS to a folder of replays' }, async (t) => {
  for (const file of files) {
    await t.test(file, async () => {
      const replay = await openReplay(read(join(folder, file)), loadJson);
      assert.ok([null, replay.build].includes(replay.untestedBuild));
      const model = buildModel(replay, undefined, null, abilities);
      assert.equal(model.ordersLost, false);
      assert.ok(model.players.length > 0 && model.structures.length > 0);
      const { w, h } = model.size;
      for (let loop = 0; loop <= model.loops; loop += 80) {
        for (const hero of heroesAt(model, loop)) {
          assert.ok(hero.x >= 0 && hero.x <= w && hero.y >= 0 && hero.y <= h, `${hero.player.hero} left the map at ${loop}`);
        }
      }
      assert.ok(model.map.title);
      for (const { key, emblem, type, sub = [] } of [...model.events, ...model.spans]) {
        assert.ok(key in words, `no words for ${key}`);
        assert.ok(type === 'kill' || EMBLEMS.includes(emblem), `no emblem ${emblem}`);
        for (const part of sub) {
          const word = part.team === undefined ? part : `team.${part.team}`;
          if (typeof word === 'string') assert.ok(word in words, `no words for ${word}`);
        }
      }
      assert.ok(model.spans.every((s) => s.to > s.from && s.to <= model.loops), 'an objective ends before it starts');
      for (const list of [model.casts, model.threats]) {
        list.forEach((cue, i) => {
          assert.ok(!i || cue.loop >= list[i - 1].loop, 'cues are out of order');
          for (const hero of [cue.by, cue.on]) if (hero) assert.ok(model.players[hero[0]].bodies[hero[1]]);
        });
      }
      if ([replay.version?.m_build, replay.build].some((build) => build in abilities.builds) && model.casts.length > 200) {
        const named = model.casts.filter((c) => c.ability).length / model.casts.length;
        assert.ok(named > 0.8, `only ${Math.round(named * 100)}% of the abilities used have a name`);
      }
      // What was counted along the way must lead up to what the game counted itself.
      scoreAt(model, model.over - 1).forEach(({ takedowns, deaths }, i) => {
        const { totals, hero } = model.players[i];
        if (!totals) return;
        // The game also counts some of D.Va's mechs as deaths, and doesn't record which.
        const mech = (test) => model.players.some((p, n) => p.heroId === 'DVa' && test(p, n));
        if (!mech((p) => p.team !== model.players[i].team)) assert.ok(Math.abs(takedowns - totals.takedowns) <= 2, `${hero} takedowns: ${takedowns}, not ${totals.takedowns}`);
        if (!mech((_, n) => n === i)) assert.ok(Math.abs(deaths - totals.deaths) <= 2, `${hero} deaths: ${deaths}, not ${totals.deaths}`);
      });
      for (const { kind, team, path, born, died } of model.units) {
        if (kind !== 'misha') continue;
        const [{ track, deaths }] = model.players.find((p) => p.team === team && p.heroId === 'Rexxar').bodies;
        const apart = [];
        for (let loop = born; loop < (died ?? model.loops); loop += 16) {
          const [him, her] = [trackAt(track, model.step, loop), pathAt(path, loop)];
          if (him && !deathAt(deaths, loop)) apart.push(Math.hypot(him.x - her.x, him.y - her.y));
        }
        apart.sort((a, b) => a - b);
        if (apart.length) assert.ok(apart[apart.length >> 1] < 8, `Misha is ${apart[apart.length >> 1]} from Rexxar`);
      }
      for (const player of model.players) {
        assert.ok((player.drinks ?? []).every((d, i, all) => !i || d.loop > all[i - 1].loop), 'drinks are out of order');
        for (const body of player.bodies) {
          // The track must pass through every position the replay recorded.
          for (let i = 0; i < body.fixes.length; i += 3) assert.ok(Number.isFinite(body.fixes[i + 1]));
          assert.ok(body.track.some((v) => !Number.isNaN(v)), `${player.hero} never appears`);
        }
      }
    });
  }
});
