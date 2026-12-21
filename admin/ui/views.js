// 各页面与列表共用一份只读视图输入。操作由 app.js 的 data-action 事件委托处理。
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const icons = {
  home: '<path d="M3 10l9-7 9 7v11h-7v-7h-4v7H3Z"/>',
  chip: '<path d="M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3"/>',
  camera: '<path d="M3 7h4l2-3h6l2 3h4v13H3Z"/><circle cx="12" cy="13" r="4"/>',
  mail: '<path d="M3 5h18v14H3zM3 6l9 7 9-7"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  search: '<circle cx="10.5" cy="10.5" r="7"/><path d="M16 16l5 5"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  back: '<path d="M20 12H4m6 6-6-6 6-6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5"/>',
  box: '<path d="m12 2 10 5-10 5L2 7l10-5ZM2 7v10l10 5 10-5V7M12 12v10M7 4.5l10 5"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="m8 13-2 9 6-3 6 3-2-9"/>',
  image:
    '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 16-6-6L3 21"/>',
  settings:
    '<path d="m9 3 1-1h4l1 3 3 1 3 2-1 4 1 4-3 2-3 1-1 3h-4l-1-3-3-1-3-2 1-4-1-4 3-2 3-1z"/><circle cx="12" cy="12" r="3"/>',
  git: '<circle cx="6" cy="5" r="3"/><circle cx="6" cy="19" r="3"/><circle cx="18" cy="6" r="3"/><path d="M6 8v8M18 9v1a5 5 0 0 1-5 5H6"/>',
  external: '<path d="M15 3h6v6M10 14 21 3M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/>',
  shield: '<path d="m12 2 9 4v6c0 5-9 10-9 10S3 17 3 12V6zM8 12l3 3 5-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M3 15v5a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-5"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  refresh: '<path d="M20 7a9 9 0 1 0 1 9M20 2v6h-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  code: '<path d="m8 6-6 6 6 6m8-12 6 6-6 6M14 3l-4 18"/>',
  link: '<path d="m10 13 4-4M8 15l-2 2a3 3 0 0 0 4 4l4-4a3 3 0 0 0-1-5M16 9l2-2a3 3 0 0 0-4-4l-4 4a3 3 0 0 0 1 5"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.file}</svg>`;
const titles = {
  home: '首页',
  projects: '工程项目',
  playground: '创客空间',
  blog: '技术博客',
  notes: '技术笔记',
  debug: 'Debug日记',
  life: '生活记录',
  about: '关于我',
  contact: '联系我',
  awards: '荣誉证书',
  media: '素材库',
  profile: '个人资料',
  settings: '网站设置',
  publish: '发布与同步',
  editor: '内容编辑',
};
const contentNames = { blog: '文章', projects: '项目', playground: '作品', life: '记录', awards: '证书' };
export const isSection = (page) => page === 'notes' || page === 'debug';
export const collectionFor = (page) => (isSection(page) ? 'blog' : page);
export const isArticle = (c) => ['blog', 'playground', 'life'].includes(c);
export const coverFolder = (c) => (c === 'projects' ? 'projects' : c === 'awards' ? 'certs' : 'blog-assets');
export const sectionOf = (entry) => (entry.data.section === 'debug' ? 'debug' : 'notes');
export const cat = (entry) =>
  entry.data.category || (entry.path.includes('/') ? entry.path.split('/').at(-2) : '未分类');

export { esc, icon, titles, contentNames };

export function createViews(state) {
  function heading(title, desc = '', actions = '') {
    return `<div class="page-heading"><div><h1>${title}</h1>${desc ? `<p>${desc}</p>` : ''}</div><div class="heading-actions">${actions}</div></div>`;
  }
  function button(label, action, name = '', style = '', attrs = '') {
    return `<button type="button" class="button ${style}" data-action="${action}" ${attrs}>${name ? icon(name) : ''}${label}</button>`;
  }
  function panel(title, body, description = '', action = '') {
    return `<section class="panel"><div class="panel-head"><div><h2>${title}</h2>${description ? `<p>${description}</p>` : ''}</div>${action}</div><div class="panel-body">${body}</div></section>`;
  }
  function field(label, name, value = '', options = {}) {
    const attrs = `${options.required ? 'required' : ''} ${options.disabled ? 'disabled' : ''} ${options.placeholder ? `placeholder="${esc(options.placeholder)}"` : ''}`;
    return `<label class="field ${options.full ? 'full' : ''}"><span class="field-label">${label}${options.required ? ' <span class="muted">*</span>' : ''}</span>${options.textarea ? `<textarea name="${name}" ${attrs} rows="${options.rows || 4}">${esc(value)}</textarea>` : `<input type="${options.type || 'text'}" name="${name}" value="${esc(value)}" ${attrs}>`}${options.hint ? `<span class="field-hint">${options.hint}</span>` : ''}</label>`;
  }
  const empty = (title, desc = '') =>
    `<div class="empty">${icon('file')}<strong>${title}</strong>${desc}</div>`;
  function repoName() {
    return (state.git?.remote || '')
      .replace(/^https:\/\/github.com\//, '')
      .replace(/^git@github.com:/, '')
      .replace(/\.git$/, '');
  }
  function importButton(c) {
    return c === 'awards' ? '' : button('导入 Markdown', 'import', 'upload', '', `data-collection="${c}"`);
  }
  function draftNotice() {
    const drafts = Object.values(state.content)
      .flat()
      .filter((p) => isArticle(p.collection) && p.data.draft);
    if (!drafts.length) return '';
    return `<div class="notice warning">${drafts.length} 篇草稿不会显示在网站上，但源文件会提交到公开仓库：${drafts.map((p) => esc(p.data.title)).join('、')}。</div>`;
  }
  function saveActions(newEntry = false) {
    return `<span class="save-status" id="save-status" role="status">${newEntry ? '尚未保存' : '已保存到本机'}</span>
  <button class="button primary" type="submit" title="保存到本机 (Ctrl+S)">${icon('check')}保存到本机</button>`;
  }
  function searchField(id, value, placeholder) {
    return `<label class="search">${icon('search')}<input type="search" id="${id}" aria-label="${placeholder}" placeholder="${placeholder}" value="${esc(value)}"></label>`;
  }
  function contentList(page) {
    const c = collectionFor(page);
    const name = isSection(page) ? titles[page] : contentNames[c];
    const intro = {
      blog: '技术笔记和 Debug日记都在这里。草稿仅在前台隐藏，源文件仍会提交。',
      notes: '记录原理、用法和学习笔记。',
      debug: '记录问题现象、排查过程和解决方法。',
      playground: '放好玩的 DIY 作品和实验。可以添加封面、照片和制作过程。',
      life: '记录旅行和日常。草稿也会提交到公开仓库，请勿存放私密内容。',
      projects: '按排序值从小到大展示，前三个项目出现在首页。',
      awards: '展示在「关于我」页面，前四项默认展开。',
    }[page];
    const labels = isArticle(c)
      ? [`${contentNames[c]}标题`, '分类', '展示状态', '日期']
      : {
          projects: ['项目名称', '技术栈', '排序'],
          awards: ['荣誉名称', '等级', '排序'],
        }[c];
    return (
      heading(
        titles[page],
        intro,
        importButton(c) + button(`新建${name}`, 'new', 'plus', 'primary', `data-collection="${c}"`),
      ) +
      `<section class="content-index">
    <div class="toolbar">${searchField('content-search', state.filter, isArticle(c) ? '搜索标题、分类或标签' : c === 'projects' ? '搜索项目或技术栈' : '搜索荣誉、等级或机构')}
    ${
      isArticle(c)
        ? `<select id="draft-filter" aria-label="筛选状态">${[
            ['', '全部状态'],
            ['public', '公开'],
            ['draft', '草稿'],
          ]
            .map(([v, t]) => `<option value="${v}" ${state.category === v ? 'selected' : ''}>${t}</option>`)
            .join('')}</select>`
        : ''
    }</div>
    <div class="records ${c}"><div class="record table-head">${labels.map((label) => `<span>${label}</span>`).join('')}<span>操作</span></div>
    <div id="list-results">${listItems(page)}</div></div>
  </section>`
    );
  }
  function listItems(page) {
    const c = collectionFor(page);
    const kw = state.filter.trim().toLowerCase();
    const entries = state.content[c]
      .filter((p) => {
        const d = p.data;
        if (isSection(page) && sectionOf(p) !== page) return false;
        const keys = [
          c === 'blog' ? titles[sectionOf(p)] : '',
          d.title,
          d.description,
          d.level,
          d.issuer,
          cat(p),
          p.path,
          d.tags,
          d.stack,
        ];
        return (
          keys.join(' ').toLowerCase().includes(kw) &&
          (!state.category || (state.category === 'draft') === Boolean(d.draft))
        );
      })
      .sort((a, b) => {
        const byDate = String(b.data.date || '').localeCompare(String(a.data.date || ''));
        if (isArticle(c)) return byDate;
        const fallback = c === 'awards' ? 999 : 99;
        return (a.data.order ?? fallback) - (b.data.order ?? fallback) || (c === 'awards' ? byDate : 0);
      });
    if (!entries.length)
      return empty(
        state.filter || state.category
          ? '没有匹配的内容'
          : `还没有${isSection(page) ? titles[page] : contentNames[c]}`,
        state.filter || state.category
          ? '试试其他关键词或筛选条件。'
          : `点击上方「新建${isSection(page) ? titles[page] : contentNames[c]}」开始。`,
      );
    return entries
      .map((p) => {
        const d = p.data;
        const attrs = `data-collection="${c}" data-path="${esc(p.path)}"`;
        const detail =
          p.error ||
          (isArticle(c)
            ? [
                page === 'blog' ? titles[sectionOf(p)] : '',
                (d.tags || []).map((t) => '#' + t).join('  ') || `${p.words || 0} 字`,
              ]
                .filter(Boolean)
                .join(' · ')
            : c === 'projects'
              ? d.description
              : [d.issuer, d.date].filter(Boolean).join(' · '));
        const info = isArticle(c)
          ? `<span>${esc(cat(p))}</span><span><span class="badge ${d.draft || p.error ? 'draft' : ''}">${p.error ? '格式异常' : d.draft ? '草稿' : '公开'}</span></span><span class="date">${esc(d.date)}</span>`
          : `<span>${esc(c === 'projects' ? (d.stack || []).join(' · ') : d.level)}</span><span class="order">${esc(d.order ?? '—')}</span>`;
        return `<article class="record">
      <button class="entry" data-action="edit" ${attrs}><span class="entry-icon">${icon({ blog: 'file', projects: 'box', awards: 'award', playground: 'chip', life: 'camera' }[c])}</span>
      <span><strong>${esc(d.title)}</strong>${detail ? `<small>${esc(detail)}</small>` : ''}</span></button>
      ${info}
      <div class="row actions">${button('编辑', 'edit', '', 'link', attrs)}${button('', 'delete', 'trash', 'icon-only', `aria-label="删除 ${esc(d.title)}" title="删除" ${attrs}`)}</div>
    </article>`;
      })
      .join('');
  }
  function skillRows(skills) {
    return skills
      .map(
        (s, i) =>
          `<div class="repeater-row">${field('技能分组', `skill-group-${i}`, s.group)}${field('技能（用逗号分隔）', `skill-items-${i}`, s.items.join(', '))}${button('', 'remove-row', 'trash', 'ghost icon-only', 'aria-label="删除技能分组"')}</div>`,
      )
      .join('');
  }
  function timelineRows(items) {
    return items
      .map(
        (t, i) =>
          `<div class="timeline-row">${field('时间', `time-${i}`, t.time)}${field('经历标题', `title-${i}`, t.title)}${button('', 'remove-row', 'trash', 'ghost icon-only', 'aria-label="删除经历"')}${field('经历描述', `desc-${i}`, t.desc, { textarea: true, rows: 2 })}</div>`,
      )
      .join('');
  }
  function navRow(n, i) {
    return `<div class="repeater-row">${field('导航名称', `nav-label-${i}`, n.label, { required: true })}${field('站内路径', `nav-href-${i}`, n.href, { required: true })}${button('', 'remove-row', 'trash', 'ghost icon-only', 'aria-label="删除导航"')}</div>`;
  }
  function resumePanel(current) {
    const files = state.media.filter((m) => m.bucket === 'resumes' && /\.pdf$/i.test(m.name));
    const otherFiles = files.filter((m) => `resumes/${m.name}` !== current);
    const url = current && '/' + current.split('/').map(encodeURIComponent).join('/');
    const choices = otherFiles.map((m) => `<option value="resumes/${esc(m.name)}">${esc(m.name)}</option>`);
    return panel(
      '简历下载',
      `<div class="stack" id="resume-panel">
        <input type="file" name="resumeUpload" accept=".pdf,application/pdf" hidden>
        <div class="resume-row">
          <span class="entry-icon">${icon('file')}</span>
          <div class="resume-info" role="status">
            <strong id="resume-title">${current ? '简历已就绪' : '尚未上传简历'}</strong>
            <span class="form-note" id="resume-hint">${current ? '可查看当前版本，或上传新版。' : '仅支持 PDF，最大 10 MB。'}</span>
          </div>
          <div class="row wrap" id="resume-actions">
            ${current ? `<a class="button small" href="${esc(url)}" target="_blank" rel="noopener">查看 PDF${icon('external')}</a>` : ''}
            ${button(current ? '替换简历' : '上传简历', 'upload-resume', 'upload', 'small primary')}
            ${current ? button('移除', 'remove-resume', '', 'link') : ''}
          </div>
          ${button('撤销', 'undo-resume', '', 'small', 'hidden')}
        </div>
        <label class="field" ${choices.length ? '' : 'hidden'}><span class="field-label">或从素材库选择</span>
          <select name="resume"><option value="${esc(current)}">${current ? '保持当前简历' : '不使用素材库文件'}</option>${choices.join('')}</select>
        </label>
        <p class="form-note">保存后，「关于我」和「联系我」会显示下载按钮。发布后 PDF 将进入公开仓库，请使用脱敏版。</p>
      </div>`,
    );
  }
  function profile() {
    const { site, about } = state.settings.data;
    const mode = state.page;
    const show = (key) => mode === key || mode === 'profile';
    return `<form id="settings-form" data-mode="${mode}">
 ${heading(titles[mode], '', saveActions())}
 <div class="settings-stack">
 ${show('home') ? panel('首页介绍', `<div class="fields">${field('显示名字', 'name', site.name, { required: true })}${field('一句话定位', 'tagline', site.tagline)}${field('首页简介', 'intro', site.intro, { textarea: true, rows: 2, full: true })}</div>`, '下方精选项目和最新博客自动更新，不用重复填写。') : ''}
 ${
   show('contact')
     ? panel(
         '联系方式',
         `<div class="fields">
 ${field('联系邮箱', 'email', site.email, { type: 'email' })}${field('GitHub 主页', 'github', site.social.github, { type: 'url' })}
 ${field('Bilibili 主页', 'bilibili', site.social.bilibili, { type: 'url' })}
 </div>`,
       ) + resumePanel(site.resume)
     : ''
 }
 ${
   show('about')
     ? `${panel('关于我', field('详细介绍（段落之间留一空行）', 'paragraphs', about.paragraphs.join('\n\n'), { textarea: true, rows: 6 }))}
 ${panel('技能栈', `<div id="skill-rows">${skillRows(about.skills)}</div>`, '', button('添加分组', 'add-skill', 'plus', 'small'))}
 ${panel('成长经历', `<div id="timeline-rows">${timelineRows(about.timeline)}</div>`, '', button('添加经历', 'add-timeline', 'plus', 'small'))}
 <div class="row wrap"><a class="button" href="#awards">${icon('award')}管理荣誉证书</a>${mode === 'about' ? `<a class="button" href="#contact">${icon('file')}管理简历</a>` : ''}</div>`
     : ''
 }
 </div></form>`;
  }
  function settingsPage() {
    const { nav } = state.settings.data;
    return `<form id="settings-form" data-mode="settings">${heading('网站设置', '', saveActions())}
 <div class="settings-stack">
 ${panel('顶部导航', `<div id="nav-rows">${nav.map(navRow).join('')}</div>`, '按列表顺序展示。「/blog」下自动包含技术笔记和 Debug日记。', button('添加导航', 'add-nav', 'plus', 'small'))}
 </div></form>`;
  }
  function properties(e) {
    const { collection: c, data: d } = e;
    const order = field('排序（越小越靠前）', 'order', d.order ?? (c === 'projects' ? 99 : ''), {
      type: 'number',
    });
    if (c === 'projects')
      return `<div data-choice="stack"></div>${order}
   ${field('代码仓库', 'repo', d.repo, { type: 'url' })}${field('演示链接', 'link', d.link, { type: 'url', placeholder: '留空时识别正文中的 B 站视频' })}`;
    if (c === 'awards')
      return `${field('颁发机构', 'issuer', d.issuer)}${field('奖项等级', 'level', d.level)}${field('获奖日期', 'date', d.date, { type: 'date' })}${order}`;
    return `<div><label class="checkbox-label"><input type="checkbox" name="draft" ${d.draft ? 'checked' : ''}>存为草稿</label>
    <p class="field-hint" id="draft-help">${draftHelp(d.draft)}</p></div>
    ${c === 'blog' ? `<label class="field"><span class="field-label">博客栏目</span><select name="section"><option value="notes">技术笔记</option><option value="debug" ${sectionOf(e) === 'debug' ? 'selected' : ''}>Debug日记</option></select></label>` : ''}
    ${field('日期', 'date', d.date, { type: 'date', required: true })}
    <div data-choice="category"></div>
    <div data-choice="tags"></div>`;
  }
  function draftHelp(draft) {
    return draft ? '前台不显示，源文件仍会提交到仓库。' : '保存并发布后会展示在网站上。';
  }
  function relatedPostsPanel(relatedPosts = []) {
    // 文件名在技术博客中唯一，改文章标题、移动分类文件夹不会丢失关联。
    const namesInFile = Array.isArray(relatedPosts) ? relatedPosts : [relatedPosts];
    const selected = new Set(namesInFile.filter((name) => typeof name === 'string' && name));
    const posts = state.content.blog
      .filter((entry) => !entry.error)
      .sort((a, b) => String(b.data.date).localeCompare(String(a.data.date)));
    const byName = new Map(posts.map((post) => [post.path.split('/').pop(), post]));
    const names = new Set([...selected, ...byName.keys()]);
    if (!names.size)
      return panel('关联博客', '<p class="form-note">还没有文章。先到「技术博客」新建一篇吧。</p>');
    const rows = [...names].map((name) => {
      const post = byName.get(name);
      const title = post?.data.title || name;
      const section = post ? titles[sectionOf(post)] : '';
      const status = !post ? '未找到' : post.data.draft ? '草稿' : post.data.section === 'debug' ? section : '';
      const keywords = [title, name, section, status, ...(post ? [cat(post), post.data.tags] : [])].join(' ');
      return `<label class="related-option" data-keywords="${esc(keywords.toLowerCase())}" title="${esc(post?.path || '文章不存在或无法读取，取消勾选可移除关联')}">
        <input type="checkbox" name="relatedPosts" value="${esc(name)}" ${selected.has(name) ? 'checked' : ''}>
        <span>${esc(title)}</span>${status ? `<small>${esc(status)}</small>` : ''}
      </label>`;
    });
    return panel(
      '关联博客',
      `<div class="related-picker">
        ${searchField('related-search', '', '搜索标题、分类或标签')}
        <div class="related-options" role="group" aria-label="关联博客">${rows.join('')}</div>
        <p id="related-empty" class="form-note" hidden>没有匹配的文章。</p>
        <p class="field-hint">项目和博客会互相链接。草稿公开后才显示。</p>
      </div>`,
      '',
      `<span id="related-count" role="status">已选 ${selected.size} 篇</span>`,
    );
  }
  function coverPanel(c, image) {
    const folder = coverFolder(c);
    return panel(
      c === 'awards' ? '证书图片' : '封面图片（可选）',
      `<div class="stack">
  <img class="cover-preview" data-folder="${folder}" ${image ? `src="/${folder}/${encodeURIComponent(image)}"` : 'hidden'} alt="封面预览">
  <div class="row wrap">${button('上传图片', 'cover-upload', 'upload', 'small')}${button('选择素材', 'pick-cover', 'image', 'small')}</div>
  ${field('图片文件名', 'image', image, { placeholder: c === 'projects' ? '留空使用默认封面' : '未设置' })}</div>`,
    );
  }
  function markdownEditor(body) {
    return `<div class="panel writer">
  <div class="editor-tools">
    ${button('编辑', 'editor-tab', '', 'tab active', 'data-tab="edit" aria-pressed="true"')}${button('预览', 'editor-tab', '', 'tab', 'data-tab="preview" aria-pressed="false"')}
    <div class="row wrap" id="formatting">
    ${button('标题', 'insert', '', 'link', 'data-text="## 小节标题"')}${button('粗体', 'insert', '', 'link', 'data-text="**重点内容**"')}
    ${button('代码', 'insert', 'code', 'link', 'data-snippet="code"')}${button('图片', 'editor-upload', 'image', 'link')}</div>
  </div>
  <textarea class="editor-text" name="body" id="markdown-body" aria-label="Markdown 正文" placeholder="开始写作，支持 Markdown 与 Obsidian 双链…" spellcheck="false">${esc(body)}</textarea>
  <iframe id="markdown-preview" class="markdown-frame" sandbox="" title="Markdown 预览" hidden></iframe>
  <div class="editor-footer"><span>Markdown</span><span id="word-count">${body.replace(/\s/g, '').length} 字</span></div>
 </div>`;
  }
  function editorPage() {
    const e = state.editor,
      { data: d, collection: c } = e,
      name = contentNames[c];
    const pathField = e.version
      ? `<div class="path-note" title="保存后文件名固定">${icon('file')}${esc(e.path)}</div>`
      : field('文件名', 'path', e.path, {
          required: true,
          placeholder: '根据标题自动生成 .md',
          hint: '首次保存前可修改。可用 / 指定子目录。',
        });
    const extra =
      c === 'awards'
        ? field('一句话摘要', 'description', d.description, { textarea: true, rows: 2 })
        : '<div data-choice="description"></div>';
    const writer = markdownEditor(e.body);
    return `<form id="editor-form">
  ${heading(`${e.version ? '编辑' : '新建'}${name}`, '', `${button('返回列表', 'back', 'back', 'link')}${saveActions(!e.version)}`)}
  <div class="editor-grid"><div class="stack">
    <div class="panel panel-body stack">${field(`${name}标题`, 'title', d.title, { required: true, placeholder: `输入${name}标题` })}
      ${c === 'projects' ? extra : ''}${pathField}</div>
    ${c === 'awards' ? panel('获奖信息', `<div class="fields">${properties(e)}</div>`) : writer}
    ${c === 'awards' ? `<details class="optional"><summary>备注与 Markdown 正文（可选）</summary>${extra}${writer}</details>` : ''}
  </div><aside class="stack">
   ${c === 'projects' ? relatedPostsPanel(d.relatedPosts) : ''}
   ${c !== 'awards' ? panel(`${name}属性`, `<div class="stack">${properties(e)}${isArticle(c) ? extra : ''}</div>`) : ''}
   ${c !== 'blog' ? coverPanel(c, d.image) : ''}
  </aside></div>
 </form>`;
  }
  const buckets = {
    'blog-assets': '文章与记录配图',
    projects: '项目配图',
    certs: '证书图片',
    resumes: '简历 PDF',
  };
  function bucketSelect(id, all = false) {
    const options = Object.entries(buckets).map(
      ([k, v]) => `<option value="${k}" ${state.mediaBucket === k ? 'selected' : ''}>${v}</option>`,
    );
    return `<select id="${id}" aria-label="${all ? '筛选素材' : '上传到'}">${all ? '<option value="all">全部素材</option>' : ''}${options.join('')}</select>`;
  }
  function mediaPage() {
    return (
      heading(
        '素材库',
        '支持图片和简历 PDF，单个文件不超过 10 MB。',
        bucketSelect('upload-bucket') + button('上传文件', 'media-upload', 'upload', 'primary'),
      ) +
      `<div class="toolbar">${searchField('media-search', state.mediaQuery, '搜索文件名')}${bucketSelect('media-filter', true)}</div>
 <div id="media-results">${mediaResults()}</div>`
    );
  }
  function mediaResults() {
    const items = state.media.filter(
      (m) =>
        (state.mediaBucket === 'all' || m.bucket === state.mediaBucket) &&
        m.name.toLowerCase().includes(state.mediaQuery.trim().toLowerCase()),
    );
    if (!items.length) return empty('没有匹配的素材');
    return `<div class="media-grid">${items
      .map(
        (item) => `<article class="media-card">
   <a href="${esc(item.url)}" target="_blank" rel="noopener" class="media-thumb" aria-label="查看 ${esc(item.name)}">${item.bucket === 'resumes' ? icon('file') : `<img loading="lazy" src="${esc(item.url)}" alt="">`}</a>
   <div class="media-caption"><strong title="${esc(item.name)}">${esc(item.name)}</strong>
   <small>${buckets[item.bucket]} · ${(item.size / 1024).toFixed(0)} KB</small>
   ${button(item.bucket === 'blog-assets' ? '复制 Markdown' : '复制路径', 'copy-media', 'link', 'link', `data-bucket="${item.bucket}" data-name="${esc(item.name)}" data-url="${esc(item.url)}"`)}</div>
 </article>`,
      )
      .join('')}</div>`;
  }
  function changeList(changes) {
    return changes
      .map((c) => `<div class="change"><span>${esc(c.code)}</span><code>${esc(c.path)}</code></div>`)
      .join('');
  }
  function publishPage() {
    const git = state.git;
    return (
      heading(
        '发布与同步',
        '',
        button('刷新清单', 'refresh-git', 'refresh') +
          (git.actionsUrl
            ? `<a class="button" href="${esc(git.actionsUrl)}" target="_blank" rel="noopener">部署记录${icon('external')}</a>`
            : ''),
      ) +
      draftNotice() +
      `<div class="publish-grid">
 <div class="stack">
  ${panel(`待提交文件 · ${git.changes.length}`, `<div class="changes">${git.changes.length ? changeList(git.changes) : '<p>没有未提交的修改，可重试推送已有提交。</p>'}</div>`, '发布会构建并提交下面的全部修改，包括草稿。')}
  ${panel('运行日志', `<div id="job-status" class="row">${icon('clock')}等待开始</div><pre id="job-log" class="log">可先运行构建检查，不会提交或推送。</pre><div id="job-error"></div>`)}
 </div>
 ${panel(
   '发布到 GitHub',
   `<div class="stack"><strong>${esc(repoName())}</strong>
 <p class="form-note">分支：${esc(git.branch || '未选择')} · 领先 ${git.ahead} / 落后 ${git.behind} 个提交<br>基于本机保存的远端记录</p>
 ${field('提交说明', 'commit-message', '更新网站内容')}
 ${button('仅运行构建检查', 'check-build', 'shield')}
 ${button('确认发布清单', 'confirm-publish', 'upload', 'primary')}
 <p class="form-note">确认后会构建、提交并推送至 origin/main。推送后请在部署记录中查看上线结果。</p></div>`,
 )}
 </div>`
    );
  }
  const pages = {
    home: profile,
    about: profile,
    contact: profile,
    profile,
    settings: settingsPage,
    editor: editorPage,
    media: mediaPage,
    publish: publishPage,
  };

  return {
    page: () => (pages[state.page] ? pages[state.page]() : contentList(state.page)),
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
  };
}
