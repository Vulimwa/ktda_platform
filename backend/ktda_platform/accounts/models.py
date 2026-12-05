"""accounts app models."""
from django.contrib.auth.models import AbstractUser
from django.contrib.gis.db import models
from django.core.exceptions import ValidationError
from django.db.models import Q

from ktda_platform.common import (
    Record,
    check,
    fk,
    require,
    unique,
)


class Role(Record):
    class Code(models.TextChoices):
        HQ_ADMIN = "HQ_ADMIN"
        FACTORY_MANAGER = "FACTORY_MANAGER"
        CENTRE_CLERK = "CENTRE_CLERK"
        FARMER = "FARMER"

    role_code = models.CharField(max_length=20, choices=Code, unique=True)
    permissions_summary = models.TextField()


class User(AbstractUser):
    code = models.CharField(max_length=32, unique=True, null=True, blank=True)
    is_synthetic = models.BooleanField(default=False)


class UserScope(Record):
    """One role and one data scope per user."""

    class Type(models.TextChoices):
        NETWORK = "NETWORK"
        FACTORY = "FACTORY"
        BUYING_CENTRE = "BUYING_CENTRE"
        FARMER = "FARMER"

    user = models.OneToOneField(
        "accounts.User", on_delete=models.CASCADE, related_name="scope")
    role = fk("accounts.Role", "scopes")
    scope_type = models.CharField(max_length=15, choices=Type)
    factory = fk("geography.Factory", "user_scopes", null=True, blank=True)
    buying_centre = fk("geography.BuyingCentre",
                       "user_scopes", null=True, blank=True)
    farmer = fk("farmers.Farmer", "user_scopes", null=True, blank=True)

    class Meta(Record.Meta):
        constraints = [check("ck_scope_target",
                             Q(scope_type="NETWORK", factory__isnull=True,
                               buying_centre__isnull=True, farmer__isnull=True)
                             | Q(scope_type="FACTORY", factory__isnull=False, buying_centre__isnull=True, farmer__isnull=True)
                             | Q(scope_type="BUYING_CENTRE", factory__isnull=True, buying_centre__isnull=False, farmer__isnull=True)
                             | Q(scope_type="FARMER", factory__isnull=True, buying_centre__isnull=True, farmer__isnull=False))]

    def clean(self):
        expected = {"HQ_ADMIN": "NETWORK", "FACTORY_MANAGER": "FACTORY",
                    "CENTRE_CLERK": "BUYING_CENTRE", "FARMER": "FARMER"}[self.role.role_code]
        require({"scope_type": (self.scope_type == expected,
                f"This role requires {expected} scope.")})


class AuditLog(models.Model):
    """Append-only change trail written by services (and later by API views)."""

    actor = models.ForeignKey("accounts.User", on_delete=models.SET_NULL,
                              null=True, blank=True, related_name="audit_entries")
    action = models.CharField(max_length=40)
    model_label = models.CharField(max_length=80)
    object_code = models.CharField(max_length=32)
    changes = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["model_label", "object_code"])]

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise ValidationError("Audit entries are append-only.")
        super().save(*args, **kwargs)
