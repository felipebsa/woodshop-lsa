"""Arquivo e lixeira. Tirar de uso só marca o registro; apagar de verdade só acontece de dentro da lixeira.

Cada escolha da pessoa vira um grupo: o registro escolhido e o que saiu junto com ele. Restaurar devolve o grupo inteiro.
Um pedido em uso sempre tem o cliente em uso.
"""
import enum
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.clock import now
from app.models import Customer, Material, Offcut, Order, OrderFile, OrderMaterial, OrderStatus, Payment, Shelf


class ShelfType(enum.StrEnum):
    CUSTOMER = "customer"
    ORDER = "order"
    MATERIAL = "material"
    OFFCUT = "offcut"
    PAYMENT = "payment"
    FILE = "file"


# a ordem importa: quem leva outros junto vem antes
MODELS = {ShelfType.CUSTOMER: Customer, ShelfType.ORDER: Order, ShelfType.MATERIAL: Material, ShelfType.OFFCUT: Offcut, ShelfType.PAYMENT: Payment, ShelfType.FILE: OrderFile}
ARCHIVABLE = {ShelfType.CUSTOMER, ShelfType.ORDER, ShelfType.MATERIAL}
Items = list[tuple[ShelfType, int]]


def load(db: Session, items: Items) -> list[tuple[ShelfType, object]]:
    """Os registros pedidos, na ordem de MODELS. Um id que não existe recusa o pedido inteiro."""
    found = []
    for kind, model in MODELS.items():
        ids = {id for item_kind, id in items if item_kind == kind}
        if ids:
            rows = db.execute(select(model).where(model.id.in_(ids)).order_by(model.id)).scalars().all()
            if len(rows) != len(ids):
                raise HTTPException(404, "Este registro não existe mais.")
            found += [(kind, row) for row in rows]
    return found


def _put(row, shelf, group, root):
    row.shelf, row.shelved_at, row.shelf_group, row.shelf_root = shelf, now() if shelf else None, group, root


def shelve(db: Session, shelf: Shelf, items: Items) -> None:
    done = set()
    for kind, row in load(db, items):
        if row.shelf_group in done:
            continue  # já saiu junto com outro desta mesma escolha
        if shelf == Shelf.ARCHIVE and kind not in ARCHIVABLE:
            raise HTTPException(400, "Isto não pode ser arquivado.")
        if row.shelf == Shelf.ARCHIVE and shelf == Shelf.TRASH and row.shelf_root:  # do arquivo para a lixeira
            done.add(row.shelf_group)
            for model in MODELS.values():
                for other in db.execute(select(model).where(model.shelf_group == row.shelf_group)).scalars():
                    _put(other, shelf, other.shelf_group, other.shelf_root)
            continue
        if row.shelf:
            raise HTTPException(409, "Este registro já foi guardado. Atualize a página.")
        orders = []
        if kind == ShelfType.CUSTOMER:
            orders = db.execute(select(Order).where(Order.customer_id == row.id, Order.shelf.is_(None))).scalars().all()
        # um pedido em produção pode ir para o arquivo, porque quem escolheu foi ele; por tabela, junto com o cliente, não
        if shelf == Shelf.ARCHIVE and any(o.status == OrderStatus.ACTIVE for o in orders):
            raise HTTPException(409, f"{row.name} tem pedido em produção. Entregue ou arquive o pedido antes.")
        if kind == ShelfType.MATERIAL:
            needed = db.execute(
                select(func.count(Order.id.distinct())).join(OrderMaterial)
                .where(OrderMaterial.material_id == row.id, OrderMaterial.used < OrderMaterial.quantity, Order.status == OrderStatus.ACTIVE, Order.shelf.is_(None))
            ).scalar_one()
            if needed:
                raise HTTPException(409, f"{row.name} está em {needed} pedido(s) da fila. Tire de lá antes.")
        group = uuid4().hex
        done.add(group)
        for order in orders:
            _put(order, shelf, group, False)
        _put(row, shelf, group, True)
        db.flush()


def restore(db: Session, items: Items) -> None:
    rows = load(db, items)
    if any(not row.shelf or not row.shelf_root for _, row in rows):
        raise HTTPException(409, "Este registro já voltou. Atualize a página.")
    for group in [row.shelf_group for _, row in rows]:
        for model in MODELS.values():
            for other in db.execute(select(model).where(model.shelf_group == group)).scalars().all():
                _put(other, None, None, False)
                if model is Order and other.customer.shelf:
                    _bring_customer(db, other.customer)
                if model in (Payment, OrderFile):
                    order = db.get(Order, other.order_id)
                    if order.shelf:
                        raise HTTPException(409, "O pedido dele também está guardado. Restaure o pedido primeiro.")
        db.flush()


def _bring_customer(db: Session, customer: Customer) -> None:
    """O cliente volta sozinho. Os outros pedidos que saíram com ele continuam guardados, agora cada um por si."""
    for order in db.execute(select(Order).where(Order.shelf_group == customer.shelf_group, Order.shelf.is_not(None))).scalars():
        order.shelf_group, order.shelf_root = uuid4().hex, True
    _put(customer, None, None, False)


def purge(db: Session, items: Items | None = None) -> int:
    """Apaga de verdade o que está na lixeira. Sem itens, esvazia a lixeira. Retorna quantos precisaram ficar."""
    if items is None:
        rows = [(kind, row) for kind, model in MODELS.items() for row in db.execute(select(model).where(model.shelf == Shelf.TRASH, model.shelf_root)).scalars()]
    else:
        rows = load(db, items)
        if any(row.shelf != Shelf.TRASH or not row.shelf_root for _, row in rows):
            raise HTTPException(409, "Só dá para apagar o que está na lixeira.")
    ids = {kind: {row.id for item_kind, row in rows if item_kind == kind} for kind in MODELS}
    orders = ids[ShelfType.ORDER] | set(db.execute(select(Order.id).where(Order.customer_id.in_(ids[ShelfType.CUSTOMER]))).scalars())
    db.execute(delete(Payment).where(Payment.id.in_(ids[ShelfType.PAYMENT])))
    db.execute(delete(OrderFile).where(OrderFile.id.in_(ids[ShelfType.FILE])))
    db.execute(delete(Offcut).where(Offcut.id.in_(ids[ShelfType.OFFCUT])))
    db.execute(delete(Order).where(Order.id.in_(orders)))
    db.execute(delete(Customer).where(Customer.id.in_(ids[ShelfType.CUSTOMER])))
    # material usado em um pedido antigo faz parte do custo dele: fica
    kept = set(db.execute(select(OrderMaterial.material_id).where(OrderMaterial.material_id.in_(ids[ShelfType.MATERIAL]))).scalars())
    db.execute(delete(Material).where(Material.id.in_(ids[ShelfType.MATERIAL] - kept)))
    return len(kept)


def shelf_rows(db: Session, shelf: Shelf) -> list[dict]:
    found = []
    for kind, model in MODELS.items():
        for row in db.execute(select(model).where(model.shelf == shelf, model.shelf_root)).scalars():
            order = db.get(Order, row.order_id) if kind in (ShelfType.PAYMENT, ShelfType.FILE) else None
            name, detail = {
                ShelfType.CUSTOMER: lambda: (row.name, row.phone),
                ShelfType.ORDER: lambda: (row.title, row.customer.name),
                ShelfType.MATERIAL: lambda: (row.name, f"{row.stock.normalize():f} {row.unit}"),
                ShelfType.OFFCUT: lambda: (f"Sobra de {row.material.name}", f"{row.width} x {row.height} mm"),
                ShelfType.PAYMENT: lambda: (f"Recebimento de {order.title}", f"R$ {row.amount}".replace(".", ",")),
                ShelfType.FILE: lambda: (row.name, order.title),
            }[kind]()
            orders = 0
            if kind == ShelfType.CUSTOMER:
                orders = db.execute(select(func.count(Order.id)).where(Order.customer_id == row.id, Order.shelf_group == row.shelf_group)).scalar_one()
            found.append({"type": kind, "id": row.id, "name": name, "detail": detail, "orders": orders, "shelved_at": row.shelved_at})
    return sorted(found, key=lambda r: r["shelved_at"], reverse=True)
