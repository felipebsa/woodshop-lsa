"""own columns on orders and notes from the office to the workshop

Revision ID: 0002
Revises: 0001
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = '0002'
down_revision = '0001'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('orders', sa.Column('custom', postgresql.JSONB(), server_default='{}', nullable=False))
    op.create_table(
        'memos',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('order_id', sa.Integer(), sa.ForeignKey('orders.id', ondelete='CASCADE')),
        sa.Column('customer_id', sa.Integer(), sa.ForeignKey('customers.id', ondelete='CASCADE')),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id')),
        sa.Column('text', sa.String(1000), nullable=False),
        sa.Column('seen', postgresql.JSONB(), server_default='[]', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('removed_at', sa.DateTime(timezone=True)),
    )
    for column in ('order_id', 'customer_id', 'removed_at'):
        op.create_index(f'ix_memos_{column}', 'memos', [column])


def downgrade() -> None:
    op.drop_table('memos')
    op.drop_column('orders', 'custom')
