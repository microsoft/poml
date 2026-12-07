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

function previewUrl(value: string | undefined, image = false): string | undefined {
  if (!value?.trim()) {
    return;
  }
  try {
    // Resolve against an HTTPS origin for the protocol check. The webview resolves relative URLs against its own base.
    const { protocol } = new URL(value, 'https://preview.invalid/');
    if (protocol === 'https:' || protocol === 'http:' || (!image && protocol === 'mailto:')) {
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
    if (node.type !== 'tag' || !markdownElements.has(node.name)) {
      return null;
    }

    // Rebuild the fragment from allowed elements and attributes. No raw HTML is passed to React.
    const attributes = node.attribs;
    const props: Record<string, string | number | undefined> = { key };
    switch (node.name) {
      case 'a':
        props.href = previewUrl(attributes.href);
        props.title = attributes.title;
        break;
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
        return React.createElement(node.name, props);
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
        break;
      }
    }
    return React.createElement(node.name, props, node.children.map(renderNode));
  }

  return nodes.map(renderNode);
}
