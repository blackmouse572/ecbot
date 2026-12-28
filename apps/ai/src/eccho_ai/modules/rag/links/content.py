from __future__ import annotations

from dataclasses import dataclass, field

from langchain_core.documents import Document

from eccho_ai.modules.rag.constants import LINK_TOO_MANY_ROWS


class LinkNotSharedError(ValueError):
    """The file asks the reader to sign in: it is not shared publicly."""


class LinkTooManyRowsError(ValueError):
    """More rows than a link may hold; keeps the count for the owner."""

    def __init__(self, rows: int):
        super().__init__(LINK_TOO_MANY_ROWS)
        self.rows = rows


@dataclass(frozen=True)
class LinkPart:
    """One tab of a spreadsheet, with the rows read from it."""

    name: str
    rows: int


@dataclass
class LinkContent:
    """What a shared link held, ready to embed."""

    provider: str
    title: str | None
    text: str
    documents: list[Document]
    parts: list[LinkPart] = field(default_factory=list)

    @property
    def rows(self) -> int:
        return sum(part.rows for part in self.parts)

    @property
    def words(self) -> int:
        return len(self.text.split())

    def summary(self) -> dict:
        """What the owner sees about the link: provider, tabs and size."""
        return {
            "provider": self.provider,
            "title": self.title,
            "parts": [{"name": part.name, "rows": part.rows} for part in self.parts],
            "rows": self.rows,
            "words": self.words,
        }
