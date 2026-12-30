const fs = require('fs');
const path = 'e:/15-6-2025/components/common/GenericList.tsx';
let text = fs.readFileSync(path,'utf8');
const first = text.indexOf("import React");
const second = text.indexOf("import React", first+1);
if (second === -1) {
  console.log('No duplicate import found.');
  process.exit(0);
}
const newText = text.slice(0, second);
fs.writeFileSync(path,newText,'utf8');
console.log('Truncated file at', second);
