import { createContext, useContext } from "react";

export const ToastCtx = createContext<(text: string) => void>(() => {});

/** Show a short confirmation in the polite live region. */
export function useToast(): (text: string) => void {
  return useContext(ToastCtx);
}
