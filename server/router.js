// 联机入口：校验来源、分配房间码，把 WebSocket 升级请求交给对应房间的 Durable Object（绑定名 ROOMS）。
//   /api/room?op=create&game=…&options={…}   开房
//   /api/room?op=join&game=…&code=123456     凭房间码加入
//   /api/room?op=resume&code=123456&token=…  断线后回到自己的座位
const CODE = /^\d{6}$/;
const newCode = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');

// 只接受同域页面发起的连接；ALLOWED_ORIGINS='*'（只用于本地开发，页面和服务不在一个端口）表示不限制。
export function originAllowed(request, rule) {
  if (rule === '*') return true;
  try { return new URL(request.headers.get('origin')).host === new URL(request.url).host; } catch { return false; }
}

export async function handleRoom(request, env) {
  if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('这里只接受 WebSocket 连接', { status: 426 });
  if (!originAllowed(request, env.ALLOWED_ORIGINS)) return new Response(null, { status: 403 });
  if (!env.ROOMS) return new Response('尚未绑定房间服务', { status: 503 });
  const query = new URL(request.url).searchParams, op = query.get('op');
  const open = (code) => {
    query.set('code', code);
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(new Request(`https://room/?${query}`, request));
  };
  if (op === 'create') {
    for (let i = 0; i < 8; i++) {
      const response = await open(newCode());
      if (response.status !== 409) return response;   // 409：这个房间码正有人用，换一个
    }
    return new Response(null, { status: 503 });
  }
  if ((op === 'join' || op === 'resume') && CODE.test(query.get('code'))) return open(query.get('code'));
  return new Response(null, { status: 400 });
}
