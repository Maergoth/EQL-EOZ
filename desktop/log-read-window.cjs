'use strict';

// Retain a valid unfinished UTF-8 character for the next byte window. Invalid
// bytes still advance normally and use Buffer's existing replacement behavior.
function completeUtf8PrefixLength(buffer) {
    const length = buffer.length;
    if (!length) return 0;
    let lead = length - 1;
    while (lead > 0 && length - lead < 4 && (buffer[lead] & 0xc0) === 0x80) lead--;
    const first = buffer[lead];
    const expected = first >= 0xc2 && first <= 0xdf ? 2
        : first >= 0xe0 && first <= 0xef ? 3
        : first >= 0xf0 && first <= 0xf4 ? 4 : 0;
    const available = length - lead;
    if (!expected || available >= expected) return length;
    if (available > 1) {
        const second = buffer[lead + 1];
        if ((first === 0xe0 && second < 0xa0) || (first === 0xed && second >= 0xa0) ||
            (first === 0xf0 && second < 0x90) || (first === 0xf4 && second > 0x8f)) return length;
    }
    return lead;
}

async function readLogBytes(handle, { startOffset, length, maxBytes }) {
    if (!Number.isSafeInteger(startOffset) || startOffset < 0 ||
        !Number.isSafeInteger(length) || length < startOffset ||
        !Number.isSafeInteger(maxBytes) || maxBytes < 4) throw new RangeError('Invalid bounded log byte window.');
    const remaining = Math.min(maxBytes, length - startOffset);
    if (!remaining) return { bytesRead:0, text:'' };
    const buffer = Buffer.alloc(remaining);
    const result = await handle.read(buffer, 0, remaining, startOffset);
    const complete = completeUtf8PrefixLength(buffer.subarray(0, result.bytesRead));
    return { bytesRead:complete, text:buffer.subarray(0, complete).toString('utf8') };
}

module.exports = { completeUtf8PrefixLength, readLogBytes };
