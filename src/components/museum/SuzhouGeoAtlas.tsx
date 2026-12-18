import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Compass,
  Eye,
  Hammer,
  Layers,
  MapPin,
  Maximize2,
  Star,
  ZoomIn,
} from 'lucide-react';
import type { GardenDistrict, GardenEra, GardenRecord } from '../../types/garden';

const formatEra = (era: GardenEra) =>
  ['宋', '元', '明', '清'].includes(era) ? `${era}代` : era;

/** Collision-free label offsets for dense downtown World Heritage markers in Gusu Zoom */
const GUSU_LABEL_OFFSET: Record<
  string,
  { dx: number; dy: number; anchor: 'start' | 'end' }
> = {
  zhuozhengyuan: { dx: 11, dy: -4, anchor: 'start' },
  shizilin: { dx: 11, dy: 11, anchor: 'start' },
  ouyuan: { dx: -11, dy: 4, anchor: 'end' },
  canglangting: { dx: -11, dy: 5, anchor: 'end' },
  wangshiyuan: { dx: 11, dy: 4, anchor: 'start' },
  yipu: { dx: -11, dy: -2, anchor: 'end' },
  huanxiushanzhuang: { dx: 11, dy: 7, anchor: 'start' },
  liuyuan: { dx: 11, dy: 4, anchor: 'start' },
};

export interface SuzhouGeoAtlasProps {
  gardens: GardenRecord[];
  allGardens: GardenRecord[];
  selectedDistrict: GardenDistrict | 'all';
  onSelectDistrict: (district: GardenDistrict | 'all') => void;
  onOpenTour: (gardenId: string) => void;
  onOpenDeconstruct: (gardenId: string) => void;
  onOpenDossier: (gardenId: string) => void;
  onOpenStudio: (gardenId: string) => void;
}

type MapScope = 'greater' | 'gusu';

interface Bounds {
  minLng: number;
  maxLng: number;
  minLat: number;
  maxLat: number;
}

const GREATER_BOUNDS: Bounds = {
  minLng: 120.22,
  maxLng: 121.20,
  minLat: 30.86,
  maxLat: 31.94,
};

const GUSU_BOUNDS: Bounds = {
  minLng: 120.562,
  maxLng: 120.648,
  minLat: 31.288,
  maxLat: 31.346,
};

const SVG_W = 860;
const SVG_H = 620;
const PAD = 38;

function project(lat: number, lng: number, bounds: Bounds): { x: number; y: number } {
  const nx = (lng - bounds.minLng) / (bounds.maxLng - bounds.minLng);
  const ny = (bounds.maxLat - lat) / (bounds.maxLat - bounds.minLat);
  return {
    x: PAD + nx * (SVG_W - PAD * 2),
    y: PAD + ny * (SVG_H - PAD * 2),
  };
}

interface DistrictAnchor {
  name: GardenDistrict;
  lat: number;
  lng: number;
}

const DISTRICT_ANCHORS: DistrictAnchor[] = [
  { name: '张家港市', lat: 31.83, lng: 120.43 },
  { name: '常熟市', lat: 31.73, lng: 120.73 },
  { name: '太仓市', lat: 31.51, lng: 121.05 },
  { name: '相城区', lat: 31.49, lng: 120.62 },
  { name: '虎丘区', lat: 31.38, lng: 120.46 },
  { name: '姑苏区', lat: 31.225, lng: 120.618 },
  { name: '工业园区', lat: 31.34, lng: 120.80 },
  { name: '昆山市', lat: 31.28, lng: 120.99 },
  { name: '吴中区', lat: 31.17, lng: 120.38 },
  { name: '吴江区', lat: 31.00, lng: 120.63 },
];

export const SuzhouGeoAtlas: React.FC<SuzhouGeoAtlasProps> = ({
  gardens,
  allGardens,
  selectedDistrict,
  onSelectDistrict,
  onOpenTour,
  onOpenDeconstruct,
  onOpenDossier,
  onOpenStudio,
}) => {
  const [scope, setScope] = useState<MapScope>('greater');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>(
    () =>
      gardens.find((g) => g.isWorldHeritage)?.id ??
      gardens[0]?.id ??
      allGardens[0]?.id ??
      '',
  );

  const bounds = scope === 'greater' ? GREATER_BOUNDS : GUSU_BOUNDS;

  const districtCounts = useMemo(() => {
    const map: Partial<Record<GardenDistrict, number>> = {};
    for (const g of allGardens) {
      map[g.district] = (map[g.district] ?? 0) + 1;
    }
    return map;
  }, [allGardens]);

  const plottedPoints = useMemo(() => {
    return gardens
      .map((g) => {
        const pt = project(g.coordinates.lat, g.coordinates.lng, bounds);
        const inside =
          pt.x >= 10 && pt.x <= SVG_W - 10 && pt.y >= 10 && pt.y <= SVG_H - 10;
        return { garden: g, ...pt, inside };
      })
      .filter((p) => p.inside)
      // Sort so World Heritage and selected markers paint on top
      .sort((a, b) => {
        const score = (g: GardenRecord) =>
          (g.id === selectedId ? 100 : 0) +
          (g.isWorldHeritage ? 20 : 0) +
          (g.isFlagship ? 10 : 0);
        return score(a.garden) - score(b.garden);
      });
  }, [gardens, bounds, selectedId]);

  const inspectedGarden = useMemo(
    () =>
      gardens.find((g) => g.id === selectedId) ??
      allGardens.find((g) => g.id === selectedId) ??
      gardens[0] ??
      null,
    [gardens, allGardens, selectedId],
  );

  const hoveredPoint = useMemo(
    () => plottedPoints.find((p) => p.garden.id === hoveredId) ?? null,
    [plottedPoints, hoveredId],
  );

  // Project geographic water landmarks for Greater Suzhou
  const taihuPath = useMemo(() => {
    const pts: Array<[number, number]> = [
      [31.34, 120.22],
      [31.26, 120.38],
      [31.19, 120.47],
      [31.12, 120.46],
      [31.05, 120.40],
      [30.98, 120.45],
      [30.90, 120.40],
      [30.86, 120.22],
    ];
    return (
      pts
        .map(([lat, lng], i) => {
          const p = project(lat, lng, GREATER_BOUNDS);
          return `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        })
        .join(' ') + ' Z'
    );
  }, []);

  const yangchengCenter = project(31.43, 120.78, GREATER_BOUNDS);
  const jinjiCenter = project(31.31, 120.71, GREATER_BOUNDS);
  const canalPath = useMemo(() => {
    const pts: Array<[number, number]> = [
      [31.52, 120.38],
      [31.38, 120.52],
      [31.31, 120.59],
      [31.22, 120.63],
      [31.10, 120.64],
      [30.92, 120.60],
    ];
    return pts
      .map(([lat, lng], i) => {
        const p = project(lat, lng, GREATER_BOUNDS);
        return `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(' ');
  }, []);

  const yangtzePath = useMemo(() => {
    const pts: Array<[number, number]> = [
      [31.94, 120.30],
      [31.89, 120.62],
      [31.78, 120.88],
      [31.62, 121.10],
      [31.48, 121.22],
    ];
    return pts
      .map(([lat, lng], i) => {
        const p = project(lat, lng, GREATER_BOUNDS);
        return `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(' ');
  }, []);

  // Ancient Gusu city moat rectangle in Gusu Zoom coordinates
  const gusuMoat = useMemo(() => {
    const nw = project(31.329, 120.604, GUSU_BOUNDS);
    const se = project(31.295, 120.638, GUSU_BOUNDS);
    return {
      x: nw.x,
      y: nw.y,
      w: se.x - nw.x,
      h: se.y - nw.y,
    };
  }, []);

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* Main Interactive SVG Map Canvas */}
      <div className="xuan-card lattice-frame overflow-hidden rounded-2xl xl:col-span-8">
        {/* Map Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2E3A42]/12 bg-[#F4EFE4]/85 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="seal-stamp px-2 py-0.5 text-xs">舆图</span>
            <div>
              <h3 className="font-serif-sc text-sm font-bold text-[#181F26]">
                {scope === 'greater'
                  ? '姑苏全域名园分布舆图（太湖 · 运河 · 十区县）'
                  : '姑苏古城护城河核心区名园特写图'}
              </h3>
              <p className="text-[11px] text-[#6E787B]">
                当前视野绘出 <strong className="text-[#181F26]">{plottedPoints.length}</strong> 座园林（按真实经纬度投影）
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setScope('greater')}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                scope === 'greater'
                  ? 'bg-[#181F26] text-[#F6F2E9]'
                  : 'border border-[#2E3A42]/16 bg-[#FBF9F4] text-[#2E3A42] hover:bg-[#EFE9DC]'
              }`}
            >
              <Maximize2 className="h-3.5 w-3.5" />
              苏州全域
            </button>
            <button
              type="button"
              onClick={() => setScope('gusu')}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                scope === 'gusu'
                  ? 'bg-[#A9382C] text-[#F6F2E9]'
                  : 'border border-[#2E3A42]/16 bg-[#FBF9F4] text-[#2E3A42] hover:bg-[#EFE9DC]'
              }`}
            >
              <ZoomIn className="h-3.5 w-3.5" />
              姑苏古城特写
            </button>
          </div>
        </div>

        {/* SVG Jiangnan Cartographic Canvas */}
        <div className="relative bg-[#F2ECE0]">
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="h-auto w-full select-none"
            role="img"
            aria-label="苏州108座园林地理舆图"
          >
            <defs>
              <radialGradient id="atlas-water-grad" cx="40%" cy="50%" r="65%">
                <stop offset="0%" stopColor="#B8D0D1" />
                <stop offset="100%" stopColor="#8EB0B3" />
              </radialGradient>
              <pattern
                id="atlas-grid"
                width="48"
                height="48"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 48 0 L 0 0 0 48"
                  fill="none"
                  stroke="rgba(46,58,66,0.06)"
                  strokeWidth="1"
                />
              </pattern>
            </defs>

            {/* Parchment base + subtle Song cartography grid */}
            <rect width={SVG_W} height={SVG_H} fill="#F3EDE0" />
            <rect width={SVG_W} height={SVG_H} fill="url(#atlas-grid)" />

            {scope === 'greater' ? (
              <g>
                {/* Yangtze River northern edge */}
                <path
                  d={yangtzePath}
                  fill="none"
                  stroke="#9AB8BC"
                  strokeWidth="18"
                  strokeLinecap="round"
                  opacity="0.55"
                />
                <text
                  x="610"
                  y="78"
                  fontSize="12"
                  fill="#4A6D73"
                  fontFamily="var(--font-serif-sc)"
                  letterSpacing="6"
                >
                  长江水道
                </text>

                {/* Taihu Lake */}
                <path
                  d={taihuPath}
                  fill="url(#atlas-water-grad)"
                  stroke="#6D9196"
                  strokeWidth="1.8"
                  opacity="0.72"
                />
                <text
                  x="112"
                  y="495"
                  fontSize="18"
                  fontWeight="600"
                  fill="#375A60"
                  fontFamily="var(--font-serif-sc)"
                  letterSpacing="8"
                >
                  太 湖
                </text>
                <text x="108" y="514" fontSize="10" fill="#4E7075">
                  东山 · 西山（太湖石产地）
                </text>

                {/* Yangcheng Lake */}
                <ellipse
                  cx={yangchengCenter.x}
                  cy={yangchengCenter.y}
                  rx="48"
                  ry="28"
                  fill="#A5C3C6"
                  stroke="#6D9196"
                  strokeWidth="1.2"
                  opacity="0.7"
                />
                <text
                  x={yangchengCenter.x}
                  y={yangchengCenter.y + 4}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#3B5D63"
                  fontFamily="var(--font-serif-sc)"
                >
                  阳澄湖
                </text>

                {/* Jinji & Dushu Lakes */}
                <ellipse
                  cx={jinjiCenter.x}
                  cy={jinjiCenter.y}
                  rx="22"
                  ry="16"
                  fill="#A5C3C6"
                  stroke="#6D9196"
                  strokeWidth="1"
                  opacity="0.72"
                />
                <text
                  x={jinjiCenter.x + 2}
                  y={jinjiCenter.y + 26}
                  textAnchor="middle"
                  fontSize="9.5"
                  fill="#3B5D63"
                >
                  金鸡湖
                </text>

                {/* Grand Canal */}
                <path
                  d={canalPath}
                  fill="none"
                  stroke="#6D9196"
                  strokeWidth="4.5"
                  strokeDasharray="10 4"
                  opacity="0.72"
                />
                <text
                  x="306"
                  y="455"
                  fontSize="10"
                  fill="#4A6D73"
                  transform="rotate(64 306 455)"
                >
                  京杭大运河
                </text>

                {/* Stylized Gusu Ancient Moat Callout Box */}
                {(() => {
                  const pt = project(31.315, 120.618, GREATER_BOUNDS);
                  return (
                    <g
                      className="cursor-pointer"
                      onClick={() => setScope('gusu')}
                    >
                      <rect
                        x={pt.x - 36}
                        y={pt.y - 26}
                        width="72"
                        height="52"
                        rx="6"
                        fill="rgba(169,56,44,0.06)"
                        stroke="#A9382C"
                        strokeWidth="1.4"
                        strokeDasharray="4 3"
                      />
                      <text
                        x={pt.x}
                        y={pt.y - 31}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="600"
                        fill="#A9382C"
                      >
                        点击放大古城 ↗
                      </text>
                    </g>
                  );
                })()}
              </g>
            ) : (
              /* Ancient Gusu City Moat Zoom View */
              <g>
                {/* Moat outer water ring (姑苏护城河) */}
                <rect
                  x={gusuMoat.x}
                  y={gusuMoat.y}
                  width={gusuMoat.w}
                  height={gusuMoat.h}
                  rx="16"
                  fill="rgba(251,249,244,0.55)"
                  stroke="#7EA3A8"
                  strokeWidth="14"
                  opacity="0.72"
                />
                <rect
                  x={gusuMoat.x + 8}
                  y={gusuMoat.y + 8}
                  width={gusuMoat.w - 16}
                  height={gusuMoat.h - 16}
                  rx="10"
                  fill="none"
                  stroke="rgba(46,58,66,0.2)"
                  strokeWidth="1"
                  strokeDasharray="6 4"
                />

                {/* Historic Inner Canals (平江河 & 干将河 & 山塘河) */}
                <line
                  x1={gusuMoat.x + gusuMoat.w * 0.52}
                  y1={gusuMoat.y}
                  x2={gusuMoat.x + gusuMoat.w * 0.52}
                  y2={gusuMoat.y + gusuMoat.h}
                  stroke="rgba(46,58,66,0.14)"
                  strokeWidth="2"
                />
                <line
                  x1={gusuMoat.x + gusuMoat.w * 0.78}
                  y1={gusuMoat.y}
                  x2={gusuMoat.x + gusuMoat.w * 0.78}
                  y2={gusuMoat.y + gusuMoat.h}
                  stroke="#8EB0B3"
                  strokeWidth="3"
                  opacity="0.6"
                />
                <line
                  x1={gusuMoat.x}
                  y1={gusuMoat.y + gusuMoat.h * 0.48}
                  x2={gusuMoat.x + gusuMoat.w}
                  y2={gusuMoat.y + gusuMoat.h * 0.48}
                  stroke="#8EB0B3"
                  strokeWidth="3.5"
                  opacity="0.65"
                />
                {/* Shantang Canal towards Tiger Hill */}
                <path
                  d={`M ${gusuMoat.x} ${gusuMoat.y + 90} L ${gusuMoat.x - 210} ${gusuMoat.y - 46}`}
                  stroke="#8EB0B3"
                  strokeWidth="5"
                  opacity="0.6"
                />

                {/* Historic City Gates & Landmarks */}
                <text x={gusuMoat.x + gusuMoat.w * 0.52} y={gusuMoat.y - 14} textAnchor="middle" fontSize="11" fill="#4A6D73" fontFamily="var(--font-serif-sc)">
                  齐门 · 护城河北岸
                </text>
                <text x={gusuMoat.x + gusuMoat.w * 0.52} y={gusuMoat.y + gusuMoat.h + 24} textAnchor="middle" fontSize="11" fill="#4A6D73" fontFamily="var(--font-serif-sc)">
                  盘门 · 沧浪护城河
                </text>
                <text x={gusuMoat.x - 16} y={gusuMoat.y + 96} textAnchor="end" fontSize="11" fill="#4A6D73" fontFamily="var(--font-serif-sc)">
                  阊门 · 山塘河
                </text>
                <text x={gusuMoat.x + gusuMoat.w + 14} y={gusuMoat.y + 115} textAnchor="start" fontSize="11" fill="#4A6D73" fontFamily="var(--font-serif-sc)">
                  娄门 · 平江片区
                </text>
                <text x={gusuMoat.x - 180} y={gusuMoat.y - 54} textAnchor="middle" fontSize="11" fontWeight="600" fill="#375542" fontFamily="var(--font-serif-sc)">
                  虎丘山 · 拥翠山庄
                </text>
              </g>
            )}

            {/* Plotted Garden Markers (base layer: non-selected/non-hovered first) */}
            {plottedPoints
              .filter(
                (p) =>
                  p.garden.id !== inspectedGarden?.id &&
                  p.garden.id !== hoveredId,
              )
              .map(({ garden, x, y }) => {
                const isHeritage = garden.isWorldHeritage;
                const offset = GUSU_LABEL_OFFSET[garden.id] ?? {
                  dx: 11,
                  dy: 4,
                  anchor: 'start' as const,
                };

                return (
                  <g
                    key={garden.id}
                    transform={`translate(${x}, ${y})`}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredId(garden.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={() => setSelectedId(garden.id)}
                  >
                    {isHeritage ? (
                      <g>
                        <circle
                          r={6.8}
                          fill="#A9382C"
                          stroke="#FBF9F4"
                          strokeWidth="2"
                        />
                        <circle r="2.2" fill="#F1D59B" />
                        {scope === 'gusu' && (
                          <text
                            x={offset.dx}
                            y={offset.dy}
                            textAnchor={offset.anchor}
                            fontSize="11"
                            fontWeight="700"
                            fill="#181F26"
                            stroke="#F6F2E9"
                            strokeWidth="3.2"
                            paintOrder="stroke"
                            fontFamily="var(--font-serif-sc)"
                          >
                            {garden.name}
                          </text>
                        )}
                      </g>
                    ) : garden.isFlagship ? (
                      <circle
                        r={5}
                        fill="#4D6E59"
                        stroke="#FBF9F4"
                        strokeWidth="1.5"
                      />
                    ) : (
                      <circle
                        r={3.8}
                        fill="#B88B4A"
                        stroke="#FBF9F4"
                        strokeWidth="1.2"
                        opacity={0.88}
                      />
                    )}
                  </g>
                );
              })}

            {/* District Region Pills rendered ABOVE non-selected dots in Greater Suzhou view */}
            {scope === 'greater' && (
              <g>
                {DISTRICT_ANCHORS.filter(
                  (d) => (districtCounts[d.name] ?? 0) > 0,
                ).map((d) => {
                  const p = project(d.lat, d.lng, GREATER_BOUNDS);
                  const count = districtCounts[d.name] ?? 0;
                  const active = selectedDistrict === d.name;
                  return (
                    <g
                      key={d.name}
                      transform={`translate(${p.x}, ${p.y})`}
                      className="cursor-pointer"
                      onClick={() =>
                        onSelectDistrict(active ? 'all' : d.name)
                      }
                    >
                      <rect
                        x="-36"
                        y="-10.5"
                        width="72"
                        height="21"
                        rx="10.5"
                        fill={active ? '#181F26' : 'rgba(251,249,244,0.94)'}
                        stroke={active ? '#181F26' : 'rgba(46,58,66,0.28)'}
                        strokeWidth="1"
                      />
                      <text
                        x="0"
                        y="3.5"
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="600"
                        fill={active ? '#F6F2E9' : '#181F26'}
                        fontFamily="var(--font-serif-sc)"
                      >
                        {d.name.replace('市', '').replace('区', '')} ({count})
                      </text>
                    </g>
                  );
                })}
              </g>
            )}

            {/* Top Layer: Selected & Hovered Garden Markers always crisp on top */}
            {plottedPoints
              .filter(
                (p) =>
                  p.garden.id === inspectedGarden?.id ||
                  p.garden.id === hoveredId,
              )
              .map(({ garden, x, y }) => {
                const isSelected = garden.id === inspectedGarden?.id;
                const isHeritage = garden.isWorldHeritage;
                const defaultAnchor = x > SVG_W - 140 ? 'end' : 'start';
                const offset = GUSU_LABEL_OFFSET[garden.id] ?? {
                  dx: defaultAnchor === 'end' ? -11 : 11,
                  dy: 4,
                  anchor: defaultAnchor,
                };

                return (
                  <g
                    key={`top-${garden.id}`}
                    transform={`translate(${x}, ${y})`}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredId(garden.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={() => setSelectedId(garden.id)}
                  >
                    <circle
                      r={isHeritage ? 15 : 11.5}
                      fill={isHeritage || isSelected ? '#A9382C' : '#4D6E59'}
                      opacity="0.22"
                    />
                    <circle
                      r={isHeritage ? 8.5 : isSelected ? 6.5 : 5.5}
                      fill={isHeritage || isSelected ? '#A9382C' : '#4D6E59'}
                      stroke="#FBF9F4"
                      strokeWidth="2"
                    />
                    {isHeritage && <circle r="2.2" fill="#F1D59B" />}
                    <text
                      x={offset.dx}
                      y={offset.dy}
                      textAnchor={offset.anchor}
                      fontSize="11.5"
                      fontWeight="700"
                      fill="#181F26"
                      stroke="#F6F2E9"
                      strokeWidth="3.5"
                      paintOrder="stroke"
                      fontFamily="var(--font-serif-sc)"
                    >
                      {garden.name}
                    </text>
                  </g>
                );
              })}

            {/* Compass Rose (指南针印) */}
            <g transform={`translate(${SVG_W - 58}, ${SVG_H - 58})`}>
              <circle r="22" fill="rgba(251,249,244,0.86)" stroke="rgba(46,58,66,0.22)" />
              <path d="M0 -15 L4 0 L0 15 L-4 0 Z" fill="#A9382C" />
              <path d="M0 0 L4 0 L0 15 L-4 0 Z" fill="#2E3A42" />
              <text x="0" y="-17" textAnchor="middle" fontSize="9" fontWeight="700" fill="#A9382C">
                北
              </text>
            </g>
          </svg>

          {/* Hover Floating Preview Card */}
          {hoveredPoint && hoveredPoint.garden.id !== inspectedGarden?.id && (
            <div
              className="pointer-events-none absolute z-20 w-56 rounded-xl border border-[#2E3A42]/18 bg-[#181F26]/92 p-3 text-[#F6F2E9] shadow-lg backdrop-blur-md"
              style={{
                left: `${Math.min(72, Math.max(4, (hoveredPoint.x / SVG_W) * 100))}%`,
                top: `${Math.min(75, Math.max(6, (hoveredPoint.y / SVG_H) * 100))}%`,
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-serif-sc text-sm font-bold">
                  {hoveredPoint.garden.name}
                </span>
                <span className="rounded bg-[#B88B4A]/25 px-1.5 py-0.5 text-[10px] text-[#F1D59B]">
                  {formatEra(hoveredPoint.garden.era)}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-[#F6F2E9]/75">
                {hoveredPoint.garden.district} · 第{hoveredPoint.garden.batch}批名录
              </div>
              <p className="mt-1 line-clamp-2 text-[11px] text-[#E5B977]">
                {hoveredPoint.garden.tagline}
              </p>
            </div>
          )}

          {/* Legend Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#2E3A42]/12 bg-[#FBF9F4]/90 px-4 py-2.5 text-[11px] text-[#2E3A42]">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-full border border-white bg-[#A9382C]" />
                世界文化遗产九大名园
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full border border-white bg-[#4D6E59]" />
                历代古典名园典藏
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full border border-white bg-[#B88B4A]" />
                《苏州园林名录》园林
              </span>
            </div>
            {selectedDistrict !== 'all' && (
              <button
                type="button"
                onClick={() => onSelectDistrict('all')}
                className="inline-flex min-h-6 items-center text-[#A9382C] underline-offset-2 hover:underline"
              >
                当前聚焦：{selectedDistrict}（点击查看全域）
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Right Click-to-Inspect Side Panel */}
      <aside className="xuan-card flex flex-col justify-between rounded-2xl p-5 xl:col-span-4">
        {inspectedGarden ? (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {inspectedGarden.isWorldHeritage ? (
                  <span className="seal-stamp inline-flex items-center gap-1 px-2 py-0.5 text-[11px]">
                    <Star className="h-3 w-3 fill-[#F1D59B] text-[#F1D59B]" />
                    世界文化遗产
                  </span>
                ) : (
                  <span className="seal-stamp-outline px-2 py-0.5 text-[11px]">
                    {inspectedGarden.heritageLevel}
                  </span>
                )}
                <span className="rounded bg-[#EFE9DC] px-2 py-0.5 text-[11px] text-[#2E3A42]">
                  第{inspectedGarden.batch}批名录
                </span>
              </div>
              <Compass className="h-4 w-4 text-[#B88B4A]" />
            </div>

            <div>
              <h4 className="font-serif-sc text-2xl font-bold text-[#181F26]">
                {inspectedGarden.name}
              </h4>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#6E787B]">
                <span>{formatEra(inspectedGarden.era)}</span>
                <span>·</span>
                <span>{inspectedGarden.district}</span>
                <span>·</span>
                <span>{inspectedGarden.areaSqm.toLocaleString()} ㎡</span>
              </div>
            </div>

            <p className="font-serif-sc text-sm font-medium text-[#A9382C]">
              「{inspectedGarden.tagline}」
            </p>
            <p className="text-xs leading-6 text-[#2E3A42]/88">
              {inspectedGarden.summary}
            </p>

            {/* Spatial Ratio Mini-Bar */}
            <div className="rounded-xl border border-[#2E3A42]/12 bg-[#F6F2E9]/85 p-3.5">
              <div className="mb-2 flex items-center justify-between text-[11px]">
                <span className="font-medium text-[#181F26]">
                  格局：{inspectedGarden.spatialArchetype}
                </span>
                <span className="text-[#6E787B]">
                  石材：{inspectedGarden.rockeryType}
                </span>
              </div>
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#2E3A42]/10">
                <div
                  style={{ width: `${inspectedGarden.ratios.water}%`, backgroundColor: '#5C7F84' }}
                  title={`水体 ${inspectedGarden.ratios.water}%`}
                />
                <div
                  style={{ width: `${inspectedGarden.ratios.architecture}%`, backgroundColor: '#A9382C' }}
                  title={`建筑 ${inspectedGarden.ratios.architecture}%`}
                />
                <div
                  style={{ width: `${inspectedGarden.ratios.greenery}%`, backgroundColor: '#4D6E59' }}
                  title={`花木 ${inspectedGarden.ratios.greenery}%`}
                />
                <div
                  style={{ width: `${inspectedGarden.ratios.rockery}%`, backgroundColor: '#B88B4A' }}
                  title={`叠山 ${inspectedGarden.ratios.rockery}%`}
                />
              </div>
              <div className="mt-2 grid grid-cols-4 text-center text-[10px] text-[#6E787B]">
                <span>水 {inspectedGarden.ratios.water}%</span>
                <span>建 {inspectedGarden.ratios.architecture}%</span>
                <span>绿 {inspectedGarden.ratios.greenery}%</span>
                <span>山 {inspectedGarden.ratios.rockery}%</span>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-xl bg-[#F6F2E9]/65 px-3 py-2.5 text-xs text-[#2E3A42]">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A9382C]" />
              <div>
                <div>{inspectedGarden.address}</div>
                <div className="mt-0.5 text-[10px] text-[#6E787B]">
                  {inspectedGarden.coordinates.lat.toFixed(4)}°N,{' '}
                  {inspectedGarden.coordinates.lng.toFixed(4)}°E ·{' '}
                  {inspectedGarden.openStatus}
                </div>
              </div>
            </div>

            {/* 4 Quick Museum Actions */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => onOpenTour(inspectedGarden.id)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#181F26] px-3 py-2.5 text-xs font-medium text-[#F6F2E9] transition-colors hover:bg-[#A9382C]"
              >
                <Eye className="h-3.5 w-3.5" />
                3D 游览
              </button>
              <button
                type="button"
                onClick={() => onOpenDeconstruct(inspectedGarden.id)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#A9382C]/40 bg-[#A9382C]/8 px-3 py-2.5 text-xs font-medium text-[#A9382C] transition-colors hover:bg-[#A9382C] hover:text-white"
              >
                <Layers className="h-3.5 w-3.5" />
                建筑拆解
              </button>
              <button
                type="button"
                onClick={() => onOpenDossier(inspectedGarden.id)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#2E3A42]/18 bg-[#FBF9F4] px-3 py-2.5 text-xs font-medium text-[#181F26] transition-colors hover:border-[#181F26]"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#B88B4A]" />
                八维图志
              </button>
              <button
                type="button"
                onClick={() => onOpenStudio(inspectedGarden.id)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#4D6E59]/40 bg-[#4D6E59]/10 px-3 py-2.5 text-xs font-medium text-[#355542] transition-colors hover:bg-[#4D6E59] hover:text-white"
              >
                <Hammer className="h-3.5 w-3.5" />
                DIY 改建
              </button>
            </div>
          </div>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-[#6E787B]">
            点击左侧舆图上的任意坐标点查看园林详情
          </div>
        )}

        {/* Quick World Heritage Jump Chips */}
        <div className="mt-5 border-t border-[#2E3A42]/10 pt-3.5">
          <div className="mb-2 text-[11px] font-medium text-[#6E787B]">
            快速定位 · 世遗九园
          </div>
          <div className="flex flex-wrap gap-1.5">
            {allGardens
              .filter((g) => g.isWorldHeritage)
              .map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedId(g.id)}
                  className={`inline-flex min-h-6 items-center justify-center rounded-md px-2 py-1 text-[11px] transition-colors ${
                    inspectedGarden?.id === g.id
                      ? 'bg-[#A9382C] font-medium text-white'
                      : 'border border-[#2E3A42]/14 bg-[#F6F2E9] text-[#2E3A42] hover:border-[#A9382C]'
                  }`}
                >
                  {g.name}
                </button>
              ))}
          </div>
        </div>
      </aside>
    </div>
  );
};
