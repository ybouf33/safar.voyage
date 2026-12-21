import type { CSSProperties } from 'react'

/** Default square crop side, as a percentage of the source image height. */
export const HERO_CROP_DEFAULT = 60
/** Smallest square crop side (percent of the image height). */
export const HERO_CROP_MIN = 15

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Largest valid crop size (percent of height) for an image aspect ratio (w/h). */
export function maxCropSize(aspect: number): number {
  if (!Number.isFinite(aspect) || aspect <= 0) return 100
  return Math.max(1, Math.min(100, Math.floor(aspect * 100)))
}

/** Smallest crop size for the image: the global minimum unless the image is ultra narrow. */
export function minCropSize(aspect: number): number {
  return Math.min(HERO_CROP_MIN, maxCropSize(aspect))
}

export type CropBounds = {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

/**
 * Integer center range (percent) that keeps a square crop of `sizePct`
 * percent of the image height fully inside an image of the given aspect.
 */
export function cropBounds(sizePct: number, aspect: number): CropBounds {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1
  const fraction = clamp(sizePct, 1, 100) / 100
  const halfX = (50 * fraction) / safeAspect
  const halfY = 50 * fraction
  return {
    minX: Math.ceil(halfX),
    maxX: Math.floor(100 - halfX),
    minY: Math.ceil(halfY),
    maxY: Math.floor(100 - halfY),
  }
}

export type CropValues = {
  focusX: number
  focusY: number
  cropSize: number
}

/** Rounds and clamps crop values so the square stays inside the source image. */
export function normalizeCrop(
  focusX: number,
  focusY: number,
  cropSize: number,
  aspect: number,
): CropValues {
  const maxSize = maxCropSize(aspect)
  const minSize = minCropSize(aspect)
  const rawSize = Number.isFinite(cropSize) ? cropSize : HERO_CROP_DEFAULT
  const size = clamp(Math.round(rawSize), minSize, maxSize)
  const bounds = cropBounds(size, aspect)
  const rawX = Number.isFinite(focusX) ? focusX : 50
  const rawY = Number.isFinite(focusY) ? focusY : 50
  return {
    focusX: clamp(Math.round(rawX), bounds.minX, bounds.maxX),
    focusY: clamp(Math.round(rawY), bounds.minY, bounds.maxY),
    cropSize: size,
  }
}

/**
 * Positions the card photo so the selected square crop fills the card height
 * and is centered on the crop focus. The portrait card then shows the middle
 * vertical strip of that square. Percentages resolve against the container.
 */
export function heroCropImageStyle(
  focusX: number,
  focusY: number,
  cropSize: number,
): CSSProperties {
  const safeSize = clamp(
    Number.isFinite(cropSize) ? cropSize : HERO_CROP_DEFAULT,
    1,
    100,
  )
  const safeX = clamp(Number.isFinite(focusX) ? focusX : 50, 0, 100)
  const safeY = clamp(Number.isFinite(focusY) ? focusY : 50, 0, 100)
  return {
    position: 'absolute',
    left: '50%',
    top: '50%',
    height: `${10000 / safeSize}%`,
    width: 'auto',
    maxWidth: 'none',
    transform: `translate(-${safeX}%, -${safeY}%)`,
    userSelect: 'none',
    pointerEvents: 'none',
  }
}
