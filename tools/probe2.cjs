const X = require('./harness.cjs');
console.log(Object.keys(X.ID).filter(k=>X.ID[k]>=1000).join(' '));
