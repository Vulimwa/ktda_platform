from datetime import timedelta

from django.db.models import Count, Q, Sum
from django.utils import timezone
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError as APIValidationError
from rest_framework.response import Response

from farmers.models import Farmer, FarmerAssignment
from farmers.serializers import FarmerAssignmentSerializer, FarmerSerializer
from geography.models import BuyingCentre, Factory
from geography.serializers import geometry_to_geojson
from ktda_platform.api import (
    ScopedModelViewSet,
    ScopedReadOnlyModelViewSet,
    apply_user_scope,
    get_user_scope,
)
from leaf_collections.models import CollectionRecord


class FarmerViewSet(ScopedModelViewSet):
    queryset = Farmer.objects.select_related(
        "county",
        "buying_centre__county",
        "buying_centre__factory",
    )
    serializer_class = FarmerSerializer
    write_roles = {"HQ_ADMIN", "FACTORY_MANAGER", "CENTRE_CLERK"}
    soft_delete_status = "inactive"
    factory_lookup = "buying_centre__factory_id"
    centre_lookup = "buying_centre_id"
    farmer_lookup = "pk"
    search_fields = [
        "code",
        "farmer_number",
        "full_name",
        "county__name",
        "buying_centre__name",
        "buying_centre__factory__name",
    ]
    ordering_fields = [
        "code",
        "farmer_number",
        "full_name",
        "registration_date",
        "status",
    ]
    query_param_filters = {
        "buying_centre": "buying_centre_id",
        "factory": "buying_centre__factory_id",
        "county": "county_id",
        "status": "status",
    }

    @action(detail=False, methods=["get"], url_path="summary")
    def summary(self, request):
        period = request.query_params.get("period", "30")
        if period not in {"7", "30", "90", "all"}:
            raise APIValidationError(
                {"period": "Choose 7, 30, 90, or all."}
            )

        all_farmers = self.get_queryset()
        farmers = self.filter_queryset(all_farmers)
        scope = get_user_scope(request.user)
        collections = CollectionRecord.objects.filter(
            status__in=["recorded", "verified"],
            farmer_id__in=farmers.order_by().values("pk"),
        )
        # Delivery records keep the centre and factory assigned on delivery day.
        collections = apply_user_scope(
            collections,
            scope,
            factory_lookup="factory_id",
            centre_lookup="buying_centre_id",
            farmer_lookup="farmer_id",
        )

        today = timezone.localdate()
        if period != "all":
            period_end = today
            period_start = today - timedelta(days=int(period) - 1)
            collections = collections.filter(
                collection_date__range=(period_start, period_end)
            )
        else:
            period_start = None
            period_end = None

        factory_farmer_stats = {
            row["buying_centre__factory_id"]: row
            for row in farmers.order_by()
            .values("buying_centre__factory_id")
            .annotate(
                farmer_count=Count("pk"),
                active_farmers=Count("pk", filter=Q(status="active")),
                buying_centre_count=Count("buying_centre_id", distinct=True),
            )
        }
        centre_farmer_stats = {
            row["buying_centre_id"]: row
            for row in farmers.order_by()
            .values("buying_centre_id")
            .annotate(
                farmer_count=Count("pk"),
                active_farmers=Count("pk", filter=Q(status="active")),
            )
        }
        factory_collection_stats = {
            row["farmer__buying_centre__factory_id"]: row
            for row in collections.order_by()
            .values("farmer__buying_centre__factory_id")
            .annotate(
                collection_count=Count("pk"),
                farmers_with_collection_activity=Count(
                    "farmer_id", distinct=True
                ),
                green_leaf_kg=Sum("green_leaf_kg"),
            )
        }
        centre_collection_stats = {
            row["farmer__buying_centre_id"]: row
            for row in collections.order_by()
            .values("farmer__buying_centre_id")
            .annotate(
                collection_count=Count("pk"),
                farmers_with_collection_activity=Count(
                    "farmer_id", distinct=True
                ),
                green_leaf_kg=Sum("green_leaf_kg"),
            )
        }
        collection_summary = collections.aggregate(
            collection_count=Count("pk"),
            total=Sum("green_leaf_kg"),
        )
        represented_centre_ids = farmers.values_list(
            "buying_centre_id", flat=True
        ).distinct()
        represented_centres = list(BuyingCentre.objects.filter(
            pk__in=represented_centre_ids
        ).order_by("name").values("id", "name"))
        represented_factory_ids = tuple(factory_farmer_stats)
        map_centres = []
        centres_by_factory = {}

        for centre in BuyingCentre.objects.filter(
            pk__in=centre_farmer_stats
        ).select_related("county", "factory").order_by("name"):
            farmer_stats = centre_farmer_stats[centre.pk]
            collection_stats = centre_collection_stats.get(centre.pk, {})
            map_centre = {
                "id": centre.pk,
                "code": centre.code,
                "name": centre.name,
                "type": "buying_centre",
                "status": centre.status,
                "county": centre.county.name,
                "factory_id": centre.factory_id,
                "factory_name": centre.factory.name,
                "location": geometry_to_geojson(centre.location),
                "farmer_count": farmer_stats["farmer_count"],
                "active_farmers": farmer_stats["active_farmers"],
                "collection_count": collection_stats.get("collection_count", 0),
                "farmers_with_collection_activity": collection_stats.get(
                    "farmers_with_collection_activity", 0
                ),
                "green_leaf_kg": collection_stats.get("green_leaf_kg") or 0,
            }
            map_centres.append(map_centre)
            centres_by_factory.setdefault(centre.factory_id, []).append(
                {
                    "id": centre.pk,
                    "code": centre.code,
                    "name": centre.name,
                    "farmer_count": farmer_stats["farmer_count"],
                    "active_farmers": farmer_stats["active_farmers"],
                }
            )

        map_factories = []
        for factory in Factory.objects.filter(
            pk__in=represented_factory_ids
        ).select_related("county").order_by("name"):
            farmer_stats = factory_farmer_stats[factory.pk]
            collection_stats = factory_collection_stats.get(factory.pk, {})
            map_factories.append(
                {
                    "id": factory.pk,
                    "code": factory.code,
                    "name": factory.name,
                    "type": "factory",
                    "status": factory.status,
                    "county": factory.county.name,
                    "location": geometry_to_geojson(factory.location),
                    "farmer_count": farmer_stats["farmer_count"],
                    "active_farmers": farmer_stats["active_farmers"],
                    "buying_centre_count": farmer_stats["buying_centre_count"],
                    "buying_centres": centres_by_factory.get(factory.pk, []),
                    "collection_count": collection_stats.get("collection_count", 0),
                    "farmers_with_collection_activity": collection_stats.get(
                        "farmers_with_collection_activity", 0
                    ),
                    "green_leaf_kg": collection_stats.get("green_leaf_kg") or 0,
                }
            )

        available_centre_ids = all_farmers.order_by().values_list(
            "buying_centre_id", flat=True
        ).distinct()
        available_factory_ids = all_farmers.order_by().values_list(
            "buying_centre__factory_id", flat=True
        ).distinct()
        available_centres = list(
            BuyingCentre.objects.filter(pk__in=available_centre_ids)
            .order_by("name")
            .values("id", "name", "factory_id")
        )
        available_factories = list(
            Factory.objects.filter(pk__in=available_factory_ids)
            .order_by("name")
            .values("id", "name")
        )

        return Response(
            {
                "period": period,
                "period_start": period_start,
                "period_end": period_end,
                "total_farmers": farmers.count(),
                "active_farmers": farmers.filter(status="active").count(),
                "buying_centres_represented": farmers.values(
                    "buying_centre_id"
                ).distinct().count(),
                "buying_centres": represented_centres,
                "available_buying_centres": available_centres,
                "available_factories": available_factories,
                "farmers_with_collection_activity": collections.values(
                    "farmer_id"
                ).distinct().count(),
                "collection_count": collection_summary["collection_count"],
                "green_leaf_kg": collection_summary["total"] or 0,
                "map": {
                    "factories": map_factories,
                    "buying_centres": map_centres,
                },
            }
        )


class FarmerAssignmentViewSet(ScopedReadOnlyModelViewSet):
    queryset = FarmerAssignment.objects.select_related(
        "farmer__buying_centre__factory", "buying_centre"
    )
    serializer_class = FarmerAssignmentSerializer
    factory_lookup = "farmer__buying_centre__factory_id"
    centre_lookup = "buying_centre_id"
    farmer_lookup = "farmer_id"
    search_fields = [
        "code",
        "farmer__farmer_number",
        "farmer__full_name",
        "buying_centre__name",
    ]
    ordering_fields = ["code", "valid_from", "valid_to"]
    query_param_filters = {
        "farmer": "farmer_id",
        "buying_centre": "buying_centre_id",
    }
