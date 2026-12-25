/**
 * Test double for `next/image`.
 *
 * Renders a plain <img> so tests can query it by role/alt text. Next-specific
 * props are exposed as `data-*` attributes so tests can still assert on them
 * (e.g. that a hero image is `preload`ed).
 */
import type { ImgHTMLAttributes } from "react";

type StaticImport = { src: string };

type NextImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  src: string | StaticImport;
  alt: string;
  fill?: boolean;
  priority?: boolean;
  preload?: boolean;
  placeholder?: string;
  blurDataURL?: string;
  quality?: number;
  unoptimized?: boolean;
};

export default function Image({
  src,
  alt,
  fill,
  priority,
  preload,
  placeholder,
  blurDataURL,
  quality,
  unoptimized,
  ...rest
}: NextImageProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={typeof src === "string" ? src : src.src}
      alt={alt}
      data-fill={fill ? "true" : undefined}
      data-priority={priority ? "true" : undefined}
      data-preload={preload ? "true" : undefined}
      data-placeholder={placeholder}
      data-blur={blurDataURL ? "true" : undefined}
      data-quality={quality}
      data-unoptimized={unoptimized ? "true" : undefined}
      {...rest}
    />
  );
}

/** Mirrors the real helper's optimizer URL for a fixed-width image (2x). */
export function getImageProps({
  src,
  alt,
  width = 0,
}: {
  src: string | StaticImport;
  alt: string;
  width?: number;
}) {
  const url = typeof src === "string" ? src : src.src;
  return {
    props: {
      alt,
      src: `/_next/image?url=${encodeURIComponent(url)}&w=${width * 2}&q=75`,
    },
  };
}
