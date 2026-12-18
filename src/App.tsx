import React, { Suspense, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Compass,
  Eye,
  Hammer,
  Landmark,
  Layers,
  Map as MapIcon,
  RotateCcw,
} from 'lucide-react';
import { MuseumHome } from './components/museum/MuseumHome';
import { useMuseumStore, type MuseumTab } from './store/museumStore';

const loadGardenCatalog = () =>
  import('./components/museum/GardenCatalog').then((m) => ({
    default: m.GardenCatalog,
  }));
const loadGardenExperienceView = () =>
  import('./components/dossier/GardenExperienceView').then((m) => ({
    default: m.GardenExperienceView,
  }));
const loadGardenStudioView = () =>
  import('./components/studio/GardenStudioView').then((m) => ({
    default: m.GardenStudioView,
  }));
const loadCompendiumView = () =>
  import('./components/compendium/CompendiumView').then((m) => ({
    default: m.CompendiumView,
  }));

const MuseumRouteSkeleton: React.FC<{
  routeLabel: string;
  subtitle: string;
  fullscreen?: boolean;
}> = ({ routeLabel, subtitle, fullscreen = false }) => {
  if (fullscreen) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#181F26] via-[#212D35] to-[#12181E] p-8 text-[#F6F2E9]">
        <div className="flex max-w-md flex-col items-center gap-4 text-center animate-ink-in">
          <div className="relative flex h-16 w-16 items-center justify-center">
            <span className="absolute inset-0 animate-spin rounded-full border-2 border-[#E5B977]/20 border-t-[#E5B977]" />
            <span className="seal-stamp px-2 py-1 text-xs">苏园</span>
          </div>
          <div className="space-y-1.5">
            <p className="font-serif-sc text-lg font-bold tracking-[0.14em] text-[#F1D59B]">
              正在启幕「{routeLabel}」
            </p>
            <p className="text-xs tracking-wider text-[#F6F2E9]/70">
              {subtitle} · 正在按需装配程序化三维园林引擎与缩尺蓝本……
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1520px] space-y-6 px-4 py-8 sm:px-6 lg:px-8 animate-ink-in">
      <div className="xuan-card lattice-frame rounded-2xl p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-3">
          <span className="seal-stamp px-2.5 py-0.5 text-xs">{routeLabel}</span>
          <span className="text-xs tracking-[0.18em] text-[#6E787B]">
            {subtitle} · 展卷加载中……
          </span>
        </div>
        <div className="mt-4 h-7 w-64 animate-pulse rounded-lg bg-[#2E3A42]/10" />
        <div className="mt-2.5 h-4 w-full max-w-2xl animate-pulse rounded bg-[#2E3A42]/8" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div
            key={idx}
            className="xuan-card h-56 animate-pulse rounded-2xl border border-[#2E3A42]/10 p-5"
          >
            <div className="h-4 w-20 rounded bg-[#A9382C]/15" />
            <div className="mt-3 h-6 w-32 rounded bg-[#2E3A42]/12" />
            <div className="mt-2 h-3 w-full rounded bg-[#2E3A42]/8" />
            <div className="mt-2 h-3 w-4/5 rounded bg-[#2E3A42]/8" />
          </div>
        ))}
      </div>
    </div>
  );
};

interface NavTabConfig {
  id: MuseumTab;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_TABS: NavTabConfig[] = [
  {
    id: 'overview',
    label: '博物总览',
    subtitle: '馆藏序厅',
    icon: Landmark,
  },
  {
    id: 'atlas',
    label: '百园全录',
    subtitle: '名录108园',
    icon: MapIcon,
  },
  {
    id: 'immerse',
    label: '园林沉浸',
    subtitle: '三维与拆解',
    icon: Eye,
  },
  {
    id: 'studio',
    label: '造园工坊',
    subtitle: '营造与改建',
    icon: Hammer,
  },
  {
    id: 'compendium',
    label: '园冶图谱',
    subtitle: '营造法式',
    icon: BookOpen,
  },
];

interface RouteErrorBoundaryProps {
  children: React.ReactNode;
  routeLabel: string;
  onRetry: () => void;
  onReturnHome: () => void;
}

interface RouteErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class RouteErrorBoundary extends React.Component<
  RouteErrorBoundaryProps,
  RouteErrorBoundaryState
> {
  constructor(props: RouteErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): RouteErrorBoundaryState {
    const message =
      error instanceof Error ? error.message : '视图渲染遇到意外状态';
    return { hasError: true, message };
  }

  handleRetry = () => {
    this.props.onRetry();
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[60vh] items-center justify-center p-8">
          <div className="xuan-card lattice-frame max-w-lg rounded-2xl p-8 text-center animate-ink-in">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#A9382C]/10 text-[#A9382C]">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="font-serif-sc text-xl font-bold text-[#181F26]">
              「{this.props.routeLabel}」展厅暂需重新加载
            </h2>
            <p className="mt-2 text-xs leading-6 text-[#6E787B]">
              {this.state.message}
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={this.handleRetry}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#181F26] px-4 py-2 text-xs font-medium text-[#F6F2E9] transition-colors hover:bg-[#2E3A42]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>重新载入</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  this.handleRetry();
                  this.props.onReturnHome();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E3A42]/20 bg-[#FBF9F4] px-4 py-2 text-xs font-medium text-[#2E3A42] transition-colors hover:border-[#A9382C]/40"
              >
                <Landmark className="h-3.5 w-3.5" />
                <span>返回博物总览</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const App: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    selectedGardenId,
    favoriteGardenIds,
    customGardens,
    openGardenInImmerse,
  } = useMuseumStore();

  const [routeRetryKey, setRouteRetryKey] = useState(0);

  const lazyRoutes = useMemo(
    () => ({
      atlas: React.lazy(loadGardenCatalog),
      immerse: React.lazy(loadGardenExperienceView),
      studio: React.lazy(loadGardenStudioView),
      compendium: React.lazy(loadCompendiumView),
    }),
    // Recreate React.lazy wrappers only when routeRetryKey increments on retry
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [routeRetryKey],
  );

  const isViewportFullscreen =
    activeTab === 'immerse' || activeTab === 'studio';

  const currentTabConfig =
    NAV_TABS.find((t) => t.id === activeTab) ?? NAV_TABS[0];

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab]);

  return (
    <div
      className={`xuan-surface flex flex-col overflow-x-clip text-[#181F26] ${
        isViewportFullscreen ? 'h-screen overflow-hidden' : 'min-h-screen'
      }`}
    >
      {/* Song-Ming Museum Top Navigation Shell */}
      <header className="sticky top-0 z-40 shrink-0 border-b border-[#2E3A42]/12 bg-[#F6F2E9]/94 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1600px] flex-col md:h-16 md:flex-row md:items-center md:justify-between md:gap-4 md:px-6">
          {/* Row 1 on Mobile / Left on Desktop: Brand Seal & Title */}
          <div className="flex h-12 items-center justify-between gap-2 px-3 md:h-auto md:px-0">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              aria-label="返回苏州园林博览馆博物总览"
              title="返回博物总览首页"
              className="group flex min-w-0 shrink-0 items-center gap-2.5 text-left transition-opacity hover:opacity-90 md:gap-3"
            >
              <span className="seal-stamp h-8 w-8 shrink-0 text-sm transition-transform group-hover:scale-105 md:h-9 md:w-9 md:text-base">
                苏园
              </span>
              <div className="leading-tight">
                <div className="flex items-center gap-2">
                  <h1 className="font-serif-sc text-base font-bold tracking-[0.08em] text-[#181F26] sm:text-lg md:text-xl md:tracking-[0.1em]">
                    苏州园林博览馆
                  </h1>
                  <span className="hidden rounded border border-[#B88B4A]/40 bg-[#B88B4A]/10 px-1.5 py-0.5 text-[10px] font-medium tracking-wider text-[#8C652D] lg:inline-block">
                    名录108园
                  </span>
                </div>
                <p className="hidden text-[10px] tracking-[0.2em] text-[#6E787B] uppercase md:block">
                  Suzhou Classical Gardens Museum &amp; 3D Studio
                </p>
              </div>
            </button>

            <span className="rounded border border-[#B88B4A]/40 bg-[#B88B4A]/10 px-2 py-0.5 text-[10px] font-medium tracking-wider text-[#8C652D] md:hidden">
              名录108园
            </span>
          </div>

          {/* Row 2 on Mobile (5-column full-visibility bar) / Center on Desktop: Primary Museum Route Tabs */}
          <nav
            aria-label="主导航"
            className="grid grid-cols-5 gap-1 border-t border-[#2E3A42]/10 bg-[#F6F2E9]/70 px-1.5 py-1 md:flex md:min-w-0 md:items-center md:gap-1.5 md:overflow-x-auto md:border-t-0 md:bg-transparent md:px-0 md:py-1"
          >
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  aria-label={`${tab.label}（${tab.subtitle}）`}
                  title={`${tab.label} · ${tab.subtitle}`}
                  className={`group relative flex flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-[11px] transition-all md:shrink-0 md:flex-row md:gap-2 md:px-3 md:py-2 md:text-sm ${
                    isActive
                      ? 'bg-[#181F26] text-[#F6F2E9] shadow-sm'
                      : 'text-[#2E3A42] hover:bg-[#EFE9DC] hover:text-[#181F26]'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 md:h-4 md:w-4 ${
                      isActive
                        ? 'text-[#E5B977]'
                        : 'text-[#6E787B] group-hover:text-[#A9382C]'
                    }`}
                  />
                  <span className="whitespace-nowrap font-serif-sc font-medium leading-none tracking-normal md:tracking-wide">
                    {tab.label}
                  </span>
                  {tab.id === 'studio' && customGardens.length > 0 && (
                    <span
                      className={`absolute right-1 top-0.5 rounded-full px-1 py-0.5 text-[9px] font-medium leading-none md:static md:px-1.5 md:text-[10px] ${
                        isActive
                          ? 'bg-[#A9382C] text-[#F6F2E9]'
                          : 'bg-[#A9382C]/12 text-[#A9382C]'
                      }`}
                    >
                      {customGardens.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Quick Status Pill */}
          <div className="hidden shrink-0 items-center gap-2.5 xl:flex">
            <button
              type="button"
              onClick={() => openGardenInImmerse(selectedGardenId, true)}
              aria-label="进入六层建筑拆解实验室"
              className="flex items-center gap-1.5 rounded-full border border-[#4D6E59]/30 bg-[#4D6E59]/8 px-3 py-1.5 text-xs font-medium text-[#375542] transition-colors hover:bg-[#4D6E59]/15"
              title="直接进入当前园林六层建筑拆解实验室"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>六层拆解</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('atlas')}
              aria-label={`查看百园全录与收藏园林，当前已藏 ${favoriteGardenIds.length} 座`}
              className="flex items-center gap-1.5 rounded-full border border-[#2E3A42]/15 bg-[#FBF9F4] px-3 py-1.5 text-xs text-[#2E3A42] transition-colors hover:border-[#A9382C]/35"
              title="查看百园全录与收藏园林"
            >
              <Compass className="h-3.5 w-3.5 text-[#A9382C]" />
              <span>藏园 {favoriteGardenIds.length}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Stage */}
      <main
        className={
          isViewportFullscreen
            ? 'relative min-h-0 w-full flex-1 overflow-hidden'
            : 'flex-1'
        }
      >
        <RouteErrorBoundary
          key={activeTab}
          routeLabel={currentTabConfig.label}
          onRetry={() => setRouteRetryKey((k) => k + 1)}
          onReturnHome={() => setActiveTab('overview')}
        >
          {activeTab === 'overview' ? (
            <MuseumHome />
          ) : (
            <Suspense
              fallback={
                <MuseumRouteSkeleton
                  routeLabel={currentTabConfig.label}
                  subtitle={currentTabConfig.subtitle}
                  fullscreen={isViewportFullscreen}
                />
              }
            >
              {activeTab === 'atlas' && <lazyRoutes.atlas />}
              {activeTab === 'immerse' && <lazyRoutes.immerse />}
              {activeTab === 'studio' && <lazyRoutes.studio />}
              {activeTab === 'compendium' && <lazyRoutes.compendium />}
            </Suspense>
          )}
        </RouteErrorBoundary>
      </main>

      {/* Subtle Curatorial Colophon on Scrollable Pages */}
      {!isViewportFullscreen && (
        <footer className="border-t border-[#2E3A42]/10 bg-[#EFE9DC]/65 py-6 text-xs text-[#6E787B]">
          <div className="mx-auto flex max-w-[1600px] flex-col items-center justify-between gap-3 px-4 sm:flex-row sm:px-6">
            <div className="flex items-center gap-2.5">
              <span className="seal-stamp px-1.5 py-0.5 text-[10px]">
                姑苏百园
              </span>
              <span className="font-serif-sc text-[#2E3A42]">
                苏州园林博览馆 · 四批《苏州园林名录》全部108座古典与现代园林图志与三维缩尺营造
              </span>
            </div>
            <p className="tracking-wider text-[#6E787B]">
              虽由人作，宛自天开 · 计成《园冶》程序化三维缩尺营造实验室（非 1:1 实测点云）
            </p>
          </div>
        </footer>
      )}
    </div>
  );
};

export default App;
