from rest_framework import serializers

from farmers.models import Farmer, FarmerAssignment
from ktda_platform.api import ValidatedModelSerializer


class FarmerSerializer(ValidatedModelSerializer):
    scope_field_map = {
        "FACTORY_MANAGER": ("buying_centre__factory_id", "factory_id"),
        "CENTRE_CLERK": ("buying_centre_id", "buying_centre_id"),
    }

    class Meta:
        model = Farmer
        fields = "__all__"


class FarmerAssignmentSerializer(ValidatedModelSerializer):
    class Meta:
        model = FarmerAssignment
        fields = "__all__"
