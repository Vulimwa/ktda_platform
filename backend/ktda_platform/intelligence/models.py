"""intelligence app models.

Dashboards and spatial analytics are queries over the other apps, so only alerts are stored.
The dataset contains no alert rows.
"""
from django.contrib.gis.db import models

from ktda_platform.common import Record, fk


class Alert(Record):
    class Severity(models.TextChoices):
        INFO = "info"
        WARNING = "warning"
        CRITICAL = "critical"

    class Status(models.TextChoices):
        OPEN = "open"
        ACKNOWLEDGED = "acknowledged"
        RESOLVED = "resolved"

    alert_type = models.CharField(max_length=40)
    severity = models.CharField(
        max_length=10, choices=Severity, default=Severity.INFO)
    status = models.CharField(
        max_length=15, choices=Status, default=Status.OPEN)
    message = models.TextField()
    factory = fk("geography.Factory", "alerts", null=True, blank=True)
    buying_centre = fk("geography.BuyingCentre",
                       "alerts", null=True, blank=True)
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta(Record.Meta):
        indexes = [models.Index(fields=["status", "severity"])]
