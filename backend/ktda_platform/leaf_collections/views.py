from ktda_platform.api import ScopedModelViewSet, ScopedReadOnlyModelViewSet
from leaf_collections.models import CentreCollection, CollectionRecord, FactoryReceipt
from leaf_collections.serializers import (
    CentreCollectionSerializer,
    CollectionRecordSerializer,
    FactoryReceiptSerializer,
)


class CollectionRecordViewSet(ScopedModelViewSet):
    queryset = CollectionRecord.objects.select_related(
        "farmer", "buying_centre", "factory", "trip"
    )
    serializer_class = CollectionRecordSerializer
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
        "date": "collection_date",
        "status": "status",
    }


class CentreCollectionViewSet(ScopedReadOnlyModelViewSet):
    queryset = CentreCollection.objects.select_related(
        "buying_centre", "factory", "trip"
    )
    serializer_class = CentreCollectionSerializer
    factory_lookup = "factory_id"
    centre_lookup = "buying_centre_id"
    search_fields = ["code", "buying_centre__name"]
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
    query_param_filters = {"factory": "factory_id", "date": "receipt_date"}
