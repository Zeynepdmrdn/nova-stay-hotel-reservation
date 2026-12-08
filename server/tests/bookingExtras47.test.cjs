const assert = require('node:assert/strict');
const {test} = require('node:test');
const {quoteExtras} = require('../lib/bookingExtras');
test('no extras equals room only',()=>{const q=quoteExtras([],2,3,2000);assert.equal(q.total,6000);});
test('breakfast is per guest per night',()=>{const q=quoteExtras(['breakfast'],2,3,2000);assert.equal(q.total,7920);assert.equal(q.extrasTotal,1920);});
test('one-time services and combined totals',()=>{const q=quoteExtras(['airportTransfer','lateCheckout'],2,3,2000);assert.equal(q.total,7550);});
test('invalid and duplicate extras rejected',()=>{assert.equal(quoteExtras(['unknown'],1,2,1000),null);assert.equal(quoteExtras(['breakfast','breakfast'],1,2,1000),null);assert.equal(quoteExtras('breakfast',1,2,1000),null);});
test('invalid counts rejected',()=>{assert.equal(quoteExtras([],0,2,1000),null);assert.equal(quoteExtras([],2,0,1000),null);});
