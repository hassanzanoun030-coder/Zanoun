#!/usr/bin/env node

/**
 * Network Configuration Helper for Zanoun
 * Shows network information and confirms accessibility
 */

const os = require('os');

function getLocalIPAddress() {
  const interfaces = os.networkInterfaces();
  
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      // Skip internal and non-IPv4 addresses
      if (iface.family === 'IPv4' && !iface.internal) {
        return {
          interface: name,
          ip: iface.address
        };
      }
    }
  }
  
  return { interface: 'localhost', ip: '127.0.0.1' };
}

function displayNetworkInfo() {
  const localIP = getLocalIPAddress();
  
  console.log('\n');
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║          Zanoun - Network Access Information          ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
  console.log('\n');
  
  console.log('📍 Network Interface Information:');
  console.log(`   Interface: ${localIP.interface}`);
  console.log(`   Local IP: ${localIP.ip}`);
  console.log('\n');
  
  console.log('🌐 Access URLs:');
  console.log(`   Local Access:     http://localhost:3000`);
  console.log(`   Network Access:   http://${localIP.ip}:3000`);
  console.log('\n');
  
  console.log('📌 Instructions for Network Access:');
  console.log(`   1. Note your IP: ${localIP.ip}`);
  console.log(`   2. On other computers, open a browser`);
  console.log(`   3. Visit: http://${localIP.ip}:3000`);
  console.log('\n');
  
  console.log('⚠️  Important:');
  console.log('   • Both computers must be on the same network');
  console.log('   • Windows Firewall must allow port 3000');
  console.log('   • Run allow-network-access.bat (as Administrator) first');
  console.log('\n');
  
  console.log('═══════════════════════════════════════════════════════════\n');
}

// Export for use as module
module.exports = {
  getLocalIPAddress,
  displayNetworkInfo
};

// Run if executed directly
if (require.main === module) {
  displayNetworkInfo();
}
