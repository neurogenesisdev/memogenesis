import { describe, it, expect, vi, beforeEach } from 'vitest';
import app from '../../src/index';

// --- Mock setup ---

const { mockSignUp, mockSignInWithPassword, mockRefreshSession, mockValidateToken } =
  vi.hoisted(() => ({
    mockSignUp: vi.fn(),
    mockSignInWithPassword: vi.fn(),
    mockRefreshSession: vi.fn(),
    mockValidateToken: vi.fn(),
  }));

vi.mock('../../src/lib/supabase', () => ({
  createSupabaseClient: vi.fn(() => ({
    auth: {
      signUp: mockSignUp,
      signInWithPassword: mockSignInWithPassword,
      refreshSession: mockRefreshSession,
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        limit: vi.fn(() => Promise.resolve({ error: null })),
      })),
    })),
  })),
  createSupabaseAdminClient: vi.fn(() => ({})),
  validateSupabaseToken: mockValidateToken,
}));

// --- Types ---

interface TestResponse {
  request_id: string;
  error?: string;
  code?: string;
  message?: string;
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  user?: { id: string; email: string };
  details?: { issues: unknown[] };
}

// --- Helpers ---

async function postJson(path: string, body: unknown): Promise<{ status: number; json: TestResponse }> {
  const bodyStr = JSON.stringify(body);
  const res = await app.request(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': String(bodyStr.length),
    },
    body: bodyStr,
  });
  const json = (await res.json()) as TestResponse;
  return { status: res.status, json };
}

async function getWithAuth(path: string, token?: string): Promise<{ status: number; json: TestResponse }> {
  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await app.request(path, { method: 'GET', headers });
  const json = (await res.json()) as TestResponse;
  return { status: res.status, json };
}

// --- Fixtures ---

const TEST_USER = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  email: 'test@example.com',
};

const TEST_SESSION = {
  access_token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.test-access',
  refresh_token: 'test-refresh-token-abc123',
  expires_in: 3600,
};

// --- Tests ---

beforeEach(() => {
  vi.clearAllMocks();
});

describe('POST /auth/signup', () => {
  it('rejects missing email', async () => {
    const { status, json } = await postJson('/auth/signup', { password: 'securepass123' });
    expect(status).toBe(400);
    expect(json.code).toBe('VALIDATION_ERROR');
    expect(json.request_id).toBeDefined();
  });

  it('rejects invalid email format', async () => {
    const { status, json } = await postJson('/auth/signup', {
      email: 'not-an-email',
      password: 'securepass123',
    });
    expect(status).toBe(400);
    expect(json.code).toBe('VALIDATION_ERROR');
  });

  it('rejects short password', async () => {
    const { status, json } = await postJson('/auth/signup', {
      email: 'test@example.com',
      password: 'short',
    });
    expect(status).toBe(400);
    expect(json.code).toBe('VALIDATION_ERROR');
  });

  it('detects duplicate email via empty identities', async () => {
    mockSignUp.mockResolvedValue({
      data: {
        user: { id: TEST_USER.id, email: TEST_USER.email, identities: [] },
        session: null,
      },
      error: null,
    });

    const { status, json } = await postJson('/auth/signup', {
      email: 'test@example.com',
      password: 'securepass123',
    });
    expect(status).toBe(409);
    expect(json.error).toBe('Email already registered');
    expect(json.code).toBe('CONFLICT');
    expect(json.request_id).toBeDefined();
  });

  it('detects duplicate email via Supabase error message', async () => {
    mockSignUp.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'User already registered', status: 400 },
    });

    const { status, json } = await postJson('/auth/signup', {
      email: 'test@example.com',
      password: 'securepass123',
    });
    expect(status).toBe(409);
    expect(json.error).toBe('Email already registered');
    expect(json.code).toBe('CONFLICT');
    expect(json.request_id).toBeDefined();
  });

  it('returns 201 with verification message when email confirmation is enabled', async () => {
    mockSignUp.mockResolvedValue({
      data: {
        user: {
          id: TEST_USER.id,
          email: TEST_USER.email,
          identities: [{ id: '1' }],
        },
        session: null,
      },
      error: null,
    });

    const { status, json } = await postJson('/auth/signup', {
      email: 'test@example.com',
      password: 'securepass123',
    });
    expect(status).toBe(201);
    expect(json.message).toContain('Verification email sent');
    expect(json.user?.id).toBe(TEST_USER.id);
    expect(json.user?.email).toBe(TEST_USER.email);
    expect(json.request_id).toBeDefined();
  });

  it('returns 201 with tokens when email confirmation is disabled', async () => {
    mockSignUp.mockResolvedValue({
      data: {
        user: {
          id: TEST_USER.id,
          email: TEST_USER.email,
          identities: [{ id: '1' }],
        },
        session: TEST_SESSION,
      },
      error: null,
    });

    const { status, json } = await postJson('/auth/signup', {
      email: 'test@example.com',
      password: 'securepass123',
    });
    expect(status).toBe(201);
    expect(json.access_token).toBe(TEST_SESSION.access_token);
    expect(json.refresh_token).toBe(TEST_SESSION.refresh_token);
    expect(json.expires_in).toBe(TEST_SESSION.expires_in);
    expect(json.user?.id).toBe(TEST_USER.id);
    expect(json.request_id).toBeDefined();
  });
});

describe('POST /auth/login', () => {
  it('rejects missing fields', async () => {
    const { status, json } = await postJson('/auth/login', {});
    expect(status).toBe(400);
    expect(json.code).toBe('VALIDATION_ERROR');
    expect(json.request_id).toBeDefined();
  });

  it('returns 200 with tokens on valid credentials', async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: {
        user: { id: TEST_USER.id, email: TEST_USER.email },
        session: TEST_SESSION,
      },
      error: null,
    });

    const { status, json } = await postJson('/auth/login', {
      email: 'test@example.com',
      password: 'securepass123',
    });
    expect(status).toBe(200);
    expect(json.access_token).toBe(TEST_SESSION.access_token);
    expect(json.refresh_token).toBe(TEST_SESSION.refresh_token);
    expect(json.expires_in).toBe(TEST_SESSION.expires_in);
    expect(json.user?.id).toBe(TEST_USER.id);
    expect(json.user?.email).toBe(TEST_USER.email);
    expect(json.request_id).toBeDefined();
  });

  it('returns 401 on wrong credentials', async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'Invalid login credentials' },
    });

    const { status, json } = await postJson('/auth/login', {
      email: 'test@example.com',
      password: 'wrongpassword',
    });
    expect(status).toBe(401);
    expect(json.error).toBe('Invalid email or password');
    expect(json.code).toBe('UNAUTHORIZED');
    expect(json.request_id).toBeDefined();
  });

  it('returns 401 with verification message for unconfirmed email', async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'Email not confirmed' },
    });

    const { status, json } = await postJson('/auth/login', {
      email: 'test@example.com',
      password: 'securepass123',
    });
    expect(status).toBe(401);
    expect(json.error).toContain('Email not verified');
    expect(json.code).toBe('UNAUTHORIZED');
  });

  it('response has correct shape', async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: {
        user: { id: TEST_USER.id, email: TEST_USER.email },
        session: TEST_SESSION,
      },
      error: null,
    });

    const { json } = await postJson('/auth/login', {
      email: 'test@example.com',
      password: 'securepass123',
    });
    expect(json).toHaveProperty('request_id');
    expect(json).toHaveProperty('access_token');
    expect(json).toHaveProperty('refresh_token');
    expect(json).toHaveProperty('expires_in');
    expect(json).toHaveProperty('user');
    expect(json.user).toHaveProperty('id');
    expect(json.user).toHaveProperty('email');
  });

  it('accepts product_source field', async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: {
        user: { id: TEST_USER.id, email: TEST_USER.email },
        session: TEST_SESSION,
      },
      error: null,
    });

    const { status } = await postJson('/auth/login', {
      email: 'test@example.com',
      password: 'securepass123',
      product_source: 'anki_addon',
    });
    expect(status).toBe(200);
  });
});

describe('POST /auth/refresh', () => {
  it('rejects missing refresh_token', async () => {
    const { status, json } = await postJson('/auth/refresh', {});
    expect(status).toBe(400);
    expect(json.code).toBe('VALIDATION_ERROR');
    expect(json.request_id).toBeDefined();
  });

  it('returns 200 with new tokens on valid refresh', async () => {
    const newSession = {
      access_token: 'new-access-token',
      refresh_token: 'new-refresh-token',
      expires_in: 3600,
    };

    mockRefreshSession.mockResolvedValue({
      data: {
        user: { id: TEST_USER.id, email: TEST_USER.email },
        session: newSession,
      },
      error: null,
    });

    const { status, json } = await postJson('/auth/refresh', {
      refresh_token: 'old-refresh-token',
    });
    expect(status).toBe(200);
    expect(json.access_token).toBe(newSession.access_token);
    expect(json.refresh_token).toBe(newSession.refresh_token);
    expect(json.expires_in).toBe(newSession.expires_in);
    expect(json.request_id).toBeDefined();
  });

  it('returns 401 on invalid refresh token', async () => {
    mockRefreshSession.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'Invalid Refresh Token: Already Used' },
    });

    const { status, json } = await postJson('/auth/refresh', {
      refresh_token: 'expired-or-invalid-token',
    });
    expect(status).toBe(401);
    expect(json.error).toContain('Invalid or expired refresh token');
    expect(json.code).toBe('UNAUTHORIZED');
  });

  it('response has correct shape', async () => {
    mockRefreshSession.mockResolvedValue({
      data: {
        user: { id: TEST_USER.id, email: TEST_USER.email },
        session: TEST_SESSION,
      },
      error: null,
    });

    const { json } = await postJson('/auth/refresh', {
      refresh_token: 'valid-refresh-token',
    });
    expect(json).toHaveProperty('request_id');
    expect(json).toHaveProperty('access_token');
    expect(json).toHaveProperty('refresh_token');
    expect(json).toHaveProperty('expires_in');
    expect(json).toHaveProperty('user');
    expect(json.user).toHaveProperty('id');
    expect(json.user).toHaveProperty('email');
  });
});

describe('GET /auth/me', () => {
  it('returns 401 when no Authorization header is present', async () => {
    const { status, json } = await getWithAuth('/auth/me');
    expect(status).toBe(401);
    expect(json.code).toBe('UNAUTHORIZED');
    expect(json.error).toContain('Authorization header is required');
    expect(json.request_id).toBeDefined();
  });

  it('returns 401 for non-Bearer scheme', async () => {
    const res = await app.request('/auth/me', {
      method: 'GET',
      headers: { Authorization: 'Basic dXNlcjpwYXNz' },
    });
    expect(res.status).toBe(401);

    const json = (await res.json()) as TestResponse;
    expect(json.code).toBe('UNAUTHORIZED');
    expect(json.error).toContain('Invalid authorization format');
  });

  it('returns 401 for invalid token', async () => {
    mockValidateToken.mockResolvedValue(null);

    const { status, json } = await getWithAuth('/auth/me', 'invalid-token');
    expect(status).toBe(401);
    expect(json.code).toBe('UNAUTHORIZED');
    expect(json.error).toContain('Invalid or expired token');
  });

  it('returns 200 with user data for valid token', async () => {
    mockValidateToken.mockResolvedValue({
      id: TEST_USER.id,
      email: TEST_USER.email,
    });

    const { status, json } = await getWithAuth('/auth/me', 'valid-jwt-token');
    expect(status).toBe(200);
    expect(json.user?.id).toBe(TEST_USER.id);
    expect(json.user?.email).toBe(TEST_USER.email);
  });

  it('includes request_id in response', async () => {
    mockValidateToken.mockResolvedValue({
      id: TEST_USER.id,
      email: TEST_USER.email,
    });

    const { json } = await getWithAuth('/auth/me', 'valid-jwt-token');
    expect(json.request_id).toBeDefined();
    expect(typeof json.request_id).toBe('string');
    expect(json.request_id.length).toBeGreaterThan(0);
  });
});
