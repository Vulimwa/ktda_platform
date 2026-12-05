from ktda_platform.api import ScopedModelViewSet
from logistics.models import Driver, Route, RouteStop, Vehicle, VehicleTrip
from logistics.serializers import (
    DriverSerializer,
    RouteSerializer,
    RouteStopSerializer,
    VehicleSerializer,
    VehicleTripSerializer,
)


class DriverViewSet(ScopedModelViewSet):
    queryset = Driver.objects.all()
    serializer_class = DriverSerializer
    write_roles = {"HQ_ADMIN"}
    soft_delete_status = "inactive"
    factory_lookup = "trips__factory_id"
    centre_lookup = "trips__route__route_stops__buying_centre_id"
    search_fields = ["code", "full_name", "licence_number"]
    ordering_fields = ["code", "full_name", "status"]
    query_param_filters = {"status": "status"}


class VehicleViewSet(ScopedModelViewSet):
    queryset = Vehicle.objects.select_related("home_factory", "default_driver")
    serializer_class = VehicleSerializer
    write_roles = {"HQ_ADMIN", "FACTORY_MANAGER"}
    soft_delete_status = "inactive"
    factory_lookup = "home_factory_id"
    centre_lookup = "trips__route__route_stops__buying_centre_id"
    search_fields = ["code", "registration", "vehicle_type"]
    ordering_fields = ["code", "registration", "status", "capacity_kg"]
    query_param_filters = {"factory": "home_factory_id", "status": "status"}


class RouteViewSet(ScopedModelViewSet):
    queryset = Route.objects.select_related("factory")
    serializer_class = RouteSerializer
    write_roles = {"HQ_ADMIN", "FACTORY_MANAGER"}
    soft_delete_status = "inactive"
    factory_lookup = "factory_id"
    centre_lookup = "route_stops__buying_centre_id"
    search_fields = ["code", "name", "factory__name"]
    ordering_fields = ["code", "name", "status"]
    query_param_filters = {"factory": "factory_id", "status": "status"}


class RouteStopViewSet(ScopedModelViewSet):
    queryset = RouteStop.objects.select_related(
        "route__factory", "buying_centre"
    )
    serializer_class = RouteStopSerializer
    write_roles = {"HQ_ADMIN", "FACTORY_MANAGER"}
    allow_hard_delete = False
    factory_lookup = "route__factory_id"
    centre_lookup = "buying_centre_id"
    search_fields = ["code", "route__name", "buying_centre__name"]
    ordering_fields = ["stop_sequence", "code"]
    query_param_filters = {
        "route": "route_id",
        "buying_centre": "buying_centre_id",
    }


class VehicleTripViewSet(ScopedModelViewSet):
    queryset = VehicleTrip.objects.select_related(
        "route", "vehicle", "driver", "factory"
    )
    serializer_class = VehicleTripSerializer
    write_roles = {"HQ_ADMIN", "FACTORY_MANAGER"}
    soft_delete_status = "cancelled"
    factory_lookup = "factory_id"
    centre_lookup = "route__route_stops__buying_centre_id"
    search_fields = [
        "code",
        "route__name",
        "vehicle__registration",
        "driver__full_name",
    ]
    ordering_fields = [
        "trip_date",
        "departure_time",
        "arrival_time",
        "status",
        "code",
    ]
    query_param_filters = {
        "factory": "factory_id",
        "date": "trip_date",
        "status": "status",
    }
