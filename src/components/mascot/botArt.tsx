/**
 * Art of the Kun bots, converted from the approved mockup (docs/design/kun-bots-v2-mockup.html).
 * Colours here are illustration colours, not UI tokens. Classes are styled in styles/mascot.css.
 */

/** Gradients shared by every bot; mounted once (BotLayer). */
export function BotDefs() {
  return (
    <>
      <linearGradient id="gDog">
        <stop offset="0" stopColor="#f6c88b" />
        <stop offset="1" stopColor="#dc9a50" />
      </linearGradient>
      <linearGradient id="gDogD">
        <stop offset="0" stopColor="#dfa05c" />
        <stop offset="1" stopColor="#bf7a34" />
      </linearGradient>
      <linearGradient id="gCream">
        <stop offset="0" stopColor="#fffaf0" />
        <stop offset="1" stopColor="#f1dfbb" />
      </linearGradient>
      <linearGradient id="gPig">
        <stop offset="0" stopColor="#fdd8de" />
        <stop offset="1" stopColor="#f4a9b6" />
      </linearGradient>
      <linearGradient id="gSnout">
        <stop offset="0" stopColor="#f6a3b0" />
        <stop offset="1" stopColor="#e27f92" />
      </linearGradient>
      <linearGradient id="gPup">
        <stop offset="0" stopColor="#d6b07d" />
        <stop offset="1" stopColor="#b08150" />
      </linearGradient>
      <linearGradient id="gPupD">
        <stop offset="0" stopColor="#b98f5d" />
        <stop offset="1" stopColor="#8b6035" />
      </linearGradient>
      <linearGradient id="gBlack">
        <stop offset="0" stopColor="#443733" />
        <stop offset="1" stopColor="#1b1514" />
      </linearGradient>
      <linearGradient id="gMochi">
        <stop offset="0" stopColor="#ffffff" />
        <stop offset="1" stopColor="#dbe3f0" />
      </linearGradient>
      <linearGradient id="gRed">
        <stop offset="0" stopColor="#f87171" />
        <stop offset="1" stopColor="#b91c1c" />
      </linearGradient>
      <radialGradient id="gBlush">
        <stop offset="0" stopColor="#ff8fa6" stopOpacity=".75" />
        <stop offset="1" stopColor="#ff8fa6" stopOpacity="0" />
      </radialGradient>
    </>
  );
}

function DogArt() {
  return (
    <>
      <ellipse cx="42" cy="77.5" rx="30" ry="3" fill="#0f172a" opacity=".17" />
      <g className="kb-part kb-tail">
        <path
          d="M18 44 Q4 40 6 22"
          fill="none"
          stroke="#9a5f24"
          strokeWidth="8"
          strokeLinecap="round"
        />
        <path
          d="M18 44 Q4 40 6 22"
          fill="none"
          stroke="#e8ae6c"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <circle cx="6" cy="22.5" r="3.2" fill="#fff6e3" />
      </g>
      <g className="kb-part kb-leg kb-b">
        <rect
          x="20"
          y="52"
          width="8"
          height="19"
          rx="4"
          fill="url(#gDogD)"
          stroke="#9a5f24"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <ellipse
          cx="24"
          cy="70.5"
          rx="5.6"
          ry="3.2"
          fill="url(#gCream)"
          stroke="#9a5f24"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </g>
      <g className="kb-part kb-leg">
        <rect
          x="32"
          y="52"
          width="8"
          height="19"
          rx="4"
          fill="url(#gDogD)"
          stroke="#9a5f24"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <ellipse
          cx="36"
          cy="70.5"
          rx="5.6"
          ry="3.2"
          fill="url(#gCream)"
          stroke="#9a5f24"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </g>
      <g className="kb-bodybob">
        <ellipse
          cx="40"
          cy="44"
          rx="27"
          ry="15"
          fill="url(#gDog)"
          stroke="#9a5f24"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <ellipse cx="33" cy="37" rx="14" ry="3.6" fill="#fff" opacity=".28" />
        <ellipse cx="57" cy="49" rx="9" ry="9" fill="url(#gCream)" />
      </g>
      <g className="kb-part kb-leg">
        <rect
          x="50"
          y="52"
          width="8"
          height="19"
          rx="4"
          fill="url(#gDog)"
          stroke="#9a5f24"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <ellipse
          cx="54"
          cy="70.5"
          rx="5.6"
          ry="3.2"
          fill="url(#gCream)"
          stroke="#9a5f24"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </g>
      <g className="kb-part kb-leg kb-b">
        <rect
          x="60"
          y="52"
          width="8"
          height="19"
          rx="4"
          fill="url(#gDog)"
          stroke="#9a5f24"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <ellipse
          cx="64"
          cy="70.5"
          rx="5.6"
          ry="3.2"
          fill="url(#gCream)"
          stroke="#9a5f24"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </g>
      <g className="kb-bodybob">
        <g className="kb-part kb-ear">
          <path
            d="M51 18 L48 1 L63 12 Z"
            fill="url(#gDogD)"
            stroke="#9a5f24"
            strokeWidth="1.7"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <path d="M52.5 15 L50.5 6 L58 11.5 Z" fill="#f6a9b0" />
        </g>
        <path
          d="M66 12 L78 2 L79 19 Z"
          fill="url(#gDogD)"
          stroke="#9a5f24"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path d="M69 14 L76 7 L76.5 16 Z" fill="#f6a9b0" />
        <circle
          cx="63"
          cy="28"
          r="16"
          fill="url(#gDog)"
          stroke="#9a5f24"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <ellipse
          cx="57"
          cy="19"
          rx="8"
          ry="3.6"
          fill="#fff"
          opacity=".32"
          transform="rotate(-18 57 19)"
        />
        <ellipse
          cx="72"
          cy="34"
          rx="10"
          ry="8"
          fill="url(#gCream)"
          stroke="#9a5f24"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <ellipse cx="80" cy="30.5" rx="3.7" ry="2.9" fill="#2a1a12" />
        <ellipse cx="79" cy="29.6" rx="1.2" ry=".7" fill="#fff" opacity=".8" />
        <circle cx="60" cy="33" r="4.2" fill="url(#gBlush)" />
        <circle cx="73" cy="38" r="4.2" fill="url(#gBlush)" />
        <path
          d="M49 41 Q58 48 68 43"
          fill="none"
          stroke="#4338ca"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path
          d="M49 41 Q58 48 68 43"
          fill="none"
          stroke="#6366f1"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="57.5" cy="47.5" r="3.4" fill="#fbbf24" stroke="#b45309" strokeWidth="1" />
        <text
          x="57.5"
          y="49.6"
          textAnchor="middle"
          fontSize="5"
          fontWeight="800"
          fill="#7c2d12"
          fontFamily="Inter,sans-serif"
        >
          {"K"}
        </text>
        <g className="kb-m kb-m-normal">
          <g className="kb-blink">
            <ellipse cx="63" cy="25" rx="2.8520000000000003" ry="3.1" fill="#241812" />
            <circle cx="62.008" cy="23.822" r="1.2400000000000002" fill="#fff" />
            <circle
              cx="64.178"
              cy="26.240000000000002"
              r="0.5579999999999999"
              fill="#fff"
              opacity=".85"
            />
            <ellipse cx="73" cy="24" rx="2.8520000000000003" ry="3.1" fill="#241812" />
            <circle cx="72.008" cy="22.822" r="1.2400000000000002" fill="#fff" />
            <circle
              cx="74.178"
              cy="25.240000000000002"
              r="0.5579999999999999"
              fill="#fff"
              opacity=".85"
            />
          </g>
          <path
            d="M70 38 q4 3 8 0"
            fill="none"
            stroke="#6b3a18"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path d="M73 39 q2 8 5 1 z" fill="#ff8fa6" stroke="#c2415d" strokeWidth="1" />
        </g>
        <g className="kb-m kb-m-happy">
          <path
            d="M59 27 q4 -6.4 8 0"
            fill="none"
            stroke="#241812"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M69 26 q4 -6.4 8 0"
            fill="none"
            stroke="#241812"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M69 37 q6 4 11 0"
            fill="none"
            stroke="#6b3a18"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path d="M72 38.5 q3 11 8 1 z" fill="#ff8fa6" stroke="#c2415d" strokeWidth="1" />
        </g>
        <g className="kb-m kb-m-wow">
          <ellipse cx="63" cy="25" rx="3.8640000000000003" ry="4.2" fill="#241812" />
          <circle cx="61.656" cy="23.404" r="1.6800000000000002" fill="#fff" />
          <circle cx="64.596" cy="26.68" r="0.756" fill="#fff" opacity=".85" />
          <ellipse cx="73" cy="24" rx="3.8640000000000003" ry="4.2" fill="#241812" />
          <circle cx="71.656" cy="22.404" r="1.6800000000000002" fill="#fff" />
          <circle cx="74.596" cy="25.68" r="0.756" fill="#fff" opacity=".85" />
          <ellipse
            cx="75"
            cy="40"
            rx="3"
            ry="3.6"
            fill="#8a1c36"
            stroke="#5c1324"
            strokeWidth="1"
          />
        </g>
        <g className="kb-m kb-m-special">
          <path
            transform="translate(63 27) scale(1.2)"
            d="M0 3 C-6 -1 -3 -6 0 -3 C3 -6 6 -1 0 3Z"
            fill="#f43f5e"
          />
          <circle cx="61.56" cy="24.36" r="0.84" fill="#fff" opacity=".8" />
          <path
            transform="translate(73 26) scale(1.2)"
            d="M0 3 C-6 -1 -3 -6 0 -3 C3 -6 6 -1 0 3Z"
            fill="#f43f5e"
          />
          <circle cx="71.56" cy="23.36" r="0.84" fill="#fff" opacity=".8" />
          <path
            d="M69 37 q6 4 11 0"
            fill="none"
            stroke="#6b3a18"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path d="M72 38.5 q3 11 8 1 z" fill="#ff8fa6" stroke="#c2415d" strokeWidth="1" />
        </g>
        <g className="kb-m kb-m-wink">
          <ellipse cx="63" cy="25" rx="2.8520000000000003" ry="3.1" fill="#241812" />
          <circle cx="62.008" cy="23.822" r="1.2400000000000002" fill="#fff" />
          <circle
            cx="64.178"
            cy="26.240000000000002"
            r="0.5579999999999999"
            fill="#fff"
            opacity=".85"
          />
          <path
            d="M69 25 q4 -6.4 8 0"
            fill="none"
            stroke="#241812"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M69 37 q6 4 11 0"
            fill="none"
            stroke="#6b3a18"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path d="M72 38.5 q3 11 8 1 z" fill="#ff8fa6" stroke="#c2415d" strokeWidth="1" />
        </g>
        <g className="kb-m kb-m-sad">
          <ellipse cx="63" cy="25.5" rx="2.8520000000000003" ry="3.1" fill="#241812" />
          <circle cx="62.008" cy="24.322" r="1.2400000000000002" fill="#fff" />
          <circle
            cx="64.178"
            cy="26.740000000000002"
            r="0.5579999999999999"
            fill="#fff"
            opacity=".85"
          />
          <ellipse cx="73" cy="24.5" rx="2.8520000000000003" ry="3.1" fill="#241812" />
          <circle cx="72.008" cy="23.322" r="1.2400000000000002" fill="#fff" />
          <circle
            cx="74.178"
            cy="25.740000000000002"
            r="0.5579999999999999"
            fill="#fff"
            opacity=".85"
          />
          <path d="M59 19 L66 16" stroke="#241812" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M70 15 L77 18" stroke="#241812" strokeWidth="1.8" strokeLinecap="round" />
          <path
            d="M61 29 q-2.6 4 0 5.4 q2.6 -1.4 0 -5.4z"
            fill="#7dd3fc"
            stroke="#0284c7"
            strokeWidth=".7"
          />
          <path
            d="M70 41 q4 -3.4 8 0"
            fill="none"
            stroke="#6b3a18"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </g>
        <g className="kb-m kb-m-sleepy">
          <path
            d="M59 26 q4 4.8 8 0"
            fill="none"
            stroke="#241812"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M69 25 q4 4.8 8 0"
            fill="none"
            stroke="#241812"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <text x="76" y="16" fontSize="10" fontWeight="800" fill="#6366f1">
            {"z"}
          </text>
          <text x="82" y="8" fontSize="7" fontWeight="800" fill="#6366f1">
            {"z"}
          </text>
          <ellipse cx="75" cy="40" rx="1.8" ry="2.2" fill="#8a1c36" />
        </g>
        <g className="kb-m kb-m-hype">
          <path
            d="M61 21.6 L66.5 25 L61 28.4"
            fill="none"
            stroke="#241812"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M75 20.6 L69.5 24 L75 27.4"
            fill="none"
            stroke="#241812"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <ellipse
            cx="75"
            cy="40"
            rx="4.4"
            ry="4.8"
            fill="#8a1c36"
            stroke="#5c1324"
            strokeWidth="1"
          />
          <path d="M71.6 42.4 q3.4 -3 6.8 0 q-3.4 4 -6.8 0z" fill="#ff8fa6" />
        </g>
      </g>
    </>
  );
}

function PigArt() {
  return (
    <>
      <ellipse cx="44" cy="77.5" rx="24" ry="3" fill="#0f172a" opacity=".17" />
      <g className="kb-part kb-leg kb-b">
        <ellipse
          cx="33"
          cy="72"
          rx="7.5"
          ry="4.4"
          fill="url(#gSnout)"
          stroke="#c0566b"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </g>
      <g className="kb-part kb-leg">
        <ellipse
          cx="53"
          cy="72"
          rx="7.5"
          ry="4.4"
          fill="url(#gSnout)"
          stroke="#c0566b"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </g>
      <g className="kb-waddle">
        <path
          d="M24 20 L21 5 L38 15 Z"
          fill="url(#gPig)"
          stroke="#c0566b"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path d="M26 17 L24 9.5 L33 14.5 Z" fill="#f48aa0" />
        <path
          d="M56 15 L68 4 L70 22 Z"
          fill="url(#gPig)"
          stroke="#c0566b"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path d="M60 16 L67 9 L67.8 19 Z" fill="#f48aa0" />
        <path
          d="M44 12 C70 10 78 34 74 52 C70 70 20 72 16 52 C12 32 22 14 44 12 Z"
          fill="url(#gPig)"
          stroke="#c0566b"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <ellipse
          cx="32"
          cy="22"
          rx="10"
          ry="4"
          fill="#fff"
          opacity=".42"
          transform="rotate(-24 32 22)"
        />
        <ellipse
          cx="14"
          cy="42"
          rx="8"
          ry="9"
          fill="url(#gPig)"
          stroke="#c0566b"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path
          d="M24 60 q8 5 18 2"
          fill="none"
          stroke="#fff"
          strokeOpacity=".3"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M31 52 q10-9 21 4 q-12 11-21-4z"
          fill="#4ade80"
          stroke="#15803d"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path d="M33 53 q8 0 16 5" stroke="#15803d" strokeWidth="1.3" fill="none" />
        <path d="M34 52 q6-3 11-1" stroke="#fff" strokeOpacity=".5" strokeWidth="1.2" fill="none" />
        <rect
          x="38"
          y="26"
          width="30"
          height="17"
          rx="8.5"
          fill="url(#gSnout)"
          stroke="#c0566b"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <ellipse cx="46" cy="29" rx="5" ry="1.8" fill="#fff" opacity=".35" />
        <ellipse cx="49" cy="35" rx="1.9" ry="2.6" fill="#8a2c40" />
        <ellipse cx="58" cy="35" rx="1.9" ry="2.6" fill="#8a2c40" />
        <circle cx="40" cy="24" r="4.2" fill="url(#gBlush)" />
        <circle cx="68" cy="26" r="4.2" fill="url(#gBlush)" />
        <g className="kb-m kb-m-normal">
          <g className="kb-blink">
            <ellipse cx="46" cy="20" rx="2.7600000000000002" ry="3" fill="#241812" />
            <circle cx="45.04" cy="18.86" r="1.2000000000000002" fill="#fff" />
            <circle cx="47.14" cy="21.2" r="0.54" fill="#fff" opacity=".85" />
            <ellipse cx="59" cy="20" rx="2.7600000000000002" ry="3" fill="#241812" />
            <circle cx="58.04" cy="18.86" r="1.2000000000000002" fill="#fff" />
            <circle cx="60.14" cy="21.2" r="0.54" fill="#fff" opacity=".85" />
          </g>
        </g>
        <g className="kb-m kb-m-happy">
          <path
            d="M42 22 q4 -6.4 8 0"
            fill="none"
            stroke="#241812"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M55 22 q4 -6.4 8 0"
            fill="none"
            stroke="#241812"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        </g>
        <g className="kb-m kb-m-wow">
          <ellipse cx="46" cy="20" rx="3.68" ry="4" fill="#241812" />
          <circle cx="44.72" cy="18.48" r="1.6" fill="#fff" />
          <circle cx="47.52" cy="21.6" r="0.72" fill="#fff" opacity=".85" />
          <ellipse cx="59" cy="20" rx="3.68" ry="4" fill="#241812" />
          <circle cx="57.72" cy="18.48" r="1.6" fill="#fff" />
          <circle cx="60.52" cy="21.6" r="0.72" fill="#fff" opacity=".85" />
        </g>
        <g className="kb-m kb-m-special">
          <path
            transform="translate(46 21) scale(1.2)"
            d="M0 3 C-6 -1 -3 -6 0 -3 C3 -6 6 -1 0 3Z"
            fill="#f43f5e"
          />
          <circle cx="44.56" cy="18.36" r="0.84" fill="#fff" opacity=".8" />
          <path
            transform="translate(59 21) scale(1.2)"
            d="M0 3 C-6 -1 -3 -6 0 -3 C3 -6 6 -1 0 3Z"
            fill="#f43f5e"
          />
          <circle cx="57.56" cy="18.36" r="0.84" fill="#fff" opacity=".8" />
        </g>
        <g className="kb-m kb-m-wink">
          <ellipse cx="46" cy="20" rx="2.7600000000000002" ry="3" fill="#241812" />
          <circle cx="45.04" cy="18.86" r="1.2000000000000002" fill="#fff" />
          <circle cx="47.14" cy="21.2" r="0.54" fill="#fff" opacity=".85" />
          <path
            d="M55 22 q4 -6.4 8 0"
            fill="none"
            stroke="#241812"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M49 40 q4 3.2 8 0"
            fill="none"
            stroke="#8a2c40"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>
        <g className="kb-m kb-m-sad">
          <ellipse cx="46" cy="20.5" rx="2.7600000000000002" ry="3" fill="#241812" />
          <circle cx="45.04" cy="19.36" r="1.2000000000000002" fill="#fff" />
          <circle cx="47.14" cy="21.7" r="0.54" fill="#fff" opacity=".85" />
          <ellipse cx="59" cy="20.5" rx="2.7600000000000002" ry="3" fill="#241812" />
          <circle cx="58.04" cy="19.36" r="1.2000000000000002" fill="#fff" />
          <circle cx="60.14" cy="21.7" r="0.54" fill="#fff" opacity=".85" />
          <path d="M42 15 L49 12" stroke="#241812" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M56 12 L63 15" stroke="#241812" strokeWidth="1.8" strokeLinecap="round" />
          <path
            d="M44 25 q-2.6 4 0 5.4 q2.6 -1.4 0 -5.4z"
            fill="#7dd3fc"
            stroke="#0284c7"
            strokeWidth=".7"
          />
          <path
            d="M49 41.4 q4 -2.8 8 0"
            fill="none"
            stroke="#8a2c40"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>
        <g className="kb-m kb-m-sleepy">
          <path
            d="M42 21 q4 4.8 8 0"
            fill="none"
            stroke="#241812"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M55 21 q4 4.8 8 0"
            fill="none"
            stroke="#241812"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <text x="66" y="13" fontSize="10" fontWeight="800" fill="#6366f1">
            {"z"}
          </text>
          <text x="72" y="5" fontSize="7" fontWeight="800" fill="#6366f1">
            {"z"}
          </text>
          <ellipse cx="53.5" cy="40" rx="1.8" ry="1.6" fill="#8a2c40" />
        </g>
        <g className="kb-m kb-m-hype">
          <path
            d="M44 16.6 L49.5 20 L44 23.4"
            fill="none"
            stroke="#241812"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M61 16.6 L55.5 20 L61 23.4"
            fill="none"
            stroke="#241812"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <ellipse
            cx="53.5"
            cy="40.2"
            rx="4.6"
            ry="2.6"
            fill="#8a1c36"
            stroke="#5c1324"
            strokeWidth="1"
          />
        </g>
        <g className="kb-bottle">
          <g transform="rotate(-28 62 52)">
            <rect
              x="52"
              y="44"
              width="22"
              height="13"
              rx="4"
              fill="#fff"
              stroke="#9fb4c9"
              strokeWidth="1.4"
            />
            <rect x="55" y="45.5" width="10" height="2.2" rx="1" fill="#fff" opacity=".9" />
            <rect
              x="46"
              y="46"
              width="7"
              height="9"
              rx="3"
              fill="#fde047"
              stroke="#ca8a04"
              strokeWidth="1.3"
            />
            <rect x="56" y="49" width="13" height="5" rx="2" fill="#dbeafe" />
          </g>
          <ellipse
            cx="62"
            cy="56"
            rx="6"
            ry="5"
            fill="url(#gPig)"
            stroke="#c0566b"
            strokeWidth="1.7"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </g>
      </g>
    </>
  );
}

function PupArt() {
  return (
    <>
      <ellipse cx="44" cy="77.5" rx="28" ry="3" fill="#0f172a" opacity=".17" />
      <g className="kb-waddle">
        <ellipse
          cx="30"
          cy="57"
          rx="17"
          ry="14"
          fill="url(#gPupD)"
          stroke="#6e4a29"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path
          d="M18 49 q6 4 4 12M25 45 q6 5 4 14"
          fill="none"
          stroke="#6e4a29"
          strokeOpacity=".55"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <ellipse
          cx="46"
          cy="58"
          rx="22"
          ry="16"
          fill="url(#gPup)"
          stroke="#6e4a29"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <ellipse cx="40" cy="48" rx="12" ry="3.6" fill="#fff" opacity=".22" />
        <path
          d="M36 47 q6 4 4 14M44 45 q6 5 4 16M52 47 q5 4 3 12"
          fill="none"
          stroke="#7a5532"
          strokeOpacity=".6"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <g className="kb-part kb-leg kb-b">
          <ellipse
            cx="60"
            cy="72.5"
            rx="8"
            ry="5"
            fill="url(#gPupD)"
            stroke="#6e4a29"
            strokeWidth="1.7"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <path
            d="M56 72 v2M60 71.5 v3M64 72 v2"
            stroke="#4a3220"
            strokeWidth="1"
            strokeLinecap="round"
          />
        </g>
        <g className="kb-part kb-leg">
          <ellipse
            cx="44"
            cy="73"
            rx="8"
            ry="5"
            fill="url(#gPup)"
            stroke="#6e4a29"
            strokeWidth="1.7"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <path
            d="M40 72.5 v2M44 72 v3M48 72.5 v2"
            stroke="#4a3220"
            strokeWidth="1"
            strokeLinecap="round"
          />
        </g>
        <circle
          cx="56"
          cy="32"
          r="19"
          fill="url(#gPup)"
          stroke="#6e4a29"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <ellipse
          cx="50"
          cy="20"
          rx="9"
          ry="3.8"
          fill="#fff"
          opacity=".3"
          transform="rotate(-20 50 20)"
        />
        <path
          d="M49 17 q7-4 14 0M52 21 q5-2 9 0"
          fill="none"
          stroke="#7a5532"
          strokeOpacity=".7"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <g className="kb-part kb-ear" style={{ transformOrigin: "100% 0" }}>
          <path
            d="M42 20 C31 22 31 39 40 43 C49 37 49 24 42 20Z"
            fill="url(#gBlack)"
            stroke="#120d0c"
            strokeWidth="1.5"
          />
          <path
            d="M40 25 C36 28 36 34 39 37"
            fill="none"
            stroke="#fff"
            strokeOpacity=".18"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
        <path
          d="M70 18 C83 18 85 35 76 41 C67 37 65 24 70 18Z"
          fill="url(#gBlack)"
          stroke="#120d0c"
          strokeWidth="1.5"
        />
        <ellipse
          cx="64"
          cy="40"
          rx="13"
          ry="10"
          fill="url(#gBlack)"
          stroke="#120d0c"
          strokeWidth="1.5"
        />
        <ellipse cx="68.5" cy="36" rx="4.2" ry="3.1" fill="#0b0807" />
        <ellipse cx="67.4" cy="34.8" rx="1.5" ry=".9" fill="#fff" opacity=".7" />
        <circle cx="49" cy="38" r="4.2" fill="url(#gBlush)" />
        <g className="kb-m kb-m-normal">
          <g className="kb-blink">
            <ellipse cx="52" cy="31" rx="3.22" ry="3.5" fill="#241812" />
            <circle cx="50.88" cy="29.67" r="1.4000000000000001" fill="#fff" />
            <circle cx="53.33" cy="32.4" r="0.63" fill="#fff" opacity=".85" />
            <ellipse cx="66" cy="29" rx="3.22" ry="3.5" fill="#241812" />
            <circle cx="64.88" cy="27.67" r="1.4000000000000001" fill="#fff" />
            <circle cx="67.33" cy="30.4" r="0.63" fill="#fff" opacity=".85" />
          </g>
          <path
            d="M62 46 q3 2 6 0"
            fill="none"
            stroke="#e9dccb"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>
        <g className="kb-m kb-m-happy">
          <path
            d="M47.5 33 q4.5 -7.2 9 0"
            fill="none"
            stroke="#241812"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M61.5 31 q4.5 -7.2 9 0"
            fill="none"
            stroke="#241812"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M61 46 q4 4 9 0"
            fill="none"
            stroke="#e9dccb"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path d="M63 47 q3 7 6 0z" fill="#ff8fa6" />
        </g>
        <g className="kb-m kb-m-wow">
          <ellipse cx="52" cy="31" rx="4.324000000000001" ry="4.7" fill="#241812" />
          <circle cx="50.496" cy="29.214" r="1.8800000000000001" fill="#fff" />
          <circle cx="53.786" cy="32.88" r="0.846" fill="#fff" opacity=".85" />
          <ellipse cx="66" cy="29" rx="4.324000000000001" ry="4.7" fill="#241812" />
          <circle cx="64.496" cy="27.214" r="1.8800000000000001" fill="#fff" />
          <circle cx="67.786" cy="30.88" r="0.846" fill="#fff" opacity=".85" />
          <ellipse cx="65" cy="47.5" rx="2.6" ry="3" fill="#8a1c36" />
        </g>
        <g className="kb-m kb-m-special">
          <path
            d="M47 33 q5 3.5 10 0M61 31 q5 3.5 10 0"
            fill="none"
            stroke="#241812"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <text x="74" y="16" fontSize="11" fontWeight="800" fill="#6366f1">
            {"z"}
          </text>
          <text x="80" y="8" fontSize="8" fontWeight="800" fill="#6366f1">
            {"z"}
          </text>
        </g>
        <g className="kb-m kb-m-wink">
          <ellipse cx="52" cy="31" rx="3.22" ry="3.5" fill="#241812" />
          <circle cx="50.88" cy="29.67" r="1.4000000000000001" fill="#fff" />
          <circle cx="53.33" cy="32.4" r="0.63" fill="#fff" opacity=".85" />
          <path
            d="M61.5 31 q4.5 -7.2 9 0"
            fill="none"
            stroke="#241812"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M61 46 q4 4 9 0"
            fill="none"
            stroke="#e9dccb"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path d="M63 47 q3 7 6 0z" fill="#ff8fa6" />
        </g>
        <g className="kb-m kb-m-sad">
          <ellipse cx="52" cy="31.5" rx="3.22" ry="3.5" fill="#241812" />
          <circle cx="50.88" cy="30.17" r="1.4000000000000001" fill="#fff" />
          <circle cx="53.33" cy="32.9" r="0.63" fill="#fff" opacity=".85" />
          <ellipse cx="66" cy="29.5" rx="3.22" ry="3.5" fill="#241812" />
          <circle cx="64.88" cy="28.17" r="1.4000000000000001" fill="#fff" />
          <circle cx="67.33" cy="30.9" r="0.63" fill="#fff" opacity=".85" />
          <path d="M48 25 L55 22" stroke="#241812" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M63 20 L70 23" stroke="#241812" strokeWidth="1.8" strokeLinecap="round" />
          <path
            d="M50 36 q-2.6 4 0 5.4 q2.6 -1.4 0 -5.4z"
            fill="#7dd3fc"
            stroke="#0284c7"
            strokeWidth=".7"
          />
          <path
            d="M62 48 q3.5 -3 7 0"
            fill="none"
            stroke="#e9dccb"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>
        <g className="kb-m kb-m-sleepy">
          <path
            d="M47.5 32 q4.5 5.3999999999999995 9 0"
            fill="none"
            stroke="#241812"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M61.5 30 q4.5 5.3999999999999995 9 0"
            fill="none"
            stroke="#241812"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <text x="73" y="16" fontSize="10" fontWeight="800" fill="#6366f1">
            {"z"}
          </text>
          <text x="79" y="8" fontSize="7" fontWeight="800" fill="#6366f1">
            {"z"}
          </text>
          <ellipse cx="65" cy="47.5" rx="1.8" ry="2.2" fill="#8a1c36" />
        </g>
        <g className="kb-m kb-m-hype">
          <path
            d="M50 27.6 L55.5 31 L50 34.4"
            fill="none"
            stroke="#241812"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M68 25.6 L62.5 29 L68 32.4"
            fill="none"
            stroke="#241812"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <ellipse
            cx="65"
            cy="47.5"
            rx="4"
            ry="4.2"
            fill="#8a1c36"
            stroke="#5c1324"
            strokeWidth="1"
          />
          <path d="M62 49.6 q3 -2.6 6 0 q-3 3.4 -6 0z" fill="#ff8fa6" />
        </g>
      </g>
    </>
  );
}

function MochiArt() {
  return (
    <>
      <ellipse cx="45" cy="77.5" rx="30" ry="3" fill="#0f172a" opacity=".17" />
      <g className="kb-part kb-leg kb-b">
        <ellipse
          cx="35"
          cy="75"
          rx="8.5"
          ry="3.8"
          fill="url(#gMochi)"
          stroke="#2b2230"
          strokeWidth="1.8"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </g>
      <g className="kb-part kb-leg">
        <ellipse
          cx="56"
          cy="75"
          rx="8.5"
          ry="3.8"
          fill="url(#gMochi)"
          stroke="#2b2230"
          strokeWidth="1.8"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </g>
      <g className="kb-waddle">
        <path
          d="M45 11 C73 9 83 29 81 47 C79 65 63 73 45 73 C27 73 11 65 9 47 C7 29 17 13 45 11Z"
          fill="url(#gMochi)"
          stroke="#2b2230"
          strokeWidth="1.8"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <ellipse
          cx="32"
          cy="27"
          rx="12"
          ry="4.6"
          fill="#fff"
          opacity=".8"
          transform="rotate(-24 32 27)"
        />
        <g className="kb-part kb-ear">
          <circle
            cx="24"
            cy="14"
            r="8.6"
            fill="url(#gMochi)"
            stroke="#2b2230"
            strokeWidth="1.8"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <g transform="translate(18.56 11.28) scale(0.34)" fill="#1b1620">
            <path d="M0 2.4 L17 0 L17 3.3 L0 5.8Z" />
            <path d="M2.6 6.8 L17 4.8 L17 8 L2.6 9.9Z" />
            <path d="M5.2 11 L17 9.3 L17 12.6 L5.2 14.6Z" />
            <path d="M19.5 0.6 L26.4 0 L26.4 16 L22.6 16 L22.6 4.6 L19.5 5.2Z" />
          </g>
        </g>
        <path
          d="M55 13 C72 9 86 24 82 42 C72 44 60 32 55 13Z"
          fill="url(#gRed)"
          stroke="#2b2230"
          strokeWidth="1.8"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <circle
          cx="79"
          cy="27"
          r="9"
          fill="url(#gRed)"
          stroke="#2b2230"
          strokeWidth="1.8"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <g transform="translate(73.24 24.12) scale(0.36)" fill="#1b1620">
          <path d="M0 2.4 L17 0 L17 3.3 L0 5.8Z" />
          <path d="M2.6 6.8 L17 4.8 L17 8 L2.6 9.9Z" />
          <path d="M5.2 11 L17 9.3 L17 12.6 L5.2 14.6Z" />
          <path d="M19.5 0.6 L26.4 0 L26.4 16 L22.6 16 L22.6 4.6 L19.5 5.2Z" />
        </g>
        <path
          d="M60 17 q7 -4 14 0"
          stroke="#fff"
          strokeOpacity=".45"
          strokeWidth="2"
          fill="none"
          strokeLinecap="round"
        />
        <ellipse cx="21" cy="52" rx="6.4" ry="4.2" fill="#f9a8c9" opacity=".95" />
        <ellipse cx="69" cy="52" rx="6.4" ry="4.2" fill="#f9a8c9" opacity=".95" />
        <path
          d="M76 62 C84 60 90 66 88 76 L66 76 C64 68 68 63 76 62Z"
          fill="#1c1822"
          stroke="#2b2230"
          strokeWidth="1.8"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path
          d="M70 68 q6 -3 14 0"
          stroke="#ef4444"
          strokeWidth="2"
          fill="none"
          strokeLinecap="round"
        />
        <g className="kb-m kb-m-normal">
          <g className="kb-blink">
            <ellipse cx="33" cy="45" rx="3.128" ry="3.4" fill="#241812" />
            <circle cx="31.912" cy="43.708" r="1.36" fill="#fff" />
            <circle cx="34.292" cy="46.36" r="0.612" fill="#fff" opacity=".85" />
            <ellipse cx="57" cy="45" rx="3.128" ry="3.4" fill="#241812" />
            <circle cx="55.912" cy="43.708" r="1.36" fill="#fff" />
            <circle cx="58.292" cy="46.36" r="0.612" fill="#fff" opacity=".85" />
          </g>
          <path
            d="M40 55 q5 4 10 0"
            fill="none"
            stroke="#2b2230"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </g>
        <g className="kb-m kb-m-happy">
          <path
            d="M28.5 47 q4.5 -7.2 9 0"
            fill="none"
            stroke="#241812"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M52.5 47 q4.5 -7.2 9 0"
            fill="none"
            stroke="#241812"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path d="M38 54 q7 8 14 0z" fill="#8a1c36" stroke="#2b2230" strokeWidth="1.4" />
        </g>
        <g className="kb-m kb-m-wow">
          <ellipse cx="33" cy="45" rx="4.232" ry="4.6" fill="#241812" />
          <circle cx="31.528" cy="43.252" r="1.8399999999999999" fill="#fff" />
          <circle cx="34.748" cy="46.84" r="0.828" fill="#fff" opacity=".85" />
          <ellipse cx="57" cy="45" rx="4.232" ry="4.6" fill="#241812" />
          <circle cx="55.528" cy="43.252" r="1.8399999999999999" fill="#fff" />
          <circle cx="58.748" cy="46.84" r="0.828" fill="#fff" opacity=".85" />
          <ellipse
            cx="45"
            cy="57"
            rx="3.6"
            ry="4.4"
            fill="#8a1c36"
            stroke="#2b2230"
            strokeWidth="1.4"
          />
        </g>
        <g className="kb-m kb-m-special">
          <path
            transform="translate(33 46) scale(1.5)"
            d="M0 3 C-6 -1 -3 -6 0 -3 C3 -6 6 -1 0 3Z"
            fill="#f43f5e"
          />
          <circle cx="31.2" cy="42.7" r="1.0499999999999998" fill="#fff" opacity=".8" />
          <path
            transform="translate(57 46) scale(1.5)"
            d="M0 3 C-6 -1 -3 -6 0 -3 C3 -6 6 -1 0 3Z"
            fill="#f43f5e"
          />
          <circle cx="55.2" cy="42.7" r="1.0499999999999998" fill="#fff" opacity=".8" />
          <path d="M38 54 q7 8 14 0z" fill="#8a1c36" stroke="#2b2230" strokeWidth="1.4" />
        </g>
        <g className="kb-m kb-m-wink">
          <ellipse cx="33" cy="45" rx="3.128" ry="3.4" fill="#241812" />
          <circle cx="31.912" cy="43.708" r="1.36" fill="#fff" />
          <circle cx="34.292" cy="46.36" r="0.612" fill="#fff" opacity=".85" />
          <path
            d="M52.5 47 q4.5 -7.2 9 0"
            fill="none"
            stroke="#241812"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path d="M38 54 q7 8 14 0z" fill="#8a1c36" stroke="#2b2230" strokeWidth="1.4" />
        </g>
        <g className="kb-m kb-m-sad">
          <ellipse cx="33" cy="46" rx="3.128" ry="3.4" fill="#241812" />
          <circle cx="31.912" cy="44.708" r="1.36" fill="#fff" />
          <circle cx="34.292" cy="47.36" r="0.612" fill="#fff" opacity=".85" />
          <ellipse cx="57" cy="46" rx="3.128" ry="3.4" fill="#241812" />
          <circle cx="55.912" cy="44.708" r="1.36" fill="#fff" />
          <circle cx="58.292" cy="47.36" r="0.612" fill="#fff" opacity=".85" />
          <path d="M29 40 L36 37" stroke="#241812" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M54 37 L61 40" stroke="#241812" strokeWidth="1.8" strokeLinecap="round" />
          <path
            d="M29 51 q-2.6 4 0 5.4 q2.6 -1.4 0 -5.4z"
            fill="#7dd3fc"
            stroke="#0284c7"
            strokeWidth=".7"
          />
          <path
            d="M40 58 q5 -4 10 0"
            fill="none"
            stroke="#2b2230"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </g>
        <g className="kb-m kb-m-sleepy">
          <path
            d="M28.5 46 q4.5 5.3999999999999995 9 0"
            fill="none"
            stroke="#241812"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M52.5 46 q4.5 5.3999999999999995 9 0"
            fill="none"
            stroke="#241812"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <text x="66" y="34" fontSize="10" fontWeight="800" fill="#6366f1">
            {"z"}
          </text>
          <text x="72" y="26" fontSize="7" fontWeight="800" fill="#6366f1">
            {"z"}
          </text>
          <ellipse cx="45" cy="56" rx="2.2" ry="2.6" fill="#8a1c36" />
        </g>
        <g className="kb-m kb-m-hype">
          <path
            d="M26 31 v4M29.4 30.4 v4.4M32.8 31 v4"
            stroke="#2b2230"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            d="M51 31 v4M54.4 30.4 v4.4M57.8 31 v4"
            stroke="#2b2230"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            d="M24 47 L38 52 M66 47 L52 52"
            stroke="#2b2230"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M26 54 L38 52 M64 54 L52 52"
            stroke="#2b2230"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M42 48 L45 53 L48 48"
            fill="none"
            stroke="#2b2230"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M26 58 Q45 52 64 58 L61 67 Q45 72 29 67Z"
            fill="#fff"
            stroke="#2b2230"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M26 58 Q45 52 64 58 L63.4 60.6 Q45 55.4 26.6 60.6Z" fill="#2b2230" />
          <path
            d="M32 61 L33.6 68 M38 62 L39 70 M45 62.4 V71 M52 62 L51 70 M58 61 L56.4 68"
            stroke="#2b2230"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            d="M20 40 l-7 -3M19 46 l-8 0M70 40 l7 -3M71 46 l8 0"
            stroke="#ef4444"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>
        <g className="kb-part kb-stick">
          <circle cx="13" cy="50" r="13" fill="#fca5a5" opacity=".3" />
          <rect
            x="9.6"
            y="58"
            width="7"
            height="17"
            rx="3"
            fill="#dc2626"
            stroke="#2b2230"
            strokeWidth="1.8"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <circle
            cx="13"
            cy="50"
            r="8.8"
            fill="url(#gRed)"
            stroke="#2b2230"
            strokeWidth="1.8"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <g transform="translate(8.2 47.6) scale(0.3)" fill="#fff">
            <path d="M0 2.4 L17 0 L17 3.3 L0 5.8Z" />
            <path d="M2.6 6.8 L17 4.8 L17 8 L2.6 9.9Z" />
            <path d="M5.2 11 L17 9.3 L17 12.6 L5.2 14.6Z" />
            <path d="M19.5 0.6 L26.4 0 L26.4 16 L22.6 16 L22.6 4.6 L19.5 5.2Z" />
          </g>
          <ellipse
            cx="19"
            cy="63"
            rx="7.4"
            ry="5.4"
            fill="url(#gMochi)"
            stroke="#2b2230"
            strokeWidth="1.8"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </g>
      </g>
    </>
  );
}

export const BOT_ART = {
  dog: DogArt,
  pig: PigArt,
  pup: PupArt,
  mochi: MochiArt,
} as const;
