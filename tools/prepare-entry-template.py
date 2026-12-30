"""Prepare the two-page blank Word export used by entry-print.mjs.

Export assets/resources/entry-form.docx from Microsoft Word as PDF/A with
document properties, structure tags and markup disabled. Pass that local
PDF as the only argument. A new layout requires new field measurements.
"""
from hashlib import sha256
from pathlib import Path
from sys import argv

from pypdf import PdfReader, PdfWriter
from pypdf.generic import ArrayObject, DecodedStreamObject, NameObject


def prepare(export):
    assets = Path(__file__).resolve().parents[1] / "assets"
    edition = sha256((assets / "resources/entry-form.docx").read_bytes()).hexdigest()[:10]
    if edition != "404502f5ab":
        raise ValueError("Check the new Word layout and update the field coordinates first.")
    source = PdfReader(export)
    if len(source.pages) != 2 or any(
        float(p.mediabox.width) != 595.32 or float(p.mediabox.height) != 841.92
        or "/Annots" in p for p in source.pages
    ):
        raise ValueError("Expected the unfilled two-page A4 Word export.")
    # Keep Word's actual glyphs, vectors, line breaks and pagination. Copy
    # pages only, leaving out the export's document metadata and file IDs.
    out = PdfWriter()
    first, _ = [out.add_page(p) for p in source.pages]
    data = first.get_contents().get_data().replace(b"\r\n", b"\n")
    # Break the original drawing commands into four consecutive streams.
    # If a value wraps, the browser can move just the following rows down.
    cuts = [0]
    for edge in (b"521.5 533.71 0.47998 15.96 re\nf*\n",
                 b"521.5 485.11 0.47998 30.24 re\nf*\n",
                 b"68.064 450.79 102 0.72 re\nf*\n0.651 g\n"):
        if data.count(edge) != 1:
            raise ValueError("Word export differs from the measured table.")
        cuts.append(data.index(edge) + len(edge))
    cuts.append(len(data))
    streams = ArrayObject()
    for a, b in zip(cuts, cuts[1:]):
        block = data[a:b]
        if block.count(b"q\n") != block.count(b"Q\n") or not block:
            raise ValueError("Invalid Word drawing boundary.")
        stream = DecodedStreamObject()
        stream.set_data(block)
        streams.append(out._add_object(stream.flate_encode()))
    first[NameObject("/Contents")] = streams
    out.add_metadata({"/Title": "作品登记表", "/Subject": edition})
    out.write(assets / "pdf/entry-form.pdf")


if __name__ == "__main__":
    prepare(argv[1])
