from geography.models import BuyingCentre, County, Factory
from geography.serializers import (
    BuyingCentreSerializer,
    CountySerializer,
    FactorySerializer,
)
from ktda_platform.api import ScopedModelViewSet, ScopedReadOnlyModelViewSet


class CountyViewSet(ScopedModelViewSet):
    queryset = County.objects.all()
    serializer_class = CountySerializer
    write_roles = {"HQ_ADMIN"}
    factory_lookup = "factories__id"
    search_fields = ["code", "name", "country_code"]
    ordering_fields = ["code", "name"]
    query_param_filters = {"country_code": "country_code"}


class FactoryViewSet(ScopedModelViewSet):
    queryset = Factory.objects.select_related("county")
    serializer_class = FactorySerializer
    write_roles = {"HQ_ADMIN"}
    soft_delete_status = "inactive"
    factory_lookup = "pk"
    search_fields = ["code", "name", "county__name"]
    ordering_fields = ["code", "name", "status"]
    query_param_filters = {"county": "county_id", "status": "status"}


class BuyingCentreViewSet(ScopedModelViewSet):
    queryset = BuyingCentre.objects.select_related("county", "factory")
    serializer_class = BuyingCentreSerializer
    write_roles = {"HQ_ADMIN", "FACTORY_MANAGER"}
    soft_delete_status = "inactive"
    factory_lookup = "factory_id"
    centre_lookup = "pk"
    search_fields = ["code", "name", "county__name", "factory__name"]
    ordering_fields = ["code", "name", "status"]
    query_param_filters = {
        "factory": "factory_id",
        "county": "county_id",
        "status": "status",
    }
