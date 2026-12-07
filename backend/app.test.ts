import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestApp } from './testing/app.js';

describe('GET /api/health', () => {
  it('reports ok', async () => {
    const res = await request(createTestApp().app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});

describe('dashboard files', () => {
  it('serves the built dashboard for any page, but not for unknown API paths', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'frontend-'));
    writeFileSync(path.join(dir, 'index.html'), '<div id="root"></div>');
    const { app } = createTestApp({ env: { FRONTEND_DIR: dir } });

    expect((await request(app).get('/')).text).toContain('id="root"');
    expect((await request(app).get('/calls/123')).text).toContain('id="root"');
    expect((await request(app).get('/api/nope')).status).toBe(404);
  });
});
