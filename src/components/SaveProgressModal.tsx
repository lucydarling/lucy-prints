"use client";

import { useState } from "react";
import { useSaveStore } from "@/store/save-store";
import { HelpLink } from "@/components/HelpLink";
import { usePhotoStore } from "@/store/photo-store";
import { getProductForTheme } from "@/lib/photo-slots";
import { getEntrySource } from "@/lib/entry-source";

// Outer shell — only renders the form when the modal is open so useState
// initializers always read fresh values from the store on each open.
export function SaveProgressModal() {
  const showSaveModal = useSaveStore((s) => s.showSaveModal);
  if (!showSaveModal) return null;
  return <SaveProgressModalForm />;
}

function SaveProgressModalForm() {
  const setShowSaveModal = useSaveStore((s) => s.setShowSaveModal);
  const setSession = useSaveStore((s) => s.setSession);
  const setSaveStatus = useSaveStore((s) => s.setSaveStatus);
  const addToUploadQueue = useSaveStore((s) => s.addToUploadQueue);
  const setPendingBabyInfo = useSaveStore((s) => s.setPendingBabyInfo);

  // Pre-fill from pending baby info captured via the toggle popup
  const pendingBabyName = useSaveStore((s) => s.pendingBabyName);
  const pendingBabyBirthdate = useSaveStore((s) => s.pendingBabyBirthdate);
  const storedOptOut = useSaveStore((s) => s.birthdateOptOut);

  const bookTheme = usePhotoStore((s) => s.bookTheme);
  const photos = usePhotoStore((s) => s.photos);
  const notes = usePhotoStore((s) => s.notes);
  const detailsMode = usePhotoStore((s) => s.detailsMode);

  const [email, setEmail] = useState("");
  const [babyName, setBabyName] = useState(pendingBabyName);
  const [babyBirthdate, setBabyBirthdate] = useState(pendingBabyBirthdate);
  const [phone, setPhone] = useState("");
  const [smsOptIn, setSmsOptIn] = useState(false);
  const [birthdateOptOut, setBirthdateOptOut] = useState(storedOptOut);
  const [error, setError] = useState("");
  // True for a save that failed (not a form mistake the customer can fix themselves).
  const [errorNeedsHelp, setErrorNeedsHelp] = useState(false);
  const [loading, setLoading] = useState(false);

  // A pregnancy journal save asks for an email only: no baby name, no
  // birthday (its baby usually isn't born yet, and a birthday would start the
  // monthly milestone reminders), no phone/SMS (those texts are for monthly
  // baby photos). The server ignores those fields for a journal anyway.
  const isJournal = getProductForTheme(bookTheme) === "pregnancy_journal";
  // A Little Years save asks for an email and, optionally, the child's name
  // (it names the print files). No birthday or phone: those drive the
  // first-year milestone reminders, which don't apply to a toddler book.
  const isLittleYears = getProductForTheme(bookTheme) === "little_years";
  const milestoneFields = !isJournal && !isLittleYears;

  function handleOptOutChange(checked: boolean) {
    setBirthdateOptOut(checked);
    if (checked) setBabyBirthdate("");
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setErrorNeedsHelp(false);

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (milestoneFields && !birthdateOptOut && !babyBirthdate) {
      setError("Baby's birthday is required so we can send milestone reminders.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          ...(isJournal
            ? {}
            : isLittleYears
            ? { babyName: babyName.trim() || undefined }
            : {
                babyName: babyName.trim() || undefined,
                babyBirthdate: birthdateOptOut ? undefined : babyBirthdate || undefined,
                milestoneOptOut: birthdateOptOut || undefined,
                phone: phone.trim() || undefined,
                smsOptIn,
              }),
          bookTheme,
          notes: Object.keys(notes).length > 0 ? notes : undefined,
          detailsMode: detailsMode || undefined,
          entry: getEntrySource(),
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to create session");
      }

      const { token, sessionId } = await res.json();

      if (isJournal) {
        setSession(token, sessionId, email.trim());
      } else if (isLittleYears) {
        setSession(token, sessionId, email.trim(), babyName.trim() || undefined);
      } else {
        // Sync final baby info back to the pending store so it's remembered
        setPendingBabyInfo(
          babyName.trim(),
          birthdateOptOut ? "" : babyBirthdate,
          birthdateOptOut
        );

        setSession(
          token,
          sessionId,
          email.trim(),
          babyName.trim() || undefined,
          birthdateOptOut ? undefined : babyBirthdate || undefined
        );
      }
      setSaveStatus("saving");

      const croppedSlotKeys = Object.entries(photos)
        .filter(([, p]) => p.status === "cropped" && p.croppedUrl)
        .map(([key]) => key);

      if (croppedSlotKeys.length > 0) {
        addToUploadQueue(croppedSlotKeys);
      }

      setShowSaveModal(false);

      try {
        await fetch("/api/magic-link", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionToken: token }),
        });
      } catch {
        console.warn("Magic link email send failed (non-critical)");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setErrorNeedsHelp(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={() => !loading && setShowSaveModal(false)}
      />

      {/* Modal */}
      <div className="relative w-full max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl p-6 mx-4 mb-0 sm:mb-auto animate-slide-up">
        {/* Close button */}
        <button
          onClick={() => !loading && setShowSaveModal(false)}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 transition-colors"
          disabled={loading}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        {/* Header */}
        <div className="text-center mb-5">
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-3"
            style={{ backgroundColor: "#FAB8A9" }}
          >
            <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
          </div>
          <h2 className="text-lg font-bold text-gray-900">Save My Progress</h2>
          <p className="text-sm text-gray-500 mt-1">
            We&apos;ll email you a link so you can pick up where you left off — on any device.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Email — required */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Email <span className="text-red-400">*</span>
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#FAB8A9] focus:border-transparent"
            />
          </div>

          {/* Baby / child name — optional (not asked for a journal) */}
          {!isJournal && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {isLittleYears ? "Child\u2019s Name" : <>Baby&apos;s Name</>}{" "}
              <span className="text-gray-400 font-normal">(optional)</span>
            </label>
            <input
              type="text"
              value={babyName}
              onChange={(e) => setBabyName(e.target.value)}
              placeholder="e.g. Emma"
              className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#FAB8A9] focus:border-transparent"
            />
          </div>
          )}

          {milestoneFields && (<>
          {/* Baby birthdate */}
          {!birthdateOptOut && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Baby&apos;s Birthday <span className="text-red-400">*</span>
              </label>
              <input
                type="date"
                value={babyBirthdate}
                onChange={(e) => setBabyBirthdate(e.target.value)}
                className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#FAB8A9] focus:border-transparent"
              />
              <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
                We&apos;ll send gentle milestone reminders so you never miss a photo moment.
                We never sell your info.{" "}
                <a
                  href="https://www.lucydarling.com/policies/privacy-policy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-gray-600"
                >
                  Privacy Policy
                </a>
              </p>
            </div>
          )}

          {/* Milestone reminder opt-out */}
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={birthdateOptOut}
              onChange={(e) => handleOptOutChange(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-gray-300 accent-[#FAB8A9] cursor-pointer"
            />
            <span className="text-sm text-gray-500 leading-snug">
              I&apos;d rather skip milestone reminders
            </span>
          </label>

          {/* Phone — milestone reminders */}
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-100">
            <label className="block text-sm font-medium text-gray-800 mb-1">
              Phone Number
              <span className="ml-1.5 text-xs font-normal text-rose-500">Recommended</span>
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(555) 123-4567"
              className="w-full px-3 py-2.5 border border-rose-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-rose-300 focus:border-transparent bg-white"
            />
            <p className="text-xs text-rose-700 mt-1.5 leading-relaxed">
              We&apos;ll text you when it&apos;s time for each monthly photo — so you never miss a milestone moment.
            </p>

            {/* SMS opt-in — always visible when phone shown */}
            <label className="flex items-start gap-2.5 cursor-pointer mt-2.5">
              <input
                type="checkbox"
                checked={smsOptIn}
                onChange={(e) => setSmsOptIn(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-rose-500 cursor-pointer"
              />
              <span className="text-xs text-rose-700 leading-snug font-medium">
                Yes, send me monthly photo reminders via text
              </span>
            </label>
          </div>
          </>)}

          {/* Error */}
          {error && (
            <p className="text-sm text-red-500 bg-red-50 rounded-lg px-3 py-2">
              {error}
              {errorNeedsHelp && (
                <>
                  {" "}
                  {/* DRAFT copy — pending Haily. */}
                  <HelpLink whatHappened={error} className="underline underline-offset-2 whitespace-nowrap" />
                </>
              )}
            </p>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 text-white font-semibold rounded-xl transition-colors text-sm disabled:opacity-60 bg-rose-500 hover:bg-rose-600"
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Saving...
              </span>
            ) : (
              "Save & Email Me a Link"
            )}
          </button>

          <p className="text-xs text-center text-gray-400">
            Your photos are stored securely. No account needed.
            <br />
            <a
              href="https://www.lucydarling.com/policies/privacy-policy"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-gray-600"
            >
              Privacy Policy
            </a>
          </p>
        </form>
      </div>
    </div>
  );
}
