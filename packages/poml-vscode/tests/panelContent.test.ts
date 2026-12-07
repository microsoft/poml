import * as assert from 'assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { load } from 'cheerio';
import { read, write } from 'poml';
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

  test('the rendered XML example keeps its prompt text on initial load and refresh', async () => {
    const rawText = readFileSync(resolve(__dirname, '../../../examples/102_render_xml.poml'), 'utf8');
    const ir = await read(rawText);
    for (const speakerMode of [true, false]) {
      const options = { ...renderOptions(), speakerMode, rawText, ir, content: write(ir, { speaker: speakerMode }) };
      for (const render of [pomlVscodePanelContent, headlessPomlVscodePanelContent]) {
        const preview = load(render(options))('#content');
        assert.match(preview.text(), /Senior Systems Architecture Consultant/);
        assert.match(preview.text(), /Maximum 18-month implementation window/);
        assert.strictEqual(preview.find('role, task, constraints, item').length, 0);
      }
    }
  });

  test('heading links, merged table cells and image fallbacks survive a preview refresh', () => {
    const options = {
      ...renderOptions(),
      content: [
        '[Go to appendix](#appendix) [Back to top](#top)',
        '###### Appendix',
        '<table><tbody><tr><th colspan="2">Expenses</th></tr>' +
          '<tr><td rowspan="0">Meals</td><td>Lunch</td></tr><tr><td colspan="-1">Dinner</td></tr></tbody></table>',
        '<section>Keep <strong>this text</strong><template>hidden template</template></section>',
        '![Local diagram](http://localhost:8000/diagram.png) [Local site](http://localhost:8000/)',
      ],
    };
    for (const render of [pomlVscodePanelContent, headlessPomlVscodePanelContent]) {
      const preview = load(render(options))('#content');
      const headingId = preview.find('h6').attr('id');
      assert.ok(headingId && headingId !== 'appendix');
      assert.strictEqual(preview.find('a').first().attr('href'), '#' + headingId);
      assert.strictEqual(preview.find('a').eq(1).attr('href'), '#top');
      assert.strictEqual(preview.find('th').attr('colspan'), '2');
      assert.strictEqual(preview.find('td').first().attr('rowspan'), '0');
      assert.strictEqual(preview.find('td').last().attr('colspan'), undefined);
      assert.strictEqual(preview.find('strong').text(), 'this text');
      assert.doesNotMatch(preview.text(), /hidden template/);
      assert.match(preview.text(), /Local diagram/);
      assert.strictEqual(preview.find('img').length, 0);
      assert.strictEqual(preview.find('a').last().attr('href'), 'http://localhost:8000/');
    }
  });
});
