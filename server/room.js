// 房间的公共部分：座位、在线状态、广播。不碰 WebSocket、存储和 Cloudflare 的东西——那些由 room-object.js 通过 io 提供：
//   io.send(player, type, payload)  发给这个玩家（不在线就丢掉）
//   io.save()                       状态变了，稍后存盘
// 玩家：{ token, seat, offlineAt }，token 只有本人知道（重连凭证），offlineAt 为 null 表示在线。
export class Room {
  constructor(io, { code, game, players = [] }) {
    Object.assign(this, { io, code, game, players });
    this.closed = false;           // 房间已经没有意义（比如中继房间的房主走了），由外壳负责关掉
  }

  get full() { return this.players.length >= this.seatCount; }
  playerAt(seat) { return this.players.find((p) => p.seat === seat); }
  seatStates() {
    return Array.from({ length: this.seatCount }, (_, seat) => {
      const player = this.playerAt(seat);
      return !player ? 'empty' : player.offlineAt === null ? 'online' : 'offline';
    });
  }

  // 坐到最靠前的空位。能不能进（满员、锁定）由外壳先用 canJoin 判断。
  get canJoin() { return !this.full; }
  join(token) {
    const seat = this.seatStates().indexOf('empty');
    const player = { token, seat, offlineAt: null };
    this.players.push(player);
    return player;
  }
  joined() { this.pushAll(); }
  drop(player, now) { player.offlineAt = now; this.pushAll(); }
  back(player) { player.offlineAt = null; this.pushAll(); }
  leave(player) { this.players = this.players.filter((p) => p !== player); }

  message(player, type) { if (type === 'sync') this.push(player); }
  pushAll() { for (const player of this.players) this.push(player); }
  push(player) { this.io.send(player, 'state', this.stateFor(player)); }

  resume() {}                      // 从存储里恢复之后：把计时器重新排上
  dispose() {}
  toJSON() { return { code: this.code, game: this.game, players: this.players }; }
}
