'use client'

import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { ImagePlus } from 'lucide-react'
import { useDash } from '@/components/dash/i18n'
import { cn } from '@/lib/utils'
import {
  HERO_CROP_DEFAULT,
  cropBounds,
  heroCropImageStyle,
  maxCropSize,
  minCropSize,
  normalizeCrop,
  type CropValues,
} from '@/lib/hero-crop'

type Corner = 'nw' | 'ne' | 'se' | 'sw'

type ImageSize = { url: string; width: number; height: number }

type CropDrag =
  | {
      kind: 'move'
      pointerId: number
      startClientX: number
      startClientY: number
      startFocusX: number
      startFocusY: number
      cropSize: number
      aspect: number
      rect: DOMRect
    }
  | {
      kind: 'resize'
      pointerId: number
      corner: Corner
      dirX: 1 | -1
      dirY: 1 | -1
      anchorX: number
      anchorY: number
      aspect: number
      minSize: number
      rect: DOMRect
    }

const CORNERS: Array<{ corner: Corner; className: string }> = [
  { corner: 'nw', className: '-left-2.5 -top-2.5 cursor-nwse-resize' },
  { corner: 'ne', className: '-right-2.5 -top-2.5 cursor-nesw-resize' },
  { corner: 'se', className: '-bottom-2.5 -right-2.5 cursor-nwse-resize' },
  { corner: 'sw', className: '-bottom-2.5 -left-2.5 cursor-nesw-resize' },
]

/**
 * Square card-crop picker. The square overlays the source photo, can be moved
 * by dragging it and resized from any corner, and both the square and the
 * portrait preview use the same crop math as the landing hero card.
 */
export function HeroCropPicker({
  imageUrl,
  focusX,
  focusY,
  cropSize,
  onChange,
  onPick,
  busy = false,
}: {
  imageUrl: string
  focusX: number
  focusY: number
  cropSize: number
  onChange: (values: CropValues) => void
  /** Opens the file picker from the empty area. */
  onPick: () => void
  busy?: boolean
}) {
  const { t } = useDash()
  const [imageSize, setImageSize] = useState<ImageSize | null>(null)
  const [dragging, setDragging] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<CropDrag | null>(null)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  const dims = imageSize && imageSize.url === imageUrl ? imageSize : null
  const aspect = dims ? dims.width / dims.height : 16 / 9
  const maxSize = maxCropSize(aspect)
  const minSize = minCropSize(aspect)
  const current = normalizeCrop(focusX, focusY, cropSize, aspect)
  const bounds = cropBounds(current.cropSize, aspect)

  // Keep saved values valid for the image (portrait photos cannot use the same
  // square size as landscape ones, and the square must stay inside the image).
  useEffect(() => {
    if (!dims) return
    const next = normalizeCrop(focusX, focusY, cropSize, dims.width / dims.height)
    if (
      next.focusX !== focusX ||
      next.focusY !== focusY ||
      next.cropSize !== cropSize
    ) {
      onChangeRef.current(next)
    }
  }, [dims, focusX, focusY, cropSize])

  const halfX = (50 * current.cropSize) / 100 / aspect
  const halfY = (50 * current.cropSize) / 100
  const boxGeometry = {
    left: `${current.focusX - halfX}%`,
    top: `${current.focusY - halfY}%`,
    width: `${halfX * 2}%`,
    height: `${halfY * 2}%`,
  }

  function beginMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dims) return
    if ((event.target as HTMLElement | null)?.closest('[data-crop-handle]')) return
    const wrap = wrapRef.current
    if (!wrap) return
    const rect = wrap.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      kind: 'move',
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startFocusX: current.focusX,
      startFocusY: current.focusY,
      cropSize: current.cropSize,
      aspect,
      rect,
    }
    setDragging(true)
  }

  function moveMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if (!drag || drag.kind !== 'move' || drag.pointerId !== event.pointerId) return
    event.preventDefault()
    const dx = ((event.clientX - drag.startClientX) / drag.rect.width) * 100
    const dy = ((event.clientY - drag.startClientY) / drag.rect.height) * 100
    onChange(
      normalizeCrop(
        drag.startFocusX + dx,
        drag.startFocusY + dy,
        drag.cropSize,
        drag.aspect,
      ),
    )
  }

  function beginResize(corner: Corner, event: ReactPointerEvent<HTMLSpanElement>) {
    if (!dims) return
    const wrap = wrapRef.current
    if (!wrap) return
    const rect = wrap.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    const side = (rect.height * current.cropSize) / 100
    const centerX = rect.left + (current.focusX / 100) * rect.width
    const centerY = rect.top + (current.focusY / 100) * rect.height
    const dirX: 1 | -1 = corner === 'ne' || corner === 'se' ? 1 : -1
    const dirY: 1 | -1 = corner === 'sw' || corner === 'se' ? 1 : -1
    dragRef.current = {
      kind: 'resize',
      pointerId: event.pointerId,
      corner,
      dirX,
      dirY,
      // The opposite corner stays fixed while the selected corner moves.
      anchorX: centerX - (dirX * side) / 2,
      anchorY: centerY - (dirY * side) / 2,
      aspect,
      minSize,
      rect,
    }
    setDragging(true)
  }

  function moveResize(event: ReactPointerEvent<HTMLSpanElement>) {
    const drag = dragRef.current
    if (!drag || drag.kind !== 'resize' || drag.pointerId !== event.pointerId) return
    event.preventDefault()
    const towardX = (event.clientX - drag.anchorX) * drag.dirX
    const towardY = (event.clientY - drag.anchorY) * drag.dirY
    const maxTowardX =
      drag.dirX > 0 ? drag.rect.right - drag.anchorX : drag.anchorX - drag.rect.left
    const maxTowardY =
      drag.dirY > 0 ? drag.rect.bottom - drag.anchorY : drag.anchorY - drag.rect.top
    const maxSide = Math.max(1, Math.min(maxTowardX, maxTowardY))
    const minSide = Math.max(12, (drag.rect.height * drag.minSize) / 100)
    const requested = Math.max(towardX, towardY)
    const side = Math.min(Math.max(requested, Math.min(minSide, maxSide)), maxSide)
    const centerX = drag.anchorX + (drag.dirX * side) / 2
    const centerY = drag.anchorY + (drag.dirY * side) / 2
    onChange(
      normalizeCrop(
        ((centerX - drag.rect.left) / drag.rect.width) * 100,
        ((centerY - drag.rect.top) / drag.rect.height) * 100,
        (side / drag.rect.height) * 100,
        drag.aspect,
      ),
    )
  }

  function endDrag(event: ReactPointerEvent<HTMLElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return
    dragRef.current = null
    setDragging(false)
    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      // Pointer capture was already released.
    }
  }

  const previewStyle = heroCropImageStyle(current.focusX, current.focusY, current.cropSize)

  return (
    <div>
      <div className="mt-2 grid gap-3 sm:grid-cols-[minmax(0,1fr)_148px]">
        <div className="min-w-0 rounded-md border border-sneat-line bg-sneat-bg p-2">
          <div className="flex h-[320px] items-center justify-center overflow-hidden rounded">
            {imageUrl ? (
              <div
                ref={wrapRef}
                className="relative inline-block max-h-full max-w-full leading-none"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imageUrl}
                  alt=""
                  draggable={false}
                  onLoad={(event) => {
                    const img = event.currentTarget
                    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                      setImageSize({
                        url: imageUrl,
                        width: img.naturalWidth,
                        height: img.naturalHeight,
                      })
                    }
                  }}
                  onError={() => setImageSize(null)}
                  className="pointer-events-none block h-auto max-h-[304px] w-auto max-w-full select-none object-contain"
                />

                {dims ? (
                  <>
                    {/* Dim everything outside the square crop (clipped to the photo). */}
                    <div
                      className="pointer-events-none absolute inset-0 overflow-hidden"
                      aria-hidden="true"
                    >
                      <div
                        className="absolute rounded-[2px]"
                        style={{
                          ...boxGeometry,
                          boxShadow: '0 0 0 9999px rgba(8, 12, 18, 0.58)',
                        }}
                      />
                    </div>

                    {/* The square crop itself: drag to move, corners resize. */}
                    <div
                      role="presentation"
                      onPointerDown={beginMove}
                      onPointerMove={moveMove}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                      className={cn(
                        'absolute touch-none select-none rounded-[2px] border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)]',
                        dragging ? 'cursor-grabbing' : 'cursor-move',
                      )}
                      style={boxGeometry}
                    >
                      {CORNERS.map(({ corner, className }) => (
                        <span
                          key={corner}
                          data-crop-handle={corner}
                          onPointerDown={(event) => beginResize(corner, event)}
                          onPointerMove={moveResize}
                          onPointerUp={endDrag}
                          onPointerCancel={endDrag}
                          className={cn(
                            'absolute flex h-5 w-5 touch-none items-center justify-center',
                            className,
                          )}
                          aria-hidden="true"
                        >
                          <span className="block h-3 w-3 rounded-[3px] border border-black/40 bg-white shadow-sm" />
                        </span>
                      ))}
                    </div>
                  </>
                ) : null}
              </div>
            ) : (
              <button
                type="button"
                onClick={onPick}
                disabled={busy}
                className="flex h-full w-full flex-col items-center justify-center gap-2 rounded text-sm font-medium text-sneat-faint transition-colors hover:bg-sneat-hover hover:text-sneat-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sneat-teal/50"
              >
                <ImagePlus className="h-7 w-7" aria-hidden="true" />
                {busy ? t('admin.hero.uploading') : t('admin.hero.tapToUpload')}
              </button>
            )}
          </div>
        </div>

        <div>
          <div className="relative mx-auto h-[212px] w-[148px] overflow-hidden rounded-[16px] bg-sneat-tint ring-1 ring-sneat-line">
            {imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imageUrl}
                alt=""
                draggable={false}
                className="select-none"
                style={previewStyle}
              />
            ) : null}
          </div>
          <p className="mt-1.5 text-center text-[11.5px] font-medium text-sneat-faint">
            {t('admin.hero.focusPreview')}
          </p>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-start justify-between gap-2">
        <span className="text-xs text-sneat-faint">
          <span className="font-medium text-sneat-muted">{t('admin.hero.focusLabel')}: </span>
          {t('admin.hero.focusHint')}
        </span>
        <button
          type="button"
          onClick={() =>
            onChange(normalizeCrop(50, 50, HERO_CROP_DEFAULT, aspect))
          }
          disabled={!imageUrl || !dims}
          className="shrink-0 text-xs font-medium text-sneat-teal hover:underline disabled:opacity-50"
        >
          {t('admin.hero.focusReset')}
        </button>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <label className="block text-xs text-sneat-muted">
          <span className="flex items-center justify-between gap-2">
            <span>{t('admin.hero.focusSize')}</span>
            <span className="tabular-nums">{current.cropSize}%</span>
          </span>
          <input
            type="range"
            min={minSize}
            max={maxSize}
            value={current.cropSize}
            onChange={(event) =>
              onChange(
                normalizeCrop(
                  current.focusX,
                  current.focusY,
                  Number(event.target.value),
                  aspect,
                ),
              )
            }
            disabled={!dims}
            className="mt-1 w-full accent-sneat-teal"
          />
        </label>
        <label className="block text-xs text-sneat-muted">
          <span className="flex items-center justify-between gap-2">
            <span>{t('admin.hero.focusX')}</span>
            <span className="tabular-nums">{current.focusX}%</span>
          </span>
          <input
            type="range"
            min={bounds.minX}
            max={bounds.maxX}
            value={current.focusX}
            onChange={(event) =>
              onChange(
                normalizeCrop(
                  Number(event.target.value),
                  current.focusY,
                  current.cropSize,
                  aspect,
                ),
              )
            }
            disabled={!dims}
            className="mt-1 w-full accent-sneat-teal"
          />
        </label>
        <label className="block text-xs text-sneat-muted">
          <span className="flex items-center justify-between gap-2">
            <span>{t('admin.hero.focusY')}</span>
            <span className="tabular-nums">{current.focusY}%</span>
          </span>
          <input
            type="range"
            min={bounds.minY}
            max={bounds.maxY}
            value={current.focusY}
            onChange={(event) =>
              onChange(
                normalizeCrop(
                  current.focusX,
                  Number(event.target.value),
                  current.cropSize,
                  aspect,
                ),
              )
            }
            disabled={!dims}
            className="mt-1 w-full accent-sneat-teal"
          />
        </label>
      </div>
    </div>
  )
}
