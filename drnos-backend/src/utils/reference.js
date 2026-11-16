// Reference labels printed in the emails, e.g. DN-261106-7QK2 (order) or DN-C-261115-7QK2 (cancellation).
// Only a label: it is not stored anywhere, so it is not guaranteed unique forever.
const crypto = require('crypto');

const REF_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I, easy to read over the phone

function makeReference(date, prefix = 'DN') {
  const yymmdd = date.toISOString().slice(2, 10).replace(/-/g, '');
  let suffix = '';
  for (let i = 0; i < 4; i++) suffix += REF_CHARS[crypto.randomInt(REF_CHARS.length)];
  return `${prefix}-${yymmdd}-${suffix}`;
}

module.exports = { makeReference };
