// Dashboard, Create and Mode screens. Every number shown comes from the API, never invented.
import { el, api, toast, field, notice, badge, emptyState, ago } from './ui.js';

const STAGE_LABEL = {
  idea: 'Idea', research: 'Research', script: 'Script and shot list', media: 'Media',
  edit: 'Video edit', review: 'Review', publish: 'Publish', community: 'Community', analytics: 'Analytics',
};

function modeBanner(settings) {
  const demo = settings.demoMode;
  return el('div', { class: `banner ${demo ? 'banner-demo' : 'banner-live'}` },
    el('div', { class: 'banner-text' },
      el('strong', { text: demo ? 'Demo mode is on' : 'Demo mode is off' }),
      el('p', { text: demo
        ? 'No provider is called and nothing is published or sent. Generated media is simulated and labelled. Publishing and comment sends are refused by the server.'
        : 'Demo adapters are off, but no real integration is connected in this build. Publishing and comment sends still stop at the approval gate with a clear "not connected" reason.' })),
    badge(demo ? 'Demo' : 'No real integration connected', demo ? 'demo' : 'muted'));
}

export function renderDashboard(ctx) {
  const { state } = ctx;
  const { projects = [], activity = [], settings } = state;
  const main = el('div', { class: 'stack' });

  main.append(el('div', { class: 'section-head' },
    el('div', null, el('h2', { text: 'Dashboard' }),
      el('p', { class: 'muted', text: 'Every project, the stage it is on, and the next thing to do.' })),
    el('button', { class: 'btn btn-primary', type: 'button', onclick: () => ctx.navigate('#/create'), text: 'New project' })));

  main.append(modeBanner(settings));

  main.append(el('div', { class: 'stats' },
    stat('Projects', String(projects.length)),
    stat('Approved to publish', String(projects.filter(p => p.approval === 'approved').length)),
    stat('Scripts approved', String(projects.filter(p => p.scriptApproval === 'approved').length)),
    stat('Open reply drafts', String(projects.reduce((sum, p) => sum + (p.openComments || 0), 0)))));

  const list = el('section', { class: 'card' }, el('h3', { text: 'Projects' }));
  if (!projects.length) {
    list.append(emptyState('No projects yet', 'Create a project to start the flow: idea, research, script, media, review, publish, community.',
      el('button', { class: 'btn btn-primary', type: 'button', onclick: () => ctx.navigate('#/create'), text: 'Create the first project' })));
  } else {
    const table = el('div', { class: 'table-wrap' },
      el('table', { class: 'table' },
        el('thead', null, el('tr', null,
          el('th', { text: 'Project' }), el('th', { text: 'Stage' }), el('th', { text: 'Platforms' }),
          el('th', { text: 'Script' }), el('th', { text: 'Approval' }), el('th', { text: 'Updated' }), el('th', { text: '' }))),
        el('tbody', null, projects.map(project => el('tr', null,
          el('td', null, el('strong', { text: project.title || 'Untitled project' }),
            el('div', { class: 'muted small', text: `${project.targetSeconds || 30}s target` })),
          el('td', null, badge(STAGE_LABEL[project.stage] || project.stage, 'muted')),
          el('td', { text: (project.platforms || []).map(p => (p === 'youtube_shorts' ? 'YouTube Shorts' : 'TikTok')).join(', ') || 'none yet' }),
          el('td', null, badge(project.scriptApproval === 'approved' ? 'approved' : project.scriptApproval || 'not approved', project.scriptApproval === 'approved' ? 'live' : 'muted')),
          el('td', null, badge(project.approval === 'approved' ? 'approved' : 'not approved', project.approval === 'approved' ? 'live' : 'muted')),
          el('td', { class: 'muted', text: ago(project.updatedAt) }),
          el('td', null, el('button', { class: 'btn btn-small', type: 'button', text: 'Open', onclick: () => ctx.navigate(`#/project/${project.id}/overview`) })))))));
    list.append(table);
  }
  main.append(list);

  const next = el('section', { class: 'card' }, el('h3', { text: 'Next actions' }));
  const actions = projects.flatMap(project => (project.nextActions || []).map(action => ({ project, action })));
  if (!actions.length) next.append(el('p', { class: 'muted', text: 'No open action is recorded. Open a project to move it forward.' }));
  else next.append(el('ul', { class: 'list' }, actions.slice(0, 8).map(({ project, action }) => el('li', { class: 'item' },
    el('div', { class: 'item-head' }, el('span', { class: 'item-title', text: project.title || 'Untitled project' }), el('span', { class: 'item-meta', text: STAGE_LABEL[project.stage] || project.stage })),
    el('p', { text: action }),
    el('button', { class: 'btn btn-small', type: 'button', text: 'Open project', onclick: () => ctx.navigate(`#/project/${project.id}/overview`) })))));
  main.append(next);

  const act = el('section', { class: 'card' }, el('h3', { text: 'Recent activity' }));
  if (!activity.length) act.append(el('p', { class: 'muted', text: 'Nothing saved yet. Activity appears here after the first save.' }));
  else act.append(el('ul', { class: 'list' }, activity.map(entry => el('li', { class: 'item' },
    el('div', { class: 'item-head' }, el('span', { class: 'item-title', text: entry.action.replace(/_/g, ' ') }), el('span', { class: 'item-meta', text: ago(entry.createdAt) })),
    entry.detail ? el('p', { class: 'muted small', text: entry.detail }) : null))));
  main.append(act);
  return main;
}

function stat(label, value) {
  return el('div', { class: 'stat' }, el('span', { class: 'stat-value', text: value }), el('span', { class: 'stat-label', text: label }));
}

export function renderCreate(ctx) {
  const values = { idea: '', audience: '', tone: 'Clear and friendly', topic: '', targetSeconds: 30, platforms: ['youtube_shorts'] };
  const status = el('p', { class: 'muted', text: '' });

  const idea = el('textarea', { id: 'idea', rows: 3, maxLength: 2000, placeholder: 'The original idea, in your own words. Example: why a tyre shop should check torque yourself.' });
  const audience = el('input', { id: 'audience', type: 'text', maxLength: 200, placeholder: 'Example: home mechanics in Canada' });
  const topic = el('input', { id: 'topic', type: 'text', maxLength: 200, placeholder: 'Example: winter tyre torque check' });
  const tone = el('input', { id: 'tone', type: 'text', maxLength: 120, value: values.tone });
  const length = el('select', { id: 'length' }, ...[15, 30, 45, 60].map(seconds => el('option', { value: String(seconds), text: `${seconds} seconds`, selected: seconds === 30 })));
  const platformBox = el('fieldset', { class: 'checks' }, el('legend', { text: 'Target platforms' }),
    checkbox('platform-tiktok', 'TikTok', false), checkbox('platform-youtube', 'YouTube Shorts', true));

  const form = el('form', { class: 'card form' },
    el('h3', { text: 'New project' }),
    field('Idea', idea), field('Audience', audience), field('Topic', topic),
    el('div', { class: 'field-row' }, field('Tone', tone), field('Target length', length)),
    platformBox,
    notice('Creating a project saves it on this machine only. Nothing is sent to a platform.', 'info'),
    el('div', { class: 'row' },
      el('button', { class: 'btn btn-primary', type: 'submit', text: 'Create project' }),
      el('button', { class: 'btn', type: 'button', text: 'Back to dashboard', onclick: () => ctx.navigate('#/dashboard') })),
    status);

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    const platforms = [];
    if (form.querySelector('#platform-tiktok').checked) platforms.push('tiktok');
    if (form.querySelector('#platform-youtube').checked) platforms.push('youtube_shorts');
    if (!idea.value.trim()) { status.textContent = 'Write the idea first.'; idea.focus(); return; }
    if (!platforms.length) { status.textContent = 'Choose TikTok, YouTube Shorts, or both.'; return; }
    button.disabled = true;
    status.textContent = 'Saving…';
    try {
      const created = await api('/api/studio/projects', { method: 'POST', body: {
        title: topic.value.trim() || idea.value.trim().slice(0, 60), stage: 'idea',
        brief: { idea: idea.value.trim(), audience: audience.value.trim(), topic: topic.value.trim(), tone: tone.value.trim(), targetSeconds: Number(length.value), platforms },
      } });
      toast('Project created and saved.', 'ok');
      await ctx.refresh();
      ctx.navigate(`#/project/${created.project.id}/overview`);
    } catch (error) {
      status.textContent = `Could not create the project: ${error.message}`;
      toast(error.message, 'error');
    } finally { button.disabled = false; }
  });

  return el('div', { class: 'stack' },
    el('div', { class: 'section-head' }, el('div', null, el('h2', { text: 'Create project' }),
      el('p', { class: 'muted', text: 'Step 1 of the flow. Everything after it stays editable.' }))),
    form);
}

function checkbox(id, label, checked) {
  return el('label', { class: 'check', for: id }, el('input', { id, type: 'checkbox', checked }), el('span', { text: label }));
}

export function renderSettings(ctx) {
  const { state } = ctx;
  const { settings, integrations = [] } = state;
  const wrap = el('div', { class: 'stack' });

  wrap.append(el('div', { class: 'section-head' }, el('div', null,
    el('h2', { text: 'Mode and integrations' }),
    el('p', { class: 'muted', text: 'What is real, what is simulated, and what is waiting for platform access.' }))));

  const demoInput = el('input', { id: 'demo-mode', type: 'checkbox', checked: settings.demoMode });
  const pausePublish = el('input', { id: 'pause-publish', type: 'checkbox', checked: settings.pause.publishing });
  const pauseReplies = el('input', { id: 'pause-replies', type: 'checkbox', checked: settings.pause.replies });
  const saveButton = el('button', { class: 'btn btn-primary', type: 'button', text: 'Save settings' });
  const status = el('p', { class: 'muted', text: '' });

  saveButton.addEventListener('click', async () => {
    saveButton.disabled = true;
    status.textContent = 'Saving…';
    try {
      await api('/api/studio/settings', { method: 'PUT', body: {
        demoMode: demoInput.checked,
        pause: { publishing: pausePublish.checked, replies: pauseReplies.checked },
      } });
      await ctx.refresh();
      toast('Settings saved.', 'ok');
      status.textContent = 'Saved.';
    } catch (error) {
      status.textContent = `Not saved: ${error.message}`;
      toast(error.message, 'error');
    } finally { saveButton.disabled = false; }
  });

  wrap.append(el('section', { class: 'card form' }, el('h3', { text: 'Global switches' }),
    el('label', { class: 'check', for: 'demo-mode' }, demoInput, el('span', { text: 'Demo mode: no provider calls, no uploads, no sends' })),
    el('label', { class: 'check', for: 'pause-publish' }, pausePublish, el('span', { text: 'Pause all queued publishing' })),
    el('label', { class: 'check', for: 'pause-replies' }, pauseReplies, el('span', { text: 'Pause all comment replies' })),
    el('div', { class: 'row' }, saveButton), status));

  wrap.append(el('section', { class: 'card' }, el('h3', { text: 'Integration status' }),
    el('p', { class: 'muted', text: 'Probed from this machine at server start. "Not connected" means no code path can reach the platform from this build.' }),
    el('ul', { class: 'list' }, integrations.map(item => el('li', { class: 'item' },
      el('div', { class: 'item-head' },
        el('span', { class: 'item-title', text: item.label }),
        badge(item.status === 'connected' ? 'connected' : 'not connected', item.status === 'connected' ? 'live' : 'muted')),
      el('p', { class: 'muted small', text: item.note || '' }),
      el('p', { class: 'muted small', text: `Needs: ${item.needs || ''}` }))))));
  return wrap;
}
