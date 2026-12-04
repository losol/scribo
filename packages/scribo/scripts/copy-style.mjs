// The stylesheet cannot be re-exported like a module, so the build copies
// the one @eventuras/scribo-markdown ships, after that package's build.
import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(import.meta.resolve('@eventuras/scribo-markdown/style.css'));
mkdirSync(new URL('../dist/', import.meta.url), { recursive: true });
copyFileSync(source, new URL('../dist/scribo.css', import.meta.url));
