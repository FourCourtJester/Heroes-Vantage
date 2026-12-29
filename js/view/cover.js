// What stands in front of everything while a replay opens: the battleground's name over the
// painting the game itself shows there, when the viewer has it.
import { write } from './dom.js';

const LIFT_MS = 500; // as in the stylesheet

export class Cover {
  constructor(root) {
    this.root = root;
    this.painting = null;
    this.turn = 0; // tells a painting that comes late that it is no longer wanted
  }

  /** @param painting a promise of {image, release}, or of null */
  async show(name, painting) {
    this.drop();
    const { root, turn } = this;
    write(root.querySelector('strong'), name);
    root.hidden = false;
    const found = await painting;
    if (turn !== this.turn) return found?.release();
    if (!found) return;
    this.painting = found;
    found.image.alt = '';
    root.prepend(found.image);
  }

  tell(status, part) {
    write(this.root.querySelector('p'), status);
    this.root.style.setProperty('--part', part);
  }

  /** Clears the way to the match, gently unless the viewer wants no movement. */
  lift(calm) {
    if (calm) return this.drop();
    this.root.classList.add('lifting');
    this.timer = setTimeout(() => this.drop(), LIFT_MS);
  }

  drop() {
    clearTimeout(this.timer);
    this.turn++;
    this.root.hidden = true;
    this.root.classList.remove('lifting');
    this.painting?.image.remove();
    this.painting?.release();
    this.painting = null;
  }
}
