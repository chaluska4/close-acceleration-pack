// Shared button styles for the run controls.
const base =
  "inline-flex items-center justify-center gap-1 rounded-md px-4 py-2 text-[15px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";

export const buttonPrimary = `${base} bg-[var(--color-navy)] text-white hover:bg-[var(--color-navy-light)]`;
export const buttonSecondary = `${base} border border-[var(--color-border)] bg-white text-[var(--color-navy)] hover:border-[var(--color-navy)]`;
export const buttonQuiet = `${base} text-[var(--color-accent)] hover:underline px-2`;
