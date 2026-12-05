import 'dotenv/config';
import assert from 'assert';
import { prisma } from '@workspace/db-180core';
import { BloomFilter } from '../lib/bloom-filter';
import { bloomRegistry } from '../lib/bloom-registry';

async function run() {
  console.log('--- 1. BloomFilter Correctness & Speed Test ---');
  const bf = new BloomFilter(10_000, 0.001);
  const inserted: string[] = [];
  for (let i = 0; i < 10_000; i++) {
    const k = `180_client_${i.toString(16).padStart(12, '0')}`;
    inserted.push(k);
    bf.add(k);
  }

  // Assert 0% false negatives
  let falseNegatives = 0;
  for (const k of inserted) {
    if (!bf.mightContain(k)) falseNegatives++;
  }
  assert.strictEqual(falseNegatives, 0, `Expected 0 false negatives, got ${falseNegatives}`);

  // Measure false positive rate on 10,000 absent keys
  let falsePositives = 0;
  const startLookup = performance.now();
  for (let i = 0; i < 10_000; i++) {
    if (bf.mightContain(`180_absent_${i}_${Math.random()}`)) {
      falsePositives++;
    }
  }
  const lookupMs = performance.now() - startLookup;
  const fpr = falsePositives / 10_000;
  assert.ok(fpr < 0.005, `False positive rate too high: ${fpr}`);
  console.log(
    `BloomFilter PASS: 0 false negatives, FPR=${(fpr * 100).toFixed(3)}%, 10k lookups in ${lookupMs.toFixed(2)}ms`
  );
  console.log('Stats:', bf.getStats());

  console.log('\n--- 2. Live Render Postgres + PlatformBloomRegistry Test ---');
  const tWarmup = performance.now();
  await bloomRegistry.warmup();
  const warmupMs = performance.now() - tWarmup;
  console.log(`BloomRegistry warmup completed in ${warmupMs.toFixed(1)}ms`);
  console.log('Registry stats:', JSON.stringify(bloomRegistry.getStats()));

  const sampleApp = await prisma.oAuthApp.findFirst({
    where: { isActive: true },
    select: { id: true, clientId: true },
  });
  if (sampleApp) {
    assert.strictEqual(
      bloomRegistry.mightContainClientId(sampleApp.clientId),
      true,
      'Real active clientId must pass Bloom filter'
    );
  }
  assert.strictEqual(
    bloomRegistry.mightContainClientId('180_client_definitely_does_not_exist_99999'),
    false,
    'Nonexistent clientId should be rejected in O(1) by Bloom filter'
  );

  console.log('\n--- 3. Indexed Query Latency Benchmark ---');
  const tAgg = performance.now();
  const [paidAgg, capAgg, appCount] = await Promise.all([
    prisma.payoutRequest.aggregate({ where: { status: 'PAID' }, _sum: { amount: true } }),
    prisma.checkoutSession.aggregate({ where: { status: 'CAPTURED' }, _sum: { amount: true } }),
    prisma.oAuthApp.count(),
  ]);
  const aggMs = performance.now() - tAgg;
  console.log(
    `Aggregate queries PASS in ${aggMs.toFixed(1)}ms (apps=${appCount}, captured=${capAgg._sum.amount ?? 0}, paid=${paidAgg._sum.amount ?? 0})`
  );

  await prisma.$disconnect();
}

run().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
