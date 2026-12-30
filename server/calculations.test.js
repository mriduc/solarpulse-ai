import test from 'node:test';import assert from 'node:assert/strict';import{classifyDeviation,deviationPct,energyShortfall,estimatedRevenueLoss}from'./calculations.js';
test('deviation uses expected generation as denominator',()=>{assert.equal(deviationPct(100,75),25)});
test('illustrative thresholds classify normal, warning, and critical',()=>{assert.equal(classifyDeviation(100,96),'normal');assert.equal(classifyDeviation(100,94),'warning');assert.equal(classifyDeviation(100,89),'critical')});
test('missing expected values are not healthy',()=>{assert.equal(classifyDeviation(0,0),'missing')});
test('shortfall floors at zero and revenue uses configured tariff',()=>{assert.equal(energyShortfall(100,85),15);assert.equal(energyShortfall(100,110),0);assert.equal(estimatedRevenueLoss(100,85,5),75)});
