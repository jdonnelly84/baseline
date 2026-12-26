// The event reader is shared with the app; this is only how Node loads it (public/ in the project, docs/ once published).
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const f = [join(__dirname, '../public/events.js'), join(__dirname, '../docs/events.js')].find(existsSync);
module.exports = require(f);
