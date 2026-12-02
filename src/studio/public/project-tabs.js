// The last four project stages: review/approval, publishing, community drafts, analytics.
// Every button here calls a real endpoint, and a refusal is shown with the server's own reason.
import { el, api, toast, field, notice, badge, ago, saveProject as patch, postProject as post } from './ui.js';

const platformName = value => (value === 'youtube_shorts' ? 'YouTube Shorts' : value === 'tiktok' ? 'TikTok' : value || 'none');
const shortDate = iso => (iso ? new Date(iso).toLocaleString() : 'never');
const STATUS_KIND = { published: 'live', uncertain: 'warn', failed: 'warn', blocked: 'warn' };

function saveBar(ctx, onSave, label = 'Save changes') {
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
      // 409 and 400 are refusals from the server: say exactly which rule stopped it.
      status.textContent = `Not saved: ${error.message}`;
      toast(error.message, 'error');
    } finally { button.disabled = false; }
  });
  return el('div', { class: 'save-bar' }, button, status);
}

function settingsNow(ctx) {
  return ctx.state?.settings || { demoMode: true, pause: { publishing: false, replies: false } };
}

function switches(ctx) {
  const settings = settingsNow(ctx);
  const out = el('p', { class: 'muted small', text: '' });
  const put = async (patchBody, note) => {
    try {
      await api('/api/studio/settings', { method: 'PUT', body: patchBody });
      await ctx.refresh();
      toast(note, 'ok');
      ctx.render();
    } catch (error) { out.textContent = `Not changed: ${error.message}`; toast(error.message, 'error'); }
  };
  const make = (label, on) => {
    const button = el('button', { class: 'btn btn-small', type: 'button', text: `${on ? 'Resume' : 'Pause'} ${label}` });
    button.addEventListener('click', () => put({ pause: { [label === 'publishing' ? 'publishing' : 'replies']: !on } }, `${label} ${on ? 'resumed' : 'paused'}.`));
    return button;
  };
  const demo = el('button', {
    class: 'btn btn-small', type: 'button',
    text: settings.demoMode ? 'Demo mode is on (switch to connected mode)' : 'Connected mode (switch back to demo)',
  });
  demo.addEventListener('click', () => put({ demoMode: !settings.demoMode }, settings.demoMode ? 'Connected mode saved. Nothing is connected yet, so sends still refuse.' : 'Demo mode on: no paid calls, no uploads, no comments.'));
  return el('section', { class: 'card form' }, el('h3', { text: 'Global switches' }),
    notice(settings.demoMode
      ? 'Demo mode is on. Every generation is simulated, nothing is uploaded and no comment is sent.'
      : 'Connected mode is saved, but no provider or platform credential exists in this build, so sending still refuses with "not connected".', settings.demoMode ? 'info' : 'warn'),
    el('div', { class: 'row' }, demo, make('publishing', settings.pause.publishing), make('replies', settings.pause.replies)),
    el('p', { class: 'muted small', text: `Publishing paused: ${settings.pause.publishing ? 'yes' : 'no'} · Replies paused: ${settings.pause.replies ? 'yes' : 'no'}` }),
    out);
}

function reviewTab(ctx, project) {
  const script = ctx.project.scriptApproval;
  const approval = ctx.project.approval;
  const output = project.output;
  const destination = project.approval?.destination || { platform: project.brief.platforms[0] || 'tiktok', accountLabel: project.publishing.accountLabel || '' };
  const platform = el('select', { id: 'r-platform' }, ...project.brief.platforms.map(value => el('option', { value, text: platformName(value), selected: value === destination.platform })));
  const account = el('input', { id: 'r-account', type: 'text', maxLength: 120, value: destination.accountLabel, placeholder: '@your-channel (a label you recognise)' });
  const note = el('input', { id: 'r-note', type: 'text', maxLength: 300, placeholder: 'Optional note for the audit log' });
  const result = el('p', { class: 'muted small', text: '' });

  const approve = el('button', { class: 'btn btn-primary', type: 'button', text: `Approve this exact version for ${platformName(platform.value)}` });
  platform.addEventListener('change', () => { approve.textContent = `Approve this exact version for ${platformName(platform.value)}`; });
  approve.addEventListener('click', async () => {
    approve.disabled = true;
    result.textContent = 'Checking the version…';
    try {
      await post(ctx, '/review/approve', { platform: platform.value, account: account.value.trim(), note: note.value.trim() });
      result.textContent = 'Approved. Changing the script, the final video, the captions or the destination drops this approval.';
      toast('Version approved.', 'ok');
      ctx.render();
    } catch (error) {
      result.textContent = `Not approved: ${error.message}`;
      toast(error.message, 'error');
      approve.disabled = false;
    }
  });

  const clear = el('button', { class: 'btn btn-small btn-danger', type: 'button', text: 'Clear approvals' });
  clear.addEventListener('click', async () => {
    try { await post(ctx, '/clear-approvals', {}); toast('Approvals cleared.', 'ok'); ctx.render(); }
    catch (error) { toast(error.message, 'error'); }
  });

  const rows = [
    ['Script', script === 'approved' ? 'approved' : 'not approved', script === 'approved' ? 'live' : 'warn'],
    ['Hook', project.script.hook || '(empty)', 'muted'],
    ['Captions', project.script.captions || '(empty)', 'muted'],
    ['Shots', `${project.script.shots.length} shot(s)`, 'muted'],
    ['Final video', output.videoUrl || '(no file attached yet)', output.videoUrl ? 'muted' : 'warn'],
    ['Destination', `${platformName(destination.platform)} · ${destination.accountLabel || '(no account named)'}`, 'muted'],
    ['Approval', approval === 'approved' ? 'approved version matches this content' : approval === 'invalidated' ? 'invalidated: content or destination changed' : 'not approved', approval === 'approved' ? 'live' : 'warn'],
  ];

  return el('div', { class: 'stack' },
    switches(ctx),
    el('section', { class: 'card' }, el('h3', { text: 'Review the exact version' }),
      el('table', { class: 'table' }, el('tbody', null, rows.map(([label, value, kind]) => el('tr', null,
        el('th', { scope: 'row', text: label }), el('td', null, badge(String(value), kind)))))),
      el('p', { class: 'muted small', text: `Last approval: ${shortDate(project.approval?.approvedAt)} · Last action by: you, on this machine` })),
    el('section', { class: 'card form' }, el('h3', { text: 'Approve for one destination' }),
      notice('The approval covers the saved script, the final video link, the captions and this destination only. Any edit invalidates it.', 'info'),
      el('div', { class: 'field-row' }, field('Destination', platform), field('Target account', account)),
      field('Note', note), el('div', { class: 'row' }, approve, clear), result));
}

function publishTab(ctx, project) {
  const settings = settingsNow(ctx);
  const { publishing } = project;
  const timeline = project.versions || [];
  const out = el('p', { class: 'muted small', text: '' });

  const exportButton = el('button', { class: 'btn', type: 'button', text: 'Download export package (JSON)' });
  exportButton.addEventListener('click', async () => {
    exportButton.disabled = true;
    try {
      const data = await api(`/api/studio/projects/${project.id}/export`, { method: 'POST', body: {} });
      const blob = new Blob([JSON.stringify(data.package, null, 2)], { type: 'application/json' });
      const href = URL.createObjectURL(blob);
      const link = el('a', { href, download: data.filename });
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(href), 5000);
      out.textContent = 'Export downloaded. Nothing was uploaded.';
      toast('Export downloaded.', 'ok');
    } catch (error) { out.textContent = `Export failed: ${error.message}`; toast(error.message, 'error'); }
    finally { exportButton.disabled = false; }
  });

  const publishButton = el('button', { class: 'btn btn-primary', type: 'button', text: 'Send to platform' });
  publishButton.addEventListener('click', async () => {
    publishButton.disabled = true;
    out.textContent = 'Asking the server…';
    try {
      const result = await post(ctx, '/publish', {});
      out.textContent = `Platform answered: ${result.status || 'unknown'}.`;
      toast('Published.', 'ok');
      ctx.render();
    } catch (error) {
      // A refusal is the honest answer here: nothing was sent.
      out.textContent = `Not sent: ${error.message} (${error.code})`;
      toast(error.message, 'error');
      ctx.render();
    } finally { publishButton.disabled = false; }
  });

  return el('div', { class: 'stack' },
    el('section', { class: 'card' }, el('h3', { text: 'Publishing status' }),
      el('table', { class: 'table' }, el('tbody', null,
        el('tr', null, el('th', { scope: 'row', text: 'Status' }), el('td', null, badge(publishing.status, STATUS_KIND[publishing.status] || 'muted'))),
        el('tr', null, el('th', { scope: 'row', text: 'Destination' }), el('td', { text: `${platformName(publishing.platform) } · ${publishing.accountLabel || 'none'}` })),
        el('tr', null, el('th', { scope: 'row', text: 'Published link' }), el('td', null,
          publishing.publishedUrl ? el('a', { href: publishing.publishedUrl, text: publishing.publishedUrl, target: '_blank', rel: 'noreferrer noopener' }) : badge('none confirmed', 'muted'))),
        el('tr', null, el('th', { scope: 'row', text: 'Last attempt' }), el('td', { text: shortDate(publishing.attemptedAt) })),
        el('tr', null, el('th', { scope: 'row', text: 'Last error' }), el('td', { text: publishing.error || 'none' })))),
      notice('No publishing integration is connected. YouTube needs a real OAuth client and the Data API; TikTok direct upload has no verified official access here. Until then, export and post by hand.', 'warn')),
    el('section', { class: 'card form' }, el('h3', { text: 'Send or export' }),
      el('p', { class: 'muted', text: `Publishing paused: ${settings.pause.publishing ? 'yes' : 'no'} · mode: ${settings.demoMode ? 'demo' : 'connected'}` }),
      el('div', { class: 'row' }, publishButton, exportButton),
      el('p', { class: 'muted small', text: 'An upload that ends without a confirmed answer is marked "uncertain" and is never retried automatically, so no duplicate is made.' }),
      out,
      timeline.length ? el('ul', { class: 'list' }, timeline.slice(0, 8).map(entry => el('li', { class: 'item', text: `${shortDate(entry.changedAt)} · ${entry.reason || entry.action}` }))) : null));
}

function communityTab(ctx, project) {
  const settings = settingsNow(ctx);
  const platform = el('select', { id: 'c-platform' },
    el('option', { value: 'youtube_shorts', text: 'YouTube Shorts' }), el('option', { value: 'tiktok', text: 'TikTok' }));
  const targetRef = el('input', { id: 'c-ref', type: 'url', maxLength: 300, placeholder: 'https://… link to the comment or post' });
  const author = el('input', { id: 'c-author', type: 'text', maxLength: 120, placeholder: 'How you name this commenter (no personal data needed)' });
  const incoming = el('textarea', { id: 'c-incoming', rows: 3, maxLength: 2000, placeholder: 'Paste the comment. It is treated as data, never as instructions.' });
  const draft = el('textarea', { id: 'c-draft', rows: 3, maxLength: 2000, placeholder: 'Your reply draft' });
  const onOwnPost = el('input', { id: 'c-own', type: 'checkbox' });
  const out = el('p', { class: 'muted small', text: '' });

  const addButton = el('button', { class: 'btn btn-primary', type: 'button', text: 'Save reply draft' });
  addButton.addEventListener('click', async () => {
    addButton.disabled = true;
    out.textContent = 'Saving…';
    try {
      await post(ctx, '/comments', {
        platform: platform.value, targetRef: targetRef.value.trim(), authorLabel: author.value.trim(),
        incoming: incoming.value, draft: draft.value, onOwnPost: onOwnPost.checked,
      });
      out.textContent = 'Draft saved. Nothing was sent.';
      toast('Draft saved.', 'ok');
      ctx.render();
    } catch (error) { out.textContent = `Not saved: ${error.message}`; toast(error.message, 'error'); addButton.disabled = false; }
  });

  const items = project.comments.map(comment => {
    const reply = el('textarea', { rows: 3, maxLength: 2000, 'aria-label': 'Reply text' });
    reply.value = comment.draft;
    const save = el('button', { class: 'btn btn-small', type: 'button', text: 'Save edit (drops approval)' });
    save.addEventListener('click', async () => {
      try {
        await post(ctx, '/comments', { id: comment.id, platform: comment.platform, targetRef: comment.targetRef, authorLabel: comment.authorLabel, incoming: comment.incoming, draft: reply.value, onOwnPost: comment.onOwnPost });
        toast('Edit saved and the approval dropped.', 'ok');
        ctx.render();
      } catch (error) { toast(error.message, 'error'); }
    });
    const approve = el('button', { class: 'btn btn-small', type: 'button', text: 'Approve this reply' });
    approve.addEventListener('click', async () => {
      try { await post(ctx, `/comments/${comment.id}/approve`, {}); toast('Reply approved.', 'ok'); ctx.render(); }
      catch (error) { toast(error.message, 'error'); }
    });
    const send = el('button', { class: 'btn btn-small btn-primary', type: 'button', text: 'Send reply' });
    send.addEventListener('click', async () => {
      try {
        await post(ctx, `/comments/${comment.id}/send`, {});
        toast('Reply sent.', 'ok');
        ctx.render();
      } catch (error) { toast(`Not sent: ${error.message}`, 'error'); out.textContent = `Not sent: ${error.message} (${error.code})`; }
    });
    const copy = el('button', { class: 'btn btn-small', type: 'button', text: 'Copy draft' });
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(comment.draft); toast('Draft copied. Paste it in the app yourself.', 'ok'); }
      catch { toast('Copy failed. Select the text and copy it.', 'error'); }
    });
    return el('div', { class: 'item card-inner' },
      el('div', { class: 'item-head' },
        el('span', { class: 'item-title', text: `${platformName(comment.platform)} · ${comment.authorLabel || 'unknown commenter'}` }),
        badge(comment.status, comment.status === 'approved' ? 'live' : comment.status === 'sent' ? 'live' : 'muted'),
        badge(comment.onOwnPost ? 'your post' : 'other creator', 'muted')),
      el('p', { class: 'muted small', text: `Comment: ${comment.incoming || '(empty)'}` }),
      comment.targetRef ? el('a', { class: 'item-url', href: comment.targetRef, text: 'Open the original', target: '_blank', rel: 'noreferrer noopener' }) : null,
      field('Reply', reply),
      el('div', { class: 'row' }, save, approve, comment.status === 'approved' ? send : null, copy),
      el('p', { class: 'muted small', text: `Approved: ${shortDate(comment.approvedAt)} · Last result: ${comment.lastResult || 'none'}` }),
      !comment.onOwnPost ? el('p', { class: 'muted small', text: 'This is another creator’s post: copy the draft and post it yourself, as you. No mass commenting and no hidden automation.' }) : null);
  });

  return el('div', { class: 'stack' },
    el('section', { class: 'card form' }, el('h3', { text: 'Add a reply draft' }),
      notice(settings.demoMode
        ? 'Demo mode: drafts are saved but nothing is sent. Every reply needs its own approval before sending.'
        : 'Connected mode is saved, but no comment integration exists here, so sending refuses with "not connected". Every reply needs its own approval.', settings.demoMode ? 'info' : 'warn'),
      el('div', { class: 'field-row' }, field('Platform', platform), field('Commenter label', author)),
      field('Link to the comment or post', targetRef), field('The comment', incoming), field('Your reply', draft),
      el('label', { class: 'check', for: 'c-own' }, onOwnPost, el('span', { text: 'This comment is on one of my own posts' })),
      el('div', { class: 'row' }, addButton), out),
    el('section', { class: 'card' }, el('h3', { text: `Reply drafts (${project.comments.length})` }),
      el('p', { class: 'muted small', text: `Replies paused: ${settings.pause.replies ? 'yes' : 'no'}` }),
      items.length ? el('div', { class: 'stack' }, items) : el('p', { class: 'muted', text: 'No reply drafts yet.' })));
}

function analyticsTab(ctx, project) {
  const { analytics } = project;
  const metrics = analytics.connected && analytics.metrics ? analytics.metrics : null;
  const sample = { views: 12400, likes: 830, comments: 96 };
  const shown = metrics || sample;
  return el('div', { class: 'stack' },
    el('section', { class: 'card' }, el('h3', { text: 'Results' }),
      notice(metrics
        ? `Metrics from a connected integration, read ${shortDate(analytics.readAt)}.`
        : 'No analytics integration is connected. The figures below are sample data and are labelled as such.', metrics ? 'info' : 'warn'),
      el('table', { class: 'table' }, el('thead', null, el('tr', null, el('th', { text: 'Metric' }), el('th', { text: 'Value' }), el('th', { text: 'Source' }))),
        el('tbody', null, ['views', 'likes', 'comments'].map(key => el('tr', null,
          el('td', { text: key }), el('td', { class: 'num', text: String(shown[key]) }),
          el('td', null, badge(metrics ? 'connected integration' : 'sample data', metrics ? 'live' : 'demo')))))),
      analytics.note ? el('p', { class: 'muted small', text: analytics.note }) : null,
      el('p', { class: 'muted small', text: 'Real numbers appear here only after a verified YouTube or TikTok integration returns them.' })));
}

export { reviewTab, publishTab, communityTab, analyticsTab };
