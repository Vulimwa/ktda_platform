from rest_framework import serializers

from intelligence.models import Alert
from ktda_platform.api import ValidatedModelSerializer


class AlertSerializer(ValidatedModelSerializer):
    scope_field_map = {"FACTORY_MANAGER": ("factory_id", "factory_id")}

    class Meta:
        model = Alert
        fields = "__all__"
