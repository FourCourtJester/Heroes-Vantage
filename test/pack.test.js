import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { useful, wanted } from '../src/pack.js';
import { Catalog, wantedArt } from '../tools/extract/catalog.mjs';
import { readGoals, readLayout } from '../tools/extract/goals.mjs';
import { readImage, writePng } from '../tools/extract/image.mjs';
import { idAmong, placeMinimap, readBushes, readGround, readMap } from '../tools/extract/maps.mjs';
import { publish } from '../tools/extract/site.mjs';
import { Source, asLocal, standIn } from '../tools/extract/source.mjs';

/** A DDS of one 4 by 4 block. */
function dds(code, block) {
  const b = Buffer.alloc(128);
  b.write('DDS ');
  [[4, 124], [12, 4], [16, 4], [76, 32], [80, 4]].forEach(([at, value]) => b.writeUInt32LE(value, at));
  b.write(code, 84);
  return Buffer.concat([b, Buffer.from(block)]);
}

test('a compressed texture is read, see-through part and all', () => {
  // Pure red, then blue; the first dot is red, the second blue, the rest red.
  const colours = [0x00, 0xf8, 0x1f, 0x00, 0b0100, 0, 0, 0];
  const plain = readImage(dds('DXT1', colours));
  assert.deepEqual([plain.width, plain.height], [4, 4]);
  assert.deepEqual([...plain.pixels.slice(0, 8)], [255, 0, 0, 255, 0, 0, 255, 255]);
  const faded = readImage(dds('DXT5', [128, 0, 0, 0, 0, 0, 0, 0, ...colours]));
  assert.deepEqual([...faded.pixels.slice(0, 8)], [255, 0, 0, 128, 0, 0, 255, 128]);
});

test('a picture written as PNG still holds every dot', () => {
  const pixels = Uint8Array.from({ length: 3 * 2 * 4 }, (_, i) => i * 9);
  const png = writePng({ width: 3, height: 2, pixels });
  assert.equal(png.readUInt32BE(16), 3);
  assert.equal(png.readUInt32BE(20), 2);
  const at = png.indexOf('IDAT');
  assert.equal(inflateSync(png.subarray(at + 4, at + 4 + png.readUInt32BE(at - 4))).length, 2 * (1 + 3 * 4));
});

const DATA = `
  <CActorUnit default="1" id="Base"><HeroIcon value="Assets\\Textures\\##id##_face.dds"/></CActorUnit>
  <CHero id="Vik"><Portrait value="Assets\\Textures\\vik.dds"/>
    <TalentTreeArray Talent="VikSpin" Tier="1" Column="2"/>
    <HeroAbilArray Abil="VikShip" Button="Ship"><Flags index="Heroic" value="1"/></HeroAbilArray></CHero>
  <CHero id="Dummy"><Portrait value="Assets\\Textures\\dummy.dds"/></CHero>
  <CTalent id="VikSpin"><Face value="Spin"/></CTalent>
  <CButton id="Spin"><Icon value="Assets\\Textures\\spin.dds"/></CButton>
  <CButton id="Ship"><Icon value="Assets\\Textures\\ship.dds"/></CButton>
  <CActorUnit id="HeroErik" parent="Base" unitName="HeroErik"/>`;

test('the game data says which picture belongs to what', () => {
  const catalog = new Catalog();
  catalog.add(DATA);
  catalog.add('<CButton id="Ship"><Icon value="Assets\\Textures\\festive.dds"/></CButton>', true); // a brawl's own
  const art = wantedArt(catalog);
  assert.deepEqual(Object.keys(art.heroes), ['Vik']);
  assert.equal(art.heroes.Vik.portrait, 'Assets\\Textures\\vik.dds');
  assert.deepEqual(art.heroes.Vik.talents, [['VikSpin', 1, 2]]);
  assert.deepEqual(art.heroes.Vik.abilities, [{ id: 'VikShip', heroic: true, icon: 'Assets\\Textures\\ship.dds' }]);
  assert.equal(art.talents.VikSpin.icon, 'Assets\\Textures\\spin.dds');
  assert.equal(art.units.HeroErik.portrait, 'Assets\\Textures\\HeroErik_face.dds');
});

test('a picture is found whichever way its path is written', () => {
  const source = new Source(
    ['mods\\heroes.stormmod\\enus.stormassets\\Assets\\Textures\\A.dds', 'mods\\heroes.stormmod\\base.stormassets\\Assets\\Textures\\A.dds', 'x/b.png'],
    (path) => path,
    ''
  );
  assert.match(source.read(source.picture('Assets/Textures/a.dds')), /base\.stormassets/);
  assert.equal(source.picture('Assets\\Textures\\b.dds'), 'x/b.png');
  assert.equal(source.picture('Assets\\Textures\\c.dds'), null);
  const fonts = new Source(['mods/core.stormmod/base.stormassets/UI/Fonts/MetronicforBlizzard.otf'], (path) => path, '');
  assert.ok(fonts.picture('UI/Fonts/MetronicforBlizzard.otf'));
});

test('a battleground is known by its id, with or without what trails it', () => {
  const ids = ['TowersOfDoom', 'TrialGrounds', 'Trial'];
  assert.equal(idAmong(ids, ['x', 'TowersOfDoom @']), 'TowersOfDoom');
  assert.equal(idAmong(ids, ['TrialGroundsa@']), 'TrialGrounds');
  assert.equal(idAmong(ids, ['TowersOfDoomRemixed']), null);
});

test('a minimap painted a little off is lined up with the walls', () => {
  const [w, h] = [40, 40];
  const wall = (x, y) => (x > 9 && x < 16 && y > 11 && y < 30) || (x > 22 && x < 31 && y > 5 && y < 14);
  const walls = Buffer.alloc(4 + w * h);
  const pixels = new Uint8Array(4 * 4 * w * h).fill(255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) walls[4 + (h - 1 - y) * w + x] = wall(x, y) ? 1 : 0;
  for (let y = 0; y < 2 * h; y++) {
    for (let x = 0; x < 2 * w; x++) {
      // Drawn 2 cells right of the ground and 1 below it.
      pixels.fill(wall(Math.floor(x / 2) - 2, Math.floor(y / 2) - 1) ? 160 : 40, 4 * (y * 2 * w + x), 4 * (y * 2 * w + x) + 3);
    }
  }
  const info = { width: w, height: h, bounds: [0, 0, w, h] };
  const place = placeMinimap({ width: 2 * w, height: 2 * h, pixels }, info, [walls, Buffer.alloc(4 + w * h)]);
  assert.deepEqual([place.left, place.top, place.scale], [-2, h + 1, 2]);
});

const PACK = {
  heroes: {
    Vik: { portrait: 'vik.png', talents: [['VikFirst', 1, 1], ['VikHeroic', 4, 1]] },
    Tracer: { abilities: [{ id: 'TracerPulseBomb', heroic: true, icon: 'pulse.png' }, { id: 'TracerBlink', icon: null }] },
    Bare: {},
  },
  talents: { VikFirst: 'first.png', VikHeroic: 'heroic.png' },
  units: { HeroErik: { portrait: 'erik.png', icon: 'x.png' }, HeroOlaf: { icon: 'olaf.png' } },
  maps: { old: { minimap: { file: 'old.png' } }, now: { minimap: { file: 'now.png' }, loading: 'now-painting.png' } },
  mapFiles: { abc: 'old' },
  titles: { 'dragon shire': 'now' },
};

test('a match gets the pictures of its own heroes, bodies and ground', () => {
  const players = [
    { heroId: 'Vik', bodies: [{ label: 'erik' }, { label: 'olaf' }, { label: 'baleog' }] },
    { heroId: 'Vik', bodies: [{ label: '' }], heroic: { name: 'VikHeroic' }, talents: [{ loop: 1, name: 'VikHeroic' }, { loop: 2, name: 'Unheard' }] },
    { heroId: 'Tracer', bodies: [{ label: '' }], heroic: { name: 'TracerPulseBomb' } },
    { heroId: 'Bare', bodies: [{ label: '' }] },
    { heroId: null, bodies: [] },
  ];
  const casts = [{ by: [1, 0], ability: 'Taken' }, { by: [2, 0], ability: 'TracerPulseBomb' }, { by: [2, 0], ability: 'TracerBlink' }, { by: [2, 0] }];
  const abilities = { Taken: 'VikFirst', TracerPulseBomb: null, TracerBlink: null }; // the first comes with a talent
  const found = wanted(PACK, { map: { title: 'Dragon Shire', file: 'abc' }, players, casts, abilities });
  assert.equal(found.minimap.file, 'old.png'); // the very file it was played on
  assert.deepEqual(found.players, [
    { face: 'vik.png', bodies: ['erik.png', 'olaf.png', null], heroic: null, abilities: {}, talents: {} },
    { face: 'vik.png', bodies: ['vik.png'], heroic: 'heroic.png', abilities: { Taken: 'first.png' }, talents: { VikHeroic: 'heroic.png', Unheard: null } },
    { face: null, bodies: [null], heroic: 'pulse.png', abilities: { TracerPulseBomb: 'pulse.png', TracerBlink: null }, talents: {} },
    { face: null, bodies: [null], heroic: null, abilities: {}, talents: {} },
    { face: null, bodies: [], heroic: null, abilities: {}, talents: {} },
  ]);
  assert.equal(wanted(PACK, { map: { title: 'Dragon Shire', file: 'new' }, players }).minimap.file, 'now.png');
  assert.equal(wanted(PACK, { map: { title: 'Elsewhere', file: null }, players }).minimap, null);
});

test('walls are packed by the quarter, and need both halves of it', () => {
  const grid = (...cells) => Buffer.from([0, 0, 0, 0, ...cells]);
  const size = { width: 2, height: 1 };
  // The first cell has a full first quarter and half a second one; the second cell is outside the map.
  const ground = readGround(size, grid(0b0111, 0), grid(0, 0xff), grid(0b11000000, 0));
  assert.deepEqual([...ground], [0b1000_0001, 0b1111]);
  assert.equal(readGround(size, null, null, null), null);
});

test('bushes are found among what stands on a map, and are packed behind the walls', () => {
  const doodad = (type, x, y) => `<ObjectDoodad Id="1" Position="${x},${y},8" Type="${type}"/>`;
  const objects = [
    doodad('BelShirCurtain', 0.5, 0.5),
    doodad('Storm_Doodad_KingsCrest_Curtain_Large', 3, 1),
    doodad('Storm_Doodad_ArenaBazaar_Curtain', 1.5, 1.5),
    doodad('Storm_Doodad_Tree', 1.5, 0.5),
  ].join('');
  const bushes = readBushes({ width: 4, height: 2 }, objects);
  assert.deepEqual([...bushes], [1, 0, 1, 1, 0, 0, 1, 1]);
  assert.equal(readBushes({ width: 4, height: 2 }, undefined), null);
  const open = Buffer.alloc(4 + 8);
  assert.deepEqual([...readGround({ width: 4, height: 2 }, open, open, open, bushes)], [...Array(8).fill(0), ...bushes]);
});

test('only what the viewer shows is kept of a pack', () => {
  const kept = useful(PACK);
  const maps = Object.values(PACK.maps).flatMap((place) => [place.minimap?.file, place.ground, place.loading]).filter(Boolean);
  assert.ok(maps.every((file) => kept.includes(file)));
  assert.ok(Object.values(PACK.heroes).every((hero) => !hero.portrait || kept.includes(hero.portrait)));
  assert.equal(new Set(kept).size, kept.length);
  assert.ok(kept.includes('heroic.png') && kept.includes('pulse.png') && kept.includes('first.png') && !kept.includes('x.png'));
  assert.ok(!kept.includes(undefined) && !kept.includes(null));
  const fonts = { text: 'fonts/a.otf', head: 'fonts/b.otf' };
  assert.deepEqual(useful({ ...PACK, fonts }), [...kept, 'fonts/a.otf', 'fonts/b.otf']); // PACK is from before there were any
  const more = useful({ ...PACK, logo: 'art/logo.png', maps: { ...PACK.maps, x: { title: 'X', goals: ['art/1.png', null, 'art/3.png'] } } });
  assert.deepEqual(more.filter((file) => !kept.includes(file)).sort(), ['art/1.png', 'art/3.png', 'art/logo.png']);
});

test('Misha shows her own face, and only in a match with Rexxar', () => {
  const units = { ...PACK.units, RexxarMisha: { portrait: 'misha.png', icon: 'focus.png' } };
  const pack = { ...PACK, units };
  const inMatch = (manifest, heroId) => wanted(manifest, { map: { title: '', file: '' }, players: [{ heroId, bodies: [] }] }).misha;
  assert.ok(useful(pack).includes('misha.png') && !useful(pack).includes('focus.png'));
  assert.equal(inMatch(pack, 'Rexxar'), 'misha.png');
  assert.equal(inMatch(pack, 'Muradin'), null);
  assert.equal(inMatch({ ...pack, units: { RexxarMisha: { icon: 'focus.png' } } }, 'Rexxar'), null);
});

test('the pictures of a loading screen go with its three texts', async () => {
  const frame = (n, icon) => `<Frame type="Frame" name="MapObjective${n}"><Frame type="Image" name="Icon"><Texture val="${icon}"/></Frame>
    <Frame type="Label" name="Title"><Text val="@UI/MapLoadingScreen/Garden/Title${n}"/></Frame></Frame>`;
  const layout = `<Desc>${frame(1, '@UI/Seeds')}${frame(3, 'Assets\\Textures\\terror.dds')}</Desc>`;
  assert.deepEqual(readLayout(layout), { name: 'Garden', pictures: ['@UI/Seeds', null, 'Assets\\Textures\\terror.dds'] });
  const files = {
    'mods/a/gamedata/assets.txt': 'UI/Other=x.dds\r\nUI/Seeds=Assets\\Textures\\seeds.dds\r\n',
    'mods/a/ui/loadinggardenofterror.stormlayout': layout,
    'mods/a/ui/loadingempty.stormlayout': '<Desc/>',
    'mods/a/textures/storm_ui_loadscreen_warhead_icon_1.dds': '',
    'mods/a/textures/storm_ui_loadscreen_warhead_icon_2.dds': '',
  };
  const goals = await readGoals({ list: (like) => Object.keys(files).filter((path) => like.test(path)), read: async (path) => Buffer.from(files[path]) });
  const garden = ['Assets\\Textures\\seeds.dds', null, 'Assets\\Textures\\terror.dds'];
  assert.deepEqual(goals('GardenOfTerror'), garden);
  assert.deepEqual(goals(undefined, 'Garden'), garden); // by whose texts they are
  assert.deepEqual(goals('Warhead Junction'), ['icon_1', 'icon_2'].map((end) => `mods/a/textures/storm_ui_loadscreen_warhead_${end}.dds`).concat(null));
  assert.equal(goals('Empty', 'Nowhere'), null);
});

test('the site gets the part of a pack it shows, under names that fit', async () => {
  const pack = mkdtempSync(join(tmpdir(), 'pack-'));
  const out = join(pack, 'site');
  const asked = {};
  const cut = {};
  const alpha = [0, 0, 0, 0, 9, 200, 0, 90, 0]; // three by three, with a faint middle
  const sharp = (from) => {
    const image = {
      ensureAlpha: () => image,
      extractChannel: () => image,
      raw: () => ({ toBuffer: async () => ({ data: alpha, info: { width: 3, height: 3 } }) }),
      extract: (where) => ((cut[from] = where), image),
      resize: (how) => ((asked[from] = how.width), image), webp: () => image, toBuffer: async () => Buffer.from(`small ${from}`),
    };
    return image;
  };
  const put = (file, text) => {
    mkdirSync(join(pack, file, '..'), { recursive: true });
    writeFileSync(join(pack, file), text);
    return file;
  };
  try {
    const manifest = {
      version: 1, build: 5, talents: { T: put('art/t.png', 't'), Gone: 'art/gone.png' },
      heroes: { A: { portrait: put('art/a.png', 'a'), draft: put('art/draft.png', 'draft'), talents: [['T', 1, 1]], abilities: [{ id: 'Q', icon: 'art/t.png' }, { id: 'W', icon: 'art/gone.png' }] } },
      units: { Minion: { icon: put('art/minion.png', 'minion') } },
      maps: {
        one: { title: 'One. A map', size: { w: 1, h: 1 }, minimap: { file: put('maps/one/minimap.png', 'mini'), left: 2 }, ground: put('maps/one/ground.bin', 'walls'), preview: put('maps/one/preview.png', 'p'), loading: put('art/one.png', 'one'), goals: [put('art/1.png', '1'), null, 'art/gone.png'] },
        two: { title: 'Two', minimap: { file: 'maps/two/minimap.png', left: 2 } },
      },
      mapFiles: { abc: 'one' }, titles: { one: 'one' }, fonts: { text: put('fonts/m.otf', 'letters') }, logo: put('art/logo.png', 'logo'),
    };
    put('manifest.json', JSON.stringify(manifest));
    put('site/old.webp', 'from the last time');
    assert.equal((await publish({ pack, out, sharp })).files, 8);
    const site = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
    assert.deepEqual(site, {
      version: 1, build: 5, talents: { T: 'art/t.webp' },
      heroes: { A: { portrait: 'art/a.webp', talents: [['T', 1, 1]], abilities: [{ id: 'Q', icon: 'art/t.webp' }] } },
      units: {},
      maps: { one: { title: 'One. A map', size: { w: 1, h: 1 }, minimap: { file: 'maps/one/minimap.webp', left: 2 }, ground: 'maps/one/ground.bin', loading: 'art/one.webp', goals: ['art/1.webp', null, null] }, two: { title: 'Two' } },
      mapFiles: { abc: 'one' }, titles: { one: 'one' }, fonts: { text: 'fonts/m.otf' }, logo: 'art/logo.webp',
    });
    assert.deepEqual(asked, { one: 1600 }); // only the painting
    assert.deepEqual(Object.values(cut), [{ left: 1, top: 1, width: 2, height: 2 }]); // only what goes beside a text
    assert.equal(readFileSync(join(out, 'art/one.webp'), 'utf8'), 'small one');
    assert.equal(readFileSync(join(out, 'maps/one/ground.bin'), 'utf8'), 'walls');
    assert.deepEqual(readdirSync(join(out, 'art')).sort(), ['1.webp', 'a.webp', 'logo.webp', 'one.webp', 't.webp']);
    assert.ok(!existsSync(join(out, 'old.webp')));
    put('manifest.json', JSON.stringify({ version: 1, heroes: {}, units: {}, maps: {} }));
    await assert.rejects(publish({ pack, out, sharp }), /no pictures/);
    assert.ok(existsSync(join(out, 'art/a.webp'))); // a pack without any changes nothing
  } finally {
    rmSync(pack, { recursive: true, force: true });
  }
});

test('a Windows path is found under WSL', () => {
  const game = 'C:\\Program Files (x86)\\Heroes of the Storm';
  assert.equal(asLocal(game, 'linux'), '/mnt/c/Program Files (x86)/Heroes of the Storm');
  assert.equal(asLocal('D:/Games/Heroes of the Storm', 'linux'), '/mnt/d/Games/Heroes of the Storm');
  assert.equal(asLocal(game, 'win32'), game);
  assert.equal(asLocal('/mnt/c/Games', 'linux'), '/mnt/c/Games');
});

test('the game is opened through a stand-in, so that it is never written to', { skip: process.platform === 'win32' }, () => {
  const game = mkdtempSync(join(tmpdir(), 'game-'));
  let folder;
  try {
    assert.throws(() => standIn(game), /no \.build\.info/);
    mkdirSync(join(game, 'HeroesData', 'config', 'ab'), { recursive: true });
    mkdirSync(join(game, 'HeroesData', 'data'));
    mkdirSync(join(game, 'Versions'));
    writeFileSync(join(game, '.build.info'), 'build', { mode: 0o444 });
    writeFileSync(join(game, 'HeroesData', 'config', 'ab', 'abcd'), 'config', { mode: 0o444 });
    writeFileSync(join(game, 'HeroesData', 'data', 'data.000'), 'pictures');
    folder = standIn(game);
    assert.deepEqual(readdirSync(folder).sort(), ['.build.info', 'HeroesData']);
    writeFileSync(join(folder, '.build.info'), 'changed');
    writeFileSync(join(folder, 'HeroesData', 'config', 'ab', 'abcd'), 'changed');
    assert.equal(readFileSync(join(game, '.build.info'), 'utf8'), 'build');
    assert.equal(readFileSync(join(game, 'HeroesData', 'config', 'ab', 'abcd'), 'utf8'), 'config');
    assert.equal(readFileSync(join(folder, 'HeroesData', 'data', 'data.000'), 'utf8'), 'pictures');
    rmSync(folder, { recursive: true });
    assert.ok(existsSync(join(game, 'HeroesData', 'data', 'data.000')));
  } finally {
    for (const made of [game, folder]) if (made) rmSync(made, { recursive: true, force: true });
  }
});

test('a one-line note among the maps is passed over, and a broken map is not', () => {
  assert.equal(readMap(Buffer.from('Standard Data: Teams01.StormMod')), null);
  assert.throws(() => readMap(Buffer.alloc(64)));
});
