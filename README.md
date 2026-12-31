# Heroes Vantage

Watch a Heroes of the Storm replay from above, in the browser, without the game.

Choose a `.StormReplay` file and the match plays on a full-screen battleground: heroes, minions, mercenaries, objectives and buildings, with the score and clock above and the replay controls below. Banners announce objectives, camps, buildings and levels 10 and 20, in any of the game's 12 languages, and Tab brings up the scoreboard. You can also watch through one team's fog of war. The replay is read on your own computer and is never uploaded.

A link to a replay works too: paste it into the box, or anywhere on the page. Your browser fetches the file straight from the site that has it, so that site has to let other pages read its files. Files on GitHub can be read. Discord refuses, as many sites do: the page then says so and offers the file as a download, which you can drop in instead.

## Run it

You need [Node.js](https://nodejs.org) 20.19 or newer, or 22.12 or newer. Install the packages once, and again when an update brings new ones:

```bash
npm install
```

Then start the viewer and open <http://localhost:5173>:

```bash
npm run dev
```

The page updates by itself as you change the code. To make the finished site and look at it the way visitors would get it:

```bash
npm run build
```

```bash
npm run preview
```

### Put it on GitHub Pages

`.github/workflows/site.yml` tests and builds every push. To publish the site, open the repository's **Settings → Pages** and set **Source** to **GitHub Actions**. GitHub only publishes from the default branch unless told otherwise, so `main` should be that branch. Then open **Actions → Site** and choose **Run workflow** on `main`. From then on, every push to `main` updates the site.

## Use the game's own pictures

The viewer shows the game's own hero portraits, a face for each of The Lost Vikings, ability icons, minimaps and paintings, and sets its text in Metronic, the game's typeface. It also learns from the game where the walls are, so heroes walk round them and nobody sees through them. All of that is in `public/pack/`, which is part of the built site.

A script takes it out of an installed copy of the game. Run it again after a game patch, in a copy of this repository that is [set up to run](#run-it).

Add two packages, one that opens the game's files and one that makes the pictures small, then run the script. A later `npm install` takes them away again, so repeat the first step if you need the script again.

```bash
npm install --no-save @jamiephan/casclib sharp
```

```bash
node tools/extract_assets.mjs "C:\Program Files (x86)\Heroes of the Storm"
```

The same command works in WSL, where `C:\` is read as `/mnt/c/`. The package's ready-made Linux build needs Ubuntu 24.04 or newer. On an older one, such as 22.04, `npm install` fails, so let Docker do both steps instead. Run this in your copy of the repository, with the path to your game:

```bash
docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -w /app \
  --mount type=bind,src="$PWD",dst=/app \
  --mount type=bind,src="/mnt/c/Program Files (x86)/Heroes of the Storm",dst=/game,readonly \
  node:26-trixie-slim \
  sh -c "npm install --no-save @jamiephan/casclib sharp && node tools/extract_assets.mjs /game"
```

Without a folder, the script tries the usual places. You can also give it a folder that [CascView](http://www.zezula.net/en/casc/main.html) unpacked, the one with `mods` in it, and then only `sharp` is needed.

The script fills two folders. `pack/` holds everything it took and stays on your computer, because Git ignores it. `public/pack/` holds only what the viewer shows, as small WebP files of about 13 MB in all. Commit that one to put it on the site. To make it again from the `pack/` you already have, run:

```bash
node tools/extract_assets.mjs --site-only
```

To look for a picture in the game without making either folder again, add `--find` and a part of its name, such as `--find logo`. What it finds goes into `pack/found/`.

The full folder looks like this:

| Path | What it holds |
| --- | --- |
| `pack/art/` | Hero portraits, talent and ability icons, minimap signs, and each battleground's loading-screen painting |
| `pack/maps/` | Each battleground's minimap, walls, replay preview and selection picture |
| `pack/fonts/` | Metronic, the typeface of the game's own screens |
| `pack/manifest.json` | Which picture belongs to which hero, unit, talent and battleground, by the names replays use |
| `pack/missing.txt` | What could not be had, and why |

To take other pictures into `pack/` as well, add part of their name, such as `--also homescreenbackground`.

### Music, voices and effects

The viewer can also play each battleground's own music and say what the game says as the match begins, as objectives come up and are won, as forts and keeps fall, and as a core does. Another script takes these sounds from the game. It needs a package that makes sounds small in place of the one for pictures.

```bash
npm install --no-save @jamiephan/casclib ffmpeg-static
```

```bash
node tools/extract_sounds.mjs "C:\Program Files (x86)\Heroes of the Storm"
```

If you need Docker for the pictures, use the same command for the sounds, with `ffmpeg-static` for `sharp` and `extract_sounds.mjs` for `extract_assets.mjs`.

It fills `public/sounds/`, which goes on the site once you commit it. Music makes up nearly all of its size: about 110 MB, with an intro and up to two tracks for each part of a match. For one track each, and about 60 MB, add `--variants 1`. The page turns the louder music down, so that it all sounds equally loud. A viewer only downloads what is about to play.

Without that folder the site is silent and shows no controls for sound.

### Publish without them

To publish without the pictures, delete `public/pack/`, or only `public/pack/fonts/` for the typeface. The viewer then draws the ground from the match, shows heroes by their initials and sets its text in Saira.

## Controls

| Action | Mouse or touch | Keyboard |
| --- | --- | --- |
| Open the menu, which pauses the match | Last button in the replay box | Esc, once nobody is picked out |
| Play or pause | Play button | P or Space |
| Skip back or forward 10 seconds | Click the timeline | B F or ← → |
| Back to the start | Start of the timeline | Ctrl+E |
| Turn the music on or off, or set how loud it, the announcers and the sound effects are | In the menu, if the site has sounds | Ctrl+M for the music, Ctrl+S for the announcers |
| Slower or faster (0.5× to 16×) | Speed buttons | − + |
| Hide or bring back the replay box | Tab on its upper edge | T |
| Hide spoilers, or show them | Question mark beside the timeline | S |
| Go to a hero and see only what their team sees | | 1 to 9, and 0 for the tenth |
| See everything, with nobody picked out | | E |
| Go to a hero and pick them out | Click their marker, their portrait or their line on the scoreboard | |
| Open a hero's panel, or close it | Magnifying glass on their portrait. While it is open, it moves along to the next hero you click | I |
| Follow a hero | Double-click their marker, their portrait or their line on the scoreboard | L or C |
| Stop following | Drag the map | L or C again |
| Stop following, and stop picking them out | Click empty ground | Esc or Backspace |
| Learn about a building, camp or objective | Rest the pointer on it, or click it to keep its card up | Esc closes the card |
| Learn what an ability does | Rest the pointer on its icon on the map, or click it to keep its card up. For a heroic, also rest on its badge in the top bar, or press and hold the badge on a touch screen | Move to a portrait to see its heroic |
| See the scoreboard | Scoreboard, in the menu | Hold Tab |
| Sort the scoreboard | Click a column's icon: the most first, then the fewest, then team by team again | |
| See the talents | Talents, on the scoreboard's lower edge | |
| See how the match ended | Tick Final numbers on the scoreboard, unless spoilers are hidden | |
| See what one team could see | Eye under that team's score | V |
| Zoom and pan | Wheel or pinch, and drag | Page Down and Page Up zoom in and out |
| See the objectives again | Objectives, in the menu | |
| Show the whole map | | Home |
| Show the whole map, then go back | | Z |
| Full screen | Full-screen button | Alt+Enter |
| Change language, or quit to open another replay | In the menu | |
| See all of this in the viewer | Help button | H, ? or F1 |

These are the game's own default keys for watching a replay, wherever a browser allows it. The differences are:

- The game has no key for fog of war itself. Its number keys show the match as one player sees it and E shows it as everyone does, so they work that way here. The number keys also go to the hero.
- The players are numbered as they stand along the top, left to right. The game uses Ctrl+1 and Ctrl+2 for the ninth and tenth, but browsers use those to change tabs, so here they are 9 and 0.
- The game hides its timeline with Ctrl+T, which opens a tab in a browser. Here it is T.
- V, S, L, H, Space, the arrows and Alt+Enter are this viewer's own.

The help lists these keys and explains the signs the viewer draws, in your language. The match waits while it is open. It ends with what the battleground is about, in the game's own words, which also stand over the map until the gates open.

The replay box stays until you put it away, and then stays away until you bring it back. For a few seconds the tab it leaves behind says how. Every key works without it, and the viewer remembers your choice.

With spoilers hidden, the timeline doesn't say how long the match is and carries no marks. It reaches only as far as you have watched, so the handle doesn't give the length away either. You can go back to anything you have seen, and skip ahead with F or →. You can also choose this on the first page, before a replay opens, and the viewer remembers it.

A target on a portrait marks the hero being followed. L and C follow whoever is picked out or, with nobody picked out, the hero under the pointer. While you follow one hero, clicking another moves the camera on to them, and zooming keeps them in the middle. When they die the camera waits where they fell, then goes to where they return.

Cores, forts, keeps, towers, mercenary camps and objectives each have a card. It says how the thing stands at this moment: whose it is, when it fell or changed hands, how damaged a core probably is, whether a camp is ready or when it returns, and what the game says it is for. The wording is the game's own wherever it has some. Cards never tell what is still to come.

On the timeline, marks above the line went blue's way and marks below it went red's. Diamonds are objectives, squares are buildings and short ticks are kills. Gold stretches of the line are times when an objective was there to be taken.

The portraits along the top carry the players' names. A name too long for its place ends in an ellipsis, and resting the pointer on the portrait opens a card with the full name, the hero and their level. Computer players, and portraits without [the game's pictures](#use-the-games-own-pictures), carry the hero's name instead.

On a phone, hold it sideways for the largest map: the teams then stand on either side of it.

While a replay opens, you see the name of its battleground, over the game's own loading-screen painting if you have [its pictures](#use-the-games-own-pictures).

The same painting, dimmed and blurred, lies behind the map during the match.

When a core falls, the winners are announced across the screen. A few seconds later, the scoreboard opens with how the match ended. Close it to look at the map, or go back in the match and it goes away by itself.

The viewer starts in your browser's language if the game has it, and remembers the one you choose.

Because Tab opens the scoreboard, Shift+Tab is the way to the buttons from the keyboard. From there Tab moves between them as usual. Esc also closes the scoreboard.

## What is recorded and what is worked out

- **Hero positions.** A replay stores a hero's position about every 15 seconds, and also when they are targeted, die or revive. Between those points, the viewer carries out the player's own clicks: heroes walk where they were sent, go round walls (the game's own if you have [its files](#use-the-games-own-pictures), or else those worked out from where units went), stop to use abilities and speed up on a mount. It then corrects the drift, so a hero always passes through each recorded position. In between, positions are estimates.
- **The Lost Vikings and Cho'gall.** The replay records which Vikings a player had selected with every click, so each of the three walks, fights and uses abilities on its own orders. When one is down, a badge on the portrait counts the seconds until they return. Gall goes wherever Cho goes.
- **Haunted Mines.** Heroes change floors at the nearest ladders, and orders given for the other floor are left out. The shafts light up while the mines are open, white dots are the undead inside, and each skull lies on the map until it is taken. The replay doesn't say which team took it, only what each had in the end, so the skull score appears once the mines have closed.
- **Misha.** Rexxar's bear is recorded as seldom as he is. In between, the viewer moves her by the game's own rules: she keeps to his heels and joins in on what he attacks, and when he sends her somewhere she waits or fights there until he calls her back or gets too far away. She can't be selected.
- **Mounts.** A horseshoe badge marks a mounted hero. Mounting up is recorded, but getting off is not. The viewer ends a ride when the hero attacks, uses an ability, is targeted by an enemy, dies or stands still for five seconds.
- **Hearthstones.** A house badge takes the horseshoe's place while a hero calls the hearthstone. The button press is recorded, but not whether the call went through. The sign stays until the hero is home, or until an order, a death or an attack that shows in the replay breaks it off.
- **Abilities.** When a player uses an ability, a ring leaves their hero and a streak runs towards where they pointed. Replays record the button press and the aim, not whether it hit. Above 4× speed these are left out, except for heroics.
- **Which ability it was.** The icon of the ability shows on the hero's marker for a moment, and a heroic's icon is larger, with a violet rim. Rest the pointer on an icon to read what the ability is called and what it does. Without the game's pictures, a badge shows the ability's key instead, a star for a heroic, or a diamond for an ability without a key. Replays give only a number for each ability, and the numbers change with every patch, so `abilities.json` lists what they mean in each version of the game. In the test replays about nineteen uses in twenty get a name. The rest are mostly parts of an ability the game doesn't show either, and an ability the viewer isn't sure of stays unnamed.
- **What abilities do.** The descriptions are the game's own, in all 12 languages, with the numbers for the hero's level at that moment. They are the current patch's figures for the ability itself: talents that change it aren't counted, and an old replay may have been played with others.
- **Heroic abilities.** These flash violet on the map and on the hero's portrait. In a version of the game that `abilities.json` doesn't know, the viewer works out which ability is the heroic from when it was picked, when it was first used and how often.
- **Cooldowns.** The badge on a portrait is the heroic that player took, which the replay does record. It is bright when the heroic is ready, and dark with the seconds left while it isn't. Replays don't record cooldowns, so they come from the game's current figures, with the talents that shorten one or add a charge. Abilities that reset or speed up others count too, and so do takedowns. What goes by hits, basic attacks or damage taken isn't in a replay, but using an ability again proves it was ready, so it then puts itself right. The basic abilities of a selected hero work the same way. An old replay may have been played with other figures. Tracer's comes back as she deals damage, so hers goes dark for 30 seconds without a number. Computer players and heroes with several bodies show which heroic they took, but not whether it is ready.
- **Vehicles.** The Dragon Knight and the Volskaya protector stay where they stand until a hero climbs in, then the hero and the vehicle move as one.
- **Being targeted.** Brackets in the enemy's colour close on a hero when an enemy player clicks them, to attack or with an ability. Computer players give no orders, so their heroes show neither cue.
- **Deaths to come.** Heroes, bosses and buildings beat orange for a few seconds before they fall, because the replay already knows the moment. The hero's portrait beats too, then its rim fills up until they return. Minions and mercenaries turn orange just before they die.
- **Crowds.** Markers that would overlap are moved apart, with a thread back to the hero's real place.
- **Deaths, levels, buildings, camps and objectives** come straight from the replay's events.
- **Objective banners.** Banners slide in on the side of the team that gained something. The line under the clock shows the objective that is coming, open or won, with a countdown where the replay gives the moment. It also keeps the score where one can be known at every moment: tributes on Cursed Hollow, guardians slain on Infernal Shrines, warheads picked up on Warhead Junction, shots fired by each temple on Sky Temple, what both cores have left on Towers of Doom, and how full each team's bar is on Volskaya Foundry and Braxis Holdout. The replay records only where those bars ended up, so the viewer fills them from who held the points and for how long, which matches the game's own figures to about a percent. Gems and doubloons are told only when a team has paid, so those scores come with the banner. Each battleground records its objective differently. The altars on Towers of Doom are timed by the game's own rules. The replay doesn't say which altar was taken, so the viewer works it out from where the players stood, and only marks an altar it is sure of. Every battleground has been checked with a full match.
- **Scoreboard.** It is set out like the game's, with damage taken and regeneration globes added at the end. Kills, assists, deaths and globes follow the match. Damage, healing and each hero's experience are only recorded when the match ends, so those columns hold a dash and can't be sorted until then. A second page shows each player's talents. They are dim until the moment they are picked, or not shown until then while spoilers are hidden, and pointing at one tells what it does. **Final numbers** switches both pages to the end of the match, wherever the match is, and is not offered while spoilers are hidden. The game's own final counts take over at the end. When a tower or minion struck last, the kill goes to a helper if the final counts leave only one possibility, and otherwise has no owner until the end. Assists on D.Va, and her own deaths, can be a few short until then, because the replay doesn't say who destroyed her mech.
- **Damage to buildings** isn't recorded, only the moment one falls. Forts, keeps and towers are therefore either standing or destroyed.
- **The state of a core.** A core carries a shield while it can't be attacked, which is until every fort and keep in one lane has fallen. That much is certain, and so is the moment it is destroyed. In between it is shown as probably at full health, damaged (it glows yellow) or critically damaged (orange). That is estimated from how many heroes attacked it and for how long, with mercenaries, bosses and catapults counting for less. How much a core takes is the middle of what 20 of them took in real matches, and one that falls is taken to have been worn down by its last siege. On Towers of Doom nothing is estimated: a core there loses a fixed amount to every shot, and the replay tells when shots are fired, so the viewer counts them and shows a health bar once it is hit. The generals of Alterac Pass have no shield, take less damage for every lane that still has a town, and heal when left alone.
- **The ground** is drawn from where units walked during the match, so rarely visited corners can be missing. With [the game's own pictures](#use-the-games-own-pictures), it is the battleground's real minimap instead.
- **Fog of war.** Replays don't record vision, so the viewer works it out from how far each hero, building and minion can see in the game. Enemy heroes and minions outside that range disappear, while buildings and captured mercenaries stay on the map, as they do in the game. Walls and bushes block sight if you have [the game's files](#use-the-games-own-pictures). Nova and Zeratul fade out when nothing has disturbed their stealth, and an enemy a player clicks on always shows. Stealth from other heroes' abilities, and abilities that reveal, are left out because the replay doesn't name the ability, so this is an estimate. In the test replays, about 97% of the enemy heroes that players clicked were already in sight by this measure. A hero you pick out stays faintly visible through the fog, and the portraits, banners and timeline always show both teams.

Replays from a newer game version than the viewer has been checked with still open, with a notice.

## Code

| Path | What it does |
| --- | --- |
| `src/main.jsx` | Starts the page |
| `src/player.js` | The clock, and everything a viewer can do to the match and the map |
| `src/hooks.js` | How the components follow the player, whether by its state or by the moment on the clock |
| `src/ui/` | The page itself, as React components |
| `src/styles.css` | Tailwind, with this page's colours, typefaces and the few shapes it has no class for |
| `src/pointer.js`, `src/shortcuts.js` | The mouse and touch on the map, and the keyboard |
| `src/worker.js` | Runs `decode/` and `model/` off the main thread, and paints the ground where the game's picture of it is missing |
| `src/decode/` | Opens the replay archive and decodes its events |
| `src/model/` | Turns events into a timeline that can be read at any moment |
| `src/view/` | The camera, and everything drawn on a canvas |
| `src/pack.js` | Finds the game's pictures and walls for a match |
| `src/sound.js` | Plays the music, the voices and the effects. What is said when is in `src/model/cues.js` |
| `src/text.js` | The words on screen, in the chosen language |
| `text/` | Words, the names of maps, heroes and abilities, and what abilities do (`text/tips/`) and talents (`text/talents/`), for each language, as JSON |
| `abilities.json` | What the numbers for abilities in replays stand for, in each game version |
| `protocols/` | Blizzard's event layouts for each game version, as JSON |
| `tools/` | Scripts that take pictures, words and event layouts from the game's files |
| `public/` | Files that go into the site as they are: the icon, the licences and, in `public/pack/` and `public/sounds/`, what the viewer shows and plays of the game |

The page is made with [React](https://react.dev), [Tailwind](https://tailwindcss.com) and [Vite](https://vite.dev). Everything on screen depends only on the current match time, so seeking backwards works the same as playing.

### Design skills for Claude

Two design skills live in `.claude/skills` and apply to this repository only: `frontend-design` (from [anthropics/skills](https://github.com/anthropics/skills) at `719bc4d`) and `web-design-guidelines` (from [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) at `18e8440`). Delete a folder to turn one off. They disagree on headings: this project uses **sentence case**, except for words taken from the game, which stay as the game writes them. The look of the game comes before the advice of either.

### Tests

```bash
npm test
```

To also run your own replays through the decoder and the model:

```bash
REPLAYS=path/to/replays npm test
```

### After a game patch

If Blizzard has published a new layout in [heroprotocol](https://github.com/Blizzard/heroprotocol), clone it and run:

```bash
python3 tools/build_protocols.py path/to/heroprotocol protocols
```

Once a replay from the new version plays correctly, raise `CHECKED_BUILD` in `src/decode/replay.js` to remove the notice.

The words in `text/` are built from the game's own strings, so new heroes and maps get their official names in every language. So are the descriptions of abilities, whose numbers are worked out from the game's own tables. The cooldowns in `src/model/cooldowns.js` come from the same place. Clone [heroesofthestorm_gamedata](https://github.com/jamiephan/heroesofthestorm_gamedata) and run:

```bash
node tools/build_text.mjs path/to/heroesofthestorm_gamedata
```

```bash
node tools/build_heroics.mjs path/to/heroesofthestorm_gamedata
```

The numbers of the abilities have to be read again for every version. Use the last part of the version's number, and do this before `build_text.mjs`, which adds the names of new abilities:

```bash
node tools/build_abilities.mjs 98858=path/to/heroesofthestorm_gamedata
```

`build_text.mjs` lists any string it needs that the game no longer has. The few phrases the game doesn't have, such as the front page and the error messages, are in `tools/own_words.mjs`. They have not been checked by native speakers.

## Credits

- The archive and event decoders in `src/decode/vendor/` are from [HotSixors](https://github.com/k-jboon/hotsixors) by Klaas-Jan Boon, under the [MIT licence](public/licenses/hotsixors-MIT.txt). `mpq.js` derives from mpyq by Aku Kotkavuo, and its licence is in the file.
- The event layouts are from [heroprotocol](https://github.com/Blizzard/heroprotocol) by Blizzard Entertainment, under the [MIT licence](public/licenses/heroprotocol-MIT.txt).
- Hero, map and objective names, and most banner text, are Blizzard Entertainment's own wording from the game, by way of [heroesofthestorm_gamedata](https://github.com/jamiephan/heroesofthestorm_gamedata).
- The typeface for whatever Metronic lacks is [Saira](https://github.com/Omnibus-Type/Saira), under the [SIL Open Font License](public/licenses/saira-OFL.txt).
- Metronic, from the game files, is a typeface of Mostardesign Studio. It is not covered by the licence of this project.
- The built site includes React, under the MIT licence. The build writes that licence, and those of any other package it includes, to `licenses/packages.md`.

This is a fan project, not affiliated with or endorsed by Blizzard Entertainment. The pictures and the typeface in `public/pack/`, and any sounds in `public/sounds/`, belong to Blizzard Entertainment and their other owners. They are shown here for fans of the game and are not offered for reuse.
