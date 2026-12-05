from rest_framework import serializers

from logistics.models import Driver, Route, RouteStop, Vehicle, VehicleTrip
from ktda_platform.api import ValidatedModelSerializer


class DriverSerializer(ValidatedModelSerializer):
    class Meta:
        model = Driver
        fields = "__all__"


class VehicleSerializer(ValidatedModelSerializer):
    scope_field_map = {"FACTORY_MANAGER": ("home_factory_id", "factory_id")}

    class Meta:
        model = Vehicle
        fields = "__all__"


class RouteSerializer(ValidatedModelSerializer):
    scope_field_map = {"FACTORY_MANAGER": ("factory_id", "factory_id")}

    class Meta:
        model = Route
        fields = "__all__"


class RouteStopSerializer(ValidatedModelSerializer):
    scope_field_map = {"FACTORY_MANAGER": ("route__factory_id", "factory_id")}

    class Meta:
        model = RouteStop
        fields = "__all__"


class VehicleTripSerializer(ValidatedModelSerializer):
    scope_field_map = {"FACTORY_MANAGER": ("factory_id", "factory_id")}

    class Meta:
        model = VehicleTrip
        fields = "__all__"
