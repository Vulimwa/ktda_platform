from datetime import timedelta

from django.db.models import Count, Q, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError as APIValidationError
from rest_framework import viewsets
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from accounts.models import AuditLog
from accounts.serializers import AuditLogSerializer
from finance.models import ExportShipment, FarmerPayment, TeaSale
from geography.models import BuyingCentre, Factory
from geography.serializers import geometry_to_geojson
from intelligence.models import Alert
from intelligence.serializers import AlertSerializer
from ktda_platform.api import (
    ScopedModelViewSet,
    ScopedReadOnlyModelViewSet,
    apply_user_scope,
    get_user_scope,
)
from farmers.models import Farmer
from leaf_collections.models import CollectionRecord, FactoryReceipt
from logistics.models import Driver, Route, Vehicle, VehicleTrip
from processing.models import ProcessingBatch, ProductionRecord, TeaLot


class AlertViewSet(ScopedModelViewSet):
    queryset = Alert.objects.select_related("factory", "buying_centre")
    serializer_class = AlertSerializer
    allowed_roles = {"HQ_ADMIN", "FACTORY_MANAGER", "CENTRE_CLERK"}
    write_roles = {"HQ_ADMIN", "FACTORY_MANAGER"}
    soft_delete_status = "resolved"
    factory_lookup = "factory_id"
    centre_lookup = "buying_centre_id"
    search_fields = ["code", "alert_type", "message", "status", "severity"]
    ordering_fields = ["created_at", "severity", "status", "code"]
    query_param_filters = {
        "factory": "factory_id",
        "buying_centre": "buying_centre_id",
        "status": "status",
        "severity": "severity",
    }


class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = AuditLog.objects.select_related("actor")
    serializer_class = AuditLogSerializer

    def get_queryset(self):
        scope = get_user_scope(self.request.user)
        if scope is not None and scope.role.role_code != "HQ_ADMIN":
            from rest_framework.exceptions import PermissionDenied

            raise PermissionDenied("Audit logs are restricted to HQ administrators.")
        return super().get_queryset()


def _dashboard_data(scope, factory_id=None):
    factories = apply_user_scope(
        Factory.objects.all(), scope, factory_lookup="pk"
    )
    centres = apply_user_scope(
        BuyingCentre.objects.all(),
        scope,
        factory_lookup="factory_id",
        centre_lookup="pk",
    )
    farmers = apply_user_scope(
        Farmer.objects.all(),
        scope,
        factory_lookup="buying_centre__factory_id",
        centre_lookup="buying_centre_id",
        farmer_lookup="pk",
    )
    collections = apply_user_scope(
        CollectionRecord.objects.filter(status__in=["recorded", "verified"]),
        scope,
        factory_lookup="factory_id",
        centre_lookup="buying_centre_id",
        farmer_lookup="farmer_id",
    )
    vehicles = apply_user_scope(
        Vehicle.objects.all(),
        scope,
        factory_lookup="home_factory_id",
        centre_lookup="trips__route__route_stops__buying_centre_id",
    )
    drivers = apply_user_scope(
        Driver.objects.all(),
        scope,
        factory_lookup="trips__factory_id",
        centre_lookup="trips__route__route_stops__buying_centre_id",
    )
    routes = apply_user_scope(
        Route.objects.all(),
        scope,
        factory_lookup="factory_id",
        centre_lookup="route_stops__buying_centre_id",
    )
    trips = apply_user_scope(
        VehicleTrip.objects.all(),
        scope,
        factory_lookup="factory_id",
        centre_lookup="route__route_stops__buying_centre_id",
    )
    receipts = apply_user_scope(
        FactoryReceipt.objects.all(),
        scope,
        factory_lookup="factory_id",
    )
    processing_batches = apply_user_scope(
        ProcessingBatch.objects.all(),
        scope,
        factory_lookup="factory_id",
    )
    production_records = apply_user_scope(
        ProductionRecord.objects.all(),
        scope,
        factory_lookup="factory_id",
    )
    tea_lots = apply_user_scope(
        TeaLot.objects.all(),
        scope,
        factory_lookup="factory_id",
    )
    alerts = apply_user_scope(
        Alert.objects.filter(status="open"),
        scope,
        factory_lookup="factory_id",
        centre_lookup="buying_centre_id",
    )

    if factory_id is not None:
        factory = get_object_or_404(factories, pk=factory_id)
        factories = factories.filter(pk=factory.pk)
        centres = centres.filter(factory_id=factory.pk)
        farmers = farmers.filter(buying_centre__factory_id=factory.pk)
        collections = collections.filter(factory_id=factory.pk)
        vehicles = vehicles.filter(home_factory_id=factory.pk)
        drivers = drivers.filter(trips__factory_id=factory.pk)
        routes = routes.filter(factory_id=factory.pk)
        trips = trips.filter(factory_id=factory.pk)
        receipts = receipts.filter(factory_id=factory.pk)
        processing_batches = processing_batches.filter(factory_id=factory.pk)
        production_records = production_records.filter(factory_id=factory.pk)
        tea_lots = tea_lots.filter(factory_id=factory.pk)
        alerts = alerts.filter(factory_id=factory.pk)
    else:
        factory = None

    role_code = None if scope is None else scope.role.role_code
    is_hq_admin = scope is None or role_code == "HQ_ADMIN"
    can_view_factory_operations = role_code in {
        None,
        "HQ_ADMIN",
        "FACTORY_MANAGER",
    }
    today = timezone.localdate()
    result = {
        "as_of": timezone.now(),
        "factories": factories.count(),
        "buying_centres": centres.count(),
        "active_buying_centres": centres.filter(status="active").count(),
        "farmers": farmers.count(),
        "active_farmers": farmers.filter(status="active").count(),
        "vehicles": vehicles.distinct().count(),
        "active_vehicles": vehicles.filter(status="active").distinct().count(),
        "drivers": drivers.distinct().count(),
        "active_drivers": drivers.filter(status="active").distinct().count(),
        "routes": routes.distinct().count(),
        "active_routes": routes.filter(status="active").distinct().count(),
        "vehicle_trips": trips.distinct().count(),
        "planned_trips": trips.filter(status="planned").distinct().count(),
        "in_progress_trips": trips.filter(status="in_progress").distinct().count(),
        "completed_trips": trips.filter(status="completed").distinct().count(),
        "cancelled_trips": trips.filter(status="cancelled").distinct().count(),
        "open_alerts": alerts.distinct().count(),
        "green_leaf_kg_today": collections.filter(
            collection_date=today
        ).aggregate(total=Sum("green_leaf_kg"))["total"] or 0,
        "green_leaf_collected_kg": (
            collections.aggregate(total=Sum("green_leaf_kg"))["total"] or 0
        ),
    }
    if can_view_factory_operations:
        result.update(
            {
                "green_leaf_dispatched_kg": (
                    receipts.aggregate(total=Sum("dispatched_weight_kg"))[
                        "total"
                    ]
                    or 0
                ),
                "green_leaf_received_kg": (
                    receipts.aggregate(total=Sum("received_weight_kg"))[
                        "total"
                    ]
                    or 0
                ),
                "factory_receipts": receipts.count(),
                "processing_batches": processing_batches.count(),
                "open_processing_batches": processing_batches.filter(
                    processing_end_date__isnull=True
                ).count(),
                "production_records": production_records.count(),
                "green_leaf_processed_kg": (
                    processing_batches.aggregate(
                        total=Sum("green_leaf_processed_kg")
                    )["total"]
                    or 0
                ),
                "green_leaf_input_kg": (
                    processing_batches.aggregate(
                        total=Sum("green_leaf_input_kg")
                    )["total"]
                    or 0
                ),
                "made_tea_output_kg": (
                    production_records.aggregate(
                        total=Sum("made_tea_output_kg")
                    )["total"]
                    or 0
                ),
                "tea_lots": tea_lots.count(),
                "tea_lot_quantity_kg": (
                    tea_lots.aggregate(total=Sum("quantity_kg"))["total"] or 0
                ),
            }
        )
    if factory is not None:
        result["factory"] = {
            "id": factory.pk,
            "code": factory.code,
            "name": factory.name,
        }
    if is_hq_admin:
        payments = FarmerPayment.objects.all()
        sales = TeaSale.objects.all()
        shipments = ExportShipment.objects.all()
        if factory is not None:
            payments = payments.filter(
                farmer__buying_centre__factory_id=factory.pk
            )
            sales = sales.filter(factory_id=factory.pk)
            shipments = shipments.filter(factory_id=factory.pk)
        result["financial"] = {
            "farmer_payments": list(
                payments.order_by()
                .values("currency", "is_synthetic")
                .annotate(
                    records=Count("pk"),
                    amount_due=Sum("amount_due"),
                    amount_paid=Sum("amount_paid"),
                    outstanding_amount=Sum("outstanding_amount"),
                    pending_records=Count(
                        "pk", filter=Q(status="pending")
                    ),
                    partial_records=Count(
                        "pk", filter=Q(status="partial")
                    ),
                    paid_records=Count("pk", filter=Q(status="paid")),
                )
            ),
            "tea_sales": list(
                sales.order_by()
                .values("currency", "is_synthetic")
                .annotate(
                    records=Count("pk"),
                    quantity_kg=Sum("quantity_kg"),
                    gross_amount=Sum("gross_amount"),
                    net_amount=Sum("net_amount"),
                )
            ),
            "export_shipments": list(
                shipments.order_by()
                .values("currency", "is_synthetic")
                .annotate(
                    records=Count("pk"),
                    quantity_kg=Sum("quantity_kg"),
                    gross_amount=Sum("gross_amount"),
                    gross_amount_kes=Sum("gross_amount_kes"),
                )
            ),
        }
    return result


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def dashboard(request):
    return Response(_dashboard_data(get_user_scope(request.user)))


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def factory_dashboard(request, factory_id):
    scope = get_user_scope(request.user)
    return Response(_dashboard_data(scope, factory_id=factory_id))


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def network_map(request):
    scope = get_user_scope(request.user)
    period = request.query_params.get("period")
    if period is not None and period not in {"7", "30", "90", "all"}:
        raise APIValidationError({"period": "Choose 7, 30, 90, or all."})

    factories = apply_user_scope(
        Factory.objects.select_related("county"),
        scope,
        factory_lookup="pk",
        centre_lookup="buying_centres__id",
    )
    centres = apply_user_scope(
        BuyingCentre.objects.select_related("factory", "county"),
        scope,
        factory_lookup="factory_id",
        centre_lookup="pk",
    )
    farmers = apply_user_scope(
        Farmer.objects.all(),
        scope,
        factory_lookup="buying_centre__factory_id",
        centre_lookup="buying_centre_id",
        farmer_lookup="pk",
    )
    collections = apply_user_scope(
        CollectionRecord.objects.filter(status__in=["recorded", "verified"]),
        scope,
        factory_lookup="factory_id",
        centre_lookup="buying_centre_id",
        farmer_lookup="farmer_id",
    )
    if period is not None and period != "all":
        today = timezone.localdate()
        collections = collections.filter(
            collection_date__range=(
                today - timedelta(days=int(period) - 1),
                today,
            )
        )
    centre_farmer_stats = {
        row["buying_centre_id"]: row
        for row in farmers.order_by()
        .values("buying_centre_id")
        .annotate(
            farmer_count=Count("pk"),
            active_farmers=Count("pk", filter=Q(status="active")),
        )
    }
    factory_farmer_stats = {
        row["buying_centre__factory_id"]: row
        for row in farmers.order_by()
        .values("buying_centre__factory_id")
        .annotate(
            farmer_count=Count("pk"),
            active_farmers=Count("pk", filter=Q(status="active")),
        )
    }
    centre_collection_stats = {
        row["buying_centre_id"]: row
        for row in collections.order_by()
        .values("buying_centre_id")
        .annotate(
            collection_count=Count("pk"),
            farmers_with_collection_activity=Count(
                "farmer_id", distinct=True
            ),
            green_leaf_kg=Sum("green_leaf_kg"),
        )
    }
    factory_collection_stats = {
        row["factory_id"]: row
        for row in collections.order_by()
        .values("factory_id")
        .annotate(
            collection_count=Count("pk"),
            farmers_with_collection_activity=Count(
                "farmer_id", distinct=True
            ),
            green_leaf_kg=Sum("green_leaf_kg"),
        )
    }
    centre_counts_by_factory = {
        row["factory_id"]: row["centre_count"]
        for row in centres.order_by()
        .values("factory_id")
        .annotate(centre_count=Count("pk"))
    }
    features = []

    for factory in factories:
        farmer_stats = factory_farmer_stats.get(factory.pk, {})
        collection_stats = factory_collection_stats.get(factory.pk, {})
        features.append(
            {
                "type": "Feature",
                "geometry": geometry_to_geojson(factory.location),
                "properties": {
                    "id": factory.pk,
                    "code": factory.code,
                    "name": factory.name,
                    "type": "factory",
                    "status": factory.status,
                    "county": factory.county.name,
                    "county_id": factory.county_id,
                    "buying_centre_count": centre_counts_by_factory.get(
                        factory.pk, 0
                    ),
                    "farmer_count": farmer_stats.get("farmer_count", 0),
                    "active_farmers": farmer_stats.get("active_farmers", 0),
                    "collection_count": collection_stats.get(
                        "collection_count", 0
                    ),
                    "farmers_with_collection_activity": collection_stats.get(
                        "farmers_with_collection_activity", 0
                    ),
                    "green_leaf_kg": collection_stats.get("green_leaf_kg") or 0,
                },
            }
        )

    for centre in centres:
        farmer_stats = centre_farmer_stats.get(centre.pk, {})
        collection_stats = centre_collection_stats.get(centre.pk, {})
        features.append(
            {
                "type": "Feature",
                "geometry": geometry_to_geojson(centre.location),
                "properties": {
                    "id": centre.pk,
                    "code": centre.code,
                    "name": centre.name,
                    "type": "buying_centre",
                    "status": centre.status,
                    "factory_id": centre.factory_id,
                    "factory_name": centre.factory.name,
                    "county": centre.county.name,
                    "county_id": centre.county_id,
                    "farmer_count": farmer_stats.get("farmer_count", 0),
                    "active_farmers": farmer_stats.get("active_farmers", 0),
                    "collection_count": collection_stats.get(
                        "collection_count", 0
                    ),
                    "farmers_with_collection_activity": collection_stats.get(
                        "farmers_with_collection_activity", 0
                    ),
                    "green_leaf_kg": collection_stats.get("green_leaf_kg") or 0,
                },
            }
        )

    return Response({"type": "FeatureCollection", "features": features})
