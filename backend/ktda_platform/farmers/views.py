from farmers.models import Farmer, FarmerAssignment
from farmers.serializers import FarmerAssignmentSerializer, FarmerSerializer
from ktda_platform.api import ScopedModelViewSet, ScopedReadOnlyModelViewSet


class FarmerViewSet(ScopedModelViewSet):
    queryset = Farmer.objects.select_related("county", "buying_centre__factory")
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
