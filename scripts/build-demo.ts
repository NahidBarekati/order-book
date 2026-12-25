// The demo page runs the real engine: this strips the types and writes it next to the page.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

const source = readFileSync(new URL('../src/order-book.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
mkdirSync(new URL('../docs/', import.meta.url), { recursive: true });
writeFileSync(new URL('../docs/order-book.js', import.meta.url), stripTypeScriptTypes(source, { mode: 'transform' }));
