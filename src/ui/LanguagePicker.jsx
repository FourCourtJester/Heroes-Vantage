import { player as viewer } from '../player.js';
import { locale, locales, t } from '../text.js';

/** Every language the game speaks, each by its own name. */
export default function LanguagePicker(props) {
  const speak = (e) => {
    e.target.blur(); // back to the keys of the page
    viewer.speak(e.target.value);
  };
  return (
    <select aria-label={t('language')} value={locale ?? ''} onChange={speak} {...props}>
      {Object.entries(locales).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
    </select>
  );
}
