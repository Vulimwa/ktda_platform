"""farmers app models."""
from django.contrib.gis.db import models
from django.core.validators import MinValueValidator
from django.db.models import F, Q

from ktda_platform.common import (
    EffectiveAssignment,
    Record,
    ZERO,
    check,
    fk,
    require,
    unique,
)


class Farmer(Record):
    """Factory is derived from buying_centre.factory, so it cannot drift."""

    class Status(models.TextChoices):
        DRAFT = "draft"
        SUBMITTED = "submitted"
        ACTIVE = "active"
        INACTIVE = "inactive"
        REJECTED = "rejected"

    farmer_number = models.CharField(max_length=30, unique=True)
    full_name = models.CharField(max_length=150)
    county = fk("geography.County", "farmers")
    buying_centre = fk("geography.BuyingCentre", "farmers")
    registration_date = models.DateField()
    status = models.CharField(
        max_length=10, choices=Status, default=Status.DRAFT)
    farm_size_acres = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True,
                                          validators=[MinValueValidator(ZERO)])
    contact_placeholder = models.CharField(max_length=40, blank=True)

    class Meta(Record.Meta):
        indexes = [models.Index(fields=["buying_centre", "status"])]

    def clean(self):
        require({"county": (self.county_id == self.buying_centre.county_id,
                            "County differs from the buying centre's county.")})


class FarmerAssignment(EffectiveAssignment):
    farmer = fk("farmers.Farmer", "centre_history")
    buying_centre = fk("geography.BuyingCentre", "farmer_history")

    class Meta(EffectiveAssignment.Meta):
        constraints = [
            unique("uq_current_farmer_assignment", "farmer",
                   condition=Q(valid_to__isnull=True)),
            check("ck_farmer_assignment_dates",
                  Q(valid_to__isnull=True) | Q(valid_from__isnull=True) | Q(valid_to__gt=F("valid_from"))),
        ]
