import { cat, esc, icon } from './views.js';

const labels = { category: '分类', tags: '标签', stack: '技术栈', description: '一句话摘要' };
// 新栏目还没有历史记录时也有少量可点的选项，不会自动写入任何文章。
const presets = {
  playground: { category: ['电子 DIY', '机器人', '开源复刻'], tags: ['STM32', '3D 打印', '硬件改造'] },
  life: { category: ['旅行', '日常', '运动'], tags: ['家人', '朋友', '乒乓球'] },
};
const unique = (items) => [
  ...new Set(
    items
      .filter((item) => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean),
  ),
];
export const splitTags = (value) => unique(value.split(/[,，\n]/));
export function readTags(formData, field) {
  // Ctrl+S 时，最后一个标签可能尚未按下回车。
  return unique([...formData.getAll(`${field}-selected`), ...splitTags(formData.get(field))]);
}

// 常用项只保存在本机。历史项始终从当前栏目的文章属性计算，不会改写旧文章。
export function suggestions(content, field) {
  const values = content
    .filter((entry) => !entry.error)
    .flatMap((entry) => {
      if (field !== 'category') return entry.data[field] ?? [];
      const name = cat(entry);
      return name === '未分类' ? [] : [name];
    });
  return unique(values);
}

export function mountChoices(state, post, showDialog, dirty) {
  const entry = state.editor;
  const { collection, data } = entry;
  document.querySelectorAll('#editor-form [data-choice]').forEach((root) => {
    const field = root.dataset.choice;
    const label = labels[field];
    const isSummary = field === 'description';
    const multiple = field === 'tags' || field === 'stack';
    const history = suggestions(state.content[collection], field);
    const pinned = () => state.choices[collection]?.[field] ?? [];
    const required = isSummary && collection === 'projects';
    root.className = 'field choice-field';
    root.innerHTML = `<div class="choice-heading">
      <label for="choice-${field}" class="field-label">${label}${required ? ' *' : ''}</label>
      <button type="button" class="choice-add" aria-label="自定义${label}">${icon('plus')}自定义</button>
    </div>
    ${
      multiple
        ? `<div class="tag-pool" role="group" aria-label="选择${label}"></div>
      <div class="tag-entry"><input id="choice-${field}" name="${field}" placeholder="输入${label}，回车或逗号添加" autocomplete="off"><button type="button" aria-label="添加${label}">${icon('plus')}</button></div>`
        : `<select id="${isSummary ? 'summary-preset' : 'choice-category'}" ${isSummary ? 'aria-label="选择已有摘要"' : 'name="category"'}></select>
      ${isSummary ? `<textarea rows="2" id="choice-description" name="description" placeholder="也可以自己写一句话…" ${required ? 'required' : ''}>${esc(data.description)}</textarea>` : ''}`
    }`;

    const select = root.querySelector('select');
    const input = root.querySelector('input,textarea');
    const pool = root.querySelector('.tag-pool');
    const selected = new Set(multiple ? unique(data[field] ?? []) : []);
    function refresh(current = select?.value) {
      const choices = unique([...pinned(), ...history, ...(presets[collection]?.[field] ?? [])]);
      if (multiple) {
        pool.innerHTML = unique([...selected, ...choices])
          .map((value) => {
            const active = selected.has(value);
            return `<button type="button" value="${esc(value)}" aria-pressed="${active}">${esc(value)}${active ? icon('x') : ''}</button>
            ${active ? `<input type="hidden" name="${field}-selected" value="${esc(value)}">` : ''}`;
          })
          .join('');
        pool.hidden = !pool.childElementCount;
        return;
      }
      const fallback = isSummary ? '选择已有摘要…' : cat({ ...entry, data: {} });
      select.replaceChildren(new Option(fallback, ''));
      if (current && !isSummary && !choices.includes(current)) choices.unshift(current);
      for (const value of choices) select.add(new Option(value, value));
      select.disabled = isSummary && !choices.length;
      if (select.disabled) select.options[0].text = '暂无常用摘要，可自定义';
      select.value = isSummary ? '' : current || '';
    }
    function use(value) {
      if (multiple) {
        selected.add(value);
        refresh();
      } else if (isSummary) {
        input.value = value;
        refresh();
      } else refresh(value);
      dirty();
    }
    if (multiple) {
      const addTyped = () => {
        const values = splitTags(input.value);
        input.value = '';
        if (!values.length) return;
        values.forEach((value) => selected.add(value));
        refresh();
        dirty();
      };
      input.addEventListener('keydown', (e) => {
        if (e.isComposing || !['Enter', ',', '，'].includes(e.key)) return;
        e.preventDefault();
        addTyped();
      });
      input.addEventListener('input', (e) => {
        if (!e.isComposing && /[,，]$/.test(input.value)) addTyped();
      });
      input.addEventListener('blur', (event) => {
        // 点击候选标签时不能在 click 之前重绘并移除目标按钮。
        if (!pool.contains(event.relatedTarget)) addTyped();
      });
      root.querySelector('.tag-entry button').onclick = () => {
        addTyped();
        input.focus();
      };
      pool.onclick = (e) => {
        const button = e.target.closest('button');
        if (!button) return;
        const value = button.value;
        const active = selected.has(value);
        for (const tag of splitTags(input.value)) selected.add(tag);
        input.value = '';
        if (active) selected.delete(value);
        else selected.add(value);
        refresh();
        dirty();
        const next = [...pool.querySelectorAll('button')].find((btn) => btn.value === value);
        (next ?? input).focus({ preventScroll: true });
      };
    } else if (isSummary) {
      select.onchange = () => {
        if (!select.value) return;
        if (input.value.trim() && input.value.trim() !== select.value && !confirm('替换当前摘要？')) {
          select.value = '';
          return;
        }
        use(select.value);
        input.focus();
      };
    }
    refresh(data[field]);

    // 弹窗只更新当前选项，不提交或重绘文章表单，正文的选区、滚动位置均保留。
    root.querySelector('.choice-add').onclick = () => {
      const control = isSummary ? '<textarea rows="3" maxlength="2000"' : '<input maxlength="100"';
      showDialog(`<h2>自定义${label}</h2><form id="choice-form" class="stack">
        <label class="field"><span class="field-label">新${label}</span>${control} name="value" required placeholder="输入${label}" autocomplete="off">${isSummary ? `${esc(input.value)}</textarea>` : ''}</label>
        <div class="field-hint">添加后可在本栏目重复选择。移除常用项不会修改文章，已使用的值仍会自动列出。</div>
        <div id="pinned-choices"></div><div role="alert" hidden class="notice error"></div>
        <div class="dialog-actions"><button type="button" class="button" data-action="close-dialog">取消</button>
        <button type="submit" class="button primary">添加并使用</button></div></form>`);
      const form = document.getElementById('choice-form');
      const list = form.querySelector('#pinned-choices');
      const error = form.querySelector('[role=alert]');
      const valueInput = form.elements.namedItem('value');
      const dialog = form.closest('dialog');
      function renderList() {
        list.hidden = !pinned().length;
        list.innerHTML = pinned()
          .map(
            (value) =>
              `<div><span>${esc(value)}</span><button type="button" class="button ghost icon-only" value="${esc(value)}" aria-label="移除 ${esc(value)}">${icon('trash')}</button></div>`,
          )
          .join('');
      }
      async function change(value, remove) {
        if (form.inert) return;
        form.inert = true;
        error.hidden = true;
        try {
          state.choices = await post('choices', { collection, field, value, remove });
          if (!root.isConnected) return;
          if (remove) {
            refresh();
            renderList();
          } else if (dialog.open && form.isConnected) {
            use(value);
            dialog.close();
          } else refresh();
        } catch (err) {
          error.textContent = err.message;
          error.hidden = false;
        } finally {
          form.inert = false;
        }
      }
      renderList();
      list.onclick = (event) => {
        const btn = event.target.closest('button');
        if (btn) change(btn.value, true);
      };
      form.onsubmit = (event) => {
        event.preventDefault();
        change(valueInput.value.trim(), false);
      };
      valueInput.focus();
      valueInput.select();
    };
  });
}
