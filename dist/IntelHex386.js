import { Block } from "./Block.js";
import convert from "./tools/convert.js";
import getRecordString from "./tools/getRecordString.js";
import parseRecord, { IntelHexRecordType } from "./tools/parseRecord.js";
/**
 * Represents an Intel HEX 386 file.
 */
export default class IntelHex386 {
    header = [];
    #blocks = [new Block()];
    constructor(intelHex386) {
        if (typeof intelHex386 === 'object') {
            this.header = intelHex386.header;
            this.#blocks = intelHex386.blocks.map(b => new Block(b));
        }
        else {
            const intelHex386Lines = intelHex386.split(/\r?\n/g);
            const records = [];
            for (const line of intelHex386Lines) {
                if (line[0] === ":") {
                    records.push(parseRecord(line));
                }
                else {
                    this.header.push(line);
                }
            }
            const getCurrentBlock = () => this.#blocks[this.#blocks.length - 1];
            const addBlock = (record) => {
                this.#blocks.push(new Block());
                getCurrentBlock().addRecord(record);
            };
            for (const record of records) {
                const addRecord = getCurrentBlock().addRecord(record);
                if (!addRecord && record.type !== IntelHexRecordType.EndOfFile) {
                    addBlock(record);
                }
            }
        }
    }
    ;
    /**
     * Reads data from the specified address.
     * @param address - The address to read from (can be a number or a hex string).
     * @param length - The number of bytes to read.
     * @returns A Buffer containing the data.
     */
    read(address, length) {
        if (typeof address === "string") {
            address = parseInt(address, 16) >>> 0;
        }
        for (const block of this.#blocks) {
            const buffer = block.read(address, length);
            if (buffer) {
                return buffer;
            }
        }
        throw new Error(`IntelHex386.read - address or length not appropriate : ${convert.fromUIntToHex(address, 4)}`);
    }
    /**
     * Writes data to the specified address.
     * @param address - The address to write to (can be a number or a hex string).
     * @param buffer - The data to write.
     * @returns True if the write was successful.
     */
    write(address, buffer) {
        if (typeof address === "string") {
            address = parseInt(address, 16) >>> 0;
        }
        for (const block of this.#blocks) {
            const result = block.write(address, buffer);
            if (result) {
                return result;
            }
        }
        throw new Error(`IntelHex386.write - address or length not appropriate : ${convert.fromUIntToHex(address, 4)}`);
    }
    /**
     * Finds the absolute address from a block index and a byte index.
     * @param blockIndex - The index of the block.
     * @param byteIndex - The index of the byte within the block.
     * @returns The absolute address.
     */
    findAbsoluteAddress(blockIndex, byteIndex) {
        return this.#blocks[blockIndex].getAbsoluteAddressFromIndex(byteIndex);
    }
    /**
     * Searches for a value in the blocks using a callback function.
     * @param callback - The function to execute for each block. It receives the block's buffer and should return a value if found, or null otherwise.
     * @returns A `FindInBlocksResult` object if the value is found, or null otherwise.
     */
    findInBlocks(callback) {
        for (let b = 0; b < this.#blocks.length; b++) {
            const result = callback(this.#blocks[b].buffer);
            if (result !== null) {
                return {
                    index: b,
                    address: this.#blocks[b].address,
                    result
                };
            }
        }
        return null;
    }
    /** ## clone
     * ---
     *
     * Clone this intelHex386 file, no associations, completely clean clone.
     */
    clone() {
        const thisJson = JSON.stringify(this);
        const parsedJSON = JSON.parse(thisJson);
        return new IntelHex386(parsedJSON);
    }
    /**
     * Converts the object to an Intel HEX 386 document string.
     * @returns The Intel HEX 386 document as a string.
     */
    toIntelHex386Document() {
        let intelHex386Document = this.header.join('\r\n');
        for (const block of this.#blocks) {
            intelHex386Document += block.getAsIntelHex386ExtendedLinearAddressBlock();
        }
        intelHex386Document += getRecordString(0, IntelHexRecordType.EndOfFile);
        return intelHex386Document;
    }
    /**
     * Converts the data to a single binary Buffer.
     * @returns A Buffer containing the concatenated data from all blocks.
     */
    toBinary() {
        return Buffer.concat(this.#blocks.map(b => b.buffer));
    }
    /**
     * Converts the object to its JSON representation.
     * @returns The JSON representation of the object.
     * @private
     */
    toJSON() {
        return {
            header: this.header,
            blocks: this.#blocks
        };
    }
}
