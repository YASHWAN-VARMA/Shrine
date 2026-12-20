'use strict';

const readline = require('readline');
const env = require('../config/env');
const logger = require('../config/logger');
const { connect, disconnect } = require('../config/db');
const userRepository = require('../repositories/user.repository');
const tokens = require('../utils/tokens');

// The account is created here, on the server, because registration closes after the
// first one. Flags for scripting, prompts for a person at a terminal.
function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      args[key] = next;
      i += 1;
    } else {
      args[key] = true;
    }
  }
  return args;
}

function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    if (hidden) {
      rl._writeToOutput = function writeToOutput(string) {
        if (string.includes('\n')) rl.output.write('\n');
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  const email = args.email || (await ask('Email: '));
  const displayName = args['display-name'] || (await ask('Display name: '));
  const password = args.password || (await ask('Password (12+ characters): ', { hidden: true }));

  if (!email || !displayName || !password) {
    console.error('Email, display name and password are all required.');
    process.exit(1);
  }
  if (password.length < 12) {
    console.error('Password must be at least 12 characters.');
    process.exit(1);
  }

  await connect();

  const existing = await userRepository.findByEmailWithPassword(email);
  if (existing) {
    console.error('An account with that email already exists. This instance holds one account.');
    await disconnect();
    process.exit(1);
  }
  const count = await userRepository.countAll();
  if (count > 0) {
    console.error('This instance already has its account. Delete it first if you really mean to replace it.');
    await disconnect();
    process.exit(1);
  }

  const passwordHash = await tokens.hashPassword(password);
  const user = await userRepository.createUser({
    email,
    passwordHash,
    displayName,
    timezone: env.isProduction ? 'Asia/Kolkata' : 'Asia/Kolkata',
    passwordChangedAt: new Date(),
  });

  logger.info({ userId: String(user._id), email: user.email }, 'account created');
  console.log('Account created for ' + user.email);
  await disconnect();
}

main().catch(async (error) => {
  console.error(error.message);
  await disconnect().catch(() => {});
  process.exit(1);
});
