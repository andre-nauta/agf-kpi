/**
 * Gzip-ondersteuning voor KPI-data bestanden.
 *
 * Gebruikt de ingebouwde CompressionStream/DecompressionStream API van de
 * browser (geen externe library). Oudere browsers zonder deze API vallen
 * automatisch terug op gewone (leesbare) JSON.
 */

/** Geeft aan of deze omgeving gzip kan comprimeren én decomprimeren. */
export function gzipAvailable(): boolean {
  return (
    typeof CompressionStream !== 'undefined' &&
    typeof DecompressionStream !== 'undefined'
  );
}

/** Lees een ReadableStream van bytes volledig in als Uint8Array. */
async function streamToBytes(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.length;
    }
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/** Comprimeer een tekststring naar gzip-bytes. */
export async function gzipString(text: string): Promise<Uint8Array> {
  const cs = new CompressionStream('gzip');
  const stream = new Blob([text]).stream().pipeThrough(cs);
  return streamToBytes(stream);
}

/** Decomprimeer gzip-bytes naar een tekststring. */
export async function gunzipToString(bytes: Uint8Array): Promise<string> {
  const ds = new DecompressionStream('gzip');
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  const out = await streamToBytes(stream);
  return new TextDecoder().decode(out);
}

/** Herken gzip aan het magic number (1f 8b), onafhankelijk van de bestandsnaam. */
export function isGzip(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}
