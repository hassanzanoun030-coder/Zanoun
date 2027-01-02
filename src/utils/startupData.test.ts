import test from 'node:test';
import assert from 'node:assert/strict';
import { runStartupDataTasks } from './startupData';

test('retries only startup collections that failed and completes after recovery', async () => {
  let stableCalls = 0;
  let transientCalls = 0;

  await runStartupDataTasks([
    {
      name: 'products',
      run: async () => {
        stableCalls += 1;
      },
    },
    {
      name: 'operationOrders',
      run: async () => {
        transientCalls += 1;
        if (transientCalls === 1) throw new Error('temporary storage failure');
      },
    },
  ]);

  assert.equal(stableCalls, 1);
  assert.equal(transientCalls, 2);
});

test('rejects when a collection remains unavailable after retry', async () => {
  await assert.rejects(
    runStartupDataTasks([
      {
        name: 'operationOrders',
        run: async () => {
          throw new Error('storage unavailable');
        },
      },
    ]),
    /Failed to load startup data collections: operationOrders/,
  );
});
