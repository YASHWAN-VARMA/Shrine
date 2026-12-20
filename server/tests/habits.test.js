'use strict';

const { app, request, registerAccount } = require('./helpers/api');
const dateKey = require('../src/utils/dateKey');
const { Habit } = require('../src/models');

const TZ = 'Asia/Kolkata';
const today = dateKey.todayKey(TZ);
const yesterday = dateKey.addDays(today, -1);
const twoDaysAgo = dateKey.addDays(today, -2);

async function withAuth() {
  const { accessToken } = await registerAccount();
  const auth = (req) => req.set('Authorization', 'Bearer ' + accessToken);
  return { accessToken, auth };
}

describe('habits', () => {
  it('creates a habit with a stable slug and lists it with today status', async () => {
    const { auth } = await withAuth();

    const created = await auth(request(app).post('/api/v1/habits')).send({
      name: 'Gym / Exercise',
      category: 'health',
    });
    expect(created.status).toBe(201);
    expect(created.body.slug).toBe('gym-exercise');
    expect(created.body.frequency.type).toBe('daily');

    const list = await auth(request(app).get('/api/v1/habits'));
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].today).toEqual({
      dayKey: today,
      status: null,
      value: null,
      note: null,
    });
  });

  it('gives two habits with the same name distinct slugs', async () => {
    const { auth } = await withAuth();
    const first = await auth(request(app).post('/api/v1/habits')).send({ name: 'Reading' });
    const second = await auth(request(app).post('/api/v1/habits')).send({ name: 'Reading' });
    expect(first.body.slug).toBe('reading');
    expect(second.body.slug).toBe('reading-2');
  });

  it('writes one entry per day no matter how often the day is submitted', async () => {
    const { auth } = await withAuth();
    const habit = await auth(request(app).post('/api/v1/habits')).send({ name: 'Problem solving' });

    const first = await auth(
      request(app).put('/api/v1/habits/' + habit.body._id + '/entries/' + today)
    ).send({ status: 'completed', value: 3 });
    const second = await auth(
      request(app).put('/api/v1/habits/' + habit.body._id + '/entries/' + today)
    ).send({ status: 'completed', value: 5 });

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(String(first.body._id)).toBe(String(second.body._id));
    expect(second.body.value).toBe(5);
  });

  it('keeps the old name in history when the habit is renamed', async () => {
    const { auth } = await withAuth();
    const habit = await auth(request(app).post('/api/v1/habits')).send({ name: 'Gym' });
    await auth(request(app).put('/api/v1/habits/' + habit.body._id + '/entries/' + yesterday)).send({
      status: 'completed',
    });

    const renamed = await auth(request(app).patch('/api/v1/habits/' + habit.body._id)).send({
      name: 'Strength training',
    });
    expect(renamed.body.name).toBe('Strength training');
    expect(renamed.body.slug).toBe('gym'); // the slug is the identity and does not move

    const entries = await auth(
      request(app).get('/api/v1/habits/entries?from=' + yesterday + '&to=' + yesterday)
    );
    expect(entries.body.data[0].habitName).toBe('Gym');
    expect(entries.body.data[0].habitCategory).toBe('routine');
  });

  it('refuses to delete a habit that has entries and offers archive instead', async () => {
    const { auth } = await withAuth();
    const habit = await auth(request(app).post('/api/v1/habits')).send({ name: 'Cooking' });
    await auth(request(app).put('/api/v1/habits/' + habit.body._id + '/entries/' + today)).send({
      status: 'completed',
    });

    const refused = await auth(request(app).delete('/api/v1/habits/' + habit.body._id));
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('HAS_CHILDREN');
    expect(refused.body.error.details.entries).toBe(1);

    const archived = await auth(request(app).post('/api/v1/habits/' + habit.body._id + '/archive'));
    expect(archived.status).toBe(200);
    expect(archived.body.archivedAt).toBeTruthy();

    const list = await auth(request(app).get('/api/v1/habits'));
    expect(list.body.data).toHaveLength(0);

    const withArchived = await auth(request(app).get('/api/v1/habits?includeArchived=true'));
    expect(withArchived.body.data).toHaveLength(1);
  });

  it('counts only scheduled days, so an occasional habit never counts as missed', async () => {
    const { auth } = await withAuth();
    const contest = await auth(request(app).post('/api/v1/habits')).send({
      name: 'Contest',
      frequency: { type: 'occasional' },
    });
    await auth(
      request(app).put('/api/v1/habits/' + contest.body._id + '/entries/' + yesterday)
    ).send({ status: 'completed' });

    const stats = await auth(
      request(app).get('/api/v1/habits/stats?from=' + twoDaysAgo + '&to=' + today)
    );
    const row = stats.body.habits.find((habit) => habit.name === 'Contest');
    expect(row.scheduled).toBe(0);
    expect(row.completed).toBe(1);
    expect(row.missed).toBe(0);
    expect(row.completionRate).toBeNull();
  });

  it('computes completion and streaks from the entries themselves', async () => {
    const { auth } = await withAuth();
    const habit = await auth(request(app).post('/api/v1/habits')).send({ name: 'Sleep before 10' });

    await auth(request(app).put('/api/v1/habits/' + habit.body._id + '/entries/' + twoDaysAgo)).send({
      status: 'completed',
    });
    await auth(request(app).put('/api/v1/habits/' + habit.body._id + '/entries/' + yesterday)).send({
      status: 'completed',
    });

    const stats = await auth(
      request(app).get('/api/v1/habits/stats?from=' + twoDaysAgo + '&to=' + today)
    );
    const row = stats.body.habits[0];
    expect(row.scheduled).toBe(3);
    expect(row.completed).toBe(2);
    expect(row.missed).toBe(0); // today is still open
    expect(row.completionRate).toBe(0.667);
    expect(row.streak.current).toBe(2);
    expect(row.streak.longest).toBe(2);
    expect(row.streak.lastCompletedOn).toBe(yesterday);

    const streak = await auth(request(app).get('/api/v1/habits/' + habit.body._id + '/streak'));
    expect(streak.body.current).toBe(2);
  });

  it('does not count days before the habit existed as missed', async () => {
    const { auth } = await withAuth();
    await auth(request(app).post('/api/v1/habits')).send({ name: 'Wake up at 5' });

    const stats = await auth(
      request(app).get('/api/v1/habits/stats?from=' + twoDaysAgo + '&to=' + yesterday)
    );
    // The habit was created today, so it was never scheduled on those days. Counting them
    // as misses would put a number on screen that looks like a fact and is not one.
    expect(stats.body.habits[0].scheduled).toBe(0);
    expect(stats.body.habits[0].missed).toBe(0);
    expect(stats.body.habits[0].completionRate).toBeNull();
  });

  it('marks a past scheduled day with no entry as missed once the habit existed', async () => {
    const { auth } = await withAuth();
    const habit = await auth(request(app).post('/api/v1/habits')).send({ name: 'Wake up at 5' });
    // A backfilled entry is proof the habit was active that day, so the window starts there.
    await auth(
      request(app).put('/api/v1/habits/' + habit.body._id + '/entries/' + twoDaysAgo)
    ).send({ status: 'completed' });

    const stats = await auth(
      request(app).get('/api/v1/habits/stats?from=' + twoDaysAgo + '&to=' + yesterday)
    );
    expect(stats.body.habits[0].scheduled).toBe(2);
    expect(stats.body.habits[0].completed).toBe(1);
    expect(stats.body.habits[0].missed).toBe(1);
  });

  it('rejects a malformed day key and an unknown field', async () => {
    const { auth } = await withAuth();
    const habit = await auth(request(app).post('/api/v1/habits')).send({ name: 'Breakfast' });

    const badDay = await auth(
      request(app).put('/api/v1/habits/' + habit.body._id + '/entries/2026-02-30')
    ).send({ status: 'completed' });
    expect(badDay.status).toBe(400);

    const badField = await auth(request(app).post('/api/v1/habits')).send({
      name: 'Lunch',
      isSecret: true,
    });
    expect(badField.status).toBe(400);
  });

  it('does not let one account read another account habit', async () => {
    const { auth } = await withAuth();
    const strangerHabit = await Habit.create({
      userId: '65f000000000000000000000',
      name: 'Not mine',
      slug: 'not-mine',
    });

    const response = await auth(request(app).get('/api/v1/habits/' + strangerHabit._id));
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('requires a token for every habit route', async () => {
    const response = await request(app).get('/api/v1/habits');
    expect(response.status).toBe(401);
  });
});
