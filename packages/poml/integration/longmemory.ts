/**
 * Optional LongMemory integration.
 *
 * Opt-in setup requires Node.js >= 20 and the official `longmemory` npm package
 * (ESM only). Install it explicitly with `npm install longmemory`; the adapter
 * loads it lazily through a runtime module name, so the default POML build and
 * install never resolve LongMemory unless a caller creates a provider.
 */
export interface LongMemoryOptions {
  store?: 'sqlite';
  db_path?: string;
  tenant_id?: string;
  user_id?: string;
}

export interface LongMemoryIngestInput {
  text: string;
}

export interface LongMemoryRecallInput {
  text: string;
  mode?: 'strict';
}

export interface LongMemoryRecallResult {
  [key: string]: unknown;
}

export interface MemoryProvider {
  ingest(input: LongMemoryIngestInput): Promise<void>;
  recall(input: LongMemoryRecallInput): Promise<LongMemoryRecallResult>;
  close(): Promise<void>;
}

interface LongMemoryClient {
  ingest(input: { user_id: string; text: string }): Promise<unknown>;
  recall(input: { text: string; mode: 'strict' }): Promise<LongMemoryRecallResult>;
  close(): Promise<void>;
}

interface LongMemoryModule {
  createMemory(options?: LongMemoryOptions): Promise<LongMemoryClient>;
}

const LONGMEMORY_MODULE = 'longmemory';

async function loadLongMemory(): Promise<LongMemoryModule> {
  return (await import(/* webpackIgnore: true */ LONGMEMORY_MODULE)) as unknown as LongMemoryModule;
}

export class LongMemoryProvider implements MemoryProvider {
  private constructor(
    private readonly memory: LongMemoryClient,
    private readonly options: LongMemoryOptions = {},
  ) {}

  static async create(options: LongMemoryOptions = {}): Promise<LongMemoryProvider> {
    const { createMemory } = await loadLongMemory();
    const memory = Object.keys(options).length > 0 ? await createMemory(options) : await createMemory();
    return new LongMemoryProvider(memory, options);
  }

  async ingest(input: LongMemoryIngestInput): Promise<void> {
    const user_id = this.options.user_id;
    if (!user_id) {
      throw new Error('LongMemory ingest requires a user_id via the provider options.');
    }
    await this.memory.ingest({ user_id, text: input.text });
  }

  async recall(input: LongMemoryRecallInput): Promise<LongMemoryRecallResult> {
    return this.memory.recall({ text: input.text, mode: input.mode ?? 'strict' });
  }

  async close(): Promise<void> {
    await this.memory.close();
  }
}

export async function createLongMemoryProvider(options: LongMemoryOptions = {}): Promise<LongMemoryProvider> {
  return LongMemoryProvider.create(options);
}
