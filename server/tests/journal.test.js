'use strict';

const { app, request, registerAccount } = require('./helpers/api');
const dateKey = require('../src/utils/dateKey');

const TZ = 'Asia/Kolkata';
const today = dateKey.todayKey(TZ);
const yesterday = dateKey.addDays(today, -1);

async function withAuth() {
  const { accessToken } = await registerAccount();
  const auth = (req) => req.set('Authorization', 'Bearer ' + accessToken);
  return { auth };
}

describe('daily journal', () => {
  it('reports an empty day without creating one', async () => {
    const { auth } = await withAuth();
    const response = await auth(request(app).get('/api/v1/daily-logs/' + today));

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ dayKey: today, exists: false, log: null, timeZone: TZ });
  });

  it('saves a day idempotently and stores midnight in the user timezone', async () => {
    const { auth } = await withAuth();

    const first = await auth(request(app).put('/api/v1/daily-logs/' + today)).send({
      title: 'A good day',
      description: 'Wrote the spine.',
      highlights: ['shipped habits'],
      mood: 4,
      energy: 3,
      tags: ['Build', 'build'],
    });
    const second = await auth(request(app).put('/api/v1/daily-logs/' + today)).send({
      title: 'A good day',
      description: 'Wrote the spine, then the journal.',
      mood: 5,
    });

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(String(first.body._id)).toBe(String(second.body._id));
    expect(second.body.mood).toBe(5);
    expect(new Date(second.body.dayStart).toISOString()).toBe(
      dateKey.dayStartFor(today, TZ).toISOString()
    );

    const fetched = await auth(request(app).get('/api/v1/daily-logs/' + today));
    expect(fetched.body.exists).toBe(true);
    expect(fetched.body.log.description).toContain('journal');
  });

  it('patches only the fields it is given', async () => {
    const { auth } = await withAuth();
    await auth(request(app).put('/api/v1/daily-logs/' + today)).send({
      title: 'Morning',
      notes: 'keep me',
    });

    const patched = await auth(request(app).patch('/api/v1/daily-logs/' + today)).send({
      mood: 2,
    });
    expect(patched.status).toBe(200);
    expect(patched.body.title).toBe('Morning');
    expect(patched.body.notes).toBe('keep me');
    expect(patched.body.mood).toBe(2);
  });

  it('rejects a mood outside 1 to 5 and a malformed day', async () => {
    const { auth } = await withAuth();
    const badMood = await auth(request(app).put('/api/v1/daily-logs/' + today)).send({ mood: 9 });
    expect(badMood.status).toBe(400);

    const badDay = await auth(request(app).put('/api/v1/daily-logs/2026-02-30')).send({
      title: 'nope',
    });
    expect(badDay.status).toBe(400);
  });

  it('lists days newest first with a cursor', async () => {
    const { auth } = await withAuth();
    await auth(request(app).put('/api/v1/daily-logs/' + dateKey.addDays(today, -2))).send({
      title: 'older',
    });
    await auth(request(app).put('/api/v1/daily-logs/' + yesterday)).send({ title: 'newer' });

    const page = await auth(
      request(app).get(
        '/api/v1/daily-logs?from=' + dateKey.addDays(today, -5) + '&to=' + today + '&limit=1'
      )
    );
    expect(page.body.data).toHaveLength(1);
    expect(page.body.data[0].title).toBe('newer');
    expect(page.body.meta.nextCursor).toBe(yesterday);

    const next = await auth(
      request(app).get(
        '/api/v1/daily-logs?from=' +
          dateKey.addDays(today, -5) +
          '&to=' +
          today +
          '&limit=1&cursor=' +
          page.body.meta.nextCursor
      )
    );
    expect(next.body.data[0].title).toBe('older');
  });

  it('builds the calendar from journal entries and habit completions', async () => {
    const { auth } = await withAuth();
    const habit = await auth(request(app).post('/api/v1/habits')).send({ name: 'Gym' });
    await auth(request(app).put('/api/v1/habits/' + habit.body._id + '/entries/' + yesterday)).send({
      status: 'completed',
    });
    await auth(request(app).put('/api/v1/daily-logs/' + yesterday)).send({
      title: 'Yesterday',
      mood: 3,
    });

    const calendar = await auth(
      request(app).get('/api/v1/daily-logs/calendar?from=' + yesterday + '&to=' + today)
    );
    expect(calendar.status).toBe(200);
    expect(calendar.body.data).toHaveLength(2);

    const row = calendar.body.data[0];
    expect(row.dayKey).toBe(yesterday);
    expect(row.hasLog).toBe(true);
    expect(row.mood).toBe(3);
    expect(row.habitsCompleted).toBe(1);
    expect(row.habitsScheduled).toBe(1);
  });

  it('deletes softly, and the day can be written again afterwards', async () => {
    const { auth } = await withAuth();
    await auth(request(app).put('/api/v1/daily-logs/' + today)).send({ title: 'draft' });

    const removed = await auth(request(app).delete('/api/v1/daily-logs/' + today));
    expect(removed.status).toBe(200);

    const afterDelete = await auth(request(app).get('/api/v1/daily-logs/' + today));
    expect(afterDelete.body.exists).toBe(false);

    const rewritten = await auth(request(app).put('/api/v1/daily-logs/' + today)).send({
      title: 'second attempt',
    });
    expect(rewritten.status).toBe(200);
    expect(rewritten.body.title).toBe('second attempt');
  });

  it('requires a token', async () => {
    const response = await request(app).get('/api/v1/daily-logs/' + today);
    expect(response.status).toBe(401);
  });
});
