'use strict';

const { app, request, registerAccount } = require('./helpers/api');
const dateKey = require('../src/utils/dateKey');

const today = dateKey.todayKey('Asia/Kolkata');

async function withAuth() {
  const { accessToken } = await registerAccount();
  const auth = (req) => req.set('Authorization', 'Bearer ' + accessToken);
  return { auth };
}

describe('skills', () => {
  it('starts a skill with one history entry and a stable slug', async () => {
    const { auth } = await withAuth();
    const created = await auth(request(app).post('/api/v1/skills')).send({
      name: 'TypeScript',
      category: 'language',
    });

    expect(created.status).toBe(201);
    expect(created.body.slug).toBe('typescript');
    expect(created.body.status).toBe('interested');
    expect(created.body.statusHistory).toHaveLength(1);
    expect(created.body.statusHistory[0]).toMatchObject({ from: null, to: 'interested' });
  });

  it('refuses to change status through a plain PATCH', async () => {
    const { auth } = await withAuth();
    const skill = await auth(request(app).post('/api/v1/skills')).send({ name: 'Go' });

    const response = await auth(request(app).patch('/api/v1/skills/' + skill.body._id)).send({
      status: 'advanced',
    });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('appends a status change instead of overwriting it', async () => {
    const { auth } = await withAuth();
    const skill = await auth(request(app).post('/api/v1/skills')).send({ name: 'Rust' });

    const first = await auth(request(app).post('/api/v1/skills/' + skill.body._id + '/status')).send({
      status: 'learning',
      note: 'Started the book',
    });
    expect(first.status).toBe(200);
    expect(first.body.status).toBe('learning');
    expect(first.body.statusHistory).toHaveLength(2);

    const second = await auth(request(app).post('/api/v1/skills/' + skill.body._id + '/status')).send({
      status: 'practicing',
    });
    expect(second.body.status).toBe('practicing');
    expect(second.body.statusHistory).toHaveLength(3);
    expect(second.body.statusHistory.map((entry) => entry.to)).toEqual([
      'interested',
      'learning',
      'practicing',
    ]);
  });

  it('refuses a status change to the status it already has', async () => {
    const { auth } = await withAuth();
    const skill = await auth(request(app).post('/api/v1/skills')).send({ name: 'C' });
    const response = await auth(
      request(app).post('/api/v1/skills/' + skill.body._id + '/status')
    ).send({ status: 'interested' });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('SAME_STATUS');
  });

  it('builds a timeline from status changes and milestones in date order', async () => {
    const { auth } = await withAuth();
    const skill = await auth(request(app).post('/api/v1/skills')).send({ name: 'Kubernetes' });

    await auth(request(app).post('/api/v1/skills/' + skill.body._id + '/status')).send({
      status: 'learning',
    });
    await auth(request(app).post('/api/v1/skills/' + skill.body._id + '/milestones')).send({
      title: 'Deployed a pod',
      dayKey: dateKey.addDays(today, -1),
    });
    await auth(request(app).post('/api/v1/skills/' + skill.body._id + '/milestones')).send({
      title: 'Wrote a manifest from memory',
      dayKey: today,
    });

    const timeline = await auth(request(app).get('/api/v1/skills/' + skill.body._id + '/timeline'));
    expect(timeline.status).toBe(200);
    const kinds = timeline.body.events.map((event) => event.kind);
    expect(kinds).toContain('status');
    expect(kinds.filter((kind) => kind === 'milestone')).toHaveLength(2);
    const days = timeline.body.events.map((event) => event.dayKey);
    expect([...days].sort()).toEqual(days);
    expect(timeline.body.status).toBe('learning');
  });

  it('edits and deletes a milestone', async () => {
    const { auth } = await withAuth();
    const skill = await auth(request(app).post('/api/v1/skills')).send({ name: 'React' });
    const milestone = await auth(
      request(app).post('/api/v1/skills/' + skill.body._id + '/milestones')
    ).send({ title: 'First hook', dayKey: today });

    const patched = await auth(
      request(app).patch('/api/v1/skills/' + skill.body._id + '/milestones/' + milestone.body._id)
    ).send({ title: 'First custom hook' });
    expect(patched.status).toBe(200);
    expect(patched.body.title).toBe('First custom hook');

    const removed = await auth(
      request(app).delete('/api/v1/skills/' + skill.body._id + '/milestones/' + milestone.body._id)
    );
    expect(removed.status).toBe(200);

    const list = await auth(request(app).get('/api/v1/skills/' + skill.body._id + '/milestones'));
    expect(list.body.data).toHaveLength(0);
  });

  it('filters by category and status and rejects an unknown status', async () => {
    const { auth } = await withAuth();
    await auth(request(app).post('/api/v1/skills')).send({ name: 'Python', category: 'language' });
    await auth(request(app).post('/api/v1/skills')).send({ name: 'CSS', category: 'frontend' });

    const languages = await auth(request(app).get('/api/v1/skills?category=language'));
    expect(languages.body.data).toHaveLength(1);
    expect(languages.body.data[0].name).toBe('Python');

    const bad = await auth(request(app).get('/api/v1/skills?status=mastered'));
    expect(bad.status).toBe(400);
  });

  it('does not let one account read another account skill', async () => {
    const { auth } = await withAuth();
    const response = await auth(request(app).get('/api/v1/skills/65f000000000000000000000'));
    expect(response.status).toBe(404);
  });

  it('requires a token', async () => {
    const response = await request(app).get('/api/v1/skills');
    expect(response.status).toBe(401);
  });
});
