# Before version 1

- **Logo.** The hexagon is right, what is inside it isn't yet. It is only the icon of the browser's tab (`public/favicon.svg`) until there is a better one.
- **First page.** Rework it once more people have said what they think of it. Two logos on it, ours above the name and the game's below, made it worse and were taken off again. The backgrounds, the button, the box for a link and the spoiler choice are fine as they are. The pack still holds the game's logo (`logo` in its manifest), in case it finds a place.
- **Top bar.** A remake is still to come.
- **Heroes out of view.** While the map is zoomed in, a hero who is off the screen could have their portrait on its edge, with an arrow to where they are, much as the game does. Not before the top bar is remade: the map runs on beneath that bar, so the edge to pin them to is the bar's and not the screen's. A second, small map was suggested for this and isn't wanted.
- **Tooltips in the hero panel.** Decide which way they open for the abilities and the talents.

# To explore

- **More sound.** Music, the lines for the start, the objectives, forts, keeps and the end, and the crumbling of forts and keeps are in. Kills and levels say nothing yet, there is only the default announcer, and all of it is in English. In Garden of Terror only the terrors are announced, as the viewer doesn't know when night falls.
- **Stripes in the hero panel.** Very faint ones on every other row, probably of the action log, might break up the monotony. Not certain to be better, so try it and look.
- **Graphs in the scoreboard.** A view that compares the two teams, experience first. What a replay records decides what kind each one can be:
  - *Over time:* experience, which is recorded for each team once a minute and split into minions, mercenaries, structures, heroes and the trickle. Levels, takedowns, deaths, camps, forts and keeps, and objectives are known to the moment.
  - *Only as final numbers:* siege and hero damage, healing and damage taken, for each player. They are recorded once, as the match ends, so they can be bars that compare players or teams, but not lines.
  - A graph over time should stop at the moment being watched, and the final numbers wait for the end, as they do in the table, so that neither spoils the match.
