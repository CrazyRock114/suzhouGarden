import React, { useMemo, useState } from 'react';
import { Droplets, Layers, MapPin } from 'lucide-react';
import type { PavingPattern } from '../../types/compendium';

export interface PavingSvgGalleryProps {
  patterns: PavingPattern[];
  onSelectGardenName?: (gardenName: string) => void;
}

function resolvePavingKind(pattern: PavingPattern): string {
  const key = (pattern.svgPatternKey || '').toLowerCase();
  const name = pattern.name;
  if (key.includes('ice') || name.includes('冰裂')) return 'ice_crack';
  if (key.includes('crane') || key.includes('deer') || key.includes('hex') || name.includes('鹤鹿') || name.includes('龟背') || name.includes('六角')) return 'crane_deer';
  if (key.includes('begonia') || key.includes('haitang') || name.includes('海棠')) return 'begonia';
  if (key.includes('bubu') || key.includes('jin') || name.includes('步步锦')) return 'bubujin';
  if (key.includes('coin') || key.includes('qian') || name.includes('古钱') || name.includes('铜钱')) return 'coins';
  if (key.includes('herring')) return 'herringbone';
  if (key.includes('mat') || key.includes('xi') || key.includes('basket') || name.includes('席纹')) return 'mat_weave';
  if (name.includes('人字')) return 'herringbone';
  if (key.includes('plum') || key.includes('mei') || name.includes('梅花')) return 'plum';
  if (key.includes('wave') || key.includes('scale') || name.includes('鱼鳞') || name.includes('海波')) return 'wave';
  return 'ice_crack';
}

const PavingDiagramSvg: React.FC<{ pattern: PavingPattern }> = ({ pattern }) => {
  const kind = resolvePavingKind(pattern);

  const renderTileArt = () => {
    switch (kind) {
      case 'ice_crack':
        return (
          <g>
            {/* Broken blue-grey ceramic/slate polygons with warm mortar */}
            <polygon points="10,10 68,10 54,58 10,48" fill="#8C9396" stroke="#ECE5D6" strokeWidth="3.5" />
            <polygon points="68,10 132,10 120,46 54,58" fill="#778085" stroke="#ECE5D6" strokeWidth="3.5" />
            <polygon points="132,10 190,10 190,64 120,46" fill="#9AA0A2" stroke="#ECE5D6" strokeWidth="3.5" />
            <polygon points="10,48 54,58 76,106 24,114 10,96" fill="#A59C8C" stroke="#ECE5D6" strokeWidth="3.5" />
            <polygon points="54,58 120,46 138,96 76,106" fill="#6F797E" stroke="#ECE5D6" strokeWidth="3.5" />
            <polygon points="120,46 190,64 190,118 138,96" fill="#858D90" stroke="#ECE5D6" strokeWidth="3.5" />
            <polygon points="10,96 24,114 58,154 10,162" fill="#798287" stroke="#ECE5D6" strokeWidth="3.5" />
            <polygon points="24,114 76,106 108,148 58,154" fill="#949B9E" stroke="#ECE5D6" strokeWidth="3.5" />
            <polygon points="76,106 138,96 154,152 108,148" fill="#ACA392" stroke="#ECE5D6" strokeWidth="3.5" />
            <polygon points="138,96 190,118 190,190 154,152" fill="#717B80" stroke="#ECE5D6" strokeWidth="3.5" />
            <polygon points="10,162 58,154 78,190 10,190" fill="#8A9194" stroke="#ECE5D6" strokeWidth="3.5" />
            <polygon points="58,154 108,148 124,190 78,190" fill="#6B757A" stroke="#ECE5D6" strokeWidth="3.5" />
            <polygon points="108,148 154,152 190,190 124,190" fill="#92999B" stroke="#ECE5D6" strokeWidth="3.5" />
          </g>
        );
      case 'crane_deer':
        return (
          <g>
            {/* Hexagonal brick border framing river-pebble medallion */}
            <rect x="8" y="8" width="184" height="184" fill="#DDD4C3" />
            <polygon
              points="54,20 146,20 186,100 146,180 54,180 14,100"
              fill="#6D767A"
              stroke="#485156"
              strokeWidth="4"
            />
            <polygon
              points="60,30 140,30 174,100 140,170 60,170 26,100"
              fill="#ECE4D5"
            />
            {/* River pebble mosaic texture inside hexagon */}
            {[
              [56, 62, '#8F8474'],
              [78, 52, '#6A7478'],
              [100, 48, '#A99C8A'],
              [122, 52, '#6A7478'],
              [144, 62, '#8F8474'],
              [48, 88, '#7A8386'],
              [152, 88, '#7A8386'],
              [52, 118, '#9C8F7C'],
              [148, 118, '#9C8F7C'],
              [70, 144, '#6A7478'],
              [100, 152, '#8F8474'],
              [130, 144, '#6A7478'],
            ].map(([cx, cy, fill], i) => (
              <ellipse
                key={i}
                cx={cx as number}
                cy={cy as number}
                rx="7"
                ry="5"
                fill={fill as string}
                opacity="0.72"
              />
            ))}
            {/* Stylized pebble crane & pine motif in center */}
            <path
              d="M74 128 Q94 94 122 78 M100 94 Q88 76 74 74 M100 94 Q118 110 132 106"
              stroke="#4A555A"
              strokeWidth="5"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx="126" cy="74" r="5" fill="#A9382C" />
            <circle cx="100" cy="100" r="34" fill="none" stroke="#857B6C" strokeWidth="2.5" strokeDasharray="5 4" />
          </g>
        );
      case 'begonia':
        return (
          <g>
            <rect x="8" y="8" width="184" height="184" fill="#E6DEC9" />
            {[
              [54, 54],
              [146, 54],
              [54, 146],
              [146, 146],
            ].map(([cx, cy], idx) => (
              <g key={idx} transform={`translate(${cx}, ${cy})`}>
                <path
                  d="M-18,-26 C-6,-36 6,-36 18,-26 C30,-26 36,-16 32,-6 C40,2 40,8 32,16 C36,26 30,36 18,36 C6,44 -6,44 -18,36 C-30,36 -36,26 -32,16 C-40,8 -40,2 -32,-6 C-36,-16 -30,-26 -18,-26 Z"
                  fill="#7D878B"
                  stroke="#3E474C"
                  strokeWidth="2.5"
                />
                <circle cx="0" cy="4" r="14" fill="#C9BCA4" stroke="#4D575C" strokeWidth="2" />
                <circle cx="0" cy="4" r="5" fill="#9E5649" />
              </g>
            ))}
            <circle cx="100" cy="100" r="16" fill="#636D72" stroke="#F4EFE4" strokeWidth="3" />
          </g>
        );
      case 'bubujin':
        return (
          <g>
            <rect x="8" y="8" width="184" height="184" fill="#E9E1D0" />
            <g fill="#7C8589" stroke="#F4EFE4" strokeWidth="3">
              <rect x="14" y="14" width="84" height="28" />
              <rect x="102" y="14" width="28" height="84" />
              <rect x="134" y="14" width="52" height="52" fill="#948977" />
              <rect x="14" y="46" width="28" height="84" />
              <rect x="46" y="46" width="52" height="52" fill="#A69C8B" />
              <rect x="134" y="70" width="52" height="28" />
              <rect x="14" y="134" width="52" height="52" fill="#948977" />
              <rect x="46" y="102" width="84" height="28" />
              <rect x="70" y="134" width="28" height="52" />
              <rect x="102" y="134" width="84" height="52" fill="#687276" />
              <rect x="134" y="102" width="52" height="28" fill="#8C9497" />
            </g>
          </g>
        );
      case 'coins':
        return (
          <g>
            <rect x="8" y="8" width="184" height="184" fill="#E3DAC8" />
            {[
              [44, 44],
              [100, 44],
              [156, 44],
              [44, 100],
              [100, 100],
              [156, 100],
              [44, 156],
              [100, 156],
              [156, 156],
            ].map(([cx, cy], idx) => (
              <g key={idx}>
                <circle
                  cx={cx}
                  cy={cy}
                  r="30"
                  fill="none"
                  stroke="#5B656A"
                  strokeWidth="5"
                />
                <circle
                  cx={cx}
                  cy={cy}
                  r="24"
                  fill="#91999C"
                  opacity="0.35"
                />
                <rect
                  x={cx - 8}
                  y={cy - 8}
                  width="16"
                  height="16"
                  fill="#B4A48B"
                  stroke="#424C52"
                  strokeWidth="2.2"
                />
              </g>
            ))}
          </g>
        );
      case 'mat_weave':
        return (
          <g>
            <rect x="8" y="8" width="184" height="184" fill="#ECE4D4" />
            {[0, 1, 2, 3].map((row) =>
              [0, 1, 2, 3].map((col) => {
                const x = 14 + col * 44;
                const y = 14 + row * 44;
                const vertical = (row + col) % 2 === 0;
                return vertical ? (
                  <g key={`${row}-${col}`}>
                    <rect x={x} y={y} width="19" height="40" fill="#768085" stroke="#EFE8DA" strokeWidth="2" />
                    <rect x={x + 21} y={y} width="19" height="40" fill="#8C9497" stroke="#EFE8DA" strokeWidth="2" />
                  </g>
                ) : (
                  <g key={`${row}-${col}`}>
                    <rect x={x} y={y} width="40" height="19" fill="#9E9382" stroke="#EFE8DA" strokeWidth="2" />
                    <rect x={x} y={y + 21} width="40" height="19" fill="#857B6C" stroke="#EFE8DA" strokeWidth="2" />
                  </g>
                );
              }),
            )}
          </g>
        );
      case 'herringbone':
        return (
          <g>
            <rect x="8" y="8" width="184" height="184" fill="#E8DFCE" />
            <g transform="translate(100 100) rotate(45) translate(-120 -120)">
              {[0, 1, 2, 3, 4, 5].map((row) =>
                [0, 1, 2, 3, 4, 5].map((col) => {
                  const x = col * 38;
                  const y = row * 38;
                  const step = (row + col) % 2 === 0;
                  return step ? (
                    <rect
                      key={`${row}-${col}`}
                      x={x}
                      y={y}
                      width="36"
                      height="17"
                      fill="#6D787D"
                      stroke="#EFE8DA"
                      strokeWidth="2"
                    />
                  ) : (
                    <rect
                      key={`${row}-${col}`}
                      x={x}
                      y={y - 10}
                      width="17"
                      height="36"
                      fill="#8F8473"
                      stroke="#EFE8DA"
                      strokeWidth="2"
                    />
                  );
                }),
              )}
            </g>
          </g>
        );
      case 'plum':
        return (
          <g>
            <rect x="8" y="8" width="184" height="184" fill="#DCD3C2" />
            {[
              [58, 60],
              [142, 60],
              [100, 104],
              [58, 144],
              [142, 144],
            ].map(([cx, cy], idx) => (
              <g key={idx} transform={`translate(${cx},${cy})`}>
                {[0, 72, 144, 216, 288].map((deg) => (
                  <ellipse
                    key={deg}
                    cx="0"
                    cy="-12"
                    rx="7"
                    ry="10"
                    transform={`rotate(${deg})`}
                    fill={idx === 2 ? '#A66C64' : '#737D82'}
                    stroke="#EFE9DC"
                    strokeWidth="1.5"
                  />
                ))}
                <circle cx="0" cy="0" r="5" fill="#D5B278" />
              </g>
            ))}
          </g>
        );
      default:
        return (
          <g>
            <rect x="8" y="8" width="184" height="184" fill="#E3DAC8" />
            {[0, 1, 2, 3, 4].map((row) =>
              [0, 1, 2, 3, 4].map((col) => {
                const cx = 22 + col * 38 + (row % 2) * 19;
                const cy = 24 + row * 36;
                return (
                  <path
                    key={`${row}-${col}`}
                    d={`M${cx - 18} ${cy} A18 18 0 0 1 ${cx + 18} ${cy}`}
                    fill="none"
                    stroke={row % 2 === 0 ? '#5D686E' : '#8A7F6E'}
                    strokeWidth="6"
                  />
                );
              }),
            )}
          </g>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 200 200"
      className="h-full w-full select-none"
      role="img"
      aria-label={`花街铺地图式：${pattern.name}`}
    >
      {renderTileArt()}
      {/* Outer flagstone curbing (青石镶边) */}
      <rect
        x="4"
        y="4"
        width="192"
        height="192"
        rx="4"
        fill="none"
        stroke="#4B555B"
        strokeWidth="8"
      />
      <rect
        x="8"
        y="8"
        width="184"
        height="184"
        fill="none"
        stroke="#F4EFE4"
        strokeWidth="1.5"
      />
    </svg>
  );
};

export const PavingSvgGallery: React.FC<PavingSvgGalleryProps> = ({
  patterns,
  onSelectGardenName,
}) => {
  const [selectedId, setSelectedId] = useState<string>(patterns[0]?.id ?? '');

  const activePattern = useMemo(
    () => patterns.find((p) => p.id === selectedId) ?? patterns[0],
    [patterns, selectedId],
  );

  if (!activePattern) {
    return (
      <div className="xuan-card rounded-xl p-8 text-center text-sm text-[#6E787B]">
        正在加载花街铺地谱……
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Highlight Detail Plate */}
      <div className="xuan-card lattice-frame overflow-hidden rounded-2xl p-5 sm:p-7">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <div className="mx-auto aspect-square w-full max-w-[290px] overflow-hidden rounded-xl border border-[#2E3A42]/18 shadow-sm">
              <PavingDiagramSvg pattern={activePattern} />
            </div>
          </div>

          <div className="space-y-4 lg:col-span-8">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="seal-stamp px-2 py-1 text-xs">花街铺地</span>
              <h3 className="font-serif-sc text-2xl font-bold text-[#181F26]">
                {activePattern.name}
              </h3>
              <span className="rounded-full border border-[#4D6E59]/30 bg-[#4D6E59]/10 px-2.5 py-0.5 text-xs text-[#375542]">
                {activePattern.symbolism}
              </span>
            </div>

            <p className="text-sm leading-7 text-[#2E3A42]/90">
              {activePattern.description}
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#2E3A42]/12 bg-[#F6F2E9]/70 p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#6E787B]">
                  <Layers className="h-3.5 w-3.5 text-[#B88B4A]" />
                  传统用料（废瓦碎石巧作）
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {activePattern.materials.map((mat) => (
                    <span
                      key={mat}
                      className="rounded border border-[#2E3A42]/14 bg-[#FBF9F4] px-2 py-0.5 text-xs text-[#181F26]"
                    >
                      {mat}
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#2E3A42]/12 bg-[#F6F2E9]/70 p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#6E787B]">
                  <Droplets className="h-3.5 w-3.5 text-[#5C7F84]" />
                  防滑渗水与营造智慧
                </div>
                <p className="mt-1.5 text-xs leading-6 text-[#2E3A42]">
                  {activePattern.drainageNote}
                </p>
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-medium text-[#6E787B]">
                典范园林实例
              </div>
              <div className="flex flex-wrap gap-2">
                {activePattern.representativeGardens.map((gName) => (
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

      {/* Paving Selector Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {patterns.map((pattern) => {
          const isSelected = pattern.id === activePattern.id;
          return (
            <button
              key={pattern.id}
              type="button"
              onClick={() => setSelectedId(pattern.id)}
              className={`group flex flex-col overflow-hidden rounded-xl border text-left transition-all ${
                isSelected
                  ? 'border-[#A9382C] bg-[#FBF9F4] ring-2 ring-[#A9382C]/20 shadow-md'
                  : 'border-[#2E3A42]/14 bg-[#FBF9F4] hover:border-[#A9382C]/45 hover:shadow-sm'
              }`}
            >
              <div className="aspect-square w-full overflow-hidden border-b border-[#2E3A42]/10 bg-[#EFE9DC] p-2">
                <PavingDiagramSvg pattern={pattern} />
              </div>
              <div className="p-3">
                <div className="font-serif-sc text-sm font-semibold text-[#181F26] group-hover:text-[#A9382C]">
                  {pattern.name}
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] leading-5 text-[#6E787B]">
                  {pattern.symbolism}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
