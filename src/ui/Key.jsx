import { Fragment } from 'react';

/** A key as it looks on a keyboard, or the keys to press together. Not where there is likely no keyboard, unless `always`. */
export default function Key({ children, always }) {
  return (
    <kbd className={`flex flex-none items-center gap-[3px] font-head text-[14px]/none font-bold whitespace-nowrap ${always ? '' : 'pointer-coarse:hidden'}`}>
      {/* The key + is not a sign between two. */}
      {children.toString().split(/(?<=.)\+/).map((cap, i) => (
        <Fragment key={cap}>
          {i > 0 && '+'}
          <kbd className="keycap">{cap}</kbd>
        </Fragment>
      ))}
    </kbd>
  );
}
