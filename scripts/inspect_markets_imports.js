const fs = require('fs');
const text = fs.readFileSync('ExchangeAllMarkets.js', 'utf8');

const imports = [...text.matchAll(/import\s*\{([^}]+)\}\s*from\s*["'](\.[^"']+)["']/g)].map(m => ({
  symbols: m[1].replace(/\n/g, ' '),
  from: m[2]
}));
console.log('Imports in ExchangeAllMarkets:', imports);

// Check for dynamic imports
const dynImports = [...text.matchAll(/import\s*\(\s*["'](\.[^"']+)["']\s*\)/g)].map(m => m[1]);
console.log('Dynamic imports:', dynImports);
