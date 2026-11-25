"use client";

import { useEffect } from "react";
import { HelpLink } from "@/components/HelpLink";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("App error:", error);
  }, [error]);

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="text-center max-w-sm">
        <div
          className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
          style={{ backgroundColor: "#FAB8A9" }}
        >
          <svg
            className="w-8 h-8 text-white"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"
            />
          </svg>
        </div>
        <h1 className="text-xl font-bold text-gray-900 mb-2">
          Something went wrong
        </h1>
        <p className="text-sm text-gray-500 mb-6">
          Don&apos;t worry — your photos are saved. Try refreshing, or come back
          in a moment.
        </p>
        <button
          onClick={reset}
          className="px-6 py-2.5 text-white font-semibold rounded-xl text-sm transition-colors"
          style={{ backgroundColor: "#FAB8A9" }}
        >
          Try Again
        </button>
        {/* DRAFT copy — pending Haily. */}
        <p className="mt-4 text-xs text-gray-500">
          Still stuck?{" "}
          <HelpLink
            whatHappened={`The app showed "Something went wrong"${error.digest ? ` (error ${error.digest})` : ""}.`}
            className="underline underline-offset-2"
          />
        </p>
      </div>
    </div>
  );
}
