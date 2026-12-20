'use strict';

const { app, request, registerAccount } = require('./helpers/api');
const dateKey = require('../src/utils/dateKey');

const today = dateKey.todayKey('Asia/Kolkata');
const yesterday = dateKey.addDays(today, -1);

async function withAuth() {
  const { accessToken } = await registerAccount();
  const auth = (req) => req.set('Authorization', 'Bearer ' + accessToken);
  const platform = await auth(request(app).post('/api/v1/platforms')).send({
    name: 'LeetCode',
    kind: 'competitive',
    module: 'cp',
  });
  return { auth, platformId: platform.body._id };
}

describe('competitive programming', () => {
  it('records a problem once and refuses the same problem twice', async () => {
    const { auth, platformId } = await withAuth();
    const payload = {
      platformId,
      problemName: 'Two Sum',
      difficulty: 'easy',
      topics: ['arrays', 'hash-table'],
      solvedOn: today,
    };

    const first = await auth(request(app).post('/api/v1/cp/problems')).send(payload);
    expect(first.status).toBe(201);
    expect(first.body.problemKey).toBe('leetcode:two-sum');
    expect(first.body.difficultyRank).toBe(3);
    expect(first.body.platformName).toBe('LeetCode');

    const second = await auth(request(app).post('/api/v1/cp/problems')).send(payload);
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('DUPLICATE');
    expect(second.body.error.details.existingId).toBe(String(first.body._id));
  });

  it('stores a deliberate revisit as its own record', async () => {
    const { auth, platformId } = await withAuth();
    const base = { platformId, problemName: 'Two Sum', solvedOn: yesterday };
    await auth(request(app).post('/api/v1/cp/problems')).send(base);

    const revisit = await auth(request(app).post('/api/v1/cp/problems')).send({
      ...base,
      solvedOn: today,
      isRevisit: true,
    });
    expect(revisit.status).toBe(201);
    expect(revisit.body.problemKey).toBe('leetcode:two-sum:revisit:' + today);
  });

  it('computes the rating change from before and after, ignoring any sent delta', async () => {
    const { auth, platformId } = await withAuth();
    const contest = await auth(request(app).post('/api/v1/cp/contests')).send({
      platformId,
      name: 'Weekly Contest 400',
      contestKey: 'weekly-400',
      dayKey: today,
      rank: 1200,
      totalParticipants: 25000,
      problemsSolved: 3,
      ratingBefore: 1500,
      ratingAfter: 1554,
    });

    expect(contest.status).toBe(201);
    expect(contest.body.ratingDelta).toBe(54);
    expect(contest.body.contestKey).toBe('leetcode:weekly-400');

    const updated = await auth(request(app).patch('/api/v1/cp/contests/' + contest.body._id)).send({
      ratingAfter: 1490,
    });
    expect(updated.body.ratingDelta).toBe(-10);
  });

  it('refuses the same contest twice', async () => {
    const { auth, platformId } = await withAuth();
    const payload = { platformId, name: 'Starters 210', contestKey: 'starters-210', dayKey: today };
    await auth(request(app).post('/api/v1/cp/contests')).send(payload);
    const duplicate = await auth(request(app).post('/api/v1/cp/contests')).send(payload);

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('DUPLICATE');
  });

  it('builds chart-ready stats from the records', async () => {
    const { auth, platformId } = await withAuth();
    await auth(request(app).post('/api/v1/cp/problems')).send({
      platformId,
      problemName: 'Two Sum',
      difficulty: 'easy',
      topics: ['arrays'],
      solvedOn: yesterday,
    });
    await auth(request(app).post('/api/v1/cp/problems')).send({
      platformId,
      problemName: 'Median of Two Sorted Arrays',
      difficulty: 'hard',
      topics: ['arrays', 'binary-search'],
      solvedOn: today,
    });
    await auth(request(app).post('/api/v1/cp/contests')).send({
      platformId,
      name: 'Weekly 401',
      contestKey: 'weekly-401',
      dayKey: today,
      ratingBefore: 1500,
      ratingAfter: 1520,
    });

    const stats = await auth(
      request(app).get('/api/v1/cp/stats?from=' + yesterday + '&to=' + today)
    );
    expect(stats.status).toBe(200);
    expect(stats.body.totals.problems).toBe(2);
    expect(stats.body.totals.contests).toBe(1);
    expect(stats.body.totals.activeDays).toBe(2);

    expect(stats.body.problemsOverTime).toEqual([
      { dayKey: yesterday, count: 1, cumulative: 1 },
      { dayKey: today, count: 1, cumulative: 2 },
    ]);
    expect(stats.body.byDifficulty.map((row) => row.difficulty).sort()).toEqual(['easy', 'hard']);
    expect(stats.body.byTopic[0]).toEqual({ topic: 'arrays', count: 2 });
    expect(stats.body.ratingSeries[0].points[0]).toMatchObject({ rating: 1520, delta: 20 });
    expect(stats.body.platformActivity[0]).toMatchObject({ platform: 'LeetCode', problems: 2, contests: 1 });
  });

  it('filters problems by difficulty and topic', async () => {
    const { auth, platformId } = await withAuth();
    await auth(request(app).post('/api/v1/cp/problems')).send({
      platformId,
      problemName: 'Two Sum',
      difficulty: 'easy',
      topics: ['arrays'],
      solvedOn: today,
    });
    await auth(request(app).post('/api/v1/cp/problems')).send({
      platformId,
      problemName: 'Word Ladder',
      difficulty: 'hard',
      topics: ['graphs'],
      solvedOn: today,
    });

    const easy = await auth(request(app).get('/api/v1/cp/problems?difficulty=easy'));
    expect(easy.body.data).toHaveLength(1);
    const graphs = await auth(request(app).get('/api/v1/cp/problems?topic=graphs'));
    expect(graphs.body.data[0].problemName).toBe('Word Ladder');
  });

  it('rejects an unknown platform and a bad day', async () => {
    const { auth } = await withAuth();
    const noPlatform = await auth(request(app).post('/api/v1/cp/problems')).send({
      platformId: '65f000000000000000000000',
      problemName: 'Nope',
      solvedOn: today,
    });
    expect(noPlatform.status).toBe(404);

    const { platformId } = await withAuth();
    const badDay = await auth(request(app).post('/api/v1/cp/problems')).send({
      platformId,
      problemName: 'Nope',
      solvedOn: '2026-02-30',
    });
    expect(badDay.status).toBe(400);
  });

  it('requires a token', async () => {
    const response = await request(app).get('/api/v1/cp/problems');
    expect(response.status).toBe(401);
  });
});
