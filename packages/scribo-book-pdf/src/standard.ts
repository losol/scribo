// What makes a file PDF/X-4 beyond what is drawn in it: its version, its
// identifier, and metadata that says what it is.

import { PDFDict, type PDFDocument, PDFHexString, PDFName } from 'pdf-lib';

const xml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** 16 bytes as hex from a text: the same text, the same bytes. Not a secret. */
export function identifier(text: string): string {
  let out = '';
  for (let seed = 0; seed < 4; seed++) {
    let hash = (0x811c9dc5 ^ (seed * 0x9e3779b1)) >>> 0;
    for (let index = 0; index < text.length; index++) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    out += hash.toString(16).padStart(8, '0');
  }
  return out;
}

/** The metadata packet. `claim` adds the line that says the file is PDF/X-4. */
export function xmpPacket(about: {
  title: string;
  created: Date;
  id: string;
  claim: boolean;
}): string {
  const date = `${about.created.toISOString().slice(0, 19)}Z`;
  const uuid = about.id.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
  return [
    '<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>',
    '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
    ' <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    '  <rdf:Description rdf:about=""',
    '    xmlns:dc="http://purl.org/dc/elements/1.1/"',
    '    xmlns:xmp="http://ns.adobe.com/xap/1.0/"',
    '    xmlns:xmpMM="http://ns.adobe.com/xap/1.0/mm/"',
    '    xmlns:pdf="http://ns.adobe.com/pdf/1.3/"',
    '    xmlns:pdfxid="http://www.npes.org/pdfx/ns/id/">',
    `   <dc:title><rdf:Alt><rdf:li xml:lang="x-default">${xml(about.title)}</rdf:li></rdf:Alt></dc:title>`,
    `   <xmp:CreateDate>${date}</xmp:CreateDate>`,
    `   <xmp:ModifyDate>${date}</xmp:ModifyDate>`,
    `   <xmp:MetadataDate>${date}</xmp:MetadataDate>`,
    '   <xmp:CreatorTool>Scribo</xmp:CreatorTool>',
    '   <pdf:Producer>Scribo</pdf:Producer>',
    '   <pdf:Trapped>False</pdf:Trapped>',
    `   <xmpMM:DocumentID>uuid:${uuid}</xmpMM:DocumentID>`,
    `   <xmpMM:InstanceID>uuid:${uuid}</xmpMM:InstanceID>`,
    '   <xmpMM:VersionID>1</xmpMM:VersionID>',
    '   <xmpMM:RenditionClass>default</xmpMM:RenditionClass>',
    ...(about.claim ? ['   <pdfxid:GTS_PDFXVersion>PDF/X-4</pdfxid:GTS_PDFXVersion>'] : []),
    '  </rdf:Description>',
    ' </rdf:RDF>',
    '</x:xmpmeta>',
    '<?xpacket end="w"?>',
  ].join('\n');
}

/**
 * Writes what PDF/X-4 asks of the file itself: an identifier, `Trapped`, and
 * the metadata, not compressed, so a tool can read it without opening the file.
 */
export function writeStandard(
  doc: PDFDocument,
  about: { title: string; created: Date; claim: boolean }
) {
  const { context } = doc;
  const id = identifier(`${about.title}\n${about.created.toISOString()}\n${doc.getPageCount()}`);
  context.trailerInfo.ID = context.obj([PDFHexString.of(id), PDFHexString.of(id)]);
  context.lookup(context.trailerInfo.Info, PDFDict).set(PDFName.of('Trapped'), PDFName.of('False'));
  const packet = new TextEncoder().encode(xmpPacket({ ...about, id }));
  const metadata = context.stream(packet, { Type: 'Metadata', Subtype: 'XML' });
  doc.catalog.set(PDFName.of('Metadata'), context.register(metadata));
}

/**
 * PDF/X-4 is PDF 1.6. The writer always says 1.7, though nothing drawn here
 * is newer than 1.6, so the first line is put right in the bytes: the same
 * length, and nothing after it moves.
 */
export function asVersion16(bytes: Uint8Array): Uint8Array {
  const header = '%PDF-1.7';
  if ([...header].every((char, index) => bytes[index] === char.charCodeAt(0))) bytes[7] = 0x36;
  return bytes;
}
