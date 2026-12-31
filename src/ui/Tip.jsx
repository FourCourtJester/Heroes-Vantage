// What a button does, for whoever rests on it or gets to it with the keyboard: its name, the key
// that does the same, and more about it where there is something to say. A tap just does it.
import { useState } from 'react';
import { besideTool } from '../view/cards.js';
import Key from './Key.jsx';
import { Card } from './PortraitCard.jsx';

/**
 * Where a tip has to keep clear of: its button, up to the top of the bar the button is in. The
 * buttons in the middle of that bar also keep clear of the tab that stands on it.
 */
const around = (button) => ({
  getBoundingClientRect() {
    const { left, right, top, bottom } = button.getBoundingClientRect();
    const over = document.querySelector(button.closest('[data-clear]')?.dataset.clear ?? 'none');
    return { left, right, top: Math.min(top, over?.getBoundingClientRect().top ?? top), bottom };
  }
});

/** What a button needs to have a tip, and the tip while it is up: [handlers, card]. `late` where one would get in the way of reading on. */
export function useTip({ title, text, hotkey, late, beside = besideTool }) {
  const [node, rest] = useState(null);
  const away = () => rest(null);
  const on = {
    onPointerEnter: (e) => { if (e.pointerType !== 'touch') rest(e.currentTarget); },
    onPointerLeave: away,
    onPointerDown: away,
    onFocus: (e) => { if (e.target.matches(':focus-visible')) rest(e.currentTarget); },
    onBlur: away,
  };
  return [on, node && title && (
    <Card portrait={{ current: around(node) }} beside={beside} late={late}>
      <div className="flex items-center justify-between gap-3 font-head text-[16px]/[1.2] font-bold">
        <span className="min-w-0 wrap-anywhere">{title}</span>
        {hotkey && <Key>{hotkey}</Key>}
      </div>
      {text && <p className="mt-0.5 text-quiet">{text}</p>}
    </Card>
  )];
}
