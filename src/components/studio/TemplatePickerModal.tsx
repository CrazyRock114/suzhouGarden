import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Download,
  FolderOpen,
  Hammer,
  Landmark,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { HERITAGE_NINE } from '../../data/index';
import { useMuseumStore } from '../../store/museumStore';
import type { SavedCustomGarden } from '../../types/blueprint';
import type { GardenBatch, GardenRecord } from '../../types/garden';
import { downloadBlueprintJson } from '../../utils/studioStorage';

export type StarterTemplateId =
  | 'blank_courtyard'
  | 'water_basin'
  | 'mountain_lake';

export type StarterGridSize = 18 | 28 | 40;

export type TemplateModalTab = 'scratch' | 'renovate' | 'saved';

const POETIC_GARDEN_NAMES = [
  '云栖小筑',
  '听荷山房',
  '半亩竹轩',
  '涵虚别业',
  '问梅精舍',
  '清风曲苑',
  '映月水居',
  '醉石山庄',
  '浮碧小园',
  '漱玉庭院',
];

const PLOT_SIZE_OPTIONS: Array<{
  size: StarterGridSize;
  title: string;
  subtitle: string;
  reference: string;
}> = [
  {
    size: 18,
    title: '18×18 小品庭院',
    subtitle: '精致尺幅 · 移步皆景',
    reference: '约合残粒园、五峰园、北半园尺度',
  },
  {
    size: 28,
    title: '28×28 中型宅园',
    subtitle: '水木清华 · 经典格局',
    reference: '约合网师园、艺圃、耦园尺度',
  },
  {
    size: 40,
    title: '40×40 大型山水园',
    subtitle: '池山开阔 · 宏构大观',
    reference: '约合拙政园、留园、静思园尺度',
  },
];

const TERRAIN_TEMPLATES: Array<{
  id: StarterTemplateId;
  title: string;
  subtitle: string;
  description: string;
}> = [
  {
    id: 'blank_courtyard',
    title: '素墙空地',
    subtitle: '粉墙围合 · 平地起造',
    description:
      '四面粉墙黛瓦围合，留出净白夯土与青石入口，适合从零自由勾勒水脉、叠山与厅堂布局。',
  },
  {
    id: 'water_basin',
    title: '碧水池基',
    subtitle: '园心明池 · 临波谋篇',
    description:
      '预先凿就园心曲池与环池小径，开局即具“三分水”骨架，便于顺势置放水榭、曲桥与主厅。',
  },
  {
    id: 'mountain_lake',
    title: '山水依傍',
    subtitle: '北丘南池 · 起承有致',
    description:
      '西北堆筑缓坡土丘、东南蓄水成池，自带江南古典山水高差基址，登高筑亭、临水架廊皆宜。',
  },
];

const TerrainSchematicSvg: React.FC<{ template: StarterTemplateId }> = ({
  template,
}) => {
  if (template === 'blank_courtyard') {
    return (
      <svg viewBox="0 0 120 76" className="h-16 w-full rounded-md bg-[#EAE2D0]">
        <rect
          x="8"
          y="8"
          width="104"
          height="60"
          fill="#F5F0E4"
          stroke="#2E3A42"
          strokeWidth="2.5"
          rx="2"
        />
        <line
          x1="16"
          y1="24"
          x2="104"
          y2="24"
          stroke="#2E3A42"
          strokeOpacity="0.12"
          strokeDasharray="3 3"
        />
        <line
          x1="16"
          y1="40"
          x2="104"
          y2="40"
          stroke="#2E3A42"
          strokeOpacity="0.12"
          strokeDasharray="3 3"
        />
        <line
          x1="16"
          y1="56"
          x2="104"
          y2="56"
          stroke="#2E3A42"
          strokeOpacity="0.12"
          strokeDasharray="3 3"
        />
        <circle cx="60" cy="68" r="5" fill="#A9382C" />
      </svg>
    );
  }
  if (template === 'water_basin') {
    return (
      <svg viewBox="0 0 120 76" className="h-16 w-full rounded-md bg-[#EAE2D0]">
        <rect
          x="8"
          y="8"
          width="104"
          height="60"
          fill="#F3EDE0"
          stroke="#2E3A42"
          strokeWidth="2.5"
          rx="2"
        />
        <path
          d="M28,36 C28,22 52,18 72,22 C92,26 98,38 92,49 C86,58 64,59 46,56 C30,53 28,46 28,36 Z"
          fill="#5C7F84"
          fillOpacity="0.82"
          stroke="#3E5C61"
          strokeWidth="1.2"
        />
        <path
          d="M42,35 Q60,29 78,36"
          fill="none"
          stroke="#F6F2E9"
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
        <path
          d="M48,45 Q64,41 80,45"
          fill="none"
          stroke="#F6F2E9"
          strokeOpacity="0.35"
          strokeWidth="1"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 120 76" className="h-16 w-full rounded-md bg-[#EAE2D0]">
      <rect
        x="8"
        y="8"
        width="104"
        height="60"
        fill="#F3EDE0"
        stroke="#2E3A42"
        strokeWidth="2.5"
        rx="2"
      />
      <path
        d="M14,34 C16,18 36,14 54,18 C64,20 62,32 50,36 C36,40 16,42 14,34 Z"
        fill="#8E8162"
        fillOpacity="0.82"
      />
      <path
        d="M20,28 C26,20 40,19 48,25"
        fill="none"
        stroke="#F6F2E9"
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />
      <path
        d="M46,42 C52,31 78,26 95,33 C104,37 104,55 92,60 C76,65 52,62 46,52 Z"
        fill="#5C7F84"
        fillOpacity="0.84"
        stroke="#3E5C61"
        strokeWidth="1.2"
      />
      <circle cx="94" cy="20" r="6" fill="#4D6E59" fillOpacity="0.7" />
    </svg>
  );
};

export interface TemplatePickerModalProps {
  isOpen: boolean;
  initialTab?: TemplateModalTab;
  savedGardens: SavedCustomGarden[];
  currentBaseGardenId?: string | null;
  onClose: () => void;
  onCreateFromScratch: (
    template: StarterTemplateId,
    gridSize: StarterGridSize,
    name: string,
  ) => void;
  onSelectBaseGarden: (garden: GardenRecord) => void;
  onLoadSavedGarden: (saved: SavedCustomGarden) => void;
  onDeleteSavedGarden: (id: string) => void;
  onImportJsonFile: (file: File) => void;
}

export const TemplatePickerModal: React.FC<TemplatePickerModalProps> = ({
  isOpen,
  initialTab = 'scratch',
  savedGardens,
  currentBaseGardenId,
  onClose,
  onCreateFromScratch,
  onSelectBaseGarden,
  onLoadSavedGarden,
  onDeleteSavedGarden,
  onImportJsonFile,
}) => {
  const { allGardens, catalogLoaded, catalogError, ensureCatalogLoaded } =
    useMuseumStore();

  const [activeTab, setActiveTab] = useState<TemplateModalTab>(initialTab);
  const [selectedSize, setSelectedSize] = useState<StarterGridSize>(28);
  const [selectedTemplate, setSelectedTemplate] =
    useState<StarterTemplateId>('water_basin');
  const [customName, setCustomName] = useState<string>('云栖小筑');

  const [gardenQuery, setGardenQuery] = useState<string>('');
  const [batchFilter, setBatchFilter] = useState<'all' | 'heritage' | GardenBatch>(
    'all',
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      if (!catalogLoaded) {
        void ensureCatalogLoaded().catch(() => {});
      }
    }
  }, [isOpen, initialTab, catalogLoaded, ensureCatalogLoaded]);

  const filteredGardens = useMemo(() => {
    const q = gardenQuery.trim().toLowerCase();
    const baseList =
      batchFilter === 'heritage'
        ? HERITAGE_NINE
        : batchFilter === 'all'
          ? allGardens
          : allGardens.filter((g) => g.batch === batchFilter);

    if (!q) return baseList;
    return baseList.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        g.pinyin.toLowerCase().includes(q) ||
        (g.alias && g.alias.toLowerCase().includes(q)) ||
        g.district.toLowerCase().includes(q) ||
        g.spatialArchetype.toLowerCase().includes(q),
    );
  }, [allGardens, gardenQuery, batchFilter]);

  if (!isOpen) return null;

  const handleRandomName = () => {
    const others = POETIC_GARDEN_NAMES.filter((n) => n !== customName);
    const pick = others[Math.floor(Math.random() * others.length)] ?? '听雨小筑';
    setCustomName(pick);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181F26]/65 p-4 backdrop-blur-sm animate-ink-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="studio-template-modal-title"
        className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#2E3A42]/20 bg-[#FBF9F4] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#2E3A42]/12 bg-[#F6F2E9] px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="seal-stamp h-9 w-9 text-sm">起造</span>
            <div>
              <h2
                id="studio-template-modal-title"
                className="font-serif-sc text-lg font-bold tracking-wide text-[#181F26]"
              >
                造园工坊 · 选址谋篇与底图切换
              </h2>
              <p className="text-xs text-[#6E787B]">
                可从零铺纸营造专属苏州园林，或任选《苏州园林名录》108座名园为蓝本进行 DIY 改建
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-[#6E787B] transition-colors hover:bg-[#EFE9DC] hover:text-[#181F26]"
            aria-label="关闭窗口"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal 3-Mode Tab Bar */}
        <div className="flex items-center gap-2 border-b border-[#2E3A42]/12 bg-[#F6F2E9]/60 px-6 py-2.5">
          {[
            {
              id: 'scratch' as const,
              label: '从头搭建新园',
              sub: '选址 · 地形起造',
              icon: Hammer,
            },
            {
              id: 'renovate' as const,
              label: '基于名园改建',
              sub: `全录 ${allGardens.length} 园`,
              icon: Landmark,
            },
            {
              id: 'saved' as const,
              label: '我的造园作品集',
              sub: `${savedGardens.length} 件典藏`,
              icon: FolderOpen,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-all ${
                  active
                    ? 'bg-[#181F26] text-[#F6F2E9] shadow-xs'
                    : 'bg-[#EFE9DC]/70 text-[#2E3A42] hover:bg-[#EFE9DC]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${
                    active ? 'text-[#E5B977]' : 'text-[#6E787B]'
                  }`}
                />
                <span className="font-serif-sc font-semibold">{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    active
                      ? 'bg-white/15 text-[#F6F2E9]'
                      : 'bg-[#2E3A42]/10 text-[#6E787B]'
                  }`}
                >
                  {tab.sub}
                </span>
              </button>
            );
          })}
        </div>

        {/* Modal Body */}
        <div className="museum-scroll flex-1 overflow-y-auto p-6">
          {/* TAB 1: From Scratch */}
          {activeTab === 'scratch' && (
            <div className="space-y-6">
              {/* Garden Name */}
              <div>
                <label
                  htmlFor="studio-template-garden-name"
                  className="mb-1.5 block font-serif-sc text-xs font-semibold text-[#2E3A42]"
                >
                  一、拟定园名
                </label>
                <div className="flex gap-2">
                  <input
                    id="studio-template-garden-name"
                    name="studio-template-garden-name"
                    type="text"
                    aria-label="拟定园名"
                    title="输入您的专属园林雅号"
                    value={customName}
                    maxLength={24}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="输入您的专属园林雅号…"
                    className="flex-1 rounded-lg border border-[#2E3A42]/18 bg-[#F6F2E9] px-3.5 py-2 font-serif-sc text-sm font-semibold text-[#181F26] focus:border-[#A9382C] focus:bg-[#FBF9F4] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleRandomName}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#B88B4A]/45 bg-[#B88B4A]/10 px-3 py-2 text-xs font-medium text-[#7A5620] transition-colors hover:bg-[#B88B4A]/20"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>换个雅号</span>
                  </button>
                </div>
              </div>

              {/* Plot Size */}
              <div>
                <div className="mb-2 font-serif-sc text-xs font-semibold text-[#2E3A42]">
                  二、选择基址尺幅
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  {PLOT_SIZE_OPTIONS.map((opt) => {
                    const active = selectedSize === opt.size;
                    return (
                      <button
                        key={opt.size}
                        type="button"
                        onClick={() => setSelectedSize(opt.size)}
                        className={`rounded-xl border p-3.5 text-left transition-all ${
                          active
                            ? 'border-[#A9382C] bg-[#A9382C]/6 ring-1 ring-[#A9382C]/35 shadow-xs'
                            : 'border-[#2E3A42]/14 bg-[#F6F2E9]/70 hover:border-[#2E3A42]/30'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-serif-sc text-sm font-bold text-[#181F26]">
                            {opt.title}
                          </span>
                          {active && (
                            <span className="h-2 w-2 rounded-full bg-[#A9382C]" />
                          )}
                        </div>
                        <div className="mt-1 text-xs font-medium text-[#4D6E59]">
                          {opt.subtitle}
                        </div>
                        <div className="mt-1.5 text-[11px] text-[#6E787B]">
                          {opt.reference}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Starter Terrain */}
              <div>
                <div className="mb-2 font-serif-sc text-xs font-semibold text-[#2E3A42]">
                  三、选择初始山水地形
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  {TERRAIN_TEMPLATES.map((tpl) => {
                    const active = selectedTemplate === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setSelectedTemplate(tpl.id)}
                        className={`flex flex-col rounded-xl border p-3 text-left transition-all ${
                          active
                            ? 'border-[#A9382C] bg-[#A9382C]/6 ring-1 ring-[#A9382C]/35 shadow-xs'
                            : 'border-[#2E3A42]/14 bg-[#F6F2E9]/70 hover:border-[#2E3A42]/30'
                        }`}
                      >
                        <TerrainSchematicSvg template={tpl.id} />
                        <div className="mt-2.5 flex items-center justify-between">
                          <span className="font-serif-sc text-sm font-bold text-[#181F26]">
                            {tpl.title}
                          </span>
                          <span className="text-[10px] font-medium text-[#5C7F84]">
                            {tpl.subtitle}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-4 text-[#6E787B]">
                          {tpl.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-[#2E3A42]/10 pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-[#2E3A42]/18 bg-[#F6F2E9] px-4 py-2 text-xs font-medium text-[#2E3A42] hover:bg-[#EFE9DC]"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onCreateFromScratch(
                      selectedTemplate,
                      selectedSize,
                      customName.trim() || '云栖小筑',
                    );
                    onClose();
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#A9382C] px-5 py-2 text-xs font-semibold text-[#F6F2E9] shadow-sm transition-colors hover:bg-[#8A2A20]"
                >
                  <Hammer className="h-4 w-4" />
                  <span>铺纸起造新园</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: Renovate Any of 108 Suzhou Gardens */}
          {activeTab === 'renovate' && (
            <div className="space-y-4">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6E787B]" />
                  <input
                    id="studio-template-garden-search"
                    name="studio-template-garden-search"
                    type="text"
                    aria-label="搜索全部 108 座苏州园林底图"
                    title="按园名、拼音、区域或空间格局搜索全部 108 座苏州园林"
                    value={gardenQuery}
                    onChange={(e) => setGardenQuery(e.target.value)}
                    placeholder="按园名、拼音、区域或空间格局搜索全部 108 座苏州园林…"
                    className="w-full rounded-lg border border-[#2E3A42]/18 bg-[#F6F2E9] py-2 pr-8 pl-9 text-xs text-[#181F26] focus:border-[#A9382C] focus:bg-[#FBF9F4] focus:outline-none"
                  />
                  {gardenQuery && (
                    <button
                      type="button"
                      onClick={() => setGardenQuery('')}
                      aria-label="清空园林搜索"
                      title="清空园林搜索"
                      className="absolute top-1/2 right-1 inline-flex min-h-6 min-w-6 -translate-y-1/2 items-center justify-center rounded text-[#6E787B] hover:text-[#181F26]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1">
                  {[
                    { id: 'all' as const, label: `全部 ${allGardens.length}` },
                    { id: 'heritage' as const, label: '世遗九园' },
                    { id: 1 as const, label: '第一批' },
                    { id: 2 as const, label: '第二批' },
                    { id: 3 as const, label: '第三批' },
                    { id: 4 as const, label: '第四批' },
                  ].map((chip) => (
                    <button
                      key={String(chip.id)}
                      type="button"
                      onClick={() => setBatchFilter(chip.id)}
                      className={`rounded-md px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                        batchFilter === chip.id
                          ? 'bg-[#181F26] text-[#F6F2E9]'
                          : 'bg-[#EFE9DC] text-[#2E3A42] hover:bg-[#E2D8C4]'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E787B]">
                <span>
                  共匹配 <strong className="text-[#181F26]">{filteredGardens.length}</strong> 座名录园林，点击任意一座即刻载入三维蓝本开始 DIY 改建：
                </span>
                {!catalogLoaded && !catalogError && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B88B4A]/40 bg-[#B88B4A]/10 px-2 py-0.5 text-[10px] font-medium text-[#7D5925]">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#A9382C]" />
                    名录 108 园同步中…
                  </span>
                )}
                {!catalogLoaded && catalogError && (
                  <span className="inline-flex items-center gap-2 rounded-full border border-[#A9382C]/35 bg-[#A9382C]/10 px-2.5 py-0.5 text-[10px] font-medium text-[#A9382C]">
                    <span>{catalogError}</span>
                    <button
                      type="button"
                      onClick={() => {
                        void ensureCatalogLoaded().catch(() => {});
                      }}
                      className="inline-flex min-h-6 items-center justify-center rounded bg-[#A9382C] px-2 py-0.5 font-semibold text-white hover:bg-[#8A2A20]"
                    >
                      重新加载
                    </button>
                  </span>
                )}
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredGardens.map((garden) => {
                  const isCurrent = currentBaseGardenId === garden.id;
                  return (
                    <button
                      key={garden.id}
                      type="button"
                      onClick={() => {
                        onSelectBaseGarden(garden);
                        onClose();
                      }}
                      className={`group flex flex-col justify-between rounded-xl border p-3 text-left transition-all ${
                        isCurrent
                          ? 'border-[#A9382C] bg-[#A9382C]/6 ring-1 ring-[#A9382C]/30'
                          : 'border-[#2E3A42]/12 bg-[#F6F2E9]/70 hover:border-[#A9382C]/50 hover:bg-[#FBF9F4] hover:shadow-sm'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-serif-sc text-sm font-bold text-[#181F26] group-hover:text-[#A9382C]">
                                {garden.name}
                              </span>
                              {garden.isWorldHeritage && (
                                <span className="seal-stamp shrink-0 px-1 py-0.5 text-[9px]">
                                  世遗
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[10px] text-[#6E787B]">
                              {garden.era} · {garden.district} · 第{garden.batch}批
                            </div>
                          </div>
                          <span className="shrink-0 rounded bg-[#EFE9DC] px-1.5 py-0.5 text-[9px] text-[#2E3A42]">
                            {garden.spatialArchetype}
                          </span>
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-[11px] leading-4 text-[#2E3A42]/80">
                          {garden.tagline}
                        </p>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between border-t border-[#2E3A42]/8 pt-2 text-[10px] text-[#6E787B]">
                        <span>
                          水{garden.ratios.water}% · 建{garden.ratios.architecture}% · 绿{garden.ratios.greenery}%
                        </span>
                        <span className="font-medium text-[#A9382C] group-hover:underline">
                          {isCurrent ? '当前底图' : '以此改建 →'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: Saved Custom Gardens & JSON Import */}
          {activeTab === 'saved' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2E3A42]/12 bg-[#F6F2E9] p-3.5">
                <div>
                  <div className="font-serif-sc text-sm font-semibold text-[#181F26]">
                    导入外部园林蓝图 (.json)
                  </div>
                  <p className="text-[11px] text-[#6E787B]">
                    支持从本工坊导出的 JSON 蓝图文件，自动校验地形与 35 类构件数据结构。
                  </p>
                </div>
                <div>
                  <input
                    id="studio-template-import-json"
                    name="studio-template-import-json"
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    aria-label="导入外部园林蓝图 JSON 文件"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        onImportJsonFile(file);
                        onClose();
                      }
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#181F26] px-3.5 py-2 text-xs font-medium text-[#F6F2E9] transition-colors hover:bg-[#2E3A42]"
                  >
                    <Upload className="h-3.5 w-3.5 text-[#E5B977]" />
                    <span>选择 JSON 文件导入</span>
                  </button>
                </div>
              </div>

              {savedGardens.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#2E3A42]/20 py-14 text-center">
                  <Compass className="mx-auto mb-2.5 h-8 w-8 text-[#6E787B]/50" />
                  <p className="font-serif-sc text-sm font-medium text-[#2E3A42]">
                    尚未保存任何造园作品
                  </p>
                  <p className="mt-1 text-xs text-[#6E787B]">
                    在工坊顶部点击「保存作品」即可将您的原创或改建园林典藏于本地浏览器。
                  </p>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {savedGardens.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-col justify-between rounded-xl border border-[#2E3A42]/14 bg-[#F6F2E9]/75 p-4 transition-all hover:border-[#A9382C]/40 hover:bg-[#FBF9F4]"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-serif-sc text-base font-bold text-[#181F26]">
                            {entry.name}
                          </h3>
                          <span className="shrink-0 rounded bg-[#4D6E59]/12 px-2 py-0.5 text-[10px] font-medium text-[#355240]">
                            {entry.blueprint.gridSize}×{entry.blueprint.gridSize}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#6E787B]">
                          <span>
                            {entry.baseGardenName
                              ? `改建自：${entry.baseGardenName}`
                              : '从零原创营建'}
                          </span>
                          <span>·</span>
                          <span>{entry.blueprint.elements.length} 件构件</span>
                          <span>·</span>
                          <span>
                            {new Date(entry.updatedAt).toLocaleDateString('zh-CN')}
                          </span>
                        </div>
                        {entry.description && (
                          <p className="mt-1.5 line-clamp-2 text-xs text-[#2E3A42]/80">
                            {entry.description}
                          </p>
                        )}
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#2E3A42]/10 pt-3">
                        <button
                          type="button"
                          onClick={() => {
                            onLoadSavedGarden(entry);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#A9382C] px-3 py-1.5 text-xs font-medium text-[#F6F2E9] hover:bg-[#8A2A20]"
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                          <span>载入继续营建</span>
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              downloadBlueprintJson(entry.blueprint, {
                                description: entry.description,
                                baseGardenId: entry.baseGardenId,
                                baseGardenName: entry.baseGardenName,
                              })
                            }
                            aria-label={`导出「${entry.name}」JSON 蓝图`}
                            title="导出 JSON 蓝图"
                            className="inline-flex min-h-6 min-w-6 items-center justify-center rounded-lg border border-[#2E3A42]/15 bg-[#FBF9F4] p-1.5 text-[#2E3A42] hover:border-[#4D6E59] hover:text-[#355240]"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSavedGarden(entry.id)}
                            aria-label={`删除作品「${entry.name}」`}
                            title="删除此作品"
                            className="inline-flex min-h-6 min-w-6 items-center justify-center rounded-lg border border-[#A9382C]/25 bg-[#FBF9F4] p-1.5 text-[#A9382C] hover:bg-[#A9382C] hover:text-[#F6F2E9]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
