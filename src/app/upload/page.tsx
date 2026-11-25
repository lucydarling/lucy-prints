"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { usePhotoStore } from "@/store/photo-store";
import {
  getExtraPrintSizes,
  getPrintSizeLabel,
  getBookSlots,
  getBookWord,
  getProductForTheme,
  getSlotsBySection,
  type PrintSize,
} from "@/lib/photo-slots";
import { ProgressBar } from "@/components/ProgressBar";
import { PrintProgressBanner } from "@/components/PrintProgressBanner";
import { ReprintModal } from "@/components/ReprintModal";
import { SectionGroup } from "@/components/SectionGroup";
import { ExtraSlotCard } from "@/components/ExtraSlotCard";
import { ExtraPagesCard } from "@/components/ExtraPagesCard";
import { getAgeByLabel, isExtraPage } from "@/lib/extra-pages";
import { CropModal } from "@/components/CropModal";
import { SaveButton } from "@/components/SaveButton";
import { SaveProgressModal } from "@/components/SaveProgressModal";
import { BabyInfoModal } from "@/components/BabyInfoModal";
import { DetailsModeToggle } from "@/components/DetailsModeToggle";
import { BookSwitcher } from "@/components/BookSwitcher";
import { useAutoUpload } from "@/hooks/useAutoUpload";
import { useNotesSync } from "@/hooks/useNotesSync";
import { ReviewMilestoneBanner } from "@/components/ReviewMilestoneBanner";
import { BirthdateCard } from "@/components/BirthdateCard";
import { StorageFullBanner } from "@/components/StorageFullBanner";
import { HelpLink } from "@/components/HelpLink";
import { SaveReminder } from "@/components/SaveReminder";
import { CropsLoading } from "@/components/CropsLoading";
import { useStorageStatus } from "@/store/storage-status";

export default function UploadPage() {
  const bookTheme = usePhotoStore((s) => s.bookTheme);
  const initializeSlots = usePhotoStore((s) => s.initializeSlots);
  const photos = usePhotoStore((s) => s.photos);
  const extras = usePhotoStore((s) => s.extras);
  const regionLayouts = usePhotoStore((s) => s.regionLayouts);
  const router = useRouter();
  const cropsLoading = useStorageStatus((s) => s.cropsLoading);
  // The Little Years: which ages have their "Extra pages" card open.
  const [openExtraPages, setOpenExtraPages] = useState<Set<string>>(new Set());

  // Background photo upload to cloud
  useAutoUpload();
  // Debounced sync of notes/detailsMode to cloud
  useNotesSync();

  useEffect(() => {
    if (!bookTheme) {
      router.push("/");
      return;
    }
    initializeSlots();
  }, [bookTheme, initializeSlots, router]);

  if (!bookTheme) return null;
  // Photos are read back from the browser just after the page loads.
  if (cropsLoading) return <CropsLoading />;

  const sections = getSlotsBySection(bookTheme);
  // Headings that group sections, in order (The Little Years: "Age One"…).
  const groups = [...new Set(sections.map((s) => s.slots[0]?.group).filter((g): g is string => !!g))];
  const isJournal = getProductForTheme(bookTheme) === "pregnancy_journal";
  const isLittleYears = getProductForTheme(bookTheme) === "little_years";
  // Extra pages live under their age; the Extra Prints list shows the rest.
  const otherExtras = isLittleYears ? extras.filter((e) => !isExtraPage(e)) : extras;
  // Photos in use: memory book slots, or the region photos the chosen layouts use.
  const uploaded = getBookSlots(bookTheme, regionLayouts).filter((slot) => {
    const p = photos[slot.key];
    return p && (p.status === "cropped" || p.status === "uploaded");
  }).length;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Nav header */}
      <div className="bg-white border-b border-gray-100">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
          <button onClick={() => router.push("/")} className="flex items-center gap-2 shrink-0">
            <Image src="/logo.png" alt="Lucy Darling" width={80} height={64} />
          </button>
          <div className="flex items-center gap-3">
            {/* DRAFT copy — pending Haily. */}
            <HelpLink className="text-xs font-medium text-gray-500 underline underline-offset-2 hover:text-gray-800 whitespace-nowrap" />
            <BookSwitcher />
          </div>
        </div>
      </div>

      <ProgressBar />
      {/* Quick way down to the optional Extra Prints list at the bottom. */}
      <div className="max-w-2xl mx-auto px-4 pt-3 text-right">
        <a
          href="#extra-prints"
          onClick={(e) => {
            e.preventDefault();
            document.getElementById("extra-prints")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
          className="text-xs font-medium text-rose-500 hover:text-rose-600 underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded"
        >
          Want extra prints? Jump to Extra Prints &darr;
        </a>
      </div>
      <PrintProgressBanner />
      <StorageFullBanner />
      <SaveReminder />
      <BirthdateCard />

      <ReviewMilestoneBanner themeId={bookTheme} />

      {/* Printed photos are locked one by one in their own cards; the page itself never locks. */}
      <div>
      {/* Page header */}
      <div className="px-4 pt-4 pb-2 max-w-2xl mx-auto">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <h1 className="text-xl font-bold text-gray-900">Your Photos</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Upload photos for each section of your{" "}
              {getBookWord(bookTheme)}. We&apos;ll size
              them perfectly for printing.
            </p>
          </div>
          <div className="ml-3 mt-1 shrink-0">
            <SaveButton />
          </div>
        </div>
      </div>

      {/* Details mode toggle — memory books only for now (no journal prompts yet) */}
      {!isJournal && (
        <div className="max-w-2xl mx-auto">
          <DetailsModeToggle />
        </div>
      )}

      {/* Books grouped by age (The Little Years): a row of jump links */}
      {groups.length > 0 && (
        <nav className="max-w-2xl mx-auto px-4 pt-2 flex flex-wrap gap-2" aria-label="Jump to age">
          {groups.map((g) => (
            <a
              key={g}
              href={`#${groupAnchor(g)}`}
              className="px-3 py-1 text-xs font-medium text-rose-600 bg-rose-50 rounded-full hover:bg-rose-100"
            >
              {g}
            </a>
          ))}
        </nav>
      )}

      {/* Sections */}
      <div className="max-w-2xl mx-auto pb-24 pt-2">
        {sections.map(({ section, label, slots }, i) => {
          const group = slots[0]?.group;
          const startsGroup = group && group !== sections[i - 1]?.slots[0]?.group;
          return (
            <div key={section}>
              {startsGroup && (
                <h2
                  id={groupAnchor(group)}
                  className="px-4 pt-4 pb-3 text-lg font-bold text-gray-900 scroll-mt-4"
                >
                  {group}
                </h2>
              )}
              <SectionGroup section={section} label={label} slots={slots} />
              {isLittleYears && endsAge(group, sections[i + 1]?.slots[0]?.group) && (
                <ExtraPagesCard
                  themeId={bookTheme}
                  age={getAgeByLabel(group)!}
                  expanded={openExtraPages.has(group!)}
                  onExpandedChange={(open) =>
                    setOpenExtraPages((prev) => {
                      const next = new Set(prev);
                      if (open) next.add(group!);
                      else next.delete(group!);
                      return next;
                    })
                  }
                />
              )}
            </div>
          );
        })}

        {/* Extra Prints section */}
        <div id="extra-prints" className="mb-6 px-4 scroll-mt-28">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-base font-semibold text-gray-800">
              Extra Prints
            </h2>
            <span className="text-xs text-gray-400 font-medium">Optional</span>
          </div>

          {/* Existing extras */}
          {otherExtras.length > 0 && (
            <div className="space-y-2 mb-3">
              {otherExtras.map((extra) => (
                <ExtraSlotCard key={extra.id} extra={extra} />
              ))}
            </div>
          )}

          <div className="p-4 rounded-xl bg-white border border-gray-100 shadow-sm text-center">
            <p className="text-sm text-gray-500 mb-3">
              {otherExtras.length > 0
                ? "Add another print?"
                : "Need more prints for the blank pages at the back of your book?"}
            </p>
            <div className="flex gap-2 justify-center flex-wrap">
              {getExtraPrintSizes(bookTheme).map((size) => (
                <ExtraButton key={size} size={size} />
              ))}
            </div>
            <p className="text-xs text-gray-400 mt-3">
              Rectangular prints match your photo&apos;s shape automatically —
              you can switch portrait and landscape while cropping.
            </p>
          </div>
        </div>
      </div>

      </div>

      {/* Floating review button */}
      {uploaded > 0 && (
        <div data-bottom-bar className="fixed bottom-0 inset-x-0 p-4 bg-white/95 backdrop-blur-sm border-t border-gray-100 safe-bottom">
          <div className="max-w-2xl mx-auto">
            <button
              onClick={() => router.push("/review")}
              className="w-full py-3 bg-rose-500 hover:bg-rose-600 text-white font-semibold rounded-xl transition-colors text-sm"
            >
              Download Your Photos ({uploaded} photos)
            </button>
          </div>
        </div>
      )}

      {/* Baby info modal (triggered by details mode toggle) */}
      <BabyInfoModal />

      {/* Save progress modal */}
      <SaveProgressModal />

      {/* Crop modal */}
      <CropModal />
      <ReprintModal />
    </div>
  );
}

function ExtraButton({ size }: { size: PrintSize }) {
  const addExtra = usePhotoStore((s) => s.addExtra);
  // Every extra is added portrait, so label the button with the portrait
  // reading of the size (4x3 → 3x4").
  const label = getPrintSizeLabel(size, "portrait");

  return (
    <button
      onClick={() => addExtra(size, "portrait")}
      className="px-4 py-2 text-xs font-medium text-rose-600 bg-rose-50 rounded-full hover:bg-rose-100 transition-colors"
    >
      + Add {label}&quot; print
    </button>
  );
}

/** True when a section is the last of a Little Years age (the next section starts another). */
function endsAge(group: string | undefined, nextGroup: string | undefined): boolean {
  return Boolean(group && group !== nextGroup && getAgeByLabel(group));
}

/** "Age One" → "age-one", for the jump links. */
function groupAnchor(group: string): string {
  return group.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}
