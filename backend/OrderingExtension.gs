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
    'lr-burger-classic': {name:'Classic Rustique Burger', price:850},
    'lr-burger-bbq': {name:'Smoky BBQ Burger', price:980},
    'lr-burger-chicken': {name:'Crispy Chicken Burger', price:780},
    'lr-pizza-margherita': {name:'Wood-Fired Margherita', price:1100},
    'lr-pizza-pepperoni': {name:'Pepperoni Fire Pizza', price:1450},
    'lr-pizza-chicken': {name:'Chicken & Pesto Pizza', price:1450},
    'lr-pasta': {name:'Creamy Chicken Pasta', price:1250},
    'lr-wings': {name:'Rustique Chicken Wings', price:750},
    'lr-fries': {name:'Seasoned Fries', price:350},
    'lr-salad': {name:'Garden Fresh Salad', price:550},
    'lr-lemonade': {name:'Fresh Lemonade', price:300},
    'lr-juice': {name:'Fresh Seasonal Juice', price:350}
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
  enforceRateLimit_('order:' + customer.id, 8, 300);
  const phone = lrOrderPhone_(data.phone);
  const service = cleanText_(data.serviceType, 20) || 'dine-in';
  if (['dine-in','takeaway','delivery'].indexOf(service) < 0) throw new Error('Choose a valid order type.');
  if (service === 'delivery' && !cleanText_(data.deliveryAddress, 300)) throw new Error('A delivery address is required.');
  const incoming = Array.isArray(data.items) ? data.items : [];
  if (!incoming.length || incoming.length > 30) throw new Error('Your basket is empty or invalid.');
  const items = incoming.map(function(item) {
    const id = cleanText_(item.id, 80);
    const product = LR_ORDER.MENU[id];
    const quantity = Number(item.quantity);
    if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      throw new Error('Your basket contains an invalid item or quantity.');
    }
    return {id:id, name:product.name, quantity:quantity, price:product.price, lineTotal:quantity * product.price};
  });
  const subtotal = items.reduce(function(sum, item) { return sum + item.lineTotal; }, 0);
  if (subtotal < 1 || subtotal > 100000) throw new Error('Order total is outside the permitted range.');
  const paymentMethod = cleanText_(data.paymentMethod, 24) || 'mpesa';
  if (['mpesa','pay-at-restaurant'].indexOf(paymentMethod) < 0) throw new Error('Choose a valid payment preference.');
  const orderId = 'LR-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyMMdd-HHmmss') + '-' + Utilities.getUuid().slice(0,4).toUpperCase();
  const now = new Date();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = getSpreadsheet_();
    ss.getSheetByName(LR_ORDER.SHEETS.ORDERS).appendRow([
      orderId, now, customer.id, cellSafe_(customer.name), cellSafe_(customer.email), phone,
      service, cellSafe_(cleanText_(data.tableNumber, 30)), cleanText_(data.preferredTime, 40),
      cellSafe_(cleanText_(data.deliveryAddress, 300)), cellSafe_(cleanText_(data.notes, 500)),
      subtotal, 0, subtotal, paymentMethod, 'NOT_STARTED', 'RECEIVED',
      'le-rustique-order-pwa'
    ]);
    items.forEach(function(item) {
      ss.getSheetByName(LR_ORDER.SHEETS.ITEMS).appendRow([
        orderId, item.id, item.name, item.quantity, item.price, item.lineTotal
      ]);
    });
    ss.getSheetByName(LR_ORDER.SHEETS.EVENTS).appendRow([
      newId_('ORD-EVT'), now, orderId, customer.id, 'ORDER_RECEIVED', 'Customer submitted order request.'
    ]);
  } finally {
    lock.releaseLock();
  }
  return {
    success:true,
    order:{id:orderId, customerId:customer.id, totalKes:subtotal, currency:'KES',
      paymentStatus:'NOT_STARTED', orderStatus:'RECEIVED'},
    message:'Your order request has been received. The restaurant will confirm availability and payment instructions.'
  };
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
  const raw = String(value || '').replace(/[\\s()-]/g, '');
  let phone = raw;
  if (/^0[17][0-9]{8}$/.test(raw)) phone = '254' + raw.slice(1);
  else else if (/^\\+?254[17][0-9]{8}$/.test(raw)) phone = raw.replace(/^\\+/, '');
  if (!/^254[17][0-9]{8}$/.test(phone)) throw new Error('Enter a valid Kenyan mobile number.');
  return phone;
}
