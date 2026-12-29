function Pines({ x, y, scale = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M0 0L-10 32 -5 30 -17 56 -10 53 -23 81 -15 78 -30 110 -3 105 -3 130 3 130 3 105 30 110 15 78 23 81 10 53 17 56 5 30 10 32Z" />
    </g>
  )
}

export default function Landscape() {
  return (
    <svg className="landscape" viewBox="0 0 560 560" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="var(--sky-top, #ffdea6)" />
          <stop offset=".58" stopColor="var(--sky-bottom, #fff1cf)" />
        </linearGradient>
        <filter id="grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".6"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
        <clipPath id="round">
          <circle cx="280" cy="280" r="275" />
        </clipPath>
      </defs>
      <g clipPath="url(#round)">
        <path fill="url(#sky)" d="M0 0H560V560H0Z" />
        <g className="night-sky" fill="#fff1cf">
          <circle cx="345" cy="155" r="91" opacity=".06" />
          <circle cx="345" cy="155" r="72" opacity=".1" />
          <circle cx="345" cy="155" r="55" />
          <path d="M196 66l2 7 7 2-7 2-2 7-2-7-7-2 7-2zM382 66l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM126 150l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />
          {[
            [78, 177],
            [135, 99],
            [155, 128],
            [180, 111],
            [220, 43],
            [251, 102],
            [256, 64],
            [292, 42],
            [320, 63],
            [356, 35],
            [408, 98],
            [442, 122],
            [425, 160],
            [472, 140],
            [143, 199],
            [97, 143],
            [266, 177],
            [300, 201],
          ].map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="1.8" />
          ))}
        </g>
        <g className="day-sky">
          <circle cx="345" cy="170" r="80" fill="#ff713e" />
          <path
            fill="#fffae6"
            d="M35 159H232Q220 151 197 151Q185 129 153 137Q120 91 82 149ZM382 122H560V83Q501 62 480 104Q453 93 433 113Z"
          />
          <path
            stroke="#193847"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
            d="M191 81q9 0 15 7 4-8 14-10m-54 26q7 0 11 5 2-6 10-7m41 9q6 0 10 6 3-5 10-6"
          />
        </g>
        <path
          fill="var(--far-ridge, #92bbc0)"
          d="M0 265L84 189 154 249 213 214 254 250 293 223 354 263 482 158 570 241V390H0Z"
        />
        <path
          fill="var(--ridge, #477f95)"
          d="M-15 211L69 256 110 233 134 237 224 149 263 201 277 207 334 274 415 221 467 263 560 200V370H0Z"
        />
        <path
          fill="var(--snow, #fffae6)"
          d="M164 208L224 149 263 201 277 207 302 237 251 210 237 214 220 182 208 211 198 200ZM389 235L482 158 515 189 476 176 459 200 449 195Z"
        />
        <path
          fill="#275973"
          d="M224 149L218 220 199 243 179 284 83 318 276 312 334 274 277 207 263 201Z"
        />
        <path
          fill="var(--shade, #d4e0d6)"
          d="M224 149L218 189 229 203 239 197 252 214 267 216 302 237 277 207 263 201Z"
        />
        <path
          fill="#193f58"
          d="M0 244Q102 269 179 311L252 334H0ZM560 226L462 257 401 303 307 330H560Z"
        />
        <path fill="var(--water, #81c3c5)" d="M0 327H560V560H0Z" />
        <path
          fill="#ffedbb"
          d="M245 327H411L300 337 374 340 255 346 329 350 151 369 280 350 213 346 319 334Z"
        />
        <path
          fill="var(--deep-water, #478e9d)"
          d="M0 375L202 381 102 394 355 381 243 403 560 379V560H0Z"
        />
        <g fill="#14394a">
          <path d="M0 293L184 352 0 345ZM560 275L332 361 560 352Z" />
          {Array.from({ length: 26 }, (_, i) => (
            <Pines
              key={i}
              x={540 - i * 7}
              y={265 + i * 3.4 - (i % 4) * 6}
              scale={0.65 - i * 0.023}
            />
          ))}
        </g>
        <g fill="var(--trees, #102e3e)">
          <path d="M0 361Q207 485 560 372V560H0Z" />
          <Pines x={44} y={186} scale={2.2} />
          <Pines x={101} y={248} scale={1.65} />
          <Pines x={153} y={326} scale={1} />
          <Pines x={504} y={219} scale={1.9} />
          <Pines x={448} y={306} scale={1.2} />
        </g>
        <path fill="#ff6937" d="M182 449L266 356 365 370 414 449 327 463Z" />
        <path fill="#ffad48" d="M182 449L266 356 327 463Z" />
        <path fill="#192f39" d="M213 449L264 380 287 456Z" />
        <path fill="#d64a26" d="M266 356L346 459 327 463Z" />
        <path
          stroke="#ffc067"
          strokeWidth="2"
          d="M266 356L155 457M365 370L441 442"
        />
        <path
          width="100%"
          height="100%"
          d="M0 0H560V560H0Z"
          filter="url(#grain)"
          opacity=".23"
          style={{ mixBlendMode: 'multiply' }}
        />
      </g>
    </svg>
  )
}
