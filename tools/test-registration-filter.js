function pad(n){return n<10? '0'+n : ''+n}

function orderDateStr(o){
  if (o.registrationTimestamp) return new Date(o.registrationTimestamp).toISOString().slice(0,10);
  if (o.registrationDate) return String(o.registrationDate).slice(0,10);
  return null;
}

function filterOrders(orders, range){
  return orders.filter(o => {
    const d = orderDateStr(o);
    const fromOk = !range.from || (d && d >= range.from);
    const toOk = !range.to || (d && d <= range.to);
    return fromOk && toOk;
  }).map(o=>o.id);
}

const now = new Date();
const today = now.toISOString().slice(0,10);
const monthStart = `${now.getFullYear()}-${pad(now.getMonth()+1)}-01`;
const monthEnd = new Date(now.getFullYear(), now.getMonth()+1, 0).toISOString().slice(0,10);
const yearStart = `${now.getFullYear()}-01-01`;
const yearEnd = `${now.getFullYear()}-12-31`;

const orders = [
  { id: 'ts-now', registrationTimestamp: Date.now() },
  { id: 'date-today', registrationDate: `${today}T08:00:00` },
  { id: 'date-this-month', registrationDate: `${now.getFullYear()}-${pad(now.getMonth()+1)}-05T09:00:00` },
  { id: 'date-this-year-old', registrationDate: `${now.getFullYear()}-03-10T12:00:00` },
  { id: 'last-year', registrationDate: `${now.getFullYear()-1}-12-31T23:59:59` }
];

console.log('today range', {from: today, to: today});
console.log('matches today:', filterOrders(orders, {from: today, to: today}));
console.log('month range', {from: monthStart, to: monthEnd});
console.log('matches month:', filterOrders(orders, {from: monthStart, to: monthEnd}));
console.log('year range', {from: yearStart, to: yearEnd});
console.log('matches year:', filterOrders(orders, {from: yearStart, to: yearEnd}));
console.log('all range', {});
console.log('matches all:', filterOrders(orders, {}));
