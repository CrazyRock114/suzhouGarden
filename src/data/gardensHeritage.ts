import type { GardenRecord } from '../types/garden';
import { UNESCO_NINE_RECORDS } from './gardensUnesco';

/**
 * 9座联合国教科文组织《世界遗产名录》苏州古典园林深度图志（首屏同步直载）
 */
export const HERITAGE_NINE_RECORDS: GardenRecord[] = UNESCO_NINE_RECORDS;

let classicFlagshipPromise: Promise<GardenRecord[]> | null = null;
let cachedClassicFlagshipRecords: GardenRecord[] | null = null;

/**
 * 异步按需加载24座苏州历代经典名园旗舰深度图志
 * 单例幂等缓存；若加载失败则重置以便重试。
 */
export function loadClassicFlagshipRecords(): Promise<GardenRecord[]> {
  if (cachedClassicFlagshipRecords) {
    return Promise.resolve(cachedClassicFlagshipRecords);
  }
  if (!classicFlagshipPromise) {
    classicFlagshipPromise = import('./gardensFlagshipClassic')
      .then((mod) => {
        cachedClassicFlagshipRecords = mod.CLASSIC_FLAGSHIP_RECORDS;
        return mod.CLASSIC_FLAGSHIP_RECORDS;
      })
      .catch((err) => {
        classicFlagshipPromise = null;
        throw err;
      });
  }
  return classicFlagshipPromise;
}
