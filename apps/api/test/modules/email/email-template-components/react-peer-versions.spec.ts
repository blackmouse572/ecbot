import { readFileSync, realpathSync } from 'fs';
import { createRequire } from 'module';
import { join, resolve } from 'path';

/**
 * React refuses to render when `react` and `react-dom` differ, even by a patch
 * version, and the email provider then swallows the error and sends nothing.
 * The email packages take `react-dom` as a peer, and pnpm does not apply the
 * root `overrides` to a peer the API never declares, so it can drift away from
 * `react`. The provider specs stub `renderTemplate`, so nothing else sees it.
 */
const API_ROOT = resolve(__dirname, '../../../..');

const versionSeenFrom = (consumerDir: string, pkg: string): string => {
    const requireFromConsumer = createRequire(join(consumerDir, 'noop.js'));
    const manifest = requireFromConsumer.resolve(`${pkg}/package.json`);

    return JSON.parse(readFileSync(manifest, 'utf8')).version;
};

describe('React peers of the email packages', () => {
    it.each(['@react-email/render', '@react-email/components', 'resend'])(
        '%s sees the same react and react-dom version',
        pkg => {
            const consumerDir = realpathSync(
                join(API_ROOT, 'node_modules', pkg)
            );

            expect(versionSeenFrom(consumerDir, 'react-dom')).toBe(
                versionSeenFrom(consumerDir, 'react')
            );
        }
    );
});
