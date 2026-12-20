import getRecordString from "./tools/getRecordString.js";
import { IntelHexRecordObject, IntelHexRecordType } from "./tools/parseRecord.js";

/**
 * Interface for the JSON representation of a Block.
 */
export interface BlockToJSON {
  /** The starting address of the block, as a hex string. */
  _address: string;
  /** The content of the block, as a base64 string. */
  _buffer: string;
}

/**
 * Represents a contiguous block of data in an Intel HEX file.
 */
export class Block {
  #address: number = 0;
  #tempArray: number[] = [];
  #buffer: Buffer | undefined;

  /**
   * The length of the data in the block.
   */
  get length(): number {
    return (this.#buffer?.length ?? this.#tempArray.length);
  }

  /**
   * The data buffer of the block.
   */
  get buffer():Buffer{
    return this.#buffer!;
  }


  *chunks(chunkSize = 256){
    if (!this.#buffer) {
      throw new Error('Buffer is not built, unable to assemble chunks');
    }
    if (!Number.isInteger(chunkSize) || chunkSize <= 0){
      throw new Error('chunkSize must be a positive integer');
    }

    const { length } = this.#buffer;


    for (let start = 0; start < length; start += chunkSize){
      const end = Math.min(start + chunkSize, length);
      yield {
        address: this.getAbsoluteAddressFromIndex(start),
        buffer: this.#buffer.subarray(start,end),
        isLast: (end === length)
      }
    }
  }

  /**
   * The starting address of the block.
   */
  get address():number{
    return this.#address;
  }

  /**
   * Creates a new Block instance.
   */
  constructor();
  /**
   * Creates a new Block instance from a JSON object.
   * @param blockJson - The JSON object to create the block from.
   */
  constructor(blockJson: BlockToJSON);
  constructor(blockJson?: BlockToJSON) {
    if (blockJson) {
      this.#address = parseInt(blockJson._address, 16) >>> 0;
      this.#buffer = Buffer.from(blockJson._buffer, 'base64');

      this.#tempArray.length = 0;
    }
  }

  /**
   * Converts the temporary array of data into a Buffer.
   * @private
   */
  #buildBuffer(): void {
    this.#buffer = Buffer.from(this.#tempArray!);
    this.#tempArray.length = 0;
  }

  /**
   * Checks if the given address is within the range of this block.
   * @param {number} address - The address to check.
   * @param {number} length - The data length to check.
   * @returns {number} True if the address is within the block, false otherwise.
   */
  #hasAddress(address:number, length:number):boolean{
    const a = address >>> 0;
    const l = (address + length) >>> 0;

    const hasAddress = a >= this.#address && a <= (this.#address + this.length);
    const hasEndAddress = l >= this.#address && l <= (this.#address + this.length);

    return (hasAddress && hasEndAddress);
  }

  /**
   * Calculates the absolute address from a byte index within the block.
   * @param {number} byteIndex - The byte index within the block.
   * @returns {number} The absolute address.
   */
  getAbsoluteAddressFromIndex(byteIndex:number):number{
    return (byteIndex + this.#address) >>> 0;
  }

  /**
   * Converts the block to an Intel HEX 386 Extended Linear Address block format.
   * @returns The Intel HEX string representation of the block.
   */
  getAsIntelHex386ExtendedLinearAddressBlock():string{
    if (!this.#buffer) { throw new Error ("Buffer is missing from block, cannot create intelhex386 document"); }
    let intelHex386Document = '';
    let cursorPosition = 0 >>> 0;

    const getCurrentAddress = () => (this.#address + cursorPosition) >>> 0;
    const getBytesRemaining = () => ((this.#address + this.length) - getCurrentAddress()) >>> 0;

    let firstPass = true;

    do{
      const currentAddress = getCurrentAddress();
      const bytesRemaining = getBytesRemaining();

      if (firstPass){
        intelHex386Document += getRecordString(currentAddress,IntelHexRecordType.ExtendedLinearAddress);
        firstPass = false;
      } else if (currentAddress % 0x10000 === 0){
        intelHex386Document += getRecordString(currentAddress,IntelHexRecordType.ExtendedLinearAddress);
      }

      const length = bytesRemaining >= 0x20 ? 0x20 : bytesRemaining;
      const data = [];
      for (let d = 0; d < length; d++){
        data.push(this.#buffer[cursorPosition++]);
      }

      intelHex386Document += getRecordString(currentAddress,IntelHexRecordType.Data,data);
    } while (getBytesRemaining() > 0)

  
    return intelHex386Document;
  }

  /**
   * Adds a record to the block.
   * @param {IntelHexRecordObject} record - The Intel HEX record to add.
   * @returns True if the record was added successfully, false otherwise.
   */
  addRecord(record: IntelHexRecordObject): boolean {
    const { address, type, data } = record;
    const currentAddress = () => this.#address + this.#tempArray!.length;


    switch (type) {
      case IntelHexRecordType.Data: {
        if (this.#tempArray!.length === 0) {
          this.#address += address;
        }
        this.#tempArray!.push(...data);
        break;
      }
      case IntelHexRecordType.EndOfFile: {
        this.#buildBuffer();
        break;
      }
      case IntelHexRecordType.ExtendedLinearAddress: {
        const ela = record.getExtendedLinearAddress()!;
        if (this.length === 0) {
          this.#address += ela;
        }
        if (ela !== currentAddress()) {
          this.#buildBuffer();
          return false;
        }
        break;
      }
    }

    return true;
  }

  /**
   * Reads data from the block.
   * @param {number} address - The starting address to read from.
   * @param {number} length - The number of bytes to read.
   * @returns A Buffer containing the read data, or null if the address is not in the block.
   */
  read(address:number,length:number):Buffer|null{
    if (!this.#hasAddress(address,length)) { return null; }
    const start = address - this.#address;
    const end = start + length;
    return this.#buffer!.subarray(start,end);
  }

  /**
   * Writes data to the block.
   * @param {number} address - The starting address to write to.
   * @param {Buffer} buffer - The data to write.
   * @returns {boolean} True if the write was successful, false otherwise.
   */
  write(address:number, buffer:Buffer):boolean{
    if (!this.#hasAddress(address,buffer.length)) { return false; }
    const start = address - this.#address;
    const end = start + buffer.length;
    buffer.copy(this.#buffer!, start);
    return true;
  }

  
  /**
   * Converts the block to a JSON object.
   * @returns The JSON representation of the block.
   * @private
   */
  private toJSON(): BlockToJSON {
    return {
      _address: this.#address.toString(16).padStart(8, "0"),
      _buffer: this.#buffer!.toString('base64')
    };
  }
}

