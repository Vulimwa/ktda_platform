from rest_framework import serializers

from processing.models import ProcessingBatch, ProductionRecord, TeaLot, TeaLotAllocation
from ktda_platform.api import ValidatedModelSerializer


class ProcessingBatchSerializer(ValidatedModelSerializer):
    scope_field_map = {"FACTORY_MANAGER": ("factory_id", "factory_id")}

    class Meta:
        model = ProcessingBatch
        fields = "__all__"


class ProductionRecordSerializer(ValidatedModelSerializer):
    scope_field_map = {"FACTORY_MANAGER": ("factory_id", "factory_id")}

    class Meta:
        model = ProductionRecord
        fields = "__all__"


class TeaLotSerializer(ValidatedModelSerializer):
    scope_field_map = {"FACTORY_MANAGER": ("factory_id", "factory_id")}

    class Meta:
        model = TeaLot
        fields = "__all__"


class TeaLotAllocationSerializer(ValidatedModelSerializer):
    scope_field_map = {
        "FACTORY_MANAGER": ("tea_lot__factory_id", "factory_id")
    }

    class Meta:
        model = TeaLotAllocation
        fields = "__all__"
