import {
  createViews,
  esc,
  icon,
  titles,
  contentNames,
  isSection,
  collectionFor,
  isArticle,
  sectionOf,
  coverFolder,
} from './views.js';
import { mountChoices, splitTags, readTags } from './choices.js';
const $ = (selector, parent = document) => parent.querySelector(selector);
const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
$$('[data-icon]').forEach((el) => {
  el.innerHTML = icon(el.dataset.icon);
});
const state = {
  token: '',
  settings: null,
  content: {},
  choices: {},
  media: [],
  git: null,
  page: 'blog',
  route: 'blog',
  dirty: false,
  editor: null,
  job: null,
  filter: '',
  category: '',
  mediaBucket: 'all',
  mediaQuery: '',
  saving: false,
};
const {
  page: pageView,
  button,
  empty,
  listItems,
  skillRows,
  timelineRows,
  navRow,
  draftHelp,
  mediaResults,
  repoName,
  draftNotice,
  changeList,
} = createViews(state);
let toastTimer,
  previewSequence = 0,
  pollTimer,
  routeSequence = 0;
let importDraft = null;

async function api(route, options = {}) {
  const response = await fetch(`/api/${route}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', 'X-Admin-Token': state.token, ...options.headers },
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || '操作失败，请稍后重试。');
  return result;
}
const post = (route, body) => api(route, { method: 'POST', body: JSON.stringify(body) });

function toast(message, error = false) {
  clearTimeout(toastTimer);
  const el = $('#toast');
  el.textContent = message;
  el.className = `visible${error ? ' error' : ''}`;
  toastTimer = setTimeout(() => (el.className = ''), error ? 7500 : 3500);
}
function dirty(value = true) {
  state.dirty = value;
  const el = $('#save-status');
  if (el) {
    el.textContent = value ? '尚未保存' : '已保存到本机';
    el.classList.toggle('dirty', value);
  }
}
window.addEventListener('beforeunload', (event) => {
  if (state.dirty || state.saving) {
    event.preventDefault();
  }
});
const unsaved = () => !state.dirty || window.confirm('当前内容还没有保存。确定放弃这些修改吗？');
async function reload() {
  const data = await api('bootstrap');
  Object.assign(state, data);
  $('#workspace-name').textContent = state.settings.data.site.name;
  for (const c of Object.keys(contentNames)) $(`#${c}-count`).textContent = state.content[c].length;
  for (const section of ['notes', 'debug'])
    $(`#${section}-count`).textContent = state.content.blog.filter(
      (entry) => sectionOf(entry) === section,
    ).length;
  updateChanges();
}
function updateChanges() {
  const count = state.git.changes.length;
  $('#changes-count').textContent = count || (state.git.ahead ? '•' : '');
  $('#publish-link').title = `${count} 个文件待提交，${state.git.ahead} 个本地提交待推送`;
}
function render() {
  const page = state.page;
  const current = state.route.split('/')[0];
  $$('nav a').forEach((a) => {
    if (a.dataset.page === current) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  $('#breadcrumb').textContent =
    page === 'editor'
      ? `${titles[current]}  /  ${state.editor.version ? '编辑' : '新建'}`
      : collectionFor(current) in contentNames || current === 'media'
        ? '内容管理'
        : '网站管理';
  document.title = `${titles[page]} · ${state.settings.data.site.name}`;
  $('#main').innerHTML = pageView();
  if (page === 'editor') mountChoices(state, post, showDialog, dirty);
  if (page === 'publish') updateJob();
}
function blankEntry(page) {
  const collection = collectionFor(page);
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  const defaults = {
    blog: { section: isSection(page) ? page : 'notes' },
    projects: { stack: [], order: 99 },
    awards: {},
  };
  return {
    collection,
    path: '',
    version: null,
    data: {
      title: '',
      description: '',
      ...(isArticle(collection) ? { date: now.toISOString().slice(0, 10), tags: [], draft: true } : {}),
      ...defaults[collection],
    },
    body: '',
  };
}
function editorRoute(c, path) {
  return `${c}/${path ? encodeURIComponent(path) : 'new'}`;
}
function go(route) {
  location.hash = route;
}
function openEditor(c, path) {
  const route = editorRoute(isSection(state.page) ? state.page : c, path);
  history.pushState(null, '', `#${route}`);
  return navigate(route);
}
// 网址记录当前集合和文件。只有最后一次导航请求可以覆盖当前表单。
async function navigate(route) {
  const [page, id] = route.split('/');
  const seq = ++routeSequence;
  toggleMenu(false);
  if (
    !Object.hasOwn(titles, page) ||
    page === 'editor' ||
    (id && !Object.hasOwn(contentNames, collectionFor(page)))
  ) {
    history.replaceState(null, '', '#blog');
    return navigate('blog');
  }
  if (state.saving || !unsaved()) {
    const form = $('#settings-form, #editor-form');
    if (form) form.inert = false;
    history.replaceState(null, '', `#${state.route}`);
    return;
  }
  try {
    const leavingForm = $('#settings-form, #editor-form');
    if (leavingForm) leavingForm.inert = true;
    let editor = null;
    if (id)
      editor =
        id === 'new'
          ? blankEntry(page)
          : await api(
              `content?collection=${collectionFor(page)}&path=${encodeURIComponent(decodeURIComponent(id))}`,
            );
    if (page === 'publish') {
      state.git = await api('git');
      updateChanges();
    }
    if (seq !== routeSequence) return;
    if (page !== state.route.split('/')[0]) {
      state.filter = '';
      state.category = '';
    }
    state.editor = editor;
    state.route = route;
    state.page = editor ? 'editor' : page;
    previewSequence++;
    dirty(false);
    render();
    window.scrollTo(0, 0);
    if (id === 'new') $('#editor-form [name=title]').focus();
  } catch (error) {
    if (seq !== routeSequence) return;
    history.replaceState(null, '', `#${state.route}`);
    const form = $('#settings-form, #editor-form');
    if (form) form.inert = false;
    if (!$('#main h1')) render();
    toast(error.message, true);
  }
}
function toggleMenu(open) {
  $('#menu').setAttribute('aria-expanded', String(open));
  $('#sidebar').classList.toggle('open', open);
  $('#backdrop').hidden = !open;
}
$('#menu').addEventListener('click', () => toggleMenu(true));
$('#backdrop').addEventListener('click', () => toggleMenu(false));
$('#sidebar').addEventListener('click', (e) => {
  if (e.target.closest('a')) toggleMenu(false);
});
window.addEventListener('hashchange', () => navigate(location.hash.slice(1) || 'blog'));
function updatePath(title) {
  const field = $('#editor-form [name=path]');
  if (!field || field.dataset.custom) return;
  const base = title
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '-')
    .replace(/^\.+|[ .]+$/g, '')
    .replace(/\.md$/i, '')
    .slice(0, 170);
  const reserved = state.editor.collection === 'blog' && isSection(base.toLowerCase());
  field.value = base ? `${base}${reserved ? '-post' : ''}.md` : '';
}
function readBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error('无法读取文件：' + file.name));
    reader.readAsDataURL(file);
  });
}
function changeResume(action) {
  const panel = $('#resume-panel');
  const current = state.settings.data.site.resume;
  const input = $('[name=resumeUpload]', panel);
  const select = $('[name=resume]', panel);
  const file = input.files[0];
  if (action === 'upload' && !file) return;
  if (action === 'upload' && (!/\.pdf$/i.test(file.name) || !file.size || file.size > 10 * 1024 * 1024)) {
    input.value = '';
    toast('请选择不超过 10 MB 的 PDF 简历。', true);
    return;
  }
  if (action !== 'upload') input.value = '';
  if (action !== 'choose') select.selectedIndex = 0;
  const pending = action === 'upload' || action === 'remove' || select.value !== current;
  const removing = action === 'remove';
  panel.toggleAttribute('data-remove', removing);
  $('#resume-title').textContent = pending
    ? removing ? '将移除简历下载' : (file?.name || select.selectedOptions[0].textContent)
    : current ? '简历已就绪' : '尚未上传简历';
  $('#resume-hint').textContent = pending
    ? '点击「保存到本机」后生效。'
    : current ? '可查看当前版本，或上传新版。' : '仅支持 PDF，最大 10 MB。';
  $('#resume-actions').hidden = pending;
  $('[data-action=undo-resume]', panel).hidden = !pending;
  select.closest('label').hidden = pending || select.options.length < 2;
  dirty();
}
async function saveSettings(form) {
  const data = structuredClone(state.settings.data),
    f = new FormData(form);
  const mode = form.dataset.mode;
  let resumeUpload;
  if (mode === 'home' || mode === 'profile') {
    for (const key of ['name', 'tagline', 'intro']) data.site[key] = f.get(key).trim();
  }
  if (mode === 'contact' || mode === 'profile') {
    data.site.email = f.get('email').trim();
    data.site.resume = $('#resume-panel').hasAttribute('data-remove') ? '' : f.get('resume');
    const file = f.get('resumeUpload');
    if (file?.name) resumeUpload = { name: file.name, base64: await readBase64(file) };
    data.site.social = { github: f.get('github').trim(), bilibili: f.get('bilibili').trim() };
  }
  if (mode === 'about' || mode === 'profile') {
    data.about.paragraphs = f
      .get('paragraphs')
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean);
    data.about.skills = $$('#skill-rows .repeater-row').map((row) => ({
      group: $('input', row).value.trim(),
      items: splitTags($$('input', row)[1].value),
    }));
    data.about.timeline = $$('#timeline-rows .timeline-row').map((row) => ({
      time: $('input', row).value.trim(),
      title: $$('input', row)[1].value.trim(),
      desc: $('textarea', row).value.trim(),
    }));
  } else if (mode === 'settings') {
    data.nav = $$('#nav-rows .repeater-row').map((row) => ({
      label: $('input', row).value.trim(),
      href: $$('input', row)[1].value.trim(),
    }));
  }
  await api('settings', { method: 'PUT', body: JSON.stringify({ data, version: state.settings.version, resumeUpload }) });
  dirty(false);
  await reload();
  if (mode === 'contact' || mode === 'profile') render();
  toast('已保存到本机，尚未发布。');
}
async function saveEditor(form) {
  const f = new FormData(form),
    e = state.editor,
    c = e.collection,
    data = { ...e.data };
  data.title = f.get('title').trim();
  data.description = f.get('description').trim();
  const name = e.version ? e.path : f.get('path').trim();
  if (!data.description && !Object.hasOwn(e.data, 'description')) delete data.description;
  if (isArticle(c)) {
    if (c === 'blog') data.section = f.get('section');
    data.date = f.get('date');
    data.tags = readTags(f, 'tags');
    data.draft = f.has('draft');
    if (f.get('category').trim()) data.category = f.get('category').trim();
    else delete data.category;
  }
  if (c === 'projects') {
    data.stack = readTags(f, 'stack');
    const related = f.getAll('relatedPosts');
    if (related.length) data.relatedPosts = related;
    else delete data.relatedPosts;
    for (const key of ['repo', 'link']) {
      if (f.get(key).trim()) data[key] = f.get(key).trim();
      else delete data[key];
    }
  }
  if (c === 'awards')
    for (const key of ['issuer', 'date', 'level']) {
      if (f.get(key).trim()) data[key] = f.get(key).trim();
      else delete data[key];
    }
  if (!isArticle(c)) {
    if (f.get('order') !== '') data.order = Number(f.get('order'));
    else delete data.order;
  }
  if (c !== 'blog') {
    if (f.get('image').trim()) data.image = f.get('image').trim();
    else delete data.image;
  }
  const body = f.get('body');
  const { version } = await post('content', { collection: c, path: name, data, body, version: e.version });
  const firstSave = !e.version;
  state.editor = { collection: c, path: name, data, body, version };
  dirty(false);
  const from = state.route.split('/')[0];
  const sectionChanged = isSection(from) && data.section !== from;
  const route = editorRoute(isSection(from) ? data.section : c, name);
  if (firstSave || sectionChanged) {
    state.route = route;
    history.replaceState(null, '', `#${state.route}`);
  }
  await reload();
  if (firstSave || sectionChanged) render();
  else mountChoices(state, post, showDialog, dirty);
  toast('内容已保存在本机，尚未发布。');
}
async function renderMarkdown() {
  const sequence = ++previewSequence;
  const body = $('#markdown-body')?.value;
  if (body === undefined) return;
  const { previewUrl } = await post('render', { body });
  if (sequence !== previewSequence || !$('#markdown-preview')) return;
  // 正文在没有脚本、表单和同源权限的沙箱中显示，不与后台页面共享 DOM。
  $('#markdown-preview').src = previewUrl;
}
function insertText(text) {
  const editor = $('#markdown-body');
  editor.setRangeText(text, editor.selectionStart, editor.selectionEnd, 'end');
  editor.dispatchEvent(new Event('input', { bubbles: true }));
  editor.focus();
}
function selectFile(accept) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => resolve(input.files[0]);
    input.oncancel = () => resolve(null);
    input.click();
  });
}
function importDialog(el) {
  if (!unsaved()) return;
  const collection = el?.dataset.collection || 'blog';
  importDraft = { collection, section: isSection(state.page) ? state.page : undefined };
  showDialog(
    `<h2>导入到${titles[state.page]}</h2><p>${collection === 'projects' ? '选择 Markdown 项目介绍，自动识别标题、简介、技术栈、仓库链接和配图。导入后检查，再推送到网站。' : '选择 Markdown 文章，自动识别标题、日期、标签和正文，保存为草稿。草稿推送后仍会隐藏。'}原文件保持不变，同名内容会自动另存。</p><div class="stack"><label class="field"><span class="field-label">选择${collection === 'projects' ? '项目介绍' : '文章'}（.md，UTF-8，最多 2 MB）</span><input id="import-markdown" type="file" accept=".md,text/markdown"></label><div id="import-summary" class="notice" hidden></div><div id="import-images" hidden><p class="form-note">正文或封面有本地图片时，请选择配图，或选择包含这些图片的文件夹（含子文件夹）。只会导入引用到的图片。</p><div class="import-pickers"><label class="field"><span class="field-label">选择配图（可多选）</span><input id="import-image-files" type="file" multiple accept=".png,.jpg,.jpeg,.gif,.webp,.avif"></label><label class="field"><span class="field-label">或选择附件文件夹</span><input id="import-image-folder" type="file" webkitdirectory multiple></label></div><p id="import-image-status" class="form-note">尚未选择配图。</p><label class="checkbox-label"><input id="import-allow-missing" type="checkbox">缺失图片稍后补充</label></div><div id="import-error" class="notice error" role="alert" hidden></div></div><p class="form-note">${collection === 'projects' ? '导入后可修改简介、封面与链接，前往「发布与同步」发布到网站。' : '导入后可继续编辑。取消草稿并保存后，再前往「发布与同步」推送，文章才会在网站展示。'}</p><div class="dialog-actions">${button('取消', 'close-dialog', '', 'ghost')}${button('导入并保存', 'do-import', 'upload', 'primary', 'id="import-confirm" disabled')}</div>`,
  );
}
async function prepareSelectedArticle(file) {
  const draft = (importDraft = {
    collection: importDraft?.collection || 'blog',
    section: importDraft?.section,
    file,
    files: new Map(),
  });
  $('#import-confirm').disabled = true;
  $('#import-summary').hidden = true;
  $('#import-error').hidden = true;
  $('#import-images').hidden = true;
  for (const id of ['import-image-files', 'import-image-folder']) $(`#${id}`).value = '';
  $('#import-allow-missing').checked = false;
  $('#import-image-status').textContent = '尚未选择配图。';
  if (!file) return;
  try {
    if (file.size > 2 * 1024 * 1024) throw new Error('文章不能超过 2 MB。');
    const date = new Date(file.lastModified);
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    let text;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    } catch {
      throw new Error('无法按 UTF-8 读取文章，请在原编辑器中另存为 UTF-8 编码后导入。');
    }
    draft.input = {
      collection: draft.collection,
      section: draft.section,
      name: file.name,
      text,
      date: date.toISOString().slice(0, 10),
    };
    draft.prepared = await post('import/prepare', draft.input);
    if (importDraft !== draft || !$('#import-summary')) return;
    const p = draft.prepared;
    $('#import-summary').innerHTML =
      `<strong>${esc(p.data.title)}</strong><br>${isArticle(p.collection) ? `日期：${esc(p.data.date)} · ` : `项目简介：${esc(p.data.description)}<br>`}自动保存为：${esc(p.path)}<br>状态：${isArticle(p.collection) ? '草稿（推送后仍隐藏，需取消草稿并保存）' : '待发布（推送后展示）'}${p.references.length ? `<br>本地图片引用：${p.references.length} 处<div class="import-refs">${p.references.map((ref) => `<div>${esc(ref)}</div>`).join('')}</div>` : '<br>没有需要导入的本地图片。'}${p.notes.length ? `<br>${p.notes.map(esc).join('<br>')}` : ''}`;
    $('#import-summary').hidden = false;
    $('#import-images').hidden = !p.references.length;
    $('#import-confirm').disabled = false;
  } catch (error) {
    if (importDraft === draft && $('#import-error')) {
      $('#import-error').textContent = error.message;
      $('#import-error').hidden = false;
    }
  }
}
function collectImportImages(files) {
  if (!importDraft?.prepared) return;
  for (const file of files) {
    if (!/\.(png|jpe?g|gif|webp|avif)$/i.test(file.name)) continue;
    const key = file.webkitRelativePath ? file.webkitRelativePath.split('/').slice(1).join('/') : file.name;
    importDraft.files.set(key, file);
  }
  $('#import-image-status').textContent =
    `已选择 ${importDraft.files.size} 张图片。只复制正文引用的图片；同名歧义会提示处理。`;
}
async function completeImport() {
  if (!importDraft?.prepared) return;
  const draft = importDraft,
    controls = $$('input,button', $('#modal-content'));
  controls.forEach((el) => (el.disabled = true));
  $('#import-error').hidden = true;
  try {
    const names = new Set(
      draft.prepared.references.map((ref) => {
        try {
          return decodeURIComponent(ref.split(/[?#]/)[0]).replace(/\\/g, '/').split('/').pop().toLowerCase();
        } catch {
          return ref.split('/').pop().toLowerCase();
        }
      }),
    );
    const assets = [];
    let bytes = 0;
    for (const [path, file] of draft.files) {
      if (!names.has(file.name.toLowerCase())) continue;
      bytes += file.size;
      if (file.size > 10 * 1024 * 1024 || bytes > 11 * 1024 * 1024)
        throw new Error('本次引用的图片过大，请压缩后再导入（单张不超过 10 MB）。');
      assets.push({
        path,
        base64: await readBase64(file),
      });
    }
    const payload = { ...draft.input, assets, allowMissing: $('#import-allow-missing').checked };
    if (new Blob([JSON.stringify(payload)]).size > 15 * 1024 * 1024)
      throw new Error('文章和图片总大小超过导入限制，请压缩图片后重试。');
    const result = await post('import', payload);
    $('#modal').close();
    importDraft = null;
    dirty(false);
    await reload();
    await openEditor(result.collection, result.path);
    if (result.missing.length)
      $('#editor-form').insertAdjacentHTML(
        'afterbegin',
        `<div class="notice warning">内容已导入，以下图片需要补充：${result.missing.map(esc).join('、')}。可以使用正文工具栏的「上传图片」替换原链接。</div>`,
      );
    toast(
      `已导入${contentNames[result.collection]}和 ${result.images} 张图片${isArticle(result.collection) ? '，保存为草稿' : '，可检查后发布'}。`,
    );
  } catch (error) {
    $('#import-error').textContent = error.message;
    $('#import-error').hidden = false;
  } finally {
    controls.forEach((el) => {
      if (el.isConnected) el.disabled = false;
    });
  }
}
function updateCover(name) {
  const input = $('#editor-form [name=image]'),
    pic = $('.cover-preview');
  if (!pic || !input) return;
  input.value = name;
  pic.hidden = !name;
  if (name) pic.src = `/${pic.dataset.folder}/${encodeURIComponent(name)}`;
  else pic.removeAttribute('src');
  dirty();
}
function chooseCover() {
  const bucket = coverFolder(state.editor.collection);
  const items = state.media.filter((m) => m.bucket === bucket && !m.name.includes('/'));
  const grid = items
    .map(
      (m) =>
        `<button type="button" class="cover-choice" data-action="use-cover" data-name="${esc(m.name)}"><img src="${esc(m.url)}" loading="lazy" alt="">${esc(m.name)}</button>`,
    )
    .join('');
  showDialog(
    `<h2>选择图片</h2>${items.length ? `<div class="cover-picker">${grid}</div>` : empty('还没有图片，请先上传。')}<div class="dialog-actions">${button('取消', 'close-dialog')}</div>`,
  );
}
async function upload(bucket, use) {
  const owner = state.route;
  const file = await selectFile(bucket === 'resumes' ? '.pdf' : '.png,.jpg,.jpeg,.gif,.webp,.avif');
  if (!file) return;
  if (file.size > 10 * 1024 * 1024) throw new Error('单个文件不能超过 10 MB。');
  toast('正在上传…');
  const base64 = await readBase64(file);
  const item = await post('upload', { bucket, name: file.name, base64 });
  if (owner !== state.route) {
    toast('文件已上传到素材库。');
    return;
  }
  if (use) state.media.push(item);
  if (use === 'inline') insertText(`\n![${file.name.replace(/[\[\]]/g, '')}](${item.url})\n`);
  else if (use === 'cover') updateCover(item.name);
  else {
    state.mediaBucket = bucket;
    state.mediaQuery = '';
    await reload();
    if (owner === state.route) render();
  }
  toast(use ? '图片已上传，保存内容后生效。' : '上传完成。');
}
function showDialog(html) {
  $('#modal-content').innerHTML = html;
  $('#modal-content h2').id = 'dialog-title';
  $('#modal').showModal();
}
async function switchEditor(el) {
  const preview = el.dataset.tab === 'preview';

  $('#markdown-body').hidden = preview;
  $('#markdown-preview').hidden = !preview;
  $('#formatting').hidden = preview;
  $$('.editor-tools .tab').forEach((t) => {
    t.classList.toggle('active', t === el);
    t.setAttribute('aria-pressed', String(t === el));
  });
  if (preview) {
    $('#markdown-preview').removeAttribute('src');
    await renderMarkdown();
  } else {
    previewSequence++;
    $('#markdown-body').focus();
  }
}
function refreshPublish() {
  updateChanges();
  if (state.page === 'publish') {
    const message = $('[name=commit-message]')?.value;
    render();
    if (message !== undefined) $('[name=commit-message]').value = message;
  }
}
function updateJob() {
  if (!$('#job-status') || !state.job) return;
  const job = state.job;
  $('#job-status').innerHTML =
    `${job.state === 'running' ? '<span class="spinner"></span>' : icon(job.state === 'success' ? 'check' : 'clock')}${esc(job.stage)}`;
  $('#job-log').textContent = job.logs.join('').replace(/\x1b\[[0-9;]*m/g, '');
  $('#job-log').scrollTop = $('#job-log').scrollHeight;
  $('#job-error').innerHTML = job.error
    ? `<div class="notice error"><strong>未完成</strong><div class="error-detail">${esc(job.error)}</div></div>`
    : job.state === 'success' && !job.checkOnly
      ? '<div class="notice">已推送 GitHub。线上是否部署成功，请打开「部署记录」查看。</div>'
      : '';
  $$('[data-action="confirm-publish"], [data-action="check-build"]').forEach(
    (el) => (el.disabled = job.state === 'running'),
  );
}
async function pollJob() {
  clearTimeout(pollTimer);
  try {
    state.job = await api('job');
    updateJob();
    if (state.job?.state === 'running') pollTimer = setTimeout(pollJob, 900);
    else if (state.job) {
      state.git = await api('git');
      refreshPublish();
      toast(
        state.job.state === 'success'
          ? state.job.checkOnly
            ? '构建检查通过。'
            : '已推送到 GitHub，请查看部署记录。'
          : '操作未完成，请查看发布日志。',
        state.job.state === 'error',
      );
    }
  } catch (error) {
    toast('无法读取发布状态：' + error.message, true);
    pollTimer = setTimeout(pollJob, 3000);
  }
}
async function startJob(checkOnly) {
  const message = $('[name=commit-message]')?.value || '更新网站内容';
  state.job = await post('publish', { message, snapshot: state.git.snapshot, checkOnly });
  updateJob();
  pollJob();
}
const actions = {
  import: importDialog,
  'do-import': completeImport,
  new: (el) => openEditor(el.dataset.collection),
  edit: (el) => openEditor(el.dataset.collection, el.dataset.path),
  back: () => go(state.route.split('/')[0]),
  'remove-row': (el) => {
    el.closest('.repeater-row, .timeline-row').remove();
    dirty();
  },
  'add-skill': () => {
    $('#skill-rows').insertAdjacentHTML('beforeend', skillRows([{ group: '', items: [] }]));
    dirty();
  },
  'add-timeline': () => {
    $('#timeline-rows').insertAdjacentHTML('beforeend', timelineRows([{ time: '', title: '', desc: '' }]));
    dirty();
  },
  'add-nav': () => {
    $('#nav-rows').insertAdjacentHTML('beforeend', navRow({ label: '', href: '/' }, Date.now()));
    dirty();
  },
  delete: (el) => {
    const p = state.content[el.dataset.collection].find((p) => p.path === el.dataset.path);
    showDialog(
      `<h2>删除这${contentNames[p.collection] === '文章' ? '篇文章' : '项内容'}？</h2><p>「${esc(p.data.title)}」将从本机内容列表移除。发布后网站也会移除这项内容，原文件会保存在本机的 .admin-backups 目录。</p><div class="dialog-actions">${button('取消', 'close-dialog', '', 'ghost')}${button('确认删除', 'do-delete', 'trash', 'danger', `data-collection="${p.collection}" data-path="${esc(p.path)}" data-version="${p.version}"`)}</div>`,
    );
  },
  'do-delete': async (el) => {
    await api('content', {
      method: 'DELETE',
      body: JSON.stringify({
        collection: el.dataset.collection,
        path: el.dataset.path,
        version: el.dataset.version,
      }),
    });
    $('#modal').close();
    await reload();
    render();
    toast('已删除，原文件已保留本地备份。');
  },
  'close-dialog': () => $('#modal').close(),
  'editor-tab': switchEditor,
  'pick-cover': chooseCover,
  'use-cover': (el) => {
    updateCover(el.dataset.name);
    $('#modal').close();
  },
  insert: (el) =>
    insertText(el.dataset.snippet === 'code' ? '\n```c\n// 在这里写代码\n```\n' : `\n${el.dataset.text}\n`),
  'upload-resume': () => $('[name=resumeUpload]').click(),
  'remove-resume': () => changeResume('remove'),
  'undo-resume': () => changeResume('undo'),
  'editor-upload': () => upload('blog-assets', 'inline'),
  'cover-upload': () => upload(coverFolder(state.editor.collection), 'cover'),
  'media-upload': () => upload($('#upload-bucket').value),
  'copy-media': async (el) => {
    const text =
      el.dataset.bucket === 'blog-assets'
        ? `![${el.dataset.name}](${el.dataset.url})`
        : el.dataset.bucket === 'resumes'
          ? `resumes/${el.dataset.name}`
          : el.dataset.name;
    await navigator.clipboard.writeText(text);
    toast('已复制。');
  },
  'refresh-git': async () => {
    state.git = await api('git');
    refreshPublish();
    toast('发布清单已刷新。');
  },
  'check-build': () => startJob(true),
  'confirm-publish': async () => {
    state.git = await api('git');
    const git = state.git;
    showDialog(
      `<h2>确认发布到 GitHub</h2><p>将构建网站，并提交下方 ${git.changes.length} 个文件的修改，随后推送本地提交到 <strong>${esc(repoName())} / main</strong>。草稿源文件也会进入 GitHub 仓库。</p>${draftNotice()}${git.changes.length ? `<div class="dialog-changes">${changeList(git.changes)}</div>` : '<div class="notice">没有文件改动，本次将构建检查并重试推送本地提交。</div>'}<div class="dialog-actions">${button('再检查一下', 'close-dialog', '', 'ghost')}${button('确认并发布', 'do-publish', 'upload', 'primary')}</div>`,
    );
  },
  'do-publish': async () => {
    $('#modal').close();
    await startJob(false);
  },
};
document.addEventListener('click', async (event) => {
  const el = event.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const action = actions[el.dataset.action];
  if (!action) return;
  el.disabled = true;
  try {
    await action(el);
  } catch (error) {
    toast(error.message, true);
  } finally {
    if (el.isConnected) {
      el.disabled = false;
      if (state.page === 'publish') updateJob();
    }
  }
});
document.addEventListener('submit', async (event) => {
  const form = event.target;
  if (!form.matches('#settings-form,#editor-form')) return;
  event.preventDefault();
  if (state.saving || form.inert) return;
  const focus = document.activeElement;
  const controls = $$('input,textarea,select,button', form).filter((e) => !e.disabled);
  state.saving = true;
  try {
    // 先读取表单，再锁定控件，避免保存期间继续修改。
    const task = form.id === 'editor-form' ? saveEditor(form) : saveSettings(form);
    controls.forEach((e) => (e.disabled = true));
    await task;
  } catch (error) {
    toast(error.message, true);
  } finally {
    state.saving = false;
    controls.forEach((e) => (e.disabled = false));
    if (focus.isConnected) focus.focus({ preventScroll: true });
  }
});
document.addEventListener('input', (event) => {
  const el = event.target;
  if (el.id === 'related-search') {
    const search = el.value.trim().toLowerCase();
    const rows = $$('.related-option');
    // 过滤只隐藏选项，不重建复选框；搜索前的勾选也会随表单保存。
    for (const row of rows) row.hidden = !row.dataset.keywords.includes(search);
    $('#related-empty').hidden = rows.some((row) => !row.hidden);
    return;
  }
  if (el.id !== 'summary-preset' && el.name !== 'resumeUpload' && el.closest('#settings-form,#editor-form')) dirty();
  if (el.name === 'title') updatePath(el.value);
  if (el.name === 'path') el.dataset.custom = 'true';
  if (el.name === 'draft') $('#draft-help').textContent = draftHelp(el.checked);
  if (el.id === 'content-search') {
    state.filter = el.value;
    $('#list-results').innerHTML = listItems(state.page);
  }
  if (el.id === 'media-search') {
    state.mediaQuery = el.value;
    $('#media-results').innerHTML = mediaResults();
  }
  if (el.id === 'markdown-body') $('#word-count').textContent = `${el.value.replace(/\s/g, '').length} 字`;
});
document.addEventListener('change', (event) => {
  if (event.target.id === 'related-search') return;
  if (event.target.name === 'relatedPosts')
    $('#related-count').textContent = `已选 ${$$('[name=relatedPosts]:checked').length} 篇`;
  if (event.target.name === 'resumeUpload') return changeResume('upload');
  if (event.target.name === 'resume') return changeResume('choose');
  if (event.target.name === 'image') updateCover(event.target.value.trim());
  if (event.target.id === 'import-markdown') prepareSelectedArticle(event.target.files[0]);
  if (['import-image-files', 'import-image-folder'].includes(event.target.id))
    collectImportImages(event.target.files);
  if (event.target.id === 'draft-filter') {
    state.category = event.target.value;
    $('#list-results').innerHTML = listItems(state.page);
  }
  if (event.target.id === 'media-filter') {
    state.mediaBucket = event.target.value;
    render();
  }
  if (event.target.id !== 'summary-preset' && event.target.closest('#settings-form, #editor-form')) dirty();
});
$('#preview-site').addEventListener('click', async () => {
  // 前台预览只读取磁盘文件。未保存或草稿在编辑器的隔离窗口预览。
  if (state.saving) {
    toast('请等待保存完成。');
    return;
  }
  if (
    state.page === 'editor' &&
    state.editor.collection !== 'awards' &&
    (state.dirty || state.editor.data.draft || !state.editor.version)
  ) {
    try {
      await switchEditor($('[data-tab=preview]'));
    } catch (error) {
      toast(error.message, true);
      return;
    }
    if (!$('#markdown-preview')) return;
    $('#markdown-preview').scrollIntoView({ block: 'center' });
    toast('当前内容尚未保存或为草稿，已切换到正文预览。');
    return;
  }
  if (state.dirty) {
    toast('请先保存到本机，再预览网站。');
    return;
  }

  const el = $('#preview-site');
  el.disabled = true;
  const view = state.page === 'editor' ? state.editor.collection : location.hash ? state.page : 'home';
  const target = state.page === 'editor' && view === 'blog' ? sectionOf(state.editor) : view;
  const pagePath = isSection(target)
    ? `/blog/${target}`
    : target === 'awards'
      ? '/about'
      : ['blog', 'projects', 'playground', 'life', 'about', 'contact'].includes(target)
        ? `/${target}`
        : '/';
  const win = window.open('about:blank', '_blank');
  if (win) win.opener = null;
  try {
    toast('正在启动网站预览…');
    const result = await post('preview-site', {});
    result.url += pagePath;
    toast('网站预览已启动，已保存的修改会自动更新。');
    if (win) win.location.href = result.url;
    else
      showDialog(
        `<h2>网站预览已启动</h2><p>浏览器未自动打开新标签页，请点击下方按钮查看网站。已保存的修改会自动更新到预览中。</p><div class="dialog-actions">${button('关闭', 'close-dialog', '', 'ghost')}<a class="button primary" href="${esc(result.url)}" target="_blank" rel="noopener">${icon('external')}打开网站预览</a></div>`,
      );
  } catch (error) {
    win?.close();
    toast(error.message, true);
  } finally {
    el.disabled = false;
  }
});
document.addEventListener('keydown', (event) => {
  if (event.target.id === 'related-search' && event.key === 'Enter' && !event.isComposing) event.preventDefault();
  if (event.key === 'Escape' && !$('#modal').open) toggleMenu(false);
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    const form = $('#editor-form,#settings-form');
    if (form) {
      event.preventDefault();
      if (!state.saving && !$('#modal').open) form.requestSubmit();
    }
  }
});
try {
  await reload();
  state.job = await api('job');
  await navigate(location.hash.slice(1) || 'blog');
  if (state.job?.state === 'running') pollJob();
} catch (error) {
  $('#main').innerHTML =
    `<div class="notice error"><h2>后台暂时无法读取内容</h2><p>${esc(error.message)}</p><p>请检查启动终端中的错误信息，处理后刷新页面。</p></div>`;
}
