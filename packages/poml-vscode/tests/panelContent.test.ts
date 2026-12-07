import * as assert from 'assert';
import { load } from 'cheerio';
import { headlessPomlVscodePanelContent, pomlVscodePanelContent } from '../panel/content';

function renderOptions() {
  return {
    source: 'source',
    line: 0,
    lineCount: 1,
    locked: false,
    scrollPreviewWithEditor: false,
    scrollEditorWithPreview: false,
    doubleClickToSwitchToEditor: false,
    speakerMode: true,
    displayFormat: 'rendered' as const,
    contexts: [],
    stylesheets: [],
    rawText: '<p>test</p>',
    ir: '',
    content: [],
    cspSource: 'https://assets.example.invalid',
    extensionResourcePath: (p: string) => p,
    localResourcePath: (p: string) => p,
  };
}

suite('Panel content helper', () => {
  test('basic rendering works', () => {
    const html = pomlVscodePanelContent(renderOptions());
    assert.ok(html.includes('test'));
  });

  test('applies a fresh script nonce and a restrictive policy to the full document', () => {
    const options = renderOptions();
    const $ = load(pomlVscodePanelContent(options));
    const nonce = $('head script[src="index.js"]').attr('nonce');
    const policy = $('head meta[http-equiv="Content-Security-Policy"]');
    assert.ok(nonce);
    assert.match(nonce, /^[\w+/]{32}$/);
    assert.ok(policy.attr('content')?.includes(`script-src 'nonce-${nonce}'`));
    assert.ok(policy.attr('content')?.includes("default-src 'none'"));
    assert.strictEqual(policy.nextAll('script[src="index.js"]').length, 1);
    const next = load(pomlVscodePanelContent(options));
    assert.notStrictEqual(next('head script[src="index.js"]').attr('nonce'), nonce);
  });

  test('initial and updated content keep Markdown and discard unsupported tags, attributes, and URL schemes', () => {
    const options = {
      ...renderOptions(),
      content: [
        '# Preview heading',
        '| Name |\n| :--- |\n| POML |',
        '<p id="example" class="example" style="color: red">Safe <strong>text</strong></p>',
        '<form><input name="sample" value="sample"></form>',
        '[Relative link](./example.md) [External link](https://example.invalid) [Unsupported link](sample:link)',
        { type: 'image/png', base64: 'YQ==', alt: 'Image preview' },
      ],
    };
    for (const html of [pomlVscodePanelContent(options), headlessPomlVscodePanelContent(options)]) {
      const $ = load(html);
      const preview = $('#content');
      assert.match(preview.find('h2').text(), /Preview heading/);
      assert.strictEqual(preview.find('table th').attr('align'), 'left');
      assert.strictEqual(preview.find('table td').text(), 'POML');
      assert.strictEqual(preview.find('p strong').text(), 'text');
      assert.strictEqual(preview.find('p[id], p[class], p[style], form, input').length, 0);
      assert.strictEqual(preview.find('a[href="./example.md"]').text(), 'Relative link');
      assert.strictEqual(preview.find('a[href="https://example.invalid"]').text(), 'External link');
      assert.strictEqual(preview.find('a:not([href])').text(), 'Unsupported link');
      assert.strictEqual(preview.find('img[alt="Image preview"]').attr('src'), 'data:image/png;base64,YQ==');
    }
  });
});
