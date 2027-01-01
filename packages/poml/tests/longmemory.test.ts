import { describe, expect, test } from '@jest/globals';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const describeLongMemory = process.env.POML_TEST_LONGMEMORY === '1' ? describe : describe.skip;

const RESULT_MARKER = '__POML_LONGMEMORY_RESULT__';

const RUNNER = `
const { createLongMemoryProvider } = require(process.env.POML_LONGMEMORY_ADAPTER);
(async () => {
  const options = { store: 'sqlite', db_path: process.env.POML_LONGMEMORY_DB };
  if (process.env.POML_LONGMEMORY_USER) {
    options.user_id = process.env.POML_LONGMEMORY_USER;
  }
  const provider = await createLongMemoryProvider(options);
  try {
    let output;
    if (process.env.POML_LONGMEMORY_TEXT) {
      await provider.ingest({ text: process.env.POML_LONGMEMORY_TEXT });
      output = { result: await provider.recall({ text: process.env.POML_LONGMEMORY_QUERY, mode: 'strict' }) };
    } else {
      try {
        await provider.ingest({ text: 'hello' });
        output = { threw: false };
      } catch (error) {
        output = { threw: true, message: String(error && error.message) };
      }
    }
    process.stdout.write('${RESULT_MARKER}' + JSON.stringify(output));
  } finally {
    await provider.close();
  }
})().catch((error) => {
  process.stdout.write('${RESULT_MARKER}' + JSON.stringify({ fatal: String((error && error.stack) || error) }));
  process.exitCode = 1;
});
`;

function runLongMemory(env: Record<string, string>): Record<string, unknown> {
  const output = execFileSync(process.execPath, ['-r', 'ts-node/register', '-e', RUNNER], {
    cwd: resolve(__dirname, '../../..'),
    encoding: 'utf8',
    env: {
      ...process.env,
      TS_NODE_TRANSPILE_ONLY: 'true',
      POML_LONGMEMORY_ADAPTER: resolve(__dirname, '../integration/longmemory.ts'),
      ...env,
    },
  });
  const markerIndex = output.lastIndexOf(RESULT_MARKER);
  if (markerIndex < 0) {
    throw new Error(`LongMemory runner produced no result: ${output}`);
  }
  return JSON.parse(output.slice(markerIndex + RESULT_MARKER.length)) as Record<string, unknown>;
}

describeLongMemory('LongMemoryProvider', () => {
  test('ingests and recalls the memory it stored', () => {
    const dir = mkdtempSync(join(tmpdir(), 'poml-longmemory-'));
    try {
      const output = runLongMemory({
        POML_LONGMEMORY_DB: join(dir, 'memory.sqlite'),
        POML_LONGMEMORY_USER: 'alice',
        POML_LONGMEMORY_TEXT: 'I prefer TypeScript',
        POML_LONGMEMORY_QUERY: 'What language?',
      });
      expect(output.fatal).toBeUndefined();
      expect(JSON.stringify(output.result)).toContain('TypeScript');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('requires a configured user_id for ingest', () => {
    const dir = mkdtempSync(join(tmpdir(), 'poml-longmemory-'));
    try {
      const output = runLongMemory({
        POML_LONGMEMORY_DB: join(dir, 'memory.sqlite'),
      });
      expect(output.threw).toBe(true);
      expect(output.message).toContain('user_id');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
