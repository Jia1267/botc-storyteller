import type { FabledId, RoleId, Team } from './roles';
import type { ScriptDef, ScriptId } from './editions';
import type { HbId } from './hbRoles';
import type { HbState } from './homebrew';

export interface Seat {
  /** 座位号，从 1 开始，顺时针 */
  n: number;
  role: RoleId;
  /** 开局时的角色（红唇女郎/爪牙变成恶魔后，复盘要用） */
  startRole: RoleId;
  alive: boolean;
  /** sick = 死的时候中毒/醉酒（心上人、理发师、瘟疫医生的能力不触发） */
  death?: { night: number; when: 'night' | 'day'; cause: string; sick?: boolean };
  /** 一次性能力已用（贞洁者、猎手、艺术家、渔夫） */
  used?: boolean;
  /** 旅行者：阵营由说书人定；坐在 after 号的顺时针下一位 */
  traveller?: { alignment: 'good' | 'evil'; after: number };
  /** 旅行者中途离场 */
  left?: boolean;
  /** 阵营和角色类型不一致：赏金猎人的邪恶镇民、理发师换角色后保留原阵营 */
  alignment?: 'good' | 'evil';
}

export type Phase = 'setup' | 'deal' | 'night' | 'day' | 'end';
export type SetupStep = 'script' | 'count' | 'roles' | 'seats';

export type SlotId =
  | 'dusk' | 'minionInfo' | 'demonInfo' | 'poisoner' | 'washerwoman' | 'librarian' | 'investigator'
  | 'chef' | 'empath' | 'fortuneteller' | 'butler' | 'spy' | 'monk' | 'scarletwoman' | 'imp'
  | 'ravenkeeper' | 'undertaker' | 'dawn'
  | 'lunatic' | 'lilmonsta' | 'widow' | 'fearmonger' | 'pixie' | 'chambermaid' | 'vortox'
  | 'duchess' | 'amnesiac' | 'balloonist'
  | 'bureaucrat' | 'thief'
  | 'alchemist' | 'godfather' | 'devilsadvocate' | 'exorcist' | 'zombuul' | 'flowergirl'
  | 'marionette' | 'harpy' | 'stHarpy' | 'stPoisoner' | 'dreamer' | 'seamstress' | 'bountyhunter' | 'general'
  | 'alhadikhia' | 'sweetheart' | 'barber' | 'plaguedoctor'
  | 'sailor' | 'courtier' | 'pukka' | 'grandmother' | 'innkeeper' | 'gambler' | 'shabaloth' | 'po' | 'assassin'
  | 'gossip' | 'professor' | 'tinker' | 'moonchild'
  // 梦殒春宵
  | 'clockmaker' | 'snakecharmer' | 'mathematician' | 'towncrier' | 'oracle' | 'philosopher' | 'juggler' | 'sage'
  | 'eviltwin' | 'witch' | 'cerenovus' | 'pithag' | 'fanggu' | 'nodashii' | 'vigormortis'
  // 实验性角色
  | 'steward' | 'knight' | 'noble' | 'shugenja' | 'highpriestess' | 'king' | 'choirboy' | 'nightwatchman' | 'farmer' | 'acrobat'
  | 'preacher' | 'poppygrower' | 'huntsman' | 'damsel' | 'snitch' | 'ogre' | 'hatter' | 'qutler'
  | 'boffin' | 'wizard' | 'organgrinder' | 'mezepheles' | 'ojo' | 'lleech' | 'yaggababble' | 'lordoftyphon' | 'kazali' | 'riot'
  | 'legion' | 'summoner' | 'villageidiot' | 'engineer' | 'lycanthrope' | 'cultleader'
  | 'apprentice' | 'barista' | 'harlot' | 'bonecollector' | 'cacklejack'
  // 中文社区剧本的原创角色
  | HbId;

export interface NightState {
  /** 当前所在的夜晚顺序位置 */
  slot: number;
  /** 说书人在每一步里的选择（选哪种给法、手动填的值、点了谁），按步骤记：刷新、撤销回来还是他自己选的那条 */
  draft?: Record<string, unknown>;
  /** 当前这一步里已经处理完的人（同一个能力可能有两个人，例如食人族） */
  doneActors: number[];
  /** 今晚死亡的座位 */
  deaths: number[];
  /** 今晚僧侣的有效保护（僧侣中毒/酒鬼时为 null） */
  monk: number | null;
  /** 今晚因为自己的能力醒来过的座位（侍女用） */
  woke: number[];
  /** 疯子今晚选的人 */
  lunaticPick: number | null;
  /** 今晚被敲门的人的回答（同一晚只问一次） */
  knocks?: Record<number, boolean>;
  /** 驱魔人选中了恶魔：恶魔今晚不醒 */
  exorcised?: boolean;
  /** 今晚已经走过的步骤（进度条用：用过一次性能力后这一步不会再"该跑"，但已经算一步） */
  ran?: number[];
  /** 哲学家今晚获得了只在第一晚用的能力：在哲学家这一步里马上用 */
  philoNow?: RoleId;
  /** 麻脸巫婆造了恶魔，说书人决定今晚恶魔杀人无效 */
  noDemonKill?: boolean;
  /** 今晚恶魔照常醒来选人，但杀不死人（公主）：写的是原因 */
  demonNoKill?: string;
  /** 杂技演员今晚选的人（天亮前看他醉没醉、毒没毒） */
  acrobat?: { actor: number; target: number }[];
  /** 旅店老板今晚保护的人（老板健康时） */
  innkeeper?: number[];
  /** 莽夫今晚已经被人选过了 */
  goonHit?: boolean;
  /** 今晚复活的人（天亮宣布；今晚刚死又被救活的不宣布） */
  revived?: number[];
  /** 莽夫变了阵营，还没叫醒他告知 */
  goonInform?: { seat: number; evil: boolean };
  /** 哈迪寂亚今晚选的三个人和他们最后的死活（天亮宣布用） */
  hadikhia?: { picks: number[]; alive: boolean[] };
}

export interface LogEntry {
  night: number;
  phase: 'setup' | 'night' | 'day' | 'end';
  text: string;
  /** 给出去的信息是真是假（复盘时标出来） */
  truth?: 'true' | 'false';
  /** 说书人改了已经发到手机上的信息：只是给复盘的注记，不算游戏里发生的事（不影响推荐的随机种子） */
  fix?: true;
}

/** 白天的一次提名：被提名的人、举手票数（说书人数完手动填）、当时需要的票数 */
export interface Nomination {
  day: number;
  seat: number;
  votes: number;
  need: number;
}

export interface GameState {
  v: 1;
  script: ScriptId | 'custom';
  /** 自由配板：这一局用的角色表（存一份，改板子不影响进行中的游戏） */
  custom?: ScriptDef;
  phase: Phase;
  /** 开着房间时改成当面处理的座位（他手机没电、不想用）：整局有效，撤销也不收回 */
  face?: number[];
  setupStep: SetupStep;
  count: number;
  seats: Seat[];
  /** 在场的恶魔角色（小怪宝时没有座位扮演它） */
  demonChar: RoleId | null;
  /** 启用的传奇角色 */
  fabled: FabledId[];
  /** 哨兵：外来者 -1 / 0 / +1 */
  sentinelDelta: number;
  /** 酒鬼以为自己是的镇民 */
  drunkFake: RoleId | null;
  /** 疯子以为自己是的恶魔 */
  lunaticFake: RoleId | null;
  /** 失忆者被偷偷定下的能力 */
  amnesiacAbility: RoleId | null;
  /** 中途获得的能力：食人族吃到的、小精灵疯狂成功后得到的 */
  gained: Record<number, RoleId>;
  /** 食人族吃到邪恶而中毒，直到善良被处决死亡 */
  cannibalPoisoned: boolean;
  /** 小精灵第一晚看到的镇民 */
  pixieRole: RoleId | null;
  pixieResolved: boolean;
  /** 寡妇下的毒（寡妇活着一直有效） */
  widowPoison: number | null;
  widowInformed: number | null;
  /** 恐惧之灵的目标；换了新目标天亮要宣布 */
  fearTarget: number | null;
  fearAnnounce: boolean;
  /** 恐惧之灵今天提名的人（每人每天只能提名一次） */
  fearNominated: number | null;
  /** 小怪宝的照看者 */
  babysitter: number | null;
  /** 红唇女郎接手照看，今晚爪牙不能改 */
  babysitterLocked: boolean;
  /** 气球驾驶员已经得知过的类型 */
  balloonShown: Team[];
  klutzResolved: boolean;
  /** 博学者最近一次来访是第几天 */
  savantDay: number;
  /** 公爵夫人今天的拜访者 */
  duchessVisitors: number[];
  /** 被处决的善良玩家数（利维坦） */
  goodExecutions: number;
  /** 明天投票的加成：官员 = 3，窃贼 = -1 */
  voteMods: Record<number, number>;
  /** 今天的提名记录（按 day 区分，不用清空） */
  noms: Nomination[];
  /** 枪手最近一次开枪是第几天 */
  gunslingerDay: number;
  /** 炼金术士拥有的爪牙能力 */
  alchemistAbility: RoleId | null;
  /** 说书人手动换过炼金术士的能力（重新配角色时才重置） */
  alchemistPicked: boolean;
  /** 教父：外来者 +1 / −1 */
  godfatherDelta: number;
  /** 僵怖第一次死亡后假死：看起来死了，其实还活着 */
  zombuulFake: boolean;
  /** 魔鬼代言人某晚选的人（ok = 当时没中毒，保护有效） */
  advocate: { seat: number; night: number; ok: boolean } | null;
  /** 驱魔人某晚选的人（不能连选） */
  exorcistPick: { seat: number; night: number } | null;
  /** 卖花女孩：恶魔第几天投过票 */
  demonVotedDay: number;
  /** 提线木偶以为自己是的善良角色 */
  marionetteFake: RoleId | null;
  /** 鹰身女妖某晚的选择：mad 要疯狂证明 second 是邪恶的；done = 白天已经处理 */
  harpy: { mad: number; second: number; night: number; done: boolean } | null;
  /** 赏金猎人已经得知过的玩家（最后一个是现在盯着的） */
  bountyKnown: number[];
  /** 心上人死后一直醉酒的人 */
  sweetheartDrunk: number | null;
  sweetheartResolved: boolean;
  barberResolved: boolean;
  /** 瘟疫医生死后说书人获得的爪牙能力 */
  stAbility: RoleId | null;
  plagueResolved: boolean;
  /** 说书人用投毒者能力毒的人 */
  stPoison: { seat: number; night: number } | null;
  /** 报丧女妖被恶魔杀死，能力生效的座位 */
  bansheeActive: number | null;
  /** 戏法师最近一次猜是第几天 */
  alsaahirDay: number;
  /** 醉酒到黄昏（水手、旅店老板、侍臣、吟游诗人、莽夫）：第 from 夜到第 to 天（第 N 天跟在第 N 夜后面） */
  tempDrunk: { seat: number; from: number; to: number; why: string }[];
  /** 中文社区原创角色的状态 */
  hb: HbState;
  /** 祖母的孙子 */
  grandchild: number | null;
  /** 普卡现在毒着的人（下一次普卡行动时死） */
  pukkaPoison: number | null;
  /** 沙巴洛斯上一晚选的人 */
  shabalothLast: number[];
  shabalothNight: number;
  /** 珀上一次没选人：今晚要选三个 */
  poCharged: boolean;
  /** 造谣者的声明是真的那一天 */
  gossipTrueDay: number;
  /** 月之子死后公开选的人（当晚他若是善良的就死） */
  moonchildPick: number | null;
  moonchildResolved: boolean;
  /** 主谋：恶魔被处决后多出来的那一天 */
  mastermindDay: number;
  /** 数学家：从天亮到现在没有正常生效的能力（谁、为什么），天亮清空 */
  abnormal: { seat: number; why: string }[];
  /** 城镇公告员：哪一天有爪牙提名过 */
  minionNominatedDay: number;
  /** 杂耍艺人：成为杂耍艺人的那一夜（他的第一个白天是同一天）；guesses = 那天公开猜的 */
  juggler: { seat: number; since: number; day?: number; guesses?: { seat: number; role: RoleId }[]; correct?: number } | null;
  /** 女巫诅咒的人（第 night 夜诅咒，管第 night 天） */
  witchCurse: { seat: number; night: number } | null;
  /** 洗脑师：某人第 night 天要疯狂地证明自己是 role */
  cereMad: { seat: number; role: RoleId; night: number } | null;
  /** 镜像双子的善良双子 */
  twin: number | null;
  /** 送葬者、守鸦人等说过的"某人是某角色"（中毒/醉酒时的谎话要前后对得上） */
  reveals?: { by: number; seat: number; role: RoleId }[];
  /** 筑梦师查过的人和给过的那一对角色（再查同一个人给一样的） */
  dreams?: Record<number, { good: RoleId; evil: RoleId }>;
  /** 被舞蛇人换掉的前恶魔：一直中毒 */
  snakePoisoned: number[];
  /** 哲学家选了在场的角色：那个人醉酒（哲学家死了或失灵就恢复） */
  philoDrunk: number | null;
  /** 方古已经跳到过外来者身上（整局一次） */
  fangguJumped: boolean;
  /** 亡骨魔杀死的爪牙（保留能力）和因此中毒的镇民 */
  vigor: { minion: number; poisoned: number }[];
  /** 中途换了角色的人：从第几夜开始是现在这个角色（没有就是开局就是） */
  roleSince: Record<number, number>;
  /** 被传教士选中的爪牙（传教士活着且健康时没有能力） */
  preached: number[];
  /** 公主提名的人被处决：这一夜恶魔不杀人 */
  princessNight: number;
  /** 罂粟种植者死后，邪恶已经互认过 */
  poppyResolved: boolean;
  /** 爪牙已经公开猜过落难少女 */
  damselGuessed: boolean;
  /** 解谜大师：整局醉酒的那个人；他猜过了 */
  puzzleDrunk: number | null;
  puzzleGuessed: boolean;
  /** Q宝的主人 */
  qutlerMaster: number | null;
  /** 帽匠死后邪恶已经换过角色 */
  hatterResolved: boolean;
  /** 精神病患者最近一次白天杀人是第几天 */
  psychoDay: number;
  /** 灵言师的秘密词；说出秘密词的善良玩家；能力用掉了 */
  mezeWord: string;
  mezeTarget: number | null;
  mezeUsed: boolean;
  /** 科学怪人给恶魔的善良能力 */
  boffinAbility: RoleId | null;
  /** 限：第几夜所有镇民中毒（开局外来者人数） */
  xaanNight: number;
  /** 炸弹人被处决了，还没结算爆炸 */
  boomPending: boolean;
  /** 痢蛭的宿主 */
  lleechHost: number | null;
  /** 牙噶巴卜的秘密短语；某一天说了几次 */
  yaggaPhrase: string;
  yaggaSaid: { day: number; count: number };
  /** 多出来的村夫里整局醉酒的那个 */
  viDrunk: number | null;
  /** 半兽人在场：被当成邪恶的那名善良玩家 */
  fauxPaw: number | null;
  /** 召唤师第三晚已经召唤过（或没召唤成） */
  summonDone: boolean;
  /** 隐士：外来者 0 / −1 */
  hermitDelta: number;
  /** 咖啡师今晚选的人：清醒健康 / 生效两次（到明天黄昏） */
  baristaPick: { seat: number; mode: 'sober' | 'twice'; night: number } | null;
  /** 屠夫这一天已经多提名过 */
  butcherDay: number;
  /** 屠夫再提名：从 s.noms 的这一条开始重新算（之前的提名不再比） */
  butcherFrom?: number;
  /** 屠夫再提名之前，今天已经处决的人 */
  butcherPrev?: number | null;
  /** 哪一天屠夫再提名没人上台（结果页不用再宣布一次处决） */
  butcherNone?: number;
  /** 笑匠白天点的人（今晚不会被换角色） */
  cackleSafe: { seat: number; day: number } | null;
  /** 侏儒的伙伴 */
  gnomeAmigo: number | null;
  /** 集骨者让这个死人今晚到明天黄昏有能力 */
  boneRegain: { seat: number; night: number } | null;
  /** 末日预言者：已经用过的玩家 */
  doomUsed: number[];
  /** 小提琴手用过了 */
  fiddlerUsed: boolean;
  /** 暴风捕手：说书人指定的善良角色 */
  stormRole: RoleId | null;
  /** 恶魔的 3 个伪装 */
  bluffs: RoleId[];
  /** 占卜师干扰项 */
  redHerring: number | null;
  /** 配板强度（标准分，正数偏善良） */
  setupZ: number;
  dealIndex: number;
  /** 当前/最近一夜的编号；第 N 天跟在第 N 夜后面 */
  night: number;
  ns: NightState | null;
  poison: { seat: number; night: number } | null;
  butlerMaster: number | null;
  /** 白天变成恶魔、当晚需要被告知的座位（红唇女郎接任） */
  pendingNewDemon: number | null;
  /** 今天：undefined = 还没定，null = 没人被处决，数字 = 被处决的座位 */
  executed: number | null | undefined;
  /** 最近一次处决死亡（给送葬者、食人族） */
  lastExecution: { night: number; seat: number } | null;
  winner: 'good' | 'evil' | null;
  winReason: string;
  /** 分出胜负的时间（毫秒时间戳），结果图上的日期用它 */
  endedAt?: number;
  /** 开始发身份的时间：配置完全一样的两局也分得开 */
  startedAt?: number;
  /** AI 说书人局（网页当说书人，平板放桌子中间）：私聊、公聊、每人投票的秒数 */
  ai?: { priv: number; pub: number; vote: number };
  /** 真实信息指向某个座位的次数（平衡用） */
  exposure: Record<number, number>;
  infoTrue: number;
  infoFalse: number;
  log: LogEntry[];
  style: 'simple' | 'atmo';
}
