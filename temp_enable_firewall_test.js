const http = require('http');
const options = {
  hostname: 'localhost',
  port: 3000,
  path: '/api/system/enable-firewall',
  method: 'POST',
};

const req = http.request(options, (res) => {
  console.log('STATUS', res.statusCode);
  res.on('data', (chunk) => process.stdout.write(chunk));
  res.on('end', () => console.log('\nEND')); 
});

req.on('error', (err) => {
  console.error('ERR', err.message);
});

req.end();
