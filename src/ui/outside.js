/** Whether a click hit what lies around a dialog: the browser says the same of the dialog's own edge. */
export function outside({ target, clientX, clientY }, dialog) {
  if (target !== dialog) return false;
  const { left, right, top, bottom } = dialog.getBoundingClientRect();
  return clientX < left || clientX >= right || clientY < top || clientY >= bottom;
}
