import { useEffect, useRef } from 'react';
import { usePlayer } from '../hooks.js';
import { player as viewer } from '../player.js';
import { watchPointer } from '../pointer.js';
import { watchKeys } from '../shortcuts.js';
import { mapName, t } from '../text.js';
import Cover from './Cover.jsx';
import Hud from './Hud.jsx';
import Landing from './Landing.jsx';

function useStatus() {
  const progress = usePlayer((s) => s.progress);
  if (!progress) return '';
  return progress.stages ? `${t('loading')} ${progress.stage}/${progress.stages}` : t('loading');
}

export default function App() {
  const canvas = useRef(null);
  const model = usePlayer((s) => s.model);
  const art = usePlayer((s) => s.art);
  const idle = usePlayer((s) => s.idle);
  const locale = usePlayer((s) => s.locale); // so that a new language redraws everything
  const status = useStatus();

  useEffect(() => {
    const stops = [viewer.start(canvas.current), watchPointer(canvas.current), watchKeys()];
    return () => stops.forEach((stop) => stop());
  }, []);
  useEffect(() => {
    document.title = model ? `${mapName(model.map)} | Heroes Vantage` : 'Heroes Vantage';
  }, [model, locale]);

  return (
    <>
      <canvas
        ref={canvas}
        id="map"
        hidden={!model}
        className={`fixed inset-0 size-full touch-none ${idle ? 'cursor-none' : 'cursor-grab data-target:cursor-pointer data-dragging:cursor-grabbing'}`}
      />
      {/* Built anew in a new language: its parts are drawn again only when the match moves on. */}
      {model && <Hud key={locale} model={model} art={art} status={status} />}
      <Cover status={status} />
      <Landing status={status} />
    </>
  );
}
