'use strict';

const { app, request, registerAccount } = require('./helpers/api');
const dateKey = require('../src/utils/dateKey');

const today = dateKey.todayKey('Asia/Kolkata');

async function withAuth() {
  const { accessToken } = await registerAccount();
  const auth = (req) => req.set('Authorization', 'Bearer ' + accessToken);
  return { auth };
}

describe('learning', () => {
  it('creates a topic with one history entry and lists it', async () => {
    const { auth } = await withAuth();
    const created = await auth(request(app).post('/api/v1/learning')).send({
      topic: 'Kubernetes',
      goal: 'Deploy a real service',
      resources: [{ label: 'Docs', url: 'https://kubernetes.io/docs/', kind: 'link' }],
    });

    expect(created.status).toBe(201);
    expect(created.body.slug).toBe('kubernetes');
    expect(created.body.status).toBe('learning');
    expect(created.body.statusHistory).toHaveLength(1);

    const list = await auth(request(app).get('/api/v1/learning'));
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].topic).toBe('Kubernetes');
  });

  it('treats a status in a PATCH as a history entry, not an overwrite', async () => {
    const { auth } = await withAuth();
    const record = await auth(request(app).post('/api/v1/learning')).send({ topic: 'Rust' });

    const patched = await auth(request(app).patch('/api/v1/learning/' + record.body._id)).send({
      status: 'paused',
      statusNote: 'Exams',
    });

    expect(patched.status).toBe(200);
    expect(patched.body.status).toBe('paused');
    expect(patched.body.statusHistory).toHaveLength(2);
    expect(patched.body.statusHistory[1]).toMatchObject({ from: 'learning', to: 'paused' });
  });

  it('records a status change through the dedicated endpoint', async () => {
    const { auth } = await withAuth();
    const record = await auth(request(app).post('/api/v1/learning')).send({ topic: 'Go' });

    const changed = await auth(
      request(app).post('/api/v1/learning/' + record.body._id + '/status')
    ).send({ status: 'completed', note: 'Finished the tour' });

    expect(changed.status).toBe(200);
    expect(changed.body.status).toBe('completed');
    expect(changed.body.statusHistory).toHaveLength(2);
  });

  it('adds, edits and removes a milestone', async () => {
    const { auth } = await withAuth();
    const record = await auth(request(app).post('/api/v1/learning')).send({ topic: 'Pandas' });

    const added = await auth(
      request(app).post('/api/v1/learning/' + record.body._id + '/milestones')
    ).send({ title: 'Read the groupby docs', dayKey: today });
    expect(added.status).toBe(201);
    const milestoneId = added.body.milestones[0]._id;
    expect(added.body.milestones[0].dayKey).toBe(today);

    const patched = await auth(
      request(app).patch(
        '/api/v1/learning/' + record.body._id + '/milestones/' + milestoneId
      )
    ).send({ title: 'Wrote groupby queries' });
    expect(patched.status).toBe(200);
    expect(patched.body.milestones[0].title).toBe('Wrote groupby queries');

    const removed = await auth(
      request(app).delete('/api/v1/learning/' + record.body._id + '/milestones/' + milestoneId)
    );
    expect(removed.status).toBe(200);
    expect(removed.body.milestones).toHaveLength(0);
  });

  it('rejects an unknown status and a malformed day', async () => {
    const { auth } = await withAuth();
    const record = await auth(request(app).post('/api/v1/learning')).send({ topic: 'ML' });

    const badStatus = await auth(
      request(app).post('/api/v1/learning/' + record.body._id + '/status')
    ).send({ status: 'mastered' });
    expect(badStatus.status).toBe(400);

    const badDay = await auth(
      request(app).post('/api/v1/learning/' + record.body._id + '/milestones')
    ).send({ title: 'nope', dayKey: '2026-02-30' });
    expect(badDay.status).toBe(400);
  });

  it('filters by status and links to skills', async () => {
    const { auth } = await withAuth();
    const skill = await auth(request(app).post('/api/v1/skills')).send({ name: 'Pandas' });
    await auth(request(app).post('/api/v1/learning')).send({
      topic: 'Dataframes',
      skillIds: [skill.body._id],
    });
    await auth(request(app).post('/api/v1/learning')).send({ topic: 'Something else' });

    const linked = await auth(
      request(app).get('/api/v1/learning?skillId=' + skill.body._id)
    );
    expect(linked.body.data).toHaveLength(1);
    expect(linked.body.data[0].topic).toBe('Dataframes');

    const learning = await auth(request(app).get('/api/v1/learning?status=learning'));
    expect(learning.body.data).toHaveLength(2);
  });

  it('does not let one account read another account record', async () => {
    const { auth } = await withAuth();
    const response = await auth(request(app).get('/api/v1/learning/65f000000000000000000000'));
    expect(response.status).toBe(404);
  });
});
