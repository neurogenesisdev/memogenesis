const BASE_URL = 'https://flashcard-backend-staging.luiswgordon.workers.dev';
const TEST_EMAIL = `luiswilkerfernandes+lang-test-${Date.now()}@gmail.com`;

async function main() {
  console.log('Testing LANG domain...');

  const signupRes = await fetch(`${BASE_URL}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: TEST_EMAIL, password: 'TestPass1234!' }),
  });
  const signupBody = (await signupRes.json()) as Record<string, unknown>;
  const token = signupBody['access_token'] as string;
  console.log('Got token');

  const res = await fetch(`${BASE_URL}/cards/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      content:
        '食べる (たべる) - to eat\nExample: 毎朝パンを食べます。(I eat bread every morning.)\nRegister: Neutral, JLPT N5',
      content_type: 'text',
      domain: 'lang',
      product_source: 'api',
      options: { max_cards: 5 },
    }),
  });

  const body = (await res.json()) as Record<string, unknown>;
  console.log('Status:', res.status);
  console.log('Response:', JSON.stringify(body, null, 2));
}

main().catch(console.error);
