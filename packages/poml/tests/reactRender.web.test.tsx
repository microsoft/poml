import * as React from 'react';
import { jest, describe, expect, test, beforeEach } from '@jest/globals';
import * as server from 'react-dom/server';
import { reactRender } from '../util/reactRender';

jest.mock('react-dom/server', () => ({ renderToReadableStream: jest.fn() }));

const render = (server as unknown as { renderToReadableStream: jest.Mock<() => Promise<ReadableStream<Uint8Array> & { allReady: Promise<void> }>> }).renderToReadableStream;

function streamWithReady(text: string, allReady = Promise.resolve()) {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text));
      controller.close();
    },
  });
  return Object.assign(stream, { allReady });
}

describe('Web Streams rendering', () => {
  beforeEach(() => {
    render.mockReset();
  });

  test('waits for all content unless only the shell is requested', async () => {
    let ready!: () => void;
    const allReady = new Promise<void>((resolve) => (ready = resolve));
    render.mockResolvedValueOnce(streamWithReady('complete', allReady));
    const result = reactRender(<div />);
    let finished = false;
    void result.then(() => (finished = true));
    await Promise.resolve();
    await Promise.resolve();
    expect(finished).toBe(false);
    ready();
    await expect(result).resolves.toBe('complete');

    render.mockResolvedValueOnce(streamWithReady('shell', new Promise<void>(() => {})));
    await expect(reactRender(<div />, true)).resolves.toBe('shell');
  });

  test('propagates renderer errors', async () => {
    const error = new Error('render failed');
    render.mockRejectedValueOnce(error);
    await expect(reactRender(<div />)).rejects.toBe(error);
  });
});
