"""Add country and country_code columns to clients table

Revision ID: 20261221_0005
Revises: 20261221_0004
Create Date: 2026-12-21 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261221_0005"
down_revision: Union[str, None] = "20261221_0004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "clients",
        sa.Column("country", sa.String(100), nullable=True, server_default="Australia"),
    )
    op.add_column(
        "clients",
        sa.Column("country_code", sa.String(2), nullable=True, server_default="AU"),
    )


def downgrade() -> None:
    op.drop_column("clients", "country_code")
    op.drop_column("clients", "country")
