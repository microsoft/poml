import * as ReactDOMServer from 'react-dom/server';

import { Writable } from 'node:stream';

const pipeableStreamToString = async (stream: (destination: NodeJS.WritableStream) => NodeJS.WritableStream) => {
  return new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = [];
    const writable = new Writable({
      write(chunk, encoding, callback) {
        chunks.push(chunk);
        callback();
      },
      final(callback) {
        resolve(Buffer.concat(chunks as readonly Uint8Array[]).toString());
        callback();
      },
      destroy(err, callback) {
        reject(err);
        callback(err);
      },
    });
    stream(writable);
  });
};

// React exposes the Web Streams renderer in environments such as Deno and
// the Node streams renderer in Node.js. The server entry point differs by
// runtime, so avoid importing either renderer as a required named export.
type ReadableRenderer = (
  element: React.ReactNode,
  options: { onError: (error: unknown) => void },
) => Promise<ReadableStream<Uint8Array> & { allReady: Promise<void> }>;

export const reactRender = (element: React.ReactElement, shellOnly?: boolean) => {
  const renderToReadableStream = (
    ReactDOMServer as typeof ReactDOMServer & { renderToReadableStream?: ReadableRenderer }
  ).renderToReadableStream;
  if (typeof ReactDOMServer.renderToPipeableStream !== 'function' && renderToReadableStream) {
    return new Promise<string>((resolve, reject) => {
      void (async () => {
        const stream = await renderToReadableStream(element, { onError: reject });
        if (!shellOnly) {
          await stream.allReady;
        }
        resolve(await new Response(stream).text());
      })().catch(reject);
    });
  }

  const promise = new Promise<string>((resolve, reject) => {
    const { pipe } = ReactDOMServer.renderToPipeableStream(element, {
      onAllReady: () => {
        if (!shellOnly) {
          resolve(pipeableStreamToString(pipe));
        }
      },
      onError: (error, errorInfo) => {
        console.error(errorInfo);
        reject(error);
      },
      onShellError: (error) => {
        reject(error);
      },
      onShellReady: () => {
        if (shellOnly) {
          resolve(pipeableStreamToString(pipe));
        }
      },
    });
  });
  return promise;
};
