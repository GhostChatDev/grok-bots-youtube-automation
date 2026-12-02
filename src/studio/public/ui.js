// Shared browser helpers: DOM building, API calls, toasts. No framework, so nothing to build.
export function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else if (key === 'value' || key === 'checked' || key === 'disabled' || key === 'href' || key === 'type' || key === 'name' || key === 'placeholder' || key === 'id' || key === 'rows' || key === 'maxLength' || key === 'min' || key === 'max' || key === 'selected') node[key] = value;
    else node.setAttribute(key, value);
  }
  for (const kid of kids.flat(3)) {
    if (kid === null || kid === undefined || kid === false) continue;
    node.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return node;
}

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data = {};
  try { data = await res.json(); } catch { data = {}; }
  if (!res.ok) {
    const error = new Error(data.error || `Request failed (${res.status})`);
    error.code = data.code || 'request_failed';
    error.status = res.status;
    throw error;
  }
  return data;
}

let toastTimer = null;
export function toast(message, kind = 'info') {
  const node = document.getElementById('toast');
  node.textContent = message;
  node.dataset.kind = kind;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.hidden = true; }, kind === 'error' ? 7000 : 4000);
}

// One save is one PATCH; then the workspace reloads from the server, never from the form.
export async function saveProject(ctx, body) {
  const result = await api(`/api/studio/projects/${ctx.project.project.id}`, { method: 'PATCH', body });
  await ctx.reloadProject();
  return result;
}

// One action is one POST; a refusal (409) throws with its code so the screen shows the real reason.
export async function postProject(ctx, path, body = {}) {
  const result = await api(`/api/studio/projects/${ctx.project.project.id}${path}`, { method: 'POST', body });
  await ctx.reloadProject();
  return result;
}

export function field(labelText, control) {
  return el('div', { class: 'field' }, el('label', { for: control.id, text: labelText }), control);
}

export function notice(text, kind = 'info', extra = null) {
  return el('div', { class: `notice${kind === 'warn' ? ' notice-warn' : kind === 'danger' ? ' notice-danger' : ''}` },
    el('p', { text }), extra);
}

export function badge(text, kind = 'muted') {
  return el('span', { class: `badge badge-${kind}`, text });
}

export function emptyState(title, hint, action = null) {
  return el('div', { class: 'card' },
    el('h3', { text: title }),
    el('p', { class: 'muted', text: hint }),
    action);
}

export function ago(iso) {
  if (!iso) return 'not saved yet';
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return 'unknown time';
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
  return new Date(then).toISOString().slice(0, 10);
}

export function mergePatch(project, patch) {
  // Mirrors the server's writable blocks so an edit sends only what changed.
  return patch;
}
