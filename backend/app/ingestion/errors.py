"""Errors raised by the ingestion pipeline. Messages are safe to show to the user."""


class IngestionError(Exception):
    """Base class, so callers can catch every ingestion failure with one except clause."""


class UnsupportedFileTypeError(IngestionError):
    pass


class FileTooLargeError(IngestionError):
    pass


class EmptyFileError(IngestionError):
    pass


class TextExtractionError(IngestionError):
    pass


class ScannedPdfError(TextExtractionError):
    """The PDF has pages but no text layer; reading it would need OCR."""
