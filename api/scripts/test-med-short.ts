const BASE_URL = 'https://flashcard-backend-staging.luiswgordon.workers.dev';

async function main() {
  const signupRes = await fetch(`${BASE_URL}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: `luiswilkerfernandes+med-${Date.now()}@gmail.com`,
      password: 'TestPass1234!',
    }),
  });
  const signupBody = (await signupRes.json()) as { access_token: string };
  const token = signupBody.access_token;
  console.log('Got token');

  const res = await fetch(`${BASE_URL}/cards/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      content:
        'Lisinopril is an ACE inhibitor used for hypertension. It works by inhibiting angiotensin-converting enzyme, preventing conversion of angiotensin I to angiotensin II. Common adverse effects include dry cough and hyperkalemia.',
      content_type: 'text',
      domain: 'med',
      product_source: 'api',
      options: { max_cards: 5 },
    }),
  });

  const body = (await res.json()) as Record<string, unknown>;
  console.log('Status:', res.status);

  if (res.status === 200) {
    const cards = body['cards'] as Array<Record<string, unknown>>;
    console.log('Cards generated:', cards.length);
    console.log('Warnings:', body['warnings']);

    cards.forEach((c, i) => {
      console.log(`\nCard ${i + 1}:`);
      console.log('  Front:', c['front']);
      console.log('  Back:', c['back']);
      console.log('  Type:', c['card_type']);
      const meta = c['med_metadata'] as Record<string, unknown>;
      console.log('  Sub-domain:', meta?.['sub_domain']);
      console.log('  Subtype:', meta?.['card_subtype']);
      console.log('  Drug class:', meta?.['drug_class'] || 'N/A');
    });
  } else {
    console.log('Error:', body);
  }
}

main().catch(console.error);
