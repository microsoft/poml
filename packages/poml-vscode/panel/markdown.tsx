import { load } from 'cheerio/slim';
import * as React from 'react';

const markdownElements = new Set([
  'a',
  'b',
  'blockquote',
  'br',
  'caption',
  'code',
  'dd',
  'del',
  'div',
  'dl',
  'dt',
  'em',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'i',
  'img',
  'ins',
  'li',
  'ol',
  'p',
  'pre',
  's',
  'span',
  'strong',
  'sub',
  'sup',
  'table',
  'tbody',
  'td',
  'th',
  'thead',
  'tr',
  'u',
  'ul',
]);

const hiddenElements = new Set(['iframe', 'noscript', 'script', 'style', 'template']);

function previewHeadingId(id: string): string {
  // VS Code also handles #top when there is no corresponding heading.
  return id.toLowerCase() === 'top' ? id : 'poml-heading-' + id;
}

function tableSpan(value: string | undefined, minimum: number): number | undefined {
  if (!value || !/^\d+$/.test(value.trim())) {
    return;
  }
  const span = Number(value);
  return Number.isSafeInteger(span) && span >= minimum ? span : undefined;
}

function previewUrl(value: string | undefined, image = false): string | undefined {
  if (!value?.trim()) {
    return;
  }
  try {
    // Resolve against an HTTPS origin for the protocol check. The webview resolves relative URLs against its own base.
    const { protocol } = new URL(value, 'https://preview.invalid/');
    if (protocol === 'https:' || (!image && (protocol === 'http:' || protocol === 'mailto:'))) {
      return value;
    }
    if (image && protocol === 'data:' && /^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/]+=*$/i.test(value)) {
      return value;
    }
  } catch {
    // Drop malformed URLs.
  }
}

export function renderMarkdownHtml(html: string): React.ReactNode[] {
  const nodes = load(html, {}, false).root().contents().toArray();

  function renderNode(node: (typeof nodes)[number], key: number): React.ReactNode {
    if (node.type === 'text') {
      return node.data;
    }
    if (node.type !== 'tag' || hiddenElements.has(node.name)) {
      return null;
    }

    // Showdown shifts headings down one level in the preview, including h6 to h7.
    const tag = node.name === 'h7' ? 'h6' : node.name;
    if (!markdownElements.has(tag)) {
      return node.children.map(renderNode);
    }

    // Rebuild the fragment from allowed elements and attributes. No raw HTML is passed to React.
    const attributes = node.attribs;
    const props: Record<string, string | number | undefined> = { key };
    if (/^h[1-6]$/.test(tag) && attributes.id) {
      props.id = previewHeadingId(attributes.id);
    }
    switch (tag) {
      case 'a': {
        const href = previewUrl(attributes.href)?.trim();
        props.href = href?.startsWith('#') && href.length > 1 ? '#' + previewHeadingId(href.slice(1)) : href;
        props.title = attributes.title;
        break;
      }
      case 'img': {
        const src = previewUrl(attributes.src, true);
        return src ? (
          <img key={key} src={src} alt={attributes.alt ?? ''} title={attributes.title} loading='lazy' />
        ) : (
          attributes.alt
        );
      }
      case 'br':
      case 'hr':
        return React.createElement(tag, props);
      case 'ol': {
        const start = Number(attributes.start);
        if (Number.isSafeInteger(start)) {
          props.start = start;
        }
        break;
      }
      case 'td':
      case 'th': {
        // Showdown uses an inline style for Markdown table alignment. Keep only the alignment value.
        props.align = /^text-align:\s*(left|center|right);?$/i.exec(attributes.style ?? '')?.[1];
        props.colSpan = tableSpan(attributes.colspan, 1);
        props.rowSpan = tableSpan(attributes.rowspan, 0);
        break;
      }
    }
    return React.createElement(tag, props, node.children.map(renderNode));
  }

  return nodes.map(renderNode);
}
