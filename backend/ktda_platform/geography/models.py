"""geography app models."""
from django.contrib.gis.db import models
from django.db.models import F, Q

from ktda_platform.common import (
    ActiveStatus,
    AssignmentSource,
    EffectiveAssignment,
    Record,
    SourceType,
    Verification,
    check,
    fk,
    unique,
)


class County(Record):
    name = models.CharField(max_length=60, unique=True)
    country_code = models.CharField(max_length=2, default="KE")
    boundary = models.MultiPolygonField(
        srid=4326, null=True, blank=True)  # no boundary data supplied yet
    source_record_type = models.CharField(max_length=20, choices=SourceType)
    verified_at = models.DateTimeField(null=True, blank=True)

    class Meta(Record.Meta):
        verbose_name_plural = "counties"


class Factory(Record):
    name = models.CharField(max_length=150, unique=True)
    county = fk("geography.County", "factories")
    location = models.PointField(srid=4326)
    status = models.CharField(
        max_length=10, choices=ActiveStatus, default=ActiveStatus.ACTIVE)
    source_record_type = models.CharField(max_length=20, choices=SourceType)
    verified_at = models.DateTimeField(null=True, blank=True)

    class Meta(Record.Meta):
        verbose_name_plural = "factories"


class BuyingCentre(Record):
    """`factory` is the CURRENT assignment; history is in CentreAssignment."""

    name = models.CharField(max_length=150)
    county = fk("geography.County", "buying_centres")
    factory = fk("geography.Factory", "buying_centres")
    location = models.PointField(srid=4326)
    address = models.CharField(max_length=255, blank=True)
    status = models.CharField(
        max_length=10, choices=ActiveStatus, default=ActiveStatus.ACTIVE)
    source_record_type = models.CharField(max_length=20, choices=SourceType)
    assignment_source = models.CharField(
        max_length=30, choices=AssignmentSource)
    assignment_verification_status = models.CharField(
        max_length=30, choices=Verification)
    assignment_basis = models.TextField(blank=True)
    assignment_is_synthetic = models.BooleanField(default=False)
    verified_at = models.DateTimeField(null=True, blank=True)

    class Meta(Record.Meta):
        constraints = [unique("uq_centre_county_name", "county", "name")]


class CentreAssignment(EffectiveAssignment):
    buying_centre = fk("geography.BuyingCentre", "factory_history")
    factory = fk("geography.Factory", "centre_history")

    class Meta(EffectiveAssignment.Meta):
        constraints = [
            unique("uq_current_centre_assignment", "buying_centre",
                   condition=Q(valid_to__isnull=True)),
            check("ck_centre_assignment_dates",
                  Q(valid_to__isnull=True) | Q(valid_from__isnull=True) | Q(valid_to__gt=F("valid_from"))),
        ]
