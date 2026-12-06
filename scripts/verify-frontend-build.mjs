import { readdirSync } from 'node:fs';
import { join } from 'node:path';

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}
const disallowed = walk('dist').filter(path => /\.map$/i.test(path) || /(?:^|[\\/])(?:stats|bundle-stats)\.html$/i.test(path));
if (disallowed.length) throw new Error('Public build contains debugging artifacts: ' + disallowed.join(', '));
console.log('Public frontend build contains no source maps or bundle reports.');
