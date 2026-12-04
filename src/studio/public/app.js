// Ghost Video Agent — page shell, mode badge and router.
// Routes: #/dashboard, #/create, #/settings, #/project/<id>/<tab>. No framework and no build step.
import { el, api, toast } from './ui.js';
import { renderDashboard, renderCreate, renderSettings } from './views.js';
import { renderProject } from './project.js';

const VIEWS = {
  dashboard: { title: 'Dashboard', render: renderDashboard },
  create: { title: 'Create project', render: renderCreate },
  settings: { title: 'Mode & integrations', render: renderSettings },
};

const main = document.getElementById('main');
const crumb = document.getElementById('crumb');
const badgeEl = document.getElementById('mode-badge');
const nav = document.querySelector('.nav');
const sidebar = document.getElementById('sidebar');
const menuBtn = document.getElementById('menu-btn');

const ctx = {
  state: null,
  project: null,
  navigate,
  refresh,
  reloadProject,
  setMode: paintMode,
  // Re-draws the current screen from the server after a mutation, so a tab
  // never shows stale lists. Defined after route below (hoisted function).
  render: () => route(),
};

// The mode badge and the sidebar card always show the server's own answer, never a guess.
export function paintMode(state) {
  const demo = state?.settings?.demoMode !== false;
  badgeEl.textContent = demo ? 'Demo mode' : 'Connected mode';
  badgeEl.className = `badge ${demo ? 'badge-demo' : 'badge-live'}`;
  badgeEl.title = demo
    ? 'Demo mode: mock adapters only. No paid generation, nothing published, no comments sent.'
    : 'Connected mode: only integrations that report connected are allowed to run.';
  const pause = state?.settings?.pause || {};
  const card = document.getElementById('mode-card');
  if (!card) return;
  card.replaceChildren(
    el('p', { class: 'mode-title', text: demo ? 'Demo mode' : 'Connected mode' }),
    el('p', { class: 'muted small', text: demo ? 'Mock adapters only. Nothing is generated, published or sent.' : 'Only connected integrations run, and only after approval.' }),
    el('p', { class: 'muted small', text: `Publishing paused: ${pause.publishing ? 'yes' : 'no'} · Replies paused: ${pause.replies ? 'yes' : 'no'}` }),
    el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => navigate('#/settings') }, 'Mode & integrations'),
  );
}

function setNav(view) {
  for (const button of nav.querySelectorAll('[data-view]')) {
    if (button.dataset.view === view) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
}

function closeMenu() {
  delete sidebar.dataset.open;
  menuBtn.setAttribute('aria-expanded', 'false');
}

function navigate(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

async function refresh() {
  ctx.state = await api('/api/studio/state');
  paintMode(ctx.state);
  return ctx.state;
}

async function reloadProject() {
  if (!ctx.projectId) return null;
  ctx.project = await api(`/api/studio/projects/${ctx.projectId}`);
  return ctx.project;
}

function parseRoute() {
  const clean = (location.hash || '').replace(/^#\/?/, '');
  const parts = clean.split('/').filter(Boolean);
  if (parts[0] === 'project' && parts[1]) return { view: 'project', id: parts[1], tab: parts[2] || 'overview' };
  return { view: VIEWS[parts[0]] ? parts[0] : 'dashboard' };
}

async function route() {
  const { view, id, tab } = parseRoute();
  closeMenu();
  main.replaceChildren(el('p', { class: 'muted', text: 'Loading…' }));
  try {
    paintMode(await api('/api/studio/settings').then(settings => ({ settings })));
    if (view === 'project') {
      ctx.projectId = id;
      setNav('dashboard');
      ctx.project = await api(`/api/studio/projects/${id}`);
      crumb.textContent = ctx.project.project?.title || 'Project';
      main.replaceChildren(renderProject(ctx, id, tab));
      return;
    }
    ctx.projectId = '';
    setNav(view);
    crumb.textContent = VIEWS[view].title;
    ctx.state = await api('/api/studio/state');
    main.replaceChildren(VIEWS[view].render(ctx));
  } catch (error) {
    const missing = error.status === 404;
    main.replaceChildren(el('div', { class: 'notice notice-warn', role: 'alert' },
      el('p', { text: missing ? 'That project was not found on this machine.' : `This screen could not load: ${error.message}` }),
      el('button', { class: 'btn', type: 'button', onclick: () => navigate('#/dashboard') }, 'Back to dashboard')));
  }
}

menuBtn.addEventListener('click', () => {
  // The stylesheet opens the drawer on [data-open="true"].
  const open = sidebar.dataset.open !== 'true';
  sidebar.dataset.open = open ? 'true' : 'false';
  menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
});
nav.addEventListener('click', event => {
  const button = event.target.closest('[data-view]');
  if (button) navigate(`#/${button.dataset.view}`);
});
window.addEventListener('hashchange', route);

api('/api/studio/state')
  .then(state => { ctx.state = state; paintMode(state); })
  .catch(() => { badgeEl.textContent = 'Mode unknown'; badgeEl.className = 'badge badge-warn'; })
  .finally(route);
