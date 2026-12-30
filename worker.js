import { d1Store as activityStore, handleActivity, handleAdminActivity } from './activity-core.js';
import { d1Store as scoreStore, handlePlayer, handleScores } from './leaderboard-core.js';
import { d1Store as saveStore, handleMonopolySaves } from './monopoly-saves-core.js';
import { d1Store as prefsStore, handlePrefs } from './prefs-core.js';
import { d1Store as recentStore, handleRecent } from './recent-core.js';
import { handleRoom } from './server/router.js';

export { GameRoom } from './server/room-object.js';

// 整个站点是一个 Cloudflare Worker（配置见 wrangler.jsonc）：页面和素材由静态资源直接返回，不经过这里；
// 只有 /api/* 进来。数据接口共用一个 D1（绑定名 DB），联机房间是 Durable Object（绑定名 ROOMS）。
const DATA = {
  '/api/scores': (request, env) => handleScores(request, scoreStore(env.DB)),                  // 榜单：GET 取榜，POST 提交成绩
  '/api/player': (request, env) => handlePlayer(request, scoreStore(env.DB)),                  // 身份：预览、同步改名
  '/api/prefs': (request, env) => handlePrefs(request, prefsStore(env.DB)),                    // 游戏设置
  '/api/recent': (request, env) => handleRecent(request, recentStore(env.DB)),                 // 最近常玩
  '/api/activity': (request, env) => handleActivity(request, activityStore(env.DB)),           // 游玩心跳
  '/api/admin/activity': (request, env) => handleAdminActivity(request, activityStore(env.DB), env.ADMIN_TOKEN),   // 看板 /ops.html，要带 ADMIN_TOKEN
  '/api/monopoly-saves': (request, env) => handleMonopolySaves(request, saveStore(env.DB))     // 大富翁云存档
};
const fail = (status, error) => Response.json({ error }, { status, headers: { 'cache-control': 'no-store' } });

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/room') return handleRoom(request, env);
    if (!Object.hasOwn(DATA, pathname)) return fail(404, '没有这个接口');
    if (!env.DB) return fail(503, '尚未配置数据库');
    return DATA[pathname](request, env);
  }
};
