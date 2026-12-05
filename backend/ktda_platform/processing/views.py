from ktda_platform.api import ScopedModelViewSet
from processing.models import ProcessingBatch, ProductionRecord, TeaLot, TeaLotAllocation
from processing.serializers import (
    ProcessingBatchSerializer,
    ProductionRecordSerializer,
    TeaLotAllocationSerializer,
    TeaLotSerializer,
)


FACTORY_ROLES = {"HQ_ADMIN", "FACTORY_MANAGER"}


class ProcessingBatchViewSet(ScopedModelViewSet):
    queryset = ProcessingBatch.objects.select_related("factory")
    serializer_class = ProcessingBatchSerializer
    allowed_roles = FACTORY_ROLES
    write_roles = FACTORY_ROLES
    allow_hard_delete = False
    factory_lookup = "factory_id"
    search_fields = ["code", "factory__name"]
    ordering_fields = ["processing_start_date", "processing_end_date", "code"]
    query_param_filters = {
        "factory": "factory_id",
        "date": "processing_start_date",
        "status": "status",
    }


class ProductionRecordViewSet(ScopedModelViewSet):
    queryset = ProductionRecord.objects.select_related("factory", "batch")
    serializer_class = ProductionRecordSerializer
    allowed_roles = FACTORY_ROLES
    write_roles = FACTORY_ROLES
    allow_hard_delete = False
    factory_lookup = "factory_id"
    search_fields = ["code", "factory__name"]
    ordering_fields = [
        "production_date",
        "made_tea_output_kg",
        "process_loss_kg",
        "code",
    ]
    query_param_filters = {"factory": "factory_id", "date": "production_date"}


class TeaLotViewSet(ScopedModelViewSet):
    queryset = TeaLot.objects.select_related("factory")
    serializer_class = TeaLotSerializer
    allowed_roles = FACTORY_ROLES
    write_roles = FACTORY_ROLES
    allow_hard_delete = False
    factory_lookup = "factory_id"
    search_fields = ["code", "factory__name", "status"]
    ordering_fields = ["lot_date", "quantity_kg", "code"]
    query_param_filters = {
        "factory": "factory_id",
        "date": "lot_date",
        "status": "status",
    }


class TeaLotAllocationViewSet(ScopedModelViewSet):
    queryset = TeaLotAllocation.objects.select_related(
        "tea_lot__factory", "production_record__factory"
    )
    serializer_class = TeaLotAllocationSerializer
    allowed_roles = FACTORY_ROLES
    write_roles = FACTORY_ROLES
    allow_hard_delete = False
    factory_lookup = "tea_lot__factory_id"
    search_fields = ["code", "tea_lot__code", "production_record__code"]
    ordering_fields = ["allocated_kg", "code"]
    query_param_filters = {
        "tea_lot": "tea_lot_id",
        "production_record": "production_record_id",
    }
