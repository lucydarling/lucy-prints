"use client";

import { useRef, useState, useCallback } from "react";
import { removeFromCloud } from "@/lib/remove-from-cloud";
import { usePrintedStore } from "@/store/printed-store";
import Image from "next/image";
import { usePhotoStore, type ExtraPrint } from "@/store/photo-store";
import { detectImageOrientation, prepareImageFile } from "@/lib/image-prep";
import {
  getPrintDimensions,
  getPrintSizeLabel,
  isSquarePrintSize,
  type PrintOrientation,
} from "@/lib/photo-slots";
import { UploadErrorNote, useHasUploadError } from "./UploadErrorNote";
import { InlineErrorNote } from "./InlineErrorNote";

interface ExtraSlotCardProps {
  extra: ExtraPrint;
  /** Shown instead of "Extra 4x4" Print" (The Little Years' "Extra page 3"). */
  label?: string;
}

/** Thumbnail box at 16px per inch, with the long edge capped at 80px. */
function thumbnailBox(width: number, height: number) {
  const inchesW = width / 300;
  const inchesH = height / 300;
  const scale = Math.min(16, 80 / Math.max(inchesW, inchesH));
  return {
    width: Math.round(inchesW * scale),
    height: Math.round(inchesH * scale),
  };
}

export function ExtraSlotCard({ extra, label }: ExtraSlotCardProps) {
  const setExtraPhoto = usePhotoStore((s) => s.setExtraPhoto);
  const setEditingSlot = usePhotoStore((s) => s.setEditingSlot);
  const setExtraOrientation = usePhotoStore((s) => s.setExtraOrientation);
  const removeExtra = usePhotoStore((s) => s.removeExtra);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // A printed extra is locked, quantity included; a new extra prints more.
  const printed = usePrintedStore((s) => s.printedExtras.includes(extra.id));
  const [isDragOver, setIsDragOver] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  // Why the last file check or removal failed (shown inline; alert() can't hold a help link).
  const [actionError, setActionError] = useState<string | null>(null);

  const hasUploadError = useHasUploadError(extra.id);
  const hasPhoto = extra.previewUrl || extra.croppedUrl;
  const displayUrl = extra.croppedUrl || extra.previewUrl;
  const isSquare = isSquarePrintSize(extra.size);
  const sizeLabel = getPrintSizeLabel(extra.size, extra.orientation);
  const shapeLabel = isSquare ? "square" : extra.orientation;
  const { width, height } = getPrintDimensions(extra.size, extra.orientation);
  const thumb = thumbnailBox(width, height);

  const handleOrientationChange = (orientation: PrintOrientation) => {
    if (orientation === extra.orientation) return;
    const hadPhoto = Boolean(extra.previewUrl || extra.croppedUrl);
    setExtraOrientation(extra.id, orientation);
    // The old crop is discarded for the new shape — send them straight back
    // to the cropper so the print never ends up uncropped.
    if (hadPhoto) setEditingSlot(extra.id);
  };

  const handleFile = useCallback(
    async (file: File) => {
      setActionError(null);
      setIsConverting(true);
      const result = await prepareImageFile(file);
      if (!result.ok) {
        setIsConverting(false);
        setActionError(result.error);
        return;
      }
      // Match the print to the photo's shape so the cropper opens on the
      // right one; the customer can still flip it in there.
      const detected = await detectImageOrientation(result.url);
      setIsConverting(false);
      setExtraPhoto(extra.id, result.url, detected);
      setEditingSlot(extra.id);
    },
    [extra.id, setExtraPhoto, setEditingSlot]
  );

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    handleFile(file);
    e.target.value = "";
  };

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);
      const file = e.dataTransfer.files?.[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const handleClick = () => {
    if (hasPhoto) {
      // Blob previewUrls don't survive a reload, but the cropped data URL
      // does — promote it so the cropper has a source to reopen with instead
      // of silently doing nothing.
      if (!extra.previewUrl && extra.croppedUrl) {
        setExtraPhoto(extra.id, extra.croppedUrl);
      }
      setEditingSlot(extra.id);
    } else {
      fileInputRef.current?.click();
    }
  };

  return (
    <div
      inert={printed}
      className={`flex items-center gap-3 p-3 rounded-xl bg-white border shadow-sm transition-colors ${printed ? "opacity-70 " : ""}${
        isDragOver
          ? "border-rose-400 bg-rose-50"
          : "border-gray-100"
      }`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Thumbnail / Upload area */}
      <button
        onClick={handleClick}
        style={{ width: thumb.width, height: thumb.height }}
        className={`relative flex-shrink-0 rounded-lg overflow-hidden flex items-center justify-center
          ${hasPhoto ? "bg-gray-100" : "bg-rose-50 border-2 border-dashed border-rose-200 hover:border-rose-300"}
          transition-colors`}
      >
        {hasPhoto && displayUrl ? (
          <>
            <Image
              src={displayUrl}
              alt={`Extra ${sizeLabel}" print`}
              fill
              unoptimized
              className="object-cover"
            />
            {extra.croppedUrl && !hasUploadError && (
              <div className="absolute top-0.5 right-0.5 w-4 h-4 bg-emerald-500 rounded-full flex items-center justify-center">
                <svg
                  className="w-2.5 h-2.5 text-white"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={3}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              </div>
            )}
          </>
        ) : isConverting ? (
          <svg className="w-6 h-6 text-rose-400 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        ) : (
          <svg
            className={`w-6 h-6 ${isDragOver ? "text-rose-500" : "text-rose-300"}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 4.5v15m7.5-7.5h-15"
            />
          </svg>
        )}
      </button>

      {/* Label + size + orientation */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-800 truncate">
          {label ?? <>Extra {sizeLabel}&quot; Print</>}
        </p>
        <p className="text-xs text-gray-400 mt-0.5">
          {sizeLabel}&quot; {shapeLabel} print
        </p>
        {printed && <p className="mt-1 text-xs font-medium text-emerald-700">Printed</p>}
        <UploadErrorNote slotKey={extra.id} />
        <InlineErrorNote message={actionError} />

        {/* Square sizes look the same either way — only offer the choice
            where it changes the shape of the print. */}
        {!isSquare && (
          <div
            role="group"
            aria-label="Print orientation"
            className="inline-flex mt-2 p-0.5 rounded-full bg-gray-100"
          >
            {(["portrait", "landscape"] as const).map((option) => (
              <button
                key={option}
                onClick={(e) => {
                  e.stopPropagation();
                  handleOrientationChange(option);
                }}
                aria-pressed={extra.orientation === option}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-full capitalize transition-colors ${
                  extra.orientation === option
                    ? "bg-white text-rose-600 shadow-sm"
                    : "text-gray-500 hover:text-gray-700"
                }`}
              >
                {option}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex-shrink-0 flex items-center gap-1">
        {hasPhoto ? (
          <button
            onClick={async (e) => {
              e.stopPropagation();
              setActionError(null);
              try {
                await removeFromCloud(extra.id, true);
                removeExtra(extra.id);
              } catch (err) {
                setActionError((err as Error).message);
              }
            }}
            className="p-1.5 text-gray-300 hover:text-red-400 transition-colors"
            aria-label="Remove extra print"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"
              />
            </svg>
          </button>
        ) : (
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isConverting}
            className="px-3 py-1.5 text-xs font-medium text-rose-600 bg-rose-50 rounded-full hover:bg-rose-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isConverting ? "Converting…" : "Upload"}
          </button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.heic,.heif"
        onChange={handleFileSelect}
        className="hidden"
      />
    </div>
  );
}
