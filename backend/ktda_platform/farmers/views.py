from datetime import timedelta

from django.db.models import Sum
from django.utils import timezone
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError as APIValidationError
from rest_framework.response import Response

from farmers.models import Farmer, FarmerAssignment
from farmers.serializers import FarmerAssignmentSerializer, FarmerSerializer
from geography.models import BuyingCentre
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

        farmers = self.get_queryset()
        scope = get_user_scope(request.user)
        collections = CollectionRecord.objects.filter(
            status__in=["recorded", "verified"]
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

        delivered_kg = collections.aggregate(total=Sum("green_leaf_kg"))["total"]
        represented_centre_ids = farmers.values_list(
            "buying_centre_id", flat=True
        ).distinct()
        represented_centres = BuyingCentre.objects.filter(
            pk__in=represented_centre_ids
        ).order_by("name").values("id", "name")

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
                "buying_centres": list(represented_centres),
                "farmers_with_collection_activity": collections.values(
                    "farmer_id"
                ).distinct().count(),
                "green_leaf_kg": delivered_kg or 0,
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
