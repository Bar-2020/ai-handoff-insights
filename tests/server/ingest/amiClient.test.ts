import { createServer, type Server, type Socket } from 'node:net';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AmiFramer, formatAmiMessage } from '../../../shared/ami/protocol.js';
import type { AmiMessage } from '../../../shared/ami/types.js';
import { AmiClient } from '../../../server/ingest/amiClient.js';

/** Tiny stand-in for Asterisk's manager port: banner, Login, Ping. */
function fakeAsterisk(secret: string) {
  const sockets = new Set<Socket>();
  const logins: AmiMessage[] = [];
  const server: Server = createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.setEncoding('utf8');
    socket.write('Asterisk Call Manager/9.0.0\r\n');
    const framer = new AmiFramer();
    socket.on('data', (chunk: string) => {
      for (const msg of framer.push(chunk)) {
        if (msg.Action === 'Login') {
          logins.push(msg);
          const ok = msg.Secret === secret;
          socket.write(
            formatAmiMessage({
              Response: ok ? 'Success' : 'Error',
              ActionID: msg.ActionID ?? '',
              Message: ok ? 'Authentication accepted' : 'Authentication failed',
            }),
          );
          if (!ok) socket.end();
        }
        if (msg.Action === 'Ping') socket.write(formatAmiMessage({ Response: 'Success', ActionID: msg.ActionID ?? '', Ping: 'Pong' }));
      }
    });
  });
  return {
    server,
    logins,
    listen: () => new Promise<number>((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port))),
    broadcast: (msg: AmiMessage) => sockets.forEach((s) => s.write(formatAmiMessage(msg))),
    dropAll: () => sockets.forEach((s) => s.destroy()),
    close: () => new Promise<void>((resolve) => { sockets.forEach((s) => s.destroy()); server.close(() => resolve()); }),
  };
}

const clients: AmiClient[] = [];
const servers: Array<{ close: () => Promise<void> }> = [];
afterEach(async () => {
  clients.splice(0).forEach((c) => c.stop());
  await Promise.all(servers.splice(0).map((s) => s.close()));
});

function startClient(port: number, secret: string) {
  const client = new AmiClient({ host: '127.0.0.1', port, username: 'insights', secret, maxBackoffMs: 100 });
  const events: AmiMessage[] = [];
  client.onEvent((e) => events.push(e));
  client.start();
  clients.push(client);
  return { client, events };
}

describe('AmiClient', () => {
  it('logs in and receives events', async () => {
    const asterisk = fakeAsterisk('s3cret');
    servers.push(asterisk);
    const port = await asterisk.listen();
    const { client, events } = startClient(port, 's3cret');

    await vi.waitFor(() => expect(client.status).toBe('connected'));
    expect(asterisk.logins[0]).toMatchObject({ Username: 'insights', Events: 'cdr,agent' });
    asterisk.broadcast({ Event: 'Cdr', UniqueID: '1.1' });
    await vi.waitFor(() => expect(events).toEqual([{ Event: 'Cdr', UniqueID: '1.1' }]));
  });

  it('does not connect with a wrong secret', async () => {
    const asterisk = fakeAsterisk('s3cret');
    servers.push(asterisk);
    const port = await asterisk.listen();
    const { client } = startClient(port, 'wrong');
    await vi.waitFor(() => expect(asterisk.logins.length).toBeGreaterThanOrEqual(2));
    expect(client.status).not.toBe('connected');
  });

  it('reconnects after the connection drops', async () => {
    const asterisk = fakeAsterisk('s3cret');
    servers.push(asterisk);
    const port = await asterisk.listen();
    const { client, events } = startClient(port, 's3cret');
    await vi.waitFor(() => expect(client.status).toBe('connected'));

    asterisk.dropAll();
    await vi.waitFor(() => expect(asterisk.logins).toHaveLength(2));
    await vi.waitFor(() => expect(client.status).toBe('connected'));
    asterisk.broadcast({ Event: 'Cdr', UniqueID: '2.2' });
    await vi.waitFor(() => expect(events.map((e) => e.UniqueID)).toEqual(['2.2']));
  });

  it('reconnects when the peer accepts the connection but never answers', async () => {
    let connections = 0;
    const sockets = new Set<Socket>();
    const silent = createServer((socket) => {
      connections += 1;
      sockets.add(socket);
    });
    servers.push({ close: () => new Promise<void>((resolve) => { sockets.forEach((s) => s.destroy()); silent.close(() => resolve()); }) });
    const port = await new Promise<number>((resolve) => silent.listen(0, '127.0.0.1', () => resolve((silent.address() as AddressInfo).port)));

    const client = new AmiClient({ host: '127.0.0.1', port, username: 'insights', secret: 'x', maxBackoffMs: 50, loginTimeoutMs: 50 });
    clients.push(client);
    client.start();
    await vi.waitFor(() => expect(connections).toBeGreaterThanOrEqual(2));
    expect(client.status).not.toBe('connected');
  });
});
