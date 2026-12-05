from django.db.models import Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import viewsets
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from accounts.models import AuditLog
from accounts.serializers import AuditLogSerializer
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
from leaf_collections.models import CollectionRecord
from farmers.models import Farmer
from logistics.models import Vehicle, VehicleTrip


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
        Vehicle.objects.filter(status="active"),
        scope,
        factory_lookup="home_factory_id",
        centre_lookup="trips__route__route_stops__buying_centre_id",
    )
    trips = apply_user_scope(
        VehicleTrip.objects.all(),
        scope,
        factory_lookup="factory_id",
        centre_lookup="route__route_stops__buying_centre_id",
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
        trips = trips.filter(factory_id=factory.pk)
        alerts = alerts.filter(factory_id=factory.pk)
    else:
        factory = None

    today = timezone.localdate()
    result = {
        "as_of": timezone.now(),
        "factories": factories.count(),
        "buying_centres": centres.count(),
        "active_buying_centres": centres.filter(status="active").count(),
        "farmers": farmers.count(),
        "active_farmers": farmers.filter(status="active").count(),
        "active_vehicles": vehicles.distinct().count(),
        "in_progress_trips": trips.filter(status="in_progress").distinct().count(),
        "open_alerts": alerts.distinct().count(),
        "green_leaf_kg_today": collections.filter(
            collection_date=today
        ).aggregate(total=Sum("green_leaf_kg"))["total"] or 0,
    }
    if factory is not None:
        result["factory"] = {
            "id": factory.pk,
            "code": factory.code,
            "name": factory.name,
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
    factories = apply_user_scope(
        Factory.objects.select_related("county"),
        scope,
        factory_lookup="pk",
    )
    centres = apply_user_scope(
        BuyingCentre.objects.select_related("factory", "county"),
        scope,
        factory_lookup="factory_id",
        centre_lookup="pk",
    )
    features = []

    for factory in factories:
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
                },
            }
        )

    for centre in centres:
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
                    "county": centre.county.name,
                },
            }
        )

    return Response({"type": "FeatureCollection", "features": features})
