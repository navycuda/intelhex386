# intelhex386

A lightweight, zero-dependency TypeScript/ESM library for parsing, inspecting, editing, streaming, and serializing Intel HEX 386 (`I32HEX`) files in Node.js.

## Features

- **Full 32-bit unsigned addressing** (`0x00000000`–`0xFFFFFFFF`) via Extended Linear Address (`04`) records.
- **Contiguous block grouping** across 64 KB Extended Linear Address boundaries.
- **Header preservation** for non-record lines (comments, metadata, custom headers) in `.hex` files.
- **Address-based reads and writes** accepting numeric or hex-string addresses.
- **Zero-copy block & chunk generators** (`iterateBlocks()` and `block.chunks(chunkSize)`) for streaming images to embedded targets.
- **Cloning & JSON round-tripping** via `clone()` and `JSON.stringify()`.
- **Zero runtime dependencies**, written in TypeScript with bundled `.d.ts` declarations.

## Installation

```bash
npm install intelhex386
```

> **Note:** `intelhex386` is an ES module (`"type": "module"`) targeting Node.js `>= 14.0.0`.

## Quick Start

### Parse, Read, Modify, and Save

```ts
import fs from 'node:fs';
import IntelHex386 from 'intelhex386';

const raw = fs.readFileSync('firmware.hex', 'utf8');
const hex = new IntelHex386(raw);

// Read 16 bytes starting at 0x08000000 (number or hex string)
const bytes = hex.read(0x08000000, 16);
console.log(bytes);

// Overwrite bytes at an address inside an existing block
hex.write('08000000', Buffer.from([0xde, 0xad, 0xbe, 0xef]));

// Serialize back to an Intel HEX 386 string (preserving header lines)
const updated = hex.toIntelHex386Document();
fs.writeFileSync('firmware-modified.hex', updated, 'utf8');
```

### Stream Blocks and Fixed-Size Chunks

Use `iterateBlocks()` and `block.chunks(chunkSize)` to stream contiguous memory regions in fixed-size slices without copying data:

```ts
import fs from 'node:fs';
import IntelHex386 from 'intelhex386';

const hex = new IntelHex386(fs.readFileSync('firmware.hex', 'utf8'));

for (const block of hex.iterateBlocks()) {
  console.log(
    `Block 0x${block.address.toString(16).padStart(8, '0')} (${block.length} bytes)`
  );

  for (const { address, buffer, isLast } of block.chunks(256)) {
    // Send chunk to target device, compute checksums, etc.
    if (isLast) {
      console.log(
        `  Final chunk at 0x${address.toString(16).padStart(8, '0')} (${buffer.length} bytes)`
      );
    }
  }
}
```

### Search Across Blocks

```ts
const needle = Buffer.from([0x12, 0x34, 0x56, 0x78]);

const match = hex.findInBlocks((buffer) => {
  const offset = buffer.indexOf(needle);
  return offset !== -1 ? offset : null;
});

if (match) {
  const absoluteAddress = hex.findAbsoluteAddress(match.index, match.result);
  console.log(`Found at 0x${absoluteAddress.toString(16).padStart(8, '0')}`);
}
```

### Clone or Serialize to JSON

```ts
// Independent deep copy
const copy = hex.clone();

// Manual JSON round-trip
const json = JSON.stringify(hex);
const restored = new IntelHex386(JSON.parse(json));
```

## API Reference

### `IntelHex386` (default export)

#### `new IntelHex386(source: string | IntelHex386ToJSON)`
Parses an Intel HEX 386 document string or restores an instance from a previously serialized `IntelHex386ToJSON` object.

- Lines starting with `:` are parsed as Intel HEX records.
- All other lines are preserved in `header`.

#### `header: string[]`
Array of non-record lines captured from the input file. Re-emitted at the start of `toIntelHex386Document()`.

#### `read(address: number | string, length: number): Buffer`
Reads `length` bytes starting at `address` (unsigned 32-bit number or hex string such as `'08000000'` or `'0x08000000'`).

- Returns a zero-copy `Buffer.subarray()` view into the underlying block buffer.
- Throws an `Error` if the requested range does not fall within any block.

#### `write(address: number | string, buffer: Buffer): boolean`
Copies `buffer` into the matching block starting at `address`.

- Returns `true` on success.
- Throws an `Error` if the range does not fit within an existing block.

#### `*iterateBlocks(): Generator<Block>`
Yields each contiguous `Block` in file order.

#### `findInBlocks<T>(callback: (buffer: Buffer) => T | null): FindInBlocksResult<T> | null`
Runs `callback` against each block's `Buffer` in order and returns the first non-`null` result as `{ index, address, result }`, or `null` if no block matched.

#### `findAbsoluteAddress(blockIndex: number, byteIndex: number): number`
Converts a `(blockIndex, byteIndex)` pair into an unsigned 32-bit absolute address.

#### `clone(): IntelHex386`
Returns a completely independent deep copy of the `IntelHex386` instance.

#### `toIntelHex386Document(): string`
Serializes `header`, all blocks (with Extended Linear Address `04` records and 32-byte `00` Data records), and the trailing End of File (`01`) record into an Intel HEX 386 string.

#### `toBinary(): Buffer`
Concatenates all block buffers into a single `Buffer` (note: address gaps between blocks are not padded).

---

### `Block`

Each contiguous region yielded by `iterateBlocks()` is a `Block` instance with the following properties and methods:

| Member | Type / Signature | Description |
| --- | --- | --- |
| `address` | `number` | Unsigned 32-bit starting address of the block. |
| `length` | `number` | Length of the block in bytes. |
| `buffer` | `Buffer` | Underlying data buffer for the block. |
| `chunks(chunkSize = 256)` | `Generator<{ address: number; buffer: Buffer; isLast: boolean }>` | Yields zero-copy `subarray()` slices of at most `chunkSize` bytes with their absolute unsigned 32-bit `address` and an `isLast` flag. Throws if `chunkSize` is not a positive integer. |
| `read(address, length)` | `Buffer \| null` | Returns a `subarray()` view if the range is inside this block, otherwise `null`. |
| `write(address, buffer)` | `boolean` | Copies `buffer` into this block if the range fits, returning `true` or `false`. |
| `getAbsoluteAddressFromIndex(byteIndex)` | `number` | Returns `(this.address + byteIndex) >>> 0`. |
| `getAsIntelHex386ExtendedLinearAddressBlock()` | `string` | Serializes this single block as Intel HEX 386 records. |

---

### Exported TypeScript Interfaces

```ts
export interface IntelHex386ToJSON {
  header: string[];
  blocks: BlockToJSON[];
}

export interface FindInBlocksResult<T> {
  index: number;
  address: number;
  result: T;
}
```

## Supported Intel HEX Record Types

| Code | Record Type | Support |
| --- | --- | --- |
| `00` | Data | Supported |
| `01` | End of File | Supported |
| `04` | Extended Linear Address (upper 16 bits) | Supported |

Contiguous data across 64 KB Extended Linear Address boundaries is merged into a single `Block`. A non-contiguous Extended Linear Address starts a new `Block`.

## License

Licensed under the [AGPL-3.0](LICENSE) License.
