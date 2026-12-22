'use client'

import { useEffect, useState } from 'react'

/** Total length of the intro; the curtain lift ends here. */
const INTRO_MS = 3000
/** The splash plays once per session, so a return visit opens on the page. */
const INTRO_KEY = 'safar-intro-seen'

/**
 * Landing page splash: a sunset sky with cloud layers drifting at different speeds.
 * A side-view airliner flies across the middle and cuts the sky in two; the halves
 * open behind it and part to reveal the page.
 *
 * Only transform and opacity are animated (compositor-only), so it stays
 * smooth and never repaints the page behind it.
 */
export function LandingIntro() {
  const [phase, setPhase] = useState<'full' | 'quick' | 'done'>('full')
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    // One splash per session (finding 44). A visitor who comes back to the landing
    // gets the page itself on the first frame instead of three seconds of sky.
    try {
      if (window.sessionStorage.getItem(INTRO_KEY) === 'seen') {
        setPhase('done')
        return
      }
      window.sessionStorage.setItem(INTRO_KEY, 'seen')
    } catch {
      // Storage blocked (private mode): play the intro as normal.
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      setPhase('quick')
      const t = window.setTimeout(() => setPhase('done'), 450)
      return () => window.clearTimeout(t)
    }
    const root = document.documentElement
    const prevOverflow = root.style.overflow
    root.style.overflow = 'hidden'
    // Hold on the still sky until the page has loaded (max 1.5s), then play
    // the whole flight; the end comes from the curtain's own animationend.
    let fallback = 0
    const play = () => {
      setPlaying(true)
      playJetFlyby(window.innerWidth < 640 ? 'v' : 'h')
      fallback = window.setTimeout(() => setPhase('done'), INTRO_MS + 400)
    }
    // Play on the next frame instead of waiting for `load`: waiting held a still
    // frame with nothing on it for up to 1.5s while the photos downloaded.
    const start = window.requestAnimationFrame(() => window.requestAnimationFrame(play))
    return () => {
      window.cancelAnimationFrame(start)
      window.clearTimeout(fallback)
      root.style.overflow = prevOverflow
    }
  }, [])

  useEffect(() => {
    if (phase !== 'done') return
    document.documentElement.style.overflow = ''
  }, [phase])

  if (phase === 'done') return null

  return (
    <div className={`safar-intro${phase === 'quick' ? ' safar-intro--quick' : playing ? ' is-play' : ''}`} aria-hidden="true">
      {/* Trumpet-shaped cut-outs (bounding-box units, so they scale with the
          screen). Desktop: tip points right, flaring to the left edge.
          Phone: tip points up, flaring to the bottom edge. */}
      <svg className="safar-intro__defs" width="0" height="0" focusable="false">
        <defs>
          <clipPath id="si-cut-h" clipPathUnits="objectBoundingBox">
            <path d="M0,0 C0.05,0.3 0.12,0.47 0.212,0.5 C0.12,0.53 0.05,0.7 0,1 L1,1 L1,0 Z" />
          </clipPath>
          <clipPath id="si-cut-v" clipPathUnits="objectBoundingBox">
            <path d="M0,0 H1 V1 C0.7,0.95 0.53,0.85 0.5,0.77 C0.47,0.85 0.3,0.95 0,1 Z" />
          </clipPath>
        </defs>
      </svg>

      {/* The sky sheet moves with the plane; the sky inside moves back by the
          same amount, so the sky stays still and only the cut advances. */}
      <div className="safar-intro__curtain" onAnimationEnd={(e) => { if (e.target === e.currentTarget) setPhase('done') }}>
        <div className="safar-intro__hold">
          <SkyScene />
        </div>
      </div>

      {/* Airliner: its tail rides the tip of the cut. */}
      <div className="safar-intro__flight">
        <div className="safar-intro__pivot">
          <div className="safar-intro__bob">
            <span className="safar-intro__trail safar-intro__trail--a" />
            <span className="safar-intro__trail safar-intro__trail--b" />
            <Airliner />
          </div>
        </div>
      </div>
    </div>
  )
}
/** Full-screen sunset sky with drifting cloud layers (rendered in each half). */
function SkyScene() {
  return (
    <div className="safar-intro__scene">
      <div className="safar-intro__sky" />
      <div className="safar-intro__sun" />
      <div className="safar-intro__stars" />
      <div className="safar-intro__clouds safar-intro__clouds--far">
        <span style={{ left: '4%', top: '14%', width: '22vw' }} />
        <span style={{ left: '38%', top: '9%', width: '16vw' }} />
        <span style={{ left: '66%', top: '20%', width: '24vw' }} />
        <span style={{ left: '104%', top: '12%', width: '20vw' }} />
        <span style={{ left: '30%', top: '82%', width: '18vw' }} />
        <span style={{ left: '120%', top: '86%', width: '22vw' }} />
      </div>
      <div className="safar-intro__clouds safar-intro__clouds--mid">
        <span style={{ left: '8%', top: '34%', width: '28vw' }} />
        <span style={{ left: '55%', top: '30%', width: '24vw' }} />
        <span style={{ left: '20%', top: '66%', width: '30vw' }} />
        <span style={{ left: '72%', top: '70%', width: '28vw' }} />
        <span style={{ left: '115%', top: '38%', width: '30vw' }} />
        <span style={{ left: '130%', top: '68%', width: '26vw' }} />
      </div>
      <div className="safar-intro__clouds safar-intro__clouds--near">
        <span style={{ left: '0%', top: '44%', width: '34vw' }} />
        <span style={{ left: '48%', top: '54%', width: '38vw' }} />
        <span style={{ left: '100%', top: '46%', width: '40vw' }} />
        <span style={{ left: '150%', top: '52%', width: '36vw' }} />
      </div>
      <div className="safar-intro__brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="safar-intro__logo" src="/logo-safar-trim.png" alt="Safar" width={1108} height={500} />
        <p className="safar-intro__tag">Morocco, planned around you</p>
      </div>
    </div>
  )
}
/** Side-view twin-engine airliner, nose to the right, lit from above by the sunset. */
function Airliner() {
  return (
    <svg className="safar-intro__plane" viewBox="0 0 520 170" focusable="false">
      <defs>
        <linearGradient id="si-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.45" stopColor="#f6efe6" />
          <stop offset="0.8" stopColor="#d9c8b6" />
          <stop offset="1" stopColor="#b9a38e" />
        </linearGradient>
        <linearGradient id="si-sunlit" x1="1" y1="0" x2="0" y2="0">
          <stop offset="0" stopColor="#ffd2a6" stopOpacity="0.55" />
          <stop offset="0.5" stopColor="#ffd2a6" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="si-tail" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d06c3c" />
          <stop offset="1" stopColor="#8f3f1f" />
        </linearGradient>
        <linearGradient id="si-wing" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#efe5d9" />
          <stop offset="1" stopColor="#bba792" />
        </linearGradient>
        <linearGradient id="si-wing-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a8927e" />
          <stop offset="1" stopColor="#7d6a5a" />
        </linearGradient>
        <linearGradient id="si-engine" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f4ece2" />
          <stop offset="0.6" stopColor="#cdbba8" />
          <stop offset="1" stopColor="#9d8774" />
        </linearGradient>
        <radialGradient id="si-glass" cx="0.3" cy="0.3" r="0.9">
          <stop offset="0" stopColor="#6d8fa8" />
          <stop offset="1" stopColor="#1d2b36" />
        </radialGradient>
      </defs>

      {/* Far wing (behind the fuselage). */}
      <path d="M262 86 L326 52 L346 52 L300 88 Z" fill="url(#si-wing-far)" />
      <path d="M96 78 L120 60 L132 60 L118 80 Z" fill="url(#si-wing-far)" />

      {/* Vertical tail fin */}
      <path d="M58 84 L30 18 C28 13 32 10 37 11 L54 12 L104 78 Z" fill="url(#si-tail)" />
      <path d="M40 22 L52 22 L94 74" fill="none" stroke="#f0a882" strokeWidth="1.2" opacity="0.5" />
      {/* Safar mark on the fin */}
      <path d="M52 46 c8-6 18-6 24 2 c-8-3-16-2-24 4 Z" fill="#fff3e6" opacity="0.85" />

      {/* Fuselage */}
      <path
        d="M30 84 C34 74 60 66 110 64 L418 62 C452 62 478 66 494 74 C506 80 508 88 498 94 C482 102 452 106 418 106 L120 106 C80 106 52 100 36 94 C30 92 28 88 30 84 Z"
        fill="url(#si-body)"
      />
      <path
        d="M30 84 C34 74 60 66 110 64 L418 62 C452 62 478 66 494 74 C506 80 508 88 498 94 C482 102 452 106 418 106 L120 106 C80 106 52 100 36 94 C30 92 28 88 30 84 Z"
        fill="url(#si-sunlit)"
      />
      {/* Belly line + cheat line in brand clay */}
      <path d="M60 96 C150 100 360 101 470 96" fill="none" stroke="#b4552d" strokeWidth="2.4" strokeLinecap="round" opacity="0.85" />
      <path d="M60 99.5 C150 103 360 104 470 99.5" fill="none" stroke="#e7a35f" strokeWidth="1" strokeLinecap="round" opacity="0.7" />

      {/* Cabin windows */}
      <g fill="#33424d">
        {Array.from({ length: 26 }).map((_, i) => (
          <rect key={i} x={132 + i * 11.4} y="76" width="5" height="6.4" rx="2.4" />
        ))}
      </g>
      {/* Doors */}
      <g fill="none" stroke="#b8a491" strokeWidth="1">
        <rect x="118" y="72" width="9" height="22" rx="3" />
        <rect x="430" y="70" width="9" height="22" rx="3" />
      </g>

      {/* Cockpit */}
      <path d="M462 72 C472 72 484 75 492 80 L486 82 C478 79 468 78 458 78 Z" fill="url(#si-glass)" />
      <path d="M470 74.5 L476 80.5" stroke="#9fb6c6" strokeWidth="0.8" opacity="0.6" />

      {/* Horizontal stabiliser (near side) */}
      <path d="M48 90 L18 110 C15 113 18 116 22 115 L84 98 Z" fill="url(#si-wing)" />

      {/* Near wing */}
      <path d="M236 92 L176 138 C172 142 176 146 182 144 L214 138 L318 98 Z" fill="url(#si-wing)" />
      <path d="M182 144 L176 152 L188 145 Z" fill="#b4552d" />
      <path d="M210 128 L300 98" stroke="#a8927e" strokeWidth="0.9" opacity="0.6" />

      {/* Engine under the near wing */}
      <path d="M216 118 L268 112 L270 124 L218 128 Z" fill="#a8927e" />
      <rect x="226" y="114" width="70" height="24" rx="12" fill="url(#si-engine)" />
      <ellipse cx="295" cy="126" rx="5" ry="11.5" fill="#2a2420" />
      <ellipse cx="296" cy="126" rx="2.2" ry="7" fill="#5a4a3e" />
      <path d="M236 117 H284" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />

      {/* Navigation + beacon lights */}
      <circle className="safar-intro__beacon" cx="210" cy="106" r="2.6" fill="#ff4d3d" />
      <circle className="safar-intro__strobe" cx="180" cy="146" r="2" fill="#ffffff" />
    </svg>
  )
}

/**
 * Synthesised jet fly-by (no audio file): filtered noise for the roar plus a
 * faint turbine whine, swelling as the plane passes and panning left → right.
 * Browsers only allow sound after the visitor has interacted with the site;
 * when blocked, this stays silent.
 */
function playJetFlyby(axis: 'h' | 'v') {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    const ctx = new AC()
    const close = () => {
      if (ctx.state !== 'closed') ctx.close().catch(() => undefined)
    }
    const start = () => {
      const t0 = ctx.currentTime + 0.05
      const dur = 2.9
      const out = ctx.createGain()
      out.gain.setValueAtTime(0.0001, t0)
      out.gain.exponentialRampToValueAtTime(0.35, t0 + dur * 0.5)
      out.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
      const pan = ctx.createStereoPanner()
      pan.pan.setValueAtTime(axis === 'h' ? -0.9 : 0, t0)
      pan.pan.linearRampToValueAtTime(axis === 'h' ? 0.9 : 0, t0 + dur)
      out.connect(pan).connect(ctx.destination)

      // Roar: brown-ish noise through a sweeping low-pass.
      const len = Math.ceil(ctx.sampleRate * (dur + 0.2))
      const buf = ctx.createBuffer(1, len, ctx.sampleRate)
      const data = buf.getChannelData(0)
      let last = 0
      for (let i = 0; i < len; i++) {
        last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04
        data[i] = last * 3.2
      }
      const noise = ctx.createBufferSource()
      noise.buffer = buf
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(300, t0)
      lp.frequency.exponentialRampToValueAtTime(1600, t0 + dur * 0.5)
      lp.frequency.exponentialRampToValueAtTime(250, t0 + dur)
      noise.connect(lp).connect(out)

      // Turbine whine with a Doppler drop as it passes.
      const whine = ctx.createOscillator()
      whine.type = 'sawtooth'
      whine.frequency.setValueAtTime(1250, t0)
      whine.frequency.exponentialRampToValueAtTime(1150, t0 + dur * 0.45)
      whine.frequency.exponentialRampToValueAtTime(820, t0 + dur)
      const wg = ctx.createGain()
      wg.gain.value = 0.018
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 1100
      whine.connect(bp).connect(wg).connect(out)

      noise.start(t0)
      whine.start(t0)
      noise.stop(t0 + dur + 0.1)
      whine.stop(t0 + dur + 0.1)
      window.setTimeout(() => close(), (dur + 0.5) * 1000)
    }
    if (ctx.state === 'running') start()
    else {
      // Without a prior interaction resume() may never settle: give up quickly
      // so the sound never plays late, out of sync with the plane.
      let settled = false
      const giveUp = window.setTimeout(() => {
        if (!settled) close()
      }, 300)
      void ctx
        .resume()
        .then(() => {
          settled = true
          window.clearTimeout(giveUp)
          if (ctx.state === 'running') start()
          else close()
        })
        .catch(() => close())
    }
  } catch {
    // No audio: stay silent.
  }
}