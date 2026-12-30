/** 背景只是装饰，超时或解码失败时继续用后备画面。返回取消函数。 */
export function loadImage(src, ready) {
  const image = new Image()
  let open = true
  function cancel() {
    open = false
    window.clearTimeout(timer)
    image.onerror = null
    image.onload = null
  }
  function accept() {
    if (!open) return
    cancel()
    ready(image)
  }
  const timer = window.setTimeout(cancel, 4500)
  image.onerror = cancel
  if (!image.decode) image.onload = accept
  image.src = src
  if (image.decode) void image.decode().then(accept, cancel)
  return cancel
}

export function drawCover(ctx, image, w, h) {
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight)
  const sw = w / scale
  const sh = h / scale
  ctx.drawImage(image, (image.naturalWidth - sw) / 2, (image.naturalHeight - sh) / 2, sw, sh, 0, 0, w, h)
}
