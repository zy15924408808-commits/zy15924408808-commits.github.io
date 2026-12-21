import { readdirSync, readFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import { load, JSON_SCHEMA } from 'js-yaml';
import { visit } from 'unist-util-visit';

/**
 * 让 Obsidian 的双链语法在网站里直接可用：
 *   ![[图片.png]]          → 图片（从 /blog-assets/ 读取）
 *   ![[图片.png|说明]]      → 带 alt 的图片
 *   [[文章标题]]            → 链接到 /blog/文章标题(转为 slug)
 *   [[文章标题|显示文字]]    → 自定义显示文字的链接
 *
 * 图片默认从 public/blog-assets/ 读取，所以把 Obsidian 附件
 * 放进网站的 public/blog-assets/ 文件夹即可。
 */

const IMAGE_BASE = '/blog-assets/';

// 把标题转成 URL slug：小写、空格转连字符
function toSlug(text) {
  return text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\w一-龥-]/g, '');
}

const WIKILINK = /(!?)\[\[([^\]]+)\]\]/g;

// Obsidian 中允许链接到还没写的笔记；网站上只给公开文章生成可点击的链接。
// 只在当前 Markdown 确实含有笔记双链时读取索引，不跨构建缓存草稿状态。
function publicNotes() {
  const root = join(process.cwd(), 'src/content/blog');
  const notes = new Map();
  let names;
  try {
    names = readdirSync(root, { recursive: true, encoding: 'utf8' });
  } catch (error) {
    if (error.code === 'ENOENT') return notes;
    throw error;
  }
  for (const name of names) {
    if (!name.endsWith('.md') || name.split(/[\\/]/).some((part) => part.startsWith('.'))) continue;
    const raw = readFileSync(join(root, name), 'utf8');
    const yaml = raw.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
    const data = yaml && load(yaml[1], { schema: JSON_SCHEMA });
    if (!data || data.draft) continue;
    const slug = toSlug(basename(name, '.md'));
    notes.set(slug, slug);
    if (data.title) notes.set(toSlug(data.title), slug);
  }
  return notes;
}

export function remarkObsidian() {
  return (tree) => {
    let notes;
    visit(tree, 'text', (node, index, parent) => {
      if (!parent || index === null) return;
      const value = node.value;
      if (!value.includes('[[')) return;

      const children = [];
      let lastIndex = 0;
      let match;
      WIKILINK.lastIndex = 0;

      while ((match = WIKILINK.exec(value)) !== null) {
        const [full, bang, inner] = match;
        const start = match.index;

        // 匹配前的普通文字
        if (start > lastIndex) {
          children.push({ type: 'text', value: value.slice(lastIndex, start) });
        }

        const [targetRaw, labelRaw] = inner.split('|').map((s) => s.trim());

        if (bang === '!') {
          // 图片
          children.push({
            type: 'image',
            // 兼容旧笔记将 .png 写为 .pgn 的附件引用，不修改原文。
            url: IMAGE_BASE + targetRaw.replace(/\.pgn$/i, '.png'),
            alt: labelRaw ?? targetRaw,
            title: null,
          });
        } else {
          // 内部链接
          const label = labelRaw ?? targetRaw;
          notes ??= publicNotes();
          const slug = notes.get(toSlug(targetRaw.replace(/\.md$/i, '')));
          children.push(
            slug
              ? {
                  type: 'link',
                  url: `/blog/${slug}`,
                  children: [{ type: 'text', value: label }],
                }
              : { type: 'text', value: label },
          );
        }

        lastIndex = start + full.length;
      }

      // 剩余文字
      if (lastIndex < value.length) {
        children.push({ type: 'text', value: value.slice(lastIndex) });
      }

      if (children.length > 0) {
        parent.children.splice(index, 1, ...children);
        return index + children.length;
      }
    });
  };
}
