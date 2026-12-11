from datetime import timedelta

from django.db import transaction
from django.db.models import Count, Q, Sum
from django.utils import timezone
from rest_framework.decorators import action
from rest_framework.exceptions import (
    PermissionDenied,
    ValidationError as APIValidationError,
)
from rest_framework.response import Response

from farmers.models import Farmer, FarmerAssignment
from farmers.serializers import FarmerAssignmentSerializer, FarmerSerializer
from geography.models import BuyingCentre, Factory
from geography.serializers import geometry_to_geojson
from ktda_platform.api import (
    Conflict,
    ScopedModelViewSet,
    ScopedReadOnlyModelViewSet,
    apply_user_scope,
    get_user_scope,
    record_api_audit,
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

    def perform_update(self, serializer):
        scope = get_user_scope(self.request.user)
        role_code = "HQ_ADMIN" if scope is None else scope.role.role_code
        if (
            role_code != "HQ_ADMIN"
            and serializer.instance.status != Farmer.Status.DRAFT
        ):
            raise APIValidationError(
                {"status": "Only draft farmer registrations can be edited before approval."}
            )
        super().perform_update(serializer)

    def perform_destroy(self, instance):
        self._require_action_roles({"HQ_ADMIN", "FACTORY_MANAGER"})
        if instance.status != Farmer.Status.ACTIVE:
            raise APIValidationError(
                {"status": "Only active farmer registrations can be deactivated."}
            )
        super().perform_destroy(instance)

    def _require_action_roles(self, allowed_roles):
        scope = get_user_scope(self.request.user)
        role_code = "HQ_ADMIN" if scope is None else scope.role.role_code
        if role_code not in allowed_roles:
            raise PermissionDenied("Your role cannot perform this farmer action.")

    def _transition(self, farmer, *, from_status, to_status, action_name, reason=None):
        with transaction.atomic():
            farmer = self.get_queryset().select_for_update().get(pk=farmer.pk)
            if farmer.status != from_status:
                raise APIValidationError(
                    {"status": f"Only {from_status} applications can be {action_name}."}
                )
            before = dict(self.get_serializer(farmer).data)
            farmer.status = to_status
            farmer.save(update_fields=["status", "updated_at"])
            if (
                to_status == Farmer.Status.ACTIVE
                and not farmer.centre_history.filter(valid_to__isnull=True).exists()
            ):
                assignment = FarmerAssignment.objects.create(
                    code=f"FAS-{farmer.pk}-{int(timezone.now().timestamp())}",
                    farmer=farmer,
                    buying_centre=farmer.buying_centre,
                    valid_from=timezone.localdate(),
                    assignment_source="operational",
                )
                record_api_audit(
                    self.request.user,
                    "assigned",
                    assignment,
                    {"after": dict(FarmerAssignmentSerializer(assignment).data)},
                )
            changes = {
                "before": before,
                "after": dict(self.get_serializer(farmer).data),
            }
            if reason:
                changes["reason"] = reason
            record_api_audit(
                self.request.user,
                action_name,
                farmer,
                changes,
            )
        return Response(self.get_serializer(farmer).data)

    @action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        self._require_action_roles(
            {"HQ_ADMIN", "FACTORY_MANAGER", "CENTRE_CLERK"}
        )
        farmer = self.get_object()
        if farmer.status not in {Farmer.Status.DRAFT, Farmer.Status.REJECTED}:
            raise APIValidationError(
                {"status": "Only draft or returned applications can be submitted."}
            )
        return self._transition(
            farmer,
            from_status=farmer.status,
            to_status=Farmer.Status.SUBMITTED,
            action_name="submitted",
        )

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        self._require_action_roles({"HQ_ADMIN", "FACTORY_MANAGER"})
        return self._transition(
            self.get_object(),
            from_status=Farmer.Status.SUBMITTED,
            to_status=Farmer.Status.ACTIVE,
            action_name="approved",
        )

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        self._require_action_roles({"HQ_ADMIN", "FACTORY_MANAGER"})
        reason = request.data.get("reason")
        if not isinstance(reason, str) or not reason.strip():
            raise APIValidationError({"reason": "A rejection reason is required."})
        return self._transition(
            self.get_object(),
            from_status=Farmer.Status.SUBMITTED,
            to_status=Farmer.Status.REJECTED,
            action_name="rejected",
            reason=reason.strip(),
        )

    @action(detail=True, methods=["post"], url_path="return-for-correction")
    def return_for_correction(self, request, pk=None):
        self._require_action_roles({"HQ_ADMIN", "FACTORY_MANAGER"})
        reason = request.data.get("reason")
        if not isinstance(reason, str) or not reason.strip():
            raise APIValidationError({"reason": "A correction reason is required."})
        return self._transition(
            self.get_object(),
            from_status=Farmer.Status.SUBMITTED,
            to_status=Farmer.Status.DRAFT,
            action_name="returned_for_correction",
            reason=reason.strip(),
        )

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

    def perform_destroy(self, instance):
        if instance.status != Farmer.Status.ACTIVE:
            raise APIValidationError(
                {"status": "Only active farmers can be deactivated."}
            )
        if instance.payments.filter(outstanding_amount__gt=0).exists():
            raise Conflict("Resolve outstanding payments before deactivating this farmer.")
        if instance.collections.filter(status="recorded").exists():
            raise Conflict("Resolve submitted collections before deactivating this farmer.")
        super().perform_destroy(instance)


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
