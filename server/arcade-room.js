import { adapters } from './adapters/index.js';
import { Room } from './room.js';

// 电脑代打（适配器的 auto）每一步之间的停顿，让玩家看得清它做了什么。测试里用环境变量调短。
const botDelay = () => Number(process.env.BOT_DELAY_MS ?? 700);

const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;

// 权威房间：状态只在这里推进，客户端只能提交 action，收到的永远是按座位裁剪后的 view。
export class ArcadeRoom extends Room {
  // saved 是 toJSON() 存下的内容；新房间只有 code / game / options。
  constructor(io, saved) {
    super(io, saved);
    this.adapter = adapters[this.game];
    this.gameOptions = saved.options ?? {};   // 创建时的选项（目标方块、难度…），再来一局沿用
    // 座位数通常是固定的；斗地主、飞行棋可以按选项补电脑，所以由适配器按（白名单后的）选项决定。
    this.seatCount = this.adapter.seatCount?.(this.gameOptions) ?? this.adapter.seats;
    // 种子由服务端出：客户端不能选，雷区、新方块序列、洗牌都不可预测。
    this.state = saved.state ?? this.adapter.init({ ...this.gameOptions, seed: newSeed() });
    this.version = saved.version ?? 0;
    this.round = saved.round ?? 0;            // 第几局；再来一局 +1，客户端据此知道是新的一局
    this.rematch = saved.rematch ?? null;     // 再来一局的提议 { seat, swap, agreed? }，对局结束后才会有
    this.forfeited = saved.forfeited ?? null;
    this.started = saved.started ?? false;    // 人到齐过；还在等人时有人走，只是空出座位，不算弃局
    this.autoTimer = null;
    this.tickTimer = null;
  }

  toJSON() {
    const { gameOptions: options, state, version, round, rematch, forfeited, started } = this;
    return { ...super.toJSON(), options, state, version, round, rematch, forfeited, started };
  }

  resume() {
    this.scheduleAuto();
    this.scheduleTick();
  }

  dispose() {
    clearTimeout(this.autoTimer);
    clearTimeout(this.tickTimer);
  }

  // 有人弃局之后房间锁定，不再接新人。
  get canJoin() { return !this.full && this.forfeited === null; }
  joined() {
    if (this.full) this.started = true;
    this.pushAll();
    this.scheduleAuto();
  }

  // 主动退出，或者掉线超时没回来（掉线期间座位一直留着；对局结束后也保留，刷新一下页面不该丢掉「再来一局」）。
  leave(player) {
    this.forfeit(player.seat);
    super.leave(player);
    this.rematch = null;                  // 有人离开，没有可以提议的对象了
    this.pushAll();
  }

  message(player, type, payload) {
    if (type === 'action') this.handleAction(player, payload);
    else if (type === 'rematch') this.handleRematch(player, payload);
    else if (type === 'rematch-clear') this.clearRematch(player);
    else super.message(player, type, payload);
  }

  // 状态往前走了一步：版本号 +1，广播，存盘。
  advance(state) {
    this.state = state;
    this.version += 1;
    this.pushAll();
    this.io.save();
  }

  // 有人离开（主动退出或掉线超时）且对局未结束：两人对弈 → 对方获胜；多人局或组队局没法判谁赢 → 本局作废。房间锁定不再接新人。
  forfeit(seat) {
    if (!this.started || this.result().over) return;
    this.forfeited = seat;
    this.dispose();
  }

  result() {
    if (this.forfeited !== null) {
      const { teamGame } = this.adapter;   // 可以是常量，也可以按对局状态决定（扫雷的合作玩法）
      const team = typeof teamGame === 'function' ? teamGame(this.state) : teamGame;
      if (this.seatCount === 2 && !team) return { over: true, winner: 1 - this.forfeited, reason: 'forfeit' };
      return { over: true, winner: null, reason: 'abandoned' };
    }
    return this.adapter.result(this.state);
  }

  handleAction(player, action) {
    const { seat } = player, reject = (message) => this.io.send(player, 'reject', { message });
    if (!this.full) return reject('其他玩家还没到齐');
    if (this.result().over) return reject('本局已结束');
    if (!this.adapter.canAct(this.state, seat)) return reject(this.adapter.cantAct?.(this.state, seat) ?? '还没轮到你');
    let next;
    try {
      next = this.adapter.apply(this.state, seat, action, Date.now());
    } catch {
      next = { ok: false, message: '无法识别的操作' };   // 客户端传来的东西不可信，核心抛错也只当作被拒绝
    }
    if (!next.ok) return next.silent ? undefined : reject(next.message || '非法操作');
    this.advance(next.state);
    this.resume();
  }

  // 带计时的游戏（适配器有 timer / tick）：到点自动推进一步（比如躲藏时间到了、瞄准超时），推完再排下一次。
  scheduleTick() {
    clearTimeout(this.tickTimer);
    this.tickTimer = null;
    if (!this.adapter.timer || this.result().over) return;
    const wait = this.adapter.timer(this.state, Date.now());
    if (wait === null || wait === undefined) return;
    this.tickTimer = setTimeout(() => {
      this.tickTimer = null;
      if (this.result().over) return;
      let next = null;
      try { next = this.adapter.tick(this.state, Date.now()); } catch { /* 出错就当这次没推进 */ }
      if (next?.ok) this.advance(next.state);
      this.scheduleTick();
    }, Math.max(0, wait) + 5);
  }

  // 电脑代打：轮到没有真人的座位时，隔一会儿由适配器的 auto 走一步，直到轮回真人（auto 返回 null）或对局结束。
  scheduleAuto() {
    clearTimeout(this.autoTimer);
    this.autoTimer = null;
    if (!this.adapter.auto || this.result().over || !this.full) return;
    this.autoTimer = setTimeout(() => {
      this.autoTimer = null;
      if (this.result().over) return;
      let next = null;
      try { next = this.adapter.auto(this.state); } catch { /* 电脑出错就当它这步没走，别拖垮房间 */ }
      if (!next?.ok) return;
      this.advance(next.state);
      this.scheduleAuto();
    }, botDelay());
  }

  // 再来一局：对局结束后任意一方提议，另一方同意才开始。swap=true 表示交换先后手（座位对调）。
  // 双方提议不一致（一方想原座位、一方想换边）时，后提的覆盖先提的，由先提的一方决定是否同意。
  // 三人及以上：不换边，所有人都点同意才开始（agreed 记着谁已经同意）。
  handleRematch(player, message) {
    const { seat } = player, reject = (text) => this.io.send(player, 'reject', { message: text });
    if (!this.result().over || this.forfeited !== null) return reject('这一局还没结束，或者有人已经离开');
    if (!this.full) return reject('有人已经离开了');
    if (this.seatCount > 2) {
      const agreed = new Set(this.rematch?.agreed ?? []).add(seat);
      if (agreed.size >= this.seatCount) return this.startRound(false);
      return this.propose({ seat: this.rematch?.seat ?? seat, swap: false, agreed: [...agreed] });
    }
    const swap = message?.swap === true;
    if (this.rematch && this.rematch.seat !== seat && this.rematch.swap === swap) return this.startRound(swap);
    this.propose({ seat, swap });
  }

  propose(rematch) {
    this.rematch = rematch;
    this.pushAll();
    this.io.save();
  }

  // 提议者自己取消 → 悄悄撤掉；其他人拒绝 → 撤掉并告诉大家。
  clearRematch({ seat }) {
    if (!this.rematch) return;
    const proposer = this.rematch.seat;
    this.propose(null);
    if (proposer === seat) return;
    const two = this.seatCount === 2;
    for (const other of this.players) {
      if (two ? other.seat === proposer : other.seat !== seat) this.io.send(other, 'notice', { text: two ? '对手拒绝了再来一局' : '有人拒绝了再来一局' });
    }
  }

  startRound(swap) {
    this.round += 1;
    this.rematch = null;
    if (swap && this.seatCount === 2) for (const player of this.players) player.seat = 1 - player.seat;
    this.advance(this.adapter.init({ ...this.gameOptions, seed: newSeed() }));
    this.resume();
  }

  stateFor({ seat }) {
    return {
      game: this.adapter.id, code: this.code, version: this.version, round: this.round, rematch: this.rematch, seat, seats: this.seatStates(),
      view: this.adapter.view(this.state, seat, Date.now()), result: this.result()
    };
  }
}
