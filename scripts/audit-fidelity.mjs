#!/usr/bin/env node
/**
 * Reproducible 108-Garden Fidelity, Scale-Ratio, Pure-Element UNESCO-9 Landmark
 * & Standard Compliance Audit CLI.
 *
 * Usage:
 *   node scripts/audit-fidelity.mjs           # Markdown tables + JSON summary
 *   node scripts/audit-fidelity.mjs --json    # Pure JSON output
 *   node scripts/audit-fidelity.mjs --strict  # Exit code 1 if any garden fails S1-S7 OR viewpointOnlyCount > 0
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const args = new Set(process.argv.slice(2));
const jsonOnly = args.has('--json');
const strictMode = args.has('--strict');

const officialLandmarksPath = path.join(ROOT_DIR, 'src/data/officialLandmarks.ts');
const hasOfficialLandmarks = fs.existsSync(officialLandmarksPath);

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'suzhou-fidelity-audit-'));
const entryPath = path.join(tmpDir, 'entry.ts');
const outPath = path.join(tmpDir, 'bundle.mjs');

const entrySource = `
import { loadFullGardensCatalog, HERITAGE_NINE } from ${JSON.stringify(
  path.join(ROOT_DIR, 'src/data/index.ts'),
)};
import {
  generateBlueprintForGarden,
  isBespokeBlueprint,
  isProceduralFallbackBlueprint,
} from ${JSON.stringify(path.join(ROOT_DIR, 'src/engine/blueprintGenerator.ts'))};
import {
  auditGardenAgainstStandard,
  GOLD_STANDARD_VERSION,
} from ${JSON.stringify(path.join(ROOT_DIR, 'src/engine/blueprintBuilder.ts'))};
${
  hasOfficialLandmarks
    ? `import * as officialLandmarksModule from ${JSON.stringify(officialLandmarksPath)};`
    : 'const officialLandmarksModule = null;'
}

export async function runAuditData() {
  const gardens = await loadFullGardensCatalog();
  return {
    gardens,
    heritageNineIds: HERITAGE_NINE.map((g) => g.id),
    goldStandardVersion: GOLD_STANDARD_VERSION,
    officialLandmarks: officialLandmarksModule?.OFFICIAL_UNESCO9_LANDMARKS ?? null,
    verifiedPhotoRefs: officialLandmarksModule?.VERIFIED_PHOTO_REFS ?? null,
    auditGarden: (garden) => {
      const bp = generateBlueprintForGarden(garden);
      const report = auditGardenAgainstStandard(bp);
      return {
        bp,
        report,
        isBespoke: isBespokeBlueprint(garden.id),
        isFallback: isProceduralFallbackBlueprint(bp),
      };
    },
  };
}
`;

function normalizeChineseName(str) {
  return String(str ?? '')
    .replace(/[\s·・•\-—_()（）《》「」『』【】、，。：；]/g, '')
    .trim();
}

function findMatchInHaystack(candidates, haystack) {
  for (const cand of candidates) {
    for (const item of haystack) {
      if (!item.norm) continue;
      if (item.norm.includes(cand) || (item.norm.length >= 3 && cand.includes(item.norm))) {
        return `${item.kind}:${item.raw}`;
      }
    }
  }
  return null;
}

/**
 * Strictly separates pure 3D element matches (`bp.elements`: name/plaqueText/label)
 * from viewpoint-only mentions (`bp.viewpoints`: name/subtitle).
 */
function matchOfficialLandmark(landmark, blueprint) {
  const candidates = [landmark.name, ...(landmark.aliases ?? [])]
    .map(normalizeChineseName)
    .filter((s) => s.length >= 2);

  if (candidates.length === 0) {
    return { status: 'missing', via: null };
  }

  const elementHaystack = [];
  for (const el of blueprint.elements) {
    if (el.name) elementHaystack.push({ norm: normalizeChineseName(el.name), raw: el.name, kind: 'element' });
    if (el.label) elementHaystack.push({ norm: normalizeChineseName(el.label), raw: el.label, kind: 'label' });
    if (el.plaqueText) elementHaystack.push({ norm: normalizeChineseName(el.plaqueText), raw: el.plaqueText, kind: 'plaque' });
  }

  const elementVia = findMatchInHaystack(candidates, elementHaystack);
  if (elementVia) {
    return { status: 'element', via: elementVia };
  }

  const viewpointHaystack = [];
  for (const vp of blueprint.viewpoints) {
    if (vp.name) viewpointHaystack.push({ norm: normalizeChineseName(vp.name), raw: vp.name, kind: 'viewpoint' });
    if (vp.subtitle) viewpointHaystack.push({ norm: normalizeChineseName(vp.subtitle), raw: vp.subtitle, kind: 'viewpoint' });
  }

  const vpVia = findMatchInHaystack(candidates, viewpointHaystack);
  if (vpVia) {
    return { status: 'viewpoint_only', via: vpVia };
  }

  return { status: 'missing', via: null };
}

function median(values) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Number(((sorted[mid - 1] + sorted[mid]) / 2).toFixed(2))
    : Number(sorted[mid].toFixed(2));
}

function round1(n) {
  return Number(n.toFixed(1));
}

function round2(n) {
  return Number(n.toFixed(2));
}

async function main() {
  try {
    fs.writeFileSync(entryPath, entrySource, 'utf8');
    const esbuildBin = path.join(ROOT_DIR, 'node_modules/.bin/esbuild');
    const cmd = fs.existsSync(esbuildBin) ? esbuildBin : 'npx';
    const cmdArgs = fs.existsSync(esbuildBin)
      ? [
          entryPath,
          '--bundle',
          '--platform=node',
          '--format=esm',
          '--target=node20',
          `--outfile=${outPath}`,
          '--log-level=silent',
        ]
      : [
          '--yes',
          'esbuild',
          entryPath,
          '--bundle',
          '--platform=node',
          '--format=esm',
          '--target=node20',
          `--outfile=${outPath}`,
          '--log-level=silent',
        ];

    execFileSync(cmd, cmdArgs, { cwd: ROOT_DIR, stdio: 'pipe' });

    const mod = await import(pathToFileURL(outPath).href);
    const {
      gardens,
      heritageNineIds,
      goldStandardVersion,
      officialLandmarks,
      verifiedPhotoRefs,
      auditGarden,
    } = await mod.runAuditData();

    const heritageSet = new Set(heritageNineIds);

    const invariants = {
      dryLotusCount: 0,
      dryElementInWaterCount: 0,
      buildingRockCollisions: 0,
      bridgeWaterSpanIssues: 0,
      bridgeFloatingEndIssues: 0,
      occludedViewpoints: 0,
      vp1WallBlockedIssues: 0,
      duplicateViewpoints: 0,
      badTourStartCount: 0,
    };

    const aggregates = {
      totalElements: 0,
      totalBuildings: 0,
      totalFlora: 0,
      totalViewpoints: 0,
      totalCouplets: 0,
      plaqueCoverageSum: 0,
      bespokeCount: 0,
      fallbackCount: 0,
      totalOfficialAreaSqm: 0,
      totalModelAreaSqm: 0,
      scaledDownCount: 0,
      fullOrOversizedGridCount: 0,
    };

    const batchBuckets = { 1: [], 2: [], 3: [], 4: [] };

    const failures = [];
    const perGardenRows = [];
    const unescoRows = [];

    for (const garden of gardens) {
      const { bp, report, isBespoke, isFallback } = auditGarden(garden);
      const modelSideM = Number((bp.gridSize * bp.cellSize).toFixed(1));
      const modelAreaSqm = Math.round(modelSideM * modelSideM);
      const officialAreaSqm = Math.max(1, Number(garden.areaSqm) || 0);
      const scaleRatioPct = round2((modelAreaSqm / officialAreaSqm) * 100);
      const scaleLabel =
        modelAreaSqm >= officialAreaSqm
          ? `1:1+ 展陈格网 (${round1(scaleRatioPct)}%)`
          : `${round1(scaleRatioPct)}% 缩尺`;

      invariants.dryLotusCount += report.dryLotusCount;
      invariants.dryElementInWaterCount += report.dryElementInWaterCount;
      invariants.buildingRockCollisions += report.buildingRockCollisions;
      invariants.bridgeWaterSpanIssues += report.bridgeWaterSpanIssues;
      invariants.bridgeFloatingEndIssues += report.bridgeFloatingEndIssues;
      invariants.occludedViewpoints += report.occludedViewpoints;
      invariants.vp1WallBlockedIssues += report.vp1WallBlockedIssues;
      invariants.duplicateViewpoints += report.duplicateViewpoints;
      if (report.badTourStart) invariants.badTourStartCount += 1;

      aggregates.totalElements += report.elementCount;
      aggregates.totalBuildings += report.buildingCount;
      aggregates.totalFlora += report.floraCount;
      aggregates.totalViewpoints += report.viewpointCount;
      aggregates.totalCouplets += report.coupletCount;
      aggregates.plaqueCoverageSum += report.plaqueCoverage;
      if (isBespoke) aggregates.bespokeCount += 1;
      if (isFallback) aggregates.fallbackCount += 1;
      aggregates.totalOfficialAreaSqm += officialAreaSqm;
      aggregates.totalModelAreaSqm += modelAreaSqm;
      if (modelAreaSqm < officialAreaSqm) {
        aggregates.scaledDownCount += 1;
      } else {
        aggregates.fullOrOversizedGridCount += 1;
      }

      if (!report.passed) {
        failures.push({
          id: garden.id,
          name: garden.name,
          issues: report.issues,
        });
      }

      const row = {
        id: garden.id,
        name: garden.name,
        batch: garden.batch,
        district: garden.district,
        era: garden.era,
        isWorldHeritage: garden.isWorldHeritage,
        isFlagship: garden.isFlagship,
        officialAreaSqm,
        gridSize: bp.gridSize,
        cellSize: bp.cellSize,
        modelAreaSqm,
        scaleRatioPct,
        scaleLabel,
        elements: report.elementCount,
        buildings: report.buildingCount,
        flora: report.floraCount,
        viewpoints: report.viewpointCount,
        couplets: report.coupletCount,
        plaqueCoverage: round2(report.plaqueCoverage),
        passed: report.passed,
      };
      perGardenRows.push(row);
      if (batchBuckets[garden.batch]) {
        batchBuckets[garden.batch].push(row);
      }

      if (heritageSet.has(garden.id)) {
        const officialEntry = officialLandmarks?.[garden.id] ?? null;
        let landmarkAudit = null;
        if (officialEntry && Array.isArray(officialEntry.landmarks)) {
          const elementMatched = [];
          const viewpointOnly = [];
          const missing = [];
          for (const lm of officialEntry.landmarks) {
            const res = matchOfficialLandmark(lm, bp);
            if (res.status === 'element') {
              elementMatched.push({ name: lm.name, zone: lm.zone ?? '', via: res.via });
            } else if (res.status === 'viewpoint_only') {
              viewpointOnly.push({ name: lm.name, zone: lm.zone ?? '', via: res.via });
            } else {
              missing.push(lm.name);
            }
          }
          const total = officialEntry.landmarks.length;
          const totalMatched = elementMatched.length + viewpointOnly.length;
          landmarkAudit = {
            officialSource: officialEntry.officialSource,
            officialAreaNote: officialEntry.officialAreaNote,
            elementMatchedCount: elementMatched.length,
            viewpointOnlyCount: viewpointOnly.length,
            matchedCount: totalMatched,
            totalCount: total,
            elementCoveragePct: total > 0 ? round1((elementMatched.length / total) * 100) : 0,
            coveragePct: total > 0 ? round1((totalMatched / total) * 100) : 0,
            elementMatchedNames: elementMatched.map((m) => m.name),
            viewpointOnlyNames: viewpointOnly.map((m) => m.name),
            viewpointOnlyDetails: viewpointOnly,
            missingNames: missing,
          };
        }
        unescoRows.push({
          ...row,
          landmarkAudit,
        });
      }
    }

    const scaleRatios = perGardenRows.map((r) => r.scaleRatioPct);
    const minRow = perGardenRows.reduce((best, r) =>
      r.scaleRatioPct < best.scaleRatioPct ? r : best,
    );
    const maxRow = perGardenRows.reduce((best, r) =>
      r.scaleRatioPct > best.scaleRatioPct ? r : best,
    );

    const unescoLandmarkTotals = unescoRows.reduce(
      (acc, r) => {
        if (r.landmarkAudit) {
          acc.elementMatched += r.landmarkAudit.elementMatchedCount;
          acc.viewpointOnly += r.landmarkAudit.viewpointOnlyCount;
          acc.matched += r.landmarkAudit.matchedCount;
          acc.total += r.landmarkAudit.totalCount;
          acc.gardensAudited += 1;
          for (const vpName of r.landmarkAudit.viewpointOnlyNames) {
            acc.viewpointOnlyList.push({
              gardenId: r.id,
              gardenName: r.name,
              landmark: vpName,
            });
          }
        }
        return acc;
      },
      {
        elementMatched: 0,
        viewpointOnly: 0,
        matched: 0,
        total: 0,
        gardensAudited: 0,
        viewpointOnlyList: [],
      },
    );

    const batchSummary = [1, 2, 3, 4].map((b) => {
      const list = batchBuckets[b];
      const passed = list.filter((r) => r.passed).length;
      const avgEl = list.length
        ? round1(list.reduce((s, r) => s + r.elements, 0) / list.length)
        : 0;
      const medScale = median(list.map((r) => r.scaleRatioPct));
      return {
        batch: b,
        count: list.length,
        passed,
        avgElements: avgEl,
        medianScaleRatioPct: medScale,
      };
    });

    const summary = {
      generatedAt: new Date().toISOString(),
      standardCodeVersion: goldStandardVersion,
      standardDocVersion: '1.3',
      totalGardens: gardens.length,
      passedCount: gardens.length - failures.length,
      failedCount: failures.length,
      bespokeBlueprintCount: aggregates.bespokeCount,
      proceduralFallbackCount: aggregates.fallbackCount,
      invariants,
      richness: {
        totalElements: aggregates.totalElements,
        avgElementsPerGarden: round1(aggregates.totalElements / Math.max(1, gardens.length)),
        totalBuildings: aggregates.totalBuildings,
        totalFlora: aggregates.totalFlora,
        totalViewpoints: aggregates.totalViewpoints,
        totalCouplets: aggregates.totalCouplets,
        avgPlaqueCoverage: round2(aggregates.plaqueCoverageSum / Math.max(1, gardens.length)),
      },
      scaleTransparency: {
        totalOfficialAreaSqm: aggregates.totalOfficialAreaSqm,
        totalModelAreaSqm: aggregates.totalModelAreaSqm,
        aggregateWeightedScaleRatioPct: round2(
          (aggregates.totalModelAreaSqm / Math.max(1, aggregates.totalOfficialAreaSqm)) * 100,
        ),
        medianScaleRatioPct: median(scaleRatios),
        minScaleRatio: {
          id: minRow.id,
          name: minRow.name,
          officialAreaSqm: minRow.officialAreaSqm,
          modelAreaSqm: minRow.modelAreaSqm,
          scaleRatioPct: minRow.scaleRatioPct,
        },
        maxScaleRatio: {
          id: maxRow.id,
          name: maxRow.name,
          officialAreaSqm: maxRow.officialAreaSqm,
          modelAreaSqm: maxRow.modelAreaSqm,
          scaleRatioPct: maxRow.scaleRatioPct,
        },
        scaledDownGardensCount: aggregates.scaledDownCount,
        fullOrOversizedGridGardensCount: aggregates.fullOrOversizedGridCount,
      },
      officialLandmarksStatus: officialLandmarks ? 'verified' : 'pending',
      unesco9LandmarkSummary: officialLandmarks
        ? {
            gardensAudited: unescoLandmarkTotals.gardensAudited,
            totalElementMatched: unescoLandmarkTotals.elementMatched,
            viewpointOnlyCount: unescoLandmarkTotals.viewpointOnly,
            totalMatched: unescoLandmarkTotals.matched,
            totalOfficialLandmarks: unescoLandmarkTotals.total,
            elementCoveragePct:
              unescoLandmarkTotals.total > 0
                ? round1((unescoLandmarkTotals.elementMatched / unescoLandmarkTotals.total) * 100)
                : 0,
            overallCoveragePct:
              unescoLandmarkTotals.total > 0
                ? round1((unescoLandmarkTotals.matched / unescoLandmarkTotals.total) * 100)
                : 0,
            viewpointOnlyList: unescoLandmarkTotals.viewpointOnlyList,
          }
        : null,
      verifiedPhotoRefsCount: verifiedPhotoRefs ? Object.keys(verifiedPhotoRefs).length : 0,
      batchSummary,
      unesco9Details: unescoRows,
      failures,
    };

    if (jsonOnly) {
      process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
    } else {
      const lines = [];
      lines.push('# 苏州园林博览馆 · 108 园客观保真与规范合规审计报告');
      lines.push('');
      lines.push(
        `- **规范版本**：文档 \`v${summary.standardDocVersion}\` / 代码内自动化校验 \`GOLD_STANDARD_VERSION = ${summary.standardCodeVersion}\``,
      );
      lines.push(
        `- **全库合规门禁（S1–S7）**：**${summary.passedCount} / ${summary.totalGardens} PASS**（失败：${summary.failedCount}；专属蓝图：${summary.bespokeBlueprintCount}，回退模板：${summary.proceduralFallbackCount}）`,
      );
      lines.push(
        `- **零缺陷核心不变量**：` +
          `dryLotus=${invariants.dryLotusCount}, ` +
          `dryInWater=${invariants.dryElementInWaterCount}, ` +
          `buildingRockCollisions=${invariants.buildingRockCollisions}, ` +
          `bridgeWaterSpanIssues=${invariants.bridgeWaterSpanIssues}, ` +
          `bridgeFloatingEndIssues=${invariants.bridgeFloatingEndIssues}, ` +
          `occludedViewpoints=${invariants.occludedViewpoints}, ` +
          `vp1WallBlockedIssues=${invariants.vp1WallBlockedIssues}, ` +
          `duplicateViewpoints=${invariants.duplicateViewpoints}, ` +
          `badTourStart=${invariants.badTourStartCount}`,
      );
      lines.push(
        `- **全库构件规模**：总构件 **${summary.richness.totalElements.toLocaleString()}**（均 ${summary.richness.avgElementsPerGarden}/园），古建 ${summary.richness.totalBuildings}，花木 ${summary.richness.totalFlora}，策划机位 ${summary.richness.totalViewpoints}，楹联 ${summary.richness.totalCouplets}，平均匾额覆盖率 ${(summary.richness.avgPlaqueCoverage * 100).toFixed(1)}%`,
      );
      lines.push(
        `- **缩尺占地透明度（S9.2）**：官方总面积 ${summary.scaleTransparency.totalOfficialAreaSqm.toLocaleString()}㎡ vs 程序化模型总占地 ${summary.scaleTransparency.totalModelAreaSqm.toLocaleString()}㎡（加权占比 **${summary.scaleTransparency.aggregateWeightedScaleRatioPct}%**，中位数 **${summary.scaleTransparency.medianScaleRatioPct}%**；缩尺示意园 ${summary.scaleTransparency.scaledDownGardensCount} 座，1:1+ 展陈格网袖珍园 ${summary.scaleTransparency.fullOrOversizedGridGardensCount} 座）`,
      );
      lines.push(
        `  - 最小缩尺比：${minRow.name}（模型 ${minRow.modelAreaSqm.toLocaleString()}㎡ / 实园 ${minRow.officialAreaSqm.toLocaleString()}㎡ = ${minRow.scaleRatioPct}%）`,
      );
      lines.push(
        `  - 最大格网比：${maxRow.name}（模型 ${maxRow.modelAreaSqm.toLocaleString()}㎡ / 实园 ${maxRow.officialAreaSqm.toLocaleString()}㎡ = ${maxRow.scaleRatioPct}%）`,
      );

      if (summary.unesco9LandmarkSummary) {
        const u = summary.unesco9LandmarkSummary;
        lines.push(
          `- **世遗九园纯三维构件级官方景点覆盖率（S9.3）**：**${u.totalElementMatched} / ${u.totalOfficialLandmarks}**（**${u.elementCoveragePct}%**），仅机位提及：\`viewpointOnlyCount = ${u.viewpointOnlyCount}\`（含机位总覆盖 ${u.totalMatched}/${u.totalOfficialLandmarks} = ${u.overallCoveragePct}%；已验证实拍参考图 ${summary.verifiedPhotoRefsCount} 座）`,
        );
      } else {
        lines.push(
          '- **世遗九园官方景点客观覆盖率（S9.3）**：`src/data/officialLandmarks.ts` 尚未创建（待数据源落盘后自动启用）',
        );
      }

      lines.push('');
      lines.push('## 一、四批名录合规与缩尺汇总');
      lines.push('');
      lines.push('| 批次 | 园林数 | S1–S7 通过 | 均构件数 | 缩尺比中位数 |');
      lines.push('|---|---:|---:|---:|---:|');
      for (const b of batchSummary) {
        lines.push(
          `| 第 ${b.batch} 批 | ${b.count} | ${b.passed}/${b.count} | ${b.avgElements} | ${b.medianScaleRatioPct}% |`,
        );
      }

      lines.push('');
      lines.push('## 二、世界文化遗产九大名园客观保真明细（严格区分纯三维构件 vs 仅机位提及）');
      lines.push('');
      lines.push(
        '| 园林 | 官方面积(㎡) | 模型格网 | 模型占地(㎡) | 缩尺比 | 构件/古建/花木 | 纯三维构件覆盖 | 仅机位提及 | 尚未覆盖 |',
      );
      lines.push('|---|---:|---|---:|---:|---:|---:|---|---|');
      for (const r of unescoRows) {
        const elText = r.landmarkAudit
          ? `${r.landmarkAudit.elementMatchedCount}/${r.landmarkAudit.totalCount} (${r.landmarkAudit.elementCoveragePct}%)`
          : '待接入';
        const vpOnlyText = r.landmarkAudit
          ? r.landmarkAudit.viewpointOnlyNames.length > 0
            ? `${r.landmarkAudit.viewpointOnlyCount}（${r.landmarkAudit.viewpointOnlyNames.join('、')}）`
            : '0'
          : '—';
        const missText = r.landmarkAudit
          ? r.landmarkAudit.missingNames.length > 0
            ? r.landmarkAudit.missingNames.join('、')
            : '无'
          : '—';
        lines.push(
          `| ${r.name} | ${r.officialAreaSqm.toLocaleString()} | ${r.gridSize}×${r.gridSize} | ${r.modelAreaSqm.toLocaleString()} | ${r.scaleRatioPct}% | ${r.elements}/${r.buildings}/${r.flora} | ${elText} | ${vpOnlyText} | ${missText} |`,
        );
      }

      if (
        summary.unesco9LandmarkSummary &&
        summary.unesco9LandmarkSummary.viewpointOnlyList.length > 0
      ) {
        lines.push('');
        lines.push('## 三、仅机位提及、尚缺对应 3D 构件的世遗景点（S9.3 严格门禁待清零项）');
        for (const item of summary.unesco9LandmarkSummary.viewpointOnlyList) {
          lines.push(`- **${item.gardenName}** (\`${item.gardenId}\`)：\`${item.landmark}\``);
        }
      }

      if (failures.length > 0) {
        lines.push('');
        lines.push('## 四、未通过 S1–S7 规范项');
        for (const f of failures) {
          lines.push(`- **${f.name}** (\`${f.id}\`): ${f.issues.join('；')}`);
        }
      }

      lines.push('');
      lines.push('## JSON Summary');
      lines.push('```json');
      lines.push(
        JSON.stringify(
          {
            standardDocVersion: summary.standardDocVersion,
            standardCodeVersion: summary.standardCodeVersion,
            totalGardens: summary.totalGardens,
            passedCount: summary.passedCount,
            failedCount: summary.failedCount,
            invariants: summary.invariants,
            richness: summary.richness,
            scaleTransparency: summary.scaleTransparency,
            officialLandmarksStatus: summary.officialLandmarksStatus,
            unesco9LandmarkSummary: summary.unesco9LandmarkSummary,
            verifiedPhotoRefsCount: summary.verifiedPhotoRefsCount,
          },
          null,
          2,
        ),
      );
      lines.push('```');
      lines.push('');
      process.stdout.write(`${lines.join('\n')}\n`);
    }

    const strictViewpointOnlyFail =
      strictMode &&
      summary.unesco9LandmarkSummary !== null &&
      summary.unesco9LandmarkSummary.viewpointOnlyCount > 0;

    if (strictMode && (failures.length > 0 || strictViewpointOnlyFail)) {
      if (!jsonOnly) {
        if (failures.length > 0) {
          console.error(`[audit:fidelity --strict] FAILED: ${failures.length} garden(s) failed S1–S7.`);
        }
        if (strictViewpointOnlyFail) {
          console.error(
            `[audit:fidelity --strict] FAILED: ${summary.unesco9LandmarkSummary.viewpointOnlyCount} UNESCO-9 landmark(s) matched only via viewpoint text (expected 0).`,
          );
        }
      }
      process.exitCode = 1;
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[audit:fidelity] Failed:', err);
  process.exitCode = 1;
});
