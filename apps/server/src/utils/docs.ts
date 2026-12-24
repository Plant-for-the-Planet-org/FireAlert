// Server-only helpers for the /docs site. Only import from getStaticProps / getStaticPaths.
import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import {Marked} from 'marked';

// Markdown lives in the repo-root `docs/` folder. `next build` / `next dev` run from apps/server.
const DOCS_DIR = path.join(process.cwd(), '..', '..', 'docs');

export interface DocMeta {
  slug: string; // '' for the index page
  title: string;
  description: string;
  order: number;
}

export interface Doc extends DocMeta {
  html: string;
  hasMermaid: boolean;
}

function slugFromFile(file: string): string {
  const base = file.replace(/\.md$/, '');
  return base === 'index' ? '' : base;
}

function readFile(file: string) {
  const raw = fs.readFileSync(path.join(DOCS_DIR, file), 'utf8');
  return matter(raw);
}

export function getAllDocs(): DocMeta[] {
  return fs
    .readdirSync(DOCS_DIR)
    .filter(file => file.endsWith('.md') && file !== 'README.md')
    .map(file => {
      const {data} = readFile(file);
      const slug = slugFromFile(file);
      return {
        slug,
        title: String(data.title ?? slug),
        description: String(data.description ?? ''),
        order: Number(data.order ?? 99),
      };
    })
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
}

// Rewrites relative links like `./notifications.md#push` to `/docs/notifications#push`.
function rewriteHref(href: string): string {
  if (/^([a-z]+:|\/|#)/i.test(href)) return href;
  const match = href.match(/^(?:\.\/)?([\w-]+)\.md(#.*)?$/);
  if (!match) return href;
  const slug = match[1] === 'index' ? '' : match[1];
  return `/docs${slug ? `/${slug}` : ''}${match[2] ?? ''}`;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const marked = new Marked({
  gfm: true,
  walkTokens(token) {
    if (token.type === 'link' || token.type === 'image') {
      token.href = rewriteHref(token.href);
    }
  },
  renderer: {
    heading({tokens, depth}) {
      const text = this.parser.parseInline(tokens);
      const id = slugify(text);
      return `<h${depth} id="${id}"><a href="#${id}">${text}</a></h${depth}>\n`;
    },
    code({text, lang}) {
      if (lang === 'mermaid') {
        return `<pre class="mermaid">${escapeHtml(text)}</pre>\n`;
      }
      const cls = lang ? ` class="language-${escapeHtml(lang)}"` : '';
      return `<pre><code${cls}>${escapeHtml(text)}</code></pre>\n`;
    },
  },
});

export function getDoc(slug: string): Doc | null {
  const file = `${slug || 'index'}.md`;
  if (!fs.existsSync(path.join(DOCS_DIR, file))) return null;
  const {data, content} = readFile(file);
  return {
    slug,
    title: String(data.title ?? slug),
    description: String(data.description ?? ''),
    order: Number(data.order ?? 99),
    html: marked.parse(content, {async: false}) as string,
    hasMermaid: /```mermaid/.test(content),
  };
}
