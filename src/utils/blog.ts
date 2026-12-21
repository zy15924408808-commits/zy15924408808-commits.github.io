import { getCollection, type CollectionEntry } from 'astro:content';

export const blogSections = { notes: '技术笔记', debug: 'Debug日记' } as const;
export const journals = { playground: '创客空间', life: '生活记录' } as const;
export type Journal = keyof typeof journals;
export type Section = keyof typeof blogSections;
export type Post = CollectionEntry<'blog' | Journal>;

// 分类和标签允许 C#、C/C++ 等名字。普通归档保持旧网址；特殊字符使用可逆的路径片段。
export function archiveKey(value: string) {
  if (/^[\p{L}\p{N}_+-]+$/u.test(value) && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(value))
    return value;
  return '~' + Array.from(value, (c) => c.codePointAt(0)!.toString(16)).join('-');
}

const UNCATEGORIZED = '未分类';

/**
 * 文章网址用的扁平 slug：只取文件名，忽略所在文件夹。
 * 例如 "嵌入式/hello-embedded" → "hello-embedded"
 * 这样把文章在文件夹间移动时，网址不会变。
 */
export function postSlug(post: Post): string {
  const parts = post.slug.split('/');
  return parts[parts.length - 1];
}

/**
 * 文章分类：取所在文件夹名；直接放在 blog/ 根目录的归为「未分类」。
 * 也可以在 frontmatter 里写 category 来手动覆盖。
 * 例如 "嵌入式/hello-embedded" → "嵌入式"
 */
export function postCategory(post: Post): string {
  if (post.data.category) return post.data.category;
  const parts = post.slug.split('/');
  return parts.length > 1 ? parts[parts.length - 2] : UNCATEGORIZED;
}

/** 文章网址 */
export function postUrl(post: Post): string {
  return `/${post.collection}/${postSlug(post)}`;
}

/** 日期格式化（列表用） */
export function fmtDate(d: Date): string {
  return d.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

/** 按分类把文章分组，返回 [分类, 文章[]][]，「未分类」排最后 */
export function groupByCategory<T extends Post>(posts: T[]): [string, T[]][] {
  const map = new Map<string, T[]>();
  for (const post of posts) {
    const cat = postCategory(post);
    if (!map.has(cat)) map.set(cat, []);
    map.get(cat)!.push(post);
  }
  return [...map.entries()].sort((a, b) => {
    if (a[0] === UNCATEGORIZED) return 1;
    if (b[0] === UNCATEGORIZED) return -1;
    return b[1].length - a[1].length;
  });
}

export { UNCATEGORIZED };

export async function publishedPosts() {
  return (await getCollection('blog', ({ data }) => !data.draft)).sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf(),
  );
}

// 空栏目不需要示例文章。只有目录中有 Markdown 时才查询对应集合。
const journalFiles = Object.keys(import.meta.glob('../content/{playground,life}/**/*.md', { query: '?raw' }));
export async function journalPosts(name: Journal): Promise<CollectionEntry<Journal>[]> {
  if (!journalFiles.some((file) => file.startsWith(`../content/${name}/`))) return [];
  return (await getCollection(name, ({ data }) => !data.draft)).sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf(),
  );
}

export function detailPaths<T extends Post>(posts: T[]) {
  const seen = new Set<string>();
  return posts.map((post, i) => {
    const slug = postSlug(post);
    if (seen.has(slug) || (post.collection === 'blog' && Object.hasOwn(blogSections, slug))) {
      throw new Error(`网址 ${postUrl(post)} 已被其他内容或栏目使用，请给 ${post.id} 改名。`);
    }
    seen.add(slug);
    return { params: { slug }, props: { post, newer: posts[i - 1] ?? null, older: posts[i + 1] ?? null } };
  });
}
