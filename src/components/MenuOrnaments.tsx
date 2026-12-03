import React from 'react';

const KNIGHT_HEAD_PIXELS = [
  '..BB....BB...',
  '.BWB....BWB..',
  '.BSWB..BWWB..',
  '.BSWBBBBWWB..',
  'BSSWWWWWWWSB.',
  'BSWWWWWWWWWB.',
  'BSWWWEEWWEEWB',
  'BSWWWEEWWEEWB',
  'BSSWWWWWWWWWB',
  '.BSSWWWWWWSSB',
  '..BBBBBBBBBB.',
] as const;

export interface PixelKnightHeadProps {
  width?: number;
  height?: number;
  className?: string;
  outlineColor?: string;
  maskColor?: string;
  shadeColor?: string;
  eyeColor?: string;
  offsetX?: number;
  offsetY?: number;
}

export function renderKnightHeadRects(
  palette: { B: string; W: string; S: string; E: string },
  offsetX = 0,
  offsetY = 0
) {
  const rects: React.ReactElement[] = [];
  KNIGHT_HEAD_PIXELS.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === '.') {
        x++;
        continue;
      }
      let end = x + 1;
      while (end < row.length && row[end] === ch) {
        end++;
      }
      const fill = palette[ch as keyof typeof palette];
      rects.push(
        <rect
          key={`${x}-${y}`}
          x={x + offsetX}
          y={y + offsetY}
          width={end - x}
          height={1}
          fill={fill}
        />
      );
      x = end;
    }
  });
  return rects;
}

export function PixelKnightHead({
  width = 26,
  height = 22,
  className = '',
  outlineColor = '#060911',
  maskColor = '#f8fafc',
  shadeColor = '#aebfd9',
  eyeColor = '#050810',
}: PixelKnightHeadProps) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 13 11"
      fill="none"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      {renderKnightHeadRects({
        B: outlineColor,
        W: maskColor,
        S: shadeColor,
        E: eyeColor,
      })}
    </svg>
  );
}

export function HeroKnightCrest() {
  return (
    <svg
      width="45"
      height="51"
      viewBox="0 0 15 17"
      fill="none"
      shapeRendering="crispEdges"
      className="mx-auto drop-shadow-[0_0_14px_rgba(125,211,252,0.72)]"
      aria-hidden="true"
    >
      {renderKnightHeadRects(
        {
          B: '#060911',
          W: '#f8fafc',
          S: '#aebfd9',
          E: '#050810',
        },
        1,
        0
      )}

      {/* Crisp pixel Soul diamond underneath chin */}
      <rect x="7" y="12" width="1" height="1" fill="#060911" />
      <rect x="6" y="13" width="3" height="1" fill="#060911" />
      <rect x="7" y="13" width="1" height="1" fill="#7dd3fc" />
      <rect x="5" y="14" width="5" height="1" fill="#060911" />
      <rect x="6" y="14" width="3" height="1" fill="#7dd3fc" />
      <rect x="7" y="14" width="1" height="1" fill="#f0f9ff" />
      <rect x="6" y="15" width="3" height="1" fill="#060911" />
      <rect x="7" y="15" width="1" height="1" fill="#7dd3fc" />
      <rect x="7" y="16" width="1" height="1" fill="#060911" />
    </svg>
  );
}

export function TitleFlourish({ side }: { side: 'left' | 'right' }) {
  return (
    <svg
      width="56"
      height="22"
      viewBox="0 0 56 22"
      fill="none"
      aria-hidden="true"
      className={`hidden sm:block shrink-0 opacity-95 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] ${
        side === 'right' ? '-scale-x-100' : ''
      }`}
    >
      <path
        d="M52 10.5C43 10.5 39 5.5 31 5.5C25 5.5 22 9.5 16 9.5C11 9.5 7 6.5 7 3.5C7 1.8 8.5 1 10 1.8C11.4 2.5 11.2 4.6 9.6 5"
        stroke="#e2e8f0"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <path
        d="M46 11.5C38 11.5 35 16.5 27.5 16.5C22.5 16.5 20.5 13 15.5 13C12 13 10 15.2 11.2 17C12.2 18.5 14.3 18.1 14.6 16.6"
        stroke="#94a3b8"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      <path
        d="M27 8.5C24.5 7 22 8.2 22.5 10.2C23 11.8 25.2 12 26 10.7"
        stroke="#cbd5e1"
        strokeWidth="1"
        strokeLinecap="round"
      />
      <circle cx="3.5" cy="10.5" r="1.2" fill="#cbd5e1" />
      <circle cx="53.5" cy="10.5" r="1.3" fill="#f8fafc" />
    </svg>
  );
}

interface PrimaryMenuPlaqueProps {
  label: string;
  selected: boolean;
  onMouseEnter: () => void;
  onClick: () => void;
}

export function PrimaryMenuPlaque({
  label,
  selected,
  onMouseEnter,
  onClick,
}: PrimaryMenuPlaqueProps) {
  const rimHi = selected ? '#93c5fd' : '#5f769c';
  const rimMid = selected ? '#44608c' : '#2b3952';
  const gemColor = selected ? '#bae6fd' : '#7dd3fc';

  return (
    <button
      type="button"
      onMouseEnter={onMouseEnter}
      onClick={onClick}
      className={`group relative w-full h-[46px] flex items-center justify-center cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-400 transition-transform duration-150 ${
        selected
          ? 'scale-[1.015] drop-shadow-[0_0_20px_rgba(125,211,252,0.28)]'
          : 'hover:scale-[1.008] drop-shadow-[0_8px_18px_rgba(0,0,0,0.82)]'
      }`}
    >
      {/* Single unified carved Gothic stone plaque SVG (zero seams, zero detached caps) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 432 46"
        fill="none"
        className="pointer-events-none absolute inset-0 w-full h-full"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={`primFill-${selected ? 'on' : 'off'}`} x1="216" y1="3" x2="216" y2="43" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={selected ? '#273854' : '#1b2438'} />
            <stop offset="52%" stopColor={selected ? '#152036' : '#0f1625'} />
            <stop offset="100%" stopColor={selected ? '#0b111f' : '#080c15'} />
          </linearGradient>
        </defs>

        {/* Continuous dark slate stone plate with sculpted pointed spear-horn ends */}
        <path
          d="M20 4.5L26 2.5H406L412 4.5L417 9.5L428 23L417 36.5L412 41.5L406 43.5H26L20 41.5L15 36.5L4 23L15 9.5L20 4.5Z"
          fill={`url(#primFill-${selected ? 'on' : 'off'})`}
        />

        {/* Subtle inner chiseled panel highlight */}
        <path
          d="M28 5.2H404L411 10.8L419.5 23L411 35.2L404 40.8H28L21 35.2L12.5 23L21 10.8L28 5.2Z"
          fill="none"
          stroke={rimMid}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />

        {/* Outer bold ink contour */}
        <path
          d="M20 4.2L26 2H406L412 4.2L417.2 9.5L428.5 23L417.2 36.5L412 41.8L406 44H26L20 41.8L14.8 36.5L3.5 23L14.8 9.5L20 4.2Z"
          stroke="#050810"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />

        {/* Continuous carved metallic stone outer bevel */}
        <path
          d="M20.5 5.3L26.5 3.3H405.5L411.5 5.3L416.2 10.2L426.2 23L416.2 35.8L411.5 40.7L405.5 42.7H26.5L20.5 40.7L15.8 35.8L5.8 23L15.8 10.2L20.5 5.3Z"
          stroke={rimHi}
          strokeWidth="1.35"
          strokeLinejoin="round"
        />

        {/* Recessed dark inner channel line */}
        <path
          d="M29.5 6.8H402.5L409.5 12L416.5 23L409.5 34L402.5 39.2H29.5L22.5 34L15.5 23L22.5 12L29.5 6.8Z"
          stroke="#070b14"
          strokeWidth="1"
          strokeLinejoin="round"
        />

        {/* Left & Right ornate curled horn brackets inside stone plate */}
        <path
          d="M36 9.5H27.5C24.5 9.5 22.8 11.8 24 14C24.8 15.3 26.8 15.2 27.3 13.8M36 36.5H27.5C24.5 36.5 22.8 34.2 24 32C24.8 30.7 26.8 30.8 27.3 32.2"
          stroke={rimHi}
          strokeOpacity="0.82"
          strokeWidth="1.15"
          strokeLinecap="round"
        />
        <path
          d="M396 9.5H404.5C407.5 9.5 409.2 11.8 408 14C407.2 15.3 405.2 15.2 404.7 13.8M396 36.5H404.5C407.5 36.5 409.2 34.2 408 32C407.2 30.7 405.2 30.8 404.7 32.2"
          stroke={rimHi}
          strokeOpacity="0.82"
          strokeWidth="1.15"
          strokeLinecap="round"
        />

        {/* Subtle hand-inked stone notches along top/bottom bevel for weathered authenticity */}
        <path
          d="M118 3.2L120 6.8M298 3.2L296 6.8M156 42.6L158 39.2M316 42.6L314 39.2"
          stroke="#050810"
          strokeWidth="1"
          strokeOpacity="0.7"
        />

        {/* Left & Right socketed faceted cyan Soul gems */}
        <path d="M16 18.8L20.2 23L16 27.2L11.8 23L16 18.8Z" fill={gemColor} stroke="#050810" strokeWidth="1.2" />
        <path d="M16 20.5L18.3 23L16 25.5L13.7 23L16 20.5Z" fill="#ffffff" fillOpacity="0.88" />
        <path d="M416 18.8L420.2 23L416 27.2L411.8 23L416 18.8Z" fill={gemColor} stroke="#050810" strokeWidth="1.2" />
        <path d="M416 20.5L418.3 23L416 25.5L413.7 23L416 20.5Z" fill="#ffffff" fillOpacity="0.88" />
      </svg>

      {/* Centered text + diamond accents */}
      <span className="relative z-10 flex items-center justify-center gap-3.5 px-10">
        <span
          aria-hidden="true"
          className={`w-2 h-2 rotate-45 shrink-0 transition-all ${
            selected
              ? 'bg-[#e0f2fe] shadow-[0_0_12px_#7dd3fc] scale-115'
              : 'bg-[#7dd3fc]/90 shadow-[0_0_8px_rgba(125,211,252,0.55)]'
          }`}
        />
        <span className="small-caps-display text-lg sm:text-[1.22rem] font-bold tracking-[0.09em] text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
          {label}
        </span>
        <span
          aria-hidden="true"
          className={`w-2 h-2 rotate-45 shrink-0 transition-all ${
            selected
              ? 'bg-[#e0f2fe] shadow-[0_0_12px_#7dd3fc] scale-115'
              : 'bg-[#7dd3fc]/90 shadow-[0_0_8px_rgba(125,211,252,0.55)]'
          }`}
        />
      </span>
    </button>
  );
}

interface SecondaryMenuPlaqueProps {
  children: React.ReactNode;
  selected?: boolean;
  variant?: 'half' | 'full' | 'compact';
  centered?: boolean;
  onMouseEnter?: () => void;
  onClick?: () => void;
  ariaLabel?: string;
  className?: string;
}

export function SecondaryMenuPlaque({
  children,
  selected = false,
  variant = 'half',
  centered = false,
  onMouseEnter,
  onClick,
  ariaLabel,
  className = '',
}: SecondaryMenuPlaqueProps) {
  const rimHi = selected ? '#93c5fd' : '#586e94';
  const rimMid = selected ? '#425d8a' : '#27344c';

  const dims =
    variant === 'full'
      ? { w: 444, h: 38, ch: 7 }
      : variant === 'compact'
        ? { w: 92, h: 32, ch: 6 }
        : { w: 218, h: 38, ch: 7 };

  const { w, h, ch } = dims;
  const gradId = `secGrad-${variant}-${selected ? 'on' : 'off'}`;

  // Chamfered octagon stone coordinates
  const outerPath = `M${ch} 1.2 H${w - ch} L${w - 1.2} ${ch} V${h - ch} L${w - ch} ${h - 1.2} H${ch} L1.2 ${h - ch} V${ch} Z`;
  const hiPath = `M${ch + 0.6} 2.4 H${w - ch - 0.6} L${w - 2.4} ${ch + 0.6} V${h - ch - 0.6} L${w - ch - 0.6} ${h - 2.4} H${ch + 0.6} L2.4 ${h - ch - 0.6} V${ch + 0.6} Z`;
  const midPath = `M${ch + 1.4} 3.8 H${w - ch - 1.4} L${w - 3.8} ${ch + 1.4} V${h - ch - 1.4} L${w - ch - 1.4} ${h - 3.8} H${ch + 1.4} L3.8 ${h - ch - 1.4} V${ch + 1.4} Z`;
  const innerPath = `M${ch + 2.1} 4.9 H${w - ch - 2.1} L${w - 4.9} ${ch + 2.1} V${h - ch - 2.1} L${w - ch - 2.1} ${h - 4.9} H${ch + 2.1} L4.9 ${h - ch - 2.1} V${ch + 2.1} Z`;

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onMouseEnter={onMouseEnter}
      onClick={onClick}
      className={`group relative flex items-center justify-between gap-2 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-400 transition-all duration-150 ${
        selected
          ? 'text-white drop-shadow-[0_0_16px_rgba(125,211,252,0.22)]'
          : 'text-slate-200 hover:text-white drop-shadow-[0_6px_14px_rgba(0,0,0,0.78)]'
      } ${className}`}
    >
      {/* Unified full-plaque sculpted stone SVG (zero mismatched sub-elements) */}
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${w} ${h}`}
        fill="none"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 w-full h-full"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2={h} gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={selected ? '#23324e' : '#162033'} />
            <stop offset="56%" stopColor={selected ? '#131b2e' : '#0e1422'} />
            <stop offset="100%" stopColor={selected ? '#0a0f1c' : '#070b14'} />
          </linearGradient>
        </defs>

        {/* Stone slab body */}
        <path d={outerPath} fill={`url(#${gradId})`} />

        {/* Subtle inner top sheen */}
        <path d={midPath} stroke={rimMid} strokeWidth="1.35" strokeLinejoin="round" />

        {/* Outer bold dark ink border */}
        <path d={outerPath} stroke="#050810" strokeWidth="2" strokeLinejoin="round" />

        {/* Crisp chiseled stone edge highlight */}
        <path d={hiPath} stroke={rimHi} strokeWidth="1.25" strokeLinejoin="round" />

        {/* Dark inner recess groove */}
        <path d={innerPath} stroke="#060a12" strokeWidth="0.9" strokeLinejoin="round" />

        {/* Subtle corner filigree scroll notches matching reference */}
        <path
          d={`M5.4 10.6C5.6 7.8 7.8 5.6 10.6 5.4 M${w - 5.4} 10.6C${w - 5.6} 7.8 ${w - 7.8} 5.6 ${w - 10.6} 5.4 M5.4 ${h - 10.6}C5.6 ${h - 7.8} 7.8 ${h - 5.6} 10.6 ${h - 5.4} M${w - 5.4} ${h - 10.6}C${w - 5.6} ${h - 7.8} ${w - 7.8} ${h - 5.6} ${w - 10.6} ${h - 5.4}`}
          stroke={rimHi}
          strokeOpacity="0.72"
          strokeWidth="1"
          strokeLinecap="round"
        />
      </svg>

      {/* Content Slot */}
      <span
        className={`relative z-10 flex items-center gap-2 w-full ${
          centered ? 'justify-center' : 'justify-between'
        }`}
      >
        {children}
      </span>
    </button>
  );
}

const AMBIENT_MOTES = [
  { left: '15%', top: '34%', size: 4, dur: '6.8s', delay: '0s', bright: true },
  { left: '21%', top: '52%', size: 3, dur: '8.2s', delay: '1.4s', bright: false },
  { left: '19%', top: '68%', size: 3.5, dur: '7.4s', delay: '2.8s', bright: true },
  { left: '33%', top: '42%', size: 2.5, dur: '9.1s', delay: '0.8s', bright: false },
  { left: '41%', top: '24%', size: 3, dur: '7.6s', delay: '3.2s', bright: true },
  { left: '53%', top: '29%', size: 2.5, dur: '8.8s', delay: '1.9s', bright: false },
  { left: '66%', top: '38%', size: 3.5, dur: '7.1s', delay: '0.4s', bright: true },
  { left: '79%', top: '48%', size: 4, dur: '6.5s', delay: '2.1s', bright: true },
  { left: '83%', top: '62%', size: 3, dur: '8.4s', delay: '3.7s', bright: false },
  { left: '76%', top: '27%', size: 2.5, dur: '7.9s', delay: '1.1s', bright: false },
];

export function MenuAmbientMotes() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {AMBIENT_MOTES.map((m, idx) => (
        <span
          key={idx}
          className="title-mote absolute block rounded-full"
          style={{
            left: m.left,
            top: m.top,
            width: `${m.size}px`,
            height: `${m.size}px`,
            backgroundColor: m.bright ? '#e0f2fe' : '#cbd5e1',
            boxShadow: m.bright
              ? '0 0 10px 2px rgba(125, 211, 252, 0.85)'
              : '0 0 6px 1px rgba(226, 232, 240, 0.55)',
            animationDelay: m.delay,
            ['--mote-dur' as string]: m.dur,
          }}
        />
      ))}
    </div>
  );
}

export function HudSoulCrestOrnament({
  soulReady,
  damaged = false,
}: {
  soulReady: boolean;
  damaged?: boolean;
}) {
  const hiStroke = damaged ? '#fca5a5' : soulReady ? '#e0f2fe' : '#e2e8f0';
  const mainFill = damaged ? '#9f4f5a' : '#94a3b8';
  const shadeFill = damaged ? '#5c2630' : '#475569';

  return (
    <svg
      width="178"
      height="68"
      viewBox="0 0 178 68"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none absolute -top-2 -left-2 z-0 overflow-visible drop-shadow-[0_4px_10px_rgba(0,0,0,0.88)]"
    >
      <defs>
        <linearGradient id="hudCrestMetal" x1="10" y1="6" x2="150" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#cbd5e1" />
          <stop offset="48%" stopColor={mainFill} />
          <stop offset="100%" stopColor={shadeFill} />
        </linearGradient>
      </defs>

      {/* Sweeping horizontal filigree arm behind the first HP masks (inspired by reference) */}
      <path
        d="M44 18C68 11 108 16 146 21C157 22.5 166 20 173 16.5C166 24 157 27.5 144 28.5C153 31 159 34 164 36.5C148 33.5 130 30.5 102 29.5C77 28.5 58 29.5 46 26.5Z"
        fill="url(#hudCrestMetal)"
        stroke="#050810"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      {/* Top specular ridge along the filigree wing */}
      <path
        d="M48 19.2C73 13.5 110 17.5 147 22.2C155 23.2 162 21.8 168 19"
        stroke={hiStroke}
        strokeOpacity="0.82"
        strokeWidth="1.15"
        strokeLinecap="round"
      />

      {/* Sculpted crescent horn crest hugging the top-left arc of the Soul Vessel */}
      <path
        d="M8.5 52C3 37 6.5 18 21.5 9C26.5 6 31 3 34 1.5C32.5 6 31.5 9 33.5 11.5C39.5 10 47.5 11.5 54 15.5C45 14.5 37 16 31 19.5C20 26 14 38.5 13.5 50.5C11.5 52.5 9.5 53 8.5 52Z"
        fill="url(#hudCrestMetal)"
        stroke="#050810"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      {/* Inner crescent shadow & outer silver rim highlight */}
      <path
        d="M10.5 48C6.5 34.5 10.5 19 24.5 10.2C27.5 8.3 30 6.2 31.6 4.5"
        stroke={hiStroke}
        strokeOpacity="0.9"
        strokeWidth="1.2"
        strokeLinecap="round"
      />

      {/* Abyssal diamond jewel accent at crest junction when Soul is ready */}
      <path
        d="M28.5 12L31.5 9L34.5 12L31.5 15Z"
        fill={soulReady ? '#7dd3fc' : '#334155'}
        stroke="#050810"
        strokeWidth="1.2"
      />
      {soulReady && (
        <circle cx="31.5" cy="12" r="1.2" fill="#f0f9ff" />
      )}
    </svg>
  );
}

