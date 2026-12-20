'use strict';

const mongoose = require('mongoose');
const { app, request, registerAccount } = require('./helpers/api');
const dateKey = require('../src/utils/dateKey');

const TZ = 'Asia/Kolkata';
const today = dateKey.todayKey(TZ);
const thirtyDaysAgo = dateKey.addDays(today, -29);

async function withAuth() {
  const { accessToken } = await registerAccount();
  const auth = (req) => req.set('Authorization', 'Bearer ' + accessToken);
  return { accessToken, auth };
}

// These three checks exist because the app ran with a Mongoose global the suite never
// applied: `sanitizeFilter` turned every `{ $gte: ... }` range into `{ $eq: {...} }`, so
// every authenticated request failed with a CastError in the real process while 127 tests
// passed. Booting the server by hand found it; these tests keep it found.
describe('runtime wiring', () => {
  it('runs with the same Mongoose globals the server boots with', () => {
    expect(mongoose.get('strictQuery')).toBe(true);
    expect(mongoose.get('sanitizeFilter')).toBe(false);
  });

  it('serves an authenticated request, which exercises a date-operator filter', async () => {
    const { accessToken } = await withAuth();
    const response = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer ' + accessToken);

    expect(response.status).toBe(200);
    expect(response.body.email).toBe('yash@example.com');
  });

  it('does not count days before a habit existed as missed', async () => {
    const { auth } = await withAuth();
    await auth(request(app).post('/api/v1/habits')).send({ name: 'Gym' });

    const stats = await auth(
      request(app).get('/api/v1/habits/stats?from=' + thirtyDaysAgo + '&to=' + today)
    );

    expect(stats.status).toBe(200);
    expect(stats.body.habits[0].scheduled).toBe(1);
    expect(stats.body.habits[0].missed).toBe(0);
  });
});
