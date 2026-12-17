/**
 * 联合国教科文组织世界文化遗产苏州九园官方核心景点名录
 * 与 Wikimedia Commons 可核查实景摄影参照表（CC / Public Domain 授权）
 *
 * 用途：
 * 1. 作为 `npm run audit:fidelity` 外部客观保真覆盖率（S9）的基准清单；
 * 2. 为应用内「实景对照」视图提供来源可溯、协议合规的真实园林摄影参照。
 */

export interface OfficialLandmarkItem {
  name: string;
  aliases?: string[];
  zone?: string;
}

export interface OfficialGardenLandmarks {
  officialSource: string;
  officialAreaNote: string;
  landmarks: OfficialLandmarkItem[];
}

export interface VerifiedPhotoRef {
  title: string;
  imageUrl: string;
  sourcePageUrl: string;
  license: string;
  author: string;
  caption: string;
}

/**
 * 苏州世界文化遗产九大名园官方核心景点参照表
 * - 拙政园：严格对照苏州市发展和改革委员会官网《拙政园》公开的 23 处主要景点清单；
 * - 留园、网师园、环秀山庄、沧浪亭、狮子林、艺圃、耦园、退思园：对照苏州市园林和绿化管理局《苏州园林名录》档案及刘敦桢《苏州古典园林》核定核心景点。
 */
export const OFFICIAL_UNESCO9_LANDMARKS: Record<string, OfficialGardenLandmarks> = {
  zhuozhengyuan: {
    officialSource:
      '苏州市发展和改革委员会《拙政园》（fg.suzhou.gov.cn/szfgw/szyl/202311/e31de791ab254942ab931e9e74c31526.shtml）与苏州市园林和绿化管理局《苏州园林名录》001号',
    officialAreaNote:
      '《苏州园林名录》（第一批）登记面积 45,790㎡；苏州市发改委页面记全园占地 62 亩（含东/中/西三园，中部景区约 18.5 亩，西部约 12.5 亩；其他口径约 50,000–52,000㎡）。',
    landmarks: [
      { name: '秫香馆', zone: '东花园' },
      { name: '涵青亭', zone: '东花园' },
      { name: '天泉亭', zone: '东花园' },
      { name: '芙蓉榭', zone: '东花园' },
      { name: '缀云峰', zone: '东花园' },
      { name: '香洲', aliases: ['野航'], zone: '中花园' },
      { name: '雪香云蔚亭', zone: '中花园' },
      { name: '梧竹幽居', zone: '中花园' },
      { name: '松风水阁', aliases: ['听松风处'], zone: '中花园' },
      { name: '小飞虹', zone: '中花园' },
      { name: '远香堂', zone: '中花园' },
      { name: '海棠春坞', zone: '中花园' },
      { name: '听雨轩', zone: '中花园' },
      { name: '玉兰堂', zone: '中花园' },
      { name: '笠亭', zone: '西花园' },
      { name: '宜两亭', zone: '西花园' },
      { name: '卅六鸳鸯馆', aliases: ['三十六鸳鸯馆', '十八曼陀罗花馆'], zone: '西花园' },
      { name: '倒影楼', zone: '西花园' },
      { name: '留听阁', zone: '西花园' },
      { name: '浮翠阁', zone: '西花园' },
      { name: '塔影亭', zone: '西花园' },
      { name: '与谁同坐轩', zone: '西花园' },
      { name: '波形廊', aliases: ['波形水廊', '水廊'], zone: '西花园' },
    ],
  },

  liuyuan: {
    officialSource:
      '苏州市园林和绿化管理局《苏州园林名录》002号《留园》官方档案及刘敦桢《苏州古典园林》',
    officialAreaNote:
      '《苏州园林名录》（第一批）登记面积 20,390㎡（约 30.6 亩），分为中、东、西、北四区。',
    landmarks: [
      { name: '涵碧山房', zone: '中部山水区' },
      { name: '明瑟楼', zone: '中部山水区' },
      { name: '清风池馆', zone: '中部山水区' },
      { name: '曲溪楼', zone: '中部山水区' },
      { name: '远翠阁', zone: '中部山水区' },
      { name: '闻木樨香轩', zone: '中部山水区' },
      { name: '可亭', zone: '中部山水区' },
      { name: '濠濮亭', zone: '中部山水区' },
      { name: '小蓬莱', zone: '中部山水区' },
      { name: '五峰仙馆', aliases: ['楠木厅'], zone: '东部厅院区' },
      { name: '林泉耆硕之馆', aliases: ['鸳鸯厅'], zone: '东部厅院区' },
      { name: '冠云峰', zone: '东部厅院区' },
      { name: '冠云楼', zone: '东部厅院区' },
      { name: '揖峰轩', zone: '东部厅院区' },
      { name: '石林小院', zone: '东部厅院区' },
      { name: '又一村', aliases: ['舒啸亭'], zone: '北西园区' },
    ],
  },

  wangshiyuan: {
    officialSource:
      '苏州市园林和绿化管理局《苏州园林名录》003号《网师园》官方档案及刘敦桢《苏州古典园林》',
    officialAreaNote:
      '《苏州园林名录》（第一批）登记面积 5,970㎡（约 8.95 亩），含东宅、中园彩霞池与西院殿春簃。',
    landmarks: [
      { name: '万卷堂', zone: '东部住宅区' },
      { name: '撷秀楼', zone: '东部住宅区' },
      { name: '彩霞池', zone: '中部主景区' },
      { name: '月到风来亭', zone: '中部主景区' },
      { name: '濯缨水阁', zone: '中部主景区' },
      { name: '看松读画轩', zone: '中部主景区' },
      { name: '竹外一枝轩', zone: '中部主景区' },
      { name: '小山丛桂轩', zone: '中部主景区' },
      { name: '集虚斋', zone: '中部主景区' },
      { name: '引静桥', zone: '中部主景区' },
      { name: '射鸭廊', zone: '中部主景区' },
      { name: '殿春簃', zone: '西部内园' },
      { name: '冷泉亭', aliases: ['涵碧泉'], zone: '西部内园' },
    ],
  },

  huanxiushanzhuang: {
    officialSource:
      '苏州市园林和绿化管理局《苏州园林名录》004号《环秀山庄》官方档案及刘敦桢《苏州古典园林》',
    officialAreaNote:
      '《苏州园林名录》（第一批）登记面积 1,950㎡（不足三亩），核心戈裕良太湖石假山占地约半亩、高逾 7 米。',
    landmarks: [
      { name: '戈裕良太湖石假山', aliases: ['太湖石假山', '戈氏假山', '假山主峰'], zone: '中央假山区' },
      { name: '有谷堂', aliases: ['四面厅'], zone: '北侧观山区' },
      { name: '飞雪泉', aliases: ['飞雪池', '飞雪潭'], zone: '山麓水潭区' },
      { name: '问泉亭', zone: '西侧观泉区' },
      { name: '补秋舫', zone: '东南山麓区' },
      { name: '半潭秋水一房山亭', aliases: ['半潭秋水一房山'], zone: '西北山隅区' },
      { name: '边楼', aliases: ['求自楼'], zone: '外围院落' },
      { name: '环秀曲廊', aliases: ['曲廊', '游廊'], zone: '围合廊道' },
    ],
  },

  canglangting: {
    officialSource:
      '苏州市园林和绿化管理局《苏州园林名录》005号《沧浪亭》官方档案及刘敦桢《苏州古典园林》',
    officialAreaNote:
      '《苏州园林名录》（第一批）登记面积 14,460㎡（约 21.7 亩），外水内山格局，北西两面设百八花窗复廊。',
    landmarks: [
      { name: '沧浪亭', zone: '中央土石山巅' },
      { name: '复廊', aliases: ['百八花窗复廊', '临水复廊', '花窗廊'], zone: '北西外河界' },
      { name: '面水轩', zone: '北岸临水区' },
      { name: '观鱼处', zone: '西北临水区' },
      { name: '明道堂', zone: '南部主厅区' },
      { name: '翠玲珑', zone: '西南竹院区' },
      { name: '看山楼', zone: '西南高台区' },
      { name: '藕花水榭', zone: '东南小池区' },
      { name: '五百名贤祠', zone: '西南祠堂区' },
      { name: '清香馆', zone: '东侧雅院' },
      { name: '闻妙香室', aliases: ['瑶华境界'], zone: '中南书斋区' },
    ],
  },

  shizilin: {
    officialSource:
      '苏州市园林和绿化管理局《苏州园林名录》006号《狮子林》官方档案及刘敦桢《苏州古典园林》',
    officialAreaNote:
      '《苏州园林名录》（第一批）登记面积 11,120㎡（约 16.7 亩），太湖石旱假山迷宫占地逾 1,100㎡。',
    landmarks: [
      { name: '燕誉堂', zone: '东部大厅区' },
      { name: '小方厅', zone: '东部厅院区' },
      { name: '指柏轩', zone: '中南山前区' },
      { name: '太湖石假山群', aliases: ['假山迷宫', '九狮峰', '狮子峰'], zone: '南部假山迷宫区' },
      { name: '卧云室', zone: '假山顶层' },
      { name: '真趣亭', zone: '北部荷池岸' },
      { name: '湖心亭', zone: '荷池中央' },
      { name: '石舫', zone: '荷池西岸' },
      { name: '暗香疏影楼', zone: '荷池北岸' },
      { name: '问梅阁', zone: '西部高坡区' },
      { name: '立雪堂', zone: '东北书堂区' },
      { name: '修竹阁', zone: '西部高坡区' },
      { name: '古碑长廊', aliases: ['听雨楼碑廊', '碑廊'], zone: '北侧长廊' },
    ],
  },

  yipu: {
    officialSource:
      '苏州市园林和绿化管理局《苏州园林名录》007号《艺圃》官方档案及刘敦桢《苏州古典园林》',
    officialAreaNote:
      '《苏州园林名录》（第一批）登记面积 5,450㎡（约 8.2 亩），明代文人园格局保存最完整。',
    landmarks: [
      { name: '延光阁', zone: '北岸主水榭' },
      { name: '乳鱼亭', zone: '西南池崖（明代原构）' },
      { name: '博雅堂', zone: '北院正厅' },
      { name: '芹庐小院', aliases: ['芹庐'], zone: '东南园中园' },
      { name: '响月廊', zone: '东池岸' },
      { name: '渡香桥', zone: '池东南湾' },
      { name: '浴鸥小院', aliases: ['浴鸥'], zone: '西南水巷小院' },
      { name: '思嗜轩', zone: '西南院落' },
      { name: '池南土石假山', aliases: ['南山假山', '假山悬崖'], zone: '南岸假山区' },
      { name: '朝爽亭', zone: '池南高台' },
    ],
  },

  ouyuan: {
    officialSource:
      '苏州市园林和绿化管理局《苏州园林名录》008号《耦园》官方档案及刘敦桢《苏州古典园林》',
    officialAreaNote:
      '《苏州园林名录》（第一批）登记面积 7,740㎡（约 11.6 亩），一宅居中、东西双园并置，三面临河。',
    landmarks: [
      { name: '载酒堂', zone: '中路宅第' },
      { name: '城曲草堂', zone: '东园主厅' },
      { name: '黄石假山', aliases: ['留云岫', '东园黄石假山'], zone: '东园主山区' },
      { name: '受月池', zone: '东园山前窄池' },
      { name: '山水间', zone: '东园东轩' },
      { name: '魁星阁', zone: '东园东南高阁' },
      { name: '望月亭', zone: '东园东岸' },
      { name: '听橹楼', aliases: ['水码头'], zone: '东园临河码头' },
      { name: '还砚斋', zone: '东园南院' },
      { name: '织帘老屋', zone: '西园书斋区' },
      { name: '藏书楼', zone: '西园书斋区' },
      { name: '西园湖石假山', aliases: ['湖石假山'], zone: '西园庭院' },
    ],
  },

  tuisiyuan: {
    officialSource:
      '苏州市园林和绿化管理局《苏州园林名录》042号《退思园》官方档案（第二批）及《同里退思园志》',
    officialAreaNote:
      '《苏州园林名录》（第二批）登记面积 5,670㎡（约 8.5 亩），东西横向五段展开，东部为“贴水园”。',
    landmarks: [
      { name: '畹芗楼', zone: '中部内宅' },
      { name: '坐春望月楼', zone: '中庭过渡区' },
      { name: '退思草堂', zone: '花园北岸核心' },
      { name: '闹红一舸', aliases: ['石舫', '旱船'], zone: '花园西南水际' },
      { name: '揽胜阁', zone: '花园西北角' },
      { name: '岁寒居', aliases: ['三友亭'], zone: '花园东岸' },
      { name: '水香榭', aliases: ['菰雨生凉轩', '菰雨生凉'], zone: '花园东岸' },
      { name: '眠云亭', zone: '花园东南假山巅' },
      { name: '辛台', zone: '花园南岸' },
      { name: '琴房', zone: '花园西南' },
      { name: '天桥', aliases: ['九曲回廊'], zone: '花园东侧立体长廊' },
      { name: '清风月洞门', aliases: ['清风门', '月洞门'], zone: '宅园分界' },
    ],
  },
};

/**
 * 经 Wikimedia Commons API 核验的公开授权实景摄影参照（27 座：世遗 9 园 + 旗舰 9 园 + 名录代表 9 园）
 * 所有 `imageUrl` 均指向 Wikimedia 官方 `upload.wikimedia.org` 960px 缩略图或原图，
 * 所有 `license` / `author` 均与 Wikimedia Commons 文件页实时元信息核对一致。
 */
export const VERIFIED_PHOTO_REFS: Record<string, VerifiedPhotoRef> = {
  zhuozhengyuan: {
    title: '拙政园 · 荷风四面亭与中园池景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/4/41/Humble_garden_lotus_pavilion.jpg/960px-Humble_garden_lotus_pavilion.jpg',
    sourcePageUrl: 'https://commons.wikimedia.org/wiki/File:Humble_garden_lotus_pavilion.jpg',
    license: 'CC BY-SA 3.0',
    author: 'Lamassu Design Gurdjieff',
    caption: '拙政园中园水面与荷风四面亭实景，展现明代园林广水双岛、疏朗平远之致。',
  },
  liuyuan: {
    title: '留园 · 五峰仙馆实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/8/84/Lingering_Garden_-_%E4%BA%94%E5%B3%B0%E4%BB%99%E9%A6%86_20220904.jpg/960px-Lingering_Garden_-_%E4%BA%94%E5%B3%B0%E4%BB%99%E9%A6%86_20220904.jpg',
    sourcePageUrl:
      'https://commons.wikimedia.org/wiki/File:Lingering_Garden_-_%E4%BA%94%E5%B3%B0%E4%BB%99%E9%A6%86_20220904.jpg',
    license: 'CC BY-SA 4.0',
    author: '颐园居',
    caption: '留园东区五峰仙馆（楠木厅）庭院实景，展现苏州古典园林体量最宏大的厅堂风貌。',
  },
  wangshiyuan: {
    title: '网师园 · 彩霞池与月到风来亭实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/4/46/Garden_of_the_Master_of_Nets_%E7%BD%91%E5%B8%88%E5%9B%AD_%287440637706%29.jpg/960px-Garden_of_the_Master_of_Nets_%E7%BD%91%E5%B8%88%E5%9B%AD_%287440637706%29.jpg',
    sourcePageUrl:
      'https://commons.wikimedia.org/wiki/File:Garden_of_the_Master_of_Nets_%E7%BD%91%E5%B8%88%E5%9B%AD_(7440637706).jpg',
    license: 'CC BY-SA 2.0',
    author: 'Caitriana Nicholson',
    caption: '网师园彩霞池环水亭阁实景，呈现“以少胜多、小园极则”的精炼亲水尺度。',
  },
  huanxiushanzhuang: {
    title: '环秀山庄 · 戈裕良太湖石假山主峰与山洞实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/d/dd/Mountain_garden_main_grotto.jpg/960px-Mountain_garden_main_grotto.jpg',
    sourcePageUrl: 'https://commons.wikimedia.org/wiki/File:Mountain_garden_main_grotto.jpg',
    license: 'CC BY-SA 3.0',
    author: 'Lamassu Design Gurdjieff',
    caption: '清嘉庆十二年戈裕良所叠太湖石假山主峰与石洞实景，展现“咫尺之内瞻万里”的叠山绝艺。',
  },
  canglangting: {
    title: '沧浪亭 · 山巅石柱方亭实景',
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/2/2c/Canglangting.jpg',
    sourcePageUrl: 'https://commons.wikimedia.org/wiki/File:Canglangting.jpg',
    license: 'Public domain',
    author: '张骐',
    caption: '苏州现存最古宋代名园沧浪亭山巅石亭实景，苍木掩映间尽显宋韵古朴风骨。',
  },
  shizilin: {
    title: '狮子林 · 太湖石假山群与水景实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/e/ef/20090905_Suzhou_Lion_Grove_Garden_4502.jpg/960px-20090905_Suzhou_Lion_Grove_Garden_4502.jpg',
    sourcePageUrl:
      'https://commons.wikimedia.org/wiki/File:20090905_Suzhou_Lion_Grove_Garden_4502.jpg',
    license: 'CC BY-SA 4.0',
    author: 'Jakub Hałun',
    caption: '狮子林元代禅意太湖石假山峰林与碧水实景，再现“假山王国”群峰起伏奇观。',
  },
  yipu: {
    title: '艺圃 · 延光阁与中池水景实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/e/ea/The_Garden_of_Cultivation.jpg/960px-The_Garden_of_Cultivation.jpg',
    sourcePageUrl: 'https://commons.wikimedia.org/wiki/File:The_Garden_of_Cultivation.jpg',
    license: 'CC BY-SA 4.0',
    author: 'Gin783',
    caption: '艺圃明代水池与南山假山实景，尽显《长物志》疏朗清雅的明代文人园本色。',
  },
  ouyuan: {
    title: '耦园 · 东园黄石假山与受月池实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a9/Couple%27s_Retreat_Garden.jpg/960px-Couple%27s_Retreat_Garden.jpg',
    sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Couple's_Retreat_Garden.jpg",
    license: 'CC BY-SA 4.0',
    author: '钉钉',
    caption: '耦园东园受月池与黄石假山实景，呈现清代苏州黄石叠山雄浑壁立之美。',
  },
  tuisiyuan: {
    title: '退思园 · 贴水池苑与亭阁实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2e/Retreat_%26_Reflection_Garden_1.jpg/960px-Retreat_%26_Reflection_Garden_1.jpg',
    sourcePageUrl:
      'https://commons.wikimedia.org/wiki/File:Retreat_%26_Reflection_Garden_1.jpg',
    license: 'CC BY-SA 4.0',
    author: 'EditQ',
    caption: '吴江同里退思园“贴水园”实景，亭台楼阁低贴水面，宛若浮波画舟。',
  },
  'yi-yuan': {
    title: '怡园 · 中池石桥与亭廊实景',
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/f/fc/Yiyuan.jpg',
    sourcePageUrl: 'https://commons.wikimedia.org/wiki/File:Yiyuan.jpg',
    license: 'Public domain',
    author: '张骐',
    caption: '清末集诸园之长的怡园碧池曲廊实景，复廊花窗与湖石峰峦层次明快。',
  },
  'ke-yuan': {
    title: '可园 · 博约楼与中心水池实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/9/96/Ke_Garden_in_Suzhou_2012-03.JPG/960px-Ke_Garden_in_Suzhou_2012-03.JPG',
    sourcePageUrl: 'https://commons.wikimedia.org/wiki/File:Ke_Garden_in_Suzhou_2012-03.JPG',
    license: 'CC BY 3.0',
    author: '猫猫的日记本',
    caption: '苏州现存唯一书院园林可园一池居中实景，与街对面的沧浪亭隔水成双璧。',
  },
  'qu-yuan': {
    title: '曲园 · 俞樾故居春在堂与曲水亭实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9b/Quyuan.JPG/960px-Quyuan.JPG',
    sourcePageUrl: 'https://commons.wikimedia.org/wiki/File:Quyuan.JPG',
    license: 'Public domain',
    author: 'Dingar',
    caption: '清代朴学大师俞樾故居曲园实景，展现曲尺形袖珍文人书斋园林妙趣。',
  },
  'wufeng-yuan': {
    title: '五峰园 · 明代五老太湖石峰实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/1/11/Taihu_stone_peaks_in_Wufeng_Garden.jpg/960px-Taihu_stone_peaks_in_Wufeng_Garden.jpg',
    sourcePageUrl:
      'https://commons.wikimedia.org/wiki/File:Taihu_stone_peaks_in_Wufeng_Garden.jpg',
    license: 'CC BY-SA 4.0',
    author: 'Makecat',
    caption: '明代五峰园丈人峰等五座高大太湖石孤峰实景，峻峭挺拔。',
  },
  'xi-yuan': {
    title: '西园戒幢律寺 · 放生池与湖心亭实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9a/Xiyuan_Temple%2C_Suzhou_%287%29.jpg/960px-Xiyuan_Temple%2C_Suzhou_%287%29.jpg',
    sourcePageUrl: 'https://commons.wikimedia.org/wiki/File:Xiyuan_Temple,_Suzhou_(7).jpg',
    license: 'CC BY-SA 2.0',
    author: 'kevinmcgill',
    caption: '西园戒幢律寺烟波放生池与九曲石桥湖心亭实景，展现寺园合一的大气禅境。',
  },
  'hanshan-si': {
    title: '寒山寺 · 钟楼与古刹庭园实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/b/bf/Bell_tower_of_Hanshan_temple.jpg/960px-Bell_tower_of_Hanshan_temple.jpg',
    sourcePageUrl: 'https://commons.wikimedia.org/wiki/File:Bell_tower_of_Hanshan_temple.jpg',
    license: 'CC BY 4.0',
    author: 'Sun Jiao (Interaccoonale)',
    caption: '枫桥畔千年古刹寒山寺明黄院墙与钟楼实景，承传《枫桥夜泊》千年诗韵。',
  },
  'beiban-yuan': {
    title: '北半园 · 陆氏半园水池与二层半重阁实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f6/%E5%8C%97%E5%8D%8A%E5%9B%AD.JPG/960px-%E5%8C%97%E5%8D%8A%E5%9B%AD.JPG',
    sourcePageUrl: 'https://commons.wikimedia.org/wiki/File:%E5%8C%97%E5%8D%8A%E5%9B%AD.JPG',
    license: 'CC BY-SA 4.0',
    author: 'Antigng',
    caption: '白塔东路北半园（陆氏半园）清池与罕见二层半重阁实景，寄托“知足常乐”哲思。',
  },
  'zhizaoshu-jiuzhi': {
    title: '织造署旧址 · 江南名石瑞云峰实景',
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/9/9d/%E7%91%9E%E4%BA%91%E5%B3%B0.jpg',
    sourcePageUrl: 'https://commons.wikimedia.org/wiki/File:%E7%91%9E%E4%BA%91%E5%B3%B0.jpg',
    license: 'CC BY-SA 3.0',
    author: 'Pillarchang',
    caption: '苏州织造署旧址内“妍巧甲于江南”的太湖石名峰瑞云峰实景。',
  },
  'suzhou-museum-garden': {
    title: '苏州博物馆花园 · 贝聿铭片石假山与中央水庭实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/f/fe/Garden_Rocks_at_the_Central_Water_Court.jpg/960px-Garden_Rocks_at_the_Central_Water_Court.jpg',
    sourcePageUrl:
      'https://commons.wikimedia.org/wiki/File:Garden_Rocks_at_the_Central_Water_Court.jpg',
    license: 'CC BY-SA 4.0',
    author: 'Kathyljy',
    caption: '贝聿铭“以壁为纸、以石为绘”的苏州博物馆片石假山与白墙静水实景。',
  },
  'beisi-ta': {
    title: '北寺塔 · 报恩寺塔与古刹庭园实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/9/92/20090905_Suzhou_North_Temple_Pagoda_4611.jpg/960px-20090905_Suzhou_North_Temple_Pagoda_4611.jpg',
    sourcePageUrl:
      'https://commons.wikimedia.org/wiki/File:20090905_Suzhou_North_Temple_Pagoda_4611.jpg',
    license: 'CC BY-SA 4.0',
    author: 'Jakub Hałun',
    caption: '姑苏古城标志性南宋九级木檐砖塔北寺塔实景，亦为拙政园借景远标的。',
  },
  'fangta-yuan': {
    title: '方塔园 · 常熟南宋崇教兴福寺方塔实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/3/3c/%E5%B8%B8%E7%86%9F%E5%AE%8B%E5%B4%87%E6%95%99%E5%85%B4%E7%A6%8F%E5%AF%BA%E6%96%B9%E5%A1%94.jpg',
    sourcePageUrl:
      'https://commons.wikimedia.org/wiki/File:%E5%B8%B8%E7%86%9F%E5%AE%8B%E5%B4%87%E6%95%99%E5%85%B4%E7%A6%8F%E5%AF%BA%E6%96%B9%E5%A1%94.jpg',
    license: 'CC BY-SA 3.0',
    author: 'Haier7917',
    caption: '常熟方塔园南宋建炎年间方形九级砖木宝塔实景，与宋井古银杏相映。',
  },
  'baosheng-si': {
    title: '保圣寺 · 甪直古刹庭院实景',
    imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/0/0f/Bao_Sheng_Temple.jpg',
    sourcePageUrl: 'https://commons.wikimedia.org/wiki/File:Bao_Sheng_Temple.jpg',
    license: 'CC BY-SA 3.0',
    author: 'Gisling',
    caption: '吴中甪直始建于南朝梁代的千年名刹保圣寺实景，以唐代杨惠之塑壁罗汉驰名。',
  },
  'guyanwu-guju': {
    title: '顾炎武故居 · 昆山千灯顾园实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/6/64/%E5%8D%83%E7%81%AF%E5%8F%A4%E9%95%87%E9%A1%BE%E7%82%8E%E6%AD%A6%E6%95%85%E5%B1%85%E9%A1%BE%E5%9B%AD.jpg/960px-%E5%8D%83%E7%81%AF%E5%8F%A4%E9%95%87%E9%A1%BE%E7%82%8E%E6%AD%A6%E6%95%85%E5%B1%85%E9%A1%BE%E5%9B%AD.jpg',
    sourcePageUrl:
      'https://commons.wikimedia.org/wiki/File:%E5%8D%83%E7%81%AF%E5%8F%A4%E9%95%87%E9%A1%BE%E7%82%8E%E6%AD%A6%E6%95%85%E5%B1%85%E9%A1%BE%E5%9B%AD.jpg',
    license: 'CC BY-SA 3.0',
    author: 'Gisling',
    caption: '昆山千灯古镇明清大儒顾炎武故居与后园“顾园”实景。',
  },
  'hongyin-shanfang': {
    title: '虹饮山房 · 木渎山塘街古园与太湖石实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3e/%E6%9C%A8%E6%B8%8E%E8%99%B9%E9%A5%AE%E5%B1%B1%E6%88%BF%E5%A4%AA%E6%B9%96%E7%9F%B3.JPG/960px-%E6%9C%A8%E6%B8%8E%E8%99%B9%E9%A5%AE%E5%B1%B1%E6%88%BF%E5%A4%AA%E6%B9%96%E7%9F%B3.JPG',
    sourcePageUrl:
      'https://commons.wikimedia.org/wiki/File:%E6%9C%A8%E6%B8%8E%E8%99%B9%E9%A5%AE%E5%B1%B1%E6%88%BF%E5%A4%AA%E6%B9%96%E7%9F%B3.JPG',
    license: 'CC BY-SA 3.0',
    author: 'Gisling',
    caption: '木渎古镇虹饮山房（乾隆民间行宫）园内太湖奇石与清代亭宇实景。',
  },
  'shangzhitang-wuzhai': {
    title: '尚志堂吴宅 · 苏州工艺美术博物馆实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/b/bb/Suzhou_Shangzhitang_Wuzhai_2015.04.25_12-18-23.jpg/960px-Suzhou_Shangzhitang_Wuzhai_2015.04.25_12-18-23.jpg',
    sourcePageUrl:
      'https://commons.wikimedia.org/wiki/File:Suzhou_Shangzhitang_Wuzhai_2015.04.25_12-18-23.jpg',
    license: 'CC BY-SA 4.0',
    author: 'Zhangzhugang',
    caption: '西北街清乾隆尚志堂吴宅砖雕与庭院实景，现为苏州工艺美术博物馆。',
  },
  'quanjin-huiguan': {
    title: '全晋会馆 · 中国昆曲博物馆古戏台实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d6/Suzhou_Quanjin_Huiguan%2C_2021-06-08_03.jpg/960px-Suzhou_Quanjin_Huiguan%2C_2021-06-08_03.jpg',
    sourcePageUrl:
      'https://commons.wikimedia.org/wiki/File:Suzhou_Quanjin_Huiguan,_2021-06-08_03.jpg',
    license: 'CC BY-SA 4.0',
    author: 'Siyuwj',
    caption: '平江路中张家巷清光绪全晋会馆（中国昆曲博物馆）建筑与庭院实景。',
  },
  'zhongwang-fu': {
    title: '忠王府 · 太平天国忠王府殿宇与古庭实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/1/11/Suzhou_Taipingtianguo_Zhongwang_Fu_2015.04.23_07-58-19.jpg/960px-Suzhou_Taipingtianguo_Zhongwang_Fu_2015.04.23_07-58-19.jpg',
    sourcePageUrl:
      'https://commons.wikimedia.org/wiki/File:Suzhou_Taipingtianguo_Zhongwang_Fu_2015.04.23_07-58-19.jpg',
    license: 'CC BY-SA 4.0',
    author: 'Zhangzhugang',
    caption: '东北街首批全国重点文保太平天国忠王府实景，紧邻拙政园与苏州博物馆。',
  },
  'dongshan-diaohualou': {
    title: '东山雕花楼 · 春在楼外景实景',
    imageUrl:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/4/41/Dongshandiaohualou.jpg/960px-Dongshandiaohualou.jpg',
    sourcePageUrl: 'https://commons.wikimedia.org/wiki/File:Dongshandiaohualou.jpg',
    license: 'CC BY 2.5',
    author: 'Gisling',
    caption: '吴中东山镇民国香山帮砖木石金四雕绝作“春在楼”（东山雕花楼）实景。',
  },
};
