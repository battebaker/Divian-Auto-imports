import React, {useEffect, useState} from 'react';
import {ChevronLeft, ChevronRight} from 'lucide-react';
import {BlueprintVariant} from '../types/catalog';

interface MediaFrameProps {
  src?: string;
  images?: string[];
  alt: string;
  codeLabel: string;
  blueprintVariant: BlueprintVariant;
  cropScreenshot?: boolean;
  enableCardCarousel?: boolean;
  className?: string;
}

export const TechnicalBlueprint: React.FC<{variant: BlueprintVariant; codeLabel: string}> = ({
  variant,
  codeLabel,
}) => {
  const isPart = variant.startsWith('part-');

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#EEEEEC] select-none">
      {/* Subtle precision drafting grid */}
      <svg
        className="absolute inset-0 h-full w-full text-zinc-300/60"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <pattern id={`grid-${variant}`} width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="currentColor" strokeWidth="0.75" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#grid-${variant})`} />
      </svg>

      {/* Center technical drawing */}
      <div className="relative flex h-full w-full items-center justify-center p-6">
        {variant === 'suv-prado' && (
          <svg viewBox="0 0 360 180" className="h-full max-h-40 w-full text-zinc-800" fill="none" aria-hidden="true">
            <line x1="20" y1="142" x2="340" y2="142" stroke="#A1A1AA" strokeWidth="1" strokeDasharray="4 4" />
            <path
              d="M45 118 L45 84 L62 80 L98 46 L278 46 L306 78 L314 114 L296 122 L274 122 A24 24 0 0 0 228 122 L134 122 A24 24 0 0 0 88 122 Z"
              stroke="currentColor"
              strokeWidth="2"
              fill="#FFFFFF"
              fillOpacity="0.85"
            />
            <path d="M104 53 L152 53 L152 78 L78 78 Z" stroke="currentColor" strokeWidth="1.4" fill="#E4E4E7" />
            <rect x="160" y="53" width="52" height="25" stroke="currentColor" strokeWidth="1.4" fill="#E4E4E7" />
            <path d="M220 53 L272 53 L292 78 L220 78 Z" stroke="currentColor" strokeWidth="1.4" fill="#E4E4E7" />
            <circle cx="111" cy="122" r="21" stroke="currentColor" strokeWidth="2.2" fill="#F4F4F5" />
            <circle cx="111" cy="122" r="11" stroke="#C83228" strokeWidth="1.5" />
            <circle cx="251" cy="122" r="21" stroke="currentColor" strokeWidth="2.2" fill="#F4F4F5" />
            <circle cx="251" cy="122" r="11" stroke="#C83228" strokeWidth="1.5" />
            <line x1="111" y1="156" x2="251" y2="156" stroke="#71717A" strokeWidth="1" />
            <line x1="111" y1="151" x2="111" y2="161" stroke="#71717A" strokeWidth="1" />
            <line x1="251" y1="151" x2="251" y2="161" stroke="#71717A" strokeWidth="1" />
            <text x="181" y="169" textAnchor="middle" fill="#52525B" fontSize="9" fontFamily="IBM Plex Mono, monospace">
              WB 2790 MM · 4WD
            </text>
          </svg>
        )}

        {variant === 'hatch-fk8' && (
          <svg viewBox="0 0 360 180" className="h-full max-h-40 w-full text-zinc-800" fill="none" aria-hidden="true">
            <line x1="20" y1="142" x2="340" y2="142" stroke="#A1A1AA" strokeWidth="1" strokeDasharray="4 4" />
            <path
              d="M40 120 L48 92 L112 82 L152 54 L256 54 L302 88 L314 118 L286 122 A22 22 0 0 0 242 122 L122 122 A22 22 0 0 0 78 122 Z"
              stroke="currentColor"
              strokeWidth="2"
              fill="#FFFFFF"
              fillOpacity="0.85"
            />
            <path d="M294 68 L318 62 L322 68 L296 74 Z" fill="#C83228" />
            <line x1="300" y1="74" x2="300" y2="88" stroke="currentColor" strokeWidth="1.8" />
            <path d="M122 82 L156 59 L204 59 L204 82 Z" stroke="currentColor" strokeWidth="1.4" fill="#E4E4E7" />
            <path d="M210 59 L252 59 L282 82 L210 82 Z" stroke="currentColor" strokeWidth="1.4" fill="#E4E4E7" />
            <circle cx="100" cy="122" r="20" stroke="currentColor" strokeWidth="2.2" fill="#F4F4F5" />
            <circle cx="100" cy="122" r="10" stroke="#C83228" strokeWidth="1.5" />
            <circle cx="264" cy="122" r="20" stroke="currentColor" strokeWidth="2.2" fill="#F4F4F5" />
            <circle cx="264" cy="122" r="10" stroke="#C83228" strokeWidth="1.5" />
            <text x="180" y="166" textAnchor="middle" fill="#52525B" fontSize="9" fontFamily="IBM Plex Mono, monospace">
              CHASSIS FK8 · K20C1 TURBO
            </text>
          </svg>
        )}

        {variant === 'sedan-wrx' && (
          <svg viewBox="0 0 360 180" className="h-full max-h-40 w-full text-zinc-800" fill="none" aria-hidden="true">
            <line x1="20" y1="142" x2="340" y2="142" stroke="#A1A1AA" strokeWidth="1" strokeDasharray="4 4" />
            <path
              d="M36 120 L46 92 L116 84 L154 55 L248 55 L286 84 L318 90 L318 118 L286 122 A22 22 0 0 0 242 122 L120 122 A22 22 0 0 0 76 122 Z"
              stroke="currentColor"
              strokeWidth="2"
              fill="#FFFFFF"
              fillOpacity="0.85"
            />
            <path d="M84 85 L102 79 L106 84" stroke="#C83228" strokeWidth="1.8" />
            <path d="M294 64 L318 64 L314 88 L294 86 Z" stroke="currentColor" strokeWidth="1.6" fill="#FFFFFF" />
            <path d="M126 84 L158 60 L200 60 L200 84 Z" stroke="currentColor" strokeWidth="1.4" fill="#E4E4E7" />
            <path d="M206 60 L244 60 L274 84 L206 84 Z" stroke="currentColor" strokeWidth="1.4" fill="#E4E4E7" />
            <circle cx="98" cy="122" r="20" stroke="currentColor" strokeWidth="2.2" fill="#F4F4F5" />
            <circle cx="98" cy="122" r="10" stroke="#C83228" strokeWidth="1.5" />
            <circle cx="264" cy="122" r="20" stroke="currentColor" strokeWidth="2.2" fill="#F4F4F5" />
            <circle cx="264" cy="122" r="10" stroke="#C83228" strokeWidth="1.5" />
            <text x="180" y="166" textAnchor="middle" fill="#52525B" fontSize="9" fontFamily="IBM Plex Mono, monospace">
              CHASSIS VAB · DCCD AWD
            </text>
          </svg>
        )}

        {variant === 'kei-jimny' && (
          <svg viewBox="0 0 360 180" className="h-full max-h-40 w-full text-zinc-800" fill="none" aria-hidden="true">
            <line x1="20" y1="142" x2="340" y2="142" stroke="#A1A1AA" strokeWidth="1" strokeDasharray="4 4" />
            <path
              d="M68 118 L68 84 L84 82 L114 48 L266 48 L272 118 L254 122 A22 22 0 0 0 210 122 L148 122 A22 22 0 0 0 104 122 Z"
              stroke="currentColor"
              strokeWidth="2"
              fill="#FFFFFF"
              fillOpacity="0.85"
            />
            <rect x="272" y="68" width="14" height="40" rx="3" stroke="#C83228" strokeWidth="1.8" fill="#F4F4F5" />
            <path d="M118 54 L168 54 L168 80 L94 80 Z" stroke="currentColor" strokeWidth="1.4" fill="#E4E4E7" />
            <rect x="176" y="54" width="76" height="26" stroke="currentColor" strokeWidth="1.4" fill="#E4E4E7" />
            <circle cx="126" cy="122" r="21" stroke="currentColor" strokeWidth="2.2" fill="#F4F4F5" />
            <circle cx="126" cy="122" r="10" stroke="#C83228" strokeWidth="1.5" />
            <circle cx="232" cy="122" r="21" stroke="currentColor" strokeWidth="2.2" fill="#F4F4F5" />
            <circle cx="232" cy="122" r="10" stroke="#C83228" strokeWidth="1.5" />
            <text x="180" y="166" textAnchor="middle" fill="#52525B" fontSize="9" fontFamily="IBM Plex Mono, monospace">
              CHASSIS JB74W · LADDER 4WD
            </text>
          </svg>
        )}

        {variant === 'part-clutch' && (
          <svg viewBox="0 0 320 180" className="h-full max-h-40 w-full text-zinc-800" fill="none" aria-hidden="true">
            <ellipse cx="90" cy="90" rx="22" ry="52" stroke="currentColor" strokeWidth="2" fill="#FFFFFF" />
            <ellipse cx="90" cy="90" rx="9" ry="22" stroke="#C83228" strokeWidth="1.5" />
            <ellipse cx="148" cy="90" rx="16" ry="44" stroke="currentColor" strokeWidth="1.8" fill="#FFFFFF" />
            <ellipse cx="188" cy="90" rx="16" ry="44" stroke="currentColor" strokeWidth="1.8" fill="#FFFFFF" />
            <ellipse cx="238" cy="90" rx="20" ry="48" stroke="currentColor" strokeWidth="2" fill="#E4E4E7" />
            <line x1="48" y1="90" x2="280" y2="90" stroke="#C83228" strokeWidth="1" strokeDasharray="4 3" />
            <text x="160" y="166" textAnchor="middle" fill="#52525B" fontSize="9" fontFamily="IBM Plex Mono, monospace">
              TWIN-PLATE CLUTCH ASSEMBLY
            </text>
          </svg>
        )}

        {variant === 'part-timing' && (
          <svg viewBox="0 0 320 180" className="h-full max-h-40 w-full text-zinc-800" fill="none" aria-hidden="true">
            <circle cx="115" cy="64" r="26" stroke="currentColor" strokeWidth="2" fill="#FFFFFF" />
            <circle cx="115" cy="64" r="10" stroke="#C83228" strokeWidth="1.6" />
            <circle cx="205" cy="64" r="26" stroke="currentColor" strokeWidth="2" fill="#FFFFFF" />
            <circle cx="205" cy="64" r="10" stroke="#C83228" strokeWidth="1.6" />
            <circle cx="160" cy="128" r="16" stroke="currentColor" strokeWidth="2" fill="#FFFFFF" />
            <path
              d="M91 56 L115 38 L205 38 L229 56 L176 132 L144 132 Z"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeDasharray="3 2"
            />
            <rect x="218" y="88" width="24" height="12" rx="2" stroke="#C83228" strokeWidth="1.6" fill="#FFFFFF" />
            <text x="160" y="168" textAnchor="middle" fill="#52525B" fontSize="9" fontFamily="IBM Plex Mono, monospace">
              TIMING CHAIN &amp; TENSIONER KIT
            </text>
          </svg>
        )}

        {variant === 'part-waterpump' && (
          <svg viewBox="0 0 320 180" className="h-full max-h-40 w-full text-zinc-800" fill="none" aria-hidden="true">
            <circle cx="150" cy="88" r="42" stroke="currentColor" strokeWidth="2" fill="#FFFFFF" />
            <circle cx="150" cy="88" r="18" stroke="#C83228" strokeWidth="1.8" />
            <path d="M150 70 L150 106 M132 88 L168 88 M137 75 L163 101 M163 75 L137 101" stroke="currentColor" strokeWidth="1.4" />
            <path d="M188 74 L236 74 L236 96 L188 96" stroke="currentColor" strokeWidth="2" fill="#FFFFFF" />
            <path d="M112 68 L84 44 L96 34 L126 56" stroke="currentColor" strokeWidth="1.8" fill="#FFFFFF" />
            <text x="160" y="166" textAnchor="middle" fill="#52525B" fontSize="9" fontFamily="IBM Plex Mono, monospace">
              BRUSHLESS COOLANT PUMP
            </text>
          </svg>
        )}

        {variant === 'part-ignition' && (
          <svg viewBox="0 0 320 180" className="h-full max-h-40 w-full text-zinc-800" fill="none" aria-hidden="true">
            {[75, 110, 145, 180, 215, 250].map((x) => (
              <g key={x}>
                <rect x={x - 10} y="42" width="20" height="18" rx="2" stroke="currentColor" strokeWidth="1.6" fill="#FFFFFF" />
                <rect x={x - 6} y="60" width="12" height="52" stroke="currentColor" strokeWidth="1.5" fill="#F4F4F5" />
                <rect x={x - 4} y="112" width="8" height="22" stroke="#C83228" strokeWidth="1.4" fill="#FFFFFF" />
                <line x1={x} y1="134" x2={x} y2="140" stroke="currentColor" strokeWidth="2" />
              </g>
            ))}
            <text x="162" y="166" textAnchor="middle" fill="#52525B" fontSize="9" fontFamily="IBM Plex Mono, monospace">
              6-CYLINDER COIL &amp; IRIDIUM SET
            </text>
          </svg>
        )}
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between text-[11px] font-mono text-zinc-500">
        <span>{isPart ? 'OEM CAD SCHEMATIC' : 'CHASSIS PROFILE'}</span>
        <span className="truncate max-w-[160px] text-zinc-700">{codeLabel}</span>
      </div>
    </div>
  );
};

export const MediaFrame: React.FC<MediaFrameProps> = ({
  src,
  images,
  alt,
  codeLabel,
  blueprintVariant,
  cropScreenshot = false,
  enableCardCarousel = false,
  className = '',
}) => {
  const [failedIndices, setFailedIndices] = useState<Record<number, boolean>>({});
  const [idx, setIdx] = useState(0);

  const gallery = images && images.length > 0 ? images : src ? [src] : [];

  useEffect(() => {
    setIdx(0);
    setFailedIndices({});
  }, [src, images]);

  const activeSrc = gallery[idx];
  const isFailed = !activeSrc || failedIndices[idx];

  if (isFailed) {
    return (
      <div className={`relative aspect-[4/3] w-full overflow-hidden bg-[#EEEEEC] ${className}`}>
        <TechnicalBlueprint variant={blueprintVariant} codeLabel={codeLabel} />
      </div>
    );
  }

  const handleStep = (e: React.MouseEvent, delta: number) => {
    e.stopPropagation();
    e.preventDefault();
    setIdx((prev) => (prev + delta + gallery.length) % gallery.length);
  };

  return (
    <div className={`relative aspect-[4/3] w-full overflow-hidden bg-[#EEEEEC] ${className}`}>
      <img
        src={activeSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailedIndices((prev) => ({...prev, [idx]: true}))}
        className={`h-full w-full object-cover transition-transform duration-300 ease-out ${
          cropScreenshot
            ? 'object-[50%_54%] scale-[1.06] group-hover:scale-[1.08]'
            : 'object-center group-hover:scale-[1.02]'
        }`}
      />

      {enableCardCarousel && gallery.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous vehicle photo"
            onClick={(e) => handleStep(e, -1)}
            className="absolute left-2.5 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#141619] opacity-0 shadow-sm transition-opacity duration-150 hover:bg-white group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Next vehicle photo"
            onClick={(e) => handleStep(e, 1)}
            className="absolute right-2.5 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#141619] opacity-0 shadow-sm transition-opacity duration-150 hover:bg-white group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          {/* Minimal unboxed hairline indicator strip */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/55 via-black/20 to-transparent px-3 pb-2.5 pt-6 text-[11px] font-mono text-white">
            <span>
              {idx + 1} / {gallery.length} photos
            </span>
            <div className="flex items-center gap-1" aria-hidden="true">
              {gallery.map((_, dotIdx) => (
                <span
                  key={dotIdx}
                  className={`h-1 rounded-full transition-all ${
                    dotIdx === idx ? 'w-4 bg-white' : 'w-1.5 bg-white/50'
                  }`}
                />
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

