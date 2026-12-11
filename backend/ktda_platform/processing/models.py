"""processing app models."""
from django.contrib.gis.db import models
from django.db.models import F, Q, Sum

from ktda_platform.common import (
    Record,
    check,
    fk,
    kg,
    require,
    unique,
)


class ProcessingBatch(Record):
    factory = fk("geography.Factory", "batches")
    processing_start_date = models.DateField()
    processing_end_date = models.DateField(null=True, blank=True)
    green_leaf_input_kg = kg()
    green_leaf_processed_kg = kg()
    adjustment_reason = models.CharField(max_length=255, blank=True)
    status = models.CharField(max_length=20)

    class Meta(Record.Meta):
        verbose_name_plural = "processing batches"
        indexes = [models.Index(fields=["factory", "processing_start_date"])]
        constraints = [
            check("ck_batch_processed", Q(green_leaf_processed_kg__gte=0)
                  & Q(green_leaf_processed_kg__lte=F("green_leaf_input_kg"))),
            check("ck_batch_dates", Q(processing_end_date__isnull=True)
                  | Q(processing_end_date__gte=F("processing_start_date"))),
        ]


class ProductionRecord(Record):
    """Made-tea output; never interchangeable with green-leaf weight."""

    batch = fk("processing.ProcessingBatch", "outputs")
    factory = fk("geography.Factory", "production_records")
    production_date = models.DateField()
    made_tea_output_kg = kg()
    process_loss_kg = kg()

    class Meta(Record.Meta):
        indexes = [models.Index(fields=["factory", "production_date"])]
        constraints = [check("ck_production_weights", Q(
            made_tea_output_kg__gte=0) & Q(process_loss_kg__gte=0))]

    def clean(self):
        require({"factory": (self.batch.factory_id == self.factory_id, "Factory differs from batch."),
                 "made_tea_output_kg": (self.made_tea_output_kg <= self.batch.green_leaf_processed_kg,
                                        "Output exceeds processed leaf.")})


class TeaLot(Record):
    factory = fk("geography.Factory", "tea_lots")
    lot_date = models.DateField()
    quantity_kg = kg()
    status = models.CharField(max_length=20)

    class Meta(Record.Meta):
        constraints = [check("ck_lot_quantity", Q(quantity_kg__gt=0))]


class TeaLotAllocation(Record):
    tea_lot = fk("processing.TeaLot", "allocations")
    production_record = fk("processing.ProductionRecord", "lot_allocations")
    allocated_kg = kg()

    class Meta(Record.Meta):
        constraints = [
            unique("uq_lot_production", "tea_lot", "production_record"),
            check("ck_allocation_quantity", Q(allocated_kg__gt=0)),
        ]

    def clean(self):
        allocated = self.tea_lot.allocations.exclude(pk=self.pk).aggregate(
            total=Sum("allocated_kg")
        )["total"] or ZERO
        require({"production_record": (self.production_record.factory_id == self.tea_lot.factory_id,
                                       "Lot and production belong to different factories."),
                 "allocated_kg": (allocated + self.allocated_kg <= self.tea_lot.quantity_kg,
                                  "Allocations exceed the available tea lot quantity.")})
