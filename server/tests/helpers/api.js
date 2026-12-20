'use strict';

const request = require('supertest');
const { createApp } = require('../../src/app');

const app = createApp();

const validAccount = {
  email: 'yash@example.com',
  password: 'correct-horse-battery',
  displayName: 'Yash',
};

// Registers the single account and returns the access token plus the refresh cookie.
async function registerAccount(overrides = {}) {
  const payload = { ...validAccount, ...overrides };
  const response = await request(app).post('/api/v1/auth/register').send(payload);
  return {
    response,
    payload,
    accessToken: response.body.accessToken,
    refreshCookie: cookieValue(response, 'shrine_rt'),
  };
}

function cookieValue(response, name) {
  const cookies = response.headers['set-cookie'] || [];
  const match = cookies.find((cookie) => cookie.startsWith(name + '='));
  if (!match) return null;
  return match.split(';')[0].slice(name.length + 1);
}

module.exports = { app, request, validAccount, registerAccount, cookieValue };
