import React, { useMemo, useState } from 'react';
import { BookOpen, Eye, Hammer, Layers, ScrollText, Star } from 'lucide-react';
import type { GardenEra, GardenRecord } from '../../types/garden';

const formatEra = (era: GardenEra) =>
  ['宋', '元', '明', '清'].includes(era) ? `${era}代` : era;

export interface GardenTimelineProps {
  gardens: GardenRecord[];
  onOpenTour: (gardenId: string) => void;
  onOpenDeconstruct: (gardenId: string) => void;
  onOpenDossier: (gardenId: string) => void;
  onOpenStudio: (gardenId: string) => void;
}

interface EraChapterMeta {
  era: GardenEra;
  span: string;
  headline: string;
  aesthetic: string;
  accent: string;
}

const ERA_CHAPTERS: EraChapterMeta[] = [
  {
    era: '三国',
    span: '公元 220–280（东吴赤乌年间）',
    headline: '古塔肇始 · 吴郡佛刹',
    aesthetic:
      '东吴赤乌年间始建报恩寺（北寺塔），高塔凌云、塔影映池，成为姑苏古城延续近千八百年的天际地标与古典园林远借之母本。',
    accent: '#635147',
  },
  {
    era: '南北朝',
    span: '公元 420–589（南朝齐梁名刹）',
    headline: '禅林初开 · 钟声古柏',
    aesthetic:
      '南朝齐梁兴建兴福禅寺、寒山寺与保圣寺，「曲径通幽处，禅房花木深」与枫桥夜泊钟声、古刹经幢古木，开启江南寺观山林园林先声。',
    accent: '#4E6B73',
  },
  {
    era: '宋',
    span: '公元 960–1279',
    headline: '写意山水 · 借景自然',
    aesthetic:
      '宋代文人崇尚清空疏朗的山水画境，以沧浪亭「未入园门先见水」为肇端，开创苏州古典园林以复廊借景、顺应自然之先河。',
    accent: '#5C7F84',
  },
  {
    era: '元',
    span: '公元 1271–1368',
    headline: '禅意叠石 · 湖石迷宫',
    aesthetic:
      '元代文人隐逸风盛，禅宗画意入园，以狮子林高僧天如禅师叠砌大型太湖石假山群闻名天下，倪瓒等元四家共参园画。',
    accent: '#6E787B',
  },
  {
    era: '明',
    span: '公元 1368–1644',
    headline: '吴门画派 · 大雅舒朗',
    aesthetic:
      '明中叶吴门画派与香山帮匠艺交融，计成著《园冶》、文震亨撰《长物志》；拙政园、留园、艺圃相继落成，奠定江南私家园林巅峰典范。',
    accent: '#A9382C',
  },
  {
    era: '清',
    span: '公元 1644–1912',
    headline: '曲折精微 · 小中见大',
    aesthetic:
      '清代城市宅地渐密，造园转趋精巧细腻、咫尺山林：网师园「少而精」、环秀山庄戈裕良叠山、耦园双园并置、退思园贴水横构、怡园博采众长。',
    accent: '#B88B4A',
  },
  {
    era: '民国',
    span: '公元 1912–1949',
    headline: '古韵新声 · 中西融通',
    aesthetic:
      '近代实业家与文化名流营建私园，保留苏式亭廊叠石筋骨，兼融西式洋楼、玻璃花窗与宽敞草坪，启园、朴园、天香小筑与雕花楼各呈雅致。',
    accent: '#7A5440',
  },
  {
    era: '现代',
    span: '公元 1949–今',
    headline: '薪火传续 · 当代苏园',
    aesthetic:
      '从贝聿铭「中而新、苏而新」的苏州博物馆片石假山，到静思园、太湖园博与遍布全域的新苏式名园，千年造园基因在当代焕发新生。',
    accent: '#4D6E59',
  },
];

function parseSortableYear(foundedYear: string, era: GardenEra): number {
  const match = foundedYear.match(/\d{3,4}/);
  if (match) return Number(match[0]);
  const defaults: Record<GardenEra, number> = {
    三国: 238,
    南北朝: 502,
    宋: 1050,
    元: 1345,
    明: 1550,
    清: 1780,
    民国: 1928,
    现代: 1995,
  };
  return defaults[era];
}

export const GardenTimeline: React.FC<GardenTimelineProps> = ({
  gardens,
  onOpenTour,
  onOpenDeconstruct,
  onOpenDossier,
  onOpenStudio,
}) => {
  const [focusedEra, setFocusedEra] = useState<GardenEra | 'all'>('all');

  const groupedByEra = useMemo(() => {
    const map = new Map<GardenEra, GardenRecord[]>();
    for (const ch of ERA_CHAPTERS) {
      map.set(ch.era, []);
    }
    for (const g of gardens) {
      const list = map.get(g.era);
      if (list) list.push(g);
    }
    for (const [era, list] of map.entries()) {
      list.sort((a, b) => {
        const ya = parseSortableYear(a.foundedYear, era);
        const yb = parseSortableYear(b.foundedYear, era);
        if (ya !== yb) return ya - yb;
        return Number(b.isWorldHeritage) - Number(a.isWorldHeritage);
      });
    }
    return map;
  }, [gardens]);

  const visibleChapters = useMemo(() => {
    return ERA_CHAPTERS.filter((ch) => {
      if (focusedEra !== 'all' && ch.era !== focusedEra) return false;
      return (groupedByEra.get(ch.era)?.length ?? 0) > 0;
    });
  }, [focusedEra, groupedByEra]);

  return (
    <div className="space-y-6">
      {/* Millennium Scroll Era Ribbon */}
      <div className="xuan-card lattice-frame rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="seal-stamp px-2 py-0.5 text-xs">长卷</span>
            <div>
              <h3 className="font-serif-sc text-base font-bold text-[#181F26]">
                姑苏造园千年时空长卷（三国赤乌 238 — 当代）
              </h3>
              <p className="text-xs text-[#6E787B]">
                纵览八大历史时期苏州园林审美演进脉络，共呈现 {gardens.length} 座名录园林
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setFocusedEra('all')}
              className={`inline-flex min-h-6 items-center justify-center rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                focusedEra === 'all'
                  ? 'bg-[#181F26] text-[#F6F2E9]'
                  : 'border border-[#2E3A42]/15 bg-[#FBF9F4] text-[#2E3A42] hover:bg-[#EFE9DC]'
              }`}
            >
              全部朝代 ({gardens.length})
            </button>
            {ERA_CHAPTERS.map((ch) => {
              const count = groupedByEra.get(ch.era)?.length ?? 0;
              if (count === 0) return null;
              const active = focusedEra === ch.era;
              return (
                <button
                  key={ch.era}
                  type="button"
                  onClick={() => setFocusedEra(active ? 'all' : ch.era)}
                  className={`inline-flex min-h-6 items-center justify-center rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'text-[#F6F2E9]'
                      : 'border border-[#2E3A42]/15 bg-[#FBF9F4] text-[#2E3A42] hover:bg-[#EFE9DC]'
                  }`}
                  style={active ? { backgroundColor: ch.accent } : undefined}
                >
                  {formatEra(ch.era)} ({count})
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Chronological Era Sections */}
      <div className="relative space-y-8 pl-4 sm:pl-8">
        {/* Continuous Vertical Ink Spine */}
        <div className="pointer-events-none absolute bottom-4 left-1.5 top-4 w-0.5 bg-gradient-to-b from-[#5C7F84] via-[#A9382C] to-[#4D6E59] sm:left-3.5" />

        {visibleChapters.map((ch) => {
          const eraGardens = groupedByEra.get(ch.era) ?? [];
          return (
            <section key={ch.era} className="relative space-y-4">
              {/* Era Node Marker */}
              <div
                className={`absolute -left-[22px] top-4 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#F6F2E9] font-bold text-white shadow-sm sm:-left-[30px] sm:h-7 sm:w-7 ${
                  ch.era.length > 1 ? 'text-[9px]' : 'text-[11px]'
                }`}
                style={{ backgroundColor: ch.accent }}
              >
                {ch.era === '南北朝' ? '南朝' : ch.era}
              </div>

              {/* Era Narrative Banner */}
              <div className="xuan-card rounded-2xl p-4 sm:p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h4 className="font-serif-sc text-xl font-bold text-[#181F26]">
                      {formatEra(ch.era)}园林 · {ch.headline}
                    </h4>
                    <span className="rounded-full bg-[#EFE9DC] px-2.5 py-0.5 text-[11px] text-[#6E787B]">
                      {ch.span}
                    </span>
                  </div>
                  <span className="flex items-center gap-1 text-xs font-medium text-[#2E3A42]">
                    <ScrollText className="h-3.5 w-3.5 text-[#B88B4A]" />
                    本时期收录 {eraGardens.length} 座
                  </span>
                </div>
                <p className="mt-2 text-xs leading-6 text-[#2E3A42]/88 sm:text-sm">
                  {ch.aesthetic}
                </p>
              </div>

              {/* Chronological Cards Grid */}
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                {eraGardens.map((g) => (
                  <article
                    key={g.id}
                    className="xuan-card flex flex-col justify-between rounded-xl p-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className="rounded px-2 py-0.5 text-[11px] font-medium text-white"
                          style={{ backgroundColor: ch.accent }}
                        >
                          {g.foundedYear}
                        </span>
                        {g.isWorldHeritage ? (
                          <span className="seal-stamp inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px]">
                            <Star className="h-2.5 w-2.5 fill-[#F1D59B] text-[#F1D59B]" />
                            世遗
                          </span>
                        ) : (
                          <span className="rounded bg-[#EFE9DC] px-1.5 py-0.5 text-[10px] text-[#6E787B]">
                            第{g.batch}批 · {g.district}
                          </span>
                        )}
                      </div>

                      <div className="flex items-baseline justify-between gap-2">
                        <h5 className="font-serif-sc text-lg font-bold text-[#181F26]">
                          {g.name}
                        </h5>
                        <span className="text-[11px] text-[#6E787B]">
                          {g.spatialArchetype}
                        </span>
                      </div>

                      <p className="font-serif-sc text-xs font-medium text-[#A9382C]">
                        {g.tagline}
                      </p>
                      <p className="line-clamp-2 text-xs leading-5 text-[#2E3A42]/82">
                        {g.summary}
                      </p>
                    </div>

                    <div className="mt-3.5 flex items-center justify-between gap-1 border-t border-[#2E3A42]/10 pt-2.5">
                      <button
                        type="button"
                        onClick={() => onOpenTour(g.id)}
                        className="inline-flex min-h-6 min-w-6 items-center justify-center gap-1 rounded-md bg-[#181F26] px-2.5 py-1 text-[11px] font-medium text-[#F6F2E9] hover:bg-[#A9382C]"
                      >
                        <Eye className="h-3 w-3" />
                        3D
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenDeconstruct(g.id)}
                        className="inline-flex min-h-6 min-w-6 items-center justify-center gap-1 rounded-md border border-[#2E3A42]/16 bg-[#FBF9F4] px-2 py-1 text-[11px] text-[#2E3A42] hover:border-[#A9382C] hover:text-[#A9382C]"
                      >
                        <Layers className="h-3 w-3" />
                        拆解
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenDossier(g.id)}
                        className="inline-flex min-h-6 min-w-6 items-center justify-center gap-1 rounded-md border border-[#2E3A42]/16 bg-[#FBF9F4] px-2 py-1 text-[11px] text-[#2E3A42] hover:border-[#181F26]"
                      >
                        <BookOpen className="h-3 w-3" />
                        图志
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenStudio(g.id)}
                        className="inline-flex min-h-6 min-w-6 items-center justify-center gap-1 rounded-md border border-[#4D6E59]/35 bg-[#4D6E59]/10 px-2 py-1 text-[11px] text-[#355542] hover:bg-[#4D6E59] hover:text-white"
                      >
                        <Hammer className="h-3 w-3" />
                        改建
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
