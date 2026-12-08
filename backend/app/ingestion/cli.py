"""Inspect how a file is chunked.  Usage: python -m app.ingestion.cli <file> [--size N] [--overlap N]"""

import argparse
import sys
from pathlib import Path

from pydantic import ValidationError

from app.config import Settings
from app.ingestion.errors import IngestionError
from app.ingestion.pipeline import prepare_document


def main() -> int:
    parser = argparse.ArgumentParser(description="Show the chunks produced for a document.")
    parser.add_argument("file", type=Path)
    parser.add_argument("--size", type=int, default=800, help="chunk size in characters")
    parser.add_argument("--overlap", type=int, default=120, help="overlap in characters")
    parser.add_argument("--show", type=int, default=3, help="how many chunks to print")
    args = parser.parse_args()

    # Windows consoles often default to a legacy code page; force UTF-8 for document text.
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    try:
        settings = Settings(_env_file=None, chunk_size=args.size, chunk_overlap=args.overlap)
        document = prepare_document(args.file.name, args.file.read_bytes(), settings)
    except ValidationError as error:
        print(f"Error: {error.errors()[0]['msg']}")
        return 1
    except (IngestionError, OSError) as error:
        print(f"Error: {error}")
        return 1

    lengths = [len(chunk.text) for chunk in document.chunks]
    print(f"file         {document.filename} ({document.kind})")
    print(f"document_id  {document.document_id}")
    print(f"pages        {document.page_count}")
    print(f"chunks       {len(lengths)}  (size={args.size}, overlap={args.overlap})")
    print(f"chunk chars  min={min(lengths)}  max={max(lengths)}  avg={sum(lengths) // len(lengths)}")
    for chunk in document.chunks[: args.show]:
        print(f"\n--- chunk {chunk.index} | page {chunk.page} | {len(chunk.text)} chars | {chunk.chunk_id}")
        print(chunk.text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
