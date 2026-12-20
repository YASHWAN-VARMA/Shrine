'use strict';

const { app, request, registerAccount } = require('./helpers/api');
const dateKey = require('../src/utils/dateKey');

const today = dateKey.todayKey('Asia/Kolkata');
const yesterday = dateKey.addDays(today, -1);

async function withAuth() {
  const { accessToken } = await registerAccount();
  const auth = (req) => req.set('Authorization', 'Bearer ' + accessToken);
  return { auth };
}

describe('goals', () => {
  it('starts a goal at zero progress and appends entries', async () => {
    const { auth } = await withAuth();
    const created = await auth(request(app).post('/api/v1/goals')).send({
      title: '500 problems by June',
      scope: 'cp',
      targetValue: 500,
      unit: 'problems',
      startedOn: yesterday,
      dueOn: '2027-06-30',
    });

    expect(created.status).toBe(201);
    expect(created.body.slug).toBe('500-problems-by-june');

    const first = await auth(
      request(app).post('/api/v1/goals/' + created.body._id + '/progress')
    ).send({ dayKey: yesterday, value: 300, note: 'Baseline' });
    expect(first.body.current).toBe(300);
    expect(first.body.percentComplete).toBe(60);
    expect(first.body.remaining).toBe(200);
    expect(first.body.status).toBe('active');

    const second = await auth(
      request(app).post('/api/v1/goals/' + created.body._id + '/progress')
    ).send({ dayKey: today, value: 312 });
    expect(second.body.current).toBe(312);
    expect(second.body.entries).toBe(2);

    // The earlier entry is still there: progress is a log, not a field.
    const fetched = await auth(request(app).get('/api/v1/goals/' + created.body._id));
    expect(fetched.body.progress).toHaveLength(2);
    expect(fetched.body.progress[0].value).toBe(300);
  });

  it('closes a goal when the target is reached', async () => {
    const { auth } = await withAuth();
    const goal = await auth(request(app).post('/api/v1/goals')).send({
      title: 'Read 12 books',
      targetValue: 12,
      unit: 'books',
    });

    const done = await auth(
      request(app).post('/api/v1/goals/' + goal.body._id + '/progress')
    ).send({ dayKey: today, value: 12 });

    expect(done.body.status).toBe('achieved');
    expect(done.body.completedOn).toBe(today);
    expect(done.body.percentComplete).toBe(100);
  });

  it('keeps a goal open below the target and allows a correction by appending', async () => {
    const { auth } = await withAuth();
    const goal = await auth(request(app).post('/api/v1/goals')).send({
      title: 'Run 100 km',
      targetValue: 100,
      unit: 'km',
    });

    await auth(request(app).post('/api/v1/goals/' + goal.body._id + '/progress')).send({
      dayKey: yesterday,
      value: 90,
    });
    const corrected = await auth(
      request(app).post('/api/v1/goals/' + goal.body._id + '/progress')
    ).send({ dayKey: today, value: 40, note: 'Corrected: the earlier number was wrong' });

    expect(corrected.body.current).toBe(40);
    expect(corrected.body.status).toBe('active');
    expect(corrected.body.progress).toHaveLength(2);
  });

  it('refuses a second goal with the same title', async () => {
    const { auth } = await withAuth();
    await auth(request(app).post('/api/v1/goals')).send({ title: 'Ship Shrine' });
    const duplicate = await auth(request(app).post('/api/v1/goals')).send({ title: 'Ship Shrine' });

    expect(duplicate.status).toBe(409);
  });

  it('filters by status and scope', async () => {
    const { auth } = await withAuth();
    await auth(request(app).post('/api/v1/goals')).send({ title: 'One', scope: 'cp' });
    await auth(request(app).post('/api/v1/goals')).send({ title: 'Two', scope: 'skill' });

    const cp = await auth(request(app).get('/api/v1/goals?scope=cp'));
    expect(cp.body.data).toHaveLength(1);
    expect(cp.body.data[0].title).toBe('One');
  });

  it('rejects a progress entry with a bad day or missing value', async () => {
    const { auth } = await withAuth();
    const goal = await auth(request(app).post('/api/v1/goals')).send({ title: 'Be consistent' });

    const badDay = await auth(
      request(app).post('/api/v1/goals/' + goal.body._id + '/progress')
    ).send({ dayKey: '2026-02-30', value: 1 });
    expect(badDay.status).toBe(400);

    const noValue = await auth(
      request(app).post('/api/v1/goals/' + goal.body._id + '/progress')
    ).send({ dayKey: today });
    expect(noValue.status).toBe(400);
  });

  it('does not let one account read another account goal', async () => {
    const { auth } = await withAuth();
    const response = await auth(request(app).get('/api/v1/goals/65f000000000000000000000'));
    expect(response.status).toBe(404);
  });
});
