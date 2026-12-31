#!/usr/bin/env node
'use strict';

// Piping into `head`, `less` or any early-closing reader must not crash the CLI.
for (const stream of [process.stdout, process.stderr]) {
  stream.on('error', (err) => {
    if (err && (err.code === 'EPIPE' || err.code === 'ERR_STREAM_DESTROYED')) {
      process.exit(0);
    }
    throw err;
  });
}

const { main } = require('../src/cli');

main(process.argv.slice(2))
  .then((code) => {
    if (code) process.exitCode = code;
  })
  .catch((err) => {
    process.stderr.write(`lunarpack: ${err && err.message ? err.message : err}\n`);
    process.exitCode = 1;
  });
