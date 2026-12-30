const fs = require('fs');
const path = process.argv[2];
const text = fs.readFileSync(path, 'utf8');
let stack = [];
let line = 1, col = 0;
let inSingle=false, inDouble=false, inBack=false, inRegex=false;
let prev='';
for (let i=0;i<text.length;i++){
  const ch = text[i];
  if (ch==='\n'){line++; col=0;} else col++;
  // handle string literals and template
  if (!inSingle && !inDouble && !inBack && !inRegex){
    if (ch==='/'){
      // check for regex: naive: if previous non-space is one of (=,:?([{!&|; or start of file)
      let j=i-1; while (j>=0 && /\s/.test(text[j])) j--;
      const prevChar = j>=0? text[j] : '';
      if ("=,:?([{!&|;".includes(prevChar) || prevChar===''){
        inRegex=true;
        // continue
      }
    }
  }
  if (inRegex){
    if (ch==='/' && prev !=='\\'){
      inRegex=false;
    }
    prev=ch;
    continue;
  }
  if (!inSingle && !inDouble && !inBack){
    if (ch==="'") { inSingle=true; prev=''; continue; }
    if (ch==='"') { inDouble=true; prev=''; continue; }
    if (ch==='`') { inBack=true; prev=''; continue; }
  } else {
    if (inSingle){ if (ch==="'" && prev !=='\\') inSingle=false; prev=ch; continue; }
    if (inDouble){ if (ch==='"' && prev !=='\\') inDouble=false; prev=ch; continue; }
    if (inBack){ if (ch==='`' && prev !=='\\') inBack=false; prev=ch; continue; }
  }
  if (ch==='(' || ch==='{' || ch==='[') stack.push({ch,line,col,i});
  if (ch===')' || ch==='}' || ch===']'){
    const last = stack.pop();
    if (!last){
      console.log('Unmatched closing', ch, 'at', line, col);
      process.exit(1);
    }
    const pairs = {')':'(', '}':'{', ']':'['};
    if (pairs[ch] !== last.ch){
      console.log('Mismatched', last.ch, 'opened at', last.line, last.col, 'but closed by', ch, 'at', line, col);
      process.exit(1);
    }
  }
  prev=ch;
}
if (stack.length) {
  console.log('Unclosed tokens:');
  stack.forEach(s=>console.log(s));
  process.exit(1);
}
console.log('All matched');
