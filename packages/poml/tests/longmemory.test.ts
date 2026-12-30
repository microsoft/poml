import { describe, expect, test } from '@jest/globals';
import { createLongMemoryProvider } from 'poml';

describe('LongMemoryProvider', () => {
  test('ingests and recalls memories with the installed longmemory package', async () => {
    const provider = await createLongMemoryProvider();
    try {
      await provider.ingest({ user_id: 'alice', text: 'I prefer TypeScript' });
      const result = await provider.recall({ text: 'What language?', mode: 'strict' });
      expect(result).toBeDefined();
      expect(result).not.toBeNull();
    } finally {
      await provider.close();
    }
  });

  test('requires a user_id for ingest', async () => {
    const provider = await createLongMemoryProvider();
    try {
      await expect(provider.ingest({ text: 'hello' })).rejects.toThrow('user_id');
    } finally {
      await provider.close();
    }
  });
});
