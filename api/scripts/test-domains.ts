/**
 * Test script for GENERAL and MED domain card generation.
 * Run: npx tsx scripts/test-domains.ts
 */

const BASE_URL = process.env['BASE_URL'] ?? 'http://localhost:8787';
const TEST_EMAIL = `luiswilkerfernandes+domain-test-${Date.now()}@gmail.com`;

async function main() {
  // Signup
  console.log('Signing up:', TEST_EMAIL);
  const signupRes = await fetch(`${BASE_URL}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: TEST_EMAIL, password: 'TestPass1234!' }),
  });
  const signupBody = (await signupRes.json()) as Record<string, unknown>;

  if (!signupBody['access_token']) {
    console.error('No access token returned:', signupBody);
    return;
  }

  const token = signupBody['access_token'] as string;
  console.log('Got access token\n');

  // Test GENERAL domain
  console.log('='.repeat(60));
  console.log('GENERAL DOMAIN TEST');
  console.log('='.repeat(60));

  const generalContent = `
Mitochondria are organelles found in eukaryotic cells that generate most of the cell's supply of adenosine triphosphate (ATP), used as a source of chemical energy.

The French Revolution began in 1789 with the storming of the Bastille and ended in 1799 when Napoleon Bonaparte seized power in a coup d'état.

The three branches of the United States government are the executive, legislative, and judicial branches. This separation was established by the Constitution to prevent any single branch from gaining too much power.
`;

  const generalRes = await fetch(`${BASE_URL}/cards/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      content: generalContent,
      content_type: 'text',
      domain: 'general',
      product_source: 'api',
      options: { max_cards: 10 },
    }),
  });

  const generalBody = (await generalRes.json()) as Record<string, unknown>;
  console.log('\nStatus:', generalRes.status);

  if (generalRes.status !== 200) {
    console.log('Error:', generalBody);
  } else {
    const cards = generalBody['cards'] as Array<Record<string, unknown>>;
    const rejected = generalBody['rejected'] as Array<Record<string, unknown>> | undefined;
    const unsuitable = generalBody['unsuitable_content'] as Array<Record<string, unknown>> | undefined;

    console.log('Cards generated:', cards?.length || 0);
    console.log('Rejected:', rejected?.length || 0);
    console.log('Unsuitable:', unsuitable?.length || 0);

    console.log('\n--- Generated Cards ---');
    cards?.forEach((card, i) => {
      console.log(`\nCard ${i + 1}:`);
      console.log('  Front:', card['front']);
      console.log('  Back:', card['back']);
      console.log('  Type:', card['card_type']);
      console.log('  Tags:', (card['tags'] as string[])?.join(', '));
      const metadata = card['general_metadata'] as Record<string, unknown>;
      console.log('  Category:', metadata?.['category']);
      console.log('  Confidence:', JSON.stringify(card['confidence_scores']));
    });
  }

  // Test MED domain
  console.log('\n' + '='.repeat(60));
  console.log('MED DOMAIN TEST');
  console.log('='.repeat(60));

  const medContent = `
Lisinopril is an ACE inhibitor used primarily for hypertension and heart failure. It works by inhibiting angiotensin-converting enzyme, which prevents the conversion of angiotensin I to angiotensin II. This results in vasodilation and decreased aldosterone secretion. Common adverse effects include dry cough (due to bradykinin accumulation), hyperkalemia, and angioedema.

A 22-year-old woman with type 1 diabetes presents with nausea, vomiting, and abdominal pain for 2 days. She reports polyuria and polydipsia. Vitals: BP 100/60, HR 115, RR 28 (Kussmaul breathing). Labs show glucose 450 mg/dL, pH 7.15, bicarbonate 10 mEq/L, anion gap 24. Urinalysis positive for ketones. Diagnosis: Diabetic ketoacidosis (DKA).

Cherry-red spot on macula is classically associated with Tay-Sachs disease, a lysosomal storage disorder caused by hexosaminidase A deficiency.
`;

  const medRes = await fetch(`${BASE_URL}/cards/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      content: medContent,
      content_type: 'text',
      domain: 'med',
      product_source: 'api',
      options: { max_cards: 15 },
    }),
  });

  const medBody = (await medRes.json()) as Record<string, unknown>;
  console.log('\nStatus:', medRes.status);

  if (medRes.status !== 200) {
    console.log('Error:', medBody);
  } else {
    const cards = medBody['cards'] as Array<Record<string, unknown>>;
    const rejected = medBody['rejected'] as Array<Record<string, unknown>> | undefined;
    const unsuitable = medBody['unsuitable_content'] as Array<Record<string, unknown>> | undefined;
    const warnings = medBody['warnings'] as string[] | undefined;

    console.log('Cards generated:', cards?.length || 0);
    console.log('Rejected:', rejected?.length || 0);
    console.log('Unsuitable:', unsuitable?.length || 0);
    console.log('Warnings:', warnings?.length || 0);

    console.log('\n--- Generated Cards ---');
    cards?.forEach((card, i) => {
      console.log(`\nCard ${i + 1}:`);
      console.log('  Front:', card['front']);
      console.log('  Back:', card['back']);
      console.log('  Type:', card['card_type']);
      console.log('  Tags:', (card['tags'] as string[])?.join(', '));
      const metadata = card['med_metadata'] as Record<string, unknown>;
      console.log('  Sub-domain:', metadata?.['sub_domain']);
      console.log('  Card subtype:', metadata?.['card_subtype']);
      console.log('  Drug class:', metadata?.['drug_class'] || 'N/A');
      console.log('  Confidence:', JSON.stringify(card['confidence_scores']));
    });

    if (warnings && warnings.length > 0) {
      console.log('\n--- Warnings ---');
      warnings.forEach((w, i) => console.log(`  ${i + 1}. ${w}`));
    }
  }
}

main().catch(console.error);
