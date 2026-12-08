// Copies non-TS files (policy text) into dist after build.
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, '..', 'src', 'chatbot', 'policy.md');
const dest = path.join(__dirname, '..', 'dist', 'chatbot', 'policy.md');
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.copyFileSync(src, dest);
console.log('Copied policy.md');
