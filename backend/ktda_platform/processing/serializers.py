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

    def validate(self, attrs):
        if self.instance is not None:
            raise serializers.ValidationError(
                {"non_field_errors": "Production records are immutable after creation."}
            )
        return super().validate(attrs)


class TeaLotSerializer(ValidatedModelSerializer):
    scope_field_map = {"FACTORY_MANAGER": ("factory_id", "factory_id")}

    class Meta:
        model = TeaLot
        fields = "__all__"

    def validate(self, attrs):
        if self.instance is not None and (
            self.instance.allocations.exists() or self.instance.sales.exists()
        ):
            raise serializers.ValidationError(
                {"non_field_errors": "Allocated or sold tea lots cannot be edited."}
            )
        return super().validate(attrs)


class TeaLotAllocationSerializer(ValidatedModelSerializer):
    scope_field_map = {
        "FACTORY_MANAGER": ("tea_lot__factory_id", "factory_id")
    }

    class Meta:
        model = TeaLotAllocation
        fields = "__all__"

    def validate(self, attrs):
        if (
            self.instance is not None
            and "tea_lot" in attrs
            and attrs["tea_lot"].pk != self.instance.tea_lot_id
        ):
            raise serializers.ValidationError(
                {"tea_lot": "An allocation cannot be moved to another tea lot."}
            )
        return super().validate(attrs)
