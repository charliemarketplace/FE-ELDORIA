/** The two node:fs calls tests/painted-maps.test.ts uses (the project has no Node type package). */
declare module 'node:fs' {
  interface Bytes {
    toString(encoding: 'ascii', start: number, end: number): string;
    readUIntLE(offset: number, length: number): number;
    readUInt16LE(offset: number): number;
  }
  export function existsSync(path: URL): boolean;
  export function readFileSync(path: URL): Bytes;
  export function readFileSync(path: URL, encoding: 'utf8'): string;
}
