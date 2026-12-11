import React, { useEffect, useId, useRef, useState } from 'react';
import type {
  VectorCharacterSpec,
  VectorElementSpec,
  VectorSceneSpec,
} from '../utils/vectorIllustration.ts';

interface VectorIllustrationRendererProps {
  scene: VectorSceneSpec;
  className?: string;
  onSvgMarkupReady?: (svgMarkup: string) => void;
}

function parseFraction(detail?: string): { num: number; den: number } {
  if (detail) {
    const match = detail.match(/(\d+)\s*\/\s*(\d+)/);
    if (match) {
      const num = Math.max(1, Math.min(12, Number(match[1])));
      const den = Math.max(2, Math.min(12, Number(match[2])));
      return { num: Math.min(num, den), den };
    }
  }
  return { num: 3, den: 4 };
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function createPieWedgePath(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
): string {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

function renderCharacter(ch: VectorCharacterSpec, idx: number, isDarkBg: boolean) {
  const cx = (ch.x / 100) * 800;
  const cy = (ch.y / 100) * 450;
  const isKiki = ch.role === 'kiki';
  const shirtColor = isKiki ? '#ef4444' : '#0284c7';
  const accentCloth = isKiki ? '#fef2f2' : '#e0f2fe';
  const hairColor = isKiki ? '#312e81' : '#1e293b';
  const skinColor = '#fde68a';

  // Arm angle by pose
  const armRightTransform =
    ch.pose === 'pointing'
      ? 'rotate(-42 14 -6)'
      : ch.pose === 'celebrating'
        ? 'rotate(-125 14 -6)'
        : ch.pose === 'exploring'
          ? 'rotate(-20 14 -6)'
          : 'rotate(10 14 -6)';

  const armLeftTransform =
    ch.pose === 'celebrating'
      ? 'rotate(125 -14 -6)'
      : ch.pose === 'observing'
        ? 'rotate(45 -14 -6)'
        : 'rotate(-10 -14 -6)';

  return (
    <g key={`char-${idx}-${ch.role}`} transform={`translate(${cx}, ${cy})`}>
      {/* Ground shadow */}
      <ellipse cx="0" cy="48" rx="28" ry="8" fill="rgba(15, 23, 42, 0.16)" />

      {/* Legs & Shoes */}
      <rect x="-12" y="22" width="9" height="22" rx="4" fill="#334155" />
      <rect x="3" y="22" width="9" height="22" rx="4" fill="#334155" />
      <ellipse cx="-8" cy="45" rx="8" ry="4.5" fill="#0f172a" />
      <ellipse cx="8" cy="45" rx="8" ry="4.5" fill="#0f172a" />

      {/* Torso (SD Uniform / Vest) */}
      <rect
        x="-18"
        y="-14"
        width="36"
        height="40"
        rx="12"
        fill={shirtColor}
        stroke="#0f172a"
        strokeWidth="2"
      />
      <path d="M -8 -14 L 0 0 L 8 -14 Z" fill={accentCloth} />

      {/* Arms */}
      <g transform={armLeftTransform}>
        <rect
          x="-24"
          y="-10"
          width="10"
          height="24"
          rx="5"
          fill={shirtColor}
          stroke="#0f172a"
          strokeWidth="1.8"
        />
        <circle cx="-19" cy="14" r="5" fill={skinColor} stroke="#0f172a" strokeWidth="1.5" />
      </g>
      <g transform={armRightTransform}>
        <rect
          x="14"
          y="-10"
          width="10"
          height="24"
          rx="5"
          fill={shirtColor}
          stroke="#0f172a"
          strokeWidth="1.8"
        />
        <circle cx="19" cy="14" r="5" fill={skinColor} stroke="#0f172a" strokeWidth="1.5" />
      </g>

      {/* Head */}
      <circle
        cx="0"
        cy="-34"
        r="21"
        fill={skinColor}
        stroke="#0f172a"
        strokeWidth="2"
      />

      {/* Hair & Accessories */}
      {isKiki ? (
        <>
          <path
            d="M -22 -34 C -24 -56, 24 -56, 22 -34 C 15 -44, -15 -44, -22 -34 Z"
            fill={hairColor}
          />
          <circle cx="-18" cy="-48" r="6" fill="#f43f5e" stroke="#0f172a" strokeWidth="1.5" />
          <circle cx="18" cy="-48" r="6" fill="#f43f5e" stroke="#0f172a" strokeWidth="1.5" />
        </>
      ) : (
        <>
          <path
            d="M -21 -38 C -20 -58, 20 -58, 21 -38 L 12 -46 L 2 -43 L -8 -47 Z"
            fill={hairColor}
          />
          <path d="M -16 -46 L 16 -46 L 12 -54 L -12 -54 Z" fill="#f59e0b" />
        </>
      )}

      {/* Eyes, Cheeks & Smile */}
      <circle cx="-7" cy="-34" r="2.6" fill="#0f172a" />
      <circle cx="7" cy="-34" r="2.6" fill="#0f172a" />
      <circle cx="-6.2" cy="-34.8" r="0.9" fill="#ffffff" />
      <circle cx="7.8" cy="-34.8" r="0.9" fill="#ffffff" />
      <ellipse cx="-11" cy="-29" rx="3.2" ry="1.8" fill="#fb7185" opacity="0.6" />
      <ellipse cx="11" cy="-29" rx="3.2" ry="1.8" fill="#fb7185" opacity="0.6" />
      <path
        d="M -6 -26 Q 0 -20 6 -26"
        fill="none"
        stroke="#0f172a"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Nameplate */}
      <rect
        x="-24"
        y="53"
        width="48"
        height="18"
        rx="6"
        fill={isDarkBg ? '#1e293b' : '#ffffff'}
        stroke={shirtColor}
        strokeWidth="1.5"
      />
      <text
        x="0"
        y="65"
        textAnchor="middle"
        fontSize="10"
        fontWeight="700"
        fill={isDarkBg ? '#f8fafc' : '#0f172a'}
      >
        {ch.name}
      </text>

      {/* Speech Bubble */}
      {ch.speechBubble && (() => {
        const cleanBubble = ch.speechBubble.trim();
        const words = cleanBubble.split(/\s+/);
        let line1 = '';
        let line2 = '';
        for (const w of words) {
          if ((line1 + ' ' + w).trim().length <= 20) {
            line1 = (line1 + ' ' + w).trim();
          } else if ((line2 + ' ' + w).trim().length <= 20) {
            line2 = (line2 + ' ' + w).trim();
          } else {
            break;
          }
        }
        if (!line1) line1 = cleanBubble.slice(0, 20);
        const longest = Math.max(line1.length, line2.length);
        const bubbleW = Math.max(120, Math.min(168, Math.round(longest * 6.4 + 26)));
        const bubbleH = line2 ? 40 : 28;
        const rawOffsetX = cx > 400 ? -85 : 75;
        const bubbleAbsX = Math.max(
          bubbleW / 2 + 8,
          Math.min(800 - bubbleW / 2 - 8, cx + rawOffsetX),
        );
        const relX = bubbleAbsX - cx;
        return (
          <g transform={`translate(${relX}, -78)`}>
            <rect
              x={-bubbleW / 2}
              y={-bubbleH / 2 - 4}
              width={bubbleW}
              height={bubbleH}
              rx="10"
              fill="#ffffff"
              stroke="#0f172a"
              strokeWidth="1.6"
            />
            <polygon
              points={
                relX < 0
                  ? `${bubbleW / 2 - 28},${bubbleH / 2 - 4} ${bubbleW / 2 - 14},${bubbleH / 2 - 4} ${bubbleW / 2 - 6},${bubbleH / 2 + 6}`
                  : `${-bubbleW / 2 + 14},${bubbleH / 2 - 4} ${-bubbleW / 2 + 28},${bubbleH / 2 - 4} ${-bubbleW / 2 + 6},${bubbleH / 2 + 6}`
              }
              fill="#ffffff"
              stroke="#0f172a"
              strokeWidth="1.5"
            />
            <text
              x="0"
              y={line2 ? -6 : 0}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="#0f172a"
            >
              {line1}
            </text>
            {line2 && (
              <text
                x="0"
                y="7"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#0f172a"
              >
                {line2}
              </text>
            )}
          </g>
        );
      })()}
    </g>
  );
}

function renderElementArtwork(el: VectorElementSpec) {
  const color = el.color || '#4f46e5';

  switch (el.kind) {
    case 'sun':
      return (
        <g>
          <circle cx="0" cy="0" r="42" fill="#fef08a" opacity="0.45" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <line
              key={deg}
              x1="0"
              y1="-32"
              x2="0"
              y2="-46"
              stroke="#f59e0b"
              strokeWidth="4"
              strokeLinecap="round"
              transform={`rotate(${deg})`}
            />
          ))}
          <circle cx="0" cy="0" r="26" fill={color} stroke="#d97706" strokeWidth="2.5" />
          <circle cx="-8" cy="-4" r="2.5" fill="#78350f" />
          <circle cx="8" cy="-4" r="2.5" fill="#78350f" />
          <path d="M -6 5 Q 0 11 6 5" fill="none" stroke="#78350f" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );

    case 'cloud':
      return (
        <g>
          <path
            d="M -36 12 C -48 12, -52 -4, -38 -10 C -36 -28, -10 -34, 2 -20 C 12 -32, 38 -24, 38 -6 C 52 -2, 48 14, 34 14 Z"
            fill="#ffffff"
            stroke="#94a3b8"
            strokeWidth="2.2"
          />
          <path
            d="M -28 8 L 28 8"
            stroke="#e2e8f0"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      );

    case 'rain':
      return (
        <g>
          <path
            d="M -32 -4 C -42 -4, -44 -18, -32 -22 C -30 -36, -8 -40, 2 -28 C 12 -38, 34 -32, 34 -16 C 44 -12, 40 0, 28 0 Z"
            fill="#cbd5e1"
            stroke="#64748b"
            strokeWidth="2"
          />
          {[-20, -6, 8, 22].map((dx, i) => (
            <path
              key={dx}
              d={`M ${dx} 10 L ${dx - 6} 26`}
              stroke={color}
              strokeWidth="3.5"
              strokeLinecap="round"
              transform={i % 2 === 1 ? 'translate(0, 8)' : undefined}
            />
          ))}
        </g>
      );

    case 'mountain':
      return (
        <g>
          <polygon points="-58,36 -10,-36 38,36" fill={color} stroke="#0f172a" strokeWidth="2" />
          <polygon points="-2,36 32,-22 66,36" fill="#15803d" stroke="#0f172a" strokeWidth="2" />
          <polygon points="-10,-36 -25,-14 -12,-18 -2,-12 6,-14" fill="#f8fafc" />
        </g>
      );

    case 'tree':
      return (
        <g>
          <rect x="-8" y="4" width="16" height="36" rx="4" fill="#92400e" stroke="#451a03" strokeWidth="2" />
          <circle cx="0" cy="-16" r="28" fill={color} stroke="#14532d" strokeWidth="2" />
          <circle cx="-18" cy="-4" r="20" fill="#22c55e" stroke="#14532d" strokeWidth="1.8" />
          <circle cx="18" cy="-4" r="20" fill="#22c55e" stroke="#14532d" strokeWidth="1.8" />
          <circle cx="-8" cy="-20" r="4" fill="#f97316" />
          <circle cx="12" cy="-10" r="4" fill="#f97316" />
        </g>
      );

    case 'flower':
      return (
        <g>
          <path d="M 0 0 Q 4 18 0 34" fill="none" stroke="#16a34a" strokeWidth="4" strokeLinecap="round" />
          <ellipse cx="-10" cy="18" rx="9" ry="4" fill="#22c55e" transform="rotate(-25 -10 18)" />
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <ellipse
              key={deg}
              cx="0"
              cy="-14"
              rx="7"
              ry="11"
              fill={color}
              stroke="#0f172a"
              strokeWidth="1.3"
              transform={`rotate(${deg})`}
            />
          ))}
          <circle cx="0" cy="0" r="8" fill="#facc15" stroke="#0f172a" strokeWidth="1.5" />
        </g>
      );

    case 'rabbit':
      return (
        <g>
          <ellipse cx="-10" cy="-34" rx="6" ry="18" fill="#ffffff" stroke="#0f172a" strokeWidth="2" transform="rotate(-8 -10 -34)" />
          <ellipse cx="10" cy="-34" rx="6" ry="18" fill="#ffffff" stroke="#0f172a" strokeWidth="2" transform="rotate(8 10 -34)" />
          <ellipse cx="-10" cy="-34" rx="3" ry="11" fill="#fda4af" transform="rotate(-8 -10 -34)" />
          <ellipse cx="10" cy="-34" rx="3" ry="11" fill="#fda4af" transform="rotate(8 10 -34)" />
          <ellipse cx="0" cy="12" rx="22" ry="18" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
          <circle cx="22" cy="18" r="7" fill="#ffffff" stroke="#0f172a" strokeWidth="1.6" />
          <circle cx="0" cy="-10" r="17" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
          <circle cx="-6" cy="-12" r="2.3" fill="#0f172a" />
          <circle cx="6" cy="-12" r="2.3" fill="#0f172a" />
          <polygon points="-3,-6 3,-6 0,-2" fill="#f43f5e" />
        </g>
      );

    case 'bird':
      return (
        <g>
          <ellipse cx="0" cy="0" rx="22" ry="14" fill={color} stroke="#0f172a" strokeWidth="2" />
          <path d="M -6 -6 Q -18 -26 -2 -16 Z" fill="#fef08a" stroke="#0f172a" strokeWidth="1.6" />
          <polygon points="20,-4 32,0 20,5" fill="#f59e0b" stroke="#0f172a" strokeWidth="1.5" />
          <circle cx="10" cy="-4" r="2.5" fill="#0f172a" />
          <polygon points="-20,0 -34,-8 -30,6" fill={color} stroke="#0f172a" strokeWidth="1.6" />
        </g>
      );

    case 'fish':
      return (
        <g>
          <polygon points="-22,0 -38,-14 -38,14" fill="#fb923c" stroke="#0f172a" strokeWidth="1.8" />
          <ellipse cx="0" cy="0" rx="24" ry="15" fill={color} stroke="#0f172a" strokeWidth="2" />
          <circle cx="11" cy="-4" r="3" fill="#ffffff" />
          <circle cx="12" cy="-4" r="1.5" fill="#0f172a" />
          <circle cx="32" cy="-10" r="3" fill="#bae6fd" />
          <circle cx="38" cy="-20" r="4" fill="#bae6fd" />
        </g>
      );

    case 'planet':
      return (
        <g>
          <circle cx="0" cy="0" r="26" fill={color} stroke="#f8fafc" strokeWidth="2" />
          {el.detail === 'earth' && (
            <>
              <path d="M -14 -8 Q -4 -18 6 -6 Q 12 4 0 12 Q -14 10 -14 -8 Z" fill="#22c55e" />
              <path d="M 8 4 Q 18 0 20 12 Q 10 20 4 14 Z" fill="#22c55e" />
            </>
          )}
          {el.detail === 'ringed' && (
            <ellipse
              cx="0"
              cy="2"
              rx="42"
              ry="11"
              fill="none"
              stroke="#fde68a"
              strokeWidth="6"
              transform="rotate(-16)"
            />
          )}
          <circle cx="-8" cy="-8" r="6" fill="#ffffff" opacity="0.22" />
        </g>
      );

    case 'orbit':
      return (
        <g>
          <ellipse cx="0" cy="0" rx="140" ry="62" fill="none" stroke={color} strokeWidth="2" strokeDasharray="6 6" opacity="0.7" />
          <ellipse cx="0" cy="0" rx="210" ry="96" fill="none" stroke={color} strokeWidth="2" strokeDasharray="6 6" opacity="0.55" />
          <ellipse cx="0" cy="0" rx="280" ry="130" fill="none" stroke={color} strokeWidth="2" strokeDasharray="6 6" opacity="0.4" />
        </g>
      );

    case 'rocket':
      return (
        <g>
          <polygon points="-8,24 0,44 8,24" fill="#f97316" />
          <polygon points="-14,12 -24,26 -10,24" fill="#ef4444" stroke="#0f172a" strokeWidth="1.5" />
          <polygon points="14,12 24,26 10,24" fill="#ef4444" stroke="#0f172a" strokeWidth="1.5" />
          <path d="M -14 22 L -14 -8 C -14 -28, 0 -38, 0 -38 C 0 -38, 14 -28, 14 -8 L 14 22 Z" fill="#f8fafc" stroke="#0f172a" strokeWidth="2" />
          <circle cx="0" cy="-6" r="7" fill="#38bdf8" stroke="#0f172a" strokeWidth="2" />
        </g>
      );

    case 'fraction_pie': {
      const { num, den } = parseFraction(el.detail || el.label);
      const radius = 38;
      const step = 360 / den;
      return (
        <g>
          <circle cx="0" cy="0" r={radius} fill="#f8fafc" stroke="#0f172a" strokeWidth="2.4" />
          {Array.from({ length: den }).map((_, i) => (
            <path
              key={i}
              d={createPieWedgePath(0, 0, radius, i * step, (i + 1) * step)}
              fill={i < num ? color : '#f1f5f9'}
              stroke="#0f172a"
              strokeWidth="2"
            />
          ))}
          <rect x="-24" y="-12" width="48" height="22" rx="7" fill="#ffffff" stroke="#0f172a" strokeWidth="1.5" />
          <text x="0" y="3" textAnchor="middle" fontSize="13" fontWeight="800" fill="#0f172a">
            {num}/{den}
          </text>
        </g>
      );
    }

    case 'fraction_bar': {
      const { num, den } = parseFraction(el.detail || el.label);
      const totalW = 144;
      const cellW = totalW / den;
      const startX = -totalW / 2;
      return (
        <g>
          <rect x={startX - 4} y="-18" width={totalW + 8} height="36" rx="8" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
          {Array.from({ length: den }).map((_, i) => (
            <rect
              key={i}
              x={startX + i * cellW + 1}
              y="-13"
              width={cellW - 2}
              height="26"
              rx="4"
              fill={i < num ? color : '#e2e8f0'}
              stroke="#0f172a"
              strokeWidth="1.2"
            />
          ))}
        </g>
      );
    }

    case 'beaker':
      return (
        <g>
          <path
            d="M -14 -30 L 14 -30 L 14 -10 L 28 28 C 30 34, 24 38, 18 38 L -18 38 C -24 38, -30 34, -28 28 L -14 -10 Z"
            fill="#e0f2fe"
            stroke="#0f172a"
            strokeWidth="2.2"
          />
          <path
            d="M -17 6 L 17 6 L 26 28 C 28 33, 23 36, 17 36 L -17 36 C -23 36, -28 33, -26 28 Z"
            fill={color}
            opacity="0.82"
          />
          <circle cx="-6" cy="20" r="3" fill="#ffffff" />
          <circle cx="7" cy="14" r="4" fill="#ffffff" />
        </g>
      );

    case 'magnifying_glass':
      return (
        <g>
          <line x1="16" y1="16" x2="36" y2="36" stroke="#78350f" strokeWidth="8" strokeLinecap="round" />
          <circle cx="-4" cy="-4" r="24" fill="#bae6fd" fillOpacity="0.55" stroke={color} strokeWidth="6" />
          <path d="M -16 -12 Q -10 -20 -2 -18" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
        </g>
      );

    case 'book':
      return (
        <g>
          <path d="M -36 -18 L -2 -12 L -2 24 L -36 18 Z" fill="#fefce8" stroke="#0f172a" strokeWidth="2" />
          <path d="M 36 -18 L 2 -12 L 2 24 L 36 18 Z" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
          <line x1="-28" y1="-6" x2="-10" y2="-3" stroke={color} strokeWidth="2.5" />
          <line x1="-28" y1="3" x2="-10" y2="6" stroke="#94a3b8" strokeWidth="2.5" />
          <line x1="10" y1="-3" x2="28" y2="-6" stroke={color} strokeWidth="2.5" />
          <line x1="10" y1="6" x2="28" y2="3" stroke="#94a3b8" strokeWidth="2.5" />
        </g>
      );

    case 'heart':
      return (
        <g>
          <path
            d="M 0 28 C -34 6, -34 -24, -14 -24 C -4 -24, 0 -14, 0 -14 C 0 -14, 4 -24, 14 -24 C 34 -24, 34 6, 0 28 Z"
            fill={color}
            stroke="#0f172a"
            strokeWidth="2.2"
          />
          <path d="M -16 -12 Q -12 -18 -6 -16" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
        </g>
      );

    case 'leaf':
      return (
        <g>
          <path
            d="M -28 16 C -24 -18, 12 -28, 30 -18 C 24 16, -6 28, -28 16 Z"
            fill={color}
            stroke="#14532d"
            strokeWidth="2.2"
          />
          <path d="M -28 16 Q 2 0 24 -14" fill="none" stroke="#dcfce7" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      );

    case 'arrow_cycle':
      return (
        <g>
          <path
            d="M -24 -8 A 26 26 0 1 1 20 18"
            fill="none"
            stroke={color}
            strokeWidth="6"
            strokeLinecap="round"
          />
          <polygon points="16,8 28,20 10,24" fill={color} />
        </g>
      );

    case 'water_wave':
      return (
        <g>
          <path
            d="M -110 0 Q -80 -18 -50 0 T 10 0 T 70 0 T 110 0 L 110 36 L -110 36 Z"
            fill={color}
            stroke="#0369a1"
            strokeWidth="2"
          />
          <path d="M -85 12 Q -65 4 -45 12" fill="none" stroke="#bae6fd" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M 10 12 Q 30 4 50 12" fill="none" stroke="#bae6fd" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      );

    case 'arrow_flow':
      return (
        <g>
          <rect x="-26" y="-6" width="32" height="12" rx="4" fill={color} />
          <polygon points="4,-14 28,0 4,14" fill={color} />
        </g>
      );

    case 'school_board': {
      const boardText = (el.label || 'Konsep Inti').slice(0, 28);
      return (
        <g>
          <rect x="-138" y="-56" width="276" height="112" rx="12" fill="#92400e" stroke="#451a03" strokeWidth="2.5" />
          <rect x="-128" y="-46" width="256" height="92" rx="8" fill="#065f46" />
          <text
            x="0"
            y="-10"
            textAnchor="middle"
            fontSize={boardText.length > 21 ? 12.5 : 14.5}
            fontWeight="800"
            fill="#fef08a"
          >
            {boardText}
          </text>
          <line x1="-74" y1="9" x2="74" y2="9" stroke="#a7f3d0" strokeWidth="2.5" strokeDasharray="5 5" />
          <text x="0" y="29" textAnchor="middle" fontSize="11.5" fontWeight="600" fill="#ecfdf5">
            Ayo Amati &amp; Simulasikan!
          </text>
        </g>
      );
    }

    case 'concept_node':
    default:
      return (
        <g>
          <rect x="-48" y="-22" width="96" height="44" rx="14" fill={color} stroke="#0f172a" strokeWidth="2" />
          <circle cx="-30" cy="0" r="8" fill="#fef08a" />
          <text x="8" y="4" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#ffffff">
            {(el.label || 'Konsep').slice(0, 11)}
          </text>
        </g>
      );
  }
}

export default function VectorIllustrationRenderer({
  scene,
  className = '',
  onSvgMarkupReady,
}: VectorIllustrationRendererProps) {
  const gradId = useId().replace(/:/g, '');
  const svgRef = useRef<SVGSVGElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onSvgMarkupReadyRef = useRef(onSvgMarkupReady);
  onSvgMarkupReadyRef.current = onSvgMarkupReady;
  const [renderMode, setRenderMode] = useState<'svg' | 'canvas'>('svg');
  const isDarkBg = scene.theme === 'solar_system';

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const serializer = new XMLSerializer();
    const markup = serializer.serializeToString(svgEl);
    onSvgMarkupReadyRef.current?.(markup);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }, [scene, renderMode]);

  const handleDownloadPng = () => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const markup = new XMLSerializer().serializeToString(svgEl);
    const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = 1600;
      exportCanvas.height = 900;
      const ctx = exportCanvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, 1600, 900);
        const pngUrl = exportCanvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = pngUrl;
        link.download = `${scene.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'ilustrasi-eduzone'}.png`;
        link.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div className={`rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs">
        <span className="font-semibold text-slate-700 flex items-center gap-1.5">
          <i className="fa-solid fa-vector-square text-indigo-600" aria-hidden="true"></i>
          AI Vector Illustration Engine ({renderMode === 'svg' ? 'SVG Vektor' : 'HTML Canvas'})
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRenderMode(renderMode === 'svg' ? 'canvas' : 'svg')}
            className="px-2.5 py-1 rounded-md bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold cursor-pointer transition-colors"
          >
            {renderMode === 'svg' ? 'Tampilan HTML Canvas' : 'Tampilan SVG Vektor'}
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer transition-colors"
          >
            Unduh PNG
          </button>
        </div>
      </div>

      <div className="relative w-full bg-slate-100">
        <svg
          ref={svgRef}
          viewBox="0 0 800 450"
          xmlns="http://www.w3.org/2000/svg"
          className={`w-full h-auto block ${renderMode === 'canvas' ? 'hidden' : ''}`}
          role="img"
          aria-label={scene.title}
        >
          <defs>
            <linearGradient id={`sky-${gradId}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={scene.palette.skyTop} />
              <stop offset="100%" stopColor={scene.palette.skyBottom} />
            </linearGradient>
          </defs>

          {/* Sky backdrop */}
          <rect x="0" y="0" width="800" height="450" fill={`url(#sky-${gradId})`} />

          {/* Space stars for solar_system */}
          {isDarkBg && (
            <g fill="#fef08a" opacity="0.8">
              <circle cx="80" cy="60" r="2" />
              <circle cx="190" cy="40" r="2.5" />
              <circle cx="340" cy="70" r="1.8" />
              <circle cx="490" cy="45" r="2.2" />
              <circle cx="670" cy="65" r="2.5" />
              <circle cx="740" cy="120" r="2" />
              <circle cx="120" cy="160" r="1.8" />
              <circle cx="700" cy="240" r="2.2" />
            </g>
          )}

          {/* Ground hill */}
          <path
            d="M 0 345 Q 220 315 440 342 T 800 330 L 800 450 L 0 450 Z"
            fill={scene.palette.ground}
          />

          {/* Composition Guides */}
          {scene.composition === 'cycle_diagram' && (
            <ellipse
              cx="420"
              cy="225"
              rx="200"
              ry="120"
              fill="none"
              stroke={scene.palette.accent}
              strokeWidth="3"
              strokeDasharray="10 8"
              opacity="0.32"
            />
          )}
          {scene.composition === 'split_comparison' && (
            <>
              <rect
                x="42"
                y="88"
                width="340"
                height="290"
                rx="18"
                fill="rgba(255,255,255,0.52)"
                stroke={scene.palette.accent}
                strokeWidth="2"
                strokeDasharray="6 6"
              />
              <rect
                x="418"
                y="88"
                width="340"
                height="290"
                rx="18"
                fill="rgba(255,255,255,0.52)"
                stroke={scene.palette.highlight}
                strokeWidth="2"
                strokeDasharray="6 6"
              />
            </>
          )}
          {scene.composition === 'experiment_bench' && (
            <rect
              x="80"
              y="335"
              width="640"
              height="32"
              rx="10"
              fill={scene.palette.accentSoft}
              stroke={scene.palette.accent}
              strokeWidth="2"
            />
          )}
          {scene.composition === 'step_sequence' && (
            <line
              x1="120"
              y1="230"
              x2="680"
              y2="230"
              stroke={scene.palette.accent}
              strokeWidth="4"
              strokeDasharray="8 8"
              opacity="0.35"
            />
          )}

          {/* Scene Header Banner */}
          <g transform="translate(20, 14)">
            <rect
              x="0"
              y="0"
              width="420"
              height="50"
              rx="12"
              fill={isDarkBg ? 'rgba(15, 23, 42, 0.85)' : 'rgba(255, 255, 255, 0.92)'}
              stroke={scene.palette.accent}
              strokeWidth="1.8"
            />
            <text
              x="14"
              y="21"
              fontSize="14"
              fontWeight="800"
              fill={isDarkBg ? '#f8fafc' : '#0f172a'}
            >
              {scene.title.slice(0, 44)}
            </text>
            <text
              x="14"
              y="38"
              fontSize="10.8"
              fontWeight="600"
              fill={isDarkBg ? '#cbd5e1' : '#475569'}
            >
              {scene.subtitle.slice(0, 62)}
            </text>
          </g>

          {/* Elements */}
          {scene.elements.map((el, idx) => {
            const x = (el.x / 100) * 800;
            const y = (el.y / 100) * 450;
            const rot = el.rotation || 0;
            return (
              <g
                key={`el-${idx}-${el.kind}`}
                transform={`translate(${x}, ${y}) scale(${el.scale})`}
              >
                <g transform={rot ? `rotate(${rot})` : undefined}>
                  {renderElementArtwork(el)}
                </g>
                {el.label && el.kind !== 'school_board' && el.kind !== 'concept_node' && (() => {
                  const labelText = el.label.slice(0, 22);
                  const labelW = Math.max(96, Math.min(168, Math.round(labelText.length * 6.4 + 22)));
                  return (
                    <g transform="translate(0, 44)">
                      <rect
                        x={-labelW / 2}
                        y="-10"
                        width={labelW}
                        height="20"
                        rx="6"
                        fill={isDarkBg ? 'rgba(15,23,42,0.88)' : 'rgba(255,255,255,0.92)'}
                        stroke={scene.palette.accent}
                        strokeWidth="1.2"
                      />
                      <text
                        x="0"
                        y="3.5"
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="700"
                        fill={isDarkBg ? '#f8fafc' : '#0f172a'}
                      >
                        {labelText}
                      </text>
                    </g>
                  );
                })()}
              </g>
            );
          })}

          {/* Characters */}
          {scene.characters.map((ch, idx) => renderCharacter(ch, idx, isDarkBg))}

          {/* Annotations */}
          {scene.annotations.map((ann, idx) => {
            const text = ann.text.slice(0, 34);
            const pillW = Math.max(128, Math.min(248, Math.round(text.length * 6.4 + 28)));
            const x = Math.max(pillW / 2 + 8, Math.min(800 - pillW / 2 - 8, (ann.x / 100) * 800));
            const y = Math.max(20, Math.min(430, (ann.y / 100) * 450));
            return (
              <g key={`ann-${idx}`} transform={`translate(${x}, ${y})`}>
                <rect
                  x={-pillW / 2}
                  y="-13"
                  width={pillW}
                  height="26"
                  rx="8"
                  fill={scene.palette.accentSoft}
                  stroke={scene.palette.accent}
                  strokeWidth="1.5"
                />
                <text
                  x="0"
                  y="3.5"
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fill="#0f172a"
                >
                  {text}
                </text>
              </g>
            );
          })}
        </svg>

        <canvas
          ref={canvasRef}
          width={800}
          height={450}
          className={`w-full h-auto block ${renderMode === 'canvas' ? '' : 'hidden'}`}
          aria-label={`Canvas ${scene.title}`}
        />
      </div>
    </div>
  );
}
