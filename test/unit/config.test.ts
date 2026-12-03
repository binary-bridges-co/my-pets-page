// The production build reads Production (issue #16): config/production.json, which the build embeds in
// the card page's script, names the app's container, the Production environment and a real API token,
// never the placeholder it held before go-live. Runs from the repository root (npm test).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const read = (name: string) => JSON.parse(readFileSync(join(process.cwd(), 'config', `${name}.json`), 'utf8'));

test('the production config reads the Production environment of the app container', () => {
  const config = read('production');
  assert.equal(config.containerId, 'iCloud.co.binarybridges.pets');
  assert.equal(config.environment, 'production');
});

test('the production config holds a CloudKit API token, not a placeholder', () => {
  const { apiToken } = read('production');
  assert.doesNotMatch(apiToken, /PLACEHOLDER/);
  // A CloudKit API token is 64 lowercase hexadecimal characters (the owner's token, my-pets-ios#655).
  assert.match(apiToken, /^[0-9a-f]{64}$/);
});
