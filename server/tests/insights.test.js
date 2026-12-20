'use strict';

const { app, request, registerAccount } = require('./helpers/api');
const dateKey = require('../src/utils/dateKey');

const TZ = 'Asia/Kolkata';
const today = dateKey.todayKey(TZ);
const yesterday = dateKey.addDays(today, -1);

async function withAuth() {
  const { accessToken } = await registerAccount();
  return (req) => req.set('Authorization', 'Bearer ' + accessToken);
}

// One record in every module the dashboard and timeline read, so a passing test proves
// the numbers come from real rows rather than from a default.
async function seed(auth) {
  const habit = await auth(request(app).post('/api/v1/habits')).send({ name: 'Gym' });
  await auth(
    request(app).put('/api/v1/habits/' + habit.body._id + '/entries/' + today)
  ).send({ status: 'completed' });

  const platform = await auth(request(app).post('/api/v1/platforms')).send({
    name: 'LeetCode',
    kind: 'competitive',
    module: 'cp',
  });
  await auth(request(app).post('/api/v1/cp/problems')).send({
    platformId: platform.body._id,
    problemName: 'Two Sum',
    difficulty: 'easy',
    solvedOn: today,
  });

  const programme = await auth(request(app).post('/api/v1/opensource/programmes')).send({
    name: 'Google Summer of Code',
    cycle: '2027',
  });
  const org = await auth(request(app).post('/api/v1/opensource/organisations')).send({
    programmeId: programme.body._id,
    name: 'Rocket.Chat',
  });
  await auth(request(app).post('/api/v1/opensource/contributions')).send({
    organisationId: org.body._id,
    kind: 'pr-merged',
    title: 'Fix typo in docs',
    dayKey: today,
  });

  await auth(request(app).put('/api/v1/daily-logs/' + today)).send({
    title: 'Shipping the spine',
    description: 'Wrote the dashboard and the search.',
    mood: 4,
    energy: 3,
  });
}

describe('dashboard', () => {
  it('returns zeros and empty lists for an account with no records', async () => {
    const auth = await withAuth();
    const response = await auth(request(app).get('/api/v1/dashboard?range=week'));

    expect(response.status).toBe(200);
    expect(response.body.today).toEqual({ dayKey: today, hasLog: false, mood: null, energy: null });
    expect(response.body.habits).toEqual({
      scheduled: 0,
      completed: 0,
      missed: 0,
      skipped: 0,
      completionRate: null,
      byHabit: [],
    });
    expect(response.body.problems).toEqual({ solved: 0, byDifficulty: {}, byPlatform: [] });
    expect(response.body.contests).toEqual([]);
    expect(response.body.openSource).toEqual({
      prsOpened: 0,
      prsMerged: 0,
      issuesOpened: 0,
      contributions: 0,
    });
    expect(response.body.achievements).toEqual([]);
    expect(response.body.goals).toEqual([]);
    expect(response.body.journalDays).toBe(0);
    expect(response.body.heatmap.every((day) => day.value === 0)).toBe(true);
  });

  it('computes every number from the records that exist', async () => {
    const auth = await withAuth();
    await seed(auth);

    const response = await auth(request(app).get('/api/v1/dashboard?range=week'));
    expect(response.status).toBe(200);
    expect(response.body.today).toEqual({ dayKey: today, hasLog: true, mood: 4, energy: 3 });
    expect(response.body.habits.completed).toBe(1);
    expect(response.body.habits.byHabit[0].name).toBe('Gym');
    expect(response.body.problems.solved).toBe(1);
    expect(response.body.problems.byDifficulty).toEqual({ easy: 1 });
    expect(response.body.problems.byPlatform).toEqual([{ platform: 'LeetCode', count: 1 }]);
    expect(response.body.openSource.prsMerged).toBe(1);
    expect(response.body.openSource.contributions).toBe(1);
    expect(response.body.journalDays).toBe(1);

    // Today's activity: one journal entry, one habit completion, one problem, one
    // contribution.
    const heat = response.body.heatmap;
    expect(heat[heat.length - 1]).toEqual({
      dayKey: today,
      value: 4,
      breakdown: { journal: 1, habits: 1, problems: 1, contributions: 1, achievements: 0 },
    });
  });

  it('rejects an unknown range instead of guessing one', async () => {
    const auth = await withAuth();
    const response = await auth(request(app).get('/api/v1/dashboard?range=fortnight'));
    expect(response.status).toBe(400);
  });

  it('needs a token', async () => {
    const response = await request(app).get('/api/v1/dashboard');
    expect(response.status).toBe(401);
  });
});

describe('analytics', () => {
  it('returns one row per day, zeros included, for the requested window', async () => {
    const auth = await withAuth();
    await seed(auth);

    const response = await auth(
      request(app).get('/api/v1/analytics/heatmap?from=' + yesterday + '&to=' + today)
    );
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(2);
    expect(response.body.data[0].dayKey).toBe(yesterday);
    expect(response.body.data[0].value).toBe(0);
    expect(response.body.data[1].value).toBe(4);
    expect(response.body.meta.metric).toBe('activity');
    expect(response.body.meta.total).toBe(4);
  });

  it('counts only the chosen measure', async () => {
    const auth = await withAuth();
    await seed(auth);

    const response = await auth(
      request(app).get('/api/v1/analytics/heatmap?from=' + today + '&to=' + today + '&metric=habits')
    );
    expect(response.body.data[0].value).toBe(1);
    expect(response.body.data[0].breakdown.problems).toBe(1);
  });

  it('refuses a backwards window', async () => {
    const auth = await withAuth();
    const response = await auth(
      request(app).get('/api/v1/analytics/heatmap?from=' + today + '&to=' + yesterday)
    );
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_RANGE');
  });

  it('summarises a window without the per-item lists', async () => {
    const auth = await withAuth();
    await seed(auth);

    const response = await auth(
      request(app).get('/api/v1/analytics/summary?from=' + yesterday + '&to=' + today)
    );
    expect(response.status).toBe(200);
    expect(response.body.problems.solved).toBe(1);
    expect(response.body.openSource.total).toBe(1);
    expect(response.body.openSource.prsMerged).toBe(1);
    expect(response.body.journal.days).toBe(1);
    expect(response.body.habits.completed).toBe(1);
  });
});

describe('search', () => {
  it('finds a record by a substring and returns one shape per hit', async () => {
    const auth = await withAuth();
    await seed(auth);

    const journal = await auth(request(app).get('/api/v1/search?q=spine'));
    expect(journal.status).toBe(200);
    expect(journal.body.data).toHaveLength(1);
    expect(journal.body.data[0]).toMatchObject({
      entityType: 'dailyLog',
      title: 'Shipping the spine',
      dayKey: today,
    });

    const problem = await auth(request(app).get('/api/v1/search?q=two%20sum'));
    expect(problem.body.data[0]).toMatchObject({ entityType: 'problem', title: 'Two Sum' });
  });

  it('treats regex characters as literal text', async () => {
    const auth = await withAuth();
    await seed(auth);

    const response = await auth(request(app).get('/api/v1/search?q=' + encodeURIComponent('.*')));
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
  });

  it('returns nothing for a term that is not there', async () => {
    const auth = await withAuth();
    await seed(auth);

    const response = await auth(request(app).get('/api/v1/search?q=zebra'));
    expect(response.body.data).toEqual([]);
    expect(response.body.meta.hasMore).toBe(false);
  });

  it('refuses an unknown type', async () => {
    const auth = await withAuth();
    const response = await auth(request(app).get('/api/v1/search?q=gym&types=diary'));
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('UNKNOWN_TYPE');
  });

  it('requires a term', async () => {
    const auth = await withAuth();
    const response = await auth(request(app).get('/api/v1/search'));
    expect(response.status).toBe(400);
  });
});

describe('timeline', () => {
  it('merges the modules newest first and pages without repeating a row', async () => {
    const auth = await withAuth();
    await seed(auth);

    const first = await auth(
      request(app).get('/api/v1/timeline?from=' + yesterday + '&to=' + today + '&limit=2')
    );
    expect(first.status).toBe(200);
    expect(first.body.data).toHaveLength(2);
    expect(first.body.data[0].dayKey).toBe(today);
    expect(first.body.meta.hasMore).toBe(true);
    expect(first.body.meta.nextCursor).toEqual(expect.any(String));

    const second = await auth(
      request(app).get(
        '/api/v1/timeline?from=' +
          yesterday +
          '&to=' +
          today +
          '&limit=2&cursor=' +
          encodeURIComponent(first.body.meta.nextCursor)
      )
    );
    expect(second.status).toBe(200);
    const firstIds = first.body.data.map((event) => String(event.entityId));
    const secondIds = second.body.data.map((event) => String(event.entityId));
    expect(secondIds.some((id) => firstIds.includes(id))).toBe(false);
  });

  it('can be narrowed to one kind of event', async () => {
    const auth = await withAuth();
    await seed(auth);

    const response = await auth(
      request(app).get('/api/v1/timeline?from=' + yesterday + '&to=' + today + '&types=problem')
    );
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0]).toMatchObject({ entityType: 'problem', title: 'Two Sum' });
  });
});

describe('export', () => {
  it('streams a JSON envelope with the requested collections', async () => {
    const auth = await withAuth();
    await seed(auth);

    const response = await auth(
      request(app).get('/api/v1/export?format=json&types=dailyLogs,problems&from=' + yesterday + '&to=' + today)
    );
    expect(response.status).toBe(200);
    expect(response.headers['content-disposition']).toContain('attachment');
    expect(response.headers['content-disposition']).toContain('.json');

    const body = JSON.parse(response.text);
    expect(body.format).toBe('json');
    expect(body.from).toBe(yesterday);
    expect(body.to).toBe(today);
    expect(body.collections.dailyLogs).toHaveLength(1);
    expect(body.collections.dailyLogs[0].title).toBe('Shipping the spine');
    expect(body.collections.problems).toHaveLength(1);
    expect(body.collections.habitEntries).toBeUndefined();
  });

  it('flattens one collection to CSV with a fixed column order', async () => {
    const auth = await withAuth();
    await seed(auth);

    const response = await auth(
      request(app).get('/api/v1/export?format=csv&types=dailyLogs&from=' + yesterday + '&to=' + today)
    );
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('text/csv');
    expect(response.headers['x-export-columns']).toContain('dayKey,title,mood');

    const lines = response.text.trim().split('\n');
    expect(lines[0]).toBe('dayKey,title,mood,energy,highlights,challenges,description,notes,tags,createdAt');
    expect(lines).toHaveLength(2);
    expect(lines[1].startsWith(today + ',Shipping the spine,4,3')).toBe(true);
  });

  it('refuses CSV for more than one collection', async () => {
    const auth = await withAuth();
    const response = await auth(
      request(app).get('/api/v1/export?format=csv&types=dailyLogs,problems')
    );
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('CSV_ONE_COLLECTION');
  });

  it('refuses a collection that is not exportable', async () => {
    const auth = await withAuth();
    const response = await auth(request(app).get('/api/v1/export?types=sessions'));
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('UNKNOWN_COLLECTION');
  });
});
