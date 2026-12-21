import { getCollection, type CollectionEntry } from 'astro:content';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { visit } from 'unist-util-visit';
import { remarkObsidian } from '../plugins/remark-obsidian.mjs';

export type Project = CollectionEntry<'projects'>;
export async function sortedProjects() {
  return (await getCollection('projects')).sort((a, b) => a.data.order - b.data.order);
}

// 只有原有的三件作品使用手绘插画。后台指定的封面永远优先。
const artwork: Record<string, { src: string; lead?: string }> = {
  '项目书_平衡车.md': { src: '/art/balance.png', lead: '/blog-assets/2.jpg' },
  '项目书_智能排队控制系统.md': { src: '/art/queue.png' },
  '项目书_智能天气时钟系统.md': { src: '/art/weather.png', lead: '/projects/clock3-ad0c2885.jpg' },
};

export function projectMedia(project: Project) {
  const art = artwork[project.id];
  const cover = project.data.image && `/projects/${project.data.image}`;
  const photos = new Set<string>();
  const tree = fromMarkdown(project.body);
  remarkObsidian()(tree);
  let video = project.data.link;
  visit(tree, 'image', ({ url }) => {
    if (/^\/(?!\/)|^https?:\/\//i.test(url)) photos.add(url);
  });
  visit(tree, 'text', ({ value }) => {
    video ||= value.match(/https?:\/\/(?:www\.)?bilibili\.com\/video\/[\w-]+/)?.[0];
  });
  const lead = art?.lead && photos.has(art.lead) ? art.lead : '';
  const images = [...new Set([cover, lead, ...photos].filter((v): v is string => !!v))];
  return { images, video, thumbnail: cover || art?.src || images[0] };
}
