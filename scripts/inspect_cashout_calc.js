const fs = require('fs');
const text = fs.readFileSync('ExchangeAllMarkets-CXLDxfBo.js', 'utf8');

// Search around pos 58000
console.log('--- Context around pos 58000 ---');
console.log(text.substring(56000, 59500));
