'use strict';

const { app, request, registerAccount } = require('./helpers/api');
const dateKey = require('../src/utils/dateKey');

const TZ = 'Asia/Kolkata';
const today = dateKey.todayKey(TZ);

async function withAuth() {
  const { accessToken } = await registerAccount();
  const auth = (req) => req.set('Authorization', 'Bearer ' + accessToken);
  return { auth };
}

async function makePlatform(auth, overrides = {}) {
  const response = await auth(request(app).post('/api/v1/platforms')).send({
    name: 'LeetCode',
    kind: 'competitive',
    module: 'cp',
    activityTypes: [
      { key: 'problems-solved', label: 'Problems solved', valueType: 'number', required: true },
      { key: 'difficulty', label: 'Difficulty', valueType: 'enum', options: ['easy', 'medium', 'hard'] },
      { key: 'problem-url', label: 'Problem URL', valueType: 'url' },
    ],
    ...overrides,
  });
  return response;
}

describe('platforms', () => {
  it('creates a platform with its field definitions and a stable slug', async () => {
    const { auth } = await withAuth();
    const created = await makePlatform(auth);

    expect(created.status).toBe(201);
    expect(created.body.slug).toBe('leetcode');
    expect(created.body.activityTypes).toHaveLength(3);
    expect(created.body.activityTypes[0]).toMatchObject({
      key: 'problems-solved',
      label: 'Problems solved',
      valueType: 'number',
      required: true,
    });

    const list = await auth(request(app).get('/api/v1/platforms'));
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].activityCount).toBe(0);
    expect(list.body.data[0].lastActivityOn).toBeNull();
  });

  it('derives a field key from its label and refuses duplicates', async () => {
    const { auth } = await withAuth();
    const created = await auth(request(app).post('/api/v1/platforms')).send({
      name: 'My Site',
      activityTypes: [{ label: 'Repositories explored' }],
    });
    expect(created.body.activityTypes[0].key).toBe('repositories-explored');

    const duplicate = await auth(
      request(app).post('/api/v1/platforms/' + created.body._id + '/activity-types')
    ).send({ label: 'Repositories explored' });
    expect(duplicate.status).toBe(409);
  });

  it('records an activity with values resolved from the platform definition', async () => {
    const { auth } = await withAuth();
    const platform = await makePlatform(auth);

    const activity = await auth(
      request(app).post('/api/v1/platforms/' + platform.body._id + '/activities')
    ).send({
      activityTypeKey: 'problems-solved',
      title: 'Two Sum',
      dayKey: today,
      values: [
        { key: 'problems-solved', value: 1 },
        { key: 'difficulty', value: 'easy' },
        { key: 'problem-url', value: 'https://leetcode.com/problems/two-sum' },
      ],
    });

    expect(activity.status).toBe(201);
    expect(activity.body.platformName).toBe('LeetCode');
    const byKey = Object.fromEntries(activity.body.values.map((entry) => [entry.key, entry]));
    expect(byKey['problems-solved']).toMatchObject({ label: 'Problems solved', value: 1 });
    expect(byKey.difficulty).toMatchObject({ label: 'Difficulty', value: 'easy' });
    expect(new Date(activity.body.dayStart).toISOString()).toBe(
      dateKey.dayStartFor(today, TZ).toISOString()
    );

    const list = await auth(request(app).get('/api/v1/platforms'));
    expect(list.body.data[0].activityCount).toBe(1);
    expect(list.body.data[0].lastActivityOn).toBe(today);
  });

  it('rejects a missing required value, an unknown field and a bad enum', async () => {
    const { auth } = await withAuth();
    const platform = await makePlatform(auth);
    const url = '/api/v1/platforms/' + platform.body._id + '/activities';

    const missing = await auth(request(app).post(url)).send({
      activityTypeKey: 'problems-solved',
      title: 'No values',
      dayKey: today,
      values: [],
    });
    expect(missing.status).toBe(400);
    expect(missing.body.error.details[0].path).toBe('values.problems-solved');

    const unknown = await auth(request(app).post(url)).send({
      activityTypeKey: 'problems-solved',
      title: 'Extra field',
      dayKey: today,
      values: [
        { key: 'problems-solved', value: 1 },
        { key: 'made-up', value: 3 },
      ],
    });
    expect(unknown.status).toBe(400);

    const badEnum = await auth(request(app).post(url)).send({
      activityTypeKey: 'problems-solved',
      title: 'Bad difficulty',
      dayKey: today,
      values: [
        { key: 'problems-solved', value: 1 },
        { key: 'difficulty', value: 'impossible' },
      ],
    });
    expect(badEnum.status).toBe(400);
    expect(badEnum.body.error.details[0].path).toBe('values.difficulty');
  });

  it('rejects a value of the wrong type', async () => {
    const { auth } = await withAuth();
    const platform = await makePlatform(auth);
    const response = await auth(
      request(app).post('/api/v1/platforms/' + platform.body._id + '/activities')
    ).send({
      activityTypeKey: 'problems-solved',
      title: 'Wrong type',
      dayKey: today,
      values: [
        { key: 'problems-solved', value: 'many' },
        { key: 'problem-url', value: 'not-a-url' },
      ],
    });

    expect(response.status).toBe(400);
    const paths = response.body.error.details.map((detail) => detail.path).sort();
    expect(paths).toEqual(['values.problem-url', 'values.problems-solved']);
  });

  it('keeps the old label when a field is renamed, and the old value when it is retired', async () => {
    const { auth } = await withAuth();
    const platform = await makePlatform(auth);

    const activity = await auth(
      request(app).post('/api/v1/platforms/' + platform.body._id + '/activities')
    ).send({
      activityTypeKey: 'problems-solved',
      title: 'Two Sum',
      dayKey: today,
      values: [{ key: 'problems-solved', value: 1 }],
    });

    await auth(
      request(app).patch('/api/v1/platforms/' + platform.body._id + '/activity-types/problems-solved')
    ).send({ label: 'Tasks completed' });
    await auth(
      request(app).post('/api/v1/platforms/' + platform.body._id + '/activity-types/problems-solved/retire')
    );

    const fetched = await auth(request(app).get('/api/v1/platforms/activities/' + activity.body._id));
    expect(fetched.status).toBe(200);
    expect(fetched.body.values[0].label).toBe('Problems solved');
    expect(fetched.body.values[0].value).toBe(1);

    // The retired field cannot be used for new entries.
    const afterRetire = await auth(
      request(app).post('/api/v1/platforms/' + platform.body._id + '/activities')
    ).send({
      activityTypeKey: 'problems-solved',
      title: 'New entry',
      dayKey: today,
      values: [{ key: 'problems-solved', value: 2 }],
    });
    expect(afterRetire.status).toBe(400);
  });

  it('refuses a duplicate dedupe key and names the existing record', async () => {
    const { auth } = await withAuth();
    const platform = await makePlatform(auth);
    const url = '/api/v1/platforms/' + platform.body._id + '/activities';
    const payload = {
      activityTypeKey: 'problems-solved',
      title: 'Two Sum',
      dayKey: today,
      dedupeKey: 'leetcode:two-sum:2026-12-20',
      values: [{ key: 'problems-solved', value: 1 }],
    };

    const first = await auth(request(app).post(url)).send(payload);
    expect(first.status).toBe(201);

    const second = await auth(request(app).post(url)).send(payload);
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('DUPLICATE');
    expect(second.body.error.details.existingId).toBe(String(first.body._id));
  });

  it('merges values on update instead of replacing the whole set', async () => {
    const { auth } = await withAuth();
    const platform = await makePlatform(auth);
    const created = await auth(
      request(app).post('/api/v1/platforms/' + platform.body._id + '/activities')
    ).send({
      activityTypeKey: 'problems-solved',
      title: 'Two Sum',
      dayKey: today,
      values: [
        { key: 'problems-solved', value: 1 },
        { key: 'difficulty', value: 'easy' },
      ],
    });

    const updated = await auth(
      request(app).patch('/api/v1/platforms/activities/' + created.body._id)
    ).send({ values: [{ key: 'difficulty', value: 'hard' }] });

    expect(updated.status).toBe(200);
    const byKey = Object.fromEntries(updated.body.values.map((entry) => [entry.key, entry.value]));
    expect(byKey['problems-solved']).toBe(1);
    expect(byKey.difficulty).toBe('hard');
  });

  it('refuses to delete a platform that has activity and offers archive', async () => {
    const { auth } = await withAuth();
    const platform = await makePlatform(auth);
    await auth(request(app).post('/api/v1/platforms/' + platform.body._id + '/activities')).send({
      activityTypeKey: 'problems-solved',
      title: 'Two Sum',
      dayKey: today,
      values: [{ key: 'problems-solved', value: 1 }],
    });

    const refused = await auth(request(app).delete('/api/v1/platforms/' + platform.body._id));
    expect(refused.status).toBe(409);
    expect(refused.body.error.details.activities).toBe(1);

    const archived = await auth(request(app).post('/api/v1/platforms/' + platform.body._id + '/archive'));
    expect(archived.body.archivedAt).toBeTruthy();

    const list = await auth(request(app).get('/api/v1/platforms'));
    expect(list.body.data).toHaveLength(0);
    const withArchived = await auth(request(app).get('/api/v1/platforms?includeArchived=true'));
    expect(withArchived.body.data).toHaveLength(1);
  });

  it('lets a custom platform define its own fields', async () => {
    const { auth } = await withAuth();
    const custom = await auth(request(app).post('/api/v1/platforms')).send({
      name: 'Anime log',
      kind: 'custom',
      activityTypes: [
        { key: 'episodes', label: 'Episodes watched', valueType: 'number' },
        { key: 'series', label: 'Series', valueType: 'text', required: true },
      ],
    });

    const activity = await auth(
      request(app).post('/api/v1/platforms/' + custom.body._id + '/activities')
    ).send({
      activityTypeKey: 'episodes',
      title: 'Finished a season',
      dayKey: today,
      values: [
        { key: 'episodes', value: 12 },
        { key: 'series', value: 'Frieren' },
      ],
    });

    expect(activity.status).toBe(201);
    const byKey = Object.fromEntries(activity.body.values.map((entry) => [entry.key, entry.value]));
    expect(byKey).toEqual({ episodes: 12, series: 'Frieren' });
  });

  it('does not let one account read another account platform', async () => {
    const { auth } = await withAuth();
    const response = await auth(request(app).get('/api/v1/platforms/65f000000000000000000000'));
    expect(response.status).toBe(404);
  });

  it('requires a token', async () => {
    const response = await request(app).get('/api/v1/platforms');
    expect(response.status).toBe(401);
  });
});
