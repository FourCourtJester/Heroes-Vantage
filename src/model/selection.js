// Which units a player has selected, and so whom their orders are for. That only matters to
// someone with several heroes: the Lost Vikings are picked by clicking, or by the keys that
// call up a group.

const ACTIVE = 10; // the group that holds the selection itself; 0 to 9 are the keys

const byTag = (a, b) => a - b;

/** The units of `group`, a list of tags in order, that `mask` leaves in it. */
function keep(group, mask) {
  if (mask?.Mask) {
    const bits = BigInt(mask.Mask[1]);
    return group.filter((_, i) => !((bits >> BigInt(i)) & 1n));
  }
  if (mask?.OneIndices) return group.filter((_, i) => !mask.OneIndices.includes(i));
  if (mask?.ZeroIndices) return group.filter((_, i) => mask.ZeroIndices.includes(i));
  return group;
}

/** Follows one player's selection through the replay's input log. */
export class Selection {
  #groups = new Map();

  /** The tags of what is selected. It is a new list after every change, so it can be kept. */
  get tags() {
    return this.#groups.get(ACTIVE) ?? [];
  }

  read(e) {
    if (e.name === 'SSelectionDeltaEvent') {
      const { m_removeMask: mask, m_addUnitTags: added } = e.m_delta;
      this.#set(e.m_controlGroupId, [...keep(this.#groups.get(e.m_controlGroupId) ?? [], mask), ...added]);
    } else if (e.name === 'SControlGroupUpdateEvent') {
      const key = e.m_controlGroupIndex;
      const group = this.#groups.get(key) ?? [];
      if (e.m_controlGroupUpdate === 0) this.#set(key, this.tags);
      else if (e.m_controlGroupUpdate === 1) this.#set(key, [...group, ...this.tags]);
      else if (e.m_controlGroupUpdate === 2) this.#set(ACTIVE, keep(group, e.m_mask));
      else if (e.m_controlGroupUpdate === 3) this.#set(key, []);
    }
  }

  #set(key, tags) {
    this.#groups.set(key, [...new Set(tags)].sort(byTag)); // the game counts them in this order
  }
}
