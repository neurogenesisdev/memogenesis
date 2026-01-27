/**
 * Smoke test script for the flashcard backend auth endpoints.
 *
 * Run: npx tsx scripts/smoke-test.ts
 * With custom URL: BASE_URL=https://my-worker.dev npx tsx scripts/smoke-test.ts
 *
 * EMAIL VERIFICATION NOTE:
 * If Supabase has email confirmations enabled (the default), the signup
 * endpoint returns 201 with a "Verification email sent" message but no
 * session tokens. Login will then fail with 401 "Email not verified".
 * This means the login, refresh, and /auth/me tests will fail unless:
 *   1. You disable "Confirm email" in Supabase Auth settings, OR
 *   2. You manually confirm the test user's email before running login tests.
 * Tests that fail due to unverified email are marked as SKIP rather than FAIL.
 */

const BASE_URL = process.env['BASE_URL'] ?? 'http://localhost:8787';

const TEST_EMAIL = `luiswilkerfernandes+smoke-${Date.now()}@gmail.com`;
const TEST_PASSWORD = 'SmokeTest1234!';

interface TestResult {
  name: string;
  status: 'PASS' | 'FAIL' | 'SKIP';
  detail: string;
  duration: number;
}

const results: TestResult[] = [];

let accessToken: string | null = null;
let refreshToken: string | null = null;
let emailVerificationRequired = false;

async function run(
  name: string,
  fn: () => Promise<{ status: 'PASS' | 'FAIL' | 'SKIP'; detail: string }>
): Promise<void> {
  const start = performance.now();
  try {
    const { status, detail } = await fn();
    results.push({ name, status, detail, duration: performance.now() - start });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ name, status: 'FAIL', detail: msg, duration: performance.now() - start });
  }
}

function hasRequestId(body: Record<string, unknown>): boolean {
  return typeof body['request_id'] === 'string' && body['request_id'].length > 0;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

await run('GET /health', async () => {
  const res = await fetch(`${BASE_URL}/health`);
  const body = (await res.json()) as Record<string, unknown>;

  if (res.status !== 200) return { status: 'FAIL', detail: `Expected 200, got ${res.status}` };
  if (!hasRequestId(body)) return { status: 'FAIL', detail: 'Missing request_id' };
  if (body['status'] !== 'healthy') return { status: 'FAIL', detail: `status = ${body['status']}` };

  return { status: 'PASS', detail: 'healthy' };
});

await run('GET /health/ready', async () => {
  const res = await fetch(`${BASE_URL}/health/ready`);
  const body = (await res.json()) as Record<string, unknown>;

  if (!hasRequestId(body)) return { status: 'FAIL', detail: 'Missing request_id' };
  // 200 = ready, 503 = degraded — both are valid server responses
  if (res.status === 200 && body['status'] === 'ready') {
    return { status: 'PASS', detail: 'ready' };
  }
  if (res.status === 503) {
    return { status: 'FAIL', detail: `Degraded: ${JSON.stringify(body['checks'])}` };
  }
  return { status: 'FAIL', detail: `Unexpected: ${res.status} ${JSON.stringify(body)}` };
});

await run('POST /auth/signup — valid', async () => {
  const res = await fetch(`${BASE_URL}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
  });
  const body = (await res.json()) as Record<string, unknown>;

  if (!hasRequestId(body)) return { status: 'FAIL', detail: 'Missing request_id' };
  if (res.status !== 201) return { status: 'FAIL', detail: `Expected 201, got ${res.status}: ${JSON.stringify(body)}` };

  // If session tokens returned, email verification is disabled
  if (body['access_token'] && body['refresh_token']) {
    accessToken = body['access_token'] as string;
    refreshToken = body['refresh_token'] as string;
    return { status: 'PASS', detail: 'Signed up with session (email confirmation disabled)' };
  }

  // Otherwise email verification is required
  if (body['message'] && String(body['message']).includes('Verification email')) {
    emailVerificationRequired = true;
    return { status: 'PASS', detail: 'Signed up — email verification required (see note at top of script)' };
  }

  return { status: 'FAIL', detail: `Unexpected response: ${JSON.stringify(body)}` };
});

await run('POST /auth/signup — validation error', async () => {
  const res = await fetch(`${BASE_URL}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'not-an-email', password: 'short' }),
  });
  const body = (await res.json()) as Record<string, unknown>;

  if (res.status !== 400) return { status: 'FAIL', detail: `Expected 400, got ${res.status}` };
  if (body['code'] !== 'VALIDATION_ERROR') return { status: 'FAIL', detail: `Expected VALIDATION_ERROR, got ${body['code']}` };
  if (!hasRequestId(body)) return { status: 'FAIL', detail: 'Missing request_id' };

  return { status: 'PASS', detail: 'Rejected invalid input' };
});

await run('POST /auth/signup — duplicate email', async () => {
  const res = await fetch(`${BASE_URL}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
  });
  const body = (await res.json()) as Record<string, unknown>;

  if (!hasRequestId(body)) return { status: 'FAIL', detail: 'Missing request_id' };
  if (res.status !== 409) return { status: 'FAIL', detail: `Expected 409, got ${res.status}: ${JSON.stringify(body)}` };
  if (body['code'] !== 'CONFLICT') return { status: 'FAIL', detail: `Expected CONFLICT, got ${body['code']}` };

  return { status: 'PASS', detail: 'Duplicate correctly rejected (409 CONFLICT)' };
});

await run('POST /auth/login — valid credentials', async () => {
  if (emailVerificationRequired && !accessToken) {
    return {
      status: 'SKIP',
      detail: 'Email verification required — cannot login without confirming email first',
    };
  }

  const res = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
  });
  const body = (await res.json()) as Record<string, unknown>;

  if (!hasRequestId(body)) return { status: 'FAIL', detail: 'Missing request_id' };

  if (res.status === 401 && body['error'] === 'Email not verified. Please check your inbox.') {
    emailVerificationRequired = true;
    return { status: 'SKIP', detail: 'Email not verified — expected when confirmations enabled' };
  }

  if (res.status !== 200) return { status: 'FAIL', detail: `Expected 200, got ${res.status}: ${JSON.stringify(body)}` };

  if (!body['access_token'] || !body['refresh_token']) {
    return { status: 'FAIL', detail: 'Missing tokens in response' };
  }

  accessToken = body['access_token'] as string;
  refreshToken = body['refresh_token'] as string;
  return { status: 'PASS', detail: 'Logged in with tokens' };
});

await run('POST /auth/login — validation error', async () => {
  const res = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: '', password: '' }),
  });
  const body = (await res.json()) as Record<string, unknown>;

  if (res.status !== 400) return { status: 'FAIL', detail: `Expected 400, got ${res.status}` };
  if (body['code'] !== 'VALIDATION_ERROR') return { status: 'FAIL', detail: `Expected VALIDATION_ERROR, got ${body['code']}` };

  return { status: 'PASS', detail: 'Rejected empty credentials' };
});

await run('POST /auth/login — wrong password', async () => {
  const res = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: TEST_EMAIL, password: 'WrongPassword999!' }),
  });
  const body = (await res.json()) as Record<string, unknown>;

  if (!hasRequestId(body)) return { status: 'FAIL', detail: 'Missing request_id' };

  // Both 401 responses are acceptable (wrong password or unverified email)
  if (res.status === 401) {
    return { status: 'PASS', detail: `Rejected: ${body['error']}` };
  }

  return { status: 'FAIL', detail: `Expected 401, got ${res.status}` };
});

await run('POST /auth/refresh — valid token', async () => {
  if (!refreshToken) {
    return {
      status: 'SKIP',
      detail: 'No refresh token available (login was skipped or failed)',
    };
  }

  const res = await fetch(`${BASE_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  const body = (await res.json()) as Record<string, unknown>;

  if (!hasRequestId(body)) return { status: 'FAIL', detail: 'Missing request_id' };
  if (res.status !== 200) return { status: 'FAIL', detail: `Expected 200, got ${res.status}: ${JSON.stringify(body)}` };

  if (!body['access_token'] || !body['refresh_token']) {
    return { status: 'FAIL', detail: 'Missing tokens in response' };
  }

  // Update tokens for subsequent tests
  accessToken = body['access_token'] as string;
  refreshToken = body['refresh_token'] as string;
  return { status: 'PASS', detail: 'Tokens refreshed' };
});

await run('POST /auth/refresh — invalid token', async () => {
  const res = await fetch(`${BASE_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: 'invalid-token-value' }),
  });
  const body = (await res.json()) as Record<string, unknown>;

  if (!hasRequestId(body)) return { status: 'FAIL', detail: 'Missing request_id' };
  if (res.status !== 401) return { status: 'FAIL', detail: `Expected 401, got ${res.status}` };
  if (body['code'] !== 'UNAUTHORIZED') return { status: 'FAIL', detail: `Expected UNAUTHORIZED, got ${body['code']}` };

  return { status: 'PASS', detail: 'Invalid token rejected' };
});

await run('POST /auth/refresh — validation error', async () => {
  const res = await fetch(`${BASE_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  const body = (await res.json()) as Record<string, unknown>;

  if (res.status !== 400) return { status: 'FAIL', detail: `Expected 400, got ${res.status}` };
  if (body['code'] !== 'VALIDATION_ERROR') return { status: 'FAIL', detail: `Expected VALIDATION_ERROR, got ${body['code']}` };

  return { status: 'PASS', detail: 'Missing refresh_token rejected' };
});

await run('GET /auth/me — authenticated', async () => {
  if (!accessToken) {
    return {
      status: 'SKIP',
      detail: 'No access token available (login was skipped or failed)',
    };
  }

  const res = await fetch(`${BASE_URL}/auth/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const body = (await res.json()) as Record<string, unknown>;

  if (!hasRequestId(body)) return { status: 'FAIL', detail: 'Missing request_id' };
  if (res.status !== 200) return { status: 'FAIL', detail: `Expected 200, got ${res.status}: ${JSON.stringify(body)}` };

  const user = body['user'] as Record<string, unknown> | undefined;
  if (!user || !user['id'] || !user['email']) {
    return { status: 'FAIL', detail: 'Missing user fields in response' };
  }

  return { status: 'PASS', detail: `user.email = ${user['email']}` };
});

await run('GET /auth/me — no token', async () => {
  const res = await fetch(`${BASE_URL}/auth/me`);
  const body = (await res.json()) as Record<string, unknown>;

  if (!hasRequestId(body)) return { status: 'FAIL', detail: 'Missing request_id' };
  if (res.status !== 401) return { status: 'FAIL', detail: `Expected 401, got ${res.status}` };
  if (body['code'] !== 'UNAUTHORIZED') return { status: 'FAIL', detail: `Expected UNAUTHORIZED, got ${body['code']}` };

  return { status: 'PASS', detail: 'Unauthenticated access rejected' };
});

await run('GET /auth/me — invalid token', async () => {
  const res = await fetch(`${BASE_URL}/auth/me`, {
    headers: { Authorization: 'Bearer invalid.jwt.token' },
  });
  const body = (await res.json()) as Record<string, unknown>;

  if (!hasRequestId(body)) return { status: 'FAIL', detail: 'Missing request_id' };
  if (res.status !== 401) return { status: 'FAIL', detail: `Expected 401, got ${res.status}` };

  return { status: 'PASS', detail: 'Invalid token rejected' };
});

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

console.log('\n' + '='.repeat(70));
console.log(`  SMOKE TEST RESULTS — ${BASE_URL}`);
console.log(`  Test email: ${TEST_EMAIL}`);
console.log('='.repeat(70) + '\n');

const maxName = Math.max(...results.map((r) => r.name.length));

for (const r of results) {
  const tag =
    r.status === 'PASS' ? '\x1b[32mPASS\x1b[0m' :
    r.status === 'SKIP' ? '\x1b[33mSKIP\x1b[0m' :
    '\x1b[31mFAIL\x1b[0m';
  const ms = r.duration.toFixed(0).padStart(5);
  console.log(`  ${tag}  ${r.name.padEnd(maxName)}  ${ms}ms  ${r.detail}`);
}

const passed = results.filter((r) => r.status === 'PASS').length;
const failed = results.filter((r) => r.status === 'FAIL').length;
const skipped = results.filter((r) => r.status === 'SKIP').length;

console.log('\n' + '-'.repeat(70));
console.log(`  Total: ${results.length}  |  Passed: ${passed}  |  Failed: ${failed}  |  Skipped: ${skipped}`);

if (emailVerificationRequired) {
  console.log('\n  NOTE: Some tests were skipped because Supabase email verification');
  console.log('  is enabled. To run the full suite, either:');
  console.log('    1. Disable "Confirm email" in Supabase Dashboard > Auth > Settings');
  console.log('    2. Manually confirm the test user email in the Supabase dashboard');
}

console.log('\n' + '='.repeat(70) + '\n');

process.exit(failed > 0 ? 1 : 0);
