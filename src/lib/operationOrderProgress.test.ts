import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDeliveredQuantityFloor,
  getFinishedQuantityAcrossSections,
  syncDeliveredQuantityToSections,
} from './operationOrderProgress';

test('reports the amount completed across every section assigned to the item', () => {
  assert.equal(getFinishedQuantityAcrossSections({
    sections: ['cutting', 'assembly'],
    producedQuantityPerSection: { cutting: 30, assembly: 10, painting: 0 },
  }, 30), 10);
});

test('reports zero until each assigned section has recorded production', () => {
  assert.equal(getFinishedQuantityAcrossSections({
    sections: ['cutting', 'assembly', 'painting'],
    producedQuantityPerSection: { cutting: 30, assembly: 10 },
  }, 30), 0);
});

test('uses completed status as full quantity when older data lacks the quantity value', () => {
  assert.equal(getFinishedQuantityAcrossSections({
    sections: ['cutting', 'assembly'],
    producedQuantityPerSection: { assembly: 10 },
    statusPerSection: { cutting: 'completed' },
  }, 30), 10);
});

test('uses recorded quantities for completed sections when aggregating shared items', () => {
  assert.equal(getFinishedQuantityAcrossSections({
    sections: ['uv-printing', 'screen-printing'],
    producedQuantityPerSection: { 'uv-printing': 580, 'screen-printing': 400 },
    statusPerSection: { 'uv-printing': 'completed', 'screen-printing': 'completed' },
  }, 1000), 400);
  assert.equal(getFinishedQuantityAcrossSections({
    sections: ['epoxy'],
    producedQuantityPerSection: { epoxy: 500 },
    statusPerSection: { epoxy: 'completed' },
  }, 1000), 500);
});

test('clamps invalid and excessive values to the valid quantity range', () => {
  assert.equal(getFinishedQuantityAcrossSections({
    sections: ['cutting', 'assembly'],
    producedQuantityPerSection: { cutting: 45, assembly: -3 },
  }, 30), 0);
  assert.equal(getFinishedQuantityAcrossSections({
    sections: ['cutting', 'assembly'],
    producedQuantityPerSection: { cutting: 45, assembly: 45 },
  }, 30), 30);
});

test('preserves legacy items without assigned sections using recorded progress', () => {
  assert.equal(getFinishedQuantityAcrossSections({
    producedQuantityPerSection: { cutting: 20, assembly: 5 },
  }, 30), 20);
});

test('treats delivered quantities as finished while preserving the higher section progress', () => {
  const item = {
    quantity: 30,
    deliveredQuantity: 12,
    sections: ['cutting', 'assembly'],
    producedQuantityPerSection: { cutting: 20, assembly: 5 },
  };

  assert.equal(getFinishedQuantityAcrossSections(item, 30), 12);
  assert.deepEqual(syncDeliveredQuantityToSections([item])[0].producedQuantityPerSection, {
    cutting: 20,
    assembly: 12,
  });
});

test('clamps the delivered quantity floor to the item quantity', () => {
  assert.equal(getDeliveredQuantityFloor(35, 30), 30);
  assert.equal(getFinishedQuantityAcrossSections({
    quantity: 30,
    deliveredQuantity: 35,
    sections: ['cutting'],
    producedQuantityPerSection: { cutting: 10 },
  }, 30), 30);
});
