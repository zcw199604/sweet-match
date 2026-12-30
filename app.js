import { act, beatPhase, BLAST, blastCellAt, blastCellCentre, blastHasValidPlacement, blastMultiplier, blastPreviewLines, blastSnap, canPlace, cellAt, cellCentre, createGame, hexOffset, HEIGHT, MODES, pieceCentre, POP2, POP3, pop3Clock, pop3Multiplier, pop3Speed, pop3Stage, pop3Width, SURGE, surgeStage, tickGame, WIDTH } from './game-core.js';
import {
  drawBall, drawBlastBackdrop, drawBlastBeam, drawBlastBoard, drawBlastCallout, drawBlastGhost, drawBlastLineHint, drawBlastShatter,
  drawBlastSlot, drawBlastTile, drawBlock, drawBelt, drawBurst,
  drawClubBackdrop, drawDefence, drawEnemy, drawField,
  drawFloatingText, drawMeadowBackdrop, drawPortal, drawRabbit, drawShip, drawSparkle,
  drawStat, drawThruster, drawWell, glow, panel, resetArtCaches, roundRect, SHADES, withAlpha
} from './art.js';
import { initBoard, openBoard, reportScore } from './leaderboard.js';
import { framePoint, frameRect } from './screen-frame.js';
import { initActivity, markActive, trackActivity } from './activity.js';
import { EMBED_GAMES, embedHost, mountEmbed } from './embed-games.js';
import { initRecent, noteOpened, showRecent } from './recent.js';
import { initOpsHome, showOpsHome } from './ops-home.js';
import { getPref, initPrefs, setPref } from './prefs.js';
import { ONLINE_GAMES, isOnlineGame } from './online-games.js';
import { createModeTabs, mountOnlineShell, showLatency } from './online-shell.js';
import { Session, friendlyError, hasResume, isCode, normalizeCode, resolveServerUrl } from './net-session.js';
import {
  ballPainter, ballShades, DEFAULT_THEME, drawThemeArena, drawThemeBackdrop, drawThemeBase, drawThemeCraft,
  drawThemeThruster, isTheme, paintThemeChip, resetThemeCaches, THEMES, themeById
} from './themes.js';

const MODE_META = {
  gomoku: { label: 'ARCADE 16', title: '五子棋', help: '黑方先行，点击交叉点落子，横、竖或斜线连成五子获胜。自由规则，无禁手；支持基础电脑、同屏双人和悔棋。' },
  aeroplane: { label: 'ARCADE 17', title: '飞行棋', help: '掷六起飞，点击亮起的飞机移动；同色跳格、航线飞跃，撞到对手送回机场。四架飞机全部到终点获胜。支持基础电脑与同屏四人，具体变体见棋盘下方规则。' },
  reversi: { label: 'ARCADE 18', title: '黑白棋', help: '黑方先行，在亮点落子，夹住的对方棋子全部翻面。无合法落点自动跳过，双方都不能落子时按子数决胜；支持基础电脑、同屏双人和悔棋。' },
  draughts: { label: 'ARCADE 19', title: '国际跳棋', help: '10×10 棋盘，白方先行，有吃必吃并选吃子最多的路线；连吃时逐格点亮点，底线升王。支持基础电脑、同屏双人和悔棋，详细规则见棋盘下方。' },
  jungle: { label: 'ARCADE 20', title: '斗兽棋', help: '大兽吃小兽，鼠吃象、狮虎跳河，陷阱削弱敌兽，进入敌方兽穴获胜。点动物再点亮起的位置；支持基础电脑、同屏双人和悔棋。' },
  minesweeper: { label: 'ARCADE 11', title: '扫雷', help: '点格子探索，数字表示周围八格的雷数。首次点击及相邻八格安全；手机用「插旗」切换标记，电脑也可右键。旗数等于数字时，点数字快开周围；标错会踩雷。揭开所有安全格即获胜，三档难度可切换。' },
  doudizhu: { label: 'ARCADE 12', title: '斗地主', help: '单人对两名基础电脑。叫分争当地主，地主拿三张底牌，农民合作；一方先出完即获胜。点手牌选择，再点「出牌」；「提示」选择可出的牌，「不要」跳过跟牌。支持常见组合、炸弹和王炸。' },
  junqi: { label: 'ARCADE 13', title: '军棋 · 翻棋版', help: '轮流翻开棋子，认领阵营后调兵夺旗。大军衔吃小军衔，同军衔同归于尽；炸弹双方消失，工兵可排地雷。行营保护棋子，铁路上可远行，工兵可以转弯。支持人机与同屏双人，点棋子查看可走位置。' },
  xiangqi: { label: 'ARCADE 14', title: '象棋', help: '默认执红先行，与基础电脑对弈；也可以切换同屏双人。点棋子，再点高亮位置落子。马不能蹩腿、象不能塞眼或过河、炮吃子要隔一子；不能走到自己的将帅被将军的位置。支持悔棋，将死或困毙获胜。' },
  pop2: { label: 'ARCADE 01', title: '泡噗 2', help: '拖动屏幕驾驶飞船，接住飘来的彩球。三个同色相连就会消除，挂在上面的也一起掉；飞船可以直接穿过星球，但彩球碰到星球就失败。' },
  pop3: { label: 'ARCADE 02', title: '泡噗 3', help: '拖动飞船接住落下的音符，三个同色相连消除。漏掉的音符会让底部的怪鼠上升，消除能把它压回去；跟着光圈点「打拍」累积连击倍率。' },
  surge: { label: 'ARCADE 03', title: '山山兔队长大作战：泡姆狂潮', help: '点传送带上的拼块，再点场地格子放下（也可以直接拖过去）。三个同色相连会变成泡姆沿所在行向右发射，击退敌人。' },
  blast: { label: 'ARCADE 04', title: '方块爆破', help: '把托盘里的拼块拖进 10×10 棋盘。整行或整列填满就会消除，一次消多行还有额外奖励；连续几手都能消除，分数倍率会一路涨。三个拼块都用完会补上新的一批，托盘里一个都放不下时回合结束。' },
  quest: { label: 'ARCADE 06', title: '三消勇者团', help: '交换相邻方块，三个同色相连就会让对应的英雄出手：⚔ 战士砍人、✦ 法师放穿透魔法、⛨ 盾卫举盾并嘲讽、✚ 牧师治疗。连成 4 个技能升级，5 个是大招；连一次 4 连以上还能多走一步。敌人头上会预告下一招，盾卫和牧师倒下了，他们的方块就没用了。点敌人可以换集火目标，一共 50 关，分成 5 章，每章最后（第 10、20、30、40、50 关）是首领。' },
  park: { label: 'ARCADE 07', title: '挪车接客', help: '点一辆车让它沿车顶的箭头开出去：前面没有挡路的车才开得动。开出来的车停进上方五个车位，候车区排在最前面的乘客会上同色的车，坐满就开走。车位停满、前面的乘客又找不到自己的车就输了，先看队伍里谁在前面，再决定挪哪辆。一共 30 关，点「提示」会让一辆不会死局的车闪一下。' },
  pour: { label: 'ARCADE 08', title: '倒水排序', help: '点一个瓶子再点另一个，把它顶上那一段同色的水倒过去：目标瓶要么是空的，要么顶上是同样的颜色，还得有空位。一瓶倒满同一种颜色就会封口收进上方的收集架，全部收集完过关。倒不动时用下面的道具：回退一步、加一个空瓶、打乱重排、提示一步；这些每关次数有限，用得越少星级越高，步数不超过「最少步数」是三星。一共 50 关，越往后颜色越多、空瓶越少；进度会保存在这台设备上。' },
  g2048: { label: 'ARCADE 09', title: '2048', help: '滑动屏幕（或按方向键 / WASD），所有方块一起朝那个方向滑，两个相同数字撞上就合成一个、分数加上新数字。每滑一次，空位里会冒出一个 2 或 4。合出 2048 就算通关，之后还能接着往上合；方块塞满、又没有能合的就结束。每局有 3 次「撤销」（也可以按 Z）；没打完的一局会存在这台设备上，分数在结束或重新开始时提交榜单。右上角「主题」可在糖果、经典、霓虹之间切换，霓虹主题合成时有特效。' },
  suika: { label: 'ARCADE 15', title: '合成大西瓜', help: '按住画面左右拖动瞄准（电脑上鼠标移动、点击落下，或用 ←→ 和空格），松手把水果丢进玻璃缸。两个一样的水果碰在一起会合成大一级的水果，从樱桃一路合到西瓜；两个西瓜碰到一起会一起消失。合成越大分越高，几次合成接连发生还有连击加分。水果堆过红色虚线并停留两秒就结束，所以别让它们堆得太高，也别忘了看右上角的「下一个」。没打完的一局会存在这台设备上。' },
  skychef: { label: 'ARCADE 22', title: '空中大厨', help: '点乘客头上的订单气泡，厨师就会推着餐车走过去把他要的菜递上；点下面厨房里的设备，厨师会先走回厨房再操作。果汁机、甜品柜点一下就装上餐车；咖啡机、烤面包机、汤锅、烤箱点一下开始做（每台两格），做好后再点一下装车，热菜做好后放太久会糊，糊了要再点一下倒掉。餐车只能放 4 份菜，点餐车上的菜可以扔掉。每次点击都会排进待办，最多 5 件，厨师按顺序去做，所以先想好路线。乘客等得越久耐心条越短，耐心用完就不要了；送得快还有小费。所有订单处理完飞机落地，金币达到第一颗星的目标才算过关。一共 5 条航线 30 关，每条航线多一道菜；电脑上可以按 1～6 操作对应的设备。每关开始前可以点「升级厨房」，用赚到的金币加宽餐车、换跑鞋、换座椅、升级设备（做得更快、多一格）和食材（卖得更贵）；没过关的那趟金币也进钱包。钱包和升级只在这一轮有效，「重新开始」会清空；榜单只算过关赚到的金币，花掉不扣。每次起飞耗 10 格燃油，油箱 50 格，每分钟自动回 1 格（关掉游戏也会回），三星过关奖励 5 格，也可以在升级厨房里用 150 金币加 10 格；燃油存在这台设备上，重新开始不会加满。气泡里带绿点的菜餐车上已经有了，厨房设备上的「缺 N」是客人还差几份。进度保存在这台设备上。' },
  tetris: { label: 'ARCADE 21', title: '俄罗斯方块', help: '左右键（或 A / D）移动，↑（或 W / X）顺时针旋转，Z 逆时针旋转，↓ 软降，空格直接落到底，C 或 Shift 把当前方块暂存起来（每块限一次），P 或 Esc 暂停；手机可以直接在场地上操作：左右拖动移动（跟着手指走）、轻点旋转、往下拖住软降、快速下划直接落底、上划暂存；也可以用画面下面的六个按钮，点左边的「暂存」框也能暂存。方块按 7 个一包随机发，旋转遇到墙或方块会按标准规则踢开；落地后还能滑动一会儿才锁定。一次消 1～4 行得分递增，T-Spin、连续消除（连击）、背靠背的四消或 T-Spin 都有额外分，清空整个场地还有大奖励。简单、普通、困难各有自己的速度、升级节奏、预览数量和榜单：困难从第 8 级开始、不显示落点虚影、只预览一块。没打完的一局会存在这台设备上，每档各存一份。' },
  sudoku: { label: 'ARCADE 10', title: '数独', help: '每行、每列、每个 3×3 宫都要填进 1～9，且不能重复。点一格再点下面的数字填入；填错会亮红并扣一次机会，错满 3 次本局失败。打开「笔记」可以在格子里记候选数，填对一个数时同行同列同宫的候选会自动划掉。点「提示」会直接填出一格，但用了提示的局不计入榜单；其余按用时排名。简单、普通、困难各有自己的榜单和各自没做完的题，题目都保证只有唯一解：简单和普通光靠「只剩一个可能」就能推完，困难需要更多技巧。电脑上可以用 1～9、方向键、Backspace、N、Z、H。' },
  soulforge: { label: 'EXTRA · 第三方', title: 'SOULFORGE 灵魂锻炉', help: '第三方像素冒险游戏，嵌入自作者的站点 soulforge.glasden.top，本站不保存它的进度。存档在这台设备的浏览器里，和直接打开原站玩的存档是分开的两份，可以用游戏里的「导入存档」迁移。电脑上用键盘玩，先点一下游戏画面；手机只能横屏玩，可以点游戏里的「全屏并横屏」。' },
  achroma: { label: 'EXTRA · 第三方', title: 'Achroma', help: '第三方像素动作游戏，嵌入自作者的站点 game.unsnow.online，本站不保存它的进度。嵌在这里时不能登录（linux.do 登录页不允许被嵌入），要上传成绩、看自己的记录请点「在原站打开」。电脑上用键盘玩，先点一下游戏画面；手机横屏玩更舒服。' },
  arrows: { label: 'ARCADE 23', title: '箭头消除', help: '点一条箭头，它会像贪吃蛇一样沿箭头方向一路往前走：头前面一直到边上都没有别的线段，就整条滑出去消掉；半路撞上别的线段会弹回原位，扣一次机会。三次机会用完本关失败，原样重试。先找头前面没有东西挡着的箭头，一条条拆开，全部清空就过关。每关都一定有解，零失误三星；点「提示」会让一条现在就能走的箭头闪一下。关卡越往后点阵越大、线段越长越绕，进度保存在这台设备上，榜单记录通过的最高关卡。' },
  sheep: { label: 'ARCADE 34', title: '羊了个羊', help: '桌上的图案牌一层压一层，只有上面没被压住的（亮着的）才能点。点到的牌会进下方的 7 格槽，槽里凑齐三张同样的就消掉；7 格塞满就输。底下两摞是盲牌，只露出最上面一张。三个道具每关各能用一次：「移出」把槽里前三张挪到槽上面一排，之后可以再点回来；「撤回」把上一张放回原处；「洗牌」把桌上剩下的牌重新分配图案。槽满时也可以用移出或撤回接着玩。每关都按一个合法顺序发牌，保证有解；第 1 关是热身，之后图案越来越多、层越来越厚。进度保存在这台设备上，榜单记录通过的最高关卡。' },
  nonogram: { label: 'ARCADE 29', title: '数织', help: '左边和上边的数字，是这一行（列）里连续涂黑的格子有几段、每段多长，按顺序排；段和段之间至少隔一格。照着数字推理，把整张图涂出来。点格子涂黑，再点一次擦掉；切到「打叉」可以把肯定不涂的格子标出来（电脑上右键也是打叉）。按住拖动能一次涂一排。一行的数字对上了会变暗。「撤销」退回上一步，「提示」直接改对或涂上一格，但用了提示的题不计入榜单。简单 5×5、普通 10×10、困难 15×15，题目保证只靠逐行推理就能解出唯一的图；每个难度各存一份没做完的题，榜单按用时排名。' },
  mahjong: { label: 'ARCADE 28', title: '麻将连连看', help: '点两张一样的麻将牌：如果能用一条最多拐两个弯的线把它们连起来（线只能走空位，可以绕到牌阵外面一圈），两张就一起消掉。时间条走完前把牌消光就过关，剩下的时间换成奖励分；3 秒内接着消算连击，加分更多。时间条下面可以切到「移动模式」：每关消掉之后牌会往一个方向挤过去（下、左、上、右轮换），方向标在那一行右边，牌桌那一边也会亮起来。两种玩法的进度和榜单分开记。没有能连的牌时会自动洗牌；每关还有 3 次「提示」和 3 次「洗牌」。进度保存在这台设备上，榜单记录通过的最高关卡。' },
  solitaire: { label: 'ARCADE 30', title: '纸牌接龙', help: '经典的 Klondike 接龙。下面七列牌桌按「红黑交替、点数递减」接起来，可以把一整串明牌一起挪；空列只能放 K。上面右边四个收牌区按花色从 A 收到 K，四叠收齐就赢。左上角是牌堆，点它翻牌（抽一张或抽三张，翻完可以无限次重来）。点一张牌会自动挪到最合适的地方，也可以按住拖到想放的那一列；挪走后露出的暗牌会自动翻开。牌堆和翻牌区都用完、牌桌全是明牌时，剩下的会自动收完。「撤销」退回上一步，「提示」会点亮一步可走的牌；不是每一局都有解，走不动了就换一局。抽一张和抽三张各有一份按用时排名的榜单，没打完的一局会存在这台设备上。' },
  hexsort: { label: 'ARCADE 27', title: '六角排序', help: '下面托盘里有三叠彩色六角片，点一叠再点棋盘上的空格（或者直接拖过去）把它放下。放下后，挨着的几叠如果最上面是同一种颜色，这段颜色就会挪到同一叠上，可能一路连锁下去；某一叠顶上的同色片攒够 10 片就整段消掉。叠顶上的数字是最上面那段同色有几片。三叠都放完会再发三叠。消掉的片数达到本关目标就过关；棋盘被占满就输，原样重试。越往后颜色越多、叠越高，还会有放不了东西的石头格。进度保存在这台设备上，榜单记录通过的最高关卡。' },
  sokoban: { label: 'ARCADE 31', title: '推箱子', help: '把所有木箱推到粉色的目标点上就过关。人只能推、不能拉，一次只能推一个箱子；箱子推进墙角就再也拉不出来了，推之前先想清楚。走路的方法：方向键或 WASD、在画面上朝一个方向滑一下、点下面的四个方向按钮，都是走一步；点地板上的某一格，小人会自己找路走过去；点紧挨着小人的箱子就把它推一格。「撤销」（也可以按 Z）退回一步，「重新开始」把本关摆回原样。每关都标了最少推箱次数，推的次数不超过它就是三星。一共 50 关，箱子从 2 个慢慢加到 4 个，进度保存在这台设备上，榜单记录通过的最高关卡。' },
  screw: { label: 'ARCADE 24', title: '拧螺丝', help: '一块块半透明的彩色板子用螺丝钉在一起，点一颗螺丝把它拧下来：上面被别的板子盖住的拧不动。拧下来的螺丝会自己飞进上面同色的螺丝盒（每盒装 3 颗，同时摆出两盒），没有同色的盒子就先放进中间的暂存孔；新盒子来了，暂存孔里同色的螺丝会自己跳进去。一块板子上的螺丝全拧光，它就掉下去，露出下面的螺丝。暂存孔塞满、又没有能直接进盒的螺丝就输；每关可以用一次「加一个孔」。螺丝全部拧完过关。每关都按一个合法顺序发色，保证有解；越往后板子越多、颜色越多。进度保存在这台设备上，榜单记录通过的最高关卡。' },
  yarn: { label: 'ARCADE 35', title: '毛线三消', help: '一幅用毛线球拼成的像素画，只能从外圈往里拆：上下左右至少有一边空着（或者挨着画边）的毛线球才拿得到，被围在里面的颜色暗一些。点一个拿得到的球，它会飞到上面同色的线轴上（每个线轴绕 3 个，同时摆出三轴）；没有同色线轴就先挂到中间的暂存杆上，新线轴来了，杆上同色的球会自己绕过去。暂存杆挂满、又没有能直接绕上线轴的球就输；每关可以用一次「多一个挂钩」。整幅画拆完就过关。八幅画轮流出现，越往后线轴的顺序越不贴心、暂存杆越短。每关都保证有解，进度保存在这台设备上，榜单记录通过的最高关卡。' },
  sand: { label: 'ARCADE 25', title: '沙画消消', help: '上面是一瓶彩色流沙画，下面三列排着沙桶。点某一列最前面的桶，它就放上中间的传送带（5 格）。传送带上的桶会吸走瓶子最底下那一薄层里和自己同色的沙子，桶上的数字是还能装多少，装满就收走、空出位置。底下的沙子被吸走后，上面的沙子会往下流、往两边滑，露出新的颜色。传送带上凑齐三个同色的桶会合成一个大桶，腾出两格。传送带占满、又没有一个桶吸得到沙子，就输了；每关可以用一次「加一格」。沙子全部吸光过关。越往后颜色越多、层越碎、图案越多，桶的顺序也越乱；每关都先模拟玩过一遍，保证有解。进度保存在这台设备上，榜单记录通过的最高关卡。' },
  runfast: { label: 'ARCADE 26', title: '跑得快', help: '你和两个电脑各拿 16 张牌（去掉大小王、三张 2 只留 ♠2、去掉一张 A），谁先出完谁赢。牌点从小到大是 3 4 5 … K A 2。第一局拿到 ♠3 的人先出，第一手要带上 ♠3；之后由上一局的赢家先出。能出的牌型：单张、对子、连对（两对起）、三带二、顺子（五张起，2 不能进顺子）、飞机（两组以上连续的三张，每组带两张）、炸弹（四张同点，能压任何非炸弹）；最后一手可以三带一、只出三张，飞机也可以少带。有大必压：压得过上家就必须出，不能「不要」。下家报单（只剩一张）时，你出单张只能出手里最大的。点手牌选中，再点「出牌」；「提示」会帮你选一手。一局结束，没出完的人按剩下的张数扣分，一张都没出过的翻倍；每打出一个炸弹，另两家各给 10 分。总分保存在这台设备上，「重新开始」清零。' },
  tiaoqi: { label: 'ARCADE 32', title: '中国跳棋', help: '六角星形的棋盘上，每人 10 颗棋子从自己的角出发，谁先把棋子全部走进正对面的角谁赢。点自己的棋子，能去的孔会亮起黄点，再点一个就走过去。一步可以挪到相邻的空孔；也可以隔着紧挨着的一颗棋子（谁的都行）跳到正对面的空孔，能连着跳就一直跳下去，一次走得很远——但走和跳不能混在一起。防堵角规则：对面的角已经被棋子占满，只要里面有你的棋子也算你赢。顶栏可以换玩法：对一个电脑、对两个电脑（三人局）、或者两个人同屏轮流；「悔棋」退回到你上一次落子之前。对电脑的战绩记在这台设备上。' },
  weiqi: { label: 'ARCADE 33', title: '围棋 9×9', help: '9 路小棋盘的围棋，黑先白后，点交叉点落子。一块棋四周的气（相邻的空点）全被对方堵住就被提掉；不能下到自己没气、又提不掉对方的地方（自杀），也不能下出以前出现过的局面（打劫要先在别处找劫材）。双方连续「停一手」就进入数子：电脑会先把它猜的死子打上叉，点一块棋可以改它的死活，再点「确认数子」；要是还想接着下，点「继续下」。按中国规则数子：棋子加围住的空点，白方贴 7.5 子，多的一方赢。「悔棋」对电脑时退回到你上一步之前。顶栏可以选执黑或执白对电脑、或者两个人同屏轮流，电脑有简单、普通、困难三档（越难想得越久）。对电脑的战绩记在这台设备上。' },
  snake: { label: 'ARCADE 37', title: '贪吃蛇', help: '网格上蛇一直往前爬，滑一下屏幕（或方向键 / WASD）转向，吃到果子就变长，长到这一关要求的长度就过关。撞到边、障碍墙或者自己的身体会少一条命，三条命用完本关重来。第 7 关起出现障碍墙，第 21 关起边缘会穿到另一边。每关的棋盘、障碍和速度都随关卡变化：棋盘从 12×12 长到 20×20，速度从每秒约 6 格加到 12 格。进度保存在这台设备上，榜单记录通过的最高关卡。' },
  breakout: { label: 'ARCADE 38', title: '打砖块', help: '左右滑动（或按 ← → / A D）移动挡板，点一下发球，球在墙之间弹、把砖打掉。砖上的数字是它要打几下，越硬的颜色越深；全部打光就过关。一共 12 关，越往后砖越硬、球越快。掉下来的道具接住能加宽挡板，或者把球分成三个。球掉出画面少一条命，三条命用完本局结束；每过一关多送一条命（最多三条），分数一直累加。榜单按一局的总分排名。' },
  bubble: { label: 'ARCADE 39', title: '泡泡龙', help: '拖动瞄准、松手发射，彩球碰到墙上或别的球就粘住；三个以上同色连在一起会一起爆开，挂在上面的球也会掉下来。打空了才会把顶上压下来一排新的球（打中就不压），压到底就输。右边的球是下一颗，点它可以和手里这颗交换。每关颜色和行数都更多，一共 24 关；开局按一组至少三个发色，保证每个颜色都清得掉。进度保存在这台设备上，榜单记录通过的最高关卡。' },
  duck: { label: 'ARCADE 40', title: '数独鸭', help: '棋盘切成好几块颜色，要放的鸭子数和边长一样多：每一行、每一列、每一种颜色都恰好放一只鸭，而且两只鸭不能挨着，上下左右和斜对角都不行。点一下格子打 ✕（标记这里肯定没有鸭），再点一下放鸭，第三下清空；长按一格直接放鸭或拿走（手机上会轻震一下，电脑上右键也行）；按住拖动能一路打 ✕，从 ✕ 上开始拖就是一路擦掉。下面四个按钮：撤销、清空、提示（先纠正放错的地方，否则推出下一步并说明理由，用了提示的题不计入榜单）、自动✕（打开时，已经放下的鸭看得到的格子自动点上小点）。左上角是色弱模式，每种颜色多一个形状符号；右上角的小喇叭可以静音；点标题换难度。简单 6×6、普通 8×8、困难 10×10，题目随机生成，保证只有一个答案、不用猜就能推出来；每个难度各存一份没做完的题，榜单按用时排名。' },
  wallshot: { label: 'ARCADE 41', title: '隔墙狙击', help: '两个木头人轮流：一个躲在墙后，一个隔着墙打。每回合先给躲的人 5 秒藏好，然后狙击的人有 12 秒、3 发子弹。子弹能打穿墙，没打中也会在墙上留个洞，透过洞（和窗口）就能看见后面的人，所以墙上的洞越打越多、越来越难躲。打中身体扣 30 血、打中手脚扣 10 血，打中就立刻换边；爆头直接获胜；三枪都没中或者时间到也换边。躲的人能看到一道红光，知道准星在哪一列，但不知道是瞄头还是瞄脚：站着跑得快但目标大，蹲下能躲过站姿的爆头线，趴下最安全但爬得慢，换姿势有一点冷却。狙击的人：躲藏阶段整面墙都看得见，开枪阶段只剩瞄准镜里一小块；手机上按住左下的区域（或者墙上）拖动移动准星，点「开火」，电脑上鼠标瞄准、点一下开火。钢板打不穿，竹篱笆和旧仓库本来就有小洞和窗户。20 回合打完还没分出胜负就比剩下的血。可以对电脑（三档难度，顶栏切换），也可以在「联机对战」里开房间和朋友打，命中由服务器判定。' },
  petcat: { label: 'ARCADE 42', title: '猫撫でシミュレーター', help: '一只猫趴在亚麻垫上晒太阳，指针（或手指）在它背上来回划就是摸它：毛会被压出痕迹，手会跟着走，摸到尾巴会甩一下。底下一排是 13 种毛色，点一个就换一只——银虎斑是拿橘虎斑的贴图现场算出来的，没有单独的画。右边「调整体格」可以改猫的大小和身宽；喇叭打开是咕噜声；月亮按钮切浅色/深色；最右边是全屏，手机上会横过来。键盘：空格摸背，T 摸尾巴，Esc 退出全屏。' },
  klotski: { label: 'ARCADE 36', title: '华容道', help: '4×5 的棋盘上挤着曹操、四位将军和四个小卒，每次只能把一块棋滑进相邻的空格（按住棋块拖动，横竖都能走，斜着不行）。把 2×2 的曹操挪到棋盘最下方正中的出口就过关，一共 39 关，按最少步数从少到多排。每拖动一次算一步，松手才计数；步数不超过盘面上标的最少步数就是三星，多三成以内两星。卡住了点「撤销」退回上一步，或者重新开始。进程保存在这台设备上，榜单记录通过的最高关卡。' },
  goose: { label: 'ARCADE 05', title: '抓大鹅', help: '点碗里的物品把它放进下方 7 格暂存栏，凑齐 3 个同样的就会消除。经典模式清空整碗即通关；无尽模式限时 60 秒，每消一组加 2 秒，碗里快空了会自动补货。暂存栏塞满 7 个就失败；够不着底下的东西时点「晃一下」。' }
};
// 抓大鹅, 方块爆破, 三消勇者团, 挪车接客, 倒水排序, 2048 and 数独 are solo games: no seats, no snapshots, no co-op toggle.
const CLASSIC_GAMES = {
  // options：本地开局时额外传给游戏的参数（跟着账号走的设置）
  minesweeper: { load: () => import('./minesweeper.js'), mount: 'mountMinesweeper', options: () => ({ noGuess: getPref('mineNoGuess'), onNoGuess: (on) => setPref('mineNoGuess', on) }) },
  doudizhu: { load: () => import('./doudizhu.js'), mount: 'mountDoudizhu' },
  junqi: { load: () => import('./junqi.js'), mount: 'mountJunqi' },
  xiangqi: { load: () => import('./xiangqi.js'), mount: 'mountXiangqi' },
  gomoku: { load: () => import('./board-games.js'), mount: 'mountGomoku' },
  aeroplane: { load: () => import('./aeroplane.js'), mount: 'mountAeroplane' },
  reversi: { load: () => import('./board-games.js'), mount: 'mountReversi' },
  draughts: { load: () => import('./board-games.js'), mount: 'mountDraughts' },
  jungle: { load: () => import('./board-games.js'), mount: 'mountJungle' }
};
// ARCADE 23 起的新游戏：每款一个模块，mount(wrap, { onHud, onResult, onButtons, onBoard }) 返回 { restart, destroy, board?, …按钮动作 }。
// buttons 是顶栏里「重新开始」之外的按钮（动作名 → 文字），点了就调模块上的同名方法，模块可以用 onButtons 改文字或藏起来（null）。
// canvas：画布游戏放进 .canvas-wrap，否则放进 .classic-wrap；board：有全球榜单（榜单 id 由模块的 board 给出，默认是游戏 id）。
const KIT_GAMES = {
  arrows: { load: () => import('./arrows.js'), mount: 'mountArrows', canvas: true, board: true, buttons: { hint: '提示' } },
  sheep: { load: () => import('./sheep.js'), mount: 'mountSheep', canvas: true, board: true, buttons: { hint: '提示' } },
  nonogram: { load: () => import('./nonogram.js'), mount: 'mountNonogram', canvas: true, board: true, buttons: { level: '换难度', hint: '提示' } },
  mahjong: { load: () => import('./mahjong.js'), mount: 'mountMahjong', canvas: true, board: true, buttons: { hint: '提示', shuffle: '洗牌' } },
  solitaire: { load: () => import('./solitaire.js'), mount: 'mountSolitaire', canvas: true, board: true, buttons: { mode: '换玩法' } },
  hexsort: { load: () => import('./hexsort.js'), mount: 'mountHexsort', canvas: true, board: true },
  sokoban: { load: () => import('./sokoban.js'), mount: 'mountSokoban', canvas: true, board: true, buttons: { undo: '撤销' } },
  screw: { load: () => import('./screw.js'), mount: 'mountScrew', canvas: true, board: true, buttons: { hint: '提示' } },
  yarn: { load: () => import('./yarn.js'), mount: 'mountYarn', canvas: true, board: true, buttons: { hint: '提示' } },
  sand: { load: () => import('./sand.js'), mount: 'mountSand', canvas: true, board: true, buttons: { slot: '加一格' } },
  runfast: { load: () => import('./runfast.js'), mount: 'mountRunfast', canvas: true, seat: '人机' },
  tiaoqi: { load: () => import('./tiaoqi.js'), mount: 'mountTiaoqi', canvas: true, seat: '对弈', buttons: { mode: '换玩法', undo: '悔棋' } },
  weiqi: { load: () => import('./weiqi.js'), mount: 'mountWeiqi', canvas: true, seat: '对弈', buttons: { mode: '换玩法', level: '电脑难度' } },
  klotski: { load: () => import('./klotski.js'), mount: 'mountKlotski', canvas: true, board: true, buttons: { undo: '撤销' } },
  snake: { load: () => import('./snake.js'), mount: 'mountSnake', canvas: true, board: true },
  breakout: { load: () => import('./breakout.js'), mount: 'mountBreakout', canvas: true, board: true },
  bubble: { load: () => import('./bubble.js'), mount: 'mountBubble', canvas: true, board: true },
  duck: { load: () => import('./duck.js'), mount: 'mountDuck', canvas: true, board: true, buttons: { level: '换难度' } },
  // 联机（ONLINE_GAMES 里有）的 kit 游戏：顶栏多一个「本地 / 联机对战」切换，联机时同一个 mount 收 online 参数。
  wallshot: { load: () => import('./wallshot.js'), mount: 'mountWallshot', canvas: true, seat: '对电脑', buttons: { level: '电脑：普通' } },
  // 摸猫模拟器：整站是原作者的成品，这里用 Shadow DOM 装进舞台（详情见 petcat/petcat.js），所以不需要 canvas-wrap。
  petcat: { load: () => import('./petcat/petcat.js'), mount: 'mountPetcat', canvas: false }
};
const SOLO_ONLY = ['blast', 'goose', 'quest', 'park', 'pour', 'g2048', 'suika', 'tetris', 'skychef', 'sudoku', ...Object.keys(CLASSIC_GAMES), ...Object.keys(EMBED_GAMES), ...Object.keys(KIT_GAMES)];
const PLAYER_HEX = ['#58d4de', '#ff9d5c'];
const DRAG_GAIN = 1.25;
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

let mode = 'pop2';
// The 泡噗2 skin is a per-device view choice, so it never reaches game-core or
// the network: each side of a co-op round may watch a different theme.
let theme = DEFAULT_THEME;
let state = null;
let frameId = 0;
let lastFrame = 0;
let lastSnapshot = 0;
let activePlayer = 0;
let soloPlayers = 1;
let axeMode = false;
let hover = null;
// 方块爆破's drag is pure view state: game-core only ever sees the committed
// placement, never where the finger was.
let blastDrag = null;
let blastBest = 0;
// The best score as it stood when this round began, so the end card can tell a
// new record from an old one; and the on-canvas score, which rolls up to the real one.
let blastPrevBest = 0;
let blastShown = 0;
let blastShownAt = 0;
// 抓大鹅 runs its own 3D view (goose.js, loaded on first use) with its own loop;
// app.js only builds the frame around it and tears it down on the way out.
let goose = null;
let gooseToken = 0;
let gooseMode = 'classic';
// 三消勇者团 is plain DOM (quest.js, loaded on first use); app.js only frames it.
let quest = null;
let questToken = 0;
// 挪车接客 is one canvas (park.js, loaded on first use); app.js only frames it.
let park = null;
let parkToken = 0;
// 倒水排序 is one canvas (pour.js, loaded on first use); app.js only frames it.
let pour = null;
let pourToken = 0;
// 2048, 合成大西瓜, 俄罗斯方块 and 数独 are one canvas each (g2048.js / suika.js / tetris.js / sudoku.js, loaded on first use); app.js only frames them.
let g2048 = null;
let g2048Token = 0;
let suika = null;
let suikaToken = 0;
let tetris = null;
let tetrisToken = 0;
let tetrisLevel = 'normal';
// 空中大厨 is one canvas too (skychef.js); app.js only frames it.
let skychef = null;
let skychefToken = 0;
let sudoku = null;
let sudokuToken = 0;
let sudokuLevel = 'normal';
let classic = null;
let classicToken = 0;
let kit = null;
let kitToken = 0;
// 邀请链接（?game=…&room=…）带来的待加入房间；对应游戏的舞台建好时取走。
let pendingInvite = null;
const takeInvite = (game) => { const invite = pendingInvite?.game === game ? pendingInvite.code : null; if (invite) pendingInvite = null; return invite; };
const clearModeTabs = () => $$('.mode-tabs').forEach((node) => node.remove());
const sessionStore = () => { try { return window.sessionStorage; } catch { return null; } };
// 泡噗3 无尽模式: the choice is remembered, and so is the best single-player score.
let pop3Endless = false;
let pop3Best = 0;
let pop3PrevBest = 0;
// 全球榜单：这一局结算后显示在结算卡片上的一行字（提交中 / 名次 / 连不上），每局开始时清空。
let lbStatus = '';
let controlsKey = '';
let hudText = '';
let lastMove = null;
let lastMoveAt = 0;
let pendingMove = null;
let moveTimer = 0;
let buzzedAt = 0;
let endedAt = 0;
const pointers = new Map();
const keys = new Set();
const keyMoving = [false, false];
let lan = { role: 'solo', token: null, code: null, base: '', source: null, events: null };
let rtc = { peer: null, channel: null };
// 在线房间（服务端的 coop 中继房间，server/coop-room.js）：和局域网版是同一套「房主出快照、客人发操作」，只是传输换成了这个 Session。
let onlineSession = null;

// ---- 全屏（所有游戏共用）----
// 舞台铺满视口（body.game-full，样式在 style.css 末尾），按钮栏挪到底部、「退出全屏」在最左边；
// 浏览器支持网页全屏（安卓、桌面）就顺便请求，把地址栏也藏掉，iPhone 不支持就只铺满视口。
// 进入时往历史里记一步：iPhone 的返回手势、安卓的返回键先退出全屏，而不是离开页面。
const FULL_ICON = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4"/></svg>';
let fullUnwinding = false, afterFullUnwind = null;
const isFull = () => document.body.classList.contains('game-full');
const fullObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(() => fitFull()) : null;
// 平时按钮栏挤，全屏按钮只放一个图标；全屏后写明「退出全屏」。
function fullButton(node, on) {
  node.innerHTML = on ? '退出全屏' : FULL_ICON;
  node.setAttribute('aria-label', on ? '退出全屏' : '全屏');
  node.title = on ? '退出全屏' : '全屏';
}
function addFullButton(stage) {
  const actions = stage.querySelector('.stage-actions');
  if (!actions) return;
  const node = document.createElement('button');
  node.type = 'button';
  node.className = 'full-button';
  node.dataset.gameFull = '';
  fullButton(node, isFull());
  node.addEventListener('click', () => setGameFull(!isFull()));
  // 全屏里切横竖屏（只在触屏设备上给；桌面转 90° 没有意义）
  const turn = document.createElement('button');
  turn.type = 'button';
  turn.className = 'turn-button';
  turn.dataset.gameTurn = '';
  turn.hidden = !TOUCH;
  turn.addEventListener('click', () => setTurn(turnedLand() ? 'portrait' : 'landscape'));
  actions.append(node, turn);
  turnButton();
  watchFull();
}

// ---- 全屏的横竖屏 ----
// 默认跟着手机的方向（auto）；「转横屏 / 转竖屏」把方向定成另一种，退出全屏回到 auto。
// 浏览器能锁屏幕方向（安卓 Chrome 全屏时）就真锁；锁不了（iPhone Safari 等）就把舞台用 CSS 转 90°（body.full-rot），
// 舞台里的点击坐标由 screen-frame.js 转回来。body.full-land / full-compact 告诉样式按横屏 / 手机尺寸排。
const TOUCH = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
let fullTurn = 'auto', canLock = typeof screen.orientation?.lock === 'function', turnKey = '';
const viewLand = () => window.innerWidth > window.innerHeight;
const turnedLand = () => (fullTurn === 'auto' ? viewLand() : fullTurn === 'landscape');
function turnButton() {
  const node = $('[data-game-turn]');
  if (node) node.textContent = turnedLand() ? '转竖屏' : '转横屏';
}
function setTurn(next) {
  fullTurn = next;
  if (canLock && document.fullscreenElement) {
    const done = next === 'auto' ? Promise.resolve(screen.orientation.unlock?.()) : screen.orientation.lock(next);
    // 锁不了（桌面、不支持的浏览器）就退回模拟
    Promise.resolve(done).catch(() => { canLock = false; applyTurn(); });
  }
  applyTurn();
}
function applyTurn() {
  const body = document.body, full = isFull(), land = full && turnedLand();
  // 真锁方向时视口自己会转过来；模拟时视口方向和要的方向不一样就转 90°
  const rot = full && !(canLock && document.fullscreenElement) && land !== viewLand();
  const compact = full && Math.min(window.innerWidth, window.innerHeight) <= 600;
  const key = `${full}${land}${rot}${compact}${window.innerWidth}x${window.innerHeight}`;
  turnButton();
  if (key === turnKey) return;
  turnKey = key;
  body.classList.toggle('full-land', land);
  body.classList.toggle('full-compact', compact);
  body.classList.toggle('full-rot', rot);
  body.style.setProperty('--vw', `${window.innerWidth}px`);
  body.style.setProperty('--vh', `${window.innerHeight}px`);
  fitFull();
  window.dispatchEvent(new Event('resize'));   // 画布游戏、泡噗按新的方向重新量一次
}
// 游戏区能用多大：舞台减去按钮栏、操作按钮这些，写成 --fw / --fh，各游戏按自己的宽高比取用。
// 竖屏按钮在下面（减高度），手机横屏按钮在右边一列（减宽度）。
function fitFull() {
  const stage = $('#game-stage');
  if (!isFull()) { stage.style.removeProperty('--fw'); stage.style.removeProperty('--fh'); return; }
  const css = getComputedStyle(stage), row = css.flexDirection === 'row';
  const gap = parseFloat(row ? css.columnGap : css.rowGap) || 0;
  const others = [...stage.children].filter((node) => !node.matches('.canvas-wrap, .classic-wrap, .embed-wrap') && getComputedStyle(node).display !== 'none');
  const used = others.reduce((sum, node) => { const box = frameRect(node); return sum + (row ? box.width : box.height) + gap; }, 0);
  const width = stage.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) - (row ? used : 0);
  const height = stage.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom) - (row ? 0 : used);
  stage.style.setProperty('--fw', `${Math.floor(width)}px`);
  stage.style.setProperty('--fh', `${Math.floor(Math.max(160, height))}px`);
  fitClassicBoard(Math.floor(width), Math.floor(Math.max(160, height)));
}
// 棋牌类（网页元素搭的棋盘）：全屏时先按原样量出棋盘，把这个尺寸定住，再用 zoom 放到能放的最大
// （zoom 会重新排版，字和棋子都清楚，点击也不用换算）。竖屏时棋盘上下的工具、状态照旧；
// 横屏时棋盘在左边占满高度，其余的排在右边一列（style.css 全屏段的 .full-sized）。斗地主没有棋盘，不动。
const CLASSIC_BOARDS = '.strategy-board, .aero-board, .mine-board, .junqi-board, .xiangqi-board';
let fittedBoard = null;
const classicWatch = typeof MutationObserver === 'function' ? new MutationObserver(() => {
  // 棋盘元素换了（载入完成、联机进入对局）才重算，平时落子只改格子不用管
  if ($('#game-stage > .classic-wrap')?.querySelector(`.classic-game > :is(${CLASSIC_BOARDS})`) !== fittedBoard) requestAnimationFrame(() => fitFull());
}) : null;
function fitClassicBoard(fw, fh) {
  const wrap = $('#game-stage > .classic-wrap');
  classicWatch?.disconnect();
  fittedBoard = null;
  if (!wrap) return;
  wrap.classList.remove('full-sized');
  if (!isFull()) return;
  classicWatch?.observe(wrap, { childList: true, subtree: true });
  const board = wrap.querySelector(`.classic-game > :is(${CLASSIC_BOARDS})`);
  const box = board && frameRect(board);
  if (!box?.width || !box.height) return;
  fittedBoard = board;
  let roomW = fw, roomH = fh;
  if (fw > fh) roomW = fw - Math.min(300, Math.max(180, fw * 0.32)) - 14;   // 右边留一列给工具和状态
  else roomH = fh - (frameRect(board.parentElement).height - box.height);
  const zoom = Math.max(0.5, Math.min(3, roomW / box.width, roomH / box.height));
  wrap.style.setProperty('--bw', `${box.width}px`);
  wrap.style.setProperty('--bh', `${box.height}px`);
  wrap.style.setProperty('--bz', String(Math.floor(zoom * 1000) / 1000));
  wrap.classList.add('full-sized');
}
// 按钮栏换行、操作按钮重画都会改变剩下的高度，盯着它们重算。
function watchFull() {
  if (!fullObserver) return;
  fullObserver.disconnect();
  if (!isFull()) return;
  const stage = $('#game-stage');
  fullObserver.observe(stage);
  for (const node of stage.children) if (!node.matches('.canvas-wrap, .classic-wrap, .embed-wrap')) fullObserver.observe(node);
}
function setGameFull(on) {
  if (isFull() === on) return;
  document.body.classList.toggle('game-full', on);
  const button = $('[data-game-full]');
  if (button) fullButton(button, on);
  fullTurn = 'auto';
  if (on) {
    history.pushState({ gameFull: true }, '');
    try { Promise.resolve(document.documentElement.requestFullscreen?.()).catch(() => {}); } catch { /* 不支持就只铺满视口 */ }
  } else {
    try { if (canLock && document.fullscreenElement) screen.orientation.unlock?.(); } catch { /* 没锁过 */ }
    if (history.state?.gameFull) { fullUnwinding = true; history.back(); }   // 用按钮退出：把进入时记的那一步撤掉
    try { if (document.fullscreenElement) Promise.resolve(document.exitFullscreen()).catch(() => {}); } catch { /* 同上 */ }
  }
  applyTurn();
  fitFull();
  watchFull();
  window.dispatchEvent(new Event('resize'));   // 按容器宽度定画布分辨率的游戏（泡噗、抓大鹅……）重新量一次
}
window.addEventListener('popstate', () => {
  if (fullUnwinding) { fullUnwinding = false; afterFullUnwind?.(); afterFullUnwind = null; return; }
  setGameFull(false);   // 返回手势 / 返回键
});
// 用 Esc / 返回键退出了浏览器全屏：铺满也一起退掉
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) setGameFull(false); });

function showScreen(id) {
  if (id !== 'game') setGameFull(false);
  if (id !== 'game') { stopGoose(); stopQuest(); stopPark(); stopPour(); stopG2048(); stopSuika(); stopTetris(); stopSkychef(); stopSudoku(); stopClassic(); stopKit(); clearModeTabs(); }
  $$('.screen').forEach((screen) => screen.classList.toggle('active', screen.id === id));
  document.body.classList.toggle('playing', id === 'game');
  // 离开游戏时把 body 上的模式标记清掉，否则首页的 [data-mode] 选择器会同时命中 body 和卡片。
  if (id !== 'game') delete document.body.dataset.mode;
  // The home page may have been scrolled to reach a card; the board must start in view.
  window.scrollTo(0, 0);
  const route = () => {
    if (id === 'home') history.replaceState(null, '', '#home');
    else if (id === 'game') history.replaceState(null, '', `#game/${mode}`);
  };
  if (fullUnwinding) afterFullUnwind = route; else route();
  if (id === 'home') { showRecent(); showOpsHome(); }
  syncActivity();
}
// 游玩记录：在游戏界面里就按当前榜单 id 计时，离开就停。模式切换（泡噗3、抓大鹅）后也要调一次。
function syncActivity() { trackActivity(document.body.classList.contains('playing') ? boardId() : null); }
function setHint(message = '', error = false) {
  const node = $('#link-hint');
  node.textContent = message;
  node.style.color = error ? '#bc5d6d' : '#318d6a';
}
function setLinkState(connected) {
  const node = $('#link-state');
  node.classList.toggle('online', connected);
  node.querySelector('span').textContent = connected ? `${lan.role === 'host' ? '房主' : '玩家 2'} · 已连接` : '单机模式';
}
function modeForState(next) {
  if (!next?.mode || !MODES.includes(next.mode)) return mode;
  return next.mode;
}
function cloneState(value) { return JSON.parse(JSON.stringify(value)); }

function openLink() { $('#link').classList.add('active'); }
function closeLink() { $('#link').classList.remove('active'); }
function serverBase() {
  const input = $('#lan-server-url');
  const query = new URLSearchParams(location.search).get('lan');
  const value = (input?.value || query || localStorage.getItem('pao-lan-server') || location.origin).trim();
  const base = value || location.origin;
  if (input && !input.value) input.value = base;
  localStorage.setItem('pao-lan-server', base);
  return base.replace(/\/$/, '');
}
async function postJson(path, body) {
  const response = await fetch(`${lan.base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `请求失败 (${response.status})`);
  return data;
}
function closeEvents() {
  if (lan.events) lan.events.close();
  lan.events = null;
}
function sendNetwork(message) {
  onlineSession?.sendNet(message);
  if (rtc.channel?.readyState === 'open') rtc.channel.send(JSON.stringify(message));
  if (lan.token && lan.base) postJson('/api/message', { token: lan.token, message }).catch(() => setHint('局域网服务连接已断开，请检查地址。', true));
}
function installMessageHandler(message) {
  if (!message || typeof message !== 'object') return;
  if (message.type === 'action' && lan.role === 'host' && state) {
    act(state, 1, message.action);
    broadcastSnapshot(message.action?.type !== 'move');
  } else if (message.type === 'snapshot' && lan.role === 'guest' && message.state) {
    const changed = modeForState(message.state) !== mode || !$('#main-canvas');
    state = message.state;
    mode = modeForState(state);
    activePlayer = 1;
    // Keep steering where the guest last pointed until the host has caught up with it.
    if (lastMove && performance.now() - lastMoveAt < 400) act(state, 1, lastMove);
    if (changed) { buildStage(); syncActivity(); }
    if (!$('#game').classList.contains('active')) showScreen('game');
    renderGame();
  } else if (message.type === 'hello' && lan.role === 'host' && state) {
    sendNetwork({ type: 'snapshot', state: cloneState(state) });
  } else if (message.type === 'closed') {
    setHint('房主已结束房间。', true);
    disconnect();
  }
}
function setupEvents() {
  closeEvents();
  if (!lan.token || !lan.base || !('EventSource' in window)) return;
  lan.events = new EventSource(`${lan.base}/api/events?token=${encodeURIComponent(lan.token)}`);
  lan.events.onmessage = (event) => { try { installMessageHandler(JSON.parse(event.data)); } catch { /* ignore malformed packets */ } };
  lan.events.onerror = () => setHint('正在等待局域网连接……', true);
}
function broadcastSnapshot(force = false) {
  if (lan.role !== 'host' || !state) return;
  const now = performance.now();
  if (!force && now - lastSnapshot < 90) return;
  lastSnapshot = now;
  sendNetwork({ type: 'snapshot', state: cloneState(state) });
}
async function createRoom() {
  try {
    lan.base = serverBase();
    const room = await postJson('/api/rooms', {});
    lan = { ...lan, ...room, source: 'lan' };
    setupEvents(); setLinkState(true); setHint(`房间 ${room.code} 已创建。把房间码发给朋友，再选择一个游戏。`);
  } catch (error) { setHint(`创建失败：${error.message}`, true); }
}
async function joinRoom() {
  try {
    const code = $('#room-code').value.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) throw new Error('请输入 6 位房间码');
    lan.base = serverBase();
    const room = await postJson('/api/join', { code });
    lan = { ...lan, ...room, source: 'lan' };
    setupEvents(); setLinkState(true); setHint(`已加入房间 ${room.code}，等待房主开始游戏。`);
    sendNetwork({ type: 'hello' });
  } catch (error) { setHint(`加入失败：${error.message}`, true); }
}
// ---- 在线房间 ----
const coopServer = () => resolveServerUrl({ search: location.search, stored: (() => { try { return localStorage.getItem('pao-net-server'); } catch { return null; } })(), hostname: location.hostname });
function setOnlineInfo(text, error = false) {
  const node = $('#online-info');
  node.textContent = text;
  node.style.color = error ? '#bc5d6d' : '';
}
// 只有泡噗、山山兔这几个走在线房间；别的游戏的角标归它们自己的联机外壳管
const renderCoopLatency = () => { if (MODES.includes(mode)) showLatency($('#game-stage'), onlineSession?.latency ?? null); };
function coopPeerHint(session) {
  const peer = session.seats[1 - session.seat] ?? 'empty';
  if (lan.role === 'host') return peer === 'online' ? '玩家 2 已加入。' : peer === 'offline' ? '玩家 2 掉线了，等待重连……' : '等待玩家 2 加入……';
  return peer === 'online' ? '房主在线。' : peer === 'offline' ? '房主掉线了，等待重连……' : '房主已离开。';
}
async function coopConnect(role, run, busyText) {
  if (lan.role !== 'solo') return setOnlineInfo('已经在一个房间里了，请先断开连接。', true);
  setOnlineInfo(busyText);
  let session = null;
  try {
    session = new Session({ url: coopServer(), game: 'coop' });
    await run(session);
  } catch (error) { return setOnlineInfo(friendlyError(error), true); }
  onlineSession = session;
  lan = { ...lan, role, source: 'online', code: session.code, token: null, base: '' };
  session.on('net', (message) => { try { installMessageHandler(message); } catch { /* 对方发来的包不可信，出错就当没收到 */ } });
  // 房间码在服务端回第一条 state 时才知道；之后每次座位变化（有人加入 / 掉线 / 离开）都会再来一条
  session.on('state', () => {
    if (onlineSession !== session || session.seat === null || !session.code) return;
    const text = `房间 ${session.code} · ${coopPeerHint(session)}`;
    setLinkState(true); setHint(text);
    if (role === 'host') { $('#online-code').value = session.code; $('#online-copy').hidden = false; setOnlineInfo(`${text} 把房间码发给朋友，再选择一个游戏。`); }
  });
  session.on('latency', renderCoopLatency);
  renderCoopLatency();
  session.on('status', (status) => {
    if (onlineSession !== session) return;
    if (status === 'reconnecting') { setLinkState(false); setHint('连接中断，正在重连……', true); }
    else if (status === 'live') { setLinkState(true); if (role === 'host') broadcastSnapshot(true); else sendNetwork({ type: 'hello' }); }   // 重连后重新对一次棋盘
    else if (status === 'closed') disconnect().then(() => setHint(session.closeReason === 'lost' ? '连接中断太久，房间已经断开。' : '房间已关闭。', true));
  });
  setLinkState(true);
  if (role === 'host') setHint('房间创建中……');
  else {
    setOnlineInfo(`已加入房间 ${normalizeCode($('#online-code').value)}，等待房主开始游戏。`);
    sendNetwork({ type: 'hello' });
  }
}
const createOnlineRoom = () => coopConnect('host', (s) => s.create(), '正在创建房间……');
function joinOnlineRoom(code = $('#online-code').value) {
  const normalized = normalizeCode(code);
  if (!isCode(normalized)) return setOnlineInfo('房间码是 6 位数字。', true);
  $('#online-code').value = normalized;
  return coopConnect('guest', (s) => s.join(normalized), '正在加入房间……');
}
async function leaveOnline() {
  const session = onlineSession;
  onlineSession = null;
  $('#online-copy').hidden = true;
  await session?.leave().catch(() => {});
}
async function disconnect() {
  closeEvents();
  const wasOnline = Boolean(onlineSession);
  await leaveOnline();
  if (wasOnline) setOnlineInfo('已断开连接。');
  if (lan.token && lan.base) await postJson('/api/leave', { token: lan.token }).catch(() => {});
  if (rtc.peer) rtc.peer.close();
  rtc = { peer: null, channel: null };
  lan = { role: 'solo', token: null, code: null, base: '', source: null, events: null };
  setLinkState(false); setHint('已断开连接。');
}
function waitForIce(peer) {
  if (peer.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => { if (peer.iceGatheringState === 'complete') { peer.removeEventListener('icegatheringstatechange', done); resolve(); } };
    peer.addEventListener('icegatheringstatechange', done);
    setTimeout(resolve, 3500);
  });
}
function rtcPacket(description) { return JSON.stringify({ type: description.type, sdp: description.sdp }); }
function setupRtcPeer(peer, channel) {
  rtc.peer = peer;
  const useChannel = (next) => {
    rtc.channel = next;
    next.onopen = () => { setLinkState(true); setHint('WebRTC 已连接，可以开始游戏。'); if (lan.role === 'host' && state) broadcastSnapshot(true); else next.send(JSON.stringify({ type: 'hello' })); };
    next.onclose = () => { setLinkState(false); setHint('WebRTC 连接已关闭。', true); };
    next.onmessage = (event) => { try { installMessageHandler(JSON.parse(event.data)); } catch { /* ignore */ } };
  };
  if (channel) useChannel(channel);
  peer.ondatachannel = (event) => useChannel(event.channel);
  peer.onconnectionstatechange = () => { if (['failed', 'disconnected', 'closed'].includes(peer.connectionState)) setHint('WebRTC 连接失败，请改用局域网房间码。', true); };
}
async function makeOffer() {
  if (!('RTCPeerConnection' in window)) return setHint('当前浏览器不支持 WebRTC。', true);
  try {
    lan = { ...lan, role: 'host', source: 'webrtc' };
    const peer = new RTCPeerConnection(); const channel = peer.createDataChannel('pao-arcade'); setupRtcPeer(peer, channel);
    await peer.setLocalDescription(await peer.createOffer()); await waitForIce(peer);
    $('#offer-code').value = rtcPacket(peer.localDescription); setHint('复制 offer 给伙伴。');
  } catch (error) { setHint(`生成 offer 失败：${error.message}`, true); }
}
async function makeAnswer() {
  if (!('RTCPeerConnection' in window)) return setHint('当前浏览器不支持 WebRTC。', true);
  try {
    const offer = JSON.parse($('#remote-offer').value); const peer = new RTCPeerConnection(); lan = { ...lan, role: 'guest', source: 'webrtc' }; setupRtcPeer(peer);
    await peer.setRemoteDescription(offer); await peer.setLocalDescription(await peer.createAnswer()); await waitForIce(peer);
    $('#answer-code').value = rtcPacket(peer.localDescription); setHint('复制 answer 回房主。');
  } catch (error) { setHint(`生成 answer 失败：${error.message}`, true); }
}
async function finishAnswer() {
  try { if (!rtc.peer) throw new Error('请先生成 offer'); await rtc.peer.setRemoteDescription(JSON.parse($('#remote-answer').value)); setHint('已提交 answer，等待连接。'); }
  catch (error) { setHint(`完成连接失败：${error.message}`, true); }
}

// 方块爆破 is a solo puzzle, so it always gets one seat whatever the co-op toggle says.
const newGame = () => {
  const players = mode === 'blast' ? 1 : lan.role === 'solo' ? soloPlayers : 2;
  // Alone on an upright phone, 泡噗3 widens its well to use the screen's width.
  return createGame(mode, (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0, { players, endless: mode === 'pop3' && pop3Endless && lan.role === 'solo', cols: players === 1 && phoneUpright.matches ? POP3.WIDE_COLS : POP3.COLS });
};
// 泡噗2's rules read the same whatever the skin, so the help line names whatever
// the current theme actually put on the board.
function pop2Help() {
  const skin = themeById(theme);
  return `拖动屏幕驾驶${skin.craftName}，接住飘来的${skin.pieceName}。三个同色相连就会消除，挂在上面的也一起掉；${skin.craftName}可以直接飞过${skin.baseName}，但飘来的和挂在身上的${skin.pieceName}碰到${skin.baseName}都会失败。`;
}
const POP3_ENDLESS_HELP = '无尽模式没有倒计时和关卡：音符会越落越快，一直玩到碰到尖刺为止。照样拖动飞船接音符、三个同色相连消除，点「打拍」累积连击倍率；单人的最高分会记在本机。';
function stageHelp() { return mode === 'pop2' ? pop2Help() : mode === 'pop3' && state?.endless ? POP3_ENDLESS_HELP : MODE_META[mode].help; }

function buildStage() {
  buildStageContent();
  addFullButton($('#game-stage'));
}
function buildStageContent() {
  const meta = MODE_META[mode], stage = $('#game-stage');
  $('#mode-label').textContent = meta.label; $('#game-title').textContent = meta.title;
  // Lets the stylesheet give one board its own page layout (方块爆破 goes edge to edge on phones).
  document.body.dataset.mode = mode;
  stopGoose();
  stopQuest();
  stopPark();
  stopPour();
  stopG2048();
  stopSuika();
  stopTetris();
  stopSkychef();
  stopSudoku();
  stopClassic();
  stopKit();
  clearModeTabs();
  showLatency(stage, null);
  renderCoopLatency();
  $('#game-link').hidden = Boolean(CLASSIC_GAMES[mode] || EMBED_GAMES[mode] || KIT_GAMES[mode]);
  $('#game-board').hidden = Boolean(CLASSIC_GAMES[mode] || EMBED_GAMES[mode] || (KIT_GAMES[mode] && !KIT_GAMES[mode].board));
  if (CLASSIC_GAMES[mode]) return buildClassicStage(stage, meta);
  if (KIT_GAMES[mode]) return buildKitStage(stage, meta);
  if (EMBED_GAMES[mode]) return buildEmbedStage(stage, meta);
  if (mode === 'goose') return buildGooseStage(stage, meta);
  if (mode === 'quest') return buildQuestStage(stage, meta);
  if (mode === 'park') return buildParkStage(stage, meta);
  if (mode === 'pour') return buildPourStage(stage, meta);
  if (mode === 'g2048') return buildG2048Stage(stage, meta);
  if (mode === 'suika') return buildSuikaStage(stage, meta);
  if (mode === 'tetris') return buildTetrisStage(stage, meta);
  if (mode === 'skychef') return buildSkychefStage(stage, meta);
  if (mode === 'sudoku') return buildSudokuStage(stage, meta);
  // Only 泡噗2 is reskinned, so only that board gets the picker.
  const picker = mode === 'pop2' ? '<div class="theme-row" id="theme-row"></div>' : '';
  stage.innerHTML = `<div class="stage-top"><div><span id="seat-text"></span><strong id="score-text">0 分</strong></div><div class="stage-actions">${picker}<button id="restart-game">重新开始</button></div></div><div class="canvas-wrap${viewHeight() === HEIGHT ? '' : ' portrait'}" style="--h:${viewHeight()}"><canvas class="game-canvas" id="main-canvas" width="720" height="${viewHeight()}" tabindex="0" aria-label="${meta.title} 游戏画布"></canvas></div><div class="mobile-controls" id="mobile-controls"></div><p class="game-help">${stageHelp()}</p>`;
  const canvas = stage.querySelector('canvas');
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  $('#restart-game').addEventListener('click', restartGame);
  controlsKey = ''; hudText = ''; axeMode = false; hover = null; pointers.clear(); blastDrag = null;
  themeChips($('#theme-row'));
  resizeCanvas();
}
function startGame(nextMode) {
  // A guest renders whatever the host broadcasts, so the solo puzzles stay off the network.
  if (SOLO_ONLY.includes(nextMode) && lan.role !== 'solo') return setHint(`${MODE_META[nextMode].title}是单机游戏，请先断开连接。`, true);
  mode = nextMode; activePlayer = lan.role === 'guest' ? 1 : 0;
  noteOpened(mode);
  // The 2D loop idles while state is null, which leaves the frame to goose.js.
  if (['goose', 'quest', 'park', 'pour', 'g2048', 'suika', 'tetris', 'skychef', 'sudoku'].includes(mode) || CLASSIC_GAMES[mode] || EMBED_GAMES[mode] || KIT_GAMES[mode]) { state = null; buildStage(); showScreen('game'); return; }
  // Read the saved skin before the first frame draws.
  applyStoredTheme();
  state = lan.role === 'guest' ? null : newGame(); resetBlastView();
  if (lan.role === 'guest') setHint('已进入房间，等待房主同步棋盘。');
  buildStage(); showScreen('game'); renderGame(); if (lan.role === 'host') broadcastSnapshot(true);
}
function restartGame() {
  if (lan.role === 'guest') return setHint('请由房主重新开始。', true);
  state = newGame(); axeMode = false; hover = null; controlsKey = ''; resetBlastView(); broadcastSnapshot(true); renderGame();
}
function stopGoose() {
  gooseToken += 1;
  goose?.destroy();
  goose = null;
}
function stopClassic() {
  classicToken++;
  classic?.destroy();
  classic = null;
}
async function buildClassicStage(stage, meta) {
  const gameMode = mode, token = classicToken, config = CLASSIC_GAMES[mode], onlineConfig = ONLINE_GAMES[gameMode];
  stage.innerHTML = `<div class="stage-top"><div><span id="seat-text">${meta.label} · 本地游戏</span><strong id="score-text">正在加载……</strong></div><div class="stage-actions"><button id="restart-game">重新开始</button></div></div><div class="classic-wrap"></div><p class="game-help">${meta.help}</p>`;
  const wrap = stage.querySelector('.classic-wrap'), hud = stage.querySelector('#score-text'), seatText = stage.querySelector('#seat-text');
  const restart = stage.querySelector('#restart-game');
  restart.addEventListener('click', () => classic?.restart());
  const setHud = (text) => { if (token === classicToken) hud.textContent = text; };
  let epoch = 0;
  async function enterLocal() {
    const mine = ++epoch;
    classic?.destroy();
    classic = null;
    seatText.textContent = `${meta.label} · 本地游戏`;
    restart.hidden = false;
    restart.disabled = true;
    hud.textContent = '正在加载……';
    try {
      const module = await config.load();
      if (token !== classicToken || mine !== epoch || mode !== gameMode) return;
      classic = module[config.mount](wrap, { onHud: setHud, ...config.options?.() });
      restart.disabled = false;
    } catch (error) {
      if (token !== classicToken) return;
      hud.textContent = '游戏加载失败，请返回后重试';
      console.error(error);
    }
  }
  function enterOnline(autoJoin = null) {
    epoch += 1;
    classic?.destroy();
    seatText.textContent = `${meta.label} · 联机对战`;
    restart.hidden = true;
    classic = mountOnlineShell(wrap, { game: gameMode, autoJoin, onHud: setHud });
  }
  if (onlineConfig) {
    // 点了邀请链接、或者刷新前正在对局 → 直接落在联机页。
    const invite = takeInvite(gameMode), startOnline = Boolean(invite) || hasResume(sessionStore(), gameMode);
    const tabs = createModeTabs((tab) => (tab === 'online' ? enterOnline() : enterLocal()), startOnline ? 'online' : 'local');
    $('.nav-buttons').prepend(tabs.el);
    if (startOnline) return enterOnline(invite);
  }
  return enterLocal();
}
function stopKit() {
  kitToken += 1;
  kit?.destroy();
  kit = null;
}
async function buildKitStage(stage, meta) {
  const gameMode = mode, token = kitToken, config = KIT_GAMES[mode];
  const extra = Object.entries(config.buttons ?? {}).map(([key, label]) => `<button type="button" data-kit-action="${key}">${label}</button>`).join('');
  stage.innerHTML = `<div class="stage-top"><div><span id="seat-text">${meta.label} · ${config.seat ?? '单人'}</span><strong id="score-text">正在加载……</strong></div><div class="stage-actions">${extra}<button id="restart-game">重新开始</button></div></div><div class="${config.canvas ? 'canvas-wrap' : 'classic-wrap'}"></div><p class="game-help">${meta.help}</p>`;
  const wrap = stage.querySelector('.canvas-wrap, .classic-wrap'), hud = stage.querySelector('#score-text');
  stage.querySelectorAll('[data-kit-action]').forEach((node) => node.addEventListener('click', () => kit?.[node.dataset.kitAction]?.()));
  stage.querySelector('#restart-game').addEventListener('click', () => kit?.restart());
  const live = () => token === kitToken && mode === gameMode;
  if (ONLINE_GAMES[gameMode]) return kitWithOnline(stage, meta, { gameMode, config, wrap, hud, live });
  return mountKitLocal(stage, wrap, hud, config, live);
}
// 能联机的 kit 游戏：和 2048 一样，本地画布和联机外壳二选一，切换时卸掉另一个。
function kitWithOnline(stage, meta, { gameMode, config, wrap, hud, live }) {
  const seatText = stage.querySelector('#seat-text'), restart = stage.querySelector('#restart-game');
  const actions = [...stage.querySelectorAll('[data-kit-action]')];
  let onlineHost = null, epoch = 0;
  const enterLocal = () => {
    epoch += 1;
    kit?.destroy(); kit = null;
    onlineHost?.remove(); onlineHost = null;
    wrap.hidden = false; restart.hidden = false; actions.forEach((node) => { node.hidden = false; });
    seatText.textContent = `${meta.label} · ${config.seat ?? '单人'}`;
    const mine = epoch;
    mountKitLocal(stage, wrap, hud, config, () => live() && mine === epoch);
  };
  const enterOnline = (autoJoin = null) => {
    epoch += 1;
    kit?.destroy(); kit = null;
    wrap.hidden = true; restart.hidden = true; actions.forEach((node) => { node.hidden = true; });
    seatText.textContent = `${meta.label} · 联机对战`;
    onlineHost = document.createElement('div');
    onlineHost.className = 'classic-wrap';
    wrap.after(onlineHost);
    kit = mountOnlineShell(onlineHost, { game: gameMode, autoJoin, onHud: (text) => { if (live()) hud.textContent = text; } });
  };
  const invite = takeInvite(gameMode), startOnline = Boolean(invite) || hasResume(sessionStore(), gameMode);
  const tabs = createModeTabs((tab) => (tab === 'online' ? enterOnline() : enterLocal()), startOnline ? 'online' : 'local');
  $('.nav-buttons').prepend(tabs.el);
  if (startOnline) enterOnline(invite);
  else enterLocal();
}
async function mountKitLocal(stage, wrap, hud, config, live) {
  const onButtons = (labels) => {
    if (!live()) return;
    for (const [key, label] of Object.entries(labels)) {
      const node = stage.querySelector(`[data-kit-action="${key}"]`);
      if (!node) continue;
      node.hidden = label === null;
      if (label !== null) node.textContent = label;
    }
  };
  try {
    const module = await config.load();
    if (!live()) return;
    kit = module[config.mount](wrap, { onHud: (text) => { if (live()) hud.textContent = text; }, onResult: reportScore, onButtons, onBoard: () => { if (live()) syncActivity(); } });
  } catch (error) {
    if (!live()) return;
    console.error(error);
    hud.textContent = '游戏加载失败，请返回后重试';
  }
}
// 第三方游戏（iframe）借用 classic 这个句柄，离开游戏页时由 stopClassic 一并卸掉。
function buildEmbedStage(stage, meta) {
  const game = mode, url = EMBED_GAMES[game].url;
  stage.innerHTML = `<div class="stage-top"><div><span id="seat-text">${meta.label} · ${embedHost(game)}</span><strong id="score-text">正在载入……</strong></div><div class="stage-actions"><button type="button" id="embed-open">在原站打开 ↗</button><button type="button" id="restart-game">重新载入</button></div></div><div class="embed-wrap"></div><p class="game-help">${meta.help}</p>`;
  const hud = stage.querySelector('#score-text');
  $('#embed-open').addEventListener('click', () => window.open(url, '_blank', 'noopener'));
  $('#restart-game').addEventListener('click', () => {
    if (window.confirm('重新载入会回到游戏开头，游戏里还没存下的进度会丢失。确定吗？')) classic?.restart();
  });
  classic = mountEmbed(stage.querySelector('.embed-wrap'), game, { onHud: (text) => { hud.textContent = text; }, onActive: markActive });
}
function stopQuest() {
  questToken += 1;
  quest?.destroy();
  quest = null;
}
function stopPark() {
  parkToken += 1;
  park?.destroy();
  park = null;
}
function buildParkStage(stage, meta) {
  stage.innerHTML = `<div class="stage-top"><div><span id="seat-text">${meta.label} · 单人</span><strong id="score-text">正在加载……</strong></div><div class="stage-actions"><button type="button" id="park-hint">提示</button><button id="restart-game">重新开始</button></div></div><div class="canvas-wrap park-wrap"></div><p class="game-help">${meta.help}</p>`;
  $('#restart-game').addEventListener('click', () => park?.restart());
  $('#park-hint').addEventListener('click', () => park?.hint());
  mountParkView(stage.querySelector('.park-wrap'));
}
async function mountParkView(wrap) {
  const token = parkToken;
  try {
    const { mountPark } = await import('./park.js');
    // The player left (or rebuilt the stage) while the module was loading.
    if (token !== parkToken) return;
    park = mountPark(wrap, { onHud: (text) => { $('#score-text').textContent = text; }, onResult: reportScore });
  } catch (error) {
    if (token !== parkToken) return;
    console.error(error);
    wrap.innerHTML = '<p class="quest-loading">游戏加载失败，请刷新页面重试。</p>';
  }
}
function stopPour() {
  pourToken += 1;
  pour?.destroy();
  pour = null;
}
function buildPourStage(stage, meta) {
  stage.innerHTML = `<div class="stage-top"><div><span id="seat-text">${meta.label} · 单人</span><strong id="score-text">正在加载……</strong></div><div class="stage-actions"><button id="restart-game">重新开始</button></div></div><div class="canvas-wrap pour-wrap"></div><p class="game-help">${meta.help}</p>`;
  $('#restart-game').addEventListener('click', () => pour?.restart());
  mountPourView(stage.querySelector('.pour-wrap'));
}
async function mountPourView(wrap) {
  const token = pourToken;
  try {
    const { mountPour } = await import('./pour.js');
    // The player left (or rebuilt the stage) while the module was loading.
    if (token !== pourToken) return;
    pour = mountPour(wrap, { onHud: (text) => { $('#score-text').textContent = text; }, onResult: reportScore });
  } catch (error) {
    if (token !== pourToken) return;
    console.error(error);
    wrap.innerHTML = '<p class="quest-loading">游戏加载失败，请刷新页面重试。</p>';
  }
}
function buildQuestStage(stage, meta) {
  stage.innerHTML = `<div class="stage-top"><div><span id="seat-text">${meta.label} · 单人</span><strong id="score-text">正在加载……</strong></div><div class="stage-actions"><button id="restart-game">重新开始</button></div></div><div class="canvas-wrap quest-wrap"></div><div class="mobile-controls" id="mobile-controls"><button type="button" id="quest-hint">提示</button></div><p class="game-help">${meta.help}</p>`;
  $('#restart-game').addEventListener('click', () => quest?.restart());
  $('#quest-hint').addEventListener('click', () => quest?.hint());
  mountQuestView(stage.querySelector('.quest-wrap'));
}
async function mountQuestView(wrap) {
  const token = questToken;
  try {
    const { mountQuest } = await import('./quest.js');
    // The player left (or rebuilt the stage) while the module was loading.
    if (token !== questToken) return;
    quest = mountQuest(wrap, { onHud: (text) => { $('#score-text').textContent = text; }, onResult: reportScore });
  } catch (error) {
    if (token !== questToken) return;
    console.error(error);
    wrap.innerHTML = '<p class="quest-loading">游戏加载失败，请刷新页面重试。</p>';
  }
}
function stopG2048() {
  g2048Token += 1;
  g2048?.destroy();
  g2048 = null;
}
// 2048 的外观：糖果 / 经典 / 霓虹 / 像素 / 水墨 / 麻将。只是显示设置，单人和联机的盘面都跟着换（g2048.js 监听 pao-g2048-theme）。
const G2048_THEME_IDS = ['candy', 'classic', 'neon', 'pixel', 'ink', 'mahjong'];
const G2048_THEME_LABEL = { candy: '糖果', classic: '经典', neon: '霓虹', pixel: '像素', ink: '水墨', mahjong: '麻将' };
const g2048ThemeLabel = (id) => `主题 · ${G2048_THEME_LABEL[id]}`;
function buildG2048Stage(stage, meta) {
  stage.innerHTML = `<div class="stage-top"><div><span id="seat-text">${meta.label} · 单人</span><strong id="score-text">正在加载……</strong></div><div class="stage-actions"><button id="g2048-theme">${g2048ThemeLabel(getPref('g2048Theme'))}</button><button id="restart-game">重新开始</button></div></div><div class="canvas-wrap g2048-wrap"></div><p class="game-help">${meta.help}</p>`;
  const restart = $('#restart-game'), localWrap = stage.querySelector('.g2048-wrap'), seatText = $('#seat-text');
  restart.addEventListener('click', () => g2048?.restart());
  $('#g2048-theme').addEventListener('click', (event) => {
    const current = getPref('g2048Theme'), next = G2048_THEME_IDS[(G2048_THEME_IDS.indexOf(current) + 1) % G2048_THEME_IDS.length];
    setPref('g2048Theme', next);
    event.currentTarget.textContent = g2048ThemeLabel(next);
    document.dispatchEvent(new CustomEvent('pao-g2048-theme', { detail: next }));
  });
  let onlineHost = null;
  const setHud = (text) => { $('#score-text').textContent = text; };
  const enterLocal = () => {
    g2048Token += 1;
    g2048?.destroy();
    g2048 = null;
    onlineHost?.remove();
    onlineHost = null;
    localWrap.hidden = false;
    restart.hidden = false;
    seatText.textContent = `${meta.label} · 单人`;
    mountG2048View(localWrap);
  };
  const enterOnline = (autoJoin = null) => {
    g2048Token += 1;
    g2048?.destroy();
    g2048 = null;
    localWrap.hidden = true;
    restart.hidden = true;
    seatText.textContent = `${meta.label} · 联机对战`;
    onlineHost = document.createElement('div');
    onlineHost.className = 'classic-wrap';
    localWrap.after(onlineHost);
    g2048 = mountOnlineShell(onlineHost, { game: 'g2048', autoJoin, onHud: setHud });
  };
  const invite = takeInvite('g2048'), startOnline = Boolean(invite) || hasResume(sessionStore(), 'g2048');
  const tabs = createModeTabs((tab) => (tab === 'online' ? enterOnline() : enterLocal()), startOnline ? 'online' : 'local');
  $('.nav-buttons').prepend(tabs.el);
  $('#game-link').hidden = true;   // 局域网「联机」按钮对 2048 没用，免得和这里的联机对战混淆
  if (startOnline) enterOnline(invite);
  else mountG2048View(localWrap);
}
async function mountG2048View(wrap) {
  const token = g2048Token;
  try {
    const { mountG2048 } = await import('./g2048.js');
    // The player left (or rebuilt the stage) while the module was loading.
    if (token !== g2048Token) return;
    g2048 = mountG2048(wrap, { onHud: (text) => { $('#score-text').textContent = text; }, onResult: reportScore });
  } catch (error) {
    if (token !== g2048Token) return;
    console.error(error);
    wrap.innerHTML = '<p class="quest-loading">游戏加载失败，请刷新页面重试。</p>';
  }
}
function stopSuika() {
  suikaToken += 1;
  suika?.destroy();
  suika = null;
}
function buildSuikaStage(stage, meta) {
  stage.innerHTML = `<div class="stage-top"><div><span id="seat-text">${meta.label} · 单人</span><strong id="score-text">正在加载……</strong></div><div class="stage-actions"><button id="restart-game">重新开始</button></div></div><div class="canvas-wrap suika-wrap"></div><p class="game-help">${meta.help}</p>`;
  $('#restart-game').addEventListener('click', () => suika?.restart());
  mountSuikaView(stage.querySelector('.suika-wrap'));
}
async function mountSuikaView(wrap) {
  const token = suikaToken;
  try {
    const { mountSuika } = await import('./suika.js');
    // The player left (or rebuilt the stage) while the module was loading.
    if (token !== suikaToken) return;
    suika = mountSuika(wrap, { onHud: (text) => { $('#score-text').textContent = text; }, onResult: reportScore });
  } catch (error) {
    if (token !== suikaToken) return;
    console.error(error);
    wrap.innerHTML = '<p class="quest-loading">游戏加载失败，请刷新页面重试。</p>';
  }
}
function stopTetris() {
  tetrisToken += 1;
  tetris?.destroy();
  tetris = null;
}
const TETRIS_LEVELS = ['easy', 'normal', 'hard'];
const TETRIS_LABEL = { easy: '简单', normal: '普通', hard: '困难' };
const tetrisLevelLabel = () => `${TETRIS_LABEL[tetrisLevel]} · 切换${TETRIS_LABEL[TETRIS_LEVELS[(TETRIS_LEVELS.indexOf(tetrisLevel) + 1) % 3]]}`;
function buildTetrisStage(stage, meta) {
  tetrisLevel = getPref('tetrisLevel'); // 每次进来都按当前身份的设置，换设备 / 换人后也对得上
  stage.innerHTML = `<div class="stage-top"><div><span id="seat-text">${meta.label} · 单人</span><strong id="score-text">正在加载……</strong></div><div class="stage-actions"><button id="tetris-level">${tetrisLevelLabel()}</button><button id="restart-game">重新开始</button></div></div><div class="canvas-wrap tetris-wrap"></div><p class="game-help">${meta.help}</p>`;
  $('#restart-game').addEventListener('click', () => tetris?.restart());
  $('#tetris-level').addEventListener('click', (event) => {
    tetrisLevel = TETRIS_LEVELS[(TETRIS_LEVELS.indexOf(tetrisLevel) + 1) % 3];
    setPref('tetrisLevel', tetrisLevel);
    event.currentTarget.textContent = tetrisLevelLabel();
    tetris?.setLevel(tetrisLevel);
    syncActivity();
  });
  mountTetrisView(stage.querySelector('.tetris-wrap'));
}
async function mountTetrisView(wrap) {
  const token = tetrisToken;
  try {
    const { mountTetris } = await import('./tetris.js');
    // The player left (or rebuilt the stage) while the module was loading.
    if (token !== tetrisToken) return;
    tetris = mountTetris(wrap, { diff: tetrisLevel, onHud: (text) => { $('#score-text').textContent = text; }, onResult: reportScore });
  } catch (error) {
    if (token !== tetrisToken) return;
    console.error(error);
    wrap.innerHTML = '<p class="quest-loading">游戏加载失败，请刷新页面重试。</p>';
  }
}
function stopSkychef() {
  skychefToken += 1;
  skychef?.destroy();
  skychef = null;
}
function buildSkychefStage(stage, meta) {
  stage.innerHTML = `<div class="stage-top"><div><span id="seat-text">${meta.label} · 单人</span><strong id="score-text">正在加载……</strong></div><div class="stage-actions"><button id="restart-game">重新开始</button></div></div><div class="canvas-wrap skychef-wrap"></div><p class="game-help">${meta.help}</p>`;
  $('#restart-game').addEventListener('click', () => skychef?.restart());
  mountSkychefView(stage.querySelector('.skychef-wrap'));
}
async function mountSkychefView(wrap) {
  const token = skychefToken;
  try {
    const { mountSkychef } = await import('./skychef.js');
    // The player left (or rebuilt the stage) while the module was loading.
    if (token !== skychefToken) return;
    skychef = mountSkychef(wrap, { onHud: (text) => { $('#score-text').textContent = text; }, onResult: reportScore });
  } catch (error) {
    if (token !== skychefToken) return;
    console.error(error);
    wrap.innerHTML = '<p class="quest-loading">游戏加载失败，请刷新页面重试。</p>';
  }
}
function stopSudoku() {
  sudokuToken += 1;
  sudoku?.destroy();
  sudoku = null;
}
const SUDOKU_LEVELS = ['easy', 'normal', 'hard'];
const SUDOKU_LABEL = { easy: '简单', normal: '普通', hard: '困难' };
const sudokuLevelLabel = () => `${SUDOKU_LABEL[sudokuLevel]} · 切换${SUDOKU_LABEL[SUDOKU_LEVELS[(SUDOKU_LEVELS.indexOf(sudokuLevel) + 1) % 3]]}`;
function buildSudokuStage(stage, meta) {
  sudokuLevel = getPref('sudokuLevel'); // 每次进来都按当前身份的设置，换设备 / 换人后也对得上
  stage.innerHTML = `<div class="stage-top"><div><span id="seat-text">${meta.label} · 单人</span><strong id="score-text">正在加载……</strong></div><div class="stage-actions"><button id="restart-game">换一题</button></div></div><div class="canvas-wrap sudoku-wrap"></div><div class="mobile-controls" id="mobile-controls"><button type="button" class="player-toggle" id="sudoku-level">${sudokuLevelLabel()}</button></div><p class="game-help">${meta.help}</p>`;
  $('#restart-game').addEventListener('click', () => sudoku?.restart());
  $('#sudoku-level').addEventListener('click', (event) => {
    sudokuLevel = SUDOKU_LEVELS[(SUDOKU_LEVELS.indexOf(sudokuLevel) + 1) % 3];
    setPref('sudokuLevel', sudokuLevel);
    event.currentTarget.textContent = sudokuLevelLabel();
    sudoku?.setLevel(sudokuLevel);
    syncActivity();
  });
  mountSudokuView(stage.querySelector('.sudoku-wrap'));
}
async function mountSudokuView(wrap) {
  const token = sudokuToken;
  try {
    const { mountSudoku } = await import('./sudoku.js');
    if (token !== sudokuToken) return;
    sudoku = mountSudoku(wrap, { diff: sudokuLevel, onHud: (text) => { $('#score-text').textContent = text; }, onResult: reportScore });
  } catch (error) {
    if (token !== sudokuToken) return;
    console.error(error);
    wrap.innerHTML = '<p class="quest-loading">游戏加载失败，请刷新页面重试。</p>';
  }
}
function gooseModeLabel() { return gooseMode === 'classic' ? '经典模式 · 切换无尽' : '无尽模式 · 切换经典'; }
function buildGooseStage(stage, meta) {
  gooseMode = getPref('gooseMode');
  stage.innerHTML = `<div class="stage-top"><div><span id="seat-text">${meta.label} · 单人</span><strong id="score-text">正在加载……</strong></div><div class="stage-actions"><button id="restart-game">重新开始</button></div></div><div class="canvas-wrap goose-wrap"></div><div class="mobile-controls" id="mobile-controls"><button type="button" id="goose-shake">晃一下</button><button type="button" class="player-toggle" id="goose-mode">${gooseModeLabel()}</button></div><p class="game-help">${meta.help}</p>`;
  $('#restart-game').addEventListener('click', () => goose?.restart(gooseMode));
  $('#goose-shake').addEventListener('click', () => goose?.shake());
  $('#goose-mode').addEventListener('click', (event) => {
    gooseMode = gooseMode === 'classic' ? 'endless' : 'classic';
    setPref('gooseMode', gooseMode);
    event.currentTarget.textContent = gooseModeLabel();
    goose?.restart(gooseMode);
    syncActivity();
  });
  mountGooseView(stage.querySelector('.goose-wrap'));
}
async function mountGooseView(wrap) {
  const token = gooseToken;
  wrap.innerHTML = '<p class="goose-loading">正在加载 3D 引擎……</p>';
  try {
    const { mountGoose } = await import('./goose.js');
    if (token !== gooseToken) return;
    const view = await mountGoose(wrap, { mode: gooseMode, onHud: (text) => { $('#score-text').textContent = text; }, onResult: reportScore });
    // The player left (or restarted the stage) while the engine was loading.
    if (token !== gooseToken) { view.destroy(); return; }
    goose = view;
  } catch (error) {
    if (token !== gooseToken) return;
    console.error(error);
    wrap.innerHTML = '<div class="goose-loading"><p>3D 引擎加载失败，请检查网络或浏览器是否支持 WebGL。</p><button type="button">重试</button></div>';
    wrap.querySelector('button').addEventListener('click', () => mountGooseView(wrap));
  }
}
function resetBlastView() { lbStatus = ''; blastDrag = null; blastShown = 0; blastPrevBest = blastBest; pop3PrevBest = pop3Best; }
// Every player this device steers: both seats when two people share one screen.
const localPlayers = () => (lan.role === 'solo' ? state.players.map(p => p.id) : [activePlayer]);
// A phone held upright: 方块爆破 and 泡噗3 give up their square board for a taller one.
const phoneUpright = window.matchMedia('(max-width: 800px) and (orientation: portrait)');
// 泡噗3 alone on a phone: one tall canvas, a thin score strip on top, the well scaled to the full width below it.
const POP3_TALL = { TOP: 84, GAP: 10, MARGIN: 14 };
const tallPop3 = () => mode === 'pop3' && state?.players.length === 1 && phoneUpright.matches;
const tallScale = () => (WIDTH - 2 * POP3_TALL.MARGIN) / pop3Width(state);
function wellRect(index, count) {
  if (tallPop3()) {
    const s = tallScale();
    return { x: (WIDTH - pop3Width(state) * s) / 2, y: POP3_TALL.TOP, s };
  }
  // The side panel starts at x 424, so a widened well shrinks a little to stay clear of it.
  if (count === 1) return { x: 20, y: 10, s: Math.min(700 / POP3.H, 396 / pop3Width(state)) };
  return { x: index ? 375 : 15, y: 104, s: 1 };
}
// 方块爆破 and a phone-sized 泡噗3 draw on a portrait canvas; every other board is the square WIDTH × HEIGHT.
// 山山兔 on a phone held sideways: the belt and the field only fill y 96–576 of the square world, so the
// square canvas wastes the little height there is. Show just that band on a wide canvas instead — a pure
// view change (the world, snapshots and co-op are untouched), with the title and stats moved into the side column.
const phoneSideways = window.matchMedia('(orientation: landscape) and (max-height: 600px)');
const SURGE_VIEW = { TOP: 84, BOTTOM: 600 };
const surgeSideways = () => mode === 'surge' && phoneSideways.matches;
// World y of the canvas's top edge.
const viewTop = () => (surgeSideways() ? SURGE_VIEW.TOP : 0);
const viewHeight = () => (mode === 'blast' ? BLAST.HEIGHT : surgeSideways() ? SURGE_VIEW.BOTTOM - SURGE_VIEW.TOP : tallPop3() ? Math.round(POP3_TALL.TOP + POP3_TALL.GAP + POP3.H * tallScale()) : HEIGHT);
function canvasPoint(canvas, event) {
  const rect = frameRect(canvas), p = framePoint(event.clientX, event.clientY); return { x: (p.x - rect.left) * WIDTH / rect.width, y: (p.y - rect.top) * viewHeight() / rect.height + viewTop() };
}
function sendAction(player, action) {
  if (!state) return false;
  if (lan.role === 'guest') {
    // Apply locally so the guest's own piece answers at once; the host's snapshot stays authoritative.
    const done = act(state, 1, action);
    if (action.type !== 'move') sendNetwork({ type: 'action', player: 1, action });
    else {
      lastMove = action; lastMoveAt = performance.now(); pendingMove = action;
      if (!moveTimer) moveTimer = setTimeout(() => { moveTimer = 0; sendNetwork({ type: 'action', player: 1, action: pendingMove }); }, 50);
    }
    return done;
  }
  const done = act(state, player, action);
  if (done && action.type !== 'move') broadcastSnapshot(true);
  return done;
}
function playerAt(point) {
  if (lan.role !== 'solo' || mode === 'surge' || mode === 'blast') return activePlayer;
  if (state.players.length === 1) return 0;
  return point.x < WIDTH / 2 ? 0 : 1;
}
function pieceAt(point) {
  const size = SURGE.BELT_CELL;
  return state.belt.find(piece => piece.cells.some(cell => Math.abs(point.x - piece.x - cell.dx * size) < size / 2 + 12 && Math.abs(point.y - SURGE.BELT_Y - cell.dy * size) < size / 2 + 12));
}
function surgePointer(entry, point, release) {
  const p = state.players[entry.player], cell = cellAt(point.x, point.y);
  const onField = cell.col >= 0 && cell.col < SURGE.COLS && cell.row >= 0 && cell.row < SURGE.ROWS;
  if (!release) {
    if (!onField && !p.held && !entry.piece) { const piece = pieceAt(point); if (piece && sendAction(entry.player, { type: 'pick', piece: piece.id })) entry.piece = piece; }
    hover = onField && (p.held || entry.piece || axeMode) ? { player: entry.player, ...cell, cells: p.held?.cells || entry.piece?.cells } : null;
    return;
  }
  hover = null;
  if (onField && axeMode) { axeMode = false; sendAction(entry.player, { type: 'axe', ...cell }); }
  else if (onField && p.held) sendAction(entry.player, { type: 'put', ...cell });
  // Released over the field before the rabbit reached the belt: fetch the piece, then carry it there.
  else if (onField && entry.piece) sendAction(entry.player, { type: 'pick', piece: entry.piece.id, ...cell });
  else if (!entry.piece) sendAction(entry.player, { type: 'move', x: point.x, y: point.y });
}
// Hit-test the whole slot rather than the piece's own cells: a tray cell is about
// 30 logical px — roughly 15 CSS px on a phone, well under a comfortable touch target.
function blastTraySlot(point) {
  const { TRAY_SLOT_X, TRAY_Y, TRAY_SLOT_W, TRAY_SLOT_H } = BLAST;
  for (let slot = 0; slot < TRAY_SLOT_X.length; slot += 1) {
    if (!state.tray[slot]) continue;
    if (Math.abs(point.x - TRAY_SLOT_X[slot]) <= TRAY_SLOT_W / 2 && Math.abs(point.y - TRAY_Y) <= TRAY_SLOT_H / 2) return slot;
  }
  return -1;
}
const blastSpan = (cells) => ({ w: Math.max(...cells.map(c => c.dx)) + 1, h: Math.max(...cells.map(c => c.dy)) + 1 });
// Cells of clearance between a fingertip and the lifted piece's lower edge.
const BLAST_LIFT = 1.1;
// The floating piece's centre. A finger would hide the piece it holds, so touch
// lifts it clear above the fingertip; a mouse pointer holds it by the middle.
function blastFloat(drag) {
  const { h } = blastSpan(drag.piece.cells);
  return { x: drag.x, y: drag.y - (drag.touch ? (h / 2 + BLAST_LIFT) * BLAST.CELL : 0) };
}
// The cell under the floating piece's top-left tile: placement and the ghost both
// snap from here, so the piece lands where it is seen, not where the finger is.
function blastDragCell(drag) {
  const { w, h } = blastSpan(drag.piece.cells), centre = blastFloat(drag);
  return blastCellAt(centre.x - (w - 1) / 2 * BLAST.CELL, centre.y - (h - 1) / 2 * BLAST.CELL);
}
function blastPointer(entry, point, release) {
  if (release) {
    if (blastDrag && blastDrag.pointerId === entry.pointerId) {
      blastDrag.x = point.x; blastDrag.y = point.y;
      const cell = blastDragCell(blastDrag);
      sendAction(entry.player, { type: 'place', slot: blastDrag.slot, col: cell.col, row: cell.row });
      blastDrag = null;
    }
    hover = null;
    return;
  }
  // A second finger must not hijack a drag that is already in flight.
  if (blastDrag && blastDrag.pointerId !== entry.pointerId) return;
  if (!blastDrag) {
    const slot = blastTraySlot(point);
    if (slot < 0) return;
    blastDrag = { pointerId: entry.pointerId, slot, piece: state.tray[slot], touch: entry.touch, since: performance.now() };
  }
  blastDrag.x = point.x; blastDrag.y = point.y;
  // The ghost snaps through the same rule the model places with, so it never lies.
  const raw = blastDragCell(blastDrag), at = blastSnap(state, blastDrag.piece.cells, raw.col, raw.row);
  hover = { col: (at || raw).col, row: (at || raw).row, cells: blastDrag.piece.cells, ok: Boolean(at) };
}
function pointerDown(event) {
  if (!state) return;
  event.preventDefault();
  // Ignore the tap that was already on its way down when the round ended.
  if (state.phase !== 'playing') { if (performance.now() - endedAt > 700 + (mode === 'blast' ? BLAST_END_DELAY : 0)) restartGame(); return; }
  const canvas = event.currentTarget, point = canvasPoint(canvas, event), player = playerAt(point), p = state.players[player];
  canvas.setPointerCapture?.(event.pointerId);
  const entry = { pointerId: event.pointerId, touch: event.pointerType !== 'mouse', player, start: point, last: point, base: { x: p.x, y: p.y }, moved: false, time: performance.now() };
  pointers.set(event.pointerId, entry);
  if (mode === 'surge') surgePointer(entry, point, false);
  if (mode === 'blast') blastPointer(entry, point, false);
}
function pointerMove(event) {
  const entry = pointers.get(event.pointerId), canvas = $('#main-canvas');
  if (!entry || !state || !canvas) return;
  event.preventDefault();
  const point = canvasPoint(canvas, event); entry.last = point;
  if (Math.hypot(point.x - entry.start.x, point.y - entry.start.y) > 8) entry.moved = true;
  if (mode === 'surge') return surgePointer(entry, point, false);
  if (mode === 'blast') return blastPointer(entry, point, false);
  if (!entry.moved) return;
  // Relative drag: the finger never has to sit on top of the ship it steers.
  const gain = DRAG_GAIN / (mode === 'pop3' ? wellRect(entry.player, state.players.length).s : 1);
  sendAction(entry.player, { type: 'move', x: entry.base.x + (point.x - entry.start.x) * gain, y: entry.base.y + (point.y - entry.start.y) * gain });
}
function pointerUp(event) {
  const entry = pointers.get(event.pointerId);
  if (!entry) return;
  pointers.delete(event.pointerId);
  if (!state || event.type === 'pointercancel') { hover = null; blastDrag = null; return; }
  event.preventDefault();
  if (mode === 'surge') surgePointer(entry, entry.last, true);
  else if (mode === 'blast') blastPointer(entry, entry.last, true);
  else if (mode === 'pop3' && !entry.moved && performance.now() - entry.time < 350) sendAction(entry.player, { type: 'beat' });
}
// WASD drives the first local seat and the arrows the second; with one seat both sets work.
const KEY_DIRS = [{ a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] }, { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }];
const keySeat = (set) => { const seats = localPlayers(); return seats[Math.min(set, seats.length - 1)]; };
function primaryAction(player) {
  if (mode === 'pop3') sendAction(player, { type: 'beat' });
  else if (mode === 'surge') sendAction(player, { type: 'grab' });
}
function keyboard(event) {
  if (!state || !$('#game').classList.contains('active') || event.target.matches?.('input,textarea')) return;
  const key = event.key.toLowerCase(), down = event.type === 'keydown';
  if (KEY_DIRS.some(set => key in set)) { event.preventDefault(); if (down) keys.add(key); else keys.delete(key); return; }
  if (!down || event.repeat) return;
  if (key === ' ') { event.preventDefault(); primaryAction(keySeat(0)); }
  else if (key === 'enter') { event.preventDefault(); primaryAction(keySeat(1)); }
  else if (key === 'r' || key === 'e') sendAction(keySeat(0), { type: 'rotate' });
  else if (key === 'shift') sendAction(keySeat(1), { type: 'rotate' });
  else if (key === 'f') sendAction(keySeat(0), { type: 'skill' });
}
function steerFromKeys() {
  const moves = new Map();
  KEY_DIRS.forEach((set, index) => {
    const seat = keySeat(index), dir = moves.get(seat) || [0, 0];
    for (const key of Object.keys(set)) if (keys.has(key)) { dir[0] += set[key][0]; dir[1] += set[key][1]; }
    moves.set(seat, dir);
  });
  for (const [seat, [dx, dy]] of moves) {
    const p = state.players[seat], held = dx || dy;
    if (held) sendAction(seat, { type: 'move', x: p.x + Math.sign(dx) * 120, y: p.y + Math.sign(dy) * 120 });
    else if (keyMoving[seat]) sendAction(seat, { type: 'move', x: p.x, y: p.y });
    keyMoving[seat] = Boolean(held);
  }
}

function label(ctx, text, x, y, size = 12, color = '#fff', align = 'center', font = 'Manrope, sans-serif', outline = 0) {
  drawStat(ctx, text, x, y, { size, color, align, font, weight: 700, outline });
}
// The theme picker: a chip per skin, each showing its own landscape, base and
// craft. It lives in the stage header beside "重新开始" so it costs no vertical
// space — the board already fills the screen exactly.
function themeChips(row) {
  if (!row) return;
  row.innerHTML = '';
  for (const entry of THEMES) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `theme-chip${entry.id === theme ? ' selected' : ''}`;
    chip.dataset.theme = entry.id;
    chip.title = `${entry.name}：${entry.help}`;
    chip.setAttribute('aria-label', `切换到${entry.name}`);
    const canvas = document.createElement('canvas');
    canvas.width = 108; canvas.height = 84;
    canvas.style.width = '36px'; canvas.style.height = '28px';
    const c = canvas.getContext('2d'); c.scale(3, 3);
    paintThemeChip(c, entry, 36, 28, state ? state.elapsed : 0);
    chip.appendChild(canvas);
    chip.addEventListener('click', () => {
      theme = entry.id;
      try { localStorage.setItem('pao-theme', theme); } catch { /* private mode */ }
      // Cached sprites are keyed by colour and size only, so they must be dropped
      // or the previous skin's pieces would keep drawing.
      resetArtCaches(); resetThemeCaches(); controlsKey = '';
      $('.game-help').textContent = stageHelp();
      renderGame();
    });
    row.appendChild(chip);
  }
}

function applyStoredTheme() {
  let stored = null;
  try { stored = localStorage.getItem('pao-theme'); } catch { /* private mode */ }
  theme = isTheme(stored) ? stored : DEFAULT_THEME;
}
// 方块爆破 is the only board with a score worth keeping between visits.
function loadBlastBest() {
  try { blastBest = Math.max(0, Number(localStorage.getItem('pao-blast-best')) || 0); } catch { blastBest = 0; }
}
function saveBlastBest(value) {
  try { localStorage.setItem('pao-blast-best', String(value)); } catch { /* private mode */ }
}
function loadPop3Prefs() {
  try {
    pop3Endless = localStorage.getItem('pao-pop3-mode') === 'endless';
    pop3Best = Math.max(0, Number(localStorage.getItem('pao-pop3-endless-best')) || 0);
  } catch { /* private mode */ }
}
function savePop3(key, value) {
  try { localStorage.setItem(key, String(value)); } catch { /* private mode */ }
}
const mmss = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
// A score only counts toward the 无尽 record when one person played it.
const pop3Record = () => state.endless && state.players.length === 1;

// 每个游戏的每个模式各有一份全球榜。
function boardId() {
  if (KIT_GAMES[mode]) return kit?.board ?? mode;
  if (mode === 'quest') return 'quest';
  if (mode === 'park') return 'park';
  if (mode === 'sudoku') return `sudoku-${sudokuLevel}`;
  if (mode === 'tetris') return `tetris-${tetrisLevel}`;
  if (mode === 'goose') return gooseMode === 'endless' ? 'goose-endless' : 'goose-classic';
  if (mode === 'pop3') return (state ? state.endless : pop3Endless) ? 'pop3-endless' : 'pop3-classic';
  return mode;
}
// 只有一个人玩的整局才上榜：联机和同屏双人的分数是两个人的合计，不能和单人比。
const ranked = () => lan.role === 'solo' && state?.players.length === 1;
function reportResult() {
  if (!ranked() || state.score < 1) return;
  const round = state;
  lbStatus = '正在提交成绩……';
  reportScore(boardId(), state.score).then((text) => { if (state === round) lbStatus = text; });
}

// Clears animate from the effect's own timestamp, so host and guest agree.
function drawEffects(ctx, well) {
  for (const item of state.effects) {
    if (item.well !== well) continue;
    const age = (state.elapsed - item.time) / 0.9;
    if (age < 0 || age > 1) continue;
    if (item.type === 'pop') drawBurst(ctx, item.x, item.y, item.color, age);
    else drawFloatingText(ctx, item.text, item.x, item.y, age, item.text?.startsWith('+') ? '#ffe9a3' : '#ffffff');
  }
}
function drawBanner(ctx) {
  const age = state.banner ? state.elapsed - state.banner.time : 9;
  if (age > 2.2) return;
  const alpha = Math.min(1, (2.2 - age) * 2), w = 420, h = 96;
  ctx.save(); ctx.globalAlpha = alpha;
  panel(ctx, WIDTH / 2 - w / 2, viewHeight() / 2 - h / 2, w, h, 22, { fill: 'rgba(10,15,28,.86)', stroke: 'rgba(255,213,67,.5)', shadow: 26 });
  panel(ctx, WIDTH / 2 - w / 2 + 8, viewHeight() / 2 - h / 2 + 8, w - 16, h - 16, 16, { fill: 'rgba(255,255,255,.04)', stroke: 'rgba(255,255,255,.08)' });
  drawStat(ctx, state.banner.text, WIDTH / 2, viewHeight() / 2 + 12, { size: 34, outline: 0, color: '#ffe9a3' });
  ctx.restore();
}

function renderPop2(ctx) {
  const { CX, CY, ARENA_R, HOME_R, R, SHIP_R } = POP2, t = state.elapsed;
  const skin = themeById(theme), shades = ballShades(theme), paint = ballPainter(theme);
  const ball = (x, y, color, radius, alpha = 1) => drawBall(ctx, x, y, color, radius, alpha, shades, paint);
  drawThemeBackdrop(ctx, skin.backdrop, WIDTH, HEIGHT, t);

  // The base flares once anything loose — or anything stuck to a ship, now that
  // a ship may fly over the base — drifts close to it.
  const near = (x, y) => Math.hypot(x - CX, y - CY) < HOME_R + R + 70;
  const threat = state.balls.some(item => near(item.x, item.y))
    || state.players.some(p => Object.keys(p.cells).some(cell => { const o = hexOffset(...cell.split(',').map(Number)); return near(p.x + o.x, p.y + o.y); }));
  drawThemeArena(ctx, skin.arena, CX, CY, ARENA_R + 4, t, threat);
  drawThemeBase(ctx, skin.base, CX, CY, HOME_R, t);

  const vig = ctx.createRadialGradient(CX, CY, ARENA_R * .62, CX, CY, ARENA_R * 1.06);
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(4,7,16,.5)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, WIDTH, HEIGHT);

  for (const item of state.balls) {
    const drift = Math.hypot(item.vx, item.vy) || 1;
    for (let i = 2; i >= 1; i--) {
      const k = i * 6;
      ball(item.x - item.vx / drift * k, item.y - item.vy / drift * k, item.color, R * (1 - i * .16), .14 / i);
    }
    ball(item.x, item.y, item.color, R);
  }
  for (const p of state.players) {
    for (const cell of Object.keys(p.cells)) { const o = hexOffset(...cell.split(',').map(Number)); ball(p.x + o.x, p.y + o.y, p.cells[cell], R); }
    drawThemeThruster(ctx, skin.craft, p.x, p.y, SHIP_R, p.id, t);
    drawThemeCraft(ctx, skin.craft, p.id, p.x, p.y, SHIP_R);
    if (state.players.length > 1) drawStat(ctx, `P${p.id + 1}`, p.x, p.y - SHIP_R - 14, { size: 12, color: PLAYER_HEX[p.id], font: '"DM Mono"', outline: 3 });
  }
  drawEffects(ctx);
}

function renderWell(ctx, p, count) {
  const rect = wellRect(p.id, count), { H, CELL } = POP3, W = pop3Width(state), t = state.elapsed, spike = H - p.monster;
  ctx.save(); ctx.translate(rect.x, rect.y); ctx.scale(rect.s, rect.s);
  drawWell(ctx, 0, 0, W, H, 1, { color: PLAYER_HEX[p.id], spike, t, alive: !p.out });
  ctx.save(); roundRect(ctx, 0, 0, W, H, 12); ctx.clip();
  for (const note of state.notes) if (note.well === p.id) drawBlock(ctx, note.x, note.y, CELL - 3, note.color);
  if (!p.out) {
    for (const cell of Object.keys(p.cells)) { const [c, r] = cell.split(',').map(Number); drawBlock(ctx, p.x + c * CELL, p.y + r * CELL, CELL - 3, p.cells[cell]); }
    // The ring closes on the ship exactly on the beat.
    const phase = beatPhase(state), ring = 15 + 28 * (1 - phase);
    ctx.strokeStyle = `rgba(88,212,222,${(.28 + .72 * phase).toFixed(3)})`; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(p.x, p.y, ring, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${(.08 + .26 * phase).toFixed(3)})`; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, ring + 6, 0, Math.PI * 2); ctx.stroke();
    drawThruster(ctx, p.x, p.y, CELL / 2 - 1, p.id, t);
    drawShip(ctx, p.x, p.y, CELL / 2 - 1, p.id);
    if (t - p.judgeAt < .6) drawFloatingText(ctx, p.judge, p.x, p.y + CELL - 4, (t - p.judgeAt) / .6,
      p.judge === 'MISS' ? '#9aa3b5' : p.judge === 'GOOD' ? '#a78bfa' : '#ffb347');
  }
  drawEffects(ctx, p.id);
  if (p.out) { ctx.fillStyle = 'rgba(6,9,18,.84)'; ctx.fillRect(0, 0, W, H); drawStat(ctx, `P${p.id + 1} 出局`, W / 2, H / 2, { size: 30, color: '#c9cfdb', outline: 0 }); }
  ctx.restore();
  ctx.restore();
}
function renderPop3(ctx) {
  const count = state.players.length, time = Math.max(0, Math.ceil(state.timeLeft)), t = state.elapsed, endless = state.endless;
  const gauge = endless ? (pop3Stage(state).fall - POP3.ENDLESS.fall) / (POP3.ENDLESS.MAX_FALL - POP3.ENDLESS.fall) : Math.min(1, state.timeLeft / pop3Stage(state).time);
  drawClubBackdrop(ctx, WIDTH, viewHeight(), t);
  for (const p of state.players) renderWell(ctx, p, count);
  const combo = (p, x, y, align) => {
    drawStat(ctx, `COMBO ${String(p.combo).padStart(3, '0')}`, x, y, { size: 15, color: PLAYER_HEX[p.id], align, font: '"DM Mono"', outline: 3 });
    drawStat(ctx, `×${pop3Multiplier(p.combo).toFixed(1)}`, x, y + 26, { size: 22, color: '#ffe9a3', align, outline: 4 });
  };
  if (tallPop3()) {
    const stage = pop3Stage(state), p = state.players[0];
    drawStat(ctx, stage.name, WIDTH / 2, 24, { size: 15, color: '#cfc6ea', outline: 0 });
    drawStat(ctx, String(state.score), WIDTH / 2, 64, { size: 36 });
    combo(p, 24, 34, 'left');
    drawStat(ctx, endless ? `×${pop3Speed(state).toFixed(1)}` : state.rank || 'C', WIDTH - 24, 52, { size: endless ? 34 : 40, color: '#ffd543', align: 'right' });
    drawStat(ctx, endless ? mmss(pop3Clock(state)) : `${time}s`, WIDTH - 24, 76, { size: 17, color: !endless && state.timeLeft < 15 ? '#ff8794' : '#d8d2ee', align: 'right', font: '"DM Mono"', outline: 3 });
    // The clock (or, in 无尽, how close the notes are to full speed) runs along the very top edge.
    ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(0, 0, WIDTH, 6);
    ctx.fillStyle = endless ? '#ff9d5c' : state.timeLeft < 15 ? '#ff5d6c' : '#58d4de'; ctx.fillRect(0, 0, WIDTH * gauge, 6);
  } else if (count === 1) {
    const x = 560;
    panel(ctx, 424, 34, 272, 476, 22, { fill: 'rgba(12,10,28,.62)', stroke: 'rgba(167,139,250,.28)', shadow: 24 });
    drawStat(ctx, pop3Stage(state).name, x, 82, { size: 21, outline: 0 });
    drawStat(ctx, 'SCORE', x, 138, { size: 12, color: '#b9aee0', font: '"DM Mono"', outline: 0, letter: 2 });
    drawStat(ctx, String(state.score), x, 184, { size: 38 });
    // Rank medallion.
    const rank = state.rank || 'C';
    glow(ctx, x, 272, 74, '#ffd543', .45);
    ctx.beginPath(); ctx.arc(x, 272, 58, 0, Math.PI * 2);
    const disc = ctx.createLinearGradient(x - 58, 272 - 58, x + 58, 272 + 58);
    disc.addColorStop(0, '#3b2f6b'); disc.addColorStop(1, '#221a44');
    ctx.fillStyle = disc; ctx.fill();
    ctx.strokeStyle = 'rgba(255,213,67,.75)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, 272, 48, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1; ctx.stroke();
    if (endless) drawStat(ctx, `×${pop3Speed(state).toFixed(1)}`, x, 272 + 14, { size: 40, color: '#ffd543' });
    else drawStat(ctx, rank, x, 272 + 24, { size: 68, color: '#ffd543' });
    drawStat(ctx, endless ? mmss(pop3Clock(state)) : `${time}s`, x, 372, { size: 22, color: '#d8d2ee', font: '"DM Mono"' });
    panel(ctx, x - 100, 394, 200, 8, 4, { fill: 'rgba(255,255,255,.12)', stroke: null });
    roundRect(ctx, x - 100, 394, Math.max(8, 200 * gauge), 8, 4);
    ctx.fillStyle = endless ? '#ff9d5c' : state.timeLeft < 15 ? '#ff5d6c' : '#58d4de'; ctx.fill();
    combo(state.players[0], x, 450, 'center');
  } else {
    drawStat(ctx, pop3Stage(state).name, WIDTH / 2, 28, { size: 15, color: '#cfc6ea', outline: 0 });
    drawStat(ctx, String(state.score), WIDTH / 2, 66, { size: 32 });
    drawStat(ctx, endless ? `×${pop3Speed(state).toFixed(1)} · ${mmss(pop3Clock(state))}` : `${state.rank || 'C'} · ${time}s`, WIDTH / 2, 92, { size: 15, color: '#ffd543', outline: 3 });
    combo(state.players[0], 20, 44, 'left'); combo(state.players[1], WIDTH - 20, 44, 'right');
  }
  drawBanner(ctx);
}

function drawPiece(ctx, cells, x, y, size, alpha = 1) {
  for (const cell of cells) drawBlock(ctx, x + cell.dx * size, y + cell.dy * size, size - 5, cell.color, alpha);
}
function outlineCells(ctx, cells, col, row, color) {
  ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.setLineDash([7, 5]);
  for (const cell of cells) { const c = cellCentre(col + cell.dx, row + cell.dy); roundRect(ctx, c.x - SURGE.CELL / 2 + 2, c.y - SURGE.CELL / 2 + 2, SURGE.CELL - 4, SURGE.CELL - 4, 9); ctx.stroke(); }
  ctx.setLineDash([]);
}
function renderSurge(ctx) {
  const { COLS, ROWS, CELL, LEFT, TOP, BELT_TOP, BELT_BOTTOM, BELT_Y, BELT_CELL } = SURGE, right = LEFT + COLS * CELL, bottom = TOP + ROWS * CELL, stage = surgeStage(state), t = state.elapsed;
  // Everything below is in world coordinates; sideways, the canvas is a window onto the middle of it.
  const side = surgeSideways();
  ctx.save(); ctx.translate(0, -viewTop());
  drawMeadowBackdrop(ctx, WIDTH, HEIGHT);
  if (!side) {
    drawStat(ctx, `${state.level > SURGE.STAGES.length ? '∞' : `第 ${state.level} 关`} · ${stage.name}`, 24, 44, { size: 21, align: 'left' });
    drawStat(ctx, `${state.score} 分`, WIDTH - 24, 44, { size: 21, color: '#ffd543', align: 'right' });
    drawStat(ctx, '← 传送带 · 点拼块抓取', 24, 78, { size: 11, color: '#a9b4c8', align: 'left', font: '"DM Mono"', weight: 500, outline: 0, letter: 1 });
  }

  drawBelt(ctx, 0, BELT_TOP, WIDTH, BELT_BOTTOM - BELT_TOP, t);
  for (const piece of state.belt) drawPiece(ctx, piece.cells, piece.x, BELT_Y, BELT_CELL);

  drawField(ctx, LEFT, TOP, COLS * CELL, ROWS * CELL, CELL, COLS, ROWS);
  drawPortal(ctx, right, TOP, WIDTH - right, ROWS * CELL, t);
  drawDefence(ctx, LEFT - 22, TOP, 14, ROWS * CELL, state.lives <= 1);

  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (state.board[r][c]) { const centre = cellCentre(c, r); drawBlock(ctx, centre.x, centre.y, CELL - 6, state.board[r][c]); }
  if (axeMode) for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (state.board[r][c]) outlineCells(ctx, [{ dx: 0, dy: 0 }], c, r, '#ffd543');
  for (const shot of state.shots) {
    const y = cellCentre(0, shot.row).y;
    glow(ctx, shot.x, y, 26, SHADES[shot.color]?.glow || '#ffffff', .6);
    const trail = ctx.createLinearGradient(shot.x - 40, y, shot.x, y);
    trail.addColorStop(0, withAlpha(SHADES[shot.color]?.base || '#ffffff', 0));
    trail.addColorStop(1, withAlpha(SHADES[shot.color]?.light || '#ffffff', .55));
    ctx.fillStyle = trail; roundRect(ctx, shot.x - 40, y - 5, 40, 10, 5); ctx.fill();
    drawBall(ctx, shot.x, y, shot.color, 12);
  }
  for (const enemy of state.enemies) {
    const spec = SURGE.ENEMIES[enemy.type];
    drawEnemy(ctx, enemy.x, cellCentre(0, enemy.row).y, enemy.type, enemy.hp, spec.hp, enemy.gnaw, spec.gnaw, t);
  }
  if (hover?.cells) { drawPiece(ctx, hover.cells, cellCentre(hover.col, hover.row).x, cellCentre(hover.col, hover.row).y, CELL, .45); outlineCells(ctx, hover.cells, hover.col, hover.row, canPlace(state, hover.cells, hover.col, hover.row) ? '#44c986' : '#9aa3b5'); }
  else if (hover) outlineCells(ctx, [{ dx: 0, dy: 0 }], hover.col, hover.row, '#ffd543');
  for (const p of state.players) {
    if (p.held) {
      // Over the field the carried piece snaps to the grid, so its landing spot is never a guess.
      const cell = cellAt(p.x, p.y), over = p.y >= TOP && cell.col >= 0 && cell.col < COLS && cell.row < ROWS;
      if (over) { drawPiece(ctx, p.held.cells, cellCentre(cell.col, cell.row).x, cellCentre(cell.col, cell.row).y, CELL, .8); outlineCells(ctx, p.held.cells, cell.col, cell.row, canPlace(state, p.held.cells, cell.col, cell.row) ? '#44c986' : '#9aa3b5'); }
      else drawPiece(ctx, p.held.cells, p.x, p.y, BELT_CELL, .85);
    }
    glow(ctx, p.x, p.y, 42, PLAYER_HEX[p.id], .3);
    drawRabbit(ctx, p.x, p.y, p.id);
    if (state.players.length > 1) drawStat(ctx, `P${p.id + 1}`, p.x, p.y + 32, { size: 12, color: PLAYER_HEX[p.id], font: '"DM Mono"', outline: 3 });
  }
  drawEffects(ctx);

  if (!side) {
    const hud = bottom + 44;
    panel(ctx, 16, hud - 24, WIDTH - 32, 86, 16, { fill: 'rgba(8,13,24,.6)', stroke: 'rgba(255,255,255,.1)' });
    drawStat(ctx, '防线', 36, hud, { size: 13, color: '#a9b4c8', align: 'left', outline: 0 });
    for (let i = 0; i < SURGE.LIVES; i++) drawStat(ctx, '♥', 88 + i * 26, hud + 3, { size: 23, color: i < state.lives ? '#ff5d6c' : 'rgba(255,255,255,.14)', outline: i < state.lives ? 3 : 0 });
    drawStat(ctx, `击退 ${state.defeated} / ${stage.total || '∞'}`, WIDTH / 2, hud, { size: 16, outline: 3 });
    drawStat(ctx, `⚡ ${state.energy} / ${SURGE.MAX_ENERGY}`, WIDTH - 36, hud, { size: 16, color: '#ffd543', align: 'right', outline: 3 });
    panel(ctx, 36, hud + 16, WIDTH - 72, 14, 7, { fill: 'rgba(255,255,255,.1)', stroke: 'rgba(255,255,255,.12)' });
    const ratio = state.energy / SURGE.MAX_ENERGY, bar = (WIDTH - 72) * ratio;
    if (bar > 2) {
      roundRect(ctx, 36, hud + 16, bar, 14, 7);
      const fill = ctx.createLinearGradient(36, 0, 36 + bar, 0);
      fill.addColorStop(0, '#ffb347'); fill.addColorStop(1, '#ffd543');
      ctx.fillStyle = fill; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1; ctx.stroke();
    }
    for (let i = 1; i < SURGE.MAX_ENERGY / SURGE.AXE_COST; i++) {
      const x = 36 + (WIDTH - 72) * (i * SURGE.AXE_COST / SURGE.MAX_ENERGY);
      ctx.fillStyle = 'rgba(8,13,24,.55)'; ctx.fillRect(x, hud + 16, 2, 14);
    }
    if (axeMode) drawStat(ctx, '消消斧头：点一个方块，把它变成泡姆发射出去', WIDTH / 2, hud + 54, { size: 13, color: '#ffd543', outline: 3 });
  } else if (axeMode) drawStat(ctx, '消消斧头：点一个方块，把它变成泡姆发射出去', WIDTH / 2, bottom + 14, { size: 13, color: '#ffd543', outline: 3 });
  ctx.restore();
  drawBanner(ctx);
}

// Every tray piece shares one cell size; only the tall four- and five-cell pieces
// shrink to fit, in whole pixels, so the sprite cache gains a handful of entries
// rather than one per piece — overflowing it clears every board's cached sprites.
function blastTrayCell(piece) {
  const { w, h } = blastSpan(piece.cells);
  return Math.min(BLAST.TRAY_CELL, Math.floor((BLAST.TRAY_SLOT_W - 26) / w), Math.floor((BLAST.TRAY_SLOT_H - 16) / h));
}
// Lay a piece out around (cx, cy) at `pitch` per cell, `scale` times over. Tiles
// keep one sprite size and are scaled, so animating never asks the cache for new sizes.
function drawBlastPiece(ctx, cells, cx, cy, base, tile, scale, { color, alpha = 1, shadow = false } = {}) {
  const { w, h } = blastSpan(cells), pitch = base * scale, k = scale;
  const left = cx - w * pitch / 2, top = cy - h * pitch / 2;
  if (shadow) {
    ctx.save(); ctx.fillStyle = 'rgba(4,3,14,.42)';
    for (const cell of cells) { roundRect(ctx, left + cell.dx * pitch + pitch * .1, top + cell.dy * pitch + pitch * .26, pitch * .9, pitch * .9, pitch * .2); ctx.fill(); }
    ctx.restore();
  }
  for (const cell of cells) drawBlastTile(ctx, left + (cell.dx + .5) * pitch, top + (cell.dy + .5) * pitch, tile, color || cell.color, { alpha, scale: k });
}
const easeOutBack = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const BLAST_WORDS = { 2: '双消', 3: '三消', 4: '四消' };
// How long the board takes to grey out row by row before the end card shows, in ms.
const BLAST_END_DELAY = 700;
function renderBlast(ctx) {
  const { COLS, ROWS, CELL, LEFT, TOP, TRAY_Y, TRAY_SLOT_X, TRAY_SLOT_W, TRAY_SLOT_H } = BLAST;
  const now = performance.now(), tile = CELL - 6;
  // The model stops ticking once the round ends; the view clock runs on so the last
  // clear finishes and the board can grey out.
  const endAge = state.phase === 'playing' || !endedAt ? 0 : (now - endedAt) / 1000;
  const clock = state.elapsed + endAge, ended = state.phase !== 'playing';
  drawBlastBackdrop(ctx, WIDTH, BLAST.HEIGHT, clock);

  // The canvas score rolls up to the real one rather than jumping.
  const step = blastShownAt ? Math.min(.05, (now - blastShownAt) / 1000) : 0; blastShownAt = now;
  if (blastShown > state.score) blastShown = state.score;
  else blastShown = state.score - blastShown < .5 ? state.score : blastShown + (state.score - blastShown) * Math.min(1, step * 8);
  const rolling = Math.min(5, (state.score - blastShown) / 20);
  drawStat(ctx, `最高 ${Math.max(blastBest, state.score)}`, 24, 42, { size: 17, color: '#aeb5c4', align: 'left', outline: 3 });
  drawStat(ctx, `${Math.round(blastShown)} 分`, WIDTH - 24, 42, { size: 21 + rolling, color: '#ffd543', align: 'right' });
  if (state.streak > 1) drawStat(ctx, `连击 ×${blastMultiplier(state.streak).toFixed(2)}`, WIDTH - 24, 66, { size: 13, color: '#3fd0e0', align: 'right', outline: 3 });

  const fresh = state.effects.filter(item => clock - item.time < .9);
  // A multi-line clear or a long streak shakes the board, not the HUD.
  const kick = fresh.findLast(item => item.type === 'text');
  ctx.save();
  if (kick && clock - kick.time < .35) {
    const a = (clock - kick.time) / .35, m = Math.min(9, (kick.lines - 1) * 3 + (kick.streak >= 3 ? 2 : 0)) * (1 - a);
    if (m > 0) ctx.translate(Math.sin(a * 60) * m, Math.cos(a * 47) * m * .7);
  }
  drawBlastBoard(ctx, LEFT, TOP, COLS * CELL, ROWS * CELL, CELL, COLS, ROWS);

  // A freshly placed piece lands with a small squash and a white glint.
  const landed = new Map();
  for (const item of fresh) if (item.type === 'place') for (const cell of item.cells) landed.set(cell.row * COLS + cell.col, (clock - item.time) / .22);
  // Lines the current drag would clear take on the dragged piece's colour.
  const preview = blastDrag && hover?.ok ? blastPreviewLines(state, blastDrag.piece.cells, hover.col, hover.row) : null;
  const dragColor = blastDrag?.piece.cells[0].color;
  const lit = (col, row) => preview && (preview.rows.includes(row) || preview.cols.includes(col));
  for (let row = 0; row < ROWS; row += 1) for (let col = 0; col < COLS; col += 1) {
    if (!state.board[row][col]) continue;
    const at = blastCellCentre(col, row), land = landed.get(row * COLS + col);
    // Game over drains the colour out of the board from the bottom row up.
    const grey = ended && endAge > (ROWS - 1 - row) * .055;
    const t = land === undefined ? 1 : clamp01(land);
    drawBlastTile(ctx, at.x, at.y, tile, grey ? 'slate' : lit(col, row) ? dragColor : state.board[row][col], {
      scale: 1 + .14 * (1 - t) ** 2, flash: .5 * (1 - t), alpha: grey ? .8 : 1
    });
  }
  if (preview) {
    for (const row of preview.rows) drawBlastLineHint(ctx, LEFT, TOP + row * CELL, COLS * CELL, CELL, dragColor, clock);
    for (const col of preview.cols) drawBlastLineHint(ctx, LEFT + col * CELL, TOP, CELL, ROWS * CELL, dragColor, clock);
  }
  // The outline marks where the lifted piece will really land.
  if (blastDrag && hover?.ok) for (const cell of blastDrag.piece.cells) {
    const at = blastCellCentre(hover.col + cell.dx, hover.row + cell.dy);
    if (lit(hover.col + cell.dx, hover.row + cell.dy)) drawBlastTile(ctx, at.x, at.y, tile, dragColor, { alpha: .9 });
    else drawBlastGhost(ctx, at.x, at.y, tile, cell.color);
  }

  // Clears ripple outward from the placed piece: each cell holds until its delay,
  // then charges up and shatters, while a beam runs down every cleared line.
  for (const item of fresh) {
    if (item.type === 'pop') {
      const a = (clock - item.time - (item.delay || 0)) / .5;
      if (a < 0) drawBlastTile(ctx, item.x, item.y, tile, item.color);
      else drawBlastShatter(ctx, item.x, item.y, tile, item.color, a, Math.round(item.x + item.y * 3));
    } else if (item.type === 'line') {
      const a = (clock - item.time - .08) / .45;
      if (item.axis === 'row') drawBlastBeam(ctx, LEFT, TOP + item.index * CELL, COLS * CELL, CELL, item.color, a);
      else drawBlastBeam(ctx, LEFT + item.index * CELL, TOP, CELL, ROWS * CELL, item.color, a);
    }
  }
  ctx.restore();

  for (let slot = 0; slot < TRAY_SLOT_X.length; slot += 1) {
    const active = blastDrag?.slot === slot, piece = state.tray[slot];
    drawBlastSlot(ctx, TRAY_SLOT_X[slot], TRAY_Y, TRAY_SLOT_W, TRAY_SLOT_H, active);
    if (!piece || active) continue;
    // A fresh triple deals in one after another with a little overshoot.
    const deal = clamp01((clock - (state.dealtAt || 0) - slot * .07) / .32);
    if (deal <= 0) continue;
    const cell = blastTrayCell(piece), grow = easeOutBack(deal);
    // A piece that fits nowhere is drained to slate, so the player sees the danger coming.
    const stuck = !ended && !blastHasValidPlacement(state, piece.cells);
    drawBlastPiece(ctx, piece.cells, TRAY_SLOT_X[slot], TRAY_Y + (1 - deal) * 26, cell, cell - 4, grow, { color: stuck || ended ? 'slate' : null, alpha: stuck ? .55 : clamp01(deal * 2) });
  }

  for (const item of fresh) if (item.type === 'text') {
    const sub = [item.lines >= 2 ? `${BLAST_WORDS[item.lines] || '超级消除'}！` : '', item.streak >= 2 ? `连击 ×${item.streak}` : ''].filter(Boolean).join(' · ');
    drawBlastCallout(ctx, item.text, sub, item.x, item.y, (clock - item.time) / .9, 32 + 6 * Math.min(3, (item.lines || 1) - 1));
  }

  // The held piece grows from tray size to board size as it is picked up, and
  // rides above everything else.
  if (blastDrag) {
    const centre = blastFloat(blastDrag), from = blastTrayCell(blastDrag.piece) / CELL;
    const k = from + (1 - from) * (1 - (1 - clamp01((now - blastDrag.since) / 140)) ** 3);
    drawBlastPiece(ctx, blastDrag.piece.cells, centre.x, centre.y, CELL, tile, k, { alpha: hover?.ok ? 1 : .88, shadow: true });
  }
}

function renderEnd(ctx, alpha = 1) {
  const H = viewHeight(), mid = H / 2;
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(8,12,22,.82)'; ctx.fillRect(0, 0, WIDTH, H);
  const endless = mode === 'pop3' && state.endless;
  const record = endless && pop3Record();
  // Every extra line (the 无尽 record, the leaderboard rank) grows the card by one row, half above and half below.
  const rows = (record ? 1 : 0) + (lbStatus ? 1 : 0), w = 440, h = 190 + rows * 28, shift = rows * 14;
  panel(ctx, WIDTH / 2 - w / 2, mid - h / 2, w, h, 24, { fill: 'rgba(13,18,32,.9)', stroke: 'rgba(255,213,67,.4)', shadow: 30 });
  drawStat(ctx, state.phase === 'won' ? '完成！' : '回合结束', WIDTH / 2, mid - 34 - shift, { size: 42, outline: 0 });
  const extra = endless ? ` · 坚持 ${mmss(pop3Clock(state))}` : mode === 'pop3' ? ` · 评价 ${state.rank || 'C'}` : mode === 'blast' ? (state.score > blastPrevBest ? ' · 新纪录！' : ` · 最高 ${blastBest}`) : '';
  let y = mid + 18 - shift;
  drawStat(ctx, `${state.score} 分${extra}`, WIDTH / 2, y, { size: 24, color: '#ffd543' });
  if (record) { y += 28; drawStat(ctx, state.score > pop3PrevBest ? '新纪录！' : `最高 ${pop3Best} 分`, WIDTH / 2, y, { size: 17, color: state.score > pop3PrevBest ? '#ff9d5c' : '#aeb5c4', outline: 0 }); }
  if (lbStatus) { y += 28; drawStat(ctx, lbStatus, WIDTH / 2, y, { size: 16, color: '#7fe3ea', outline: 0 }); }
  drawStat(ctx, lan.role === 'guest' ? '等待房主重新开始' : '点击画面重新开始', WIDTH / 2, y + 44, { size: 15, color: '#aeb5c4', outline: 0 });
  ctx.restore();
}
function hudLine() {
  const tail = state.phase === 'playing' ? '' : state.phase === 'won' ? ' · 完成！' : ' · 回合结束';
  if (mode === 'pop2') return `${state.score} 分 · 已消除 ${state.cleared}${tail}`;
  if (mode === 'pop3' && state.endless) return `${state.score} 分 · 速度 ×${pop3Speed(state).toFixed(1)} · ${mmss(pop3Clock(state))}${tail}`;
  if (mode === 'pop3') return `${state.score} 分 · 评价 ${state.rank || 'C'} · ${Math.max(0, Math.ceil(state.timeLeft))}s${tail}`;
  if (mode === 'blast') return `${state.score} 分 · 最高 ${Math.max(blastBest, state.score)} · 消除 ${state.cleared} 行${state.streak > 1 ? ` · ×${blastMultiplier(state.streak).toFixed(2)}` : ''}${tail}`;
  // Sideways the canvas has no title bar or stats row, so the level and energy move into this line.
  if (surgeSideways()) return `${state.level > SURGE.STAGES.length ? '∞' : `第 ${state.level} 关`} · ${state.score} 分 · 防线 ${state.lives} · 击退 ${state.defeated}/${surgeStage(state).total || '∞'} · ⚡${state.energy}/${SURGE.MAX_ENERGY}${tail}`;
  return `${state.score} 分 · 防线 ${state.lives} · 击退 ${state.defeated}/${surgeStage(state).total || '∞'}${tail}`;
}
function renderGame() {
  const canvas = $('#main-canvas'); if (!canvas) return;
  // Toggling solo/shared play or turning the phone changes the board's shape.
  if (viewHeight() !== shownHeight) resizeCanvas();
  const ctx = canvas.getContext('2d');
  if (!state) {
    ctx.fillStyle = '#111824'; ctx.fillRect(0, 0, WIDTH, HEIGHT); label(ctx, '等待房主同步棋盘……', WIDTH / 2, HEIGHT / 2, 24);
    return;
  }
  if (mode === 'pop2') renderPop2(ctx); else if (mode === 'pop3') renderPop3(ctx); else if (mode === 'surge') renderSurge(ctx); else renderBlast(ctx);
  // The score only moves on a clearing placement, so this writes at most once per
  // scoring event rather than once per frame.
  if (mode === 'pop3' && pop3Record() && state.score > pop3Best) { pop3Best = state.score; savePop3('pao-pop3-endless-best', pop3Best); }
  if (mode === 'blast' && state.score > blastBest) { blastBest = state.score; saveBlastBest(blastBest); }
  if (state.phase === 'playing') endedAt = 0;
  else {
    if (!endedAt) reportResult();
    endedAt ||= performance.now();
    // 方块爆破 lets the board grey out first, then fades the end card in.
    const fade = mode === 'blast' ? clamp01((performance.now() - endedAt - BLAST_END_DELAY) / 250) : 1;
    if (fade > 0) renderEnd(ctx, fade);
  }
  const text = hudLine();
  if (text !== hudText) { hudText = text; $('#score-text').textContent = text; }
  // A short buzz on every clear, where the device supports it.
  const clear = state.effects.findLast?.(item => item.type === 'text');
  if (clear && clear.time > buzzedAt) { buzzedAt = clear.time; navigator.vibrate?.(12); } else if (!clear) buzzedAt = 0;
  setupControls();
}
function setupControls() {
  const controls = $('#mobile-controls'); if (!controls || !state) return;
  const affordable = mode === 'surge' && state.energy >= SURGE.AXE_COST;
  const next = [mode, lan.role, state.players.length, activePlayer, axeMode, affordable, theme, state.endless].join('|');
  if (next === controlsKey) return;
  controlsKey = next; controls.innerHTML = '';
  const seat = lan.role === 'guest' ? '玩家 2' : lan.role === 'host' ? '房主 / 玩家 1' : state.players.length === 1 ? '单人' : '同屏双人';
  $('#seat-text').textContent = `${MODE_META[mode].label} · ${seat}${state.endless ? ' · 无尽' : ''}`;
  const help = $('.game-help'); if (help) help.textContent = stageHelp();
  const button = (text, run, className = '', instant = false) => {
    const node = document.createElement('button'); node.type = 'button'; node.textContent = text; node.className = className;
    // Rhythm taps fire on touch-down; waiting for the click would cost the beat.
    node.addEventListener(instant ? 'pointerdown' : 'click', (event) => { if (instant) event.preventDefault(); run(); }); controls.appendChild(node); return node;
  };
  if (mode === 'pop2') themeChips($('#theme-row'));
  // 方块爆破 is solo-only, so it never gets the seat toggle.
  if (lan.role === 'solo' && mode !== 'blast') button(state.players.length === 1 ? '单人 · 切换同屏双人' : '同屏双人 · 切换单人', () => { soloPlayers = soloPlayers === 1 ? 2 : 1; activePlayer = 0; restartGame(); }, 'player-toggle');
  if (mode === 'pop3' && lan.role === 'solo') button(pop3Endless ? '无尽 · 切换经典' : '经典 · 切换无尽', () => {
    pop3Endless = !pop3Endless; savePop3('pao-pop3-mode', pop3Endless ? 'endless' : 'classic'); restartGame(); syncActivity();
  }, 'player-toggle mode-toggle');
  if (mode === 'pop3') for (const seat of localPlayers()) button(localPlayers().length > 1 ? `P${seat + 1} 打拍` : '打拍', () => sendAction(seat, { type: 'beat' }), 'beat', true);
  if (mode === 'surge') {
    if (lan.role === 'solo' && state.players.length > 1) button(`操作 P${activePlayer + 1}`, () => { activePlayer = activePlayer ? 0 : 1; }, 'player-toggle');
    button('旋转 ⟳', () => sendAction(activePlayer, { type: 'rotate' }));
    button('抓 / 放', () => sendAction(activePlayer, { type: 'grab' }));
    button(`斧头 ⚡${SURGE.AXE_COST}`, () => { axeMode = !axeMode; }, axeMode ? 'selected' : '').disabled = !affordable && !axeMode;
  }
}

let shownHeight = HEIGHT;
// 只管泡噗 2/3、山山兔、方块爆破这块画布；别的游戏的画布也叫 .game-canvas，尺寸由它们自己定。
function resizeCanvas() {
  const canvas = $('#main-canvas'); if (!canvas) return; const ratio = Math.min(2, window.devicePixelRatio || 1), h = shownHeight = viewHeight();
  const wrap = canvas.parentElement; wrap.classList.toggle('portrait', h !== HEIGHT); wrap.style.setProperty('--h', h);
  canvas.width = WIDTH * ratio; canvas.height = h * ratio; canvas.style.aspectRatio = `${WIDTH} / ${h}`; canvas.getContext('2d').setTransform(ratio, 0, 0, ratio, 0, 0);
}
function loop(time) {
  const dt = lastFrame ? Math.min(.05, (time - lastFrame) / 1000) : 1 / 60; lastFrame = time;
  if (state && $('#game').classList.contains('active')) {
    steerFromKeys();
    // Guests tick too, so motion stays smooth between the host's snapshots.
    tickGame(state, dt);
    broadcastSnapshot();
    renderGame();
  }
  frameId = requestAnimationFrame(loop);
}

$$('.arcade-card[data-mode]').forEach((card) => card.addEventListener('click', () => startGame(card.dataset.mode)));
$('#open-link').addEventListener('click', openLink); $('#game-link').addEventListener('click', openLink); $('#close-link').addEventListener('click', closeLink); $('#how-link').addEventListener('click', openLink);
$('#back-home').addEventListener('click', () => { showScreen('home'); });
initBoard(); initActivity(); initRecent(startGame); initPrefs(); initOpsHome();
$('#open-board').addEventListener('click', () => openBoard());
$('#game-board').addEventListener('click', () => openBoard(boardId()));
$('#online-create').addEventListener('click', createOnlineRoom); $('#online-join').addEventListener('click', () => joinOnlineRoom());
$('#online-code').addEventListener('keydown', (event) => { if (event.key === 'Enter') joinOnlineRoom(); });
$('#online-copy').addEventListener('click', () => {
  const link = `${location.origin}/?coop=${onlineSession?.code ?? ''}`;
  navigator.clipboard?.writeText(link).then(() => setOnlineInfo('邀请链接已复制。'), () => setOnlineInfo(`复制失败，请手动复制：${link}`, true));
});
$('#create-room').addEventListener('click', createRoom); $('#join-room').addEventListener('click', joinRoom); $('#leave-room').addEventListener('click', disconnect);
$('#make-offer').addEventListener('click', makeOffer); $('#make-answer').addEventListener('click', makeAnswer); $('#finish-answer').addEventListener('click', finishAnswer);
$$('[data-copy]').forEach((node) => node.addEventListener('click', async () => { const target = $(`#${node.dataset.copy}`); await navigator.clipboard?.writeText(target.value); setHint('已复制到剪贴板。'); }));
$$('.tab').forEach((tab) => tab.addEventListener('click', () => { $$('.tab').forEach((other) => other.classList.toggle('active', other === tab)); for (const id of ['online', 'server', 'webrtc']) $(`#${id}-panel`).classList.toggle('active', tab.dataset.tab === id); }));
$('#lan-server-url').value = new URLSearchParams(location.search).get('lan') || localStorage.getItem('pao-lan-server') || location.origin;
loadBlastBest(); loadPop3Prefs();
for (const type of ['pointermove', 'pointerup', 'pointercancel']) document.addEventListener(type, type === 'pointermove' ? pointerMove : pointerUp, { passive: false });
document.addEventListener('keydown', keyboard); document.addEventListener('keyup', keyboard);
window.addEventListener('blur', () => keys.clear());
window.addEventListener('resize', resizeCanvas); window.addEventListener('resize', () => { applyTurn(); fitFull(); }); window.addEventListener('beforeunload', () => { closeEvents(); rtc.peer?.close(); });
// Read-only handle for end-to-end tests and debugging in the console.
window.__arcade = { get state() { return state; }, get mode() { return mode; }, get theme() { return theme; }, get best() { return blastBest; }, get goose() { return goose; }, get quest() { return quest; }, get park() { return park; }, get pour() { return pour; }, get g2048() { return g2048; }, get suika() { return suika; }, get tetris() { return tetris; }, get skychef() { return skychef; }, get sudoku() { return sudoku; }, get classic() { return classic; }, get kit() { return kit; } };
// The card handlers only exist once this module has run, so tests wait on this
// rather than racing the import.
document.body.dataset.ready = '1';
const bootHash = location.hash;   // showScreen('home') 会把它改成 #home，先存下来
showScreen('home'); cancelAnimationFrame(frameId); frameId = requestAnimationFrame(loop);
// 邀请链接：/?game=xiangqi&room=123456 → 直接进到那个游戏的联机页并加入房间。
// 刷新页面：地址栏是 #game/xxx 且这个游戏有没打完的联机对局 → 回到那局（座位服务端替你留着 60 秒）。
{
  const params = new URLSearchParams(location.search), game = params.get('game'), room = normalizeCode(params.get('room'));
  const resumed = /^#game\/([a-z0-9]+)$/.exec(bootHash)?.[1];
  const coop = normalizeCode(params.get('coop'));
  if (isCode(coop)) {   // /?coop=123456：泡噗 / 山山兔的在线房间邀请 → 打开联机窗口并直接加入
    history.replaceState(null, '', location.pathname);
    openLink(); joinOnlineRoom(coop);
  } else if (isOnlineGame(game) && isCode(room)) {
    pendingInvite = { game, code: room };
    history.replaceState(null, '', location.pathname);
    startGame(game);
  } else if (isOnlineGame(resumed) && hasResume(sessionStore(), resumed)) startGame(resumed);
}
