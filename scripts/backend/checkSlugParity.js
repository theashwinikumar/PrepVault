const assert = require('node:assert/strict');
const technical = require('../../archive/unverified/questions.json');
const hr = require('../../archive/unverified/hr_questions.json');

async function main() {
  const { groupCompanies, matchesSlug, slugify } = await import('../../frontend/src/utils/slug.js');
  const names = [...technical, ...hr].map(entry => entry.company.trim()).filter(Boolean);
  const groups = groupCompanies(names);
  assert.ok(groups.size, 'Expected company routes from the question bank');
  for (const name of names) {
    const group = groups.get(slugify(name));
    assert.ok(group.variants.includes(name), name);
    assert.ok(matchesSlug(group.name, group.slug), group.name);
  }
  assert.equal(slugify(' Light & Wonder '), 'light-and-wonder');
  assert.equal(slugify('AT&T'), 'at-and-t');
  const variants = groupCompanies(['PhonePe', 'PHONEPE']);
  assert.equal(variants.size, 1);
  assert.equal(variants.get('phonepe').name, 'PhonePe');
  console.log(`Verified legacy URL compatibility for ${groups.size} companies.`);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
