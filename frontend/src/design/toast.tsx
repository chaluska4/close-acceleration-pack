// One polite live region for short confirmations (generated, downloaded,
// reset). Errors are never toasts: they stay inline next to what failed.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ToastCtx as Ctx } from "./toastContext";
import { Icon } from "./icons";

interface Toast { id: number; text: string }

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const seq = useRef(0);
  const notify = useCallback((text: string) => setToast({ id: ++seq.current, text }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);
  return (
    <Ctx.Provider value={notify}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-[70] flex justify-center px-4 lg:justify-end lg:px-8">
        {toast ? (
          <p key={toast.id} className="fade flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-[13.5px] text-white shadow-lg">
            <Icon name="check" size={16} className="text-pos-dark" strokeWidth={2} />
            {toast.text}
          </p>
        ) : null}
      </div>
    </Ctx.Provider>
  );
}
