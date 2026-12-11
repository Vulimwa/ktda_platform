from datetime import timedelta

from django.db.models import (
    Count,
    DecimalField,
    IntegerField,
    OuterRef,
    Q,
    Subquery,
    Sum,
)
from django.utils import timezone
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.exceptions import ValidationError as APIValidationError
from rest_framework.response import Response

from farmers.models import Farmer
from geography.models import BuyingCentre, County, Factory
from geography.serializers import (
    BuyingCentreSerializer,
    CountySerializer,
    FactorySerializer,
)
from ktda_platform.api import (
    Conflict,
    ScopedModelViewSet,
    apply_user_scope,
    get_user_scope,
)
from leaf_collections.models import CentreCollection, CollectionRecord, FactoryReceipt


class CountyViewSet(ScopedModelViewSet):
    queryset = County.objects.all()
    serializer_class = CountySerializer
    allowed_roles = {"HQ_ADMIN", "FACTORY_MANAGER", "CENTRE_CLERK"}
    write_roles = {"HQ_ADMIN"}
    factory_lookup = "factories__id"
    centre_lookup = "factories__buying_centres__id"
    search_fields = ["code", "name", "country_code"]
    ordering_fields = ["code", "name"]
    query_param_filters = {"country_code": "country_code"}


class FactoryViewSet(ScopedModelViewSet):
    queryset = Factory.objects.select_related("county")
    serializer_class = FactorySerializer
    allowed_roles = {"HQ_ADMIN", "FACTORY_MANAGER", "CENTRE_CLERK"}
    write_roles = {"HQ_ADMIN"}
    soft_delete_status = "inactive"
    factory_lookup = "pk"
    centre_lookup = "buying_centres__id"
    search_fields = ["code", "name", "county__name"]
    ordering_fields = ["code", "name", "status"]
    query_param_filters = {"county": "county_id", "status": "status"}

    def perform_destroy(self, instance):
        if instance.buying_centres.filter(status="active").exists():
            raise Conflict("Deactivate or transfer active buying centres first.")
        if instance.vehicles.filter(status="active").exists():
            raise Conflict("Reassign or deactivate active vehicles first.")
        if instance.trips.filter(status__in=["planned", "in_progress"]).exists():
            raise Conflict("Resolve planned or in-progress trips first.")
        super().perform_destroy(instance)


class BuyingCentreViewSet(ScopedModelViewSet):
    queryset = BuyingCentre.objects.select_related("county", "factory")
    serializer_class = BuyingCentreSerializer
    allowed_roles = {"HQ_ADMIN", "FACTORY_MANAGER", "CENTRE_CLERK"}
    write_roles = {"HQ_ADMIN", "FACTORY_MANAGER", "CENTRE_CLERK"}
    soft_delete_status = "inactive"
    factory_lookup = "factory_id"
    centre_lookup = "pk"
    search_fields = ["code", "name", "county__name", "factory__name"]
    ordering = ["name", "pk"]
    ordering_fields = [
        "code",
        "name",
        "status",
        "farmer_count",
        "green_leaf_collected_kg",
    ]
    query_param_filters = {
        "factory": "factory_id",
        "county": "county_id",
        "status": "status",
        "buying_centre": "id",
    }

    def create(self, request, *args, **kwargs):
        scope = get_user_scope(request.user)
        role_code = "HQ_ADMIN" if scope is None else scope.role.role_code
        if role_code != "HQ_ADMIN":
            raise PermissionDenied(
                "Only HQ administrators can create buying centre master records."
            )
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        scope = get_user_scope(self.request.user)
        role_code = "HQ_ADMIN" if scope is None else scope.role.role_code
        if role_code != "HQ_ADMIN":
            raise PermissionDenied(
                "Only HQ administrators can create buying centre master records."
            )
        super().perform_create(serializer)

    def get_queryset(self):
        centres = super().get_queryset()
        period = self.request.query_params.get("period")
        period_range = None
        if period is not None:
            if period not in {"7", "30", "90", "all"}:
                raise APIValidationError(
                    {"period": "Choose 7, 30, 90, or all."}
                )
            if period != "all":
                today = timezone.localdate()
                period_range = (
                    today - timedelta(days=int(period) - 1),
                    today,
                )

        active_collections = CollectionRecord.objects.filter(
            buying_centre_id=OuterRef("pk"),
            status__in=["recorded", "verified"],
        )
        if period_range is not None:
            active_collections = active_collections.filter(
                collection_date__range=period_range
            )
        unique_trip_ids = (
            CentreCollection.objects.order_by()
            .values("trip_id")
            .annotate(centre_count=Count("pk"))
            .filter(centre_count=1)
            .values("trip_id")
        )
        attributed_trips = CentreCollection.objects.filter(
            buying_centre_id=OuterRef(OuterRef("pk")),
            trip_id__in=Subquery(unique_trip_ids),
        ).order_by().values("trip_id")
        if period_range is not None:
            attributed_trips = attributed_trips.filter(
                collection_date__range=period_range
            )

        def attributed_receipt_total(field_name):
            receipts = FactoryReceipt.objects.filter(
                trip_id__in=Subquery(attributed_trips)
            )
            if period_range is not None:
                receipts = receipts.filter(receipt_date__range=period_range)
            return Subquery(
                receipts.order_by()
                .values("factory_id")
                .annotate(total=Sum(field_name))
                .values("total")[:1],
                output_field=DecimalField(max_digits=12, decimal_places=3),
            )

        return centres.annotate(
            farmer_count=Count("farmers", distinct=True),
            active_farmer_count=Count(
                "farmers",
                filter=Q(farmers__status="active"),
                distinct=True,
            ),
            collection_record_count=Subquery(
                active_collections.order_by()
                .values("buying_centre_id")
                .annotate(total=Count("pk"))
                .values("total")[:1],
                output_field=IntegerField(),
            ),
            green_leaf_collected_kg=Subquery(
                active_collections.order_by()
                .values("buying_centre_id")
                .annotate(total=Sum("green_leaf_kg"))
                .values("total")[:1],
                output_field=DecimalField(max_digits=12, decimal_places=3),
            ),
            attributed_dispatched_kg=attributed_receipt_total(
                "dispatched_weight_kg"
            ),
            attributed_received_kg=attributed_receipt_total(
                "received_weight_kg"
            ),
        )

    def perform_destroy(self, instance):
        scope = get_user_scope(self.request.user)
        role_code = "HQ_ADMIN" if scope is None else scope.role.role_code
        if role_code not in {"HQ_ADMIN", "FACTORY_MANAGER"}:
            raise PermissionDenied(
                "Your role cannot deactivate a buying centre."
            )
        if instance.farmers.filter(status="active").exists():
            raise Conflict("Transfer or deactivate active farmers first.")
        if instance.routes.filter(status="active").exists():
            raise Conflict("Remove this centre from active routes first.")
        if instance.collections.filter(status__in=["recorded", "verified"]).exists():
            raise Conflict("Resolve recorded collections before deactivation.")
        super().perform_destroy(instance)

    @action(detail=False, methods=["get"], url_path="summary")
    def summary(self, request):
        period = request.query_params.get("period", "30")
        if period not in {"7", "30", "90", "all"}:
            raise APIValidationError(
                {"period": "Choose 7, 30, 90, or all."}
            )

        centres = self.filter_queryset(self.get_queryset())
        centre_ids = centres.order_by().values("pk")
        scope = get_user_scope(request.user)
        farmers = apply_user_scope(
            Farmer.objects.filter(buying_centre_id__in=centre_ids),
            scope,
            factory_lookup="buying_centre__factory_id",
            centre_lookup="buying_centre_id",
            farmer_lookup="pk",
        )
        all_collections = apply_user_scope(
            CollectionRecord.objects.filter(
                buying_centre_id__in=centre_ids,
                status__in=["recorded", "verified"],
            ),
            scope,
            factory_lookup="factory_id",
            centre_lookup="buying_centre_id",
        )

        today = timezone.localdate()
        if period == "all":
            period_start = None
            period_end = None
        else:
            period_end = today
            period_start = today - timedelta(days=int(period) - 1)
        collections = all_collections
        if period_start is not None:
            collections = collections.filter(
                collection_date__range=(period_start, period_end)
            )

        daily_collection_activity = list(
            all_collections.filter(
                collection_date__range=(today - timedelta(days=13), today)
            )
            .order_by()
            .values("collection_date")
            .annotate(
                record_count=Count("pk"),
                green_leaf_kg=Sum("green_leaf_kg"),
            )
            .order_by("collection_date")
        )
        monthly_collection_activity = list(
            all_collections.order_by()
            .values("collection_date__year", "collection_date__month")
            .annotate(
                record_count=Count("pk"),
                green_leaf_kg=Sum("green_leaf_kg"),
            )
            .order_by("collection_date__year", "collection_date__month")
        )
        collection_totals = collections.aggregate(
            record_count=Count("pk"),
            green_leaf_kg=Sum("green_leaf_kg"),
        )
        factory_rows = list(
            centres.order_by()
            .values("factory_id", "factory__code", "factory__name")
            .annotate(
                centre_count=Count("pk", distinct=True),
                active_centre_count=Count(
                    "pk",
                    filter=Q(status="active"),
                    distinct=True,
                ),
                associated_farmers=Count("farmers", distinct=True),
            )
            .order_by("factory__name")
        )
        factory_collection_totals = {
            row["factory_id"]: row
            for row in collections.order_by()
            .values("factory_id", "factory__code", "factory__name")
            .annotate(
                collection_record_count=Count("pk"),
                green_leaf_collected_kg=Sum("green_leaf_kg"),
            )
        }
        receipt_access = (
            scope is None
            or scope.role.role_code in {"HQ_ADMIN", "FACTORY_MANAGER"}
        )
        dispatched_kg = None
        received_kg = None
        receipt_count = None
        unallocated_trip_count = None
        factory_receipt_totals = {}

        if receipt_access:
            scoped_centre_collections = apply_user_scope(
                CentreCollection.objects.all(),
                scope,
                factory_lookup="factory_id",
                centre_lookup="buying_centre_id",
            )
            unique_trip_ids = (
                CentreCollection.objects.order_by()
                .values("trip_id")
                .annotate(centre_count=Count("pk"))
                .filter(centre_count=1)
                .values("trip_id")
            )
            ambiguous_trip_ids = (
                CentreCollection.objects.order_by()
                .values("trip_id")
                .annotate(centre_count=Count("pk"))
                .filter(centre_count__gt=1)
                .values("trip_id")
            )
            centre_trips = scoped_centre_collections.filter(
                buying_centre_id__in=centre_ids,
                trip_id__in=Subquery(unique_trip_ids),
            )
            if period_start is not None:
                centre_trips = centre_trips.filter(
                    collection_date__range=(period_start, period_end)
                )

            receipts = apply_user_scope(
                FactoryReceipt.objects.filter(
                    trip_id__in=centre_trips.order_by()
                    .values("trip_id")
                    .distinct()
                ),
                scope,
                factory_lookup="factory_id",
            )
            if period_start is not None:
                receipts = receipts.filter(
                    receipt_date__range=(period_start, period_end)
                )
            receipt_totals = receipts.aggregate(
                receipt_count=Count("pk"),
                dispatched_kg=Sum("dispatched_weight_kg"),
                received_kg=Sum("received_weight_kg"),
            )
            factory_receipt_totals = {
                row["factory_id"]: row
                for row in receipts.order_by()
                .values("factory_id", "factory__code", "factory__name")
                .annotate(
                    green_leaf_dispatched_kg=Sum("dispatched_weight_kg"),
                    green_leaf_received_kg=Sum("received_weight_kg"),
                )
            }
            receipt_count = receipt_totals["receipt_count"]
            dispatched_kg = receipt_totals["dispatched_kg"] or 0
            received_kg = receipt_totals["received_kg"] or 0
            unallocated_trip_count = (
                scoped_centre_collections.filter(
                    buying_centre_id__in=centre_ids,
                    trip_id__in=Subquery(ambiguous_trip_ids),
                )
                .values("trip_id")
                .distinct()
                .count()
            )

        factory_distribution_by_id = {}
        for factory_row in factory_rows:
            factory_id = factory_row["factory_id"]
            factory_distribution_by_id[factory_id] = {
                "factory_id": factory_id,
                "factory_code": factory_row["factory__code"],
                "factory_name": (
                    factory_row["factory__name"] or "Unassigned factory"
                ),
                "centre_count": factory_row["centre_count"],
                "active_centre_count": factory_row["active_centre_count"],
                "associated_farmers": factory_row["associated_farmers"],
                "collection_record_count": 0,
                "green_leaf_collected_kg": 0,
                "green_leaf_dispatched_kg": 0 if receipt_access else None,
                "green_leaf_received_kg": 0 if receipt_access else None,
            }

        for factory_id, totals in factory_collection_totals.items():
            distribution = factory_distribution_by_id.setdefault(
                factory_id,
                {
                    "factory_id": factory_id,
                    "factory_code": totals["factory__code"],
                    "factory_name": (
                        totals["factory__name"] or "Unassigned factory"
                    ),
                    "centre_count": 0,
                    "active_centre_count": 0,
                    "associated_farmers": 0,
                    "collection_record_count": 0,
                    "green_leaf_collected_kg": 0,
                    "green_leaf_dispatched_kg": 0 if receipt_access else None,
                    "green_leaf_received_kg": 0 if receipt_access else None,
                },
            )
            distribution["collection_record_count"] = totals[
                "collection_record_count"
            ]
            distribution["green_leaf_collected_kg"] = (
                totals["green_leaf_collected_kg"] or 0
            )

        for factory_id, totals in factory_receipt_totals.items():
            distribution = factory_distribution_by_id.setdefault(
                factory_id,
                {
                    "factory_id": factory_id,
                    "factory_code": totals["factory__code"],
                    "factory_name": (
                        totals["factory__name"] or "Unassigned factory"
                    ),
                    "centre_count": 0,
                    "active_centre_count": 0,
                    "associated_farmers": 0,
                    "collection_record_count": 0,
                    "green_leaf_collected_kg": 0,
                    "green_leaf_dispatched_kg": 0,
                    "green_leaf_received_kg": 0,
                },
            )
            distribution["green_leaf_dispatched_kg"] = (
                totals["green_leaf_dispatched_kg"] or 0
            )
            distribution["green_leaf_received_kg"] = (
                totals["green_leaf_received_kg"] or 0
            )

        factory_distribution = sorted(
            factory_distribution_by_id.values(),
            key=lambda row: row["factory_name"].casefold(),
        )

        return Response(
            {
                "period": period,
                "period_start": period_start,
                "period_end": period_end,
                "total_centres": centres.count(),
                "active_centres": centres.filter(status="active").count(),
                "associated_farmers": farmers.count(),
                "collection_record_count": collection_totals["record_count"],
                "daily_collection_activity": daily_collection_activity,
                "monthly_collection_activity": monthly_collection_activity,
                "green_leaf_collected_kg": (
                    collection_totals["green_leaf_kg"] or 0
                ),
                "factory_distribution": factory_distribution,
                "centres_without_collection_records": centres.exclude(
                    pk__in=collections.order_by()
                    .values("buying_centre_id")
                    .distinct()
                ).count(),
                "receipt_access": receipt_access,
                "receipt_count": receipt_count,
                "green_leaf_dispatched_kg": dispatched_kg,
                "green_leaf_received_kg": received_kg,
                "unallocated_trip_count": unallocated_trip_count,
            }
        )
