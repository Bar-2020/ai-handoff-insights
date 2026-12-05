import { Socket, createConnection } from 'node:net';
import { AmiFramer, formatAmiMessage } from '../../shared/ami/protocol.js';
import type { AmiMessage } from '../../shared/ami/types.js';
import type { AmiClientOptions, AmiClientStatus } from './types.js';

type EventHandler = (event: AmiMessage) => void;

/**
 * Minimal Asterisk Manager Interface client: logs in, receives events,
 * pings to detect dead connections and reconnects with backoff.
 */
export class AmiClient {
  private socket: Socket | null = null;
  private stopped = true;
  private attempt = 0;
  private actionId = 0;
  private pingTimer: NodeJS.Timeout | null = null;
  private retryTimer: NodeJS.Timeout | null = null;
  private loginTimer: NodeJS.Timeout | null = null;
  private awaitingPong = false;
  private readonly handlers: EventHandler[] = [];
  private _status: AmiClientStatus = 'disconnected';

  constructor(private readonly options: AmiClientOptions) {}

  get status(): AmiClientStatus {
    return this._status;
  }

  onEvent(handler: EventHandler): void {
    this.handlers.push(handler);
  }

  start(): void {
    this.stopped = false;
    this.connect();
  }

  stop(): void {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.teardown();
  }

  private log(message: string): void {
    this.options.log?.(`[ami] ${message}`);
  }

  private connect(): void {
    this._status = 'connecting';
    const framer = new AmiFramer();
    let bannerSeen = false;
    const socket = createConnection({ host: this.options.host, port: this.options.port });
    this.socket = socket;
    socket.setEncoding('utf8');
    // A peer that accepts TCP but never sends the banner or answers Login would otherwise hang here forever.
    this.loginTimer = setTimeout(() => {
      if (this._status === 'connected') return;
      this.log('no login answer, reconnecting');
      socket.destroy();
    }, this.options.loginTimeoutMs ?? 10_000);

    socket.on('data', (chunk: string) => {
      let data = chunk;
      if (!bannerSeen) {
        // The first line is a banner without a blank line after it: "Asterisk Call Manager/9.0.0"
        const newline = data.indexOf('\n');
        if (newline === -1) return;
        bannerSeen = true;
        this.log(`connected to ${data.slice(0, newline).trim()}`);
        data = data.slice(newline + 1);
        this.send({
          Action: 'Login',
          Username: this.options.username,
          Secret: this.options.secret,
          Events: this.options.events ?? 'cdr,agent',
        });
      }
      for (const message of framer.push(data)) this.handle(message);
    });

    socket.on('error', (error) => this.log(`socket error: ${error.message}`));
    socket.on('close', () => {
      this.teardown();
      if (!this.stopped) this.scheduleReconnect();
    });
  }

  private handle(message: AmiMessage): void {
    if (message.Event) {
      for (const handler of this.handlers) handler(message);
      return;
    }
    if (message.ActionID?.startsWith('Login')) {
      if (message.Response === 'Success') {
        this._status = 'connected';
        this.attempt = 0;
        if (this.loginTimer) clearTimeout(this.loginTimer);
        this.loginTimer = null;
        this.startPing();
        this.log('logged in');
      } else {
        this.log(`login failed: ${message.Message ?? 'unknown error'}`);
        this.socket?.destroy();
      }
      return;
    }
    if (message.Ping === 'Pong' || message.ActionID?.startsWith('Ping')) this.awaitingPong = false;
  }

  private send(message: AmiMessage): void {
    this.actionId += 1;
    this.socket?.write(formatAmiMessage({ ...message, ActionID: `${message.Action}-${this.actionId}` }));
  }

  private startPing(): void {
    const interval = this.options.pingMs ?? 30_000;
    this.pingTimer = setInterval(() => {
      if (this.awaitingPong) {
        this.log('no pong, reconnecting');
        this.socket?.destroy();
        return;
      }
      this.awaitingPong = true;
      this.send({ Action: 'Ping' });
    }, interval);
  }

  private scheduleReconnect(): void {
    const max = this.options.maxBackoffMs ?? 30_000;
    const delay = Math.min(max, 500 * 2 ** this.attempt);
    this.attempt += 1;
    this.log(`reconnecting in ${delay} ms`);
    this.retryTimer = setTimeout(() => this.connect(), delay);
  }

  private teardown(): void {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
    if (this.loginTimer) clearTimeout(this.loginTimer);
    this.loginTimer = null;
    this.awaitingPong = false;
    this._status = 'disconnected';
    if (this.socket) {
      this.socket.removeAllListeners('data');
      this.socket.destroy();
      this.socket = null;
    }
  }
}
