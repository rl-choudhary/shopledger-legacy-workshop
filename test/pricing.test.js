var assert = require('node:assert/strict');
var test = require('node:test');

var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');

test('coupon discount allocation reconciles to the cart discount', function () {
  var items = [1, 2, 3].map(function (id) {
    return {
      id: id,
      name: 'Rice ' + id,
      price: 100.01,
      qty: 1,
      hsn: '1006'
    };
  });

  var totals = pricing.computeTotals(items, 'FLAT50');
  var allocatedDiscount = totals.lines.reduce(function (sum, line) {
    return sum + line.discount;
  }, 0);
  var lineTaxable = totals.lines.reduce(function (sum, line) {
    return sum + line.taxable;
  }, 0);

  assert.equal(allocatedDiscount, totals.discount);
  assert.equal(lineTaxable, totals.taxable);
  assert.equal(totals.tax, 12.51);
  assert.equal(totals.cgst, 6.26);
  assert.equal(totals.sgst, 6.25);
  assert.equal(totals.cgst + totals.sgst, totals.tax);
});

test('invoice displays normalized coupon code and separate CGST and SGST', function () {
  var order = {
    id: 1,
    date: '05/12/2026',
    customer: 'Walk-in',
    paymentMode: 'cash',
    coupon: ' save10 ',
    items: [{
      name: 'Rice',
      sku: 'GRN-001',
      hsn: '1006',
      price: 640,
      qty: 1
    }],
    subtotal: 640,
    discount: 64,
    tax: 28.8,
    total: 604.8
  };

  var html = invoice.render(order);

  assert.match(html, /Promo Applied:<\/strong><br>SAVE10/);
  assert.match(html, /Coupon Discount \(SAVE10\)/);
  assert.match(html, /<td>CGST<\/td><td class="r">₹14\.40<\/td>/);
  assert.match(html, /<td>SGST<\/td><td class="r">₹14\.40<\/td>/);
});
