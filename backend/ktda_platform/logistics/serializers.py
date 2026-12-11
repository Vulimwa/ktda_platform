from rest_framework import serializers

from logistics.models import Driver, Route, RouteStop, Vehicle, VehicleTrip
from ktda_platform.api import ValidatedModelSerializer, get_user_scope


class DriverSerializer(ValidatedModelSerializer):
    scope_field_map = {
        "FACTORY_MANAGER": ("home_factory_id", "factory_id")
    }

    def validate(self, attrs):
        request = self.context.get("request")
        if request is not None:
            scope = get_user_scope(request.user)
            if scope is not None and scope.role.role_code == "FACTORY_MANAGER":
                home_factory = attrs.get(
                    "home_factory",
                    self.instance.home_factory if self.instance else None,
                )
                if self.instance is None and home_factory is None:
                    attrs["home_factory"] = scope.factory
                elif home_factory is not None and home_factory.pk != scope.factory_id:
                    raise serializers.ValidationError(
                        {"home_factory": "This driver must belong to your factory."}
                    )
                elif self.instance is not None and home_factory is None:
                    has_factory_trip = self.instance.trips.filter(
                        factory_id=scope.factory_id
                    ).exists()
                    has_other_factory_trip = self.instance.trips.exclude(
                        factory_id=scope.factory_id
                    ).exists()
                    if not has_factory_trip or has_other_factory_trip:
                        raise serializers.ValidationError(
                            {"home_factory": "This driver is outside your factory scope."}
                        )
                    attrs["home_factory"] = scope.factory
        return super().validate(attrs)

    class Meta:
        model = Driver
        fields = "__all__"


class VehicleSerializer(ValidatedModelSerializer):
    scope_field_map = {"FACTORY_MANAGER": ("home_factory_id", "factory_id")}

    class Meta:
        model = Vehicle
        fields = "__all__"


class RouteSerializer(ValidatedModelSerializer):
    factory_name = serializers.CharField(source="factory.name", read_only=True)
    route_stops = serializers.SerializerMethodField()
    scope_field_map = {"FACTORY_MANAGER": ("factory_id", "factory_id")}

    class Meta:
        model = Route
        fields = "__all__"

    def get_route_stops(self, instance):
        stops = list(instance.route_stops.all())
        request = self.context.get("request")
        if request is not None:
            scope = get_user_scope(request.user)
            if (
                scope is not None
                and scope.role.role_code == "CENTRE_CLERK"
            ):
                stops = [
                    stop for stop in stops
                    if stop.buying_centre_id == scope.buying_centre_id
                ]
        return RouteStopSummarySerializer(stops, many=True).data


class RouteStopSummarySerializer(serializers.ModelSerializer):
    buying_centre_name = serializers.CharField(
        source="buying_centre.name",
        read_only=True,
    )
    buying_centre_code = serializers.CharField(
        source="buying_centre.code",
        read_only=True,
    )

    class Meta:
        model = RouteStop
        fields = (
            "id",
            "buying_centre",
            "buying_centre_name",
            "buying_centre_code",
            "stop_sequence",
        )


class RouteStopSerializer(ValidatedModelSerializer):
    buying_centre_name = serializers.CharField(
        source="buying_centre.name",
        read_only=True,
    )
    buying_centre_code = serializers.CharField(
        source="buying_centre.code",
        read_only=True,
    )
    scope_field_map = {"FACTORY_MANAGER": ("route__factory_id", "factory_id")}

    class Meta:
        model = RouteStop
        fields = "__all__"


class VehicleTripSerializer(ValidatedModelSerializer):
    route_name = serializers.CharField(source="route.name", read_only=True)
    route_code = serializers.CharField(source="route.code", read_only=True)
    vehicle_code = serializers.CharField(source="vehicle.code", read_only=True)
    vehicle_registration = serializers.CharField(
        source="vehicle.registration",
        read_only=True,
    )
    vehicle_type = serializers.CharField(
        source="vehicle.vehicle_type",
        read_only=True,
    )
    vehicle_status = serializers.CharField(
        source="vehicle.status",
        read_only=True,
    )
    driver_name = serializers.CharField(source="driver.full_name", read_only=True)
    factory_name = serializers.CharField(source="factory.name", read_only=True)
    scope_field_map = {"FACTORY_MANAGER": ("factory_id", "factory_id")}

    class Meta:
        model = VehicleTrip
        fields = "__all__"
        read_only_fields = ("status", "arrival_time")

    def validate(self, attrs):
        if (
            self.instance is not None
            and self.instance.status != VehicleTrip.Status.PLANNED
        ):
            raise serializers.ValidationError(
                {"non_field_errors": "Only planned trips can be edited."}
            )
        return super().validate(attrs)
