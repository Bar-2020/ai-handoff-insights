import { createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { AmiFramer, formatAmiMessage } from '../../shared/ami/protocol.js';
import type { AmiMessage } from '../../shared/ami/types.js';

export interface AmiServerOptions {
  username: string;
  secret: string;
  /** Called after each successful login, e.g. to replay a backlog. */
  onLogin?: () => void;
  log?: (message: string) => void;
}

interface Session {
  socket: Socket;
  loggedIn: boolean;
  /** Event classes this session asked for. "on" means all. */
  classes: Set<string>;
}

/** Event class from the Privilege header: "cdr,all" -> "cdr". */
const classOf = (event: AmiMessage) => (event.Privilege ?? '').split(',')[0] ?? '';

/**
 * Speaks enough of the Asterisk Manager Interface for a monitoring client:
 * banner, Login (with Events filter), Ping, Logoff, and pushing events.
 */
export class AmiServer {
  private readonly server: Server;
  private readonly sessions = new Set<Session>();

  constructor(private readonly options: AmiServerOptions) {
    this.server = createServer((socket) => this.accept(socket));
  }

  listen(port: number, host = '0.0.0.0'): Promise<number> {
    return new Promise((resolve) => {
      this.server.listen(port, host, () => resolve((this.server.address() as AddressInfo).port));
    });
  }

  close(): Promise<void> {
    for (const session of this.sessions) session.socket.destroy();
    return new Promise((resolve) => this.server.close(() => resolve()));
  }

  get clientCount(): number {
    return [...this.sessions].filter((s) => s.loggedIn).length;
  }

  /** Sends an event to every logged-in client that subscribed to its class. */
  publish(event: AmiMessage): void {
    const text = formatAmiMessage(event);
    const eventClass = classOf(event);
    for (const session of this.sessions) {
      if (session.loggedIn && (session.classes.has('on') || session.classes.has(eventClass))) session.socket.write(text);
    }
  }

  private accept(socket: Socket): void {
    const session: Session = { socket, loggedIn: false, classes: new Set() };
    this.sessions.add(session);
    socket.setEncoding('utf8');
    socket.write('Asterisk Call Manager/9.0.0\r\n');
    const framer = new AmiFramer();
    socket.on('data', (chunk: string) => {
      for (const message of framer.push(chunk)) this.handle(session, message);
    });
    socket.on('error', () => socket.destroy());
    socket.on('close', () => this.sessions.delete(session));
  }

  private reply(session: Session, message: AmiMessage, request: AmiMessage): void {
    session.socket.write(formatAmiMessage(request.ActionID ? { ...message, ActionID: request.ActionID } : message));
  }

  private handle(session: Session, request: AmiMessage): void {
    const action = (request.Action ?? '').toLowerCase();
    if (action === 'login') {
      const ok = request.Username === this.options.username && request.Secret === this.options.secret;
      if (!ok) {
        this.reply(session, { Response: 'Error', Message: 'Authentication failed' }, request);
        this.options.log?.(`[ami] rejected login for ${request.Username ?? '?'}`);
        session.socket.end();
        return;
      }
      session.loggedIn = true;
      const events = (request.Events ?? 'on').toLowerCase();
      session.classes = new Set(events === 'off' ? [] : events.split(',').map((c) => c.trim()));
      this.reply(session, { Response: 'Success', Message: 'Authentication accepted' }, request);
      session.socket.write(formatAmiMessage({ Event: 'FullyBooted', Privilege: 'system,all', Status: 'Fully Booted' }));
      this.options.log?.(`[ami] ${request.Username} logged in (events: ${events})`);
      this.options.onLogin?.();
      return;
    }
    if (!session.loggedIn) {
      this.reply(session, { Response: 'Error', Message: 'Permission denied' }, request);
      return;
    }
    if (action === 'ping') {
      this.reply(session, { Response: 'Success', Ping: 'Pong', Timestamp: (Date.now() / 1000).toFixed(6) }, request);
      return;
    }
    if (action === 'logoff') {
      this.reply(session, { Response: 'Goodbye', Message: 'Thanks for all the fish.' }, request);
      session.socket.end();
      return;
    }
    this.reply(session, { Response: 'Error', Message: 'Invalid/unknown command' }, request);
  }
}
