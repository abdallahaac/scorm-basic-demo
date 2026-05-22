/**
 * src/zip.js
 *
 * General purpose:
 * Creates no-compression ZIP files in the browser.
 *
 * Pattern:
 * - ZipWriter is a small utility/service object.
 *
 * Relations:
 * - src/exporter.js uses ZipWriter to turn package file objects into a Blob.
 * - ZipWriter is intentionally unaware of SCORM, D2L, and page JSON.
 */

/**
 * Browser-side ZIP writer.
 */
export class ZipWriter {
	constructor() {
		this.crcTable = null;
	}

	/**
	 * Creates a ZIP Blob from file objects.
	 *
	 * @param {Array<{path: string, content: string|Uint8Array}>} files - Files to include.
	 * @returns {Blob} application/zip Blob.
	 */
	createBlob(files) {
		const encoder = new TextEncoder();
		const { dosDate, dosTime } = this.getDosDateTime(new Date());
		const localParts = [];
		const centralParts = [];
		let offset = 0;

		files.forEach((file) => {
			const nameBytes = encoder.encode(file.path);
			const dataBytes = typeof file.content === "string" ? encoder.encode(file.content) : file.content;
			const crc = this.crc32(dataBytes);
			const localHeader = this.localFileHeader({ nameBytes, dataBytes, crc, dosDate, dosTime });

			localParts.push(localHeader, dataBytes);
			centralParts.push(this.centralHeader({ nameBytes, dataBytes, crc, dosDate, dosTime, offset }));
			offset += localHeader.length + dataBytes.length;
		});

		const centralDirectoryOffset = offset;
		const centralDirectorySize = centralParts.reduce((sum, part) => sum + part.length, 0);
		const endRecord = this.endOfCentralDirectory(files.length, centralDirectorySize, centralDirectoryOffset);

		return new Blob([this.concat([...localParts, ...centralParts, endRecord])], {
			type: "application/zip",
		});
	}

	/**
	 * Creates a ZIP local file header.
	 *
	 * @param {object} options - Header inputs.
	 * @param {Uint8Array} options.nameBytes - UTF-8 file path.
	 * @param {Uint8Array} options.dataBytes - File data.
	 * @param {number} options.crc - CRC32 checksum.
	 * @param {number} options.dosDate - ZIP date field.
	 * @param {number} options.dosTime - ZIP time field.
	 * @returns {Uint8Array} Header bytes.
	 */
	localFileHeader({ nameBytes, dataBytes, crc, dosDate, dosTime }) {
		const header = new Uint8Array(30 + nameBytes.length);
		const view = new DataView(header.buffer);
		view.setUint32(0, 0x04034b50, true);
		view.setUint16(4, 20, true);
		view.setUint16(6, 0, true);
		view.setUint16(8, 0, true);
		view.setUint16(10, dosTime, true);
		view.setUint16(12, dosDate, true);
		view.setUint32(14, crc, true);
		view.setUint32(18, dataBytes.length, true);
		view.setUint32(22, dataBytes.length, true);
		view.setUint16(26, nameBytes.length, true);
		view.setUint16(28, 0, true);
		header.set(nameBytes, 30);
		return header;
	}

	/**
	 * Creates a ZIP central directory header.
	 *
	 * @param {object} options - Header inputs.
	 * @param {Uint8Array} options.nameBytes - UTF-8 file path.
	 * @param {Uint8Array} options.dataBytes - File data.
	 * @param {number} options.crc - CRC32 checksum.
	 * @param {number} options.dosDate - ZIP date field.
	 * @param {number} options.dosTime - ZIP time field.
	 * @param {number} options.offset - Matching local header offset.
	 * @returns {Uint8Array} Header bytes.
	 */
	centralHeader({ nameBytes, dataBytes, crc, dosDate, dosTime, offset }) {
		const header = new Uint8Array(46 + nameBytes.length);
		const view = new DataView(header.buffer);
		view.setUint32(0, 0x02014b50, true);
		view.setUint16(4, 20, true);
		view.setUint16(6, 20, true);
		view.setUint16(8, 0, true);
		view.setUint16(10, 0, true);
		view.setUint16(12, dosTime, true);
		view.setUint16(14, dosDate, true);
		view.setUint32(16, crc, true);
		view.setUint32(20, dataBytes.length, true);
		view.setUint32(24, dataBytes.length, true);
		view.setUint16(28, nameBytes.length, true);
		view.setUint16(30, 0, true);
		view.setUint16(32, 0, true);
		view.setUint16(34, 0, true);
		view.setUint16(36, 0, true);
		view.setUint32(38, 0, true);
		view.setUint32(42, offset, true);
		header.set(nameBytes, 46);
		return header;
	}

	/**
	 * Creates the final ZIP directory footer.
	 *
	 * @param {number} fileCount - Number of files.
	 * @param {number} centralDirectorySize - Central directory byte length.
	 * @param {number} centralDirectoryOffset - Central directory byte offset.
	 * @returns {Uint8Array} End record bytes.
	 */
	endOfCentralDirectory(fileCount, centralDirectorySize, centralDirectoryOffset) {
		const record = new Uint8Array(22);
		const view = new DataView(record.buffer);
		view.setUint32(0, 0x06054b50, true);
		view.setUint16(4, 0, true);
		view.setUint16(6, 0, true);
		view.setUint16(8, fileCount, true);
		view.setUint16(10, fileCount, true);
		view.setUint32(12, centralDirectorySize, true);
		view.setUint32(16, centralDirectoryOffset, true);
		view.setUint16(20, 0, true);
		return record;
	}

	/**
	 * Concatenates byte chunks.
	 *
	 * @param {Uint8Array[]} parts - Byte arrays.
	 * @returns {Uint8Array} Combined bytes.
	 */
	concat(parts) {
		const output = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
		let offset = 0;
		parts.forEach((part) => {
			output.set(part, offset);
			offset += part.length;
		});
		return output;
	}

	/**
	 * Converts a Date into ZIP DOS date/time fields.
	 *
	 * @param {Date} date - Timestamp.
	 * @returns {{dosDate: number, dosTime: number}} ZIP timestamp fields.
	 */
	getDosDateTime(date) {
		const year = Math.max(date.getFullYear(), 1980);
		return {
			dosDate: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
			dosTime: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
		};
	}

	/**
	 * Calculates a CRC32 checksum.
	 *
	 * @param {Uint8Array} bytes - File bytes.
	 * @returns {number} Unsigned CRC32 checksum.
	 */
	crc32(bytes) {
		if (!this.crcTable) this.crcTable = this.createCrcTable();
		let crc = 0xffffffff;
		for (let index = 0; index < bytes.length; index += 1) {
			crc = (crc >>> 8) ^ this.crcTable[(crc ^ bytes[index]) & 0xff];
		}
		return (crc ^ 0xffffffff) >>> 0;
	}

	/**
	 * Builds the CRC lookup table.
	 *
	 * @returns {Uint32Array} CRC table.
	 */
	createCrcTable() {
		const table = new Uint32Array(256);
		for (let index = 0; index < 256; index += 1) {
			let value = index;
			for (let bit = 0; bit < 8; bit += 1) {
				value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
			}
			table[index] = value >>> 0;
		}
		return table;
	}
}

export const zipWriter = new ZipWriter();
export const createZipBlob = (files) => zipWriter.createBlob(files);
