import type { FabledId, RoleId } from './roles';
import type { SlotId } from './types';
import { nightsFor, withTravellerSlots } from './nightOrder';

export type ScriptId = 'tb' | 'bmr' | 'alvsal' | 'spooky' | 'whispers' | 'sunset' | 'sv'
  | 'beach' | 'firstsight' | 'flowers' | 'jiangcheng' | 'halloween' | 'babybus' | 'orange' | 'nightfall';

/** 一个剧本 = 角色表 + 夜晚顺序 */
export interface ScriptDef {
  /** 自由配板的是 'custom' */
  id: ScriptId | 'custom';
  name: string;
  min: number;
  max: number;
  blurb: string;
  roles: RoleId[];
  fabled: FabledId[];
  firstNight: SlotId[];
  otherNights: SlotId[];
  /** 首夜信息位（F4）最多 2 个的限制只对暗流涌动有意义 */
  f4Cap?: boolean;
  /** 剧本图（public/scripts 下的文件名）；没有就由网页画一张 */
  image?: string;
  /**
   * 邪恶补偿：实战里邪恶不容易赢的剧本，局势分多算给善良方这么多分，推荐更常帮邪恶。越大邪恶越强。
   * （不动一键配板：按角色强弱往偏邪恶挑会让男爵几乎每局都在、投毒者几乎消失）
   */
  evilBoost?: number;
  /** 中文社区玩家做的剧本（选剧本页单独一组；暂时只给真人说书人用） */
  community?: boolean;
}

const SV_ROLES: RoleId[] = [
  'clockmaker', 'dreamer', 'snakecharmer', 'mathematician', 'flowergirl', 'towncrier', 'oracle', 'savant', 'seamstress', 'philosopher',
  'artist', 'juggler', 'sage', 'mutant', 'sweetheart', 'barber', 'klutz', 'eviltwin', 'witch', 'cerenovus', 'pithag',
  'fanggu', 'vigormortis', 'nodashii', 'vortox',
];

export const SCRIPTS: Record<ScriptId, ScriptDef> = {
  tb: {
    id: 'tb',
    name: '暗流涌动',
    min: 5,
    max: 15,
    blurb: '新手本：恶魔是小恶魔，规则最直白，信息角色多。',
    roles: [
      'washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller', 'undertaker', 'monk', 'ravenkeeper',
      'virgin', 'slayer', 'soldier', 'mayor', 'butler', 'drunk', 'recluse', 'saint', 'poisoner', 'spy', 'scarletwoman', 'baron', 'imp',
    ],
    fabled: [],
    firstNight: ['dusk', 'bureaucrat', 'thief', 'minionInfo', 'demonInfo', 'poisoner', 'washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller', 'butler', 'spy', 'dawn'],
    otherNights: ['dusk', 'bureaucrat', 'thief', 'poisoner', 'monk', 'scarletwoman', 'imp', 'ravenkeeper', 'empath', 'fortuneteller', 'undertaker', 'butler', 'spy', 'dawn'],
    f4Cap: true,
    image: 'tb.jpg',
    // 实测几局邪恶很少赢
    evilBoost: 10,
  },
  bmr: {
    id: 'bmr',
    name: '暗月初升',
    min: 7,
    max: 15,
    blurb: '每晚死人多、复活也多：恶魔有四种，好人靠保护和醉酒互相拉扯。',
    roles: [
      'grandmother', 'sailor', 'chambermaid', 'exorcist', 'innkeeper', 'gambler', 'gossip', 'courtier', 'professor', 'minstrel',
      'tealady', 'pacifist', 'fool', 'goon', 'lunatic', 'tinker', 'moonchild',
      'godfather', 'devilsadvocate', 'assassin', 'mastermind', 'zombuul', 'pukka', 'shabaloth', 'po',
    ],
    fabled: [],
    firstNight: ['dusk', 'bureaucrat', 'thief', 'minionInfo', 'lunatic', 'demonInfo', 'sailor', 'courtier', 'godfather', 'devilsadvocate', 'pukka', 'grandmother', 'chambermaid', 'dawn'],
    otherNights: [
      'dusk', 'bureaucrat', 'thief', 'sailor', 'innkeeper', 'courtier', 'gambler', 'devilsadvocate', 'lunatic', 'exorcist',
      'zombuul', 'pukka', 'shabaloth', 'po', 'assassin', 'godfather', 'professor', 'gossip', 'tinker', 'moonchild', 'chambermaid', 'dawn',
    ],
    image: 'bmr.jpg',
    // 跑几百局算出来的：开局约三到四成的局推荐会帮邪恶（和暗流涌动一致）
    evilBoost: 9,
  },
  alvsal: {
    id: 'alvsal',
    name: '王不见王',
    min: 7,
    max: 15,
    blurb: '恶魔哈迪寂亚每晚点三个人，让他们自己决定生死；戏法师猜中全部邪恶就直接获胜。',
    roles: [
      'librarian', 'investigator', 'chef', 'dreamer', 'bountyhunter', 'empath', 'general',
      'balloonist', 'alsaahir', 'savant', 'seamstress', 'fisherman', 'banshee',
      'recluse', 'drunk', 'sweetheart', 'barber', 'plaguedoctor',
      'spy', 'poisoner', 'baron', 'harpy', 'marionette', 'alhadikhia',
    ],
    fabled: [],
    firstNight: [
      'dusk', 'bureaucrat', 'thief', 'minionInfo', 'demonInfo', 'marionette', 'poisoner', 'harpy', 'librarian', 'investigator',
      'chef', 'empath', 'dreamer', 'seamstress', 'balloonist', 'spy', 'bountyhunter', 'general', 'dawn',
    ],
    otherNights: [
      'dusk', 'bureaucrat', 'thief', 'poisoner', 'stPoisoner', 'harpy', 'stHarpy', 'alhadikhia', 'sweetheart', 'barber', 'plaguedoctor',
      'empath', 'dreamer', 'seamstress', 'balloonist', 'general', 'spy', 'bountyhunter', 'dawn',
    ],
    image: 'alvsal.jpg',
    // 跑几百局算出来的：开局约三到四成的局推荐会帮邪恶（和暗流涌动一致）
    evilBoost: 12,
  },
  spooky: {
    id: 'spooky',
    name: '幽灵茶会',
    min: 5,
    max: 6,
    blurb: '涡流在场时所有镇民信息都是假的；小怪宝没有恶魔玩家，由爪牙轮流照看。',
    roles: [
      'chef', 'empath', 'chambermaid', 'artist', 'pixie', 'cannibal', 'klutz', 'lunatic',
      'fearmonger', 'widow', 'scarletwoman', 'vortox', 'lilmonsta',
    ],
    fabled: ['sentinel', 'duchess'],
    firstNight: ['dusk', 'bureaucrat', 'thief', 'minionInfo', 'lunatic', 'demonInfo', 'lilmonsta', 'widow', 'fearmonger', 'pixie', 'chef', 'empath', 'chambermaid', 'dawn'],
    otherNights: ['dusk', 'bureaucrat', 'thief', 'duchess', 'fearmonger', 'scarletwoman', 'lunatic', 'vortox', 'lilmonsta', 'empath', 'chambermaid', 'dawn'],
    image: 'spooky.jpg',
  },
  whispers: {
    id: 'whispers',
    name: '窃窃私语',
    min: 5,
    max: 6,
    blurb: '利维坦晚上不杀人：误杀第 2 个好人或撑到第 5 天结束，邪恶就赢。白天找说书人的角色很多。',
    roles: [
      'artist', 'balloonist', 'fisherman', 'savant', 'amnesiac', 'cannibal', 'lunatic', 'mutant', 'widow', 'goblin', 'leviathan',
    ],
    fabled: [],
    firstNight: ['dusk', 'bureaucrat', 'thief', 'amnesiac', 'minionInfo', 'lunatic', 'demonInfo', 'widow', 'balloonist', 'dawn'],
    otherNights: ['dusk', 'bureaucrat', 'thief', 'amnesiac', 'lunatic', 'balloonist', 'dawn'],
    image: 'whispers.jpg',
  },
  sunset: {
    id: 'sunset',
    name: '残阳高照',
    min: 5,
    max: 6,
    blurb: '恶魔僵怖第一次死是假死，只在白天没人死的晚上杀人；茶艺师、弄臣让好人很难死。',
    roles: ['alchemist', 'undertaker', 'flowergirl', 'exorcist', 'tealady', 'fool', 'recluse', 'drunk', 'devilsadvocate', 'godfather', 'zombuul'],
    fabled: [],
    firstNight: ['dusk', 'bureaucrat', 'thief', 'alchemist', 'minionInfo', 'demonInfo', 'godfather', 'devilsadvocate', 'dawn'],
    otherNights: ['dusk', 'bureaucrat', 'thief', 'devilsadvocate', 'exorcist', 'zombuul', 'godfather', 'undertaker', 'flowergirl', 'dawn'],
    image: 'sunset.jpg',
    // 跑几百局算出来的：开局约三到四成的局推荐会帮邪恶（和暗流涌动一致）
    evilBoost: 11,
  },
  sv: {
    id: 'sv',
    name: '梦殒春宵',
    min: 5,
    max: 15,
    blurb: '角色会变来变去：麻脸巫婆给人换角色，舞蛇人可能变成恶魔。疯狂、醉酒和中毒到处都是，信息要靠数学家来校准。',
    roles: SV_ROLES,
    // 跑几百局算出来的：开局约三到四成的局推荐会帮邪恶（和暗流涌动一致）
    evilBoost: 15,
    fabled: [],
    ...nightsFor(SV_ROLES),
  },
  beach: {
    id: 'beach',
    name: '沙滩之子',
    min: 7,
    max: 15,
    blurb: '海之子没有爪牙、外来者成群；泰坦可能占了爪牙的位置，代号X在某一夜一次毒倒一片。',
    roles: ['librarian', 'noble', 'pixie', 'fortuneteller', 'villageidiot', 'balloonist', 'general', 'highpriestess', 'ladyoflake', 'towncrier', 'bard', 'riddler', 'alchemist', 'atheist', 'drunk', 'mutant', 'damsel', 'titan', 'harpy', 'witch', 'cerenovus', 'godfather', 'codex', 'fanggu', 'vigormortis', 'lilmonsta', 'seaborn'],
    fabled: [],
    ...nightsFor(['librarian', 'noble', 'pixie', 'fortuneteller', 'villageidiot', 'balloonist', 'general', 'highpriestess', 'ladyoflake', 'towncrier', 'bard', 'riddler', 'alchemist', 'atheist', 'drunk', 'mutant', 'damsel', 'titan', 'harpy', 'witch', 'cerenovus', 'godfather', 'codex', 'fanggu', 'vigormortis', 'lilmonsta', 'seaborn'], []),
    image: 'beach.jpg',
    community: true,
  },
  firstsight: {
    id: 'firstsight',
    name: '只若初见',
    min: 7,
    max: 15,
    blurb: '公主、茶艺师护着好人，痢蛭和限让镇民成片中毒；解谜大师和食人魔把阵营搅乱。',
    roles: ['investigator', 'grandmother', 'fortuneteller', 'sailor', 'chambermaid', 'monk', 'gambler', 'seamstress', 'princess', 'fisherman', 'alsaahir', 'tealady', 'farmer', 'recluse', 'moonchild', 'puzzlemaster', 'ogre', 'devilsadvocate', 'assassin', 'xaan', 'marionette', 'psychopath', 'imp', 'lleech'],
    fabled: [],
    ...nightsFor(['investigator', 'grandmother', 'fortuneteller', 'sailor', 'chambermaid', 'monk', 'gambler', 'seamstress', 'princess', 'fisherman', 'alsaahir', 'tealady', 'farmer', 'recluse', 'moonchild', 'puzzlemaster', 'ogre', 'devilsadvocate', 'assassin', 'xaan', 'marionette', 'psychopath', 'imp', 'lleech'], []),
    image: 'firstsight.jpg',
    community: true,
  },
  flowers: {
    id: 'flowers',
    name: '葬花深处',
    min: 7,
    max: 15,
    blurb: '恶魔珀可以攒刀；鸩能毒死镇民，秉笔、知府死后或每晚给阵营线索，煞星死了可能拖走邻座。',
    roles: ['grandmother', 'yinyang', 'sailor', 'villageidiot', 'gambler', 'innkeeper', 'flowergirl', 'zhifu', 'philosopher', 'zhen', 'gossip', 'ravenkeeper', 'bingbi', 'goon', 'sweetheart', 'mutant', 'drunk', 'shaxing', 'devilsadvocate', 'godfather', 'cerenovus', 'assassin', 'guodiao', 'po'],
    fabled: ['stormcatcher'],
    ...nightsFor(['grandmother', 'yinyang', 'sailor', 'villageidiot', 'gambler', 'innkeeper', 'flowergirl', 'zhifu', 'philosopher', 'zhen', 'gossip', 'ravenkeeper', 'bingbi', 'goon', 'sweetheart', 'mutant', 'drunk', 'shaxing', 'devilsadvocate', 'godfather', 'cerenovus', 'assassin', 'guodiao', 'po'], ['stormcatcher']),
    image: 'flowers.jpg',
    community: true,
  },
  jiangcheng: {
    id: 'jiangcheng',
    name: '江城·决',
    min: 7,
    max: 15,
    blurb: '四种恶魔轮番上阵，涡流让镇民信息全假；变脸师每天可以换一个能力。',
    roles: ['chef', 'investigator', 'grandmother', 'empath', 'fortuneteller', 'dreamer', 'monk', 'gambler', 'oracle', 'seamstress', 'facechanger', 'artist', 'virgin', 'drunk', 'recluse', 'mutant', 'moonchild', 'scarletwoman', 'godfather', 'cerenovus', 'widow', 'imp', 'vigormortis', 'vortox', 'nodashii'],
    fabled: [],
    ...nightsFor(['chef', 'investigator', 'grandmother', 'empath', 'fortuneteller', 'dreamer', 'monk', 'gambler', 'oracle', 'seamstress', 'facechanger', 'artist', 'virgin', 'drunk', 'recluse', 'mutant', 'moonchild', 'scarletwoman', 'godfather', 'cerenovus', 'widow', 'imp', 'vigormortis', 'vortox', 'nodashii'], []),
    image: 'jiangcheng.jpg',
    community: true,
  },
  halloween: {
    id: 'halloween',
    name: '万圣访客',
    min: 7,
    max: 15,
    blurb: '夜里有人来敲门：开不开门决定生死；要糖小孩到处讨能力，血腥玛丽喊出名字就换人当恶魔。',
    roles: ['washerwoman', 'chef', 'clockmaker', 'empath', 'dreamer', 'balloonist', 'innkeeper', 'undertaker', 'oracle', 'seamstress', 'professor', 'ravenkeeper', 'cannibal', 'trickortreat', 'headless', 'hypnotist', 'assassin', 'poisoner', 'imp', 'nodashii', 'bloodymary'],
    fabled: ['spiritofivory'],
    ...nightsFor(['washerwoman', 'chef', 'clockmaker', 'empath', 'dreamer', 'balloonist', 'innkeeper', 'undertaker', 'oracle', 'seamstress', 'professor', 'ravenkeeper', 'cannibal', 'trickortreat', 'headless', 'hypnotist', 'assassin', 'poisoner', 'imp', 'nodashii', 'bloodymary'], ['spiritofivory']),
    image: 'halloween.jpg',
    community: true,
  },
  babybus: {
    id: 'babybus',
    name: '宝宝巴士',
    min: 5,
    max: 15,
    blurb: '玩偶以为自己是好人；调音师、调香师、送报童给出各种小道消息，浪人能替人挡刀。',
    roles: ['truelover', 'tuner', 'shugenja', 'empath', 'fortuneteller', 'oracle', 'perfumer', 'ronin', 'artist', 'newsboy', 'alsaahir', 'sage', 'silversmith', 'seamstress', 'klutz', 'snitch', 'drunk', 'ogre', 'scarletwoman', 'doll', 'baron', 'goblin', 'imp', 'vortox'],
    fabled: ['angel'],
    ...nightsFor(['truelover', 'tuner', 'shugenja', 'empath', 'fortuneteller', 'oracle', 'perfumer', 'ronin', 'artist', 'newsboy', 'alsaahir', 'sage', 'silversmith', 'seamstress', 'klutz', 'snitch', 'drunk', 'ogre', 'scarletwoman', 'doll', 'baron', 'goblin', 'imp', 'vortox'], ['angel']),
    image: 'babybus.jpg',
    community: true,
  },
  orange: {
    id: 'orange',
    name: '橙意满满',
    min: 7,
    max: 15,
    blurb: '暴君每晚可能杀两个人，卡扎力自己挑爪牙；青衣楼被处决后夜夜杀人，酒托死了让邻座醉倒。',
    roles: ['grandmother', 'noble', 'tuner', 'chongming', 'empath', 'fortuneteller', 'langzhong', 'monk', 'gambler', 'oracle', 'philosopher', 'banshee', 'huguan', 'moonchild', 'jiutuo', 'ogre', 'hermit', 'scarletwoman', 'poisoner', 'godfather', 'marionette', 'qingyilou', 'nodashii', 'kazali', 'tyrant'],
    fabled: ['spiritofivory'],
    ...nightsFor(['grandmother', 'noble', 'tuner', 'chongming', 'empath', 'fortuneteller', 'langzhong', 'monk', 'gambler', 'oracle', 'philosopher', 'banshee', 'huguan', 'moonchild', 'jiutuo', 'ogre', 'hermit', 'scarletwoman', 'poisoner', 'godfather', 'marionette', 'qingyilou', 'nodashii', 'kazali', 'tyrant'], ['spiritofivory']),
    image: 'orange.jpg',
    community: true,
  },
  nightfall: {
    id: 'nightfall',
    name: '夜幕降临',
    min: 7,
    max: 15,
    blurb: '暗流涌动的进阶版：小恶魔和涡流二选一，刺客、精神病患者、魔鬼代言人让白天和夜里都更乱。',
    roles: ['alchemist', 'washerwoman', 'chef', 'fortuneteller', 'monk', 'gambler', 'towncrier', 'seamstress', 'fisherman', 'slayer', 'undertaker', 'ravenkeeper', 'soldier', 'saint', 'mutant', 'klutz', 'moonchild', 'assassin', 'scarletwoman', 'devilsadvocate', 'godfather', 'psychopath', 'imp', 'vortox'],
    fabled: [],
    ...nightsFor(['alchemist', 'washerwoman', 'chef', 'fortuneteller', 'monk', 'gambler', 'towncrier', 'seamstress', 'fisherman', 'slayer', 'undertaker', 'ravenkeeper', 'soldier', 'saint', 'mutant', 'klutz', 'moonchild', 'assassin', 'scarletwoman', 'devilsadvocate', 'godfather', 'psychopath', 'imp', 'vortox'], []),
    image: 'nightfall.jpg',
    community: true,
  },
};

// 手写顺序的剧本补上新加的旅行者步骤（没人当这个旅行者就自动跳过）
for (const sc of Object.values(SCRIPTS)) {
  sc.firstNight = withTravellerSlots(sc.firstNight, true);
  sc.otherNights = withTravellerSlots(sc.otherNights, false);
}

export const SCRIPT_LIST: ScriptDef[] = [
  SCRIPTS.tb, SCRIPTS.bmr, SCRIPTS.sv, SCRIPTS.alvsal, SCRIPTS.spooky, SCRIPTS.whispers, SCRIPTS.sunset,
  SCRIPTS.nightfall, SCRIPTS.firstsight, SCRIPTS.jiangcheng, SCRIPTS.babybus, SCRIPTS.halloween, SCRIPTS.orange, SCRIPTS.flowers, SCRIPTS.beach,
];
