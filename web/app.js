'use strict';

(function () {
  const els = {
    repoChip: document.getElementById('repoChip'),
    focus: document.getElementById('focus'),
    budget: document.getElementById('budget'),
    format: document.getElementById('format'),
    redact: document.getElementById('redact'),
    packBtn: document.getElementById('packBtn'),
    fileList: document.getElementById('fileList'),
    fileSummary: document.getElementById('fileSummary'),
    stats: document.getElementById('stats'),
    meterFill: document.getElementById('meterFill'),
    preview: document.getElementById('preview'),
    copyBtn: document.getElementById('copyBtn'),
    downloadBtn: document.getElementById('downloadBtn'),
    toast: document.getElementById('toast'),
  };

  const state = {
    info: null,
    text: '',
    result: null,
    include: null,
    busy: false,
    seq: 0,
    focusTimer: null,
  };

  const EXT = { markdown: 'md', xml: 'xml', plain: 'txt', json: 'json' };

  function fmtTokens(n) {
    const v = Number(n) || 0;
    if (v >= 1000000) return (v / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
    if (v >= 10000) return (v / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return String(Math.round(v));
  }

  function labelForBudget(n) {
    return n === 0 ? 'Unlimited' : fmtTokens(n) + ' tokens';
  }

  function toast(message, isError) {
    els.toast.textContent = message;
    els.toast.classList.toggle('error', !!isError);
    els.toast.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => els.toast.classList.remove('show'), 2600);
  }

  async function api(path, options) {
    const res = await fetch(path, options);
    let body = null;
    try { body = await res.json(); } catch (_) { /* ignore */ }
    if (!res.ok) {
      throw new Error((body && body.error) || `Request failed (${res.status})`);
    }
    return body;
  }

  function currentRequest() {
    const budget = Number(els.budget.value);
    return {
      focus: els.focus.value.trim(),
      budget: Number.isFinite(budget) ? budget : 32000,
      format: els.format.value,
      redact: els.redact.checked,
      include: state.include,
    };
  }

  async function refresh(opts) {
    const options = opts || {};
    if (state.busy) {
      state.pending = true;
      return;
    }
    state.busy = true;
    state.pending = false;
    const seq = ++state.seq;
    els.packBtn.disabled = true;
    els.packBtn.textContent = 'Packing…';
    els.preview.classList.add('loading');
    if (options.initial) els.preview.textContent = 'Packing…';
    try {
      const payload = await api('/api/pack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(currentRequest()),
      });
      if (seq !== state.seq) return;
      state.text = payload.text || '';
      state.result = payload.result;
      render();
    } catch (err) {
      if (seq !== state.seq) return;
      toast(err.message || 'Packing failed', true);
      if (!state.result) els.preview.textContent = 'Could not pack this repository: ' + (err.message || 'unknown error');
    } finally {
      state.busy = false;
      els.packBtn.disabled = false;
      els.packBtn.textContent = 'Pack';
      els.preview.classList.remove('loading');
      if (state.pending) refresh();
    }
  }

  function render() {
    const result = state.result;
    if (!result) return;
    const stats = result.stats;

    els.repoChip.textContent = result.rootName || (state.info && state.info.root) || 'repo';
    els.preview.textContent = state.text;
    els.copyBtn.disabled = state.text.length === 0;
    els.downloadBtn.disabled = state.text.length === 0;

    // Stats chips
    els.stats.textContent = '';
    const addChip = (label, value, cls) => {
      const chip = document.createElement('span');
      chip.className = 'chip' + (cls ? ' ' + cls : '');
      const b = document.createElement('b');
      b.textContent = value;
      chip.appendChild(b);
      chip.appendChild(document.createTextNode(' ' + label));
      els.stats.appendChild(chip);
    };
    addChip(stats.packedFiles === 1 ? 'file' : 'files', String(stats.packedFiles));
    addChip(result.budget > 0 ? 'of ' + fmtTokens(result.budget) + ' tokens' : 'tokens', '~' + fmtTokens(stats.totalTokens), result.budget > 0 && stats.totalTokens > result.budget ? 'warn' : '');
    if (stats.redacted > 0) addChip('redacted', String(stats.redacted), 'good');
    if (stats.omitted > 0) addChip('omitted', String(stats.omitted), 'gold');
    if (stats.truncated > 0) addChip('truncated', String(stats.truncated), 'gold');

    // Budget meter
    let pct = 0;
    if (result.budget > 0) pct = Math.min(100, Math.round((stats.totalTokens / result.budget) * 100));
    els.meterFill.style.width = pct + '%';
    els.meterFill.classList.toggle('over', result.budget > 0 && stats.totalTokens > result.budget);

    // File list
    els.fileSummary.textContent = `${stats.packedFiles} of ${stats.scannedFiles} packed`;
    els.fileList.textContent = '';
    const files = result.files || [];
    if (files.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'No text files found in this repository (or everything was skipped).';
      els.fileList.appendChild(empty);
      return;
    }
    const fragment = document.createDocumentFragment();
    for (const file of files) {
      const row = document.createElement('label');
      row.className = 'file-row' + (file.packed ? ' is-packed' : '');
      row.title = `${file.path} — ~${file.tokens} tokens`;

      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = !!file.packed;
      box.dataset.path = file.path;
      box.addEventListener('change', onToggleFile);

      const pathEl = document.createElement('span');
      pathEl.className = 'file-path';
      pathEl.textContent = file.path;

      const meta = document.createElement('span');
      meta.className = 'file-meta';
      meta.textContent = '~' + fmtTokens(file.tokens);

      const badge = document.createElement('span');
      badge.className = 'badge ' + (file.role || 'other');
      badge.textContent = file.role || 'other';

      row.append(box, pathEl, meta, badge);
      fragment.appendChild(row);
    }
    els.fileList.appendChild(fragment);
  }

  function onToggleFile() {
    const boxes = els.fileList.querySelectorAll('input[type="checkbox"]');
    if (!boxes.length) return;
    const checked = [];
    boxes.forEach((box) => {
      if (box.checked) checked.push(box.dataset.path);
    });
    state.include = checked;
    refresh();
  }

  function debouncedRefresh() {
    clearTimeout(state.focusTimer);
    state.focusTimer = setTimeout(() => {
      state.include = null;
      refresh();
    }, 420);
  }

  async function copyText() {
    if (!state.text) return;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(state.text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = state.text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (!ok) throw new Error('Copy was blocked');
      }
      toast('Copied ~' + fmtTokens(state.result ? state.result.stats.totalTokens : 0) + ' tokens');
    } catch (_) {
      toast('Could not access the clipboard — select the text and copy manually', true);
    }
  }

  function download() {
    if (!state.text || !state.result) return;
    const format = state.result.format || 'markdown';
    const name = `lunarpack-${state.result.rootName || 'repo'}.${EXT[format] || 'md'}`;
    const blob = new Blob([state.text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Downloaded ' + name);
  }

  function wire() {
    els.packBtn.addEventListener('click', () => {
      state.include = null;
      refresh();
    });
    els.focus.addEventListener('input', debouncedRefresh);
    els.focus.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        clearTimeout(state.focusTimer);
        state.include = null;
        refresh();
      }
    });
    for (const el of [els.budget, els.format, els.redact]) {
      el.addEventListener('change', () => {
        state.include = null;
        refresh();
      });
    }
    els.copyBtn.addEventListener('click', copyText);
    els.downloadBtn.addEventListener('click', download);
  }

  async function boot() {
    try {
      const info = await api('/api/info');
      state.info = info;
      els.repoChip.textContent = info.root;

      const presets = info.budgetPresets || [8000, 16000, 32000, 64000, 128000, 200000, 0];
      els.budget.textContent = '';
      let foundDefault = false;
      for (const value of presets) {
        const opt = document.createElement('option');
        opt.value = String(value);
        opt.textContent = labelForBudget(value);
        if (value === info.defaults.budget) { opt.selected = true; foundDefault = true; }
        els.budget.appendChild(opt);
      }
      if (!foundDefault) {
        const opt = document.createElement('option');
        opt.value = String(info.defaults.budget);
        opt.textContent = labelForBudget(info.defaults.budget);
        opt.selected = true;
        els.budget.prepend(opt);
      }

      els.format.textContent = '';
      for (const format of info.formats || ['markdown', 'xml', 'plain', 'json']) {
        const opt = document.createElement('option');
        opt.value = format;
        opt.textContent = format;
        if (format === info.defaults.format) opt.selected = true;
        els.format.appendChild(opt);
      }
      els.redact.checked = info.defaults.redact !== false;
      wire();
      render();
      refresh({ initial: true });
    } catch (err) {
      els.preview.textContent = 'Could not reach the lunarpack server: ' + (err.message || 'unknown error');
      toast('Could not reach the lunarpack server', true);
    }
  }

  boot();
})();
