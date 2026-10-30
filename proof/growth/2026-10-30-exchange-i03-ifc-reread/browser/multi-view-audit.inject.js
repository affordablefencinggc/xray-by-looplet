// multi-view-audit: floats a draggable, red-outlined device frame over the current page showing the SAME page at
// phone or tablet size, so desktop and device layouts can be seen at once. Look-only: it only adds this overlay.
// Run again to bring it back; window.__mva.close() removes it. Same-origin pages only (the frame loads location.href).
(() => {
  const ID = '__multi_view_audit';
  document.getElementById(ID)?.remove();

  const DEVICES = {
    phone: { label: 'Phone', w: 390, h: 844 },
    tablet: { label: 'Tablet', w: 820, h: 1180 },
  };
  const state = { device: 'phone', landscape: false, minimized: false, x: null, y: 16 };
  try { Object.assign(state, JSON.parse(sessionStorage.getItem(ID) || '{}')) } catch { /* private mode */ }
  const save = () => { try { sessionStorage.setItem(ID, JSON.stringify(state)) } catch { /* ignore */ } };

  const root = document.createElement('div');
  root.id = ID;
  root.style.cssText = 'position:fixed;z-index:2147483647;top:0;left:0;font:600 12px/1.2 system-ui,sans-serif;' +
    'background:#fff;border:3px solid #dc2626;border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.35);overflow:hidden;' +
    'display:flex;flex-direction:column;user-select:none;';

  const bar = document.createElement('div');
  bar.style.cssText = 'display:flex;align-items:center;gap:6px;padding:6px 8px;background:#dc2626;color:#fff;cursor:move;';
  const title = document.createElement('span');
  title.style.cssText = 'flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
  const btn = (text, tip, onClick) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = text; b.title = tip;
    b.style.cssText = 'all:unset;cursor:pointer;padding:2px 7px;border-radius:6px;background:rgba(255,255,255,.18);color:#fff;font:inherit;';
    b.addEventListener('mousedown', (e) => e.stopPropagation());
    b.addEventListener('pointerdown', (e) => e.stopPropagation()); // a button press never starts a drag
    b.addEventListener('click', onClick);
    return b;
  };
  const deviceBtn = btn('', 'Switch phone / tablet', () => { state.device = state.device === 'phone' ? 'tablet' : 'phone'; layout(); });
  const rotateBtn = btn('⟲', 'Rotate', () => { state.landscape = !state.landscape; layout(); });
  // Minimise to just the red title bar (click again, or double-click the bar, to restore).
  const minBtn = btn('▁', 'Minimise / restore', () => { state.minimized = !state.minimized; layout(); });
  const reloadBtn = btn('↻', 'Reload this view', () => { frame.src = location.href; });
  const closeBtn = btn('✕', 'Close', () => api.close());
  bar.append(title, minBtn, deviceBtn, rotateBtn, reloadBtn, closeBtn);
  bar.addEventListener('dblclick', () => { state.minimized = !state.minimized; layout(); });

  const viewport = document.createElement('div');
  viewport.style.cssText = 'position:relative;overflow:hidden;background:#f1f5f9;';
  const frame = document.createElement('iframe');
  frame.src = location.href;
  frame.title = 'Multi-view audit device frame';
  frame.style.cssText = 'border:0;display:block;transform-origin:0 0;background:#fff;';
  viewport.append(frame);
  root.append(bar, viewport);
  document.body.append(root);

  function layout() {
    const d = DEVICES[state.device];
    const w = state.landscape ? d.h : d.w;
    const h = state.landscape ? d.w : d.h;
    // Real CSS size inside the frame (media queries see the true device width); scaled to fit the screen.
    const maxW = Math.max(240, window.innerWidth * 0.45);
    const maxH = Math.max(240, window.innerHeight - 70);
    const scale = Math.min(1, maxW / w, maxH / h);
    frame.style.width = w + 'px';
    frame.style.height = h + 'px';
    frame.style.transform = `scale(${scale})`;
    viewport.style.width = Math.round(w * scale) + 'px';
    viewport.style.height = Math.round(h * scale) + 'px';
    // Minimised: hide the device view but keep the bar at the same width, so it stays easy to grab and restore.
    viewport.style.display = state.minimized ? 'none' : '';
    root.style.width = Math.round(w * scale) + 6 + 'px';
    minBtn.textContent = state.minimized ? '▢' : '▁';
    minBtn.title = state.minimized ? 'Restore' : 'Minimise';
    title.textContent = `${d.label} ${w}×${h}${scale < 1 ? ` · ${Math.round(scale * 100)}%` : ''}${state.minimized ? ' · minimised' : ''}`;
    deviceBtn.textContent = state.device === 'phone' ? 'Tablet' : 'Phone';
    if (state.x === null) state.x = window.innerWidth - Math.round(w * scale) - 30;
    clamp();
    save();
  }
  function clamp() {
    const r = root.getBoundingClientRect();
    state.x = Math.min(Math.max(0, state.x), Math.max(0, window.innerWidth - r.width));
    state.y = Math.min(Math.max(0, state.y), Math.max(0, window.innerHeight - 40));
    root.style.transform = `translate(${state.x}px, ${state.y}px)`;
  }

  // Drag by the title bar (pointer events so it works with mouse, pen and touch).
  let drag = null;
  bar.addEventListener('pointerdown', (e) => {
    drag = { dx: e.clientX - state.x, dy: e.clientY - state.y };
    bar.setPointerCapture(e.pointerId);
    frame.style.pointerEvents = 'none';
  });
  bar.addEventListener('pointermove', (e) => {
    if (!drag) return;
    state.x = e.clientX - drag.dx; state.y = e.clientY - drag.dy; clamp();
  });
  const endDrag = () => { if (drag) { drag = null; frame.style.pointerEvents = ''; save(); } };
  bar.addEventListener('pointerup', endDrag);
  bar.addEventListener('pointercancel', endDrag);
  window.addEventListener('resize', layout);

  // Keep the frame on the same page when the main page navigates (single-page apps).
  let lastHref = location.href;
  const follow = setInterval(() => {
    if (location.href !== lastHref) { lastHref = location.href; frame.src = location.href; }
  }, 800);

  const api = {
    phone() { state.device = 'phone'; layout(); },
    tablet() { state.device = 'tablet'; layout(); },
    rotate() { state.landscape = !state.landscape; layout(); },
    minimize() { state.minimized = true; layout(); },
    restore() { state.minimized = false; layout(); },
    moveTo(x, y) { state.x = x; state.y = y; clamp(); save(); },
    reload() { frame.src = location.href; },
    close() { clearInterval(follow); window.removeEventListener('resize', layout); root.remove(); delete window.__mva; },
    state: () => ({ ...state, frameUrl: frame.src }),
  };
  window.__mva = api;
  layout();
  return `multi-view audit on: ${title.textContent}`;
})();
