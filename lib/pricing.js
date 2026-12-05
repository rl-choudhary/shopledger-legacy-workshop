var tax = require('./tax');
var coupons = require('./coupons');

function round2(n) {
  return Math.round((Number(n) + 1e-9) * 100) / 100;
}

exports.round2 = round2;

exports.subtotal = function (items) {
  var s = 0;
  for (var i = 0; i < items.length; i++) {
    s += round2(Number(items[i].price) * Number(items[i].qty));
  }
  return round2(s);
};

exports.discount = function (subtotal, code) {
  return coupons.calculateDiscount(subtotal, code);
};

function allocateDiscount(lineGrosses, discount) {
  var grossCents = lineGrosses.map(function (gross) {
    return Math.round(gross * 100);
  });
  var grossTotalCents = grossCents.reduce(function (sum, cents) {
    return sum + cents;
  }, 0);
  var discountCents = Math.round(discount * 100);
  if (!grossTotalCents || !discountCents) {
    return lineGrosses.map(function () { return 0; });
  }

  var allocatedCents = 0;
  var shares = grossCents.map(function (cents, index) {
    var exactShare = discountCents * cents / grossTotalCents;
    var allocated = Math.floor(exactShare);
    allocatedCents += allocated;
    return {
      index: index,
      cents: allocated,
      remainder: exactShare - allocated
    };
  });

  shares.sort(function (a, b) {
    return b.remainder - a.remainder || a.index - b.index;
  });

  for (var remaining = discountCents - allocatedCents, i = 0; remaining > 0; remaining--, i++) {
    shares[i].cents++;
  }

  shares.sort(function (a, b) { return a.index - b.index; });
  return shares.map(function (share) {
    return share.cents / 100;
  });
}

// Updated Jul 2021 (Vikram):
// 1. Apportion cart-level coupon discount across line items proportionally
// 2. Apply item-specific HSN GST slab (5%, 12%, 18%) on post-discount taxable value
exports.computeTotals = function (items, code) {
  var lineGrosses = items.map(function (item) {
    return round2(Number(item.price) * Number(item.qty));
  });
  var sub = round2(lineGrosses.reduce(function (sum, gross) {
    return sum + gross;
  }, 0));
  var disc = exports.discount(sub, code);
  var lineDiscounts = allocateDiscount(lineGrosses, disc);

  var totalTax = 0;
  var totalTaxable = 0;
  var lineBreakdowns = [];

  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    var lineGross = lineGrosses[i];
    var lineDiscount = lineDiscounts[i];
    var lineTaxable = round2(lineGross - lineDiscount);
    var rate = tax.getRateForItem(it);
    var lineTax = round2(lineTaxable * rate);

    totalTaxable = round2(totalTaxable + lineTaxable);
    totalTax = round2(totalTax + lineTax);
    lineBreakdowns.push({
      id: it.id,
      name: it.name,
      hsn: it.hsn || '',
      gstPercent: Math.round(rate * 100),
      gross: lineGross,
      discount: lineDiscount,
      taxable: lineTaxable,
      tax: lineTax,
      net: round2(lineTaxable + lineTax)
    });
  }

  var taxable = totalTaxable;
  var split = tax.splitCgstSgst(totalTax);

  return {
    subtotal: round2(sub),
    discount: round2(disc),
    taxable: taxable,
    tax: round2(totalTax),
    cgst: split.cgst,
    sgst: split.sgst,
    total: round2(taxable + totalTax),
    lines: lineBreakdowns
  };
};
