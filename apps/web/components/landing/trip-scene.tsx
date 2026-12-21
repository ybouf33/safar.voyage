'use client'

import { Plane } from 'lucide-react'

/**
 * The warm scene that sits behind the steps with no map: cream sky, the Atlas foothills,
 * the Koutoubia with its palms, and a plane trailing a dashed route.
 *
 * Nothing may be drawn inside the text column. That is guaranteed twice over: the artwork
 * sits right of x=296 while the headline and subtitle are capped well left of it, and the
 * mask below paints the whole text band (0-296 wide, 130-270 tall) transparent, so even a
 * future shape placed there cannot reach the words.
 */
export function TripScene() {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 overflow-hidden bg-[linear-gradient(180deg,#fffaf5_0%,#fdf2e8_46%,#fdf6f1_100%)]"
    >
      <svg
        viewBox="0 0 390 380"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-x-0 top-0 h-[46%] w-full"
      >
        <defs>
          <radialGradient id="ts-glow" cx="82%" cy="10%" r="58%">
            <stop offset="0%" stopColor="#ffd9b4" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#ffd9b4" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="ts-fade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff" stopOpacity="1" />
            <stop offset="72%" stopColor="#fff" stopOpacity="1" />
            <stop offset="100%" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <mask id="ts-mask">
            <rect width="390" height="380" fill="url(#ts-fade)" />
            {/* The text column: kept clear of every shape, whatever gets drawn later. */}
            <rect id="ts-textzone" x="0" y="130" width="296" height="140" fill="black" />
          </mask>
        </defs>

        <rect width="390" height="380" fill="url(#ts-glow)" />

        <g mask="url(#ts-mask)">
          {/* The foothills, low enough to sit under the text and behind the card edge. */}
          <g id="ts-hills">
            <path
              d="M0 306 L46 276 L92 300 L140 264 L196 304 L246 272 L300 306 L348 280 L390 302 L390 380 L0 380 Z"
              fill="#f5dcc3"
            />
            <path
              d="M0 322 L40 302 L96 324 L150 298 L206 326 L268 300 L326 328 L376 308 L390 316 L390 380 L0 380 Z"
              fill="#ecc9a9"
              opacity="0.9"
            />
          </g>

          {/* The Koutoubia, entirely in the right margin. */}
          <g id="ts-tower" fill="#e6bf9c">
            <rect x="306" y="228" width="44" height="92" rx="2" />
            <rect x="301" y="220" width="54" height="9" rx="3" />
            <rect x="310" y="208" width="36" height="13" rx="3" />
            <path d="M328 176 L338 208 H318 Z" />
            <circle cx="328" cy="171" r="3.4" />
          </g>
          <g id="ts-windows" fill="#d4a780" opacity="0.8">
            <rect x="315" y="242" width="8" height="15" rx="4" />
            <rect x="333" y="242" width="8" height="15" rx="4" />
            <rect x="315" y="266" width="8" height="15" rx="4" />
            <rect x="333" y="266" width="8" height="15" rx="4" />
            <rect x="315" y="290" width="8" height="15" rx="4" />
            <rect x="333" y="290" width="8" height="15" rx="4" />
          </g>

          {/* Palms, also right of the text column. */}
          <g id="ts-palms" stroke="#d3a37a" strokeWidth="2.6" strokeLinecap="round" fill="none" opacity="0.95">
            <path d="M300 300 q6 -30 2 -52" />
            <path d="M302 248 q-14 -8 -25 -5" />
            <path d="M302 248 q13 -9 24 -5" />
            <path d="M302 250 q-8 -14 -4 -22" />
            <path d="M302 250 q10 -12 18 -15" />
          </g>
        </g>
      </svg>

      {/* The route stays in the right margin, clear of the words. */}
      <svg viewBox="0 0 390 380" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 top-0 h-[46%] w-full">
        <path
          id="ts-trail"
          d="M306 196 C 320 176, 330 152, 344 128"
          fill="none"
          stroke="#c6b0a0"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeDasharray="4 7"
          opacity="0.6"
        />
      </svg>
      <Plane
        id="ts-plane"
        aria-hidden="true"
        className="absolute end-[6%] top-[8%] h-8 w-8 -rotate-[22deg] text-[#1e2139]"
        fill="#1e2139"
        strokeWidth={1.6}
      />
    </div>
  )
}

/**
 * The soft skyline that sits behind the cities step's footer: rooftops, a minaret and a
 * palm or two, so the bottom of the step is not a flat strip.
 */
export function FooterSkyline() {
  return (
    <svg viewBox="0 0 390 116" preserveAspectRatio="xMidYMax slice" className="h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id="fs-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fdf1e6" stopOpacity="0" />
          <stop offset="100%" stopColor="#fbe3cd" stopOpacity="0.95" />
        </linearGradient>
      </defs>
      <rect width="390" height="116" fill="url(#fs-fade)" />
      <g fill="#f6d8bd">
        <rect x="6" y="74" width="34" height="42" rx="3" />
        <rect x="46" y="62" width="26" height="54" rx="3" />
        <rect x="78" y="80" width="40" height="36" rx="3" />
        <rect x="126" y="68" width="30" height="48" rx="3" />
        <rect x="164" y="82" width="44" height="34" rx="3" />
        <rect x="216" y="70" width="28" height="46" rx="3" />
        <rect x="252" y="80" width="38" height="36" rx="3" />
        <rect x="298" y="64" width="30" height="52" rx="3" />
        <rect x="336" y="78" width="48" height="38" rx="3" />
      </g>
      <g fill="#eec4a4">
        <rect x="352" y="34" width="18" height="52" rx="2" />
        <path d="M361 18 L367 34 H355 Z" />
        <circle cx="361" cy="15" r="2.6" />
      </g>
      <g stroke="#e7bb95" strokeWidth="2.4" strokeLinecap="round" fill="none">
        <path d="M110 116 q5 -30 1 -46" />
        <path d="M111 72 q-13 -7 -23 -4" />
        <path d="M111 72 q12 -8 22 -4" />
        <path d="M111 74 q-7 -12 -3 -20" />
        <path d="M286 116 q5 -26 1 -40" />
        <path d="M287 78 q-12 -6 -21 -4" />
        <path d="M287 78 q11 -7 20 -3" />
        <path d="M287 80 q-6 -11 -3 -18" />
      </g>
    </svg>
  )
}
