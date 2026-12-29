/** A key as it looks on a keyboard. Not where there is likely none, unless `always`. */
export default function Key({ children, always }) {
  return <kbd className={`flex-none border border-edge px-1.5 py-[3px] text-center font-head text-[14px]/none font-bold whitespace-nowrap ${always ? 'min-w-[25px]' : 'pointer-coarse:hidden'}`}>{children}</kbd>;
}
