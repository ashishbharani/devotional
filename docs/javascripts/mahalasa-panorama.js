(() => {
  'use strict';
  const root = document.getElementById('mahalasa-sphere');
  if (!root) return;

  const view = root.querySelector('section');
  const canvas = root.querySelector('canvas');
  const open = root.querySelector('[data-open]');
  const close = root.querySelector('[data-close]');
  const message = root.querySelector('[data-message]');
  const angles = { left: [-24, 0], right: [24, 0], up: [0, 16], down: [0, -16] };
  const initial = [92, 3];
  let yaw = initial[0], pitch = initial[1];
  let render;

  // Draw on explicit input only. Perspective sampling works without a GPU,
  // external libraries, sensors, a continuous frame loop or animation.
  function initialize(image, context) {
    const source = document.createElement('canvas');
    source.width = 2048;
    source.height = 1024;
    const sampler = source.getContext('2d', { willReadFrequently: true });
    if (!sampler) throw new Error('No panorama sampler available');
    sampler.drawImage(image, 0, 0, source.width, source.height);
    const pixels = sampler.getImageData(0, 0, source.width, source.height).data;
    const width = canvas.width, height = canvas.height;
    const result = context.createImageData(width, height);
    const [sw, sh] = [source.width, source.height];
    const x = Float32Array.from({length: width}, (_, col) => (2 * (col + .5) / width - 1) * 1.09);
    const y = Float32Array.from({length: height}, (_, row) => (1 - 2 * (row + .5) / height) * .68);
    return () => {
      const a = yaw * Math.PI / 180;
      const r = pitch * Math.PI / 180;
      const cp = Math.cos(r), sp = Math.sin(r);
      let offset = 0;
      for (let row = 0; row < height; row++) {
        const dy = y[row] * cp + sp;
        const dz = cp - y[row] * sp;
        for (let col = 0; col < width; col++) {
          const dx = x[col];
          const longitude = Math.atan2(dx, dz) + a;
          const latitude = Math.atan2(dy, Math.hypot(dx, dz));
          const u = ((Math.floor((longitude / (2 * Math.PI) + .5) * sw) % sw) + sw) % sw;
          const v = Math.min(sh - 1, Math.max(0, Math.floor((.5 - latitude / Math.PI) * sh)));
          const i = (u + sw * v) * 4;
          result.data[offset++] = pixels[i];
          result.data[offset++] = pixels[i + 1];
          result.data[offset++] = pixels[i + 2];
          result.data[offset++] = 255;
        }
      }
      context.putImageData(result, 0, 0);
    };
  }

  function setDirection(direction) {
    if (!render || view.hidden) return;
    if (direction === 'reset') [yaw, pitch] = initial;
    else {
      const step = angles[direction];
      if (!step) return;
      yaw = (yaw + step[0] + 360) % 360;
      pitch = Math.max(-76, Math.min(76, pitch + step[1]));
    }
    render();
  }

  function hide(reason) {
    view.hidden = true;
    message.textContent = reason;
    open.focus();
  }

  open.addEventListener('click', async () => {
    if (open.disabled || !view.hidden) return;
    open.disabled = true;
    try {
      if (!render) {
        const context = canvas.getContext('2d', { alpha: false });
        if (!context) throw new Error('No suitable viewer available');
        message.textContent = 'Loading the 360° photograph…';
        const image = new Image();
        image.src = root.dataset.image;
        await image.decode();
        render = initialize(image, context);
      }
      message.textContent = '';
      view.hidden = false;
      render();
      canvas.focus();
    } catch {
      view.hidden = true;
      message.textContent = 'The 360° view could not open. The still photograph is available above.';
    } finally {
      open.disabled = false;
      if (view.hidden) open.focus();
    }
  });
  close.addEventListener('click', () => hide('360° view closed.'));
  root.addEventListener('click', e => {
    const target = e.target.closest('button[data-look]');
    if (target) setDirection(target.dataset.look);
  });
  canvas.addEventListener('keydown', e => {
    const key = {ArrowLeft:'left', ArrowRight:'right', ArrowUp:'up', ArrowDown:'down', Home:'reset'}[e.key];
    if (key) { e.preventDefault(); setDirection(key); }
    if (e.key === 'Escape') { e.preventDefault(); hide('360° view closed.'); }
  });
  open.hidden = false;
})();
