'use client'

import { Plane } from 'lucide-react'

/**
 * The warm scene that sits behind the steps with no map: cream sky, the Atlas foothills,
 * the Koutoubia with its palms, and a plane trailing a dashed route. Drawn inline so it
 * costs no request and cannot arrive broken; the cream gradient underneath is the calm
 * fallback on its own.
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
          </mask>
        </defs>

        <rect width="390" height="380" fill="url(#ts-glow)" />

        <g mask="url(#ts-mask)">
          {/* The foothills, two soft layers so the sky keeps some depth. */}
          <path
            d="M0 306 L46 276 L92 300 L140 264 L196 304 L246 272 L300 306 L348 280 L390 302 L390 380 L0 380 Z"
            fill="#f5dcc3"
          />
          <path
            d="M0 322 L40 302 L96 324 L150 298 L206 326 L268 300 L326 328 L376 308 L390 316 L390 380 L0 380 Z"
            fill="#ecc9a9"
            opacity="0.9"
          />

          {/* The Koutoubia: shaft, cornices, lantern and spire, then the arched windows. */}
          <g fill="#e6bf9c">
            <rect x="324" y="228" width="44" height="92" rx="2" />
            <rect x="319" y="220" width="54" height="9" rx="3" />
            <rect x="328" y="208" width="36" height="13" rx="3" />
            <path d="M346 174 L356 208 H336 Z" />
            <circle cx="346" cy="169" r="3.4" />
          </g>
          <g fill="#d4a780" opacity="0.8">
            <rect x="333" y="242" width="8" height="15" rx="4" />
            <rect x="351" y="242" width="8" height="15" rx="4" />
            <rect x="333" y="266" width="8" height="15" rx="4" />
            <rect x="351" y="266" width="8" height="15" rx="4" />
            <rect x="333" y="290" width="8" height="15" rx="4" />
            <rect x="351" y="290" width="8" height="15" rx="4" />
          </g>

          {/* Palms standing in front of the tower. */}
          <g stroke="#d3a37a" strokeWidth="2.6" strokeLinecap="round" fill="none" opacity="0.95">
            <path d="M286 340 q7 -40 2 -66" />
            <path d="M288 272 q-19 -10 -34 -6" />
            <path d="M288 272 q17 -12 33 -7" />
            <path d="M288 274 q-11 -19 -6 -30" />
            <path d="M288 274 q13 -17 25 -21" />
            <path d="M262 340 q5 -30 1 -50" />
            <path d="M263 290 q-15 -8 -26 -5" />
            <path d="M263 290 q13 -9 25 -5" />
            <path d="M263 292 q-8 -14 -4 -23" />
            <path d="M263 292 q10 -13 19 -16" />
          </g>
        </g>
      </svg>

      {/* The route: a dashed trail running from the headline up to the plane. */}
      <svg viewBox="0 0 390 380" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 top-0 h-[46%] w-full">
        <path
          d="M254 198 C 282 180, 300 152, 328 116"
          fill="none"
          stroke="#c6b0a0"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeDasharray="4 7"
          opacity="0.55"
        />
      </svg>
      <div className="absolute inset-x-0 top-0 h-[62%] bg-[linear-gradient(100deg,#fffaf5_0%,#fffaf5_38%,rgba(255,250,245,0.55)_58%,rgba(255,250,245,0)_78%)]" />
      <Plane
        aria-hidden="true"
        className="absolute end-[6%] top-[8%] h-8 w-8 -rotate-[22deg] text-[#1e2139]"
        fill="#1e2139"
        strokeWidth={1.6}
      />
    </div>
  )
}
