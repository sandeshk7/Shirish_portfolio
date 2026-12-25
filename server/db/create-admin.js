'use strict';

const readline = require('readline');
const bcrypt = require('bcrypt');
const store = require('./store');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 10;

function createPrompt() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: Boolean(process.stdin.isTTY)
  });

  const buffered = [];
  const waiters = [];
  let masking = false;

  rl.on('line', (line) => {
    if (waiters.length) waiters.shift()(line);
    else buffered.push(line);
  });
  rl.on('close', () => {
    while (waiters.length) waiters.shift()(null);
  });

  const originalWrite = rl._writeToOutput.bind(rl);
  rl._writeToOutput = function write(string) {
    if (!masking || !process.stdin.isTTY) {
      originalWrite(string);
      return;
    }
    if (string === '\r\n' || string === '\n' || string === '\r') {
      rl.output.write('\n');
    } else if (string === '\b \b') {
      rl.output.write('\b \b');
    } else {
      rl.output.write('*');
    }
  };

  function ask(prompt, hidden = false) {
    rl.output.write(prompt);
    const answer = buffered.length
      ? Promise.resolve(buffered.shift())
      : new Promise((resolve) => waiters.push(resolve));
    if (hidden) {
      masking = true;
      answer.finally(() => {
        masking = false;
      });
    }
    return answer;
  }

  return { ask, close: () => rl.close() };
}

async function run() {
  const prompt = createPrompt();

  try {
    const email = (await prompt.ask('Admin email: ')).trim().toLowerCase();
    if (!EMAIL_RE.test(email)) {
      throw new Error('Please enter a valid email address.');
    }

    const password = await prompt.ask('Password: ', true);
    if (!password || password.length < MIN_PASSWORD_LENGTH) {
      throw new Error(
        `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`
      );
    }

    const confirm = await prompt.ask('Confirm password: ', true);
    if (password !== confirm) {
      throw new Error('Passwords do not match.');
    }

    const rounds = Number(process.env.BCRYPT_ROUNDS) || 10;
    const passwordHash = await bcrypt.hash(password, rounds);

    const admins = store.admins;
    const existing = (await admins.getAll()).find(
      (admin) => admin.email === email
    );

    if (existing) {
      await admins.update(existing.id, { password_hash: passwordHash });
      console.log(`Admin "${email}" updated.`);
    } else {
      await admins.insert({ email, password_hash: passwordHash });
      console.log(`Admin "${email}" created.`);
    }
  } finally {
    prompt.close();
  }
}

run().catch((err) => {
  console.error('create-admin failed:', err.message);
  process.exit(1);
});
