import fs from 'fs';
const text = fs.readFileSync('pages/POS.tsx', 'utf8');
const lines = text.split(/\r?\n/);
let pc=0, bc=0, sc=0;
let inSingle=false, inDouble=false, inBack=false, inTemplate=false, inLineComment=false, inBlockComment=false, prev='';
for (let i=876; i<1210; i++) {
  const line = lines[i];
  for (let j=0; j<line.length; j++) {
    const ch = line[j];
    const next = line[j+1] || '';
    if (inLineComment) break;
    if (inBlockComment) {
      if (ch==='*' && next==='/' ) { inBlockComment=false; j++; }
      continue;
    }
    if (!inSingle && !inDouble && !inBack && !inTemplate) {
      if (ch==='/' && next==='/' ) { inLineComment=true; j++; continue; }
      if (ch==='/' && next==='*' ) { inBlockComment=true; j++; continue; }
      if (ch==="'") { inSingle=true; continue; }
      if (ch==='"') { inDouble=true; continue; }
      if (ch==='`') { inTemplate=true; continue; }
    } else if (inSingle) {
      if (ch==='\'' && prev !== '\\') inSingle=false;
    } else if (inDouble) {
      if (ch==='"' && prev !== '\\') inDouble=false;
    } else if (inTemplate) {
      if (ch==='`' && prev !== '\\') inTemplate=false;
      // template literal interpolation not handled
    }
    if (inSingle||inDouble||inTemplate) { prev=ch; continue; }
    if (ch==='(') pc++;
    if (ch===')') pc--;
    if (ch==='{' ) bc++;
    if (ch==='}' ) bc--;
    if (ch==='<' ) sc++;
    if (ch==='>' ) sc--;
    if (pc < -1 || bc < -1 || sc < -1) {
      console.log('negative at', i+1, j+1, {pc, bc, sc}, line);
      process.exit(1);
    }
    prev=ch;
  }
  inLineComment=false;
}
console.log('final', {pc, bc, sc});
