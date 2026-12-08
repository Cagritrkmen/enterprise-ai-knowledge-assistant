import pytest

from app.ingestion.chunking import chunk_pages, split_text
from app.ingestion.models import PageText

SENTENCES = [f"Sentence number {i} explains rule {i} of the policy." for i in range(1, 41)]
TEXT = " ".join(SENTENCES)


def test_short_text_is_one_chunk() -> None:
    assert split_text("A short note.", chunk_size=200, overlap=20) == ["A short note."]


def test_empty_text_gives_no_chunks() -> None:
    assert split_text("   \n ", chunk_size=200, overlap=20) == []


def test_chunks_never_exceed_chunk_size() -> None:
    pieces = split_text(TEXT, chunk_size=200, overlap=40)

    assert len(pieces) > 5
    assert all(len(piece) <= 200 for piece in pieces)


def test_chunks_end_at_sentence_boundaries() -> None:
    pieces = split_text(TEXT, chunk_size=200, overlap=40)

    assert all(piece.endswith(".") for piece in pieces)


def test_hard_wrapped_lines_do_not_end_a_chunk_mid_sentence() -> None:
    wrapped = TEXT.replace(" explains ", "\nexplains ")

    pieces = split_text(wrapped, chunk_size=200, overlap=40)

    assert all(piece.endswith(".") for piece in pieces)


def test_chunks_start_at_word_boundaries() -> None:
    pieces = split_text(TEXT, chunk_size=200, overlap=40)
    words = set(TEXT.split())

    assert all(piece.split()[0] in words for piece in pieces)


def test_neighbouring_chunks_share_a_whole_sentence() -> None:
    pieces = split_text(TEXT, chunk_size=200, overlap=60)

    for previous, current in zip(pieces, pieces[1:]):
        first_sentence = current.split(". ")[0] + "."
        assert first_sentence in SENTENCES
        assert previous.endswith(first_sentence)


def test_sentence_longer_than_the_overlap_is_not_repeated() -> None:
    pieces = split_text(TEXT, chunk_size=200, overlap=40)

    assert " ".join(pieces) == TEXT


def test_chunks_start_at_sentence_starts() -> None:
    pieces = split_text(TEXT, chunk_size=200, overlap=60)

    assert all(piece.startswith("Sentence number") for piece in pieces)


def test_one_overlong_sentence_is_cut_at_a_space() -> None:
    sentence = " ".join(["word"] * 100) + "."

    pieces = split_text(sentence, chunk_size=120, overlap=20)

    assert all(len(piece) <= 120 for piece in pieces)
    assert all(not piece.startswith("ord") and not piece.endswith("wor") for piece in pieces)
    assert " ".join(pieces) == sentence


def test_no_overlap_when_overlap_is_zero() -> None:
    pieces = split_text(TEXT, chunk_size=200, overlap=0)

    assert " ".join(pieces) == TEXT


def test_every_sentence_is_complete_in_some_chunk() -> None:
    pieces = split_text(TEXT, chunk_size=200, overlap=60)

    for sentence in SENTENCES:
        assert any(sentence in piece for piece in pieces), sentence


def test_long_text_without_spaces_is_cut_at_the_limit() -> None:
    pieces = split_text("x" * 450, chunk_size=200, overlap=0)

    assert [len(piece) for piece in pieces] == [200, 200, 50]


@pytest.mark.parametrize(("size", "overlap"), [(0, 0), (100, -1), (100, 51)])
def test_invalid_settings_are_rejected(size: int, overlap: int) -> None:
    with pytest.raises(ValueError):
        split_text(TEXT, chunk_size=size, overlap=overlap)


def test_chunk_pages_keeps_page_numbers_and_running_index() -> None:
    pages = [PageText(1, TEXT), PageText(2, ""), PageText(3, "Final page text.")]

    chunks = chunk_pages("doc123", pages, chunk_size=300, overlap=50)

    assert [chunk.index for chunk in chunks] == list(range(len(chunks)))
    assert {chunk.page for chunk in chunks} == {1, 3}
    assert chunks[-1].page == 3
    assert chunks[-1].text == "Final page text."
    assert all(chunk.document_id == "doc123" for chunk in chunks)


def test_chunk_ids_are_deterministic_and_unique() -> None:
    pages = [PageText(1, TEXT)]

    first = chunk_pages("doc123", pages, chunk_size=300, overlap=50)
    second = chunk_pages("doc123", pages, chunk_size=300, overlap=50)
    other = chunk_pages("doc999", pages, chunk_size=300, overlap=50)

    assert [c.chunk_id for c in first] == [c.chunk_id for c in second]
    assert len({c.chunk_id for c in first}) == len(first)
    assert first[0].chunk_id != other[0].chunk_id
