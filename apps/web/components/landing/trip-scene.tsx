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
            d="M0 268 L46 232 L92 258 L140 216 L196 264 L246 226 L300 268 L348 236 L390 262 L390 380 L0 380 Z"
            fill="#f5dcc3"
          />
          <path
            d="M0 292 L40 268 L96 294 L150 264 L206 296 L268 266 L326 298 L376 276 L390 286 L390 380 L0 380 Z"
            fill="#ecc9a9"
            opacity="0.9"
          />

          {/* The Koutoubia: shaft, cornices, lantern and spire, then the arched windows. */}
          <g fill="#e6bf9c">
            <rect x="302" y="196" width="46" height="108" rx="2" />
            <rect x="297" y="188" width="56" height="9" rx="3" />
            <rect x="306" y="176" width="38" height="13" rx="3" />
            <path d="M325 140 L335 176 H315 Z" />
            <circle cx="325" cy="135" r="3.6" />
          </g>
          <g fill="#d4a780" opacity="0.8">
            <rect x="311" y="212" width="8" height="15" rx="4" />
            <rect x="329" y="212" width="8" height="15" rx="4" />
            <rect x="311" y="242" width="8" height="15" rx="4" />
            <rect x="329" y="242" width="8" height="15" rx="4" />
            <rect x="311" y="272" width="8" height="15" rx="4" />
            <rect x="329" y="272" width="8" height="15" rx="4" />
          </g>

          {/* Palms standing in front of the tower. */}
          <g stroke="#d3a37a" strokeWidth="2.6" strokeLinecap="round" fill="none" opacity="0.95">
            <path d="M236 300 q7 -44 2 -74" />
            <path d="M238 228 q-19 -10 -34 -6" />
            <path d="M238 228 q17 -12 33 -7" />
            <path d="M238 230 q-11 -19 -6 -30" />
            <path d="M238 230 q13 -17 25 -21" />
            <path d="M216 300 q5 -32 1 -54" />
            <path d="M217 248 q-15 -8 -26 -5" />
            <path d="M217 248 q13 -9 25 -5" />
            <path d="M217 250 q-8 -14 -4 -23" />
            <path d="M217 250 q10 -13 19 -16" />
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
      <Plane
        aria-hidden="true"
        className="absolute end-[6%] top-[8%] h-8 w-8 -rotate-[22deg] text-[#1e2139]"
        fill="#1e2139"
        strokeWidth={1.6}
      />
    </div>
  )
}
