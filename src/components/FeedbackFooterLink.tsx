"use client";

import { useEffect, useState } from "react";
import { FeedbackForm } from "@/components/FeedbackForm";
import { FEEDBACK_COPY as C } from "@/lib/feedback-copy";

/** Footer link on every page; opens the form in a small dialog. */
export function FeedbackFooterLink() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="hover:text-gray-600 transition-colors">
        {C.footerLink}
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
          onClick={(e) => e.target === e.currentTarget && setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="fb-title"
            className="relative w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-left max-h-[90dvh] overflow-y-auto"
          >
            <h2 id="fb-title" className="text-base font-semibold text-gray-900">{C.title}</h2>
            <p className="text-xs text-gray-600 mt-1 mb-4 leading-relaxed">{C.intro}</p>
            <FeedbackForm onDone={() => setOpen(false)} />
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={C.close}
              className="absolute top-3 right-4 text-gray-400 hover:text-gray-600 text-xl leading-none"
            >
              ×
            </button>
          </div>
        </div>
      )}
    </>
  );
}
