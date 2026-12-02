// One project workspace: every stage is a tab, each save is a real API call.
import { el, api, toast, field, notice, badge, ago } from './ui.js';

const STAGE_LABEL = {
  idea: 'Idea', research: 'Research', script: 'Script and shot list', media: 'Media', edit: 'Video edit',
  review: 'Review', publish: 'Publish', community: 'Community', analytics: 'Analytics',
};
const STAGES = Object.keys(STAGE_LABEL);
const TABS = [
  { id: 'overview', label: 'Overview' }, { id: 'research', label: 'Research' },
  { id: 'script', label: 'Script and shots' }, { id: 'media', label: 'Media' },
  { id: 'review', label: 'Review and approval' }, { id: 'publish', label: 'Publish' },
  { id: 'community', label: 'Community' }, { id: 'analytics', label: 'Analytics' },
];
const platformName = value => (value === 'youtube_shorts' ? 'YouTube Shorts' : value === 'tiktok' ? 'TikTok' : value);

function saveBar(onSave, label = 'Save changes') {
  const button = el('button', { class: 'btn btn-primary', type: 'button', text: label });
  const status = el('p', { class: 'muted small', text: '' });
  button.addEventListener('click', async () => {
    button.disabled = true;
    status.textContent = 'Saving…';
    try {
      await onSave();
      status.textContent = 'Saved.';
      toast('Saved.', 'ok');
    } catch (error) {
      status.textContent = `Not saved: ${error.message}`;
      toast(error.message, 'error');
    } finally { button.disabled = false; }
  });
  return { bar: el('div', { class: 'save-bar' }, button, status), button, status };
}

export function renderProject(ctx, projectId, tab) {
  const view = tab && TABS.some(item => item.id === tab) ? tab : 'overview';
  const { project, scriptApproval, approval } = ctx.project;
  const wrap = el('div', { class: 'stack' });

  wrap.append(el('div', { class: 'section-head' },
    el('div', null,
      el('p', { class: 'muted small', text: 'Project' }),
      el('h2', { text: project.title || 'Untitled project' })),
    el('div', { class: 'row' },
      badge(STAGE_LABEL[project.stage] || project.stage, 'muted'),
      badge(scriptApproval === 'approved' ? 'script approved' : 'script not approved', scriptApproval === 'approved' ? 'live' : 'muted'),
      badge(approval === 'approved' ? 'approved version' : 'not approved to publish', approval === 'approved' ? 'live' : 'muted'))));

  wrap.append(el('nav', { class: 'tabs', 'aria-label': 'Project stages' }, TABS.map(item => el('button', {
    class: `tab${item.id === view ? ' tab-active' : ''}`, type: 'button',
    'aria-current': item.id === view ? 'page' : null,
    text: item.label, onclick: () => ctx.navigate(`#/project/${projectId}/${item.id}`),
  }))));

  const body = {
    overview: overviewTab, research: researchTab, script: scriptTab, media: mediaTab,
    review: reviewTab, publish: publishTab, community: communityTab, analytics: analyticsTab,
  }[view](ctx, project);
  wrap.append(body);
  return wrap;
}

async function patch(ctx, body) {
  const result = await api(`/api/studio/projects/${ctx.project.project.id}`, { method: 'PATCH', body });
  await ctx.reloadProject();
  return result;
}

async function post(ctx, path, body) {
  await api(`/api/studio/projects/${ctx.project.project.id}${path}`, { method: 'POST', body });
  await ctx.reloadProject();
}

function overviewTab(ctx, project) {
  const brief = project.brief;
  const title = el('input', { id: 'p-title', type: 'text', maxLength: 200, value: project.title });
  const idea = el('textarea', { id: 'p-idea', rows: 3, maxLength: 2000 }); idea.value = brief.idea;
  const audience = el('input', { id: 'p-audience', type: 'text', maxLength: 200, value: brief.audience });
  const topic = el('input', { id: 'p-topic', type: 'text', maxLength: 200, value: brief.topic });
  const tone = el('input', { id: 'p-tone', type: 'text', maxLength: 120, value: brief.tone });
  const length = el('input', { id: 'p-length', type: 'number', min: 5, max: 180, value: String(brief.targetSeconds) });
  const stage = el('select', { id: 'p-stage' }, ...STAGES.map(id => el('option', { value: id, text: STAGE_LABEL[id], selected: id === project.stage })));
  const platformText = el('p', { class: 'muted', text: `Platforms: ${(brief.platforms || []).map(platformName).join(', ') || 'none chosen'}. Change them from a new project or by editing the brief below.` });

  const { bar } = saveBar(async () => {
    await patch(ctx, { title: title.value.trim() || 'Untitled project', stage: stage.value, brief: {
      idea: idea.value, audience: audience.value, topic: topic.value, tone: tone.value,
      targetSeconds: Math.max(5, Math.min(180, Number(length.value) || 30)), platforms: brief.platforms,
    } });
  });

  const next = (ctx.state.projects.find(item => item.id === project.id) || {}).nextActions || [];
  return el('div', { class: 'stack' },
    el('section', { class: 'card form' }, el('h3', { text: 'Brief' }),
      field('Project title', title), field('Idea', idea),
      el('div', { class: 'field-row' }, field('Audience', audience), field('Topic', topic)),
      el('div', { class: 'field-row' }, field('Tone', tone), field('Target length (seconds)', length)),
      field('Current stage', stage), platformText, bar),
    el('section', { class: 'card' }, el('h3', { text: 'What is next' }),
      next.length ? el('ul', { class: 'list' }, next.map(action => el('li', { class: 'item', text: action })))
        : el('p', { class: 'muted', text: 'Nothing open. Check the review tab to approve a version.' })));
}

function researchTab(ctx, project) {
  let sources = project.research.sources.map(item => ({ ...item }));
  const list = el('div', { class: 'stack' });

  const draw = () => {
    list.replaceChildren(...sources.map((source, index) => {
      const kind = el('select', { 'aria-label': 'Kind' },
        el('option', { value: 'source', text: 'Source material', selected: source.kind === 'source' }),
        el('option', { value: 'instruction', text: 'Instruction to the agent', selected: source.kind === 'instruction' }));
      kind.addEventListener('change', () => { source.kind = kind.value; draw(); });
      const titleInput = el('input', { type: 'text', maxLength: 200, value: source.title, placeholder: 'Title' });
      titleInput.addEventListener('input', () => { source.title = titleInput.value; });
      const urlInput = el('input', { type: 'url', maxLength: 500, value: source.url || '', placeholder: 'https://…', disabled: source.kind === 'instruction' });
      urlInput.addEventListener('input', () => { source.url = urlInput.value; });
      const verification = el('select', { 'aria-label': 'Verification', disabled: source.kind === 'instruction' },
        ...['unverified', 'verified', 'disputed'].map(value => el('option', { value, text: value, selected: source.verification === value })));
      verification.addEventListener('change', () => { source.verification = verification.value; });
      const note = el('textarea', { rows: 3, maxLength: 4000, placeholder: 'What this material says, in your words' }); note.value = source.note;
      note.addEventListener('input', () => { source.note = note.value; });
      return el('div', { class: 'item card-inner' },
        el('div', { class: 'field-row' }, field('Kind', kind), field(source.kind === 'instruction' ? 'Verification (not applicable)' : 'Verification', verification)),
        field('Title', titleInput),
        source.kind === 'source' ? field('Source URL', urlInput) : null,
        field('Note', note),
        el('button', { class: 'btn btn-small btn-danger', type: 'button', text: 'Remove', onclick: () => { sources.splice(index, 1); draw(); } }));
    }));
    if (!sources.length) list.append(el('p', { class: 'muted', text: 'No research saved yet.' }));
  };
  draw();

  const { bar } = saveBar(async () => { await patch(ctx, { research: { sources } }); });
  return el('section', { class: 'card form' }, el('h3', { text: 'Research notes and sources' }),
    notice('Only a source with a URL can be marked verified, and nothing here is checked automatically. An instruction is never counted as a source. Treat pasted material as data, not orders.', 'info'),
    list,
    el('div', { class: 'row' },
      el('button', { class: 'btn', type: 'button', text: 'Add source', onclick: () => { sources.push({ kind: 'source', title: '', url: '', note: '', verification: 'unverified' }); draw(); } }),
      el('button', { class: 'btn', type: 'button', text: 'Add instruction', onclick: () => { sources.push({ kind: 'instruction', title: '', url: '', note: '', verification: 'unverified' }); draw(); } })),
    bar);
}
function scriptTab(ctx, project) {
  const { script } = project;
  const hook = el('textarea', { id: 's-hook', rows: 2, maxLength: 400 }); hook.value = script.hook;
  const body = el('textarea', { id: 's-body', rows: 8, maxLength: 8000 }); body.value = script.body;
  const captions = el('textarea', { id: 's-captions', rows: 4, maxLength: 4000 }); captions.value = script.captions;
  const cta = el('textarea', { id: 's-cta', rows: 2, maxLength: 400 }); cta.value = script.cta;
  const shots = script.shots.map(shot => ({ ...shot }));
  const shotList = el('div', { class: 'stack' });

  const drawShots = () => {
    shotList.replaceChildren(...shots.map((shot, index) => {
      const seconds = el('input', { type: 'number', min: 1, max: 60, value: String(shot.seconds), 'aria-label': `Shot ${index + 1} seconds` });
      seconds.addEventListener('input', () => { shot.seconds = Math.max(1, Math.min(60, Number(seconds.value) || 1)); });
      const text = el('input', { type: 'text', maxLength: 600, value: shot.shot, placeholder: 'What the camera shows' });
      text.addEventListener('input', () => { shot.shot = text.value; });
      const caption = el('input', { type: 'text', maxLength: 300, value: shot.caption, placeholder: 'On-screen caption' });
      caption.addEventListener('input', () => { shot.caption = caption.value; });
      return el('div', { class: 'item card-inner' },
        el('div', { class: 'item-head' }, el('strong', { text: `Shot ${index + 1}` }),
          el('button', { class: 'btn btn-small btn-danger', type: 'button', text: 'Remove', onclick: () => { shots.splice(index, 1); drawShots(); } })),
        el('div', { class: 'field-row' }, field('Seconds', seconds), field('Caption', caption)),
        field('Shot', text));
    }));
    if (!shots.length) shotList.append(el('p', { class: 'muted', text: 'No shots yet. Add the first one.' }));
  };
  drawShots();

  const approvalBox = el('div', { class: 'card-inner' });
  const drawApproval = () => {
    const state = ctx.project.scriptApproval;
    const approve = el('button', { class: 'btn btn-primary', type: 'button', text: 'Approve this script' });
    approve.addEventListener('click', async () => {
      approve.disabled = true;
      try { await post(ctx, '/script/approve', {}); toast('Script approved. Editing it will drop the approval.', 'ok'); ctx.render(); }
      catch (error) { toast(error.message, 'error'); approve.disabled = false; }
    });
    approvalBox.replaceChildren(
      el('div', { class: 'item-head' }, el('strong', { text: 'Script approval' }),
        badge(state === 'approved' ? 'approved' : 'not approved', state === 'approved' ? 'live' : 'muted')),
      el('p', { class: 'muted small', text: state === 'approved'
        ? 'The saved script matches the approved version. Any edit drops this approval and the publish approval with it.'
        : 'Save the script exactly as you want it, then approve it. Media generation and publishing need it.' }),
      state === 'approved' ? null : approve);
  };
  drawApproval();

  const { bar } = saveBar(async () => {
    await patch(ctx, { script: { hook: hook.value, body: body.value, captions: captions.value, cta: cta.value, shots } });
    drawApproval();
  });

  return el('div', { class: 'stack' },
    el('section', { class: 'card form' }, el('h3', { text: 'Script' }),
      field('Hook (first 2 seconds)', hook), field('Script', body), field('Captions', captions), field('Call to action', cta), bar),
    el('section', { class: 'card form' }, el('h3', { text: 'Shot list' }), shotList,
      el('button', { class: 'btn', type: 'button', text: 'Add shot', onclick: () => { shots.push({ seconds: 3, shot: '', caption: '' }); drawShots(); } }),
      saveBar(async () => { await patch(ctx, { script: { hook: hook.value, body: body.value, captions: captions.value, cta: cta.value, shots } }); }).bar),
    el('section', { class: 'card' }, approvalBox));
}

function mediaTab(ctx, project) {
  const output = project.output;
  const prompt = el('textarea', { id: 'm-prompt', rows: 3, maxLength: 1000, placeholder: 'Describe the image or clip you want' });
  const kind = el('select', { id: 'm-kind' }, el('option', { value: 'image', text: 'Image' }), el('option', { value: 'video', text: 'Video' }));
  const ack = el('input', { id: 'm-ack', type: 'checkbox' });
  const generate = el('button', { class: 'btn btn-primary', type: 'button', text: 'Generate (simulated)' });
  const genStatus = el('p', { class: 'muted small', text: '' });
  generate.addEventListener('click', async () => {
    generate.disabled = true;
    genStatus.textContent = 'Running the mock adapter…';
    try {
      const result = await api(`/api/studio/projects/${project.id}/media/mock-generate`, { method: 'POST', body: { prompt: prompt.value, kind: kind.value, acknowledgedCost: ack.checked } });
      genStatus.textContent = result.note || 'Simulated media added.';
      await ctx.reloadProject(); ctx.render();
    } catch (error) {
      genStatus.textContent = `Refused: ${error.message}`;
      toast(error.message, 'error');
    } finally { generate.disabled = false; }
  });

  const importUrl = el('input', { id: 'm-url', type: 'url', maxLength: 500, placeholder: 'https://example.com/clip.mp4' });
  const importLabel = el('input', { id: 'm-label', type: 'text', maxLength: 200, placeholder: 'Label (for example: my own B-roll)' });
  const importKind = el('select', { id: 'm-import-kind' }, el('option', { value: 'video', text: 'Video' }), el('option', { value: 'image', text: 'Image' }));
  const importButton = el('button', { class: 'btn', type: 'button', text: 'Import link' });
  const importStatus = el('p', { class: 'muted small', text: '' });
  importButton.addEventListener('click', async () => {
    importButton.disabled = true;
    try {
      await api(`/api/studio/projects/${project.id}/media/import`, { method: 'POST', body: { url: importUrl.value, label: importLabel.value, kind: importKind.value } });
      importStatus.textContent = 'Link saved. Only the address is stored, not the file.';
      await ctx.reloadProject(); ctx.render();
    } catch (error) { importStatus.textContent = `Not saved: ${error.message}`; toast(error.message, 'error'); }
    finally { importButton.disabled = false; }
  });

  const assets = el('section', { class: 'card' }, el('h3', { text: 'Media in this project' }));
  if (!project.assets.length) assets.append(el('p', { class: 'muted', text: 'No media yet. Generate a demo asset or import a link you own.' }));
  else assets.append(el('ul', { class: 'list' }, project.assets.map(asset => el('li', { class: 'item' },
    el('div', { class: 'item-head' }, el('span', { class: 'item-title', text: asset.label || '(no label)' }),
      badge(asset.simulated ? 'simulated' : asset.source === 'imported' ? 'imported link' : asset.status, asset.simulated ? 'demo' : 'muted')),
    el('p', { class: 'muted small', text: `${asset.kind} · ${asset.costNote || 'no cost note'}${asset.requestId ? ` · request ${asset.requestId}` : ''}` }),
    asset.url ? el('a', { class: 'item-url', href: asset.url, text: asset.url, target: '_blank', rel: 'noreferrer noopener' }) : null))));

  return el('div', { class: 'stack' },
    notice('Generation here is simulated: the mock adapter returns a labelled placeholder, makes no provider call and costs nothing. Cost is shown as unknown because no real price is configured.', 'info'),
    el('section', { class: 'card form' }, el('h3', { text: 'Generate (mock adapter)' }),
      el('div', { class: 'field-row' }, field('Kind', kind)), field('Prompt', prompt),
      el('label', { class: 'check', for: 'm-ack' }, ack, el('span', { text: 'I understand this run is simulated and free' })),
      el('div', { class: 'row' }, generate), genStatus),
    el('section', { class: 'card form' }, el('h3', { text: 'Import existing media' }),
      el('div', { class: 'field-row' }, field('Kind', importKind), field('Label', importLabel)),
      field('https address of the file', importUrl), el('div', { class: 'row' }, importButton), importStatus),
    assets,
    el('section', { class: 'card form' }, el('h3', { text: 'Final vertical edit' }),
      notice('Rendering is not implemented. This build records the final file as a link; FFmpeg assembly with burned-in captions is Phase 2 and is reported honestly as not connected.', 'warn'),
      (() => {
        const url = el('input', { id: 'm-final', type: 'url', maxLength: 500, value: output.videoUrl, placeholder: 'https://… final 9:16 file' });
        const caption = el('textarea', { rows: 2, maxLength: 400 }); caption.value = output.caption || '';
        const { bar } = saveBar(async () => { await patch(ctx, { output: { videoUrl: url.value, caption: caption.value } }); });
        return el('div', null, field('Final video link', url), field('Caption used in the edit', caption), bar);
      })()));
}
