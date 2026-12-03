/**
 * Converts an unsigned integer to a hexadecimal string.
 * @param value - The unsigned integer to convert.
 * @param dataLength - The desired length of the hexadecimal string in bytes.
 * @returns The hexadecimal representation of the value.
 */
declare const fromUIntToHex: (value: number, dataLength: (1 | 2 | 3 | 4)) => string;
/**
 * A collection of conversion utility functions.
 */
declare const convert: {
    fromUIntToHex: typeof fromUIntToHex;
};
export default convert;
