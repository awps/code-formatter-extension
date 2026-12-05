import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

// Chrome refuses to inject a script that contains Unicode "noncharacters"
// (U+FFFF, U+FFFE, U+FDD0-U+FDEF): "It isn't UTF-8 encoded". One such literal
// in any source file ends up in content.min.js and silently breaks the whole
// extension. Write them as escapes (\uFFFF) instead.
const NONCHARACTERS = /[\uFDD0-\uFDEF\uFFFE\uFFFF]/;

function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap(name => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return sourceFiles(path);
        return /\.(ts|tsx|css|html|json)$/.test(name) ? [path] : [];
    });
}

test('source files contain no literal Unicode noncharacters', () => {
    const offenders = sourceFiles(join(__dirname, '..', 'src'))
        .filter(path => NONCHARACTERS.test(readFileSync(path, 'utf8')));
    expect(offenders).toEqual([]);
});
