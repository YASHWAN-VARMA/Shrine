'use strict';

const { app, request, registerAccount, cookieValue } = require('./helpers/api');

describe('health', () => {
  it('reports liveness without touching the database', async () => {
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
  });
});

describe('registration', () => {
  it('is open while no account exists', async () => {
    const response = await request(app).get('/api/v1/auth/registration-status');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ open: true, reason: null });
  });

  it('creates the one account and returns a token, never the password hash', async () => {
    const { response } = await registerAccount();
    expect(response.status).toBe(201);
    expect(response.body.user.email).toBe('yash@example.com');
    expect(response.body.user.passwordHash).toBeUndefined();
    expect(typeof response.body.accessToken).toBe('string');
    expect(cookieValue(response, 'shrine_rt')).toBeTruthy();
  });

  it('closes permanently once the account exists, and says so', async () => {
    await registerAccount();
    const second = await registerAccount({ email: 'someone@example.com' });

    expect(second.response.status).toBe(403);
    expect(second.response.body.error.code).toBe('REGISTRATION_CLOSED');

    const status = await request(app).get('/api/v1/auth/registration-status');
    expect(status.body).toEqual({ open: false, reason: 'single-account-instance' });
  });

  it('rejects a short password with field-level detail', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'yash@example.com', password: 'short', displayName: 'Yash' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details[0].path).toBe('password');
  });

  it('rejects unknown fields instead of silently dropping them', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: 'yash@example.com',
        password: 'correct-horse-battery',
        displayName: 'Yash',
        isAdmin: true,
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('login', () => {
  it('accepts the right password and refuses the wrong one', async () => {
    await registerAccount();

    const good = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'yash@example.com', password: 'correct-horse-battery' });
    expect(good.status).toBe(200);
    expect(typeof good.body.accessToken).toBe('string');

    const bad = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'yash@example.com', password: 'not-the-password' });
    expect(bad.status).toBe(401);
    expect(bad.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('answers the same way for an unknown email', async () => {
    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@example.com', password: 'correct-horse-battery' });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(response.body.error.message).toBe('Email or password is incorrect.');
  });

  it('locks the account after five consecutive failures', async () => {
    await registerAccount();

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'yash@example.com', password: 'wrong-password' });
    }

    const locked = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'yash@example.com', password: 'correct-horse-battery' });

    expect(locked.status).toBe(429);
    expect(locked.body.error.code).toBe('ACCOUNT_LOCKED');
  });
});

describe('protected routes', () => {
  it('refuses a request without a token', async () => {
    const response = await request(app).get('/api/v1/auth/me');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('refuses a malformed token', async () => {
    const response = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer not-a-real-token');
    expect(response.status).toBe(401);
  });

  it('returns the account for a valid token', async () => {
    const { accessToken } = await registerAccount();
    const response = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer ' + accessToken);

    expect(response.status).toBe(200);
    expect(response.body.email).toBe('yash@example.com');
    expect(response.body.passwordHash).toBeUndefined();
  });

  it('updates only whitelisted profile fields', async () => {
    const { accessToken } = await registerAccount();
    const response = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', 'Bearer ' + accessToken)
      .send({ displayName: 'Yashwan', timezone: 'Asia/Kolkata', email: 'other@example.com' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('refresh tokens', () => {
  it('rotates on use and returns a new access token', async () => {
    const { refreshCookie } = await registerAccount();

    const refreshed = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', 'shrine_rt=' + refreshCookie);

    expect(refreshed.status).toBe(200);
    expect(typeof refreshed.body.accessToken).toBe('string');
    const rotated = cookieValue(refreshed, 'shrine_rt');
    expect(rotated).toBeTruthy();
    expect(rotated).not.toBe(refreshCookie);
  });

  it('revokes the family when a rotated token is replayed', async () => {
    const { refreshCookie } = await registerAccount();

    const first = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', 'shrine_rt=' + refreshCookie);
    const rotated = cookieValue(first, 'shrine_rt');

    const replay = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', 'shrine_rt=' + refreshCookie);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('TOKEN_REUSED');

    // The replay revoked the whole family, so the good token is dead too.
    const afterReplay = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', 'shrine_rt=' + rotated);
    expect(afterReplay.status).toBe(401);
  });

  it('refuses a refresh with no cookie at all', async () => {
    const response = await request(app).post('/api/v1/auth/refresh');
    expect(response.status).toBe(401);
  });
});

describe('logout and password change', () => {
  it('logout ends the session so the refresh token stops working', async () => {
    const { accessToken, refreshCookie } = await registerAccount();

    const logout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', 'Bearer ' + accessToken)
      .set('Cookie', 'shrine_rt=' + refreshCookie);
    expect(logout.status).toBe(204);

    const afterLogout = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', 'shrine_rt=' + refreshCookie);
    expect(afterLogout.status).toBe(401);
  });

  it('a password change revokes every session and every older access token', async () => {
    const { accessToken } = await registerAccount();

    const changed = await request(app)
      .post('/api/v1/auth/password')
      .set('Authorization', 'Bearer ' + accessToken)
      .send({ currentPassword: 'correct-horse-battery', newPassword: 'a-brand-new-passphrase' });

    expect(changed.status).toBe(200);
    expect(changed.body.revokedSessions).toBeGreaterThan(0);

    const withOldToken = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer ' + accessToken);
    expect(withOldToken.status).toBe(401);

    const withNewPassword = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'yash@example.com', password: 'a-brand-new-passphrase' });
    expect(withNewPassword.status).toBe(200);
  });

  it('refuses a password change with the wrong current password', async () => {
    const { accessToken } = await registerAccount();
    const response = await request(app)
      .post('/api/v1/auth/password')
      .set('Authorization', 'Bearer ' + accessToken)
      .send({ currentPassword: 'wrong-password-here', newPassword: 'a-brand-new-passphrase' });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
  });
});

describe('unknown routes', () => {
  it('answers 404 in the standard error shape', async () => {
    const response = await request(app).get('/api/v1/nope');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
    expect(response.body.error.requestId).toBeTruthy();
  });
});
