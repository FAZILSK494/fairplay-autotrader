const fs = require('fs');
const text = fs.readFileSync('ExchangeAllMarkets.js', 'utf8');

// Find all occurrences of cashout or cashOut or Cashout
console.log('--- Search for cashout in JSX / functions ---');
let pos = 0;
while ((pos = text.indexOf('Cashout', pos)) !== -1) {
  console.log(text.substring(Math.max(0, pos - 150), Math.min(text.length, pos + 250)));
  console.log('---');
  pos += 7;
}

// Find occurrences of setCashoutInProgress or cashoutInProgress
pos = 0;
while ((pos = text.indexOf('cashoutInProgress', pos)) !== -1) {
  console.log(text.substring(Math.max(0, pos - 150), Math.min(text.length, pos + 250)));
  console.log('---');
  pos += 'cashoutInProgress'.length;
}
