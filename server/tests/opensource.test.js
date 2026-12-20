'use strict';

const { app, request, registerAccount } = require('./helpers/api');
const dateKey = require('../src/utils/dateKey');

const today = dateKey.todayKey('Asia/Kolkata');
const yesterday = dateKey.addDays(today, -1);

async function withProgramme() {
  const { accessToken } = await registerAccount();
  const auth = (req) => req.set('Authorization', 'Bearer ' + accessToken);
  const programme = await auth(request(app).post('/api/v1/opensource/programmes')).send({
    name: 'Google Summer of Code',
    cycle: '2027',
    status: 'preparing',
  });
  return { auth, programmeId: programme.body._id };
}

describe('open source', () => {
  it('creates a programme with a slug and lists it with a count', async () => {
    const { auth } = await withProgramme();
    const list = await auth(request(app).get('/api/v1/opensource/programmes'));
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].slug).toBe('google-summer-of-code');
    expect(list.body.data[0].organisationCount).toBe(0);
  });

  it('refuses a second programme with the same name', async () => {
    const { auth } = await withProgramme();
    const duplicate = await auth(request(app).post('/api/v1/opensource/programmes')).send({
      name: 'Google Summer of Code',
    });
    expect(duplicate.status).toBe(409);
  });

  it('adds an organisation to a programme, once', async () => {
    const { auth, programmeId } = await withProgramme();
    const org = await auth(request(app).post('/api/v1/opensource/organisations')).send({
      programmeId,
      name: 'Rocket.Chat',
      githubOrgUrl: 'https://github.com/RocketChat',
      technologies: ['TypeScript', 'MongoDB'],
    });
    expect(org.status).toBe(201);
    expect(org.body.slug).toBe('rocket-chat');

    const duplicate = await auth(request(app).post('/api/v1/opensource/organisations')).send({
      programmeId,
      name: 'Rocket.Chat',
    });
    expect(duplicate.status).toBe(409);
  });

  it('keeps the organisation and programme names on a contribution after a rename', async () => {
    const { auth, programmeId } = await withProgramme();
    const org = await auth(request(app).post('/api/v1/opensource/organisations')).send({
      programmeId,
      name: 'Rocket.Chat',
    });

    const contribution = await auth(request(app).post('/api/v1/opensource/contributions')).send({
      organisationId: org.body._id,
      kind: 'pr-merged',
      title: 'Fix message threading',
      url: 'https://github.com/RocketChat/Rocket.Chat/pull/412',
      dayKey: today,
      mergedOn: today,
      dedupeKey: 'pr:rocketchat#412',
    });
    expect(contribution.status).toBe(201);
    expect(contribution.body.organisationName).toBe('Rocket.Chat');
    expect(contribution.body.programmeName).toBe('Google Summer of Code');

    await auth(request(app).patch('/api/v1/opensource/organisations/' + org.body._id)).send({
      name: 'Rocket Chat',
    });

    const fetched = await auth(
      request(app).get('/api/v1/opensource/contributions/' + contribution.body._id)
    );
    expect(fetched.body.organisationName).toBe('Rocket.Chat');
  });

  it('refuses a duplicate contribution by dedupe key', async () => {
    const { auth, programmeId } = await withProgramme();
    const org = await auth(request(app).post('/api/v1/opensource/organisations')).send({
      programmeId,
      name: 'Kiwix',
    });
    const payload = {
      organisationId: org.body._id,
      kind: 'pr-opened',
      title: 'Add a test',
      dayKey: today,
      dedupeKey: 'pr:kiwix#7',
    };
    await auth(request(app).post('/api/v1/opensource/contributions')).send(payload);
    const duplicate = await auth(request(app).post('/api/v1/opensource/contributions')).send(payload);

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('DUPLICATE');
  });

  it('summarises contributions by kind, programme and organisation', async () => {
    const { auth, programmeId } = await withProgramme();
    const org = await auth(request(app).post('/api/v1/opensource/organisations')).send({
      programmeId,
      name: 'Kiwix',
    });
    await auth(request(app).post('/api/v1/opensource/contributions')).send({
      organisationId: org.body._id,
      kind: 'pr-merged',
      title: 'One',
      dayKey: yesterday,
    });
    await auth(request(app).post('/api/v1/opensource/contributions')).send({
      organisationId: org.body._id,
      kind: 'pr-opened',
      title: 'Two',
      dayKey: today,
    });
    await auth(request(app).post('/api/v1/opensource/contributions')).send({
      organisationId: org.body._id,
      kind: 'pr-merged',
      title: 'Three',
      dayKey: today,
    });

    const stats = await auth(
      request(app).get('/api/v1/opensource/stats?from=' + yesterday + '&to=' + today)
    );
    expect(stats.body.totals).toEqual({ total: 3, merged: 2, opened: 1 });
    expect(stats.body.byProgramme[0]).toEqual({ programme: 'Google Summer of Code', count: 3 });
    expect(stats.body.byOrganisation[0]).toMatchObject({ organisation: 'Kiwix', count: 3, merged: 2 });
    expect(stats.body.mergedPerDay).toEqual([
      { dayKey: yesterday, count: 1 },
      { dayKey: today, count: 1 },
    ]);
  });

  it('refuses to delete a programme that still has organisations', async () => {
    const { auth, programmeId } = await withProgramme();
    await auth(request(app).post('/api/v1/opensource/organisations')).send({
      programmeId,
      name: 'Kiwix',
    });

    const refused = await auth(request(app).delete('/api/v1/opensource/programmes/' + programmeId));
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('HAS_CHILDREN');
    expect(refused.body.error.details.organisations).toBe(1);
  });

  it('refuses to delete an organisation that still has contributions', async () => {
    const { auth, programmeId } = await withProgramme();
    const org = await auth(request(app).post('/api/v1/opensource/organisations')).send({
      programmeId,
      name: 'Kiwix',
    });
    await auth(request(app).post('/api/v1/opensource/contributions')).send({
      organisationId: org.body._id,
      kind: 'issue-explored',
      title: 'Read the issue',
      dayKey: today,
    });

    const refused = await auth(
      request(app).delete('/api/v1/opensource/organisations/' + org.body._id)
    );
    expect(refused.status).toBe(409);
    expect(refused.body.error.details.contributions).toBe(1);
  });

  it('rejects an unknown organisation and an unknown kind', async () => {
    const { auth } = await withProgramme();
    const unknownOrg = await auth(request(app).post('/api/v1/opensource/contributions')).send({
      organisationId: '65f000000000000000000000',
      kind: 'pr-opened',
      title: 'Nope',
      dayKey: today,
    });
    expect(unknownOrg.status).toBe(404);

    const badKind = await auth(request(app).post('/api/v1/opensource/contributions')).send({
      organisationId: '65f000000000000000000000',
      kind: 'made-a-podcast',
      title: 'Nope',
      dayKey: today,
    });
    expect(badKind.status).toBe(400);
  });

  it('requires a token', async () => {
    const response = await request(app).get('/api/v1/opensource/programmes');
    expect(response.status).toBe(401);
  });
});
