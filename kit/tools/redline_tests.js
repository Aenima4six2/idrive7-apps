'use strict';

// Run tests in separate processes. Some install kit hooks, replace clocks or start timers.
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const files = fs.readdirSync(__dirname).filter((file) => /^test_redline_.*\.js$/.test(file));
files.push('test_car_gear.js', 'test_hud_claim.js', 'test_twin_dme.js');
for (const file of files.sort()) {
    console.log('\n' + file);
    const result = spawnSync(process.execPath, [path.join(__dirname, file)], { stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) process.exitCode = 1;
}
