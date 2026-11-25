"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { usePhotoStore } from "@/store/photo-store";
import { useSaveStore } from "@/store/save-store";
import { getBookProgress, getBookSlots, getPrintAspectRatio, getProductForTheme, type PrintSize } from "@/lib/photo-slots";
import { bookPrintItems, slotPrint, summarizePrints } from "@/lib/print-summary";
import { downloadPhotosZip } from "@/lib/download-zip";
import { trackEvent, nextDownloadNumber } from "@/lib/track-event";
import { SaveProgressModal } from "@/components/SaveProgressModal";
import { BabyInfoModal } from "@/components/BabyInfoModal";
import { useAutoUpload } from "@/hooks/useAutoUpload";
import { DownloadReviewPrompt } from "@/components/ReviewPromptCard";
import { AfterDownloadFeedback } from "@/components/AfterDownloadFeedback";
import { PrintOrderSection } from "@/components/PrintOrderSection";
import { BirthdateCard } from "@/components/BirthdateCard";
import { StorageFullBanner } from "@/components/StorageFullBanner";
import { HelpLink } from "@/components/HelpLink";
import { SaveReminder } from "@/components/SaveReminder";
import { CropsLoading } from "@/components/CropsLoading";
import { useStorageStatus } from "@/store/storage-status";

export default function ReviewPage() {
  const photos = usePhotoStore((s) => s.photos);
  const extras = usePhotoStore((s) => s.extras);
  const bookTheme = usePhotoStore((s) => s.bookTheme);
  const notes = usePhotoStore((s) => s.notes);
  const regionLayouts = usePhotoStore((s) => s.regionLayouts);
  const babyName = useSaveStore((s) => s.babyName);
  // A saved book is one with a session token. (sessionId is "" after a
  // resume — the API never exposes it — so it can't mean "saved".)
  const sessionToken = useSaveStore((s) => s.sessionToken);
  const setShowSaveModal = useSaveStore((s) => s.setShowSaveModal);
  const router = useRouter();
  const cropsLoading = useStorageStatus((s) => s.cropsLoading);

  // Keep syncing crops to the cloud here too: the save modal queues them at download
  // time, and without this they wait until the customer next opens /upload.
  useAutoUpload();
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  // Set when creating the ZIP fails. Shown inline (an alert() can't carry a help link).
  const [downloadFailed, setDownloadFailed] = useState(false);
  const [showTrimExample, setShowTrimExample] = useState(false);
  const pendingDownload = useRef(false);
  const [pad3x3, setPad3x3] = useState(false);
  const [padAllTo4x6, setPadAllTo4x6] = useState(false);

  useEffect(() => {
    if (!bookTheme) {
      router.replace("/");
    }
  }, [bookTheme, router]);

  // One call per finished ZIP: the post-save auto-download and executeDownload
  // are mutually exclusive (see handleDownload), so each ZIP records one event.
  // Fire-and-forget: never awaited, never throws.
  function recordDownload(padAll: boolean, pad3: boolean) {
    if (!sessionToken || !bookTheme) return;
    const slots = getBookSlots(bookTheme, regionLayouts);
    const slotCount = slots.filter((slot) => photos[slot.key]?.croppedUrl).length;
    const extrasCount = extras.filter((e) => e.croppedUrl).length;
    const has3x3 =
      summarizePrints(bookPrintItems(slots, photos, extras)).countBySize["3x3"] > 0;
    trackEvent(sessionToken, "zip_downloaded", {
      photo_count: slotCount,
      extras_count: extrasCount,
      print_option: padAll ? "all-on-4x6" : pad3 && has3x3 ? "pad-3x3-to-4x4" : "as-is",
      book_product: getProductForTheme(bookTheme) ?? "memory_book",
      download_number: nextDownloadNumber(sessionToken),
    });
  }

  // After save modal completes, auto-trigger the pending download
  useEffect(() => {
    if (!pendingDownload.current || !sessionToken || !bookTheme) return;
    pendingDownload.current = false;
    setDownloading(true);
    downloadPhotosZip(photos, extras, bookTheme, {
      pad3x3to4x4:
        !padAllTo4x6 &&
        pad3x3 &&
        summarizePrints(bookPrintItems(getBookSlots(bookTheme, regionLayouts), photos, extras))
          .countBySize["3x3"] > 0,
      padAllTo4x6,
      regionLayouts,
      babyName,
      notes,
    })
      .then(() => {
        recordDownload(padAllTo4x6, pad3x3);
        setDownloaded(true);
      })
      .catch((err) => {
        console.error("Download error:", err);
        setDownloadFailed(true);
      })
      .finally(() => setDownloading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionToken]);

  if (!bookTheme) {
    return null;
  }
  // Photos are read back from the browser just after the page loads.
  if (cropsLoading) return <CropsLoading />;

  // The slots being filled — for a book with regions, only the photos its
  // chosen layouts use, each at the size it will print.
  const slots = getBookSlots(bookTheme, regionLayouts);
  const uploadedSlots = slots.filter((slot) => {
    const photo = photos[slot.key];
    return photo && photo.status !== "empty";
  });

  // Prints by size — every photo counts under its own size, so a size this
  // page doesn't know about can't silently drop out of the totals.
  const summary = summarizePrints(bookPrintItems(slots, photos, extras));
  const count3x3 = summary.countBySize["3x3"];
  const count5x5 = summary.countBySize["5x5"];
  const paddedSizes = summary.rows.filter((r) => r.paddedTo4x4).map((r) => r.size);
  const totalPhotos = summary.total;
  const progress = getBookProgress(bookTheme, photos, regionLayouts);
  const isJournal = getProductForTheme(bookTheme) === "pregnancy_journal";
  const missingCount = progress.total - progress.done;

  // What will actually land in the ZIP: only photos that have been cropped
  // (downloadPhotosZip bundles croppedUrl only). Uploaded-but-not-cropped
  // photos count toward totalPhotos but produce nothing — gate the download
  // on this so an empty ZIP can never be created silently.
  const downloadableCount =
    slots.filter((slot) => photos[slot.key]?.croppedUrl).length +
    extras.filter((e) => e.croppedUrl).length;
  const uncroppedCount = totalPhotos - downloadableCount;

  const executeDownload = async () => {
    setDownloadFailed(false);
    setDownloading(true);
    try {
      await downloadPhotosZip(photos, extras, bookTheme, {
        pad3x3to4x4: !padAllTo4x6 && pad3x3 && count3x3 > 0,
        padAllTo4x6,
        regionLayouts,
        babyName,
        notes,
      });
      recordDownload(padAllTo4x6, pad3x3);
      setDownloaded(true);
    } catch (err) {
      console.error("Download error:", err);
      setDownloadFailed(true);
    } finally {
      setDownloading(false);
    }
  };

  const handleDownload = () => {
    if (downloading) return;
    if (downloadableCount === 0) {
      alert(
        "None of your photos are ready to download yet. Open each photo and tap Done to crop it first."
      );
      return;
    }
    if (!sessionToken) {
      pendingDownload.current = true;
      setShowSaveModal(true);
      return;
    }
    executeDownload();
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-100">
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center gap-3">
          <button
            onClick={() => router.push("/upload")}
            className="p-1 -ml-1 text-gray-400 hover:text-gray-600"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15.75 19.5L8.25 12l7.5-7.5"
              />
            </svg>
          </button>
          <h1 className="text-lg font-bold text-gray-900">Your Photos</h1>
          {/* DRAFT copy — pending Haily. */}
          <HelpLink className="ml-auto text-xs font-medium text-gray-500 underline underline-offset-2 hover:text-gray-800 whitespace-nowrap" />
        </div>
      </div>

      <StorageFullBanner />
      <SaveReminder />
      <BirthdateCard />

      <div className="max-w-2xl mx-auto px-4 py-6">
        {/* Photo grid preview */}
        <div className="mb-6">
          <h2 className="text-sm font-semibold text-gray-800 mb-3">
            Your Photos ({totalPhotos})
          </h2>
          <div className="grid grid-cols-4 gap-2">
            {uploadedSlots.map((slot) => {
              const photo = photos[slot.key];
              const url = photo?.croppedUrl || photo?.previewUrl;
              return (
                <div
                  key={slot.key}
                  className="rounded-lg overflow-hidden bg-gray-100 relative"
                  style={{ aspectRatio: getPrintAspectRatio(slotPrint(slot).size, slotPrint(slot).orientation) }}
                >
                  {url && (
                    <Image
                      src={url}
                      alt={slot.prompt}
                      fill
                      unoptimized
                      className="object-cover"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Missing photos warning */}
        {missingCount > 0 && (
          <div className="mb-6 p-4 rounded-xl bg-amber-50 border border-amber-200">
            <p className="text-sm text-amber-800 font-medium">
              {isJournal
                ? `${missingCount} photo spot${missingCount > 1 ? "s" : ""} still empty`
                : `${missingCount} photo${missingCount > 1 ? "s" : ""} not yet uploaded`}
            </p>
            <p className="text-xs text-amber-600 mt-1">
              You can still order what you have and come back for the rest later.
            </p>
            <button
              onClick={() => router.push("/upload")}
              className="mt-2 text-xs font-medium text-amber-700 underline"
            >
              Go back and add more
            </button>
          </div>
        )}

        {/* Order summary */}
        <div className="p-4 rounded-xl bg-white border border-gray-100 shadow-sm mb-6">
          <h2 className="text-sm font-semibold text-gray-800 mb-3">
            Order Summary
          </h2>
          <div className="space-y-2">
            {summary.rows.map((row) => (
              <div key={row.size} className="flex justify-between text-sm">
                <span className="text-gray-600">
                  {row.size}&quot; prints x {row.count}
                  {row.paddedTo4x4 && (
                    <>
                      {" "}
                      <span className="text-gray-400">(padded to 4x4&quot;)</span>
                    </>
                  )}
                </span>
                <span className="text-gray-400">Included</span>
              </div>
            ))}
            <div className="border-t border-gray-100 pt-2 mt-2">
              <div className="flex justify-between text-sm font-semibold">
                <span className="text-gray-800">Total prints</span>
                <span className="text-gray-800">{totalPhotos}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Download section — primary action */}
        {totalPhotos > 0 && (
          <div className="mb-4">
            {/* Print compatibility notice */}
            {(count3x3 > 0 || paddedSizes.length > 0) && (
              <div className="mb-3 p-3 rounded-xl bg-amber-50 border border-amber-100">
                <p className="text-xs font-semibold text-amber-800 mb-1">About your print sizes</p>
                <p className="text-xs text-amber-700 leading-relaxed mb-2">
                  Most print services only offer standard sizes like 4x4&quot; and 4x6&quot;.
                  {paddedSizes.length > 0 && <> Your {formatSizeList(paddedSizes)} photos are automatically padded to 4x4&quot; with a trim guide — order as 4x4&quot; and cut along the line.</>}
                  {count3x3 > 0 && <> Your 3x3&quot; photos can optionally be padded the same way.</>}
                </p>
                <p className="text-xs text-amber-600 leading-relaxed mb-2">
                  We recommend downloading once to check, then confirming with your printer before ordering. When in doubt, download both versions.
                </p>
                <button
                  type="button"
                  onClick={() => setShowTrimExample(!showTrimExample)}
                  className="text-xs text-amber-700 underline hover:text-amber-900"
                >
                  {showTrimExample ? "Hide example" : "See what this looks like"}
                </button>
                {showTrimExample && (
                  <div className="mt-2">
                    <Image
                      src="/trim-guide-example.svg"
                      alt="Diagram showing how 3x3 and 4x3 photos are padded to 4x4 with a dashed trim line"
                      width={280}
                      height={160}
                      className="w-full rounded-lg border border-amber-100"
                      unoptimized
                    />
                  </div>
                )}
                {count3x3 > 0 && (
                  <label className="flex items-center gap-2.5 cursor-pointer mt-3 pt-2 border-t border-amber-100">
                    <input
                      type="checkbox"
                      checked={pad3x3}
                      onChange={(e) => setPad3x3(e.target.checked)}
                      className="w-4 h-4 rounded accent-[#FAB8A9] shrink-0"
                    />
                    <span className="text-xs text-amber-800 font-medium">
                      Also pad 3x3&quot; photos to 4x4&quot; with trim guides
                    </span>
                  </label>
                )}
              </div>
            )}

            {/* 4x6 universal option */}
            <div className="mb-3 p-3 rounded-xl bg-gray-50 border border-gray-100">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={padAllTo4x6}
                  onChange={(e) => setPadAllTo4x6(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#FAB8A9] shrink-0"
                />
                <span className="text-xs text-gray-700 font-medium">
                  Download all photos as 4x6&quot; with trim guides
                </span>
              </label>
              <p className="text-xs text-gray-400 mt-1.5 ml-[26px] leading-relaxed">
                Every photo gets placed on a standard 4x6&quot; sheet — order one size at any print service and trim to fit. Great if your printer only offers 4x6&quot;.
                {count5x5 > 0 && (
                  <> Your 5x5&quot; photos stay 5x5&quot;: they&apos;re too big for a 4x6&quot; sheet.</>
                )}
              </p>
            </div>

            {/* Not-yet-cropped warning — the ZIP only contains cropped photos */}
            {uncroppedCount > 0 && (
              <div className="mb-3 p-3 rounded-xl bg-amber-50 border border-amber-200">
                <p className="text-xs font-semibold text-amber-800 mb-0.5">
                  {downloadableCount === 0
                    ? "No photos are ready to download yet"
                    : `${uncroppedCount} photo${uncroppedCount > 1 ? "s" : ""} won't be included`}
                </p>
                <p className="text-xs text-amber-700 leading-relaxed">
                  {downloadableCount === 0
                    ? "Open each photo and tap Done to crop it — only cropped photos can be downloaded."
                    : "Photos need to be cropped before they can be downloaded. Open each one and tap Done."}
                </p>
                <button
                  onClick={() => router.push("/upload")}
                  className="mt-1.5 text-xs font-medium text-amber-700 underline"
                >
                  Go back and finish cropping
                </button>
              </div>
            )}

            {downloadFailed && (
              <p role="alert" className="mb-2 text-xs text-red-600">
                Something went wrong creating the download. Please try again.{" "}
                {/* DRAFT copy — pending Haily. */}
                <HelpLink
                  whatHappened="Something went wrong creating the download."
                  className="underline underline-offset-2 whitespace-nowrap"
                />
              </p>
            )}

            <button
              onClick={handleDownload}
              disabled={downloading || downloadableCount === 0}
              className="w-full py-3 bg-rose-500 hover:bg-rose-600 text-white font-semibold rounded-xl text-sm disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
            >
              {downloading ? (
                <>
                  <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Creating ZIP...
                </>
              ) : downloaded ? (
                <>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  Download Again
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  Download Photos
                </>
              )}
            </button>

            {/* Post-download guidance */}
            {downloaded ? (
              <div className="mt-3 p-4 rounded-xl bg-green-50 border border-green-100">
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-5 h-5 rounded-full bg-green-500 flex items-center justify-center shrink-0">
                    <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <p className="text-sm font-semibold text-gray-800">Your photos downloaded!</p>
                </div>
                <p className="text-xs text-gray-500 mb-3">
                  File saved as{" "}
                  <span className="font-mono text-gray-700 bg-gray-100 px-1 py-0.5 rounded">
                    lucy-darling-prints-{bookTheme}.zip
                  </span>
                </p>
                <div className="space-y-2 mb-3">
                  <p className="text-xs font-semibold text-gray-700">Where to find it:</p>
                  <div className="flex items-start gap-2">
                    <span className="text-sm shrink-0">📱</span>
                    <p className="text-xs text-gray-600">
                      <span className="font-semibold">iPhone / iPad:</span> Tap the download notification at the top of your screen, or open the <span className="font-semibold">Files app</span> → Browse → Downloads
                    </p>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-sm shrink-0">💻</span>
                    <p className="text-xs text-gray-600">
                      <span className="font-semibold">Mac / PC:</span> Open your <span className="font-semibold">Downloads</span> folder — it&apos;s the ZIP file at the top
                    </p>
                  </div>
                </div>
                <div className="pt-3 border-t border-green-100">
                  <p className="text-xs font-semibold text-gray-700 mb-1">Where to print:</p>
                  <p className="text-xs text-gray-500 leading-relaxed">
                    Walgreens · CVS · Target · Shutterfly · Any local photo lab
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-gray-400 text-center mt-2">
                Downloads as a ZIP file · Print at home or any photo lab
              </p>
            )}

            {downloaded && <DownloadReviewPrompt themeId={bookTheme} />}
            {downloaded && <AfterDownloadFeedback />}
          </div>
        )}

        {/* Print my photos (once enabled for this browser) / coming-soon note */}
        <PrintOrderSection />
      </div>

      {/* Modals */}
      <BabyInfoModal />
      <SaveProgressModal />
    </div>
  );
}

/** "4x3"" · "4x3" and 3.5x3.5"" · "4x3", 4x6" and 3x3"" */
function formatSizeList(sizes: PrintSize[]): string {
  const quoted = sizes.map((size) => `${size}"`);
  if (quoted.length <= 1) return quoted.join("");
  return `${quoted.slice(0, -1).join(", ")} and ${quoted[quoted.length - 1]}`;
}
