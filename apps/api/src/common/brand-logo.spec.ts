import { readFileSync } from 'fs';
import { join } from 'path';

import * as api from './brand-logo';

/** TASK-19: the API's copy of the official logo must equal the one the apps use. */
describe('brand-logo copy', () => {
  it('matches packages/ui/src/brand-logo.ts', () => {
    const ui = readFileSync(
      join(__dirname, '../../../../packages/ui/src/brand-logo.ts'),
      'utf8',
    );
    for (const [name, value] of Object.entries(api)) {
      const m = ui.match(new RegExp(`export const ${name} =\\s*"([^"]+)"`));
      expect([name, m?.[1]]).toEqual([name, value]);
    }
  });
});
