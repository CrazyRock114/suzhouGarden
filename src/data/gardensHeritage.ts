import type { GardenRecord } from '../types/garden';
import { UNESCO_NINE_RECORDS } from './gardensUnesco';
import { CLASSIC_FLAGSHIP_RECORDS } from './gardensFlagshipClassic';

/**
 * 9座联合国教科文组织《世界遗产名录》苏州古典园林深度图志
 */
export const HERITAGE_NINE_RECORDS: GardenRecord[] = UNESCO_NINE_RECORDS;

/**
 * 24座苏州历代经典名园旗舰深度图志
 */
export { CLASSIC_FLAGSHIP_RECORDS };

/**
 * 全部33座旗舰深研名园（9座世界文化遗产 + 24座历代核心名园）
 */
export const FLAGSHIP_GARDEN_RECORDS: GardenRecord[] = [
  ...UNESCO_NINE_RECORDS,
  ...CLASSIC_FLAGSHIP_RECORDS,
];
