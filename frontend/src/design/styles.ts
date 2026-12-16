// Shared button styles for the Executive Finance UI.
const btnBase =
  "press inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] px-5 text-[15px] transition-[background-color,border-color,color,transform] duration-150 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-10";
export const btn = {
  /** The single primary action on a dark band. */
  gold: `${btnBase} bg-gold font-semibold text-[#17120A] hover:bg-gold-2`,
  /** Secondary action on a dark band. */
  ghostDark: `${btnBase} border border-white/20 font-medium text-white hover:border-white/35 hover:bg-white/[0.06]`,
  /** Primary action on the light workspace. */
  primary: `${btnBase} bg-brand font-semibold text-white hover:bg-[#22325A]`,
  /** Secondary action on the light workspace. */
  secondary: `${btnBase} border border-line bg-white font-medium text-ink hover:border-[#C9D0DA] hover:bg-surface-2`,
  /** Text-weight action. */
  quiet: "inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-[14px] font-medium text-brand underline-offset-4 hover:underline sm:min-h-0",
};

