import type { AmiMessage } from './types.js';

const EOL = '\r\n';

/** Serializes a message the way Asterisk writes it. */
export function formatAmiMessage(message: AmiMessage): string {
  return Object.entries(message)
    .map(([key, value]) => `${key}: ${value}${EOL}`)
    .join('') + EOL;
}

export function parseAmiMessage(block: string): AmiMessage {
  const message: AmiMessage = {};
  for (const line of block.split(/\r?\n/)) {
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    message[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }
  return message;
}

/**
 * Splits a TCP stream into AMI messages. Data arrives in arbitrary chunks,
 * so incomplete text is kept until its blank line arrives.
 */
export class AmiFramer {
  private buffer = '';

  push(chunk: string): AmiMessage[] {
    this.buffer += chunk;
    const messages: AmiMessage[] = [];
    let end: number;
    while ((end = this.buffer.search(/\r?\n\r?\n/)) !== -1) {
      const block = this.buffer.slice(0, end);
      const separator = this.buffer.slice(end).match(/^\r?\n\r?\n/)?.[0].length ?? 2;
      this.buffer = this.buffer.slice(end + separator);
      if (block.trim()) messages.push(parseAmiMessage(block));
    }
    return messages;
  }
}

/** Case-insensitive lookup, since Asterisk versions differ (UniqueID vs Uniqueid). */
export function amiField(message: AmiMessage, name: string): string | undefined {
  if (name in message) return message[name];
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(message)) if (key.toLowerCase() === lower) return value;
  return undefined;
}
