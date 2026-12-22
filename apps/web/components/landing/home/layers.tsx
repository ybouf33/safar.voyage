'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { LayerName } from '@/lib/photo-layers'

export const canSplit = (photo: string) => photo.startsWith('/media/')
export const layerUrl = (photo: string, part: LayerName) => `/photo-layers?v=5&part=${part}&src=${encodeURIComponent(photo)}`

/** A photo and where its landmark stands across it, 0 to 1. */
export type Backdrop = { photo: string; focus: number }

/**
 * One photo as separate planes: the sky, then whatever is passed as children, then the birds,
 * the plane and the skyline. If the photo cannot be taken apart, the plain photo stands behind
 * the children instead.
 */
export function Layers({ photo, eager, lazy, children }: { photo: string; eager?: boolean; lazy?: boolean; children?: ReactNode }) {
  const [flat, setFlat] = useState(!canSplit(photo))
  const land = useRef<HTMLImageElement>(null)
  const loading = lazy ? 'lazy' : 'eager'

  // A picture that failed before React took over never reports it, so look once.
  useEffect(() => {
    const img = land.current
    if (img?.complete && img.naturalWidth === 0) setFlat(true)
  }, [])

  /* eslint-disable @next/next/no-img-element */
  if (flat) {
    return (
      <>
        <div className="hm-plate" data-plate>
          <img src={photo} alt="" className="hm-layer" draggable={false} loading={loading} />
          <span className="hm-grade" aria-hidden="true" />
        </div>
        {children}
      </>
    )
  }
  return (
    <>
      <div className="hm-plate" data-plate>
        <img src={layerUrl(photo, 'sky')} alt="" className="hm-layer hm-sky" draggable={false} loading={loading} fetchPriority={eager ? 'high' : 'auto'} />
        <span className="hm-grade" aria-hidden="true" />
      </div>
      {children}
      <div className="hm-plate" data-plate>
        <img src={layerUrl(photo, 'birds')} alt="" className="hm-layer hm-birds" draggable={false} loading={loading} />
        <span className="hm-flight" data-plane>
          <img src={layerUrl(photo, 'plane')} alt="" className="hm-layer hm-plane" draggable={false} loading={loading} />
        </span>
        <img ref={land} src={layerUrl(photo, 'land')} alt="" className="hm-layer hm-land" draggable={false} loading={loading} fetchPriority={eager ? 'high' : 'auto'} onError={() => setFlat(true)} />
      </div>
    </>
  )
}
