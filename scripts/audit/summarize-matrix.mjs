import { readFileSync } from 'node:fs';

const groups = new Map();

for (const path of process.argv.slice(2)) {
  const result = JSON.parse(readFileSync(path, 'utf8'));
  const counts = new Map();

  for (const suite of result.testResults) {
    for (const test of suite.assertionResults) {
      const [kind, category] = test.title.split(' / ');

      if (!['reject', 'retain', 'boundary', 'cross'].includes(kind)) {
        continue;
      }

      const key =
        kind === 'boundary'
          ? `boundary / ${suite.name.split('/packages/')[1].split('/')[0]}`
          : `${kind} / ${category}`;

      for (const group of [kind, key]) {
        const count = counts.get(group) ?? { total: 0, passed: 0 };
        count.total += 1;
        count.passed += Number(test.status === 'passed');
        counts.set(group, count);
      }
    }
  }

  const legal = counts.get('retain');
  const ordered = Object.fromEntries(
    [...counts].toSorted(([left], [right]) => left.localeCompare(right)),
  );

  groups.set(path, {
    counts: ordered,
    legalFalsePositiveRate: legal ? (legal.total - legal.passed) / legal.total : null,
  });
}

process.stdout.write(`${JSON.stringify(Object.fromEntries(groups), null, 2)}\n`);
