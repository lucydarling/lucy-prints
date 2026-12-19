"use client";

import { useState } from "react";
import { FeedbackForm } from "@/components/FeedbackForm";
import { FEEDBACK_COPY as C } from "@/lib/feedback-copy";

/** One quiet line under the download. Optional; expands into the same form. */
export function AfterDownloadFeedback() {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <p className="mt-3 text-xs text-gray-500 text-center">
        {C.afterDownloadPrompt}{" "}
        <button type="button" onClick={() => setOpen(true)} className="underline hover:text-gray-700">
          {C.afterDownloadButton}
        </button>
      </p>
    );
  }
  return (
    <div className="mt-3 p-4 rounded-xl bg-gray-50 border border-gray-200">
      <FeedbackForm onDone={() => setOpen(false)} />
    </div>
  );
}
