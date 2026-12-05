"""Shared base classes and field helpers."""
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator, RegexValidator
from django.contrib.gis.db import models
from django.db.models import F, Q

ZERO = Decimal("0")


currency_code = RegexValidator(
    r"^[A-Z]{3}$", "Use an ISO 4217 code such as KES or USD.")


def kg(**kw):
    kw.setdefault("validators", [MinValueValidator(ZERO)])
    return models.DecimalField(max_digits=12, decimal_places=3, **kw)


def money(**kw):
    kw.setdefault("validators", [MinValueValidator(ZERO)])
    return models.DecimalField(max_digits=14, decimal_places=2, **kw)


def currency(default="KES"):
    return models.CharField(max_length=3, default=default, validators=[currency_code])


def fk(to, related_name, **kw):
    """All business FKs are PROTECT: operational history is never cascade-deleted."""
    return models.ForeignKey(to, on_delete=models.PROTECT, related_name=related_name, **kw)


def check(name, condition):
    return models.CheckConstraint(condition=condition, name=name)


def unique(name, *fields, condition=None):
    return models.UniqueConstraint(fields=fields, name=name, condition=condition)


def require(errors):
    errors = {k: v for k, (ok, v) in errors.items() if not ok}
    if errors:
        raise ValidationError(errors)


class Record(models.Model):
    """Identity, lineage and audit timestamps shared by business tables."""

    code = models.CharField(max_length=32, unique=True)
    is_synthetic = models.BooleanField(default=False, db_index=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True
        ordering = ["code"]

    def __str__(self):
        return self.code


class SourceType(models.TextChoices):
    SOURCE = "source_supplied", "Source supplied"
    SYNTHETIC = "synthetic", "Synthetic"
    USER = "user_entered", "User entered"


class AssignmentSource(models.TextChoices):
    USER_SPECIFIED = "user_specified_assignment", "User specified"
    SYNTHETIC = "synthetic_demo_assignment", "Synthetic demo"
    REGISTRATION = "synthetic_registration", "Synthetic registration"
    OPERATIONAL = "operational", "Recorded in system"


class Verification(models.TextChoices):
    VERIFIED = "verified", "Verified"
    USER_UNVERIFIED = "user_instructed_unverified", "User instructed, unverified"
    SYNTHETIC_UNVERIFIED = "synthetic_unverified", "Synthetic, unverified"


class ActiveStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    INACTIVE = "inactive", "Inactive"


class EffectiveAssignment(Record):
    """valid_from NULL = unknown start; valid_to NULL = current. valid_to is exclusive."""

    valid_from = models.DateField(null=True, blank=True)
    valid_to = models.DateField(null=True, blank=True)
    assignment_source = models.CharField(
        max_length=30, choices=AssignmentSource)

    class Meta(Record.Meta):
        abstract = True
