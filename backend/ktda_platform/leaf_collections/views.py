from django.db import transaction
from django.db.models import Count, IntegerField, OuterRef, Subquery, Sum
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError as APIValidationError
from rest_framework.response import Response

from ktda_platform.api import (
    ScopedModelViewSet,
    ScopedReadOnlyModelViewSet,
    get_user_scope,
    record_api_audit,
)
from leaf_collections.models import CentreCollection, CollectionRecord, FactoryReceipt
from leaf_collections.serializers import (
    CentreCollectionSerializer,
    CollectionRecordSerializer,
    FactoryReceiptSerializer,
)
from logistics.models import VehicleTrip


class CollectionRecordViewSet(ScopedModelViewSet):
    queryset = CollectionRecord.objects.select_related(
        "farmer", "buying_centre", "factory", "trip"
    )
    serializer_class = CollectionRecordSerializer
    allowed_roles = {"HQ_ADMIN", "FACTORY_MANAGER", "CENTRE_CLERK"}
    write_roles = {"HQ_ADMIN", "FACTORY_MANAGER", "CENTRE_CLERK"}
    soft_delete_status = "voided"
    factory_lookup = "factory_id"
    centre_lookup = "buying_centre_id"
    farmer_lookup = "farmer_id"
    search_fields = [
        "code",
        "farmer__farmer_number",
        "farmer__full_name",
        "buying_centre__name",
    ]
    ordering_fields = [
        "collection_date",
        "collection_time",
        "green_leaf_kg",
        "code",
    ]
    query_param_filters = {
        "factory": "factory_id",
        "buying_centre": "buying_centre_id",
        "farmer": "farmer_id",
        "trip": "trip_id",
        "date": "collection_date",
        "status": "status",
    }

    def _check_vehicle_capacity(self, trip, *, weight, exclude_id=None):
        existing = CollectionRecord.objects.filter(
            trip_id=trip.pk,
            status__in=[
                CollectionRecord.Status.DRAFT,
                CollectionRecord.Status.RECORDED,
                CollectionRecord.Status.VERIFIED,
            ],
        )
        if exclude_id is not None:
            existing = existing.exclude(pk=exclude_id)
        total = existing.aggregate(weight=Sum("green_leaf_kg"))["weight"] or 0
        if total + weight > trip.vehicle.capacity_kg:
            raise APIValidationError(
                {"green_leaf_kg": "Collection weight exceeds the vehicle's remaining capacity."}
            )

    def perform_create(self, serializer):
        trip_id = serializer.validated_data["trip"].pk
        with transaction.atomic():
            trip = VehicleTrip.objects.select_for_update().select_related(
                "vehicle"
            ).get(pk=trip_id)
            self._check_vehicle_capacity(
                trip,
                weight=serializer.validated_data["green_leaf_kg"],
            )
            super().perform_create(serializer)

    def perform_update(self, serializer):
        trip_id = serializer.validated_data.get(
            "trip", serializer.instance.trip
        ).pk
        with transaction.atomic():
            trip = VehicleTrip.objects.select_for_update().select_related(
                "vehicle"
            ).get(pk=trip_id)
            self._check_vehicle_capacity(
                trip,
                weight=serializer.validated_data.get(
                    "green_leaf_kg", serializer.instance.green_leaf_kg
                ),
                exclude_id=serializer.instance.pk,
            )
            super().perform_update(serializer)

    def _require_action_roles(self, allowed_roles):
        scope = get_user_scope(self.request.user)
        role_code = "HQ_ADMIN" if scope is None else scope.role.role_code
        if role_code not in allowed_roles:
            raise PermissionDenied("Your role cannot perform this collection action.")

    def perform_destroy(self, instance):
        self._require_action_roles({"HQ_ADMIN", "FACTORY_MANAGER"})
        if instance.status != CollectionRecord.Status.DRAFT:
            raise APIValidationError(
                {"status": "Only draft collections can be voided; submitted records require a correction workflow."}
            )
        if hasattr(instance, "payment") or hasattr(instance.trip, "receipt"):
            raise APIValidationError(
                {"status": "Collections linked to downstream records cannot be voided."}
            )
        super().perform_destroy(instance)

    def _transition(self, record, *, from_status, to_status, action_name):
        with transaction.atomic():
            record = self.get_queryset().select_for_update().get(pk=record.pk)
            if record.status != from_status:
                raise APIValidationError(
                    {"status": f"Only {from_status} collections can be {action_name}."}
                )
            before = dict(self.get_serializer(record).data)
            record.status = to_status
            record.save(update_fields=["status", "updated_at"])
            record_api_audit(
                self.request.user,
                action_name,
                record,
                {
                    "before": before,
                    "after": dict(self.get_serializer(record).data),
                },
            )
        return Response(self.get_serializer(record).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        self._require_action_roles(
            {"HQ_ADMIN", "FACTORY_MANAGER", "CENTRE_CLERK"}
        )
        record = self.get_object()
        return self._transition(
            record,
            from_status=CollectionRecord.Status.DRAFT,
            to_status=CollectionRecord.Status.RECORDED,
            action_name="submitted",
        )

    @action(detail=True, methods=["post"])
    def verify(self, request, pk=None):
        self._require_action_roles({"HQ_ADMIN", "FACTORY_MANAGER"})
        record = self.get_object()
        return self._transition(
            record,
            from_status=CollectionRecord.Status.RECORDED,
            to_status=CollectionRecord.Status.VERIFIED,
            action_name="verified",
        )


class CentreCollectionViewSet(ScopedReadOnlyModelViewSet):
    queryset = CentreCollection.objects.select_related(
        "buying_centre", "factory", "trip__receipt"
    )
    serializer_class = CentreCollectionSerializer
    allowed_roles = {"HQ_ADMIN", "FACTORY_MANAGER", "CENTRE_CLERK"}
    factory_lookup = "factory_id"
    centre_lookup = "buying_centre_id"
    search_fields = ["code", "buying_centre__name"]
    ordering = ["-collection_date", "pk"]
    ordering_fields = [
        "collection_date",
        "total_green_leaf_kg",
        "delivery_count",
        "code",
    ]
    query_param_filters = {
        "factory": "factory_id",
        "buying_centre": "buying_centre_id",
        "date": "collection_date",
    }

    def get_queryset(self):
        summaries = super().get_queryset()
        centre_count = (
            CentreCollection.objects.filter(trip_id=OuterRef("trip_id"))
            .order_by()
            .values("trip_id")
            .annotate(total=Count("pk"))
            .values("total")[:1]
        )
        return summaries.annotate(
            trip_centre_count=Subquery(
                centre_count,
                output_field=IntegerField(),
            )
        )


class FactoryReceiptViewSet(ScopedModelViewSet):
    queryset = FactoryReceipt.objects.select_related("factory", "trip")
    serializer_class = FactoryReceiptSerializer
    allowed_roles = {"HQ_ADMIN", "FACTORY_MANAGER"}
    write_roles = {"HQ_ADMIN", "FACTORY_MANAGER"}
    allow_hard_delete = False
    factory_lookup = "factory_id"
    search_fields = ["code", "factory__name"]
    ordering_fields = [
        "receipt_date",
        "received_weight_kg",
        "dispatched_weight_kg",
        "code",
    ]
    query_param_filters = {
        "factory": "factory_id",
        "trip": "trip_id",
        "date": "receipt_date",
    }
    http_method_names = ["get", "post", "head", "options"]
