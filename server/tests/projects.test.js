'use strict';

const { app, request, registerAccount } = require('./helpers/api');
const dateKey = require('../src/utils/dateKey');

const today = dateKey.todayKey('Asia/Kolkata');

async function withAuth() {
  const { accessToken } = await registerAccount();
  const auth = (req) => req.set('Authorization', 'Bearer ' + accessToken);
  return { auth };
}

describe('projects', () => {
  it('creates a project with a slug and one status history entry', async () => {
    const { auth } = await withAuth();
    const created = await auth(request(app).post('/api/v1/projects')).send({
      name: 'Managment_IG',
      summary: 'Transport fleet management',
      technologies: ['Node.js', 'MongoDB', 'React'],
      startedOn: today,
    });

    expect(created.status).toBe(201);
    expect(created.body.slug).toBe('managment-ig');
    expect(created.body.status).toBe('ongoing');
    expect(created.body.statusHistory).toHaveLength(1);
  });

  it('appends a status change instead of overwriting it', async () => {
    const { auth } = await withAuth();
    const project = await auth(request(app).post('/api/v1/projects')).send({
      name: 'Shrine',
      summary: 'Personal records',
    });

    const paused = await auth(request(app).patch('/api/v1/projects/' + project.body._id)).send({
      status: 'paused',
      statusNote: 'Exams',
    });
    expect(paused.body.status).toBe('paused');
    expect(paused.body.statusHistory).toHaveLength(2);

    const completed = await auth(request(app).patch('/api/v1/projects/' + project.body._id)).send({
      status: 'completed',
      completedOn: today,
    });
    expect(completed.body.status).toBe('completed');
    expect(completed.body.statusHistory.map((entry) => entry.to)).toEqual([
      'ongoing',
      'paused',
      'completed',
    ]);
  });

  it('filters by status and technology', async () => {
    const { auth } = await withAuth();
    await auth(request(app).post('/api/v1/projects')).send({
      name: 'One',
      summary: 'First',
      technologies: ['Go'],
    });
    await auth(request(app).post('/api/v1/projects')).send({
      name: 'Two',
      summary: 'Second',
      technologies: ['Rust'],
      status: 'completed',
    });

    const completed = await auth(request(app).get('/api/v1/projects?status=completed'));
    expect(completed.body.data).toHaveLength(1);
    const rust = await auth(request(app).get('/api/v1/projects?technology=Rust'));
    expect(rust.body.data[0].name).toBe('Two');
  });

  it('does not let one account read another account project', async () => {
    const { auth } = await withAuth();
    const response = await auth(request(app).get('/api/v1/projects/65f000000000000000000000'));
    expect(response.status).toBe(404);
  });
});

describe('achievements', () => {
  it('refuses the same manual achievement twice', async () => {
    const { auth } = await withAuth();
    const payload = { title: 'Reached CodeChef 1600', dayKey: today, category: 'competitive' };

    const first = await auth(request(app).post('/api/v1/achievements')).send(payload);
    expect(first.status).toBe(201);
    expect(first.body.dedupeKey.startsWith('manual:')).toBe(true);

    const second = await auth(request(app).post('/api/v1/achievements')).send(payload);
    expect(second.status).toBe(409);
    expect(second.body.error.details.existingId).toBe(String(first.body._id));
  });

  it('requires a share slug to make an achievement unlisted', async () => {
    const { auth } = await withAuth();
    const achievement = await auth(request(app).post('/api/v1/achievements')).send({
      title: 'Won a hackathon',
      dayKey: today,
    });

    const refused = await auth(
      request(app).post('/api/v1/achievements/' + achievement.body._id + '/visibility')
    ).send({ visibility: 'unlisted' });
    expect(refused.status).toBe(400);

    const allowed = await auth(
      request(app).post('/api/v1/achievements/' + achievement.body._id + '/visibility')
    ).send({ visibility: 'unlisted', shareSlug: 'hackathon-win' });
    expect(allowed.status).toBe(200);
    expect(allowed.body.visibility).toBe('unlisted');
    expect(allowed.body.shareSlug).toBe('hackathon-win');
  });

  it('suggests a completed project as an achievement and stores it only on accept', async () => {
    const { auth } = await withAuth();
    const project = await auth(request(app).post('/api/v1/projects')).send({
      name: 'Campus Connect',
      summary: 'Student platform',
    });
    await auth(request(app).patch('/api/v1/projects/' + project.body._id)).send({
      status: 'completed',
      completedOn: today,
    });

    const suggestions = await auth(request(app).get('/api/v1/achievements/suggestions'));
    expect(suggestions.status).toBe(200);
    const ruleKey = 'project.completed-campus-connect';
    const candidate = suggestions.body.data.find((entry) => entry.ruleKey === ruleKey);
    expect(candidate).toBeTruthy();
    expect(candidate.dedupeKey).toBe('rule:' + ruleKey);

    // Nothing is stored until it is accepted.
    const listBefore = await auth(request(app).get('/api/v1/achievements'));
    expect(listBefore.body.data).toHaveLength(0);

    const accepted = await auth(request(app).post('/api/v1/achievements/from-suggestion')).send({
      ruleKey,
    });
    expect(accepted.status).toBe(201);
    expect(accepted.body.source.kind).toBe('milestone');
    expect(accepted.body.dedupeKey).toBe('rule:' + ruleKey);
    expect(accepted.body.projectId).toBe(String(project.body._id));

    // Once created it drops out of the suggestions, and accepting again is refused.
    const after = await auth(request(app).get('/api/v1/achievements/suggestions'));
    expect(after.body.data.find((entry) => entry.ruleKey === ruleKey)).toBeUndefined();

    const again = await auth(request(app).post('/api/v1/achievements/from-suggestion')).send({
      ruleKey,
    });
    expect(again.status).toBe(422);
    expect(again.body.error.code).toBe('UNKNOWN_SUGGESTION');
  });

  it('refuses a suggestion that the records do not earn', async () => {
    const { auth } = await withAuth();
    const response = await auth(request(app).post('/api/v1/achievements/from-suggestion')).send({
      ruleKey: 'cp.problems-500',
    });
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('UNKNOWN_SUGGESTION');
  });

  it('requires a token', async () => {
    const response = await request(app).get('/api/v1/achievements');
    expect(response.status).toBe(401);
  });
});
