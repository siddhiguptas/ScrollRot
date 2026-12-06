import type { ComponentChildren } from "preact";
import { useEffect } from "preact/hooks";

export interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ComponentChildren;
}

export function Modal({ open, title, onClose, children }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        class="w-full max-w-md rounded-lg border-2 border-[#FAF9F6] bg-[#111111] text-[#FAF9F6] p-5 shadow-[6px_6px_0px_#000]"
      >
        <div class="flex items-center justify-between border-b border-dashed border-zinc-700 pb-3 mb-4">
          <h2 class="font-mono text-base font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            class="rounded border border-zinc-600 px-2 py-0.5 font-mono text-xs hover:border-[#FAF9F6] cursor-pointer"
          >
            Esc
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
