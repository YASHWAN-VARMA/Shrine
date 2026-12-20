'use strict';

const crypto = require('crypto');
const env = require('../config/env');
const { connect, disconnect } = require('../config/db');
const userRepository = require('../repositories/user.repository');
const tokens = require('../utils/tokens');

// Boot-time account creation for the start script. It does nothing when an account
// already exists, and when it does create one it prints the credentials exactly once, so
// the person running it can sign in without a second terminal step.
//
// Output is machine-readable on purpose:
//   ACCOUNT_EXISTS <email>
//   ACCOUNT_CREATED <email> <password>
function generatedPassword() {
  // Readable, and long enough for the password rule: three groups of six characters.
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
  const pick = () =>
    Array.from({ length: 6 }, () => alphabet[crypto.randomInt(alphabet.length)]).join('');
  return pick() + '-' + pick() + '-' + pick();
}

async function main() {
  await connect();

  const count = await userRepository.countAll();
  if (count > 0) {
    const existing = await userRepository.findByEmailWithPassword(process.env.SEED_EMAIL || 'yash@example.com');
    console.log('ACCOUNT_EXISTS ' + (existing ? existing.email : 'an account already exists'));
    await disconnect();
    return;
  }

  const email = (process.env.SEED_EMAIL || 'yash@example.com').toLowerCase();
  const displayName = process.env.SEED_DISPLAY_NAME || 'Yash';
  const password = process.env.SEED_PASSWORD || generatedPassword();

  const passwordHash = await tokens.hashPassword(password);
  const user = await userRepository.createUser({
    email,
    passwordHash,
    displayName,
    timezone: 'Asia/Kolkata',
    passwordChangedAt: new Date(),
  });

  console.log('ACCOUNT_CREATED ' + user.email + ' ' + password);
  await disconnect();
}

main().catch(async (error) => {
  console.error('ACCOUNT_FAILED ' + error.message);
  await disconnect().catch(() => {});
  process.exit(1);
});
