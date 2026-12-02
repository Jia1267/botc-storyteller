import { HB_ROLES, type HbId } from './hbRoles';
export type Team = 'townsfolk' | 'outsider' | 'minion' | 'demon' | 'traveller';

export type RoleId =
  | 'washerwoman' | 'librarian' | 'investigator' | 'chef' | 'empath' | 'fortuneteller'
  | 'undertaker' | 'monk' | 'ravenkeeper' | 'virgin' | 'slayer' | 'soldier' | 'mayor'
  | 'butler' | 'drunk' | 'recluse' | 'saint'
  | 'poisoner' | 'spy' | 'scarletwoman' | 'baron'
  | 'imp'
  // 幽灵茶会 / 窃窃私语
  | 'chambermaid' | 'artist' | 'pixie' | 'cannibal' | 'balloonist' | 'fisherman' | 'savant' | 'amnesiac'
  | 'klutz' | 'lunatic' | 'mutant'
  | 'fearmonger' | 'widow' | 'goblin'
  | 'vortox' | 'lilmonsta' | 'leviathan'
  // 残阳高照
  | 'alchemist' | 'flowergirl' | 'exorcist' | 'tealady' | 'fool' | 'devilsadvocate' | 'godfather' | 'zombuul'
  // 王不见王
  | 'dreamer' | 'bountyhunter' | 'general' | 'alsaahir' | 'seamstress' | 'banshee'
  | 'sweetheart' | 'barber' | 'plaguedoctor' | 'harpy' | 'marionette' | 'alhadikhia'
  // 暗月初升
  | 'grandmother' | 'sailor' | 'innkeeper' | 'gambler' | 'gossip' | 'courtier' | 'professor' | 'minstrel' | 'pacifist'
  | 'goon' | 'tinker' | 'moonchild' | 'assassin' | 'mastermind' | 'pukka' | 'shabaloth' | 'po'
  // 梦殒春宵（另外 10 个已经在上面的剧本里）
  | 'clockmaker' | 'snakecharmer' | 'mathematician' | 'towncrier' | 'oracle' | 'philosopher' | 'juggler' | 'sage'
  | 'eviltwin' | 'witch' | 'cerenovus' | 'pithag' | 'fanggu' | 'nodashii' | 'vigormortis'
  // 实验性角色
  | 'steward' | 'knight' | 'noble' | 'shugenja' | 'highpriestess' | 'king' | 'choirboy' | 'nightwatchman' | 'princess' | 'farmer'
  | 'acrobat' | 'preacher' | 'magician' | 'poppygrower' | 'huntsman'
  | 'golem' | 'zealot' | 'damsel' | 'snitch' | 'puzzlemaster' | 'ogre' | 'hatter' | 'politician' | 'heretic' | 'qutler'
  | 'psychopath' | 'vizier' | 'wraith' | 'mezepheles' | 'organgrinder' | 'boffin' | 'xaan' | 'wizard' | 'boomdandy'
  | 'ojo' | 'lleech' | 'yaggababble' | 'lordoftyphon' | 'kazali' | 'riot'
  | 'legion' | 'summoner' | 'atheist' | 'villageidiot' | 'engineer' | 'lycanthrope' | 'cultleader' | 'hermit'
  // 旅行者
  | 'scapegoat' | 'gunslinger' | 'beggar' | 'bureaucrat' | 'thief'
  | 'apprentice' | 'matron' | 'judge' | 'bishop' | 'voudon' | 'barista' | 'harlot' | 'butcher' | 'bonecollector' | 'deviant'
  | 'cacklejack' | 'gangster' | 'gnome'
  // 中文社区剧本的原创角色
  | HbId;

/** 传奇角色：说书人的角色，不发给玩家 */
export type FabledId =
  | 'sentinel' | 'duchess' | 'angel' | 'buddhist' | 'deusexfiasco' | 'djinn' | 'doomsayer' | 'ferryman' | 'fibbin' | 'fiddler'
  | 'hellslibrarian' | 'revolutionary' | 'spiritofivory' | 'toymaker'
  // Loric：说书人的场外规则
  | 'bigwig' | 'bootlegger' | 'gardener' | 'godofug' | 'hindu' | 'knaves' | 'pope' | 'stormcatcher' | 'tor' | 'ventriloquist' | 'zenomancer';

export interface RoleDef {
  id: RoleId;
  name: string;
  /** 魔典圆桌上显示的短名 */
  short: string;
  team: Team;
  ability: string;
  tips: string[];
  /** 配板强度：正数帮善良，负数帮邪恶 */
  weight: number;
  /** 作为恶魔伪装的好用程度（越难被拆穿越高），只对善良角色有意义 */
  bluff: number;
  /** 拿信息的角色：酒鬼以为自己是它时会收到假信息 */
  info?: boolean;
}

const R: RoleDef[] = [
  {
    id: 'washerwoman', name: '洗衣妇', short: '洗衣妇', team: 'townsfolk', weight: 1, bluff: 1, info: true,
    ability: '第一晚，你会得知两名玩家中有一人是某个特定的镇民角色。',
    tips: [
      '给他看一个场上真实存在的镇民角色，再指向两名玩家，其中一人就是这个角色。',
      '另一名（干扰项）可以是任何人，包括邪恶玩家。',
      '间谍可以被当成镇民出现在他的信息里。',
      '他中毒或其实是酒鬼时，角色和两个人都可以随便给。',
    ],
  },
  {
    id: 'librarian', name: '图书管理员', short: '图书', team: 'townsfolk', weight: 1, bluff: 1, info: true,
    ability: '第一晚，你会得知两名玩家中有一人是某个特定的外来者角色（或者得知场上没有外来者）。',
    tips: [
      '场上有外来者：给他看一个外来者角色，指向两名玩家，其中一人是这个角色。',
      '场上没有外来者：比"0"（握拳），表示没有外来者。',
      '酒鬼是外来者，可以直接给他看"酒鬼"。间谍可以被当成外来者。',
    ],
  },
  {
    id: 'investigator', name: '调查员', short: '调查员', team: 'townsfolk', weight: 1.5, bluff: 1, info: true,
    ability: '第一晚，你会得知两名玩家中有一人是某个特定的爪牙角色。',
    tips: [
      '给他看一个场上的爪牙角色，指向两名玩家，其中一人就是那个爪牙。',
      '干扰项通常选一名善良玩家，他会背上嫌疑。',
      '陌客可以被当成爪牙出现在他的信息里。',
    ],
  },
  {
    id: 'chef', name: '厨师', short: '厨师', team: 'townsfolk', weight: 1, bluff: 1, info: true,
    ability: '第一晚，你会得知场上有多少对邪恶玩家相邻而坐。',
    tips: [
      '绕桌一圈数：两个邪恶玩家挨着坐算一对，三个连着坐算两对。',
      '用手指比出数字。',
      '间谍可能被算作善良，陌客可能被算作邪恶，网页会把每种算法列出来。',
    ],
  },
  {
    id: 'empath', name: '共情者', short: '共情', team: 'townsfolk', weight: 2, bluff: 1, info: true,
    ability: '每晚，你会得知你左右两边最近的两名存活玩家中有几个是邪恶的。',
    tips: [
      '只看左右两边"最近的存活玩家"，死人直接跳过。',
      '每晚都会醒，用手指比 0、1 或 2。',
      '间谍可能被算作善良，陌客可能被算作邪恶。',
    ],
  },
  {
    id: 'fortuneteller', name: '占卜师', short: '占卜', team: 'townsfolk', weight: 2, bluff: 1, info: true,
    ability: '每晚，你选择两名玩家，得知其中是否有恶魔。有一名善良玩家会一直被你当成恶魔（干扰项）。',
    tips: [
      '他指两个人，你点头（有恶魔）或摇头（没有）。',
      '开局定好的干扰项也会让他得到"有"。',
      '陌客可能被当成恶魔。',
    ],
  },
  {
    id: 'undertaker', name: '送葬者', short: '送葬', team: 'townsfolk', weight: 1.5, bluff: 1.5, info: true,
    ability: '每晚（第一晚除外），你会得知今天白天被处决死亡的玩家的角色。',
    tips: [
      '只有白天有人被处决并死亡，当晚才叫醒他。',
      '给他看被处决者的角色；被处决的是酒鬼，就给他看"酒鬼"。',
      '间谍可能显示成善良角色，陌客可能显示成爪牙或恶魔。',
    ],
  },
  {
    id: 'monk', name: '僧侣', short: '僧侣', team: 'townsfolk', weight: 1.5, bluff: 2,
    ability: '每晚（第一晚除外），你选择一名其他玩家：今晚恶魔杀不死他。',
    tips: [
      '第一晚不叫醒。他指一个人（不能指自己）。',
      '僧侣中毒或其实是酒鬼时，保护无效。',
    ],
  },
  {
    id: 'ravenkeeper', name: '守鸦人', short: '守鸦', team: 'townsfolk', weight: 1.5, bluff: 2, info: true,
    ability: '如果你在夜里死亡，你会被唤醒，选择一名玩家并得知他的角色。',
    tips: [
      '只在他夜里死掉的那一晚叫醒他。',
      '他指一个人，你给他看那个人的角色。',
      '中毒或其实是酒鬼时，可以给任意角色。',
    ],
  },
  {
    id: 'virgin', name: '贞洁者', short: '贞洁', team: 'townsfolk', weight: 1.5, bluff: 0,
    ability: '你第一次被提名时，如果提名你的人是镇民，他会立刻被处决。',
    tips: [
      '第一次被提名就触发：提名者是镇民，提名者立刻被处决，今天的处决就此结束。',
      '提名者是外来者、爪牙或恶魔：什么都不发生，但能力已经用掉。',
      '间谍提名时可以被当成镇民。酒鬼是外来者，提名不会触发。',
    ],
  },
  {
    id: 'slayer', name: '猎手', short: '猎手', team: 'townsfolk', weight: 1.5, bluff: 0,
    ability: '整局一次，白天你可以公开选择一名玩家：如果他是恶魔，他死亡。',
    tips: [
      '任何人都可以宣称自己是猎手并开枪，只有真猎手在健康时开枪才有效。',
      '目标是恶魔，恶魔就死；否则什么都不发生。',
      '陌客可能被当成恶魔而被射死。',
    ],
  },
  {
    id: 'soldier', name: '士兵', short: '士兵', team: 'townsfolk', weight: 1, bluff: 2,
    ability: '恶魔杀不死你。',
    tips: ['恶魔夜里选中他，他不会死。', '他中毒或其实是酒鬼时，照样会被杀死。'],
  },
  {
    id: 'mayor', name: '镇长', short: '镇长', team: 'townsfolk', weight: 1.5, bluff: 1.5,
    ability: '如果只剩三名玩家存活且当天没有人被处决，善良阵营获胜。你在夜里被杀时，可能会有另一名玩家替你死亡。',
    tips: [
      '只剩 3 人存活、当天又没有人被处决：善良获胜。',
      '恶魔夜里选中他时，你可以让别人替他死，也可以就让他死。',
    ],
  },
  {
    id: 'butler', name: '管家', short: '管家', team: 'outsider', weight: -0.5, bluff: 1,
    ability: '每晚，你选择一名其他玩家作为主人：第二天只有主人投票时，你才可以投票。',
    tips: ['每晚叫醒他选一个主人（不能选自己）。', '投票限制靠他自己遵守，你留意一下就行。'],
  },
  {
    id: 'drunk', name: '酒鬼', short: '酒鬼', team: 'outsider', weight: -1.5, bluff: 0,
    ability: '你不知道自己是酒鬼。你以为自己是某个镇民，但你的能力不会生效。',
    tips: [
      '他以为自己是一个不在场的镇民。夜里按那个角色叫醒他，给的信息可以是假的。',
      '他的能力完全无效。千万别让他发现自己是酒鬼。',
    ],
  },
  {
    id: 'recluse', name: '陌客', short: '陌客', team: 'outsider', weight: -1, bluff: 1,
    ability: '你可能会被当成邪恶阵营、爪牙或恶魔，即使你已死亡。',
    tips: [
      '每次有人"查验"他时，由你决定要不要把他当成邪恶。',
      '常见用法：让占卜师查到"有恶魔"，或让调查员看到他是爪牙。',
    ],
  },
  {
    id: 'saint', name: '圣徒', short: '圣徒', team: 'outsider', weight: -1, bluff: 1.5,
    ability: '如果你被处决，你所在的阵营（善良）落败。',
    tips: ['被处决时邪恶立刻获胜（他中毒时除外）。', '夜里被恶魔杀死不会触发。'],
  },
  {
    id: 'poisoner', name: '投毒者', short: '投毒', team: 'minion', weight: -3, bluff: 0,
    ability: '每晚，你选择一名玩家：他今晚和明天白天中毒。',
    tips: [
      '中毒的人能力失效，拿到的信息可以是假的。',
      '投毒者死了，中毒立刻解除。',
    ],
  },
  {
    id: 'spy', name: '间谍', short: '间谍', team: 'minion', weight: -2, bluff: 0,
    ability: '每晚，你可以查看魔典。你可能会被当成善良阵营、镇民或外来者，即使你已死亡。',
    tips: ['每晚点"给间谍看"，把只读魔典给他看。', '每次有人查验他时，由你决定要不要把他当成善良。'],
  },
  {
    id: 'scarletwoman', name: '红唇女郎', short: '红唇', team: 'minion', weight: -2, bluff: 0,
    ability: '如果恶魔死亡时还有五名或更多玩家存活，你变成恶魔。',
    tips: [
      '恶魔死亡的那一刻，存活人数（算上刚死的恶魔）≥ 5，她就变成小恶魔，游戏继续。',
      '变身后当晚叫醒她，告诉她"你现在是小恶魔"。',
    ],
  },
  {
    id: 'baron', name: '男爵', short: '男爵', team: 'minion', weight: -1, bluff: 0,
    ability: '场上会多出两名外来者。',
    tips: ['配板时多两个外来者、少两个镇民（网页自动调整）。', '之后没有任何行动。'],
  },
  {
    id: 'imp', name: '小恶魔', short: '小恶魔', team: 'demon', weight: 0, bluff: 0,
    ability: '每晚（第一晚除外），你选择一名玩家：他死亡。如果你选择自己，你死亡，并由一名爪牙变成小恶魔。',
    tips: [
      '第一晚不杀人。',
      '指自己（自杀）：他死，一名爪牙变成新的小恶魔，当晚就叫醒新恶魔告诉他。',
      '恶魔中毒时杀人无效。',
    ],
  },

  /* ---------- 幽灵茶会 / 窃窃私语 ---------- */
  {
    id: 'chambermaid', name: '侍女', short: '侍女', team: 'townsfolk', weight: 1.5, bluff: 1, info: true,
    ability: '每晚，你选择除你以外的两名存活玩家，得知他们之中今晚有几人因为自己的能力醒来过。',
    tips: [
      '她指两个人（不能指自己），你用手指比出这两人今晚有几个因为自己的能力醒过。',
      '她在夜里很靠后才醒，网页会自动统计今晚谁醒过。疯子以为自己是恶魔而醒来，也算醒过。',
    ],
  },
  {
    id: 'artist', name: '艺术家', short: '艺术家', team: 'townsfolk', weight: 1.5, bluff: 1,
    ability: '整局一次，白天你可以私下问说书人一个是非题，并得到答案。',
    tips: [
      '他白天私下来找你，问一个能用"是/否"回答的问题。',
      '他健康时必须如实回答；中毒或醉酒时可以说假话；涡流在场时必须说假话。',
    ],
  },
  {
    id: 'pixie', name: '小精灵', short: '小精灵', team: 'townsfolk', weight: 1, bluff: 1, info: true,
    ability: '第一晚，你会得知一个在场的镇民角色。如果你"疯狂"地证明自己就是这个角色，那名玩家死亡时你会获得这个角色的能力。',
    tips: [
      '第一晚给他看一个在场的镇民角色名（不能是他自己）。',
      '之后他要一直公开坚持自己就是那个角色（疯狂）。那名玩家死亡时，网页会问你他有没有做到，做到了就获得能力。',
    ],
  },
  {
    id: 'cannibal', name: '食人族', short: '食人族', team: 'townsfolk', weight: 1.5, bluff: 1,
    ability: '你拥有最近一个被处决死亡的玩家的能力。如果那名玩家是邪恶的，你会中毒，直到下一个善良玩家被处决死亡。',
    tips: [
      '每次有人被处决死亡，他就换成那个人的能力。他不会被告知是什么能力，要自己推断。',
      '吃到邪恶玩家：他中毒，你按一个假的善良能力叫醒他，直到下一个善良玩家被处决死亡。',
      '网页会自动跟踪他现在的能力，并在夜里那个能力的位置叫醒他。',
    ],
  },
  {
    id: 'balloonist', name: '气球驾驶员', short: '气球', team: 'townsfolk', weight: 1.5, bluff: 1, info: true,
    ability: '每晚，你会得知一名玩家，他的角色类型和你之前得知过的都不同，直到场上每种角色类型你都得知过一次。[+1 外来者]',
    tips: [
      '每晚用手指向一名玩家，他的类型（镇民/外来者/爪牙/恶魔）不能和之前指过的重复。',
      '每种类型都指过以后，就不再叫醒他。',
      '配板时多一个外来者，网页自动调整。',
    ],
  },
  {
    id: 'fisherman', name: '渔夫', short: '渔夫', team: 'townsfolk', weight: 1, bluff: 1,
    ability: '整局一次，白天你可以找说书人，得到一条帮助你的阵营获胜的建议。',
    tips: ['建议要真的有帮助，但别直接说出谁是恶魔。', '网页会按当前局势给你几条建议参考。'],
  },
  {
    id: 'savant', name: '博学者', short: '博学者', team: 'townsfolk', weight: 2, bluff: 1,
    ability: '每个白天，你可以私下找说书人得知两条信息：一条是真的，一条是假的。',
    tips: [
      '每天最多一次。两条信息一真一假，不告诉他哪条是真的。',
      '网页会按魔典生成几组"一真一假"，你挑一组念。他中毒或醉酒时，两条都可以是假的。',
    ],
  },
  {
    id: 'amnesiac', name: '失忆者', short: '失忆', team: 'townsfolk', weight: 1, bluff: 1,
    ability: '你不知道自己的能力是什么。每个白天你可以私下猜一次，说书人会告诉你猜得有多准。',
    tips: [
      '开局时由你偷偷给他定一个能力（网页提供清单）。',
      '他的能力需要在夜里醒时，网页会在失忆者那一步叫醒他。',
      '他每天来猜一次，你按"完全正确 / 非常接近 / 有点接近 / 差得远"回答。',
    ],
  },
  {
    id: 'klutz', name: '呆瓜', short: '呆瓜', team: 'outsider', weight: -1, bluff: 1,
    ability: '当你得知自己死亡时，你要公开选择一名存活玩家：如果他是邪恶的，你的阵营落败。',
    tips: ['他死了以后（天亮宣布或被处决时），让他立刻公开选一名存活玩家。', '选到邪恶玩家，善良直接输。'],
  },
  {
    id: 'lunatic', name: '疯子', short: '疯子', team: 'outsider', weight: -0.5, bluff: 1,
    ability: '你以为自己是恶魔，但其实不是。真正的恶魔知道你是谁，也知道你每晚选了谁。',
    tips: [
      '发身份时给他看恶魔角色（小怪宝在场时给他看涡流）。',
      '他夜里"杀"的人不会死。',
      '真恶魔会被告知疯子是谁、每晚选了谁（小怪宝在场时告诉爪牙们）。',
    ],
  },
  {
    id: 'mutant', name: '畸形秀演员', short: '畸形秀', team: 'outsider', weight: -0.5, bluff: 1,
    ability: '如果你"疯狂"地证明自己是外来者，你可能会被处决。',
    tips: ['他公开说自己是外来者，就算"疯狂"了。', '你可以当场处决他（算当天的处决），也可以放过。'],
  },
  {
    id: 'fearmonger', name: '恐惧之灵', short: '恐惧', team: 'minion', weight: -2, bluff: 0,
    ability: '每晚，你选择一名玩家：如果你提名他并且他被处决，他的阵营落败。你第一次选择或更换目标时，所有玩家都会得知。',
    tips: [
      '每晚记下他选的目标。他第一次选或换了新目标，天亮时公开说"恐惧之灵选择了一名新的目标"（不说是谁）。',
      '他提名自己的目标、对方又被处决：那名玩家所在的阵营直接输。',
    ],
  },
  {
    id: 'widow', name: '寡妇', short: '寡妇', team: 'minion', weight: -2.5, bluff: 0,
    ability: '第一晚，你可以查看魔典并选择一名玩家：他中毒。之后会有一名善良玩家得知寡妇在场。',
    tips: ['第一晚给她看只读魔典，她选一人中毒（寡妇活着就一直中毒）。', '然后叫醒一名善良玩家，告诉他"寡妇在场"。'],
  },
  {
    id: 'goblin', name: '哥布林', short: '哥布林', team: 'minion', weight: -1.5, bluff: 0,
    ability: '如果你被提名时公开声称自己是哥布林，并且当天被处决，你的阵营获胜。',
    tips: ['处决他时问一句：他被提名时有没有公开说自己是哥布林？说了，邪恶获胜。'],
  },
  {
    id: 'vortox', name: '涡流', short: '涡流', team: 'demon', weight: -2, bluff: 0,
    ability: '每晚（第一晚除外），你选择一名玩家：他死亡。镇民的能力只会给出错误信息。如果某个白天没有人被处决，邪恶阵营获胜。',
    tips: [
      '涡流在场时，所有镇民拿到的信息都必须是假的，网页只给假选项。',
      '某天没人被处决，邪恶直接获胜。',
    ],
  },
  {
    id: 'lilmonsta', name: '小怪宝', short: '小怪宝', team: 'demon', weight: -1, bluff: 0,
    ability: '每晚，所有爪牙秘密决定由谁照看小怪宝，那名玩家被当作恶魔。每晚（第一晚除外），会有一名玩家死亡。[+1 爪牙]',
    tips: [
      '开局没有人是恶魔，多一个爪牙。',
      '每晚叫醒所有爪牙，让他们指出由谁照看小怪宝（只能是爪牙）。',
      '每晚（第一晚除外）由你决定谁死，不能是照看者。',
      '照看者死亡，善良获胜；红唇女郎存活且存活人数 ≥5 时由她接手照看。',
    ],
  },
  {
    id: 'leviathan', name: '利维坦', short: '利维坦', team: 'demon', weight: -1.5, bluff: 0,
    ability: '所有玩家都知道利维坦在场。如果超过一名善良玩家被处决，邪恶阵营获胜。第五个白天结束时，邪恶阵营获胜。',
    tips: ['第一个天亮时公开宣布"利维坦在场"。', '他晚上不杀人。', '第 2 个善良玩家被处决，或第 5 天结束，邪恶获胜。'],
  },

  /* ---------- 残阳高照 ---------- */
  {
    id: 'alchemist', name: '炼金术士', short: '炼金', team: 'townsfolk', weight: 1.5, bluff: 1,
    ability: '你拥有一个不在场的爪牙角色的能力。',
    tips: [
      '网页自动给他剧本里不在场的那个爪牙的能力，第一晚叫醒他告诉他是哪个。',
      '之后在那个爪牙的位置叫醒他，照爪牙的方式操作，但他仍然是善良的。',
      '他拿到教父能力时，外来者人数也按教父调整。',
    ],
  },
  {
    id: 'flowergirl', name: '卖花女孩', short: '卖花', team: 'townsfolk', weight: 1.5, bluff: 1, info: true,
    ability: '每晚（第一晚除外），你会得知今天白天恶魔有没有投过票。',
    tips: [
      '白天投票时留意恶魔有没有举手，网页白天有个按钮帮你记。',
      '晚上点头（投过）或摇头（没投）。假死的僵怖用最后一票投票也算。',
    ],
  },
  {
    id: 'exorcist', name: '驱魔人', short: '驱魔', team: 'townsfolk', weight: 1.5, bluff: 1.5,
    ability: '每晚（第一晚除外），你选择一名玩家（不能和上一晚相同）：如果他是恶魔，他会得知你是驱魔人，而且今晚不会因为自己的能力醒来。',
    tips: ['他选中恶魔：叫醒恶魔，指给他看驱魔人是谁，然后今晚恶魔不再醒来（不杀人）。', '不能连续两晚选同一个人。'],
  },
  {
    id: 'tealady', name: '茶艺师', short: '茶艺', team: 'townsfolk', weight: 1.5, bluff: 1.5,
    ability: '如果你左右两边最近的存活玩家都是善良的，他们不会死亡。',
    tips: ['被保护的两个人夜里被杀、白天被处决都不会死。', '茶艺师自己不受保护。她死了或中毒时保护失效。网页会自动判断。'],
  },
  {
    id: 'fool', name: '弄臣', short: '弄臣', team: 'townsfolk', weight: 1, bluff: 1.5,
    ability: '你第一次将要死亡时，你不会死。',
    tips: ['第一次被杀或被处决都不会死，网页会自动记下已经用过。', '宣布时只说"没有人死"或"他被处决了，但没有死"。'],
  },
  {
    id: 'devilsadvocate', name: '魔鬼代言人', short: '代言人', team: 'minion', weight: -2, bluff: 0,
    ability: '每晚，你选择一名存活玩家（不能和上一晚相同）：如果他明天白天被处决，他不会死。',
    tips: ['处决被保护的人时，他被处决了但没有死，网页会提醒你。', '不能连续两晚选同一个人。'],
  },
  {
    id: 'godfather', name: '教父', short: '教父', team: 'minion', weight: -2.5, bluff: 0,
    ability: '第一晚，你会得知场上有哪些外来者。如果某个白天有外来者死亡，当晚你要选择一名玩家：他死亡。[外来者 −1 或 +1]',
    tips: [
      '第一晚给他看所有在场的外来者角色（没有就比 0）。',
      '白天有外来者死了（包括被处决），当晚叫醒他杀一个人。',
      '配板时外来者 +1 或 −1，网页按局势推荐。',
    ],
  },
  {
    id: 'zombuul', name: '僵怖', short: '僵怖', team: 'demon', weight: 0, bluff: 0,
    ability: '每晚（第一晚除外），如果今天白天没有人死亡，你会被唤醒并选择一名玩家：他死亡。你第一次死亡时不会真的死，但会被当作已经死亡。',
    tips: [
      '白天有人死了（包括被处决），当晚僵怖不醒。',
      '第一次死亡：公开宣布他死了，但他其实活着，晚上照样会醒；第二次死亡才是真的死。',
      '假死后他像死人一样：不能提名，只剩一次投票。',
    ],
  },

  /* ---------- 王不见王 ---------- */
  {
    id: 'dreamer', name: '筑梦师', short: '筑梦', team: 'townsfolk', weight: 2, bluff: 1, info: true,
    ability: '每晚，你选择一名其他玩家（不能选旅行者）：你会得知一个善良角色和一个邪恶角色，他是其中之一。',
    tips: ['他指一个人，你给他看两个角色（一善一恶），其中一个是那人的真实角色。', '间谍可以被当成善良角色，陌客可以被当成邪恶角色。'],
  },
  {
    id: 'bountyhunter', name: '赏金猎人', short: '赏金', team: 'townsfolk', weight: 0.5, bluff: 1, info: true,
    ability: '第一晚，你会得知一名邪恶玩家。如果你得知的玩家死亡，当晚你会得知另一名邪恶玩家。[有一名镇民是邪恶的]',
    tips: [
      '开局时有一名镇民变成邪恶阵营（网页按局势推荐是谁），他发身份时会被告知自己是邪恶的。',
      '只指出人，不说是什么角色。不能重复给同一个人。',
    ],
  },
  {
    id: 'general', name: '将军', short: '将军', team: 'townsfolk', weight: 1, bluff: 1, info: true,
    ability: '每晚，你会得知说书人认为哪个阵营目前占优：善良、邪恶，或者都不占优。',
    tips: ['大拇指向上 = 善良占优，向下 = 邪恶占优，横着 = 都不占优。', '网页按局势条来判断。'],
  },
  {
    id: 'alsaahir', name: '戏法师', short: '戏法', team: 'townsfolk', weight: 1.5, bluff: 0.5,
    ability: '每个白天，如果你公开猜出哪些玩家是爪牙、哪个玩家是恶魔，善良阵营获胜。',
    tips: ['每天最多猜一次。必须把所有爪牙和恶魔都说对（死了的也要算），多说少说都不算。', '他中毒或醉酒时猜对也没用。'],
  },
  {
    id: 'seamstress', name: '女裁缝', short: '裁缝', team: 'townsfolk', weight: 1, bluff: 1, info: true,
    ability: '整局一次，夜里你可以选择两名其他玩家：你会得知他们是不是同一阵营。',
    tips: ['每晚叫醒她问要不要用，摇头就跳过。', '用了以后点头（同阵营）或摇头（不同）。'],
  },
  {
    id: 'banshee', name: '报丧女妖', short: '报丧', team: 'townsfolk', weight: 1, bluff: 1,
    ability: '如果恶魔杀死了你，所有玩家都会得知。从那以后，你每天可以提名两次，每次投票可以投两票。',
    tips: ['被恶魔杀死时天亮公开宣布。', '之后她死了也能提名（每天两次），投票举双手算两票，不消耗票。'],
  },
  {
    id: 'sweetheart', name: '心上人', short: '心上人', team: 'outsider', weight: -1, bluff: 1,
    ability: '你死亡时，会有一名玩家从此一直醉酒。',
    tips: ['他死后当晚由你选一个人，从此醉酒（能力无效、信息可以是假的），网页按局势推荐。'],
  },
  {
    id: 'barber', name: '理发师', short: '理发', team: 'outsider', weight: -0.5, bluff: 1,
    ability: '如果你在今天白天或今晚死亡，恶魔可以选择两名玩家（不能是另一个恶魔）交换角色。',
    tips: [
      '他死后当晚叫醒恶魔，问要不要换；换的话分别叫醒两人告诉他们新角色。',
      '交换的是角色，阵营不变：好人拿到邪恶角色仍然是好人。',
      '拿到"首夜得知信息"角色的人，网页不会再补那条信息，你可以当晚口头给他。',
    ],
  },
  {
    id: 'plaguedoctor', name: '瘟疫医生', short: '瘟疫', team: 'outsider', weight: -1, bluff: 1,
    ability: '你死亡时，说书人获得一个爪牙的能力。',
    tips: [
      '他死后当晚由你挑一个爪牙能力（网页提供投毒者、鹰身女妖、间谍）。',
      '选间谍时按相克规则：由一名活着的爪牙获得间谍能力，并告诉他。',
    ],
  },
  {
    id: 'harpy', name: '鹰身女妖', short: '鹰身', team: 'minion', weight: -2, bluff: 0,
    ability: '每晚，你选择两名玩家：明天第一名玩家要"疯狂"地证明第二名玩家是邪恶的，否则他们之中可能有人死亡。',
    tips: [
      '先叫醒她选两个人，再叫醒第一个人，告诉他鹰身女妖选了他，并指向第二个人。',
      '第二天由你判断第一个人有没有做到；没做到可以让其中一人或两人死亡（网页白天会问你）。',
    ],
  },
  {
    id: 'marionette', name: '提线木偶', short: '木偶', team: 'minion', weight: -2.5, bluff: 0,
    ability: '你以为自己是一个善良角色，但其实不是。恶魔知道你是谁。[你和恶魔相邻]',
    tips: [
      '发身份时给他看一个不在场的善良角色，他会以为自己是善良的。',
      '他坐在恶魔旁边（网页自动安排）。第一晚告诉恶魔谁是提线木偶；爪牙互认时不叫他。',
      '夜里按他以为的角色叫醒他，给的信息可以是假的（像酒鬼一样）。',
    ],
  },
  {
    id: 'alhadikhia', name: '哈迪寂亚', short: '哈迪', team: 'demon', weight: 0, bluff: 0,
    ability: '每晚（第一晚除外），你可以选择三名玩家（所有人都会知道是谁）：他们各自秘密决定自己是活是死，但如果三人都选择活，三人都死。',
    tips: [
      '他选完后，对所有人（仍闭眼）宣布选了谁，再依次叫醒这三人：点头 = 活，摇头 = 死。',
      '死人选择活会复活。三人最后都活着，就三人都死。',
      '天亮时宣布这三人谁活着、谁死了。',
    ],
  },

  /* ---------- 暗月初升 ---------- */
  {
    id: 'grandmother', name: '祖母', short: '祖母', team: 'townsfolk', weight: 1, bluff: 1.5, info: true,
    ability: '第一晚，你会得知一名善良玩家和他的角色（你的孙子）。如果恶魔杀死了他，你也会死亡。',
    tips: ['第一晚指给她一名善良玩家，并给她看那人的角色。', '恶魔夜里杀死孙子时，祖母也跟着死（网页自动处理）。'],
  },
  {
    id: 'sailor', name: '水手', short: '水手', team: 'townsfolk', weight: 1.5, bluff: 2,
    ability: '每晚，你选择一名存活玩家：你或他之一醉酒到明天黄昏。你不会死亡。',
    tips: ['他指一个人，由你决定是水手自己醉还是那个人醉（网页按局势推荐）。', '水手健康时任何方式都杀不死他（处决也不行）。'],
  },
  {
    id: 'innkeeper', name: '旅店老板', short: '旅店', team: 'townsfolk', weight: 1.5, bluff: 1.5,
    ability: '每晚（第一晚除外），你选择两名玩家：他们今晚不会死亡，但其中一人醉酒到明天黄昏。',
    tips: ['他指两个人：今晚两人都死不了。由你决定其中谁醉酒（网页按局势推荐）。'],
  },
  {
    id: 'gambler', name: '赌徒', short: '赌徒', team: 'townsfolk', weight: 1, bluff: 1,
    ability: '每晚（第一晚除外），你选择一名玩家并猜他的角色：如果猜错了，你死亡。',
    tips: ['他指一个人，再在角色表上指一个角色。猜错他就死（他中毒/醉酒时不会死）。', '不告诉他猜得对不对，天亮看他死没死。'],
  },
  {
    id: 'gossip', name: '造谣者', short: '造谣', team: 'townsfolk', weight: 1, bluff: 1,
    ability: '每个白天，你可以公开发表一个声明。如果它是真的，当晚会有一名玩家死亡。',
    tips: ['白天他公开说一句话，由你判断真假（网页白天有按钮记录）。', '是真的：当晚由你决定谁死（网页按局势推荐）。'],
  },
  {
    id: 'courtier', name: '侍臣', short: '侍臣', team: 'townsfolk', weight: 1.5, bluff: 1,
    ability: '整局一次，夜里你可以选择一个角色：那个角色的玩家醉酒三个白天和三个夜晚。',
    tips: ['每晚问他用不用。用了就在角色表上指一个角色；那个角色在场的话，那名玩家从今晚起醉酒三天三夜。'],
  },
  {
    id: 'professor', name: '教授', short: '教授', team: 'townsfolk', weight: 1.5, bluff: 1,
    ability: '整局一次，夜里（第一晚除外）你可以选择一名死亡的玩家：如果他是镇民，他复活。',
    tips: ['每晚问他用不用。选中死去的镇民就复活，天亮宣布；选中别人什么都不发生，能力也用掉。'],
  },
  {
    id: 'minstrel', name: '吟游诗人', short: '吟游', team: 'townsfolk', weight: 1, bluff: 1,
    ability: '如果有爪牙被处决死亡，除你以外的所有玩家（旅行者除外）醉酒到明天黄昏。',
    tips: ['处决死了爪牙时网页会提醒你：之后一天一夜所有人的能力都无效，信息可以是假的。'],
  },
  {
    id: 'pacifist', name: '和平主义者', short: '和平', team: 'townsfolk', weight: 1, bluff: 1.5,
    ability: '被处决的善良玩家可能不会死亡。',
    tips: ['处决善良玩家时，网页会问你要不要让他不死（按局势推荐）。宣布"他被处决了，但没有死"。'],
  },
  {
    id: 'goon', name: '莽夫', short: '莽夫', team: 'outsider', weight: 0, bluff: 1,
    ability: '每晚，第一个用能力选择你的玩家醉酒到明天黄昏（能力当场无效），你变成他的阵营。',
    tips: ['包括恶魔选他杀人：恶魔当晚醉酒，杀人无效。', '他的阵营变了要叫醒他，比大拇指告诉他现在的阵营（网页会提醒）。'],
  },
  {
    id: 'tinker', name: '修补匠', short: '修补', team: 'outsider', weight: -0.5, bluff: 1.5,
    ability: '你随时可能会死亡。',
    tips: ['由你决定他什么时候死：每晚网页会问一次，白天也有按钮。'],
  },
  {
    id: 'moonchild', name: '月之子', short: '月之子', team: 'outsider', weight: -1, bluff: 1,
    ability: '当你得知自己死亡时，你要公开选择一名存活玩家：如果他是善良的，他当晚死亡。',
    tips: ['他死后（天亮宣布或被处决时），让他公开选一个人。选中善良玩家，那人当晚死亡。'],
  },
  {
    id: 'assassin', name: '刺客', short: '刺客', team: 'minion', weight: -2, bluff: 0,
    ability: '整局一次，夜里（第一晚除外）你可以选择一名玩家：他死亡，即使他因为某些原因本来不会死。',
    tips: ['每晚问他用不用。刺客杀人无视士兵、僧侣、茶艺师、旅店老板等一切保护。'],
  },
  {
    id: 'mastermind', name: '主谋', short: '主谋', team: 'minion', weight: -1.5, bluff: 0,
    ability: '如果恶魔被处决死亡（本该结束游戏），游戏再进行一天。如果那天有玩家被处决，他的阵营落败。',
    tips: ['恶魔被处决时不要宣布游戏结束，照常入夜。', '下一天处决了善良玩家：邪恶获胜；处决邪恶玩家或没人被处决：善良获胜。'],
  },
  {
    id: 'pukka', name: '普卡', short: '普卡', team: 'demon', weight: 0, bluff: 0,
    ability: '每晚，你选择一名玩家：他中毒。上一个被你的能力毒的玩家死亡，然后恢复健康。',
    tips: ['第一晚也要醒：选一个人中毒，没人死。', '之后每晚：先让上一个被毒的人死，再毒新的人。'],
  },
  {
    id: 'shabaloth', name: '沙巴洛斯', short: '沙巴', team: 'demon', weight: 0, bluff: 0,
    ability: '每晚（第一晚除外），你选择两名玩家：他们死亡。你上一晚选择的玩家中已死亡的人可能会复活。',
    tips: ['每晚杀两个人。', '上一晚他选的人里死了的，你可以让其中一个复活（反刍），网页按局势推荐。'],
  },
  {
    id: 'po', name: '珀', short: '珀', team: 'demon', weight: 0, bluff: 0,
    ability: '每晚（第一晚除外），你可以选择一名玩家：他死亡。如果你上次选择时没有选人，今晚你要选择三名玩家：他们死亡。',
    tips: ['他可以不选人（蓄力）；下一晚就要选三个人，三人都死。'],
  },

  /* ---------- 梦殒春宵 ---------- */
  {
    id: 'clockmaker', name: '钟表匠', short: '钟表', team: 'townsfolk', weight: 1, bluff: 1, info: true,
    ability: '第一晚，你会得知恶魔和离他最近的爪牙之间隔了几步。',
    tips: [
      '绕圆桌数：从恶魔旁边的人数起，数到最近的爪牙为止，挨着坐就是 1。左右两边都数，取近的那边。',
      '死人、旅行者也占座位；邪恶的旅行者不算爪牙。',
      '他中毒/醉酒时可以给任意数字。',
    ],
  },
  {
    id: 'snakecharmer', name: '舞蛇人', short: '舞蛇', team: 'townsfolk', weight: 1.5, bluff: 1.5,
    ability: '每晚，你选择一名存活的玩家：如果他是恶魔，你们交换角色和阵营，然后他（变成舞蛇人）中毒。',
    tips: [
      '第一晚也醒。选中的不是恶魔：什么都不会发生，直接让他闭眼。',
      '选中恶魔：舞蛇人变成邪恶的恶魔，原来的恶魔变成善良的舞蛇人，并且从此一直中毒。网页会提示你分别叫醒两人告诉他们新身份。',
      '舞蛇人中毒/醉酒时选中恶魔也没有效果。',
    ],
  },
  {
    id: 'mathematician', name: '数学家', short: '数学', team: 'townsfolk', weight: 1.5, bluff: 1.5, info: true,
    ability: '每晚，你会得知从今天天亮到现在，有几名玩家的能力因为别的角色而没有正常生效。',
    tips: [
      '网页会记下没有正常生效的能力：中毒/醉酒的人拿到了假信息、保护或杀人因为中毒/醉酒没生效、间谍/陌客被当成了别的。这一步会列出来，你可以再调整。',
      '中毒的人碰巧拿到真信息不算；数学家自己的能力不算。',
      '涡流在场时他的数字也必须是假的。',
    ],
  },
  {
    id: 'towncrier', name: '城镇公告员', short: '公告', team: 'townsfolk', weight: 1.5, bluff: 1, info: true,
    ability: '每晚（第一晚除外），你会得知今天白天有没有爪牙提名过。',
    tips: [
      '白天页面上有一张卡片，爪牙提名时点一下记下来，晚上按它点头或摇头。',
      '只看爪牙：恶魔提名不算，提议放逐旅行者也不算提名。',
    ],
  },
  {
    id: 'oracle', name: '神谕者', short: '神谕', team: 'townsfolk', weight: 1.5, bluff: 1, info: true,
    ability: '每晚（第一晚除外），你会得知死去的玩家中有几个是邪恶的。',
    tips: [
      '按他醒来时的情况数，今晚刚死的人也算。',
      '变成邪恶的镇民/外来者、邪恶的旅行者也算邪恶。',
    ],
  },
  {
    id: 'philosopher', name: '哲学家', short: '哲学', team: 'townsfolk', weight: 1.5, bluff: 1.5,
    ability: '整局一次，在夜里，你可以选择一个善良角色：你获得他的能力。如果这个角色在场，他醉酒。',
    tips: [
      '每晚叫醒他问要不要用，他摇头就让他闭眼。',
      '选的角色在场：那名玩家醉酒，直到哲学家死亡或中毒/醉酒。',
      '获得的能力夜里要醒，他就在那个角色的位置醒；只在第一晚用的能力（如钟表匠），他当晚马上用。',
      '他不会变成那个角色，只是多了这个能力。',
    ],
  },
  {
    id: 'juggler', name: '杂耍艺人', short: '杂耍', team: 'townsfolk', weight: 1.5, bluff: 1, info: true,
    ability: '在你的第一个白天，你可以公开猜最多五名玩家各是什么角色。当晚，你会得知猜对了几个。',
    tips: [
      '他白天公开猜的时候，在"白天有人来找你"里点杂耍艺人，把每个猜测点出来，网页会算出猜对几个。',
      '当晚他还活着才会醒。猜的时候中毒、晚上健康，也要给真数字。',
      '只有他成为杂耍艺人后的第一个白天能猜。',
    ],
  },
  {
    id: 'sage', name: '贤者', short: '贤者', team: 'townsfolk', weight: 1, bluff: 2, info: true,
    ability: '如果恶魔杀死了你，你会得知恶魔是两名玩家中的一个。',
    tips: [
      '只有被恶魔杀死的那晚叫醒他；被处决、被别的角色杀死都不算。',
      '指向两个人，其中一个是恶魔。另一个一般指活人；最后一晚可以指一个死人，帮善良。',
    ],
  },
  {
    id: 'eviltwin', name: '镜像双子', short: '双子', team: 'minion', weight: -2, bluff: 0,
    ability: '你和一名对立阵营的玩家互相知道对方。如果那名善良玩家被处决，邪恶获胜。你们俩都活着时，善良不能获胜。',
    tips: [
      '开局由你选一名善良玩家当他的双子（配角色时在下面选）。',
      '第一晚叫醒两人互相看，再分别给他们看对方的角色。',
      '善良的双子被处决：邪恶立刻获胜。镜像双子被处决，游戏继续。',
      '两人都活着时，就算恶魔死了游戏也继续，好人还要杀掉镜像双子才赢。',
    ],
  },
  {
    id: 'witch', name: '女巫', short: '女巫', team: 'minion', weight: -2, bluff: 0,
    ability: '每晚，你选择一名玩家：如果他明天白天提名，他死亡。只剩三名玩家存活时，你失去能力。',
    tips: [
      '被诅咒的人明天一提名就死：白天页面会有卡片提醒你，点一下记他死亡。他的提名照常投票。',
      '诅咒只管第二天一天；可以每晚诅咒同一个人。',
      '只剩三人存活时诅咒立刻失效。',
    ],
  },
  {
    id: 'cerenovus', name: '洗脑师', short: '洗脑', team: 'minion', weight: -1.5, bluff: 0,
    ability: '每晚，你选择一名玩家和一个善良角色：他明天必须"疯狂"地证明自己是这个角色，否则可能被处决。',
    tips: [
      '叫醒被选中的人，给他看洗脑师和那个角色。',
      '明天他没有认真装成这个角色，你可以公开宣布处决他，这算今天的处决。',
      '"可能"的意思是你可以不处决，特别是被洗脑的是邪恶玩家时。',
    ],
  },
  {
    id: 'pithag', name: '麻脸巫婆', short: '巫婆', team: 'minion', weight: -1.5, bluff: 0,
    ability: '每晚（第一晚除外），你选择一名玩家和一个角色：如果这个角色不在场，他变成这个角色。如果因此出现了新恶魔，今晚谁死由说书人决定。',
    tips: [
      '选的角色已经在场：什么都不会发生。',
      '变了角色阵营不变：叫醒他，告诉他新角色和他仍然是哪个阵营。',
      '把恶魔变成另一种恶魔：一般让今晚没人死，提示好人恶魔变了。',
      '把邪恶玩家变成恶魔：原来的恶魔今晚死。网页暂不支持同时有两个恶魔，所以不能把善良玩家变成恶魔。',
    ],
  },
  {
    id: 'fanggu', name: '方古', short: '方古', team: 'demon', weight: 0, bluff: 0,
    ability: '每晚（第一晚除外），你选择一名玩家：他死亡。你第一次这样杀死外来者时，他变成邪恶的方古，你代替他死亡。[外来者 +1]',
    tips: [
      '开局多一个外来者、少一个镇民（网页配板时已经算好）。',
      '第一次选中外来者并且他真的会死：改成方古死，那个外来者变成邪恶的方古。叫醒他告诉他。',
      '整局只会跳一次；之后新方古杀外来者就是正常死亡。新方古不知道爪牙是谁。',
    ],
  },
  {
    id: 'vigormortis', name: '亡骨魔', short: '亡骨', team: 'demon', weight: -0.5, bluff: 0,
    ability: '每晚（第一晚除外），你选择一名玩家：他死亡。被你杀死的爪牙保留能力，并让一名相邻的镇民中毒。[外来者 −1]',
    tips: [
      '开局少一个外来者、多一个镇民（网页配板时已经算好）。',
      '杀死爪牙：他死了但能力照用（夜里照常叫醒）；再从他左右最近的两个镇民里选一个中毒。',
      '亡骨魔死了或中毒，这些爪牙失去能力，中毒的人恢复。',
    ],
  },
  {
    id: 'nodashii', name: '诺-达鲺', short: '诺达', team: 'demon', weight: -1, bluff: 0,
    ability: '每晚（第一晚除外），你选择一名玩家：他死亡。离你最近的两名镇民（左右各一）中毒。',
    tips: [
      '往左右两边各找最近的镇民（死人也算），中间的外来者、爪牙、旅行者跳过。网页会一直把这两人标成中毒。',
      '诺-达鲺死了或中毒，他们就恢复。',
    ],
  },

  /* ---------- 实验性角色：镇民 ---------- */
  {
    id: 'steward', name: '事务官', short: '事务', team: 'townsfolk', weight: 1, bluff: 1, info: true,
    ability: '第一晚，你会得知一名善良玩家。',
    tips: ['用手指向一名善良玩家。', '间谍可以被当成善良的指给他。', '他中毒/醉酒时可以指一名邪恶玩家。'],
  },
  {
    id: 'knight', name: '骑士', short: '骑士', team: 'townsfolk', weight: 1, bluff: 1, info: true,
    ability: '第一晚，你会得知两名不是恶魔的玩家。',
    tips: ['指向两名不是恶魔的玩家，可以是爪牙。', '他中毒/醉酒时，两人里可以有恶魔。'],
  },
  {
    id: 'noble', name: '贵族', short: '贵族', team: 'townsfolk', weight: 1, bluff: 1, info: true,
    ability: '第一晚，你会得知三名玩家，其中恰好一人是邪恶的。',
    tips: ['指向三名玩家：两个善良、一个邪恶。', '陌客可以当成那个邪恶的，间谍可以当成善良的。'],
  },
  {
    id: 'shugenja', name: '修行者', short: '修行', team: 'townsfolk', weight: 1, bluff: 1, info: true,
    ability: '第一晚，你会得知离你最近的邪恶玩家在你顺时针方向还是逆时针方向。两边一样近时，由说书人定。',
    tips: [
      '从他往两边数到最近的邪恶玩家（死人也算座位），哪边近就用手水平指向哪边。',
      '两边一样近：你随便指一边，他不知道是不是一样近。',
    ],
  },
  {
    id: 'highpriestess', name: '女祭司', short: '祭司', team: 'townsfolk', weight: 1.5, bluff: 1.5, info: true,
    ability: '每晚，你会得知说书人认为你最该去找谁聊。',
    tips: ['每晚指一名玩家（死活、善恶都行）：你觉得他最该去和这个人聊。', '可以是有重要信息的人、谎话说不通的邪恶玩家，或走错路的好人。'],
  },
  {
    id: 'king', name: '国王', short: '国王', team: 'townsfolk', weight: 1, bluff: 1.5, info: true,
    ability: '每晚，如果死去的玩家不少于活着的玩家，你会得知一个存活的角色。恶魔知道你是国王。',
    tips: [
      '第一晚叫醒恶魔，告诉他谁是国王。',
      '死人数量追上活人之后，每晚给国王看一个还活着的角色（善恶都行，可以重复）。',
      '国王活到最后一天通常就赢了，可以大胆给好信息。',
    ],
  },
  {
    id: 'choirboy', name: '唱诗男孩', short: '唱诗', team: 'townsfolk', weight: 1, bluff: 1.5, info: true,
    ability: '如果恶魔杀死了国王，你会得知谁是恶魔。[国王一定在场]',
    tips: ['开局国王一定在场（网页配板时会自动加上）。', '恶魔夜里杀死国王的那晚叫醒他，指向恶魔。处决、爪牙杀死国王都不算。'],
  },
  {
    id: 'nightwatchman', name: '守夜人', short: '守夜', team: 'townsfolk', weight: 1, bluff: 1.5,
    ability: '整局一次，在夜里，你可以选择一名玩家：他会得知你是守夜人。',
    tips: ['每晚问他要不要用。他选了人：叫醒那个人，给他看守夜人，再指向守夜人。', '两人不会同时睁眼。守夜人中毒/醉酒时，被选的人不会被叫醒。'],
  },
  {
    id: 'princess', name: '公主', short: '公主', team: 'townsfolk', weight: 1, bluff: 1.5,
    ability: '在你的第一个白天，如果你提名的人被处决了，当晚恶魔不杀人。',
    tips: ['白天页面有一张卡片：公主提名的人被处决了就点一下。', '当晚恶魔照常醒来选人，但没人因此死亡；别的死亡照常。', '白天醉酒、晚上清醒也算数；晚上醉酒就不算。'],
  },
  {
    id: 'farmer', name: '农夫', short: '农夫', team: 'townsfolk', weight: 1, bluff: 1.5,
    ability: '如果你在夜里死亡，一名活着的善良玩家变成农夫。',
    tips: ['他夜里死了：选一名活着的善良玩家，叫醒他告诉他"你现在是农夫"，他原来的能力没有了。', '白天死（比如被处决）不触发。'],
  },
  {
    id: 'acrobat', name: '杂技演员', short: '杂技', team: 'townsfolk', weight: 1, bluff: 1.5,
    ability: '每晚（第一晚除外），你选择一名玩家：如果他今晚醉酒或中毒，你死亡。',
    tips: ['他选的人今晚任何时候醉酒或中毒（包括之后才被下毒），天亮前他就死。', '酒鬼也算醉酒。杂技演员自己中毒/醉酒时不会因此死亡。'],
  },
  {
    id: 'preacher', name: '传教士', short: '传教', team: 'townsfolk', weight: 1.5, bluff: 1.5,
    ability: '每晚，你选择一名玩家：如果他是爪牙，他会得知此事。被你选过的爪牙都失去能力。',
    tips: ['选中爪牙：叫醒那个爪牙告诉他"传教士选中了你"，他从此不再醒来用能力。', '传教士死亡或中毒/醉酒时，这些爪牙恢复能力。'],
  },
  {
    id: 'magician', name: '魔术师', short: '魔术', team: 'townsfolk', weight: 1, bluff: 1.5,
    ability: '恶魔以为你是爪牙，爪牙以为你是恶魔。',
    tips: ['第一晚爪牙互认时，同时指向恶魔和魔术师；恶魔得知爪牙时，也把魔术师指进去。', '魔术师自己不用醒。'],
  },
  {
    id: 'poppygrower', name: '罂粟种植者', short: '罂粟', team: 'townsfolk', weight: 1.5, bluff: 1.5,
    ability: '爪牙和恶魔互相不知道对方。你死亡的当晚，他们得知彼此。',
    tips: ['第一晚不做爪牙互认，恶魔只看三个伪装。', '他死了（死时没中毒醉酒）：当晚叫醒爪牙指恶魔，再叫醒恶魔指爪牙。'],
  },

  {
    id: 'huntsman', name: '巡山人', short: '巡山', team: 'townsfolk', weight: 1, bluff: 1.5,
    ability: '整局一次，在夜里，你可以选择一名活着的玩家：如果他是落难少女，她变成一个不在场的镇民。[落难少女一定在场]',
    tips: ['开局落难少女一定在场（网页配板时会自动加上）。', '每晚问他要不要用。选中落难少女：你给她挑一个不在场的镇民，叫醒她告诉她新角色。'],
  },

  /* ---------- 实验性角色：外来者 ---------- */
  {
    id: 'golem', name: '魔像', short: '魔像', team: 'outsider', weight: -0.5, bluff: 1,
    ability: '你整局只能提名一次。你提名时，如果被提名的人不是恶魔，他死亡。',
    tips: ['他提名的人不是恶魔就当场死亡，投票照常进行。提名的是恶魔就什么都不说，照常投票。', '在"白天有人来找你"里点魔像。'],
  },
  {
    id: 'zealot', name: '狂热者', short: '狂热', team: 'outsider', weight: -0.5, bluff: 1,
    ability: '存活玩家有 5 人或更多时，你每次投票都必须举手。',
    tips: ['不用你盯着：是他自己要遵守。他忘了举手就别算他的票。', '旅行者也算存活玩家。'],
  },
  {
    id: 'damsel', name: '落难少女', short: '少女', team: 'outsider', weight: -1, bluff: 1,
    ability: '所有爪牙都知道落难少女在场。如果有爪牙公开猜中你（只能猜一次），你的阵营输。',
    tips: ['第一晚叫醒每个爪牙，告诉他们落难少女在场。', '爪牙公开猜时在"白天有人来找你"里点。猜中邪恶获胜；猜错就用掉了，之后谁猜都没用。', '她死了就不怕被猜了。'],
  },
  {
    id: 'snitch', name: '告密者', short: '告密', team: 'outsider', weight: -1, bluff: 1,
    ability: '每名爪牙都会得到三个伪装角色。',
    tips: ['第一晚叫醒每个爪牙，给他看三个不在场的角色（可以和恶魔的一样）。'],
  },
  {
    id: 'puzzlemaster', name: '解谜大师', short: '解谜', team: 'outsider', weight: -0.5, bluff: 1,
    ability: '有一名玩家醉酒（你死了也一样）。你可以猜一次是谁：猜对你得知恶魔是谁，猜错你得到假信息。',
    tips: ['开局由你选一名玩家整局醉酒，一般是镇民（配角色时在下面选）。', '他来猜时在"白天有人来找你"里点：猜对就指向恶魔，猜错就指向别人。'],
  },
  {
    id: 'ogre', name: '食人魔', short: '食人魔', team: 'outsider', weight: -0.5, bluff: 1,
    ability: '第一晚，你选择一名其他玩家：你变成他的阵营（你自己不知道是哪个）。醉酒中毒也照样生效。',
    tips: ['第一晚让他指一个人：那人是邪恶的，食人魔就变成邪恶（不告诉他）。'],
  },
  {
    id: 'hatter', name: '帽匠', short: '帽匠', team: 'outsider', weight: -1, bluff: 1,
    ability: '如果你在今天白天或今晚死亡，爪牙和恶魔可以各自换成另一个同类型的角色。',
    tips: ['他死了的那晚叫醒所有爪牙和恶魔：每人可以摇头不换，或在角色表上指一个同类型、没人在用的角色。', '换了之后旧能力没有了，新能力马上有（包括只在第一晚用的）。'],
  },
  {
    id: 'politician', name: '政客', short: '政客', team: 'outsider', weight: -0.5, bluff: 1,
    ability: '如果你是让自己阵营输掉的最大责任人，你改换阵营并获胜，即使你已经死亡。',
    tips: ['游戏结束时由你判断：他的言行是不是好人输掉的主要原因。是的话宣布他也获胜。', '他中毒/醉酒时不会换阵营。'],
  },
  {
    id: 'heretic', name: '异端分子', short: '异端', team: 'outsider', weight: 0, bluff: 1,
    ability: '赢的一方输，输的一方赢，即使你已经死亡。',
    tips: ['网页判胜负时会自动反过来（他中毒/醉酒时不反）。', '公开宣布结果时照反过来的说。'],
  },
  {
    id: 'qutler', name: 'Q宝', short: 'Q宝', team: 'outsider', weight: -0.5, bluff: 1,
    ability: '每晚，你选择一名其他玩家：明天只有他投票时，你才能投票。',
    tips: ['和管家一样：每晚让他指一个"主人"。明天白天提醒自己。', '是他自己要遵守，不用你盯着；他违规举手也照算。'],
  },

  /* ---------- 实验性角色：爪牙 ---------- */
  {
    id: 'psychopath', name: '精神病患者', short: '精神病', team: 'minion', weight: -2, bluff: 0,
    ability: '每个白天提名开始前，你可以公开选择一名玩家：他死亡。你被处决时，只有猜拳输了才会死。',
    tips: ['他公开选人时在"白天有人来找你"里点，每天一次，要在提名开始前。', '他被处决：和提名他的人猜拳（石头剪刀布），提名者赢了他才死；平局或他赢都不死，今天也不能再处决别人。'],
  },
  {
    id: 'vizier', name: '维齐尔', short: '维齐尔', team: 'minion', weight: -1.5, bluff: 0,
    ability: '所有人都知道你是维齐尔。你白天不会死。如果有善良玩家投了票，你可以选择让被提名的人立即被处决。',
    tips: ['第一个白天开始时公开宣布谁是维齐尔（网页会写在台词里）。', '一次投票数完票后，只要有善良玩家举了手，他可以宣布立即处决，票数够不够都行；这算今天的处决。', '他白天怎么都死不了（被处决也不死）。'],
  },
  {
    id: 'wraith', name: '亡魂', short: '亡魂', team: 'minion', weight: -1.5, bluff: 0,
    ability: '你可以在夜里睁眼。其他邪恶玩家醒来时，你也醒来。',
    tips: ['每次叫醒邪恶玩家时，先叫醒亡魂，让邪恶玩家闭眼时他也闭眼。', '好人抓到他睁眼也没有规则后果。他死了或中毒醉酒时私下告诉他今晚不能睁眼。'],
  },
  {
    id: 'mezepheles', name: '灵言师', short: '灵言', team: 'minion', weight: -1.5, bluff: 0,
    ability: '你开局得知一个秘密词。第一个说出这个词的善良玩家，当晚变成邪恶。',
    tips: ['第一晚把秘密词给他看（网页会出一个不常用的词，可以换）。', '你亲耳听到哪个善良玩家说出这个词，就在"白天有人来找你"里记下；当晚叫醒他告诉他变成邪恶了。', '那晚灵言师中毒/醉酒，那人就不变，能力也用掉了。'],
  },
  {
    id: 'organgrinder', name: '街头风琴手', short: '风琴', team: 'minion', weight: -1.5, bluff: 0,
    ability: '投票时所有人闭眼，票数保密。每晚，你可以选择自己醉酒到黄昏。',
    tips: ['他清醒时：每次投票让大家闭眼，你默数票数，不公布、也不说谁"待处决"；提名结束后再宣布处决谁。', '每晚问他要不要醉酒，点头就醉到明天黄昏（明天投票正常睁眼）。'],
  },
  {
    id: 'boffin', name: '科学怪人', short: '怪人', team: 'minion', weight: -1.5, bluff: 0,
    ability: '恶魔（即使醉酒中毒）拥有一个不在场的善良角色的能力，你们俩都知道是哪个。',
    tips: ['开局由你挑一个不在场的善良角色（配角色时在下面选）。第一晚叫醒科学怪人和恶魔，给他们看这个角色。', '恶魔会在这个角色的位置醒来用能力。科学怪人中毒醉酒或死了，恶魔就没有这个能力。'],
  },
  {
    id: 'xaan', name: '限', short: '限', team: 'minion', weight: -1.5, bluff: 0,
    ability: '在第 X 夜，所有镇民中毒到黄昏。[X 是开局时外来者的人数]',
    tips: ['开局有几个外来者，就在第几夜把所有镇民毒到第二天黄昏（网页会自动标出）。没有外来者就永远不毒。', '限要活着才有效。'],
  },
  {
    id: 'wizard', name: '巫师', short: '巫师', team: 'minion', weight: -1.5, bluff: 0,
    ability: '整局一次，你可以许一个愿望。说书人可以实现它，但可能有代价，还会留下线索。',
    tips: ['每晚问他要不要许愿（可以写在手机上给你看）。你可以答应、拒绝或让他换一个。', '答应了也要让好人还有机会赢：可以加代价，或公开给好人一个线索。网页会把愿望记进本局记录。'],
  },
  {
    id: 'boomdandy', name: '炸弹人', short: '炸弹', team: 'minion', weight: -1, bluff: 0,
    ability: '如果你被处决，除三名玩家外所有人死亡。倒数十秒后，被最多人指着的玩家死亡。',
    tips: ['他被处决（死不死都算）：宣布他爆炸了，你选三个人活下来（恶魔必须在里面），其余活人都死。', '然后慢慢倒数十秒，所有人（死人也可以）指一个人，被指最多的死；平票就没人死。'],
  },

  /* ---------- 实验性角色：恶魔 ---------- */
  {
    id: 'ojo', name: '奥赫', short: '奥赫', team: 'demon', weight: -0.5, bluff: 0,
    ability: '每晚（第一晚除外），你选择一个角色：那个角色的玩家死亡。如果这个角色不在场，由说书人决定谁死。',
    tips: ['他在角色表上指一个角色，不是指人。', '那个角色在场就是那人死；不在场你来选一个人死（一般选活着的好人）。'],
  },
  {
    id: 'lleech', name: '痢蛭', short: '痢蛭', team: 'demon', weight: -0.5, bluff: 0,
    ability: '每晚（第一晚除外），你选择一名玩家：他死亡。第一晚你选择一名玩家：他整局中毒。你只会在他死亡时死亡。',
    tips: ['第一晚他选一个"宿主"：宿主整局中毒（网页会一直标着）。', '宿主活着，痢蛭就死不了（被处决也不死，只宣布他没死）。宿主一死，痢蛭跟着死，善良获胜。', '给中毒的宿主假信息时要让它看起来像真的。'],
  },
  {
    id: 'yaggababble', name: '牙噶巴卜', short: '牙噶', team: 'demon', weight: -0.5, bluff: 0,
    ability: '你开局得知一句秘密短语。今天你每公开说一次，就可能有一名玩家死亡。',
    tips: ['第一晚把短语给他看（网页会出一句平常的话，可以换）。', '白天他每说一次，就在"白天有人来找你"里点一下记次数。', '当晚你决定死几个人（不超过他说的次数）、死谁。他中毒醉酒时没人死。'],
  },
  {
    id: 'lordoftyphon', name: '堤丰之首', short: '堤丰', team: 'demon', weight: -1, bluff: 0,
    ability: '每晚（第一晚除外），你选择一名玩家：他死亡。[邪恶玩家坐成一排，你在正中间；爪牙 +1]',
    tips: ['开局多一个爪牙，所有邪恶玩家挨着坐成一排，堤丰之首在中间（网页安排座位时会自动做到）。', '其他和小恶魔一样：每晚杀一个人。'],
  },
  {
    id: 'kazali', name: '卡扎力', short: '卡扎', team: 'demon', weight: -0.5, bluff: 0,
    ability: '每晚（第一晚除外），你选择一名玩家：他死亡。[开局由你决定谁是哪个爪牙]',
    tips: ['开局袋子里没有爪牙。第一晚叫醒卡扎力，让他指人、再指爪牙角色：那人变成这个爪牙（邪恶），叫醒告诉他。', '之后和小恶魔一样每晚杀人。'],
  },
  {
    id: 'riot', name: '暴乱', short: '暴乱', team: 'demon', weight: -0.5, bluff: 0,
    ability: '第三天，爪牙都变成暴乱；被提名的人当场死亡，然后要立刻提名一名活着的玩家。这必须发生。',
    tips: ['暴乱晚上不杀人。第三晚叫醒所有爪牙，告诉他们变成暴乱了。', '第三天：每次有人被提名就当场死亡，他马上（倒数 3 秒）再提名一个活人；没人提名就你来提名。', '暴乱都死了善良赢；只剩两人邪恶赢。'],
  },

  {
    id: 'legion', name: '军团', short: '军团', team: 'demon', weight: -1, bluff: 0,
    ability: '每晚（第一晚除外），可能有一名玩家死亡。只有邪恶玩家投票时，处决会失败。你也算爪牙。[大部分玩家都是军团]',
    tips: [
      '人数配置反过来：好人只有平时爪牙数 + 1 个，其余都是军团（网页配板时已经算好）。',
      '第一晚让所有军团睁眼互相认识。每晚由你决定死不死人、死谁：大多数晚上杀一个军团，杀好人通常不公平。',
      '数票时如果只有邪恶玩家举手，就宣布这次是 0 票。',
    ],
  },
  {
    id: 'summoner', name: '召唤师', short: '召唤', team: 'minion', weight: -1, bluff: 0,
    ability: '你有三个伪装角色。第三晚，你选择一名玩家：他变成你挑的一种邪恶恶魔。[开局没有恶魔]',
    tips: ['开局没有恶魔，多一个镇民。第一晚给召唤师看三个伪装。', '第三晚他指一个人、再指一个恶魔：那人变成邪恶的这个恶魔，当晚就能杀人。', '没有恶魔的头两天游戏不会结束；但召唤师死了或第三晚醉酒中毒造不出恶魔，善良获胜。'],
  },
  {
    id: 'atheist', name: '无神论者', short: '无神', team: 'townsfolk', weight: 0, bluff: 1,
    ability: '说书人可以打破游戏规则。如果说书人被处决，善良获胜（即使你已经死亡）。[没有邪恶角色]',
    tips: [
      '开局所有人都是善良的，没有爪牙和恶魔（网页配板时已经算好）。',
      '你可以假装有邪恶在：夜里杀人、给假信息、假装有人中毒……让大家怀疑到底有没有无神论者。',
      '任何活人可以提名说书人：票数够就处决你，善良获胜。只剩两人时善良输。',
    ],
  },
  {
    id: 'villageidiot', name: '村夫', short: '村夫', team: 'townsfolk', weight: 1.5, bluff: 1, info: true,
    ability: '每晚，你选择一名玩家：你得知他的阵营。[可能多 0–2 个村夫，其中一个醉酒]',
    tips: ['可能有 1–3 个村夫（网页配板时会定好），多出来的里有一个整局醉酒。', '每个村夫轮流醒：他指一个人，你拇指向上（善良）或向下（邪恶）。'],
  },
  {
    id: 'engineer', name: '工程师', short: '工程', team: 'townsfolk', weight: 1, bluff: 1.5,
    ability: '整局一次，在夜里，你可以决定场上是哪些爪牙，或是哪个恶魔。',
    tips: ['他指恶魔：现在的恶魔换成那种恶魔。他指几个爪牙：现在的爪牙换成那些爪牙。只能二选一。', '换了角色的邪恶玩家要叫醒告诉他们新角色。选到已经在场的角色就不变。'],
  },
  {
    id: 'lycanthrope', name: '半兽人', short: '半兽', team: 'townsfolk', weight: 1, bluff: 1.5,
    ability: '每晚（第一晚除外），你选择一名活着的玩家：如果他是善良的，他死亡，并且恶魔今晚不杀人。有一名善良玩家会被当成邪恶。',
    tips: ['他选中好人：那人死，恶魔今晚杀不了人。选中邪恶玩家：什么都不会发生，恶魔照常杀。', '开局选一名善良玩家"被当成邪恶"（各种信息里算邪恶），半兽人也杀不死他。网页的推荐不会自动把他算成邪恶，你要自己记得。'],
  },
  {
    id: 'cultleader', name: '异教领袖', short: '异教', team: 'townsfolk', weight: 1, bluff: 1,
    ability: '每晚，你变成一名活着的邻座的阵营。如果所有善良玩家都选择加入你的教派，你的阵营获胜。',
    tips: ['每晚结束前看他两边最近的活人：都是好人他就是好人，都是邪恶他就是邪恶，一好一坏你选。阵营变了就叫醒他告诉他。', '白天他可以发起入教投票：所有善良玩家都举手，他的阵营直接获胜。'],
  },
  {
    id: 'hermit', name: '隐士', short: '隐士', team: 'outsider', weight: -0.5, bluff: 1,
    ability: '你拥有剧本上所有外来者的能力。[外来者 −0 或 −1]',
    tips: [
      '夜里网页会按剧本上那些外来者的时间叫醒他；圣徒（处决输）、异端分子（胜负反转）网页会自动算。',
      '其他外来者的被动能力（陌客、呆瓜、心上人等）网页没有自动处理，要你自己记得。能力冲突时你定一个规则告诉大家。',
    ],
  },

  /* ---------- 旅行者：迟到/早退的人，阵营由说书人定 ---------- */
  {
    id: 'scapegoat', name: '替罪羊', short: '替罪羊', team: 'traveller', weight: 0, bluff: 0,
    ability: '如果和你同阵营的玩家被处决，你可能会代替他被处决。',
    tips: ['处决和他同阵营的人时，你可以改成处决替罪羊（网页会在处决面板里问你）。'],
  },
  {
    id: 'gunslinger', name: '枪手', short: '枪手', team: 'traveller', weight: 0, bluff: 0,
    ability: '每个白天，在第一次投票计票之后，你可以选择一名投过票的玩家：他死亡。',
    tips: ['每天一次：第一次投票数完后，他可以公开选一名刚才举手的人，那人死亡。', '他中毒时开枪无效。'],
  },
  {
    id: 'beggar', name: '乞丐', short: '乞丐', team: 'traveller', weight: 0, bluff: 0,
    ability: '你必须用别人给的投票标记才能投票。死去的玩家可以把他的投票标记给你，这样你会得知他的阵营。你不会中毒也不会醉酒。',
    tips: ['他自己没有票，要死人把最后一票给他才能投。', '有死人给他票时，私下告诉乞丐那个死人是善良还是邪恶。'],
  },
  {
    id: 'bureaucrat', name: '官员', short: '官员', team: 'traveller', weight: 0, bluff: 0,
    ability: '每晚，你选择一名其他玩家：明天他的投票算作 3 票。',
    tips: ['每晚入夜后第一个叫醒他。', '第二天数票时，那个人举手算 3 票（网页会在白天提醒你）。'],
  },
  {
    id: 'thief', name: '窃贼', short: '窃贼', team: 'traveller', weight: 0, bluff: 0,
    ability: '每晚，你选择一名其他玩家：明天他的投票算作负数。',
    tips: ['每晚入夜后叫醒他。', '第二天数票时，那个人举手算 −1 票（网页会在白天提醒你）。'],
  },
  {
    id: 'apprentice', name: '学徒', short: '学徒', team: 'traveller', weight: 0, bluff: 0,
    ability: '你的第一晚，你获得一个镇民的能力（如果你是善良的）或一个爪牙的能力（如果你是邪恶的）。',
    tips: ['他加入后的第一晚叫醒他，给他看一个剧本上的镇民（善良）或爪牙（邪恶），最好是不在场的。之后他有这个能力（他还是学徒）。'],
  },
  {
    id: 'matron', name: '女舍监', short: '舍监', team: 'traveller', weight: 0, bluff: 0,
    ability: '每个白天，你可以选择最多三对玩家交换座位。玩家不能离开座位去私聊。',
    tips: ['他宣布哪两人换座位，就在网页里点"女舍监让人换座位"，网页会把这两人的一切（角色、状态）跟着人一起换过去。', '有女舍监时大家不能离座私聊（可以小声说）。'],
  },
  {
    id: 'judge', name: '法官', short: '法官', team: 'traveller', weight: 0, bluff: 0,
    ability: '整局一次，如果别人发起了提名，你可以强制这次处决通过或失败。',
    tips: ['别人提名后他宣布用能力：你记下"通过"就直接处决被提名的人，"失败"就这次不处决。'],
  },
  {
    id: 'bishop', name: '主教', short: '主教', team: 'traveller', weight: 0, bluff: 0,
    ability: '只有说书人能提名。每天至少要提名一名对立阵营的玩家。',
    tips: ['主教在场时玩家不能提名，由你提名（你可以听大家建议）。每天至少提名一个和主教阵营相反的人。'],
  },
  {
    id: 'voudon', name: '巫毒师', short: '巫毒', team: 'traveller', weight: 0, bluff: 0,
    ability: '只有你和死人能投票。他们投票不用投票标记，也不需要过半票数。',
    tips: ['巫毒师活着时，只有他和死人能举手，死人不消耗投票标记。', '不需要过半：票最多的人就被处决（网页的票数门槛会变成 1）。'],
  },
  {
    id: 'barista', name: '咖啡师', short: '咖啡', team: 'traveller', weight: 0, bluff: 0,
    ability: '每晚，有一名玩家到黄昏前：①清醒健康并得到真信息，或者②能力生效两次。他会得知是哪一种。',
    tips: [
      '每晚由你选一个人和一种效果，叫醒他给他看咖啡师，再比 1 根手指（清醒健康）或 2 根（生效两次）。咖啡师本人不用醒。',
      '"清醒健康"网页会自动算；"生效两次"网页只记一次，第二次你按同样的方式再走一遍。',
    ],
  },
  {
    id: 'harlot', name: '流莺', short: '流莺', team: 'traveller', weight: 0, bluff: 0,
    ability: '每晚（第一晚除外），你选择一名活着的玩家：如果他同意，你得知他的角色，但你们俩都可能死亡。',
    tips: ['叫醒被选的人问他同不同意（点头/摇头）。同意的话给流莺看他的角色，你可以决定两人都死。恶魔同意时别因此结束游戏。'],
  },
  {
    id: 'butcher', name: '屠夫', short: '屠夫', team: 'traveller', weight: 0, bluff: 0,
    ability: '每个白天，在第一次处决之后，你可以再提名一次。',
    tips: ['有人被处决后（死不死都算），屠夫可以再提名一个人，照常投票，票数只要够一半就行。'],
  },
  {
    id: 'bonecollector', name: '集骨者', short: '集骨', team: 'traveller', weight: 0, bluff: 0,
    ability: '整局一次，在夜里（第一晚除外），你可以选择一名死去的玩家：他重新获得能力，直到黄昏。',
    tips: ['被选的死人今晚和明天白天有能力（包括用过的一次性能力），夜里照常叫醒他（网页会叫）。'],
  },
  {
    id: 'deviant', name: '怪咖', short: '怪咖', team: 'traveller', weight: 0, bluff: 0,
    ability: '如果你今天很搞笑，你不会被放逐。',
    tips: ['放逐他时你判断他今天有没有逗乐大家：有的话他不会被放逐。'],
  },
  {
    id: 'cacklejack', name: '笑匠', short: '笑匠', team: 'traveller', weight: 0, bluff: 0,
    ability: '每个白天，你选择一名玩家：今晚另一名玩家的角色会改变。',
    tips: ['白天他点一个人（这个人今晚安全）。当晚你选另一个人换成任意角色（可以是在场的），叫醒他告诉他新角色。'],
  },
  {
    id: 'gangster', name: '黑帮', short: '黑帮', team: 'traveller', weight: 0, bluff: 0,
    ability: '每天一次，如果你另一边的存活邻座同意，你可以杀死一名存活的邻座。',
    tips: ['他要杀左边（或右边）的活人邻座，必须另一边的活人邻座当场同意。'],
  },
  {
    id: 'gnome', name: '侏儒', short: '侏儒', team: 'traveller', weight: 0, bluff: 0,
    ability: '所有玩家开局得知一名和你同阵营的玩家。谁提名他，你都可以选择杀死谁。',
    tips: ['他加入时你选一个和他同阵营的人当"伙伴"，公开宣布"侏儒和 X号 是同一阵营"。', '有人提名这个伙伴、投票开始前，侏儒说要用能力，提名者当场死亡（投票照常）。'],
  },
];

/** 全部旅行者：暗流涌动、暗月初升、梦殒春宵、实验性 */
export const TRAVELLER_ROLES: RoleId[] = [
  'scapegoat', 'gunslinger', 'beggar', 'bureaucrat', 'thief', 'apprentice', 'matron', 'judge', 'bishop', 'voudon',
  'barista', 'harlot', 'butcher', 'bonecollector', 'deviant', 'cacklejack', 'gangster', 'gnome',
];

export interface FabledDef {
  id: FabledId;
  name: string;
  ability: string;
  /** Loric（场外规则）还是传奇角色 */
  loric?: boolean;
  /** 说书人这局要记得做什么（白天、入夜时提醒） */
  remind?: string;
}

const F_LIST: FabledDef[] = [
  { id: 'sentinel', name: '哨兵', ability: '开局时，外来者可能会多一个或少一个。' },
  {
    id: 'duchess', name: '公爵夫人',
    ability: '每个白天，最多三名玩家可以一起拜访说书人。当晚（第一晚除外），每名拜访者会得知拜访者中有几个是邪恶的，但其中一人得到的数字是错的。',
  },
  { id: 'angel', name: '天使', ability: '谁对新玩家的死亡负最大责任，谁可能遇到坏事。', remind: '天使：有新玩家死了，对此负最大责任的人可能会遇到坏事（由你决定）。' },
  { id: 'buddhist', name: '佛教徒', ability: '每个白天的前两分钟，老玩家不能说话。', remind: '佛教徒：每个白天开始的前两分钟，老玩家不能说话。' },
  { id: 'deusexfiasco', name: 'Deus ex Fiasco', ability: '每局至少一次，说书人会犯一个错误、纠正它，并公开承认。', remind: 'Deus ex Fiasco：这局你至少要犯一次错，纠正它并公开承认。' },
  { id: 'djinn', name: '灯神', ability: '使用灯神的特别规则（处理相克），所有玩家都知道是什么。', remind: '灯神：这局的相克规则都公开，规则讲稿里已经列出来了。' },
  { id: 'doomsayer', name: '末日预言者', ability: '存活 4 人以上时，每名存活玩家可以公开选择（整局一次）让一名自己阵营的玩家死亡。', remind: '末日预言者：存活 4 人以上时，每个活人整局可以公开选一次让自己阵营的一人死（你来选死谁）。' },
  { id: 'ferryman', name: '摆渡人', ability: '最后一天，所有死人重新获得投票标记。', remind: '摆渡人：最后一天，所有死人重新拿回投票标记。' },
  { id: 'fibbin', name: '骗人精', ability: '整局一次，一名善良玩家可能得到错误信息。', remind: '骗人精：整局一次，你可以给一名善良玩家错误的信息。' },
  { id: 'fiddler', name: '小提琴手', ability: '整局一次，恶魔秘密选一名对立阵营的玩家：所有玩家投票决定这两人中谁的阵营获胜。', remind: '小提琴手：整局一次，恶魔可以私下选一名好人和他对决，所有人投票决定谁的阵营赢。' },
  { id: 'hellslibrarian', name: '地狱藏书员', ability: '说书人要求安静时还说话的人，可能遇到坏事。', remind: '地狱藏书员：你要求安静时还说话的人，可能会遇到坏事。' },
  { id: 'revolutionary', name: '革命者', ability: '有两名相邻的玩家被公开告知是同一阵营。整局一次，其中一人会被错误地登记。', remind: '革命者：开局公开两名相邻的同阵营玩家；整局一次，其中一人可以被当成另一阵营。' },
  { id: 'spiritofivory', name: '圣洁之魂', ability: '额外的邪恶玩家最多只能有一个。', remind: '圣洁之魂：额外的邪恶玩家（被转成邪恶的人等）最多只能有一个。' },
  { id: 'toymaker', name: '玩具匠', ability: '恶魔可以选择不攻击，且整局至少要有一次不攻击。5–6 人局的邪恶玩家照常得到开局信息。', remind: '玩具匠：恶魔可以不杀人，整局至少要有一晚不杀。' },
  { id: 'bigwig', name: '首席律师', loric: true, ability: '每名被提名者选一名玩家：投票前只有他能说话，他要疯狂地证明被提名者是善良的，否则可能死亡。', remind: '首席律师：每次提名，被提名者选一个"律师"，投票前只有律师能说话，他要疯狂地证明被提名者是好人。' },
  { id: 'bootlegger', name: '私货商人', loric: true, ability: '这个剧本有自制角色或自制规则。', remind: '私货商人：这局有自制规则，开局讲清楚。' },
  { id: 'gardener', name: '园丁', loric: true, ability: '由说书人给所有玩家分配角色。', remind: '园丁：角色由你分配（配角色那一步你可以手动换）。' },
  { id: 'godofug', name: '讷神', loric: true, ability: '场上有一顶"讷帽"：戴帽的人说话一次只能发一个音，但投票算两票；做不到就把帽子传给别人。', remind: '讷神：戴讷帽的人一次只能发一个音、投票算两票；做不到就传帽子。' },
  { id: 'hindu', name: '印度教教徒', loric: true, ability: '最先死亡的四名玩家会立刻以同阵营旅行者的身份转生。', remind: '印度教教徒：最先死的四个人立刻以同阵营旅行者的身份回来（在"旅行者"里加）。' },
  { id: 'knaves', name: '诡诈杰克', loric: true, ability: '有两位说书人，一个说谎、一个说真话。整局一次，在黄昏时他们可能互换。', remind: '诡诈杰克：两位说书人一真一假，整局一次可以在黄昏互换。' },
  { id: 'pope', name: '教皇', loric: true, ability: '场上有重复的善良角色，它们也可能出现在伪装里。', remind: '教皇：场上可以有重复的善良角色。' },
  { id: 'stormcatcher', name: '暴风捕手', loric: true, ability: '说书人指定一个善良角色：如果它在场，那名玩家只会被处决而死，但邪恶玩家知道他是谁。', remind: '暴风捕手：你指定的那个善良角色只会被处决而死；第一晚告诉邪恶玩家他是谁。' },
  { id: 'tor', name: '遗忘之门', loric: true, ability: '玩家不知道自己的角色和阵营，死亡时才得知。', remind: '遗忘之门：玩家不知道自己的角色，死了才告诉他。' },
  { id: 'ventriloquist', name: '腹语师', loric: true, ability: '被提名时疯狂地扮演一个新角色的玩家，今天被处决可能不会死。', remind: '腹语师：被提名的人疯狂地扮演一个新角色，今天被处决可能不会死（由你决定）。' },
  { id: 'zenomancer', name: '异术士', loric: true, ability: '有一名或多名玩家各有一个目标，达成后那名玩家得到一条真信息。', remind: '异术士：给一些玩家定目标，达成了就给他一条真信息。' },
];

export const FABLED: Record<FabledId, FabledDef> = Object.fromEntries(F_LIST.map((f) => [f.id, f])) as Record<FabledId, FabledDef>;
export const FABLED_LIST = F_LIST;

export const ROLES: Record<RoleId, RoleDef> = Object.fromEntries([...R, ...HB_ROLES].map((r) => [r.id, r])) as Record<RoleId, RoleDef>;

/** 以为自己是善良角色的爪牙：提线木偶、玩偶 */
export const isPuppet = (r: RoleId) => r === 'marionette' || r === 'doll';
export const ROLE_LIST = R;

export const TEAM_NAME: Record<Team, string> = {
  townsfolk: '镇民',
  outsider: '外来者',
  minion: '爪牙',
  demon: '恶魔',
  traveller: '旅行者',
};

export const rolesOfTeam = (t: Team): RoleId[] => R.filter((r) => r.team === t).map((r) => r.id);
export const isEvilTeam = (t: Team) => t === 'minion' || t === 'demon';
export const roleName = (id: RoleId) => ROLES[id].name;
