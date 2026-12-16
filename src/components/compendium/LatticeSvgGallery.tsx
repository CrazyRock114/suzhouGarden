import React, { useMemo, useState } from 'react';
import { Eye, Sparkles, MapPin } from 'lucide-react';
import type { LatticeCategory, LatticeMotif } from '../../types/compendium';

export interface LatticeSvgGalleryProps {
  motifs: LatticeMotif[];
  onSelectGardenName?: (gardenName: string) => void;
}

type BackdropId = 'spring' | 'summer' | 'autumn' | 'winter';

interface BackdropTheme {
  id: BackdropId;
  label: string;
  skyTop: string;
  skyBottom: string;
  foliageA: string;
  foliageB: string;
  accent: string;
  note: string;
}

const BACKDROPS: BackdropTheme[] = [
  {
    id: 'spring',
    label: '春竹晨岚',
    skyTop: '#DCEAE4',
    skyBottom: '#EEF3EC',
    foliageA: '#4D6E59',
    foliageB: '#7EA088',
    accent: '#E8A5B0',
    note: '透过漏窗隐见青竹摇曳与早春海棠',
  },
  {
    id: 'summer',
    label: '夏荷碧水',
    skyTop: '#C9DFDF',
    skyBottom: '#E6F1ED',
    foliageA: '#355E4B',
    foliageB: '#5C7F84',
    accent: '#E07A8C',
    note: '粉墙漏景，半池夏荷随风轻拂',
  },
  {
    id: 'autumn',
    label: '秋枫夕照',
    skyTop: '#F0DEC5',
    skyBottom: '#F7EFE1',
    foliageA: '#B84A39',
    foliageB: '#C98A3E',
    accent: '#D99B38',
    note: '夕阳斜穿窗棂，红枫金桂映入曲廊',
  },
  {
    id: 'winter',
    label: '冬梅映雪',
    skyTop: '#D4DCE2',
    skyBottom: '#EFF2F4',
    foliageA: '#5E686F',
    foliageB: '#8E99A0',
    accent: '#A9382C',
    note: '疏影横斜，雪后腊梅红点窗格',
  },
];

const CATEGORIES: Array<LatticeCategory | '全部'> = [
  '全部',
  '几何纹',
  '植物纹',
  '吉祥纹',
  '什锦窗',
];

function resolvePatternKind(motif: LatticeMotif): string {
  const key = (motif.svgPatternKey || '').toLowerCase();
  const name = motif.name;
  if (key.includes('ice') || name.includes('冰裂')) return 'ice_crack';
  if (key.includes('begonia') || key.includes('haitang') || name.includes('海棠')) return 'begonia';
  if (key.includes('swastika') || key.includes('wan') || name.includes('万字') || name.includes('卍')) return 'swastika';
  if (key.includes('octa') || key.includes('bagua') || name.includes('八角') || name.includes('八方')) return 'octagonal';
  if (key.includes('rhombus') || key.includes('ling') || name.includes('菱')) return 'rhombus';
  if (key.includes('taofang') || key.includes('square') || key.includes('fang') || name.includes('套方') || name.includes('步步')) return 'taofang';
  if (key.includes('shou') || key.includes('longevity') || name.includes('寿')) return 'shou';
  if (key.includes('ruyi') || name.includes('如意')) return 'ruyi';
  if (key.includes('plum') || key.includes('mei') || name.includes('梅')) return 'plum';
  if (key.includes('fan') || key.includes('shan') || name.includes('扇')) return 'fan';
  if (key.includes('vase') || key.includes('ping') || name.includes('瓶')) return 'vase';
  if (key.includes('bamboo') || key.includes('zhu') || name.includes('竹')) return 'bamboo';
  if (key.includes('shijin') || key.includes('assort') || name.includes('什锦') || name.includes('景窗')) return 'fan';
  if (key.includes('coin') || key.includes('qian') || name.includes('古钱')) return 'coin';
  return 'ice_crack';
}

export const LatticePatternSvg: React.FC<{
  motif: LatticeMotif;
  backdrop?: BackdropTheme;
  size?: 'thumb' | 'hero';
  parallax?: { x: number; y: number };
}> = ({ motif, backdrop = BACKDROPS[0], size = 'thumb', parallax = { x: 0, y: 0 } }) => {
  const kind = resolvePatternKind(motif);
  const uid = useMemo(
    () => `lat-${motif.id.replace(/[^a-zA-Z0-9_-]/g, '')}-${size}`,
    [motif.id, size],
  );
  const isHero = size === 'hero';
  const strokeColor = '#343D44';
  const trimColor = '#566066';

  // Aperture clip path depending on window outline (rectangular, begonia, octagonal, fan, vase)
  const renderApertureShape = () => {
    switch (kind) {
      case 'begonia':
        return (
          <path d="M56 36 C70 22, 130 22, 144 36 C166 36, 178 52, 174 72 C188 86, 188 114, 174 128 C178 148, 166 164, 144 164 C130 178, 70 178, 56 164 C34 164, 22 148, 26 128 C12 114, 12 86, 26 72 C22 52, 34 36, 56 36 Z" />
        );
      case 'octagonal':
        return <polygon points="65,24 135,24 176,65 176,135 135,176 65,176 24,135 24,65" />;
      case 'fan':
        return <path d="M22 86 A96 96 0 0 1 178 86 L146 154 A48 48 0 0 0 54 154 Z" />;
      case 'vase':
        return (
          <path d="M80 24 L120 24 L116 48 C116 58, 136 68, 146 92 C156 116, 146 156, 126 174 L74 174 C54 156, 44 116, 54 92 C64 68, 84 58, 84 48 Z" />
        );
      case 'plum':
        return (
          <path d="M100 22 C118 22, 132 34, 130 50 C148 46, 168 60, 168 80 C168 96, 158 108, 146 112 C156 128, 150 152, 132 162 C118 170, 106 164, 100 154 C94 164, 82 170, 68 162 C50 152, 44 128, 54 112 C42 108, 32 96, 32 80 C32 60, 52 46, 70 50 C68 34, 82 22, 100 22 Z" />
        );
      default:
        return <rect x="24" y="28" width="152" height="144" rx="4" />;
    }
  };

  const renderLatticeBars = () => {
    // If historian provided explicit svgPaths, render them cleanly first!
    if (motif.svgPaths && motif.svgPaths.length > 0 && !isHero) {
      // Still combine with our rich architectural lines for full fidelity
    }
    switch (kind) {
      case 'ice_crack':
        return (
          <g stroke={strokeColor} strokeWidth="4.2" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M24 72 L68 62 L92 28" />
            <path d="M68 62 L84 106 L44 134 L24 124" />
            <path d="M84 106 L128 92 L152 48 L176 58" />
            <path d="M152 48 L130 28" />
            <path d="M128 92 L144 138 L176 128" />
            <path d="M144 138 L106 172" />
            <path d="M84 106 L102 146 L68 172" />
            <path d="M44 134 L54 172" />
            <path d="M68 62 L116 64 L128 92" />
            <path d="M116 64 L132 28" />
            <path d="M102 146 L144 138" />
            <path d="M24 98 L54 96 L84 106" />
          </g>
        );
      case 'begonia':
        return (
          <g stroke={strokeColor} strokeWidth="4" fill="none" strokeLinecap="round">
            <path d="M68 60 C82 48, 118 48, 132 60 C148 60, 156 72, 152 86 C162 96, 162 104, 152 114 C156 128, 148 140, 132 140 C118 152, 82 152, 68 140 C52 140, 44 128, 48 114 C38 104, 38 96, 48 86 C44 72, 52 60, 68 60 Z" />
            <circle cx="100" cy="100" r="18" />
            <line x1="100" y1="24" x2="100" y2="82" />
            <line x1="100" y1="118" x2="100" y2="176" />
            <line x1="18" y1="100" x2="82" y2="100" />
            <line x1="118" y1="100" x2="182" y2="100" />
            <line x1="48" y1="54" x2="87" y2="87" />
            <line x1="152" y1="54" x2="113" y2="87" />
            <line x1="48" y1="146" x2="87" y2="113" />
            <line x1="152" y1="146" x2="113" y2="113" />
          </g>
        );
      case 'swastika':
        return (
          <g stroke={strokeColor} strokeWidth="4.2" fill="none" strokeLinecap="square">
            {/* Interlocking continuous 卍 lattice */}
            <path d="M24 64 H56 V44 H88 V100 H112 V44 H144 V64 H176" />
            <path d="M24 136 H56 V156 H88 V100 H112 V156 H144 V136 H176" />
            <path d="M56 28 V44 M144 28 V44 M56 156 V172 M144 156 V172" />
            <path d="M24 100 H72 V76 H128 V124 H176" />
            <path d="M72 100 V124 H128 V76" />
            <rect x="86" y="86" width="28" height="28" />
          </g>
        );
      case 'octagonal':
        return (
          <g stroke={strokeColor} strokeWidth="4" fill="none">
            <polygon points="78,48 122,48 152,78 152,122 122,152 78,152 48,122 48,78" />
            <polygon points="88,72 112,72 128,88 128,112 112,128 88,128 72,112 72,88" />
            <circle cx="100" cy="100" r="10" />
            <line x1="100" y1="24" x2="100" y2="72" />
            <line x1="100" y1="128" x2="100" y2="176" />
            <line x1="24" y1="100" x2="72" y2="100" />
            <line x1="128" y1="100" x2="176" y2="100" />
            <line x1="45" y1="45" x2="80" y2="80" />
            <line x1="155" y1="45" x2="120" y2="80" />
            <line x1="45" y1="155" x2="80" y2="120" />
            <line x1="155" y1="155" x2="120" y2="120" />
          </g>
        );
      case 'rhombus':
        return (
          <g stroke={strokeColor} strokeWidth="3.8" fill="none">
            <polygon points="100,32 168,100 100,168 32,100" />
            <polygon points="100,56 144,100 100,144 56,100" />
            <polygon points="100,78 122,100 100,122 78,100" />
            <line x1="24" y1="64" x2="64" y2="28" />
            <line x1="136" y1="28" x2="176" y2="64" />
            <line x1="24" y1="136" x2="64" y2="172" />
            <line x1="136" y1="172" x2="176" y2="136" />
            <line x1="66" y1="66" x2="134" y2="134" />
            <line x1="134" y1="66" x2="66" y2="134" />
          </g>
        );
      case 'taofang':
        return (
          <g stroke={strokeColor} strokeWidth="4" fill="none">
            <rect x="42" y="46" width="116" height="108" />
            <rect x="64" y="66" width="72" height="68" />
            <rect x="84" y="84" width="32" height="32" />
            <line x1="100" y1="28" x2="100" y2="84" />
            <line x1="100" y1="116" x2="100" y2="172" />
            <line x1="24" y1="100" x2="84" y2="100" />
            <line x1="116" y1="100" x2="176" y2="100" />
            <rect x="24" y="28" width="32" height="32" />
            <rect x="144" y="28" width="32" height="32" />
            <rect x="24" y="140" width="32" height="32" />
            <rect x="144" y="140" width="32" height="32" />
          </g>
        );
      case 'shou':
        return (
          <g stroke={strokeColor} strokeWidth="4" fill="none" strokeLinecap="square">
            <rect x="44" y="44" width="112" height="112" rx="18" />
            <path d="M68 62 H132 M100 44 V156" />
            <path d="M62 82 H138 M62 118 H138" />
            <path d="M74 62 V138 M126 62 V138" />
            <path d="M68 138 H132" />
            <path d="M24 100 H44 M156 100 H176 M100 28 V44 M100 156 V172" />
          </g>
        );
      case 'ruyi':
        return (
          <g stroke={strokeColor} strokeWidth="3.8" fill="none" strokeLinecap="round">
            <circle cx="100" cy="100" r="24" />
            <path d="M100 76 C84 52, 116 52, 100 32" />
            <path d="M100 124 C84 148, 116 148, 100 168" />
            <path d="M76 100 C52 84, 52 116, 32 100" />
            <path d="M124 100 C148 84, 148 116, 168 100" />
            <path d="M40 44 C56 44, 64 52, 64 68 C48 68, 40 60, 40 44 Z" />
            <path d="M160 44 C144 44, 136 52, 136 68 C152 68, 160 60, 160 44 Z" />
            <path d="M40 156 C56 156, 64 148, 64 132 C48 132, 40 140, 40 156 Z" />
            <path d="M160 156 C144 156, 136 148, 136 132 C152 132, 160 140, 160 156 Z" />
            <rect x="40" y="44" width="120" height="112" rx="8" strokeDasharray="10 6" />
          </g>
        );
      case 'plum':
        return (
          <g stroke={strokeColor} strokeWidth="3.6" fill="none" strokeLinecap="round">
            <circle cx="100" cy="96" r="16" />
            <circle cx="100" cy="64" r="18" />
            <circle cx="130" cy="86" r="18" />
            <circle cx="119" cy="122" r="18" />
            <circle cx="81" cy="122" r="18" />
            <circle cx="70" cy="86" r="18" />
            <path d="M44 150 Q80 124 100 96 Q128 74 158 58" strokeWidth="4.4" />
          </g>
        );
      case 'fan':
        return (
          <g stroke={strokeColor} strokeWidth="3.2" fill="none">
            <line x1="100" y1="168" x2="40" y2="74" />
            <line x1="100" y1="168" x2="66" y2="54" />
            <line x1="100" y1="168" x2="100" y2="44" />
            <line x1="100" y1="168" x2="134" y2="54" />
            <line x1="100" y1="168" x2="160" y2="74" />
            <path d="M36 106 A74 74 0 0 1 164 106" />
            <path d="M48 132 A58 58 0 0 1 152 132" />
          </g>
        );
      case 'vase':
        return (
          <g stroke={strokeColor} strokeWidth="3.4" fill="none">
            <path d="M84 52 H116" />
            <path d="M64 104 H136" />
            <path d="M62 136 H138" />
            <ellipse cx="100" cy="116" rx="22" ry="30" />
            <line x1="100" y1="24" x2="100" y2="174" />
            <path d="M72 80 Q100 96 128 80" />
          </g>
        );
      case 'bamboo':
        return (
          <g stroke={strokeColor} strokeWidth="3.8" fill="none" strokeLinecap="round">
            <path d="M68 28 L66 172" />
            <path d="M132 28 L134 172" />
            <path d="M56 76 H78 M56 126 H78 M122 62 H144 M122 118 H144" strokeWidth="4.4" />
            <path d="M68 76 Q100 66 132 62" />
            <path d="M68 126 Q100 132 132 118" />
            <path d="M68 76 L92 94 M132 118 L104 96" />
            <path d="M100 28 V172" strokeDasharray="18 10" />
          </g>
        );
      case 'coin':
        return (
          <g stroke={strokeColor} strokeWidth="3.6" fill="none">
            {[
              [66, 68],
              [134, 68],
              [66, 132],
              [134, 132],
              [100, 100],
            ].map(([cx, cy], idx) => (
              <g key={idx}>
                <circle cx={cx} cy={cy} r="28" />
                <rect x={cx - 8} y={cy - 8} width="16" height="16" />
              </g>
            ))}
          </g>
        );
      default:
        return null;
    }
  };

  return (
    <svg
      viewBox="0 0 200 200"
      className="h-full w-full select-none"
      role="img"
      aria-label={`苏式漏窗纹样：${motif.name}`}
    >
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={backdrop.skyTop} />
          <stop offset="100%" stopColor={backdrop.skyBottom} />
        </linearGradient>
        <clipPath id={`${uid}-clip`}>{renderApertureShape()}</clipPath>
      </defs>

      {/* Outer Suzhou whitewashed lime wall (粉墙) */}
      <rect x="0" y="0" width="200" height="200" fill="#F4EFE4" />
      <rect
        x="4"
        y="4"
        width="192"
        height="192"
        fill="none"
        stroke="rgba(46,58,66,0.12)"
        strokeWidth="1"
      />
      {/* Subtle plaster texture dots */}
      <circle cx="14" cy="18" r="1.2" fill="rgba(110,120,123,0.22)" />
      <circle cx="185" cy="24" r="1" fill="rgba(110,120,123,0.18)" />
      <circle cx="16" cy="184" r="1.4" fill="rgba(110,120,123,0.16)" />

      {/* Garden Leaking Scenery (漏景) clipped inside window aperture */}
      <g clipPath={`url(#${uid}-clip)`}>
        <rect x="0" y="0" width="200" height="200" fill={`url(#${uid}-sky)`} />
        <g
          transform={`translate(${parallax.x * (isHero ? 10 : 0)}, ${parallax.y * (isHero ? 7 : 0)})`}
          style={{ transition: 'transform 160ms ease-out' }}
        >
          {/* Distant Taihu hill silhouette */}
          <path
            d="M-10 154 Q45 102 96 132 T210 120 L210 210 L-10 210 Z"
            fill={backdrop.foliageB}
            opacity="0.38"
          />
          {/* Water shimmer or distant gable */}
          <path
            d="M112 108 L142 94 L172 108 L166 112 L142 102 L118 112 Z"
            fill="#37434B"
            opacity="0.55"
          />
          {/* Bamboo / Branches */}
          <path
            d="M42 186 Q52 126 48 36 M60 186 Q68 134 72 52"
            stroke={backdrop.foliageA}
            strokeWidth="3.2"
            fill="none"
            opacity="0.72"
          />
          <ellipse cx="38" cy="72" rx="14" ry="4" transform="rotate(-24 38 72)" fill={backdrop.foliageA} opacity="0.7" />
          <ellipse cx="64" cy="64" rx="16" ry="4" transform="rotate(20 64 64)" fill={backdrop.foliageA} opacity="0.65" />
          <ellipse cx="82" cy="86" rx="14" ry="3.8" transform="rotate(-14 82 86)" fill={backdrop.foliageB} opacity="0.7" />
          <path
            d="M168 176 Q142 138 116 116 Q136 96 164 82"
            stroke="#463E3A"
            strokeWidth="2.6"
            fill="none"
            opacity="0.65"
          />
          {/* Seasonal floral accents */}
          <circle cx="132" cy="108" r="5.5" fill={backdrop.accent} opacity="0.88" />
          <circle cx="146" cy="94" r="4.5" fill={backdrop.accent} opacity="0.82" />
          <circle cx="118" cy="118" r="4" fill={backdrop.accent} opacity="0.78" />
          <circle cx="72" cy="134" r="5" fill={backdrop.accent} opacity="0.72" />
          <circle cx="154" cy="126" r="3.5" fill={backdrop.accent} opacity="0.7" />
        </g>

        {/* Clay / Brick Carved Lattice Bars (青瓦/青砖花心) */}
        {renderLatticeBars()}
      </g>

      {/* Window Frame Moulding (青砖磨砖窗框) */}
      <g fill="none" stroke={trimColor} strokeWidth="6">
        {renderApertureShape()}
      </g>
      <g fill="none" stroke="#1E262C" strokeWidth="1.5">
        {renderApertureShape()}
      </g>
    </svg>
  );
};

export const LatticeSvgGallery: React.FC<LatticeSvgGalleryProps> = ({
  motifs,
  onSelectGardenName,
}) => {
  const [category, setCategory] = useState<LatticeCategory | '全部'>('全部');
  const [selectedId, setSelectedId] = useState<string>(motifs[0]?.id ?? '');
  const [backdropId, setBackdropId] = useState<BackdropId>('spring');
  const [parallax, setParallax] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const filtered = useMemo(() => {
    if (category === '全部') return motifs;
    return motifs.filter((m) => m.category === category);
  }, [motifs, category]);

  const activeMotif = useMemo(
    () =>
      filtered.find((m) => m.id === selectedId) ??
      motifs.find((m) => m.id === selectedId) ??
      filtered[0] ??
      motifs[0],
    [filtered, motifs, selectedId],
  );

  const backdrop =
    BACKDROPS.find((b) => b.id === backdropId) ?? BACKDROPS[0];

  const handleHeroPointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    setParallax({ x: -nx, y: -ny });
  };

  if (!activeMotif) {
    return (
      <div className="xuan-card rounded-xl p-8 text-center text-sm text-[#6E787B]">
        正在加载苏式漏窗纹样库……
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Interactive Hero Stage: Live Leaking-Scenery Preview */}
      <div className="xuan-card lattice-frame overflow-hidden rounded-2xl p-5 sm:p-7">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          {/* Interactive SVG Window Stage */}
          <div className="lg:col-span-5">
            <div
              onMouseMove={handleHeroPointerMove}
              onMouseLeave={() => setParallax({ x: 0, y: 0 })}
              className="relative mx-auto aspect-square w-full max-w-[330px] overflow-hidden rounded-xl border border-[#2E3A42]/18 bg-[#F4EFE4] shadow-inner"
            >
              <LatticePatternSvg
                motif={activeMotif}
                backdrop={backdrop}
                size="hero"
                parallax={parallax}
              />
              <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between rounded-lg bg-[#181F26]/75 px-3 py-1.5 text-[11px] text-[#F6F2E9] backdrop-blur-sm">
                <span className="flex items-center gap-1.5">
                  <Eye className="h-3.5 w-3.5 text-[#E5B977]" />
                  移动鼠标感受「步移景异 · 漏景透影」
                </span>
                <span className="text-[#E5B977]">{backdrop.label}</span>
              </div>
            </div>

            {/* Season Garden Backdrop Switcher */}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
              {BACKDROPS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBackdropId(b.id)}
                  className={`rounded-full px-3 py-1 text-xs transition-all ${
                    backdropId === b.id
                      ? 'bg-[#181F26] text-[#F6F2E9] shadow-xs'
                      : 'border border-[#2E3A42]/15 bg-[#FBF9F4] text-[#2E3A42] hover:border-[#A9382C]/40'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          {/* Scholarly Details of Selected Lattice Motif */}
          <div className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="seal-stamp px-2 py-1 text-xs">
                {activeMotif.category}
              </span>
              <h3 className="font-serif-sc text-2xl font-bold text-[#181F26]">
                {activeMotif.name}
              </h3>
              <span className="rounded-full border border-[#B88B4A]/40 bg-[#B88B4A]/10 px-2.5 py-0.5 text-xs text-[#7D5925]">
                {activeMotif.symbolism}
              </span>
            </div>

            <p className="text-sm leading-7 text-[#2E3A42]/90">
              {activeMotif.description}
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#2E3A42]/12 bg-[#F6F2E9]/70 p-3.5">
                <div className="text-[11px] font-medium tracking-wider text-[#6E787B]">
                  营造材质与做法
                </div>
                <div className="mt-1 text-sm font-medium text-[#181F26]">
                  {activeMotif.craftMaterial}
                </div>
              </div>
              <div className="rounded-xl border border-[#2E3A42]/12 bg-[#F6F2E9]/70 p-3.5">
                <div className="text-[11px] font-medium tracking-wider text-[#6E787B]">
                  当前窗外意境
                </div>
                <div className="mt-1 text-sm text-[#375542]">
                  {backdrop.note}
                </div>
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[#6E787B]">
                <Sparkles className="h-3.5 w-3.5 text-[#A9382C]" />
                苏园典范实例（点击直达名园三维赏析）
              </div>
              <div className="flex flex-wrap gap-2">
                {activeMotif.representativeGardens.map((gName) => (
                  <button
                    key={gName}
                    type="button"
                    onClick={() => onSelectGardenName?.(gName)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E3A42]/15 bg-[#FBF9F4] px-3 py-1.5 text-xs font-medium text-[#181F26] transition-colors hover:border-[#A9382C] hover:text-[#A9382C]"
                  >
                    <MapPin className="h-3 w-3 text-[#A9382C]" />
                    {gName}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                category === cat
                  ? 'bg-[#181F26] text-[#F6F2E9]'
                  : 'border border-[#2E3A42]/14 bg-[#FBF9F4] text-[#2E3A42] hover:bg-[#EFE9DC]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <span className="text-xs text-[#6E787B]">
          收录 {filtered.length} 款苏式传统漏窗花心纹样
        </span>
      </div>

      {/* Motif Gallery Grid */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {filtered.map((motif) => {
          const isSelected = motif.id === activeMotif.id;
          return (
            <button
              key={motif.id}
              type="button"
              onClick={() => setSelectedId(motif.id)}
              className={`group flex flex-col overflow-hidden rounded-xl border text-left transition-all ${
                isSelected
                  ? 'border-[#A9382C] bg-[#FBF9F4] ring-2 ring-[#A9382C]/20 shadow-md'
                  : 'border-[#2E3A42]/14 bg-[#FBF9F4] hover:border-[#A9382C]/45 hover:shadow-sm'
              }`}
            >
              <div className="aspect-square w-full overflow-hidden border-b border-[#2E3A42]/10 bg-[#F4EFE4] p-2">
                <LatticePatternSvg motif={motif} backdrop={backdrop} size="thumb" />
              </div>
              <div className="flex flex-1 flex-col justify-between p-3">
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-serif-sc text-sm font-semibold text-[#181F26] group-hover:text-[#A9382C]">
                      {motif.name}
                    </span>
                    <span className="rounded bg-[#EFE9DC] px-1.5 py-0.5 text-[10px] text-[#6E787B]">
                      {motif.category}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-5 text-[#6E787B]">
                    {motif.symbolism}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
