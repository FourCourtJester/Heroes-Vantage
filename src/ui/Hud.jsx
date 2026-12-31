// Everything around the map while a match is on.
import { useLayoutEffect, useState } from 'react';
import { usePart, usePlayer } from '../hooks.js';
import { player as viewer } from '../player.js';
import { t } from '../text.js';
import About from './About.jsx';
import Alerts, { Victory } from './Alerts.jsx';
import Feed from './Feed.jsx';
import Briefing from './Goals.jsx';
import Help from './Help.jsx';
import IconButton from './IconButton.jsx';
import Menu from './Menu.jsx';
import { Opening } from './Problem.jsx';
import ReplayBox from './ReplayBox.jsx';
import Scoreboard from './Scoreboard.jsx';
import Selected from './Selected.jsx';
import TopBar from './TopBar.jsx';

/** What the viewer should know about how well this replay could be read. */
function Notice({ model }) {
  const [closed, setClosed] = useState(null);
  const words = model.ordersLost
    ? t('notice.orders')
    : model.untestedBuild && t('notice.newer', { build: model.untestedBuild });
  if (!words || closed === model) return null;
  return (
    <div id="notice" role="status" className="absolute bottom-(--over) left-3 flex max-w-[340px] items-start gap-2 border border-edge bg-panel py-2.5 pr-1.5 pl-3 text-[14px] sideways:bottom-[calc(var(--over)-12px)] sideways:left-[calc(var(--wing)+4px)]">
      <span>{words}</span>
      <IconButton label="close" className="size-7 flex-none text-[20px]/none" onClick={() => setClosed(model)}>×</IconButton>
    </div>
  );
}

// --gap is what lies below the replay box on a phone on its side, --over what the box and its tab take up.
const ROOM = '[--over:calc(var(--gap)+var(--box,88px)+26px)] sideways:[--row:clamp(42px,calc((100vh-104px)/5),58px)] sideways:[--wing:calc(var(--row)+clamp(56px,8vw,76px))]';

export default function Hud({ model, art, status }) {
  const boxUp = usePlayer((s) => s.boxUp);
  const help = usePlayer((s) => s.help);
  const menu = usePlayer((s) => s.menu);
  const scores = usePlayer((s) => s.held || s.pinned);

  useLayoutEffect(() => {
    // The top bar's height depends on the language, and on what is showing.
    const resized = new ResizeObserver(viewer.layout);
    resized.observe(document.documentElement);
    resized.observe(viewer.parts.top);
    return () => resized.disconnect();
  }, []);

  return (
    <div
      ref={usePart('hud')}
      id="hud"
      className={`pointer-events-none fixed inset-0 [&_button]:pointer-events-auto [&_input]:pointer-events-auto ${ROOM} ${boxUp ? '[--gap:0px] sideways:[--gap:4px]' : '[--gap:0px]'}`}
    >
      <TopBar model={model} art={art} covered={scores} />
      <Alerts model={model} covered={scores} />
      <Feed model={model} covered={scores} />
      <Victory model={model} covered={scores} />
      {!scores && <Briefing model={model} />}
      {scores && <Scoreboard model={model} art={art} />}
      <ReplayBox model={model} />
      <Notice model={model} />
      <Opening status={status} />
      {!scores && <Selected model={model} art={art} />}
      {!scores && <About model={model} />}
      {help && <Help map={model.map} />}
      {menu && <Menu page={menu} map={model.map} />}
    </div>
  );
}
