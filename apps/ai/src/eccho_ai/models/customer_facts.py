from datetime import datetime
from typing import ClassVar
from uuid import UUID, uuid4

from sqlmodel import Field, SQLModel

from eccho_ai.utils.date_utils import get_current_time


class CustomerFacts(SQLModel, table=True):
    """Mirror of the customer_facts table ("Ghi nhớ") maintained by apps/api.

    Read only here, for the customer-context block; apps/api applies the
    classifier's `fact_changes` and staff edits.
    """

    __tablename__: ClassVar[str] = "customer_facts"

    id: UUID = Field(default_factory=uuid4, primary_key=True)
    workspace_id: UUID = Field(index=True)
    customer_id: UUID = Field(index=True)
    kind: str
    text: str
    source: str = Field(default="CLASSIFIER")
    source_message_id: UUID | None = Field(default=None)

    deleted: bool = Field(default=False)
    created_at: datetime = Field(default_factory=get_current_time)
    updated_at: datetime | None = Field(default=None)
    deleted_at: datetime | None = Field(default=None)
