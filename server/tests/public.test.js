'use strict';

// The public API is off by default; this suite runs the instance with it on, which is
// the configuration a portfolio would deploy.
process.env.PUBLIC_API_ENABLED = 'true';
process.env.PUBLIC_API_ORIGINS = 'https://portfolio.example';

const { app, request, registerAccount } = require('./helpers/api');
const { isPublicApiEnabled } = require('../src/middleware/publicApi');
const dateKey = require('../src/utils/dateKey');

const today = dateKey.todayKey('Asia/Kolkata');

async function withAuth() {
  const { accessToken } = await registerAccount();
  const auth = (req) => req.set('Authorization', 'Bearer ' + accessToken);
  return { auth };
}

describe('public api', () => {
  it('answers only when the instance has enabled it', () => {
    expect(isPublicApiEnabled({ PUBLIC_API_ENABLED: false })).toBe(false);
    expect(isPublicApiEnabled({ PUBLIC_API_ENABLED: true })).toBe(true);
  });

  it('serves the profile with published counts and no private field', async () => {
    const { auth } = await withAuth();
    await auth(request(app).patch('/api/v1/auth/me')).send({ handle: 'yash', publicHeadline: 'Building Shrine' });
    await auth(request(app).post('/api/v1/projects')).send({
      name: 'Shrine',
      summary: 'Personal records',
      visibility: 'public',
      startedOn: today,
    });
    await auth(request(app).post('/api/v1/projects')).send({ name: 'Hidden', summary: 'Private work' });

    const response = await request(app).get('/public/v1/profile');

    expect(response.status).toBe(200);
    expect(response.body.handle).toBe('yash');
    expect(response.body.headline).toBe('Building Shrine');
    expect(response.body.counts.projects).toBe(1);
    expect(response.body.email).toBeUndefined();
    expect(response.body._id).toBeUndefined();
  });

  it('lists published records only, by slug, and hides a private slug behind a 404', async () => {
    const { auth } = await withAuth();
    await auth(request(app).post('/api/v1/projects')).send({
      name: 'Shrine',
      summary: 'Personal records',
      description: 'A private-in-detail description',
      visibility: 'public',
      startedOn: today,
    });
    await auth(request(app).post('/api/v1/projects')).send({ name: 'Hidden', summary: 'Not published' });

    const list = await request(app).get('/public/v1/projects');
    expect(list.status).toBe(200);
    expect(list.body.map((project) => project.slug)).toEqual(['shrine']);
    expect(list.body[0].userId).toBeUndefined();
    expect(list.body[0]._id).toBeUndefined();
    expect(list.body[0].notes).toBeUndefined();

    const published = await request(app).get('/public/v1/projects/shrine');
    expect(published.status).toBe(200);
    expect(published.body.name).toBe('Shrine');

    const hidden = await request(app).get('/public/v1/projects/hidden');
    expect(hidden.status).toBe(404);
    expect(hidden.body.error.code).toBe('NOT_FOUND');
  });

  it('refuses every method except GET', async () => {
    const { auth } = await withAuth();
    for (const method of ['post', 'patch', 'put', 'delete']) {
      const response = await auth(request(app)[method]('/public/v1/profile')).send({});
      expect(response.status).toBe(405);
      expect(response.headers.allow).toBe('GET');
    }
  });

  it('shares an unlisted record by its share slug, uncached and unindexed', async () => {
    const { auth } = await withAuth();
    await auth(request(app).post('/api/v1/projects')).send({
      name: 'Draft work',
      summary: 'Only for whoever has the link',
      visibility: 'unlisted',
      shareSlug: 'draft-2026',
    });

    const shared = await request(app).get('/public/v1/share/draft-2026');
    expect(shared.status).toBe(200);
    expect(shared.body.type).toBe('project');
    expect(shared.body.item.name).toBe('Draft work');
    expect(shared.headers['cache-control']).toBe('no-store');
    expect(shared.headers['x-robots-tag']).toContain('noindex');

    const listed = await request(app).get('/public/v1/projects');
    expect(listed.body).toHaveLength(0);

    expect((await request(app).get('/public/v1/share/missing')).status).toBe(404);
  });

  it('caches with an ETag and answers 304 for a known body', async () => {
    await withAuth();
    const first = await request(app).get('/public/v1/profile');
    expect(first.headers['cache-control']).toContain('max-age=300');
    expect(first.headers.etag).toBeTruthy();

    const second = await request(app).get('/public/v1/profile').set('If-None-Match', first.headers.etag);
    expect(second.status).toBe(304);
  });

  it('allows a named origin and sends no CORS header to an unnamed one', async () => {
    await withAuth();
    const allowed = await request(app).get('/public/v1/profile').set('Origin', 'https://portfolio.example');
    expect(allowed.headers['access-control-allow-origin']).toBe('https://portfolio.example');

    const other = await request(app).get('/public/v1/profile').set('Origin', 'https://elsewhere.example');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
    expect(other.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it('builds the feed newest first from published items only', async () => {
    const { auth } = await withAuth();
    await auth(request(app).post('/api/v1/projects')).send({
      name: 'Shrine',
      summary: 'Personal records',
      visibility: 'public',
      startedOn: today,
    });
    await auth(request(app).post('/api/v1/achievements')).send({
      title: 'Solved 500 problems',
      dayKey: today,
      category: 'competitive',
      visibility: 'public',
    });
    await auth(request(app).post('/api/v1/achievements')).send({
      title: 'Private win',
      dayKey: today,
      category: 'other',
    });

    const feed = await request(app).get('/public/v1/feed');
    expect(feed.status).toBe(200);
    const titles = feed.body.map((item) => item.title);
    expect(titles).toContain('Solved 500 problems');
    expect(titles).not.toContain('Private win');
    expect(feed.body[0].dayKey >= feed.body[feed.body.length - 1].dayKey).toBe(true);

    const limited = await request(app).get('/public/v1/feed?limit=1');
    expect(limited.body).toHaveLength(1);
  });

  it('serves published skills, contributions and milestones without internal ids', async () => {
    const { auth } = await withAuth();
    const created = await auth(request(app).post('/api/v1/skills')).send({
      name: 'TypeScript',
      category: 'language',
      proficiency: 4,
      visibility: 'public',
    });
    expect(created.status).toBe(201);

    const skills = await request(app).get('/public/v1/skills');
    expect(skills.status).toBe(200);
    expect(skills.body[0].name).toBe('TypeScript');
    expect(skills.body[0].userId).toBeUndefined();

    for (const path of ['/public/v1/achievements', '/public/v1/contributions', '/public/v1/milestones']) {
      const response = await request(app).get(path);
      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
    }
  });
});
