"""leaf_collections app models."""
from django.contrib.gis.db import models
from django.db.models import F, Q, Sum

from ktda_platform.common import (
    Record,
    check,
    currency,
    fk,
    kg,
    money,
    require,
    unique,
)


class CollectionRecord(Record):
    """One farmer delivery. buying_centre/factory are snapshots at delivery time."""

    class Status(models.TextChoices):
        DRAFT = "draft"
        RECORDED = "recorded"
        VERIFIED = "verified"
        VOIDED = "voided"

    farmer = fk("farmers.Farmer", "collections")
    buying_centre = fk("geography.BuyingCentre", "collections")
    factory = fk("geography.Factory", "collections")
    trip = fk("logistics.VehicleTrip", "collections")
    collection_date = models.DateField()
    collection_time = models.TimeField(null=True, blank=True)
    green_leaf_kg = kg()
    farmer_rate_per_kg = money()
    currency = currency()
    gross_amount = money()
    status = models.CharField(
        max_length=10, choices=Status, default=Status.DRAFT)
    data_origin = models.CharField(max_length=20)
    recorded_by = fk("accounts.User", "recorded_collections",
                     null=True, blank=True)

    class Meta(Record.Meta):
        indexes = [
            models.Index(fields=["farmer", "collection_date"]),
            models.Index(fields=["buying_centre", "collection_date"]),
            models.Index(fields=["factory", "collection_date"]),
            models.Index(fields=["trip", "buying_centre"]),
        ]
        constraints = [
            unique("uq_farmer_trip", "farmer", "trip",
                   condition=~Q(status="voided")),
            check("ck_collection_weight", Q(green_leaf_kg__gt=0)),
            check("ck_collection_money", Q(farmer_rate_per_kg__gte=0)
                  & Q(gross_amount__gte=0)),
        ]

    def clean(self):
        """Run on creation; do not re-run on old rows after a transfer."""
        require({
            "buying_centre": (not self._state.adding or self.farmer.buying_centre_id == self.buying_centre_id,
                              "Farmer is not assigned to this centre."),
            "buying_centre_route": (
                not self._state.adding
                or self.trip.route.stops.filter(pk=self.buying_centre_id).exists(),
                "The collection centre is not a stop on the assigned trip route.",
            ),
            "factory": (self.trip.factory_id == self.factory_id, "Factory differs from the trip's factory."),
            "collection_date": (self.collection_date == self.trip.trip_date, "Date differs from trip date."),
            "farmer": (not self._state.adding or self.farmer.status == "active",
                       "Collections require an active registered farmer."),
            "trip": (not self._state.adding or self.trip.status in {"in_progress", "completed"},
                     "Collections require a dispatched trip."),
        })
        existing_weight = self.trip.collections.filter(
            status__in=[
                self.Status.DRAFT,
                self.Status.RECORDED,
                self.Status.VERIFIED,
            ]
        ).exclude(pk=self.pk).aggregate(total=Sum("green_leaf_kg"))[
            "total"
        ] or ZERO
        require({
            "green_leaf_kg": (
                existing_weight + self.green_leaf_kg <= self.trip.vehicle.capacity_kg,
                "Collection weight exceeds the vehicle's remaining capacity.",
            )
        })


class CentreCollection(Record):
    """Stored centre-by-trip total. Rebuild with services.rebuild_centre_collection()."""

    buying_centre = fk("geography.BuyingCentre", "centre_collections")
    factory = fk("geography.Factory", "centre_collections")
    trip = fk("logistics.VehicleTrip", "centre_collections")
    collection_date = models.DateField()
    total_green_leaf_kg = kg()
    delivery_count = models.PositiveIntegerField()

    class Meta(Record.Meta):
        constraints = [
            unique("uq_centre_trip", "buying_centre", "trip"),
            check("ck_centre_total", Q(total_green_leaf_kg__gte=0)),
        ]

    def clean(self):
        require({"factory": (self.trip.factory_id ==
                self.factory_id, "Factory differs from trip.")})


class FactoryReceipt(Record):
    trip = models.OneToOneField(
        "logistics.VehicleTrip", on_delete=models.PROTECT, related_name="receipt")
    factory = fk("geography.Factory", "receipts")
    receipt_date = models.DateField()
    dispatched_weight_kg = kg()
    received_weight_kg = kg()
    variance_kg = models.GeneratedField(
        expression=F("received_weight_kg") - F("dispatched_weight_kg"),
        output_field=models.DecimalField(max_digits=12, decimal_places=3), db_persist=True)
    data_origin = models.CharField(max_length=20)

    class Meta(Record.Meta):
        indexes = [models.Index(fields=["factory", "receipt_date"])]
        constraints = [check("ck_receipt_weights",
                             Q(dispatched_weight_kg__gte=0) & Q(received_weight_kg__gte=0))]

    def clean(self):
        require({"factory": (self.trip.factory_id ==
                self.factory_id, "Factory differs from trip.")})
