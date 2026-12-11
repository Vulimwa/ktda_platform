"""logistics app models."""
from django.contrib.gis.db import models
from django.core.validators import MinValueValidator
from django.db.models import Q

from ktda_platform.common import (
    ActiveStatus,
    Record,
    ZERO,
    check,
    fk,
    kg,
    require,
    unique,
)


class Driver(Record):
    full_name = models.CharField(max_length=150)
    licence_number = models.CharField(max_length=40, unique=True)
    home_factory = fk(
        "geography.Factory", "drivers", null=True, blank=True
    )
    status = models.CharField(
        max_length=10, choices=ActiveStatus, default=ActiveStatus.ACTIVE)


class Vehicle(Record):
    registration = models.CharField(max_length=20, unique=True)
    vehicle_type = models.CharField(max_length=40)
    capacity_kg = kg()
    home_factory = fk("geography.Factory", "vehicles")
    default_driver = fk("logistics.Driver",
                        "default_vehicles", null=True, blank=True)
    status = models.CharField(
        max_length=10, choices=ActiveStatus, default=ActiveStatus.ACTIVE)

    class Meta(Record.Meta):
        constraints = [check("ck_vehicle_capacity", Q(capacity_kg__gt=0))]


class Route(Record):
    name = models.CharField(max_length=150)
    factory = fk("geography.Factory", "routes")
    route_source = models.CharField(max_length=40)
    status = models.CharField(
        max_length=10, choices=ActiveStatus, default=ActiveStatus.ACTIVE)
    stops = models.ManyToManyField(
        "geography.BuyingCentre", through="RouteStop", related_name="routes")

    class Meta(Record.Meta):
        constraints = [unique("uq_route_name", "factory", "name")]


class RouteStop(Record):
    route = fk("logistics.Route", "route_stops")
    buying_centre = fk("geography.BuyingCentre", "route_stops")
    stop_sequence = models.PositiveSmallIntegerField()

    class Meta(Record.Meta):
        ordering = ["route", "stop_sequence"]
        constraints = [
            unique("uq_route_sequence", "route", "stop_sequence"),
            unique("uq_route_centre", "route", "buying_centre"),
            check("ck_stop_sequence", Q(stop_sequence__gte=1)),
        ]

    def clean(self):
        require({"buying_centre": (self.buying_centre.factory_id == self.route.factory_id,
                                   "Centre is not assigned to the route's factory.")})


class VehicleTrip(Record):
    class Status(models.TextChoices):
        PLANNED = "planned"
        IN_PROGRESS = "in_progress"
        COMPLETED = "completed"
        CANCELLED = "cancelled"

    route = fk("logistics.Route", "trips")
    vehicle = fk("logistics.Vehicle", "trips")
    driver = fk("logistics.Driver", "trips")
    factory = fk("geography.Factory", "trips")
    trip_date = models.DateField()
    departure_time = models.TimeField(null=True, blank=True)
    arrival_time = models.TimeField(null=True, blank=True)
    status = models.CharField(
        max_length=12, choices=Status, default=Status.PLANNED)
    distance_km = models.DecimalField(max_digits=7, decimal_places=2, null=True, blank=True,
                                      validators=[MinValueValidator(ZERO)])

    class Meta(Record.Meta):
        indexes = [models.Index(fields=["factory", "trip_date"])]
        # MVP rule: one trip per vehicle and per driver per day (assumption A07).
        constraints = [
            unique("uq_vehicle_day", "vehicle", "trip_date",
                   condition=~Q(status="cancelled")),
            unique("uq_driver_day", "driver", "trip_date",
                   condition=~Q(status="cancelled")),
        ]

    def clean(self):
        require({
            "route": (self.route.factory_id == self.factory_id, "Route belongs to another factory."),
            "vehicle": (self.vehicle.home_factory_id == self.factory_id, "Vehicle belongs to another factory."),
            "driver": (self.driver.home_factory_id is None
                       or self.driver.home_factory_id == self.factory_id,
                       "Driver belongs to another factory."),
            "vehicle_status": (self.vehicle.status == "active",
                               "Trips require an active vehicle."),
            "driver_status": (self.driver.status == "active",
                              "Trips require an active driver."),
            "route_status": (self.route.status == "active",
                             "Trips require an active route."),
        })
