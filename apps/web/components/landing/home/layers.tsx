'use client'

import type { ReactNode } from 'react'
import { getImageProps } from 'next/image'

/** A photo and where its landmark stands across it, 0 to 1. */
export type Backdrop = { photo: string; focus: number }

/** One photo that fills the stage and is never quite still; whatever is passed stands on it. */
export function Layers({ photo, eager, lazy, children }: { photo: string; eager?: boolean; lazy?: boolean; children?: ReactNode }) {
  const { props } = getImageProps({ src: photo, alt: '', width: 2400, height: 1600, sizes: 'max(100vw, 150vh)' })
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={props.src} srcSet={props.srcSet} sizes={props.sizes} alt="" className="hm-photo" draggable={false} loading={lazy ? 'lazy' : 'eager'} fetchPriority={eager ? 'high' : 'auto'} />
      <span className="hm-grade" aria-hidden="true" />
      {children}
    </>
  )
}
