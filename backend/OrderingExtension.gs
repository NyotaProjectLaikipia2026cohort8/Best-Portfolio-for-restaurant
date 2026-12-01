/**
 * Le Rustique ordering extension for the EXISTING Guest Chat Apps Script project.
 *
 * IMPORTANT:
 * - Add this file to the same Apps Script project that contains the supplied Code.gs.
 * - Add the two route cases shown in backend/ORDERING-INTEGRATION.md to its existing doPost().
 * - Do NOT replace doPost(), customerFromSession_(), Customers, or any existing chat function.
 * - Menu prices below are server-authoritative placeholders and must be confirmed by management.
 */

const LR_ORDER = Object.freeze({
  SHEETS: {
    ORDERS: 'Orders',
    ITEMS: 'OrderItems',
    EVENTS: 'OrderEvents'
  },
  HEADERS: {
    Orders: ['orderId','createdAt','customerId','customerName','customerEmail','phone','serviceType','tableNumber','preferredTime','deliveryAddress','notes','subtotalKes','deliveryFeeKes','totalKes','paymentMethod','paymentStatus','orderStatus','source'],
    OrderItems: ['orderId','itemId','itemName','quantity','unitPriceKes','lineTotalKes'],
    OrderEvents: ['eventId','orderId','timestamp','actorCustomerId','eventType','details']
  },
  MENU: {
    'lr-scallop': {name:"Hokkaido Scallop Carpaccio", price:1800},
    'lr-burrata': {name:"Burrata & Heritage Heirloom Tomatoes", price:1600},
    'lr-foie': {name:"Pan-Seared Foie Gras Terrine", price:2200},
    'lr-octopus': {name:"Crispy Octopus & Chorizo", price:2100},
    'lr-veloute': {name:"Wild Mushroom & Black Truffle Velouté", price:1400},
    'lr-tartufo': {name:"Tartufo Nero Pizza", price:2100},
    'lr-parma-fig': {name:"Prosciutto di Parma & Fig Pizza", price:1950},
    'lr-quattro': {name:"Quattro Formaggi & Honey Pizza", price:1850},
    'lr-seafood-pizza': {name:"Mediterranean Seafood Pizza", price:2200},
    'lr-diavola': {name:"Spicy Diavola & Nduja Pizza", price:1900},
    'lr-wellington': {name:"Beef Wellington", price:5200},
    'lr-seabass': {name:"Pan-Roasted Chilean Sea Bass", price:3800},
    'lr-lamb': {name:"Herb-Crusted Rack of Lamb", price:3600},
    'lr-osso': {name:"Osso Buco alla Milanese", price:3400},
    'lr-lobster': {name:"Lobster & Saffron Tagliolini", price:3900},
    'lr-risotto': {name:"Wild Mushroom & Truffle Risotto", price:2400},
    'lr-wagyu': {name:"Truffle & Wagyu Night", price:8500},
    'lr-seafood-platter': {name:"Mediterranean Seafood Platter", price:5800},
    'lr-duck': {name:"French Bistro Classics – Confit Duck", price:3800},
    'lr-prime-rib': {name:"Prime Rib & Wine Pairing", price:5500},
    'lr-paella': {name:"Paella de Mariscos", price:3600},
    'lr-chateaubriand': {name:"Chateaubriand for Two", price:7500},
    'lr-roast': {name:"Artisanal Roast Feast", price:3800},
    'lr-tiramisu': {name:"Classic Tiramisu al Mascarpone", price:950},
    'lr-fondant': {name:"Valrhona Dark Chocolate Fondant", price:1100},
    'lr-brulee': {name:"Crème Brûlée à la Vanille", price:950},
    'lr-cheesecake': {name:"Basque Burnt Cheesecake", price:1000},
    'lr-tartlet': {name:"Lemon & Basil Tartlet", price:900},
    'lr-negroni': {name:"Negroni Classico", price:1450},
    'lr-french75': {name:"French 75", price:1500},
    'lr-espresso-martini': {name:"Espresso Martini", price:1450},
    'lr-old-fashioned': {name:"Smoked Rosemary Old Fashioned", price:1500},
    'lr-botanical': {name:"Botanical Garden Spritz", price:750},
    'lr-hibiscus': {name:"Spiced Hibiscus & Ginger Cooler", price:700},
    'lr-orange-fizz': {name:"Sicilian Blood Orange Fizz", price:750},
    'lr-kenyan-coffee': {name:"Single-Origin Kenyan AA Coffee", price:450},
    'lr-tea': {name:"Loose-Leaf Tea Selection", price:400},
    'lr-wine-champagne': {name:'Prestige Champagne Bottle', price:12000},
    'lr-wine-white': {name:'Premium White Wine Bottle', price:6500},
    'lr-wine-red': {name:'Premium Red Wine Bottle', price:8500},
    'lr-pool-adult': {name:"Swimming Pool – Adult", price:500},
    'lr-pool-child': {name:"Swimming Pool – Child", price:250},
  }
});

/** Run manually after adding this file. Adds only new ordering sheets to the existing LR spreadsheet. */
function initializeLeRustiqueOrdering() {
  const ss = getSpreadsheet_();
  Object.keys(LR_ORDER.HEADERS).forEach(function(name) {
    let sheet = ss.getSheetByName(name);
    if (!sheet) sheet = ss.insertSheet(name);
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, LR_ORDER.HEADERS[name].length).setValues([LR_ORDER.HEADERS[name]]);
      sheet.setFrozenRows(1);
    } else {
      const actual = sheet.getRange(1, 1, 1, LR_ORDER.HEADERS[name].length).getValues()[0];
      if (actual.join('|') !== LR_ORDER.HEADERS[name].join('|')) {
        throw new Error('Ordering sheet "' + name + '" already exists with unexpected columns. No changes were made to it.');
      }
    }
  });
  return {success:true, message:'Ordering sheets added to the existing Le Rustique spreadsheet.'};
}

/** Route from the existing doPost(): case 'createOrder': return jsonOutput(createOrderForCustomer_(data)); */
function createOrderForCustomer_(data) {
  const customer = customerFromSession_(data);
  const idempotencyKey = cleanText_(data.idempotencyKey, 80);
  if (!/^[A-Za-z0-9_-]{16,80}$/.test(idempotencyKey)) {
    throw new Error('A valid order submission key is required. Please refresh checkout and try again.');
  }
  const cache = CacheService.getScriptCache();
  const cacheKey = 'lr_order_idem_' + sha256_(customer.id + ':' + idempotencyKey)
    .replace(/[^A-Za-z0-9]/g, '').slice(0, 48);
  const cached = cache.get(cacheKey);
  if (cached) return JSON.parse(cached);

  enforceRateLimit_('order:' + customer.id, 8, 300);
  const phone = lrOrderPhone_(data.phone);
  const service = cleanText_(data.serviceType, 20) || 'dine-in';
  if (['dine-in','takeaway','delivery','pool','dining-pool'].indexOf(service) < 0) throw new Error('Choose a valid order type.');
  if (service === 'delivery' && !cleanText_(data.deliveryAddress, 300)) throw new Error('A delivery address is required.');
  const incoming = Array.isArray(data.items) ? data.items : [];
  if (!incoming.length || incoming.length > 30) throw new Error('Your basket is empty or invalid.');
  const items = incoming.map(function(item) {
    const id = cleanText_(item.id, 80), product = LR_ORDER.MENU[id], quantity = Number(item.quantity);
    if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) throw new Error('Your basket contains an invalid item or quantity.');
    return {id:id, name:product.name, quantity:quantity, price:product.price, lineTotal:quantity * product.price};
  });
  const subtotal = items.reduce(function(sum, item) { return sum + item.lineTotal; }, 0);
  if (subtotal < 1 || subtotal > 100000) throw new Error('Order total is outside the permitted range.');
  const paymentMethod = cleanText_(data.paymentMethod, 24) || 'mpesa';
  if (['mpesa','samsung-pay','visa','debit-credit-card','binance','pay-at-restaurant'].indexOf(paymentMethod) < 0) throw new Error('Choose a valid payment preference.');

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const cachedAgain = cache.get(cacheKey);
    if (cachedAgain) return JSON.parse(cachedAgain);
    const orderId = 'LR-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyMMdd-HHmmss') + '-' + Utilities.getUuid().slice(0,4).toUpperCase();
    const now = new Date(), ss = getSpreadsheet_();
    ss.getSheetByName(LR_ORDER.SHEETS.ORDERS).appendRow([
      orderId, now, customer.id, cellSafe_(customer.name), cellSafe_(customer.email), phone,
      service, cellSafe_(cleanText_(data.tableNumber, 30)), cleanText_(data.preferredTime, 40),
      cellSafe_(cleanText_(data.deliveryAddress, 300)), cellSafe_(cleanText_(data.notes, 500)),
      subtotal, 0, subtotal, paymentMethod, 'NOT_STARTED', 'BOOKING_REQUESTED',
      'le-rustique-order-pwa'
    ]);
    items.forEach(function(item) {
      ss.getSheetByName(LR_ORDER.SHEETS.ITEMS).appendRow([orderId, item.id, item.name, item.quantity, item.price, item.lineTotal]);
    });
    ss.getSheetByName(LR_ORDER.SHEETS.EVENTS).appendRow([
      newId_('ORD-EVT'), orderId, now, customer.id, 'ORDER_RECEIVED',
      'Customer submitted an itemised pre-arrival booking request. Payment is tracked separately.'
    ]);
    const result = {success:true,order:{id:orderId,customerId:customer.id,totalKes:subtotal,currency:'KES',paymentStatus:'NOT_STARTED',orderStatus:'BOOKING_REQUESTED',paymentPreferenceOnly:paymentMethod!=='mpesa'}};
    cache.put(cacheKey, JSON.stringify(result), 1800);
    return result;
  } finally { lock.releaseLock(); }
}

/** Authenticated order history for the currently registered customer. */
function getMyOrders_(data) {
  const customer = customerFromSession_(data);
  const ss = getSpreadsheet_();
  const ordersSheet = ss.getSheetByName(LR_ORDER.SHEETS.ORDERS);
  const itemSheet = ss.getSheetByName(LR_ORDER.SHEETS.ITEMS);
  const rows = ordersSheet.getLastRow() < 2 ? [] :
    ordersSheet.getRange(2, 1, ordersSheet.getLastRow() - 1, 18).getValues();
  const itemRows = itemSheet.getLastRow() < 2 ? [] :
    itemSheet.getRange(2, 1, itemSheet.getLastRow() - 1, 6).getValues();
  const mine = rows.filter(function(row) { return String(row[2]) === customer.id; }).slice(-50).reverse();
  const orders = mine.map(function(row) {
    const id = String(row[0]);
    return {
      id:id,
      createdAt:row[1] instanceof Date ? row[1].toISOString() : String(row[1]),
      totalKes:Number(row[13] || 0),
      paymentStatus:String(row[15]),
      orderStatus:String(row[16]),
      items:itemRows.filter(function(item) { return String(item[0]) === id; }).map(function(item) {
        return {name:String(item[2]), quantity:Number(item[3]), lineTotalKes:Number(item[5])};
      })
    };
  });
  return {success:true, orders:orders};
}

function lrOrderPhone_(value) {
  const raw = String(value || '').replace(/[\s()-]/g, '');
  let phone = raw;
  if (/^0[17][0-9]{8}$/.test(raw)) phone = '254' + raw.slice(1);
  else if (/^\+?254[17][0-9]{8}$/.test(raw)) phone = raw.replace(/^\+/, '');
  if (!/^254[17][0-9]{8}$/.test(phone)) throw new Error('Enter a valid Kenyan mobile number.');
  return phone;
}

/**
 * Manual end-to-end audit helper.
 * After a real test request succeeds, run verifyLeRustiqueOrderRecords('LR-...') in
 * the Apps Script editor. It reads the three existing ordering tabs and returns
 * a compact integrity report without exposing customer contact details.
 */
function verifyLeRustiqueOrderRecords(orderId) {
  const id = cleanText_(orderId, 80);
  if (!/^LR-[A-Z0-9-]+$/.test(id)) throw new Error('Enter the exact LR order ID returned by the test booking.');
  const ss = getSpreadsheet_();
  const ordersSheet = ss.getSheetByName(LR_ORDER.SHEETS.ORDERS);
  const itemsSheet = ss.getSheetByName(LR_ORDER.SHEETS.ITEMS);
  const eventsSheet = ss.getSheetByName(LR_ORDER.SHEETS.EVENTS);
  if (!ordersSheet || !itemsSheet || !eventsSheet) {
    throw new Error('One or more ordering tabs are missing. Run initializeLeRustiqueOrdering() first.');
  }
  const orderRows = ordersSheet.getLastRow() < 2 ? [] :
    ordersSheet.getRange(2, 1, ordersSheet.getLastRow() - 1, 18).getValues();
  const itemRows = itemsSheet.getLastRow() < 2 ? [] :
    itemsSheet.getRange(2, 1, itemsSheet.getLastRow() - 1, 6).getValues();
  const eventRows = eventsSheet.getLastRow() < 2 ? [] :
    eventsSheet.getRange(2, 1, eventsSheet.getLastRow() - 1, 6).getValues();
  const matches = orderRows.filter(function(row) { return String(row[0]) === id; });
  if (matches.length !== 1) {
    return {success:false, orderId:id, checks:{orderRow:matches.length === 1},
      message:'Expected exactly one Orders row; found ' + matches.length + '.'};
  }
  const order = matches[0];
  const items = itemRows.filter(function(row) { return String(row[0]) === id; });
  const events = eventRows.filter(function(row) { return String(row[1]) === id; });
  const itemSum = items.reduce(function(sum, row) {
    return sum + (Number(row[3]) || 0) * (Number(row[4]) || 0);
  }, 0);
  const lineSum = items.reduce(function(sum, row) { return sum + (Number(row[5]) || 0); }, 0);
  const checks = {
    orderRow:true,
    itemRows:items.length > 0,
    eventRow:events.length >= 1,
    itemArithmetic:items.every(function(row) {
      return Number(row[3]) > 0 &&
        Number(row[5]) === Number(row[3]) * Number(row[4]);
    }),
    itemTotalsMatch:itemSum === Number(order[11]) && lineSum === Number(order[11]),
    orderTotalMatches:Number(order[13]) === Number(order[11]),
    bookingStatus:String(order[16]) === 'BOOKING_REQUESTED',
    unpaid:String(order[15]) === 'NOT_STARTED'
  };
  const passed = Object.keys(checks).every(function(key) { return checks[key]; });
  return {
    success:passed,
    orderId:id,
    serviceType:String(order[6]),
    itemCount:items.length,
    eventCount:events.length,
    subtotalKes:Number(order[11]),
    totalKes:Number(order[13]),
    paymentStatus:String(order[15]),
    orderStatus:String(order[16]),
    checks:checks,
    message:passed ? 'PASS: Orders, OrderItems and OrderEvents are linked and totals reconcile.' :
      'FAIL: One or more spreadsheet integrity checks did not pass.'
  };
}
