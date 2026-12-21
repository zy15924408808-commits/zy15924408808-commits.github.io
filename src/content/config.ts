import { defineCollection, z } from 'astro:content';

// 三种按日期发布的内容共用基础字段，分类和博客子栏目相互独立。
const article = z.object({
  title: z.string(),
  date: z.coerce.date(),
  description: z.string().optional(),
  tags: z.array(z.string()).default([]),
  category: z.string().optional(),
  draft: z.boolean().default(false),
});
const blog = defineCollection({
  type: 'content',
  schema: article.extend({ section: z.enum(['notes', 'debug']).default('notes') }),
});
const journal = article.extend({ image: z.string().optional() });
const playground = defineCollection({ type: 'content', schema: journal });
const life = defineCollection({ type: 'content', schema: journal });

// 项目集合：每个项目一个 .md 文件，放进 src/content/projects/
const projects = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    description: z.string(),
    // 排序权重，数字越小越靠前
    order: z.number().default(99),
    // 技术栈标签，例如 [STM32, FreeRTOS, C]
    stack: z.array(z.string()).default([]),
    // 只在项目中记录博客文件名；博客页从项目反查，不维护第二份列表。
    relatedPosts: z.array(z.string()).default([]),
    // 可选：项目图片文件名，放进 public/projects/，例如 "balance-car.jpg"
    image: z.string().optional(),
    // 可选：项目链接（GitHub、演示等）
    link: z.string().optional(),
    repo: z.string().optional(),
  }),
});

// 荣誉证书集合：每张证书一个 .md 文件，放进 src/content/awards/
const awards = defineCollection({
  type: 'content',
  schema: z.object({
    // 证书/奖项名称
    title: z.string(),
    // 颁发方，例如 "中国大学生计算机设计大赛组委会"
    issuer: z.string().optional(),
    // 获奖时间（可选，有就显示）
    date: z.coerce.date().optional(),
    // 证书图片文件名，放进 public/certs/，例如 "award1.jpg"
    image: z.string().optional(),
    // 等级/名次，例如 "国家级一等奖"
    level: z.string().optional(),
    // 排序权重，数字越小越靠前；不填则按时间倒序
    order: z.number().optional(),
  }),
});

export const collections = { blog, projects, playground, life, awards };
