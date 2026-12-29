/**
 * Collects recorded solves in `data/solves/`, which git ignores: they are personal, and the
 * repository is public.
 *
 *     npm run solves                        # receives them from the app
 *     npm run solves -- --port 9000 --host 0.0.0.0
 *     npm run solves -- solves.json         # adds files that the app saved
 *
 * By default only this computer can reach it. Browsers don't let the app, which comes over
 * HTTPS, send to a plain address on the network, so a phone needs something that adds HTTPS.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import type { Solve } from '../src/solves/types';

const folder = 'data/solves';
const maxBytes = 50_000_000;
/** Other websites open on this computer must not be able to add anything. */
const allowed = /^(https:\/\/matthew-07\.github\.io|http:\/\/(localhost|127\.0\.0\.1):\d+)$/;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    port: { type: 'string', default: '8787' },
    host: { type: 'string', default: '127.0.0.1' },
    folder: { type: 'string', default: folder },
  },
});

if (positionals.length > 0) {
  for (const file of positionals) console.log(`${file}: ${add(readFileSync(file, 'utf8'))}`);
} else {
  listen();
}

/** Stores each solve in its own file, and says how many there were. */
function add(text: string): string {
  const { format, solves } = JSON.parse(text) as { format: unknown; solves: Solve[] };
  if (format !== 1 || !Array.isArray(solves) || !solves.every(isSolve)) {
    throw new Error('These are not recorded solves');
  }
  mkdirSync(values.folder, { recursive: true });
  let added = 0;
  for (const solve of solves) {
    const file = join(values.folder, `${solve.id}.json`);
    // Recordings only ever grow, so a shorter one is an older copy.
    const known = existsSync(file)
      ? (JSON.parse(readFileSync(file, 'utf8')) as Solve).events.length
      : -1;
    if (solve.events.length <= known) continue;
    writeFileSync(`${file}.new`, JSON.stringify(solve));
    renameSync(`${file}.new`, file);
    added++;
  }
  return `${solves.length} received, ${added} new or longer than before`;
}

/** The ID becomes a file name, so it has to be nothing but an ID. */
function isSolve(solve: Partial<Solve> | null): boolean {
  return /^[0-9a-f-]{36}$/.test(solve?.id ?? '') && Array.isArray(solve?.events);
}

function listen(): void {
  const server = createServer((request, response) => {
    const { origin } = request.headers;
    const isAllowed = !!origin && allowed.test(origin);
    if (isAllowed) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      response.setHeader('Access-Control-Allow-Private-Network', 'true');
    }
    const answer = (status: number, text = '') => {
      response.writeHead(status, { 'Content-Type': 'text/plain' }).end(text);
    };
    if (request.method === 'GET') return answer(200, 'Ready to receive solves.');
    if (!isAllowed) return answer(403);
    if (request.method === 'OPTIONS') return answer(204);
    if (request.method !== 'POST' || request.url !== '/solves') return answer(404);
    readBody(request)
      .then((body) => {
        const result = add(body);
        console.log(`${new Date().toLocaleTimeString()}  ${result}`);
        answer(200, result);
      })
      .catch((error: unknown) => {
        console.warn('Refused:', error);
        answer(400);
      });
  });
  server.listen(Number(values.port), values.host, () => {
    console.log(`Receiving solves at http://${values.host}:${values.port}, into ${values.folder}/`);
  });
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('Too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}
