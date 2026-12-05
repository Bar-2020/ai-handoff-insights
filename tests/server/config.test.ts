import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../server/config.js';

describe('loadConfig', () => {
  it('runs everything in one process with no database or Redis', () => {
    const config = loadConfig({});
    expect(config).toMatchObject({ databaseUrl: null, redisUrl: null, embeddedWorker: true, defaultProvider: 'mock', summaryIntervalMs: 120_000 });
  });

  it('expects separate workers when Redis is set', () => {
    const config = loadConfig({ DATABASE_URL: 'postgres://x', REDIS_URL: 'redis://y' });
    expect(config.embeddedWorker).toBe(false);
  });

  it('refuses Redis without a shared database', () => {
    expect(() => loadConfig({ REDIS_URL: 'redis://y' })).toThrow(/DATABASE_URL/);
  });

  it('connects to Asterisk only when AMI_HOST is set', () => {
    expect(loadConfig({}).ami).toBeNull();
    expect(loadConfig({ AMI_HOST: 'asterisk' }).ami).toMatchObject({ host: 'asterisk', port: 5038 });
  });
});
