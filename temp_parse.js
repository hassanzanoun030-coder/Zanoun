const fs = require('fs');
const ts = require('typescript');
const text = fs.readFileSync('pages/Orders.tsx', 'utf8');
const sf = ts.createSourceFile('Orders.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
console.log(sf.parseDiagnostics.length);
sf.parseDiagnostics.forEach(d => {
  const pos = sf.getLineAndCharacterOfPosition(d.start);
  const msg = typeof d.messageText === 'string' ? d.messageText : d.messageText.messageText;
  console.log(`${pos.line+1}:${pos.character+1}: ${msg}`);
});
