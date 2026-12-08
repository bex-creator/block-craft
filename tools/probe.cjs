const X = require('./harness.cjs');
const names = X.BLOCKS.filter(Boolean).map(b => b.name);
console.log(names.length, 'blocks');
console.log(names.join(' '));
