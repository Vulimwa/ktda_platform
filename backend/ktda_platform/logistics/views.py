from django.db import transaction
from django.utils.dateparse import parse_date
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError as APIValidationError
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from ktda_platform.api import (
    Conflict,
    ScopedModelViewSet,
    get_user_scope,
    record_api_audit,
)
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
    write_roles = {"HQ_ADMIN", "FACTORY_MANAGER"}
    soft_delete_status = "inactive"
    factory_lookup = "home_factory_id"
    centre_lookup = "trips__route__route_stops__buying_centre_id"
    search_fields = ["code", "full_name", "licence_number"]
    ordering_fields = ["code", "full_name", "status"]
    query_param_filters = {"status": "status"}

    def perform_destroy(self, instance):
        if instance.trips.filter(
            status__in=[VehicleTrip.Status.PLANNED, VehicleTrip.Status.IN_PROGRESS]
        ).exists():
            raise Conflict("Resolve active trips before deactivating this driver.")
        super().perform_destroy(instance)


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

    def perform_destroy(self, instance):
        if instance.trips.filter(
            status__in=[VehicleTrip.Status.PLANNED, VehicleTrip.Status.IN_PROGRESS]
        ).exists():
            raise Conflict("Resolve active trips before deactivating this vehicle.")
        super().perform_destroy(instance)


class RouteViewSet(ScopedModelViewSet):
    queryset = Route.objects.select_related("factory").prefetch_related(
        "route_stops__buying_centre"
    )
    serializer_class = RouteSerializer
    write_roles = {"HQ_ADMIN", "FACTORY_MANAGER"}
    soft_delete_status = "inactive"
    factory_lookup = "factory_id"
    centre_lookup = "route_stops__buying_centre_id"
    search_fields = ["code", "name", "factory__name"]
    ordering_fields = ["code", "name", "status"]
    query_param_filters = {
        "factory": "factory_id",
        "buying_centre": "stops__id",
        "status": "status",
    }

    def perform_destroy(self, instance):
        if instance.trips.filter(
            status__in=[VehicleTrip.Status.PLANNED, VehicleTrip.Status.IN_PROGRESS]
        ).exists():
            raise Conflict("Resolve active trips before deactivating this route.")
        super().perform_destroy(instance)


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

    def perform_create(self, serializer):
        if serializer.validated_data["route"].trips.exists():
            raise APIValidationError(
                {"route": "Stops cannot change after a trip has used this route."}
            )
        super().perform_create(serializer)

    def perform_update(self, serializer):
        if serializer.instance.route.trips.exists():
            raise APIValidationError(
                {"route": "Stops cannot change after a trip has used this route."}
            )
        super().perform_update(serializer)


class VehicleTripViewSet(ScopedModelViewSet):
    queryset = VehicleTrip.objects.select_related(
        "route", "vehicle", "driver", "factory"
    )
    serializer_class = VehicleTripSerializer
    allowed_roles = {"HQ_ADMIN", "FACTORY_MANAGER", "CENTRE_CLERK"}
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
        "buying_centre": "route__stops__id",
        "route": "route_id",
        "vehicle": "vehicle_id",
        "driver": "driver_id",
        "date": "trip_date",
        "status": "status",
    }

    def _require_action_roles(self):
        scope = get_user_scope(self.request.user)
        role_code = "HQ_ADMIN" if scope is None else scope.role.role_code
        if role_code not in {"HQ_ADMIN", "FACTORY_MANAGER"}:
            raise PermissionDenied("Your role cannot perform this trip action.")

    def _transition(self, trip, *, from_status, to_status, action_name, **fields):
        with transaction.atomic():
            trip = self.get_queryset().select_for_update().get(pk=trip.pk)
            if trip.status != from_status:
                raise APIValidationError(
                    {"status": f"Only {from_status} trips can be {action_name}."}
                )
            before = dict(self.get_serializer(trip).data)
            for field_name, value in fields.items():
                setattr(trip, field_name, value)
            trip.status = to_status
            trip.save(update_fields=["status", *fields.keys(), "updated_at"])
            record_api_audit(
                self.request.user,
                action_name,
                trip,
                {
                    "before": before,
                    "after": dict(self.get_serializer(trip).data),
                },
            )
        return Response(self.get_serializer(trip).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"])
    def dispatch(self, request, pk=None):
        self._require_action_roles()
        trip = self.get_object()
        departure_time = trip.departure_time
        if request.data.get("departure_time") is not None:
            departure_time = serializers.TimeField().run_validation(
                request.data["departure_time"]
            )
        return self._transition(
            trip,
            from_status=VehicleTrip.Status.PLANNED,
            to_status=VehicleTrip.Status.IN_PROGRESS,
            action_name="dispatched",
            departure_time=departure_time,
        )

    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        self._require_action_roles()
        trip = self.get_object()
        arrival_time = serializers.TimeField(required=True).run_validation(
            request.data.get("arrival_time")
        )
        return self._transition(
            trip,
            from_status=VehicleTrip.Status.IN_PROGRESS,
            to_status=VehicleTrip.Status.COMPLETED,
            action_name="completed",
            arrival_time=arrival_time,
        )

    def perform_destroy(self, instance):
        if instance.status not in {
            VehicleTrip.Status.PLANNED,
            VehicleTrip.Status.IN_PROGRESS,
        }:
            raise APIValidationError(
                {"status": "Only planned or in-progress trips can be cancelled."}
            )
        return super().perform_destroy(instance)

    def get_queryset(self):
        trips = super().get_queryset()
        date_from_value = self.request.query_params.get("date_from")
        date_to_value = self.request.query_params.get("date_to")
        date_from = parse_date(date_from_value) if date_from_value else None
        date_to = parse_date(date_to_value) if date_to_value else None

        if date_from_value and date_from is None:
            raise APIValidationError(
                {"date_from": "Enter a date in YYYY-MM-DD format."}
            )
        if date_to_value and date_to is None:
            raise APIValidationError(
                {"date_to": "Enter a date in YYYY-MM-DD format."}
            )
        if date_from and date_to and date_from > date_to:
            raise APIValidationError(
                {"date_from": "Must be on or before date_to."}
            )
        if date_from:
            trips = trips.filter(trip_date__gte=date_from)
        if date_to:
            trips = trips.filter(trip_date__lte=date_to)
        return trips
