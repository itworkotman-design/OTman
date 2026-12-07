"use client";

import { useState, type ReactNode } from "react";
import { ImageLightbox } from "@/app/_components/utils/ImageLightbox";

export type PreviewableImage = {
  id: string;
  src: string;
  alt: string;
  description?: string | null;
};

type ImagePreviewGridProps = {
  images: PreviewableImage[];
  // Rendered after the images, in the same row — e.g. pending
  // (not-yet-uploaded) image tiles, so new ones line up after the rest.
  trailing?: ReactNode;
  // Settings views only allow deleting an image (onDeleteImage); read-only
  // views only allow downloading it. Never both.
  downloadable?: boolean;
  onDeleteImage?: (id: string) => void;
  // Only passed from the settings context — its presence is what switches an
  // image's caption from a plain read-only line (or nothing, if there's no
  // description) to an editable input. Read-only views never pass this.
  onDescriptionChange?: (id: string, description: string) => void;
  // Settings context keeps the gap (leading "Add image"/trailing pending
  // tiles need visual separation); read-only views can turn it off.
  gap?: boolean;
  // Settings context needs equal-width grid cells (leading/trailing tiles
  // line up predictably); read-only views can switch to a flex row of
  // fixed-height, natural-width thumbnails instead.
  uniformHeight?: boolean;
  // Editing (item page editor): fixed-size square tiles (w-56) in a
  // left-aligned, wrapping row, so the first image sits on the left and
  // every added one lines up after it — instead of the auto-fit grid, whose
  // stretched columns pushed a second image to the middle of the row.
  tiles?: boolean;
};

// Editable caption for one image — fully controlled by the settings-context
// caller (ContentSectionList stages the edit and only PATCHes it at Save
// time, same deferred model as everything else there), same as
// ContentSectionCard's FileDescriptionInput for non-image files. Kept
// outside the preview-open <button> (not nested inside it) so clicking or
// typing into the input doesn't also trigger the button's click handler.
function ImageDescriptionInput({
  description,
  onChange,
}: {
  description: string | null | undefined;
  onChange: (value: string) => void;
}) {
  return (
    <input
      type="text"
      value={description ?? ""}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Add a description..."
      className="customInput mt-2 w-full !py-1 text-xs"
    />
  );
}

function DownloadIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  );
}

function DeleteIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 6h18" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}

// Text under a thumbnail. Editing (settings / item edit mode) shows the file
// name — the description has its own input there. The read view shows only
// the description (nothing at all when there isn't one), never the file name.
function ImageCaption({ image, editing }: { image: PreviewableImage; editing: boolean }) {
  if (editing) return <p className="truncate text-center text-sm text-textColorSecond">{image.alt}</p>;
  if (!image.description) return null;
  return <p className="line-clamp-2 text-center text-sm text-textColorSecond">{image.description}</p>;
}

// Ported from the otman-archive prototype's ImagePreviewGrid, adapted to
// plain <img> (real files are downloaded via an authenticated API route, not
// static/optimizable assets, so next/image's optimizer doesn't apply here).
//
// `auto-fit`/`minmax` instead of a fixed column count: with 1 image the
// single column stretches to fill the row (as big as a lone "full-width"
// image would be), 2 images split the row in half, 3 in thirds, and once
// there's no more room images wrap onto further rows — no separate
// per-section layout choice needed for that. Each image is capped at 400px
// tall so a single large image doesn't blow out the section's height.
export function ImagePreviewGrid({
  images,
  trailing,
  downloadable = true,
  onDeleteImage,
  onDescriptionChange,
  gap = true,
  uniformHeight = false,
  tiles = false,
}: ImagePreviewGridProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const activeImage = activeIndex === null ? null : images[activeIndex];

  return (
    <>
      <div
        className={
          tiles
            ? "flex flex-wrap items-start gap-3"
            : uniformHeight
            ? // Phone: always a 2-column grid — each image half the width,
              // even a lone one.
              // sm and up: a row of fixed-height, natural-width tiles.
              `grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-start ${gap ? "sm:gap-3" : "sm:gap-0"}`
            : `grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] ${gap ? "gap-3" : "gap-0"}`
        }
      >
        {images.map((image, index) => (
          <div key={image.id} className={`group relative ${tiles ? "w-56" : ""}`}>
            <button
              type="button"
              onClick={() => setActiveIndex(index)}
              className={`rounded-xl text-left transition-colors ${
                uniformHeight
                  ? "block w-full p-0 sm:w-auto sm:border sm:border-lineSecondary sm:p-3 sm:pb-14 sm:hover:border-logoblue"
                  : "w-full border border-lineSecondary p-3 hover:border-logoblue"
              }`}
            >
              {uniformHeight ? (
                // Phone: a half-width square crop (keeps rows even), caption
                // underneath; tapping opens the full image. sm and up:
                // a bordered, captioned tile at a fixed height.
                <div className="relative sm:mx-auto sm:inline-block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={image.src}
                    alt={image.alt}
                    className="aspect-square w-full rounded-lg bg-black/5 object-cover sm:aspect-auto sm:h-64 sm:w-auto sm:rounded-none sm:bg-transparent sm:object-contain"
                  />
                  <div className="mt-1 sm:hidden">
                    <ImageCaption image={image} editing={Boolean(onDescriptionChange)} />
                  </div>
                  {/* Pinned to this wrapper's own (image-derived) width via
                      absolute positioning, so long captions truncate instead
                      of stretching the tile wider than the image. */}
                  <div className="absolute inset-x-0 top-full mt-2 hidden sm:block">
                    <ImageCaption image={image} editing={Boolean(onDescriptionChange)} />
                  </div>
                </div>
              ) : (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={image.src}
                    alt={image.alt}
                    className={tiles ? "aspect-square w-full object-contain" : "mx-auto max-h-100 w-full object-contain"}
                  />
                  <div className="mt-2">
                    <ImageCaption image={image} editing={Boolean(onDescriptionChange)} />
                  </div>
                </>
              )}
            </button>
            {onDescriptionChange ? (
              <ImageDescriptionInput
                description={image.description}
                onChange={(value) => onDescriptionChange(image.id, value)}
              />
            ) : null}
            {onDeleteImage ? (
              <button
                type="button"
                onClick={() => onDeleteImage(image.id)}
                className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-white text-red-600 shadow transition-colors hover:bg-red-50"
                aria-label="Delete image"
                title="Delete"
              >
                <DeleteIcon />
              </button>
            ) : downloadable ? (
              <a
                href={`${image.src}?download=1`}
                download
                // `opacity-0`/hover-reveal only makes sense with an actual
                // hover state — on touch there's no hover to gate it behind,
                // so this stayed invisible but still tappable, quietly
                // eating taps meant for the (much smaller, on phone) image
                // button underneath. Hidden outright below sm:.
                className="absolute right-2 top-2 hidden h-8 w-8 place-items-center rounded-full bg-white text-logoblue opacity-0 shadow transition-opacity hover:bg-logoblue/10 group-hover:opacity-100 sm:grid"
                aria-label="Download image"
                title="Download"
              >
                <DownloadIcon />
              </a>
            ) : null}
          </div>
        ))}
        {trailing}
      </div>

      {activeImage && activeIndex !== null ? (
        <ImageLightbox
          images={images.map((image) => ({ src: image.src, alt: image.alt, caption: image.description }))}
          initialIndex={activeIndex}
          onClose={() => setActiveIndex(null)}
          background="white"
          showTitle
          downloadable={downloadable}
        />
      ) : null}
    </>
  );
}
