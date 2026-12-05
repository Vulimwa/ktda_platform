"""finance app models."""
from django.contrib.gis.db import models
from django.core.validators import MinValueValidator
from django.db.models import F, Q

from ktda_platform.common import (
    Record,
    ZERO,
    check,
    currency,
    fk,
    kg,
    money,
    require,
)


class FarmerPayment(Record):
    """Payable plus settlement for one collection (assumption A10: no instalments)."""

    class Status(models.TextChoices):
        PENDING = "pending"
        PARTIAL = "partial"
        PAID = "paid"

    farmer = fk("farmers.Farmer", "payments")
    collection_record = models.OneToOneField(
        "leaf_collections.CollectionRecord", on_delete=models.PROTECT, related_name="payment")
    accrual_date = models.DateField()
    payment_date = models.DateField(null=True, blank=True)
    amount_due = money()
    amount_paid = money(default=ZERO)
    outstanding_amount = models.GeneratedField(
        expression=F("amount_due") - F("amount_paid"),
        output_field=models.DecimalField(max_digits=14, decimal_places=2), db_persist=True)
    currency = currency()
    status = models.CharField(
        max_length=8, choices=Status, default=Status.PENDING)
    channel_placeholder = models.CharField(max_length=60, blank=True)
    data_origin = models.CharField(max_length=20)

    class Meta(Record.Meta):
        indexes = [models.Index(fields=["farmer", "status"]),
                   models.Index(fields=["accrual_date"])]
        constraints = [
            check("ck_payment_bounds", Q(amount_paid__gte=0)
                  & Q(amount_paid__lte=F("amount_due"))),
            check("ck_payment_status",
                  Q(status="pending", amount_paid=0, payment_date__isnull=True)
                  | Q(status="partial", amount_paid__gt=0, amount_paid__lt=F("amount_due"), payment_date__isnull=False)
                  | Q(status="paid", amount_paid=F("amount_due"), payment_date__isnull=False)),
        ]

    def clean(self):
        require({"farmer": (self.collection_record.farmer_id == self.farmer_id,
                            "Payment farmer differs from collection farmer.")})


class TeaSale(Record):
    factory = fk("geography.Factory", "sales")
    tea_lot = fk("processing.TeaLot", "sales")
    sale_date = models.DateField()
    sales_channel = models.CharField(max_length=20)
    quantity_kg = kg()
    unit_price = money()
    currency = currency()
    gross_amount = money()
    selling_costs = money(default=ZERO)
    net_amount = models.GeneratedField(
        expression=F("gross_amount") - F("selling_costs"),
        output_field=models.DecimalField(max_digits=14, decimal_places=2), db_persist=True)
    data_origin = models.CharField(max_length=20)

    class Meta(Record.Meta):
        indexes = [models.Index(fields=["factory", "sale_date"])]
        constraints = [check("ck_sale_values", Q(quantity_kg__gt=0) & Q(unit_price__gte=0)
                             & Q(selling_costs__gte=0) & Q(selling_costs__lte=F("gross_amount")))]

    def clean(self):
        sold = sum(
            (s.quantity_kg for s in self.tea_lot.sales.exclude(pk=self.pk)), ZERO)
        require({"tea_lot": (self.tea_lot.factory_id == self.factory_id, "Lot belongs to another factory."),
                 "quantity_kg": (sold + self.quantity_kg <= self.tea_lot.quantity_kg, "Exceeds lot stock.")})


class ExportShipment(Record):
    """Export of tea already counted in `sale`: do NOT add export value to sales revenue."""

    sale = fk("finance.TeaSale", "exports")
    factory = fk("geography.Factory", "exports")
    shipment_date = models.DateField()
    destination_placeholder = models.CharField(max_length=80)
    quantity_kg = kg()
    unit_price = money()
    currency = currency("USD")
    gross_amount = money()
    fx_rate_to_kes = models.DecimalField(
        max_digits=12, decimal_places=6, validators=[MinValueValidator(ZERO)])
    fx_rate_basis = models.CharField(max_length=200)
    gross_amount_kes = money()
    status = models.CharField(max_length=20)

    class Meta(Record.Meta):
        constraints = [check("ck_export_values", Q(quantity_kg__gt=0) & Q(unit_price__gte=0)
                             & Q(fx_rate_to_kes__gt=0))]

    def clean(self):
        shipped = sum(
            (e.quantity_kg for e in self.sale.exports.exclude(pk=self.pk)), ZERO)
        require({"factory": (self.sale.factory_id == self.factory_id, "Factory differs from sale."),
                 "quantity_kg": (shipped + self.quantity_kg <= self.sale.quantity_kg, "Exceeds sold quantity.")})
