from rest_framework import serializers

from leaf_collections.models import CentreCollection, CollectionRecord, FactoryReceipt
from ktda_platform.api import ValidatedModelSerializer, get_user_scope


class CollectionRecordSerializer(ValidatedModelSerializer):
    farmer_name = serializers.CharField(source="farmer.full_name", read_only=True)
    farmer_number = serializers.CharField(source="farmer.farmer_number", read_only=True)
    buying_centre_name = serializers.CharField(
        source="buying_centre.name", read_only=True
    )
    factory_name = serializers.CharField(source="factory.name", read_only=True)

    scope_field_map = {
        "FACTORY_MANAGER": ("factory_id", "factory_id"),
        "CENTRE_CLERK": ("buying_centre_id", "buying_centre_id"),
    }

    class Meta:
        model = CollectionRecord
        fields = "__all__"
        read_only_fields = ("status", "recorded_by")

    def create(self, validated_data):
        request = self.context.get("request")
        if request is not None and request.user.is_authenticated:
            validated_data["recorded_by"] = request.user
        return super().create(validated_data)

    def validate(self, attrs):
        if self.instance is not None and self.instance.status != self.instance.Status.DRAFT:
            raise serializers.ValidationError(
                {"non_field_errors": "Only draft collections can be edited."}
            )
        return super().validate(attrs)


class CentreCollectionSerializer(serializers.ModelSerializer):
    trip_centre_count = serializers.IntegerField(read_only=True)
    trip_code = serializers.CharField(source="trip.code", read_only=True)
    factory_receipt = serializers.SerializerMethodField()

    class Meta:
        model = CentreCollection
        fields = "__all__"

    def _can_view_receipts(self):
        if hasattr(self, "_receipt_access"):
            return self._receipt_access

        request = self.context.get("request")
        if request is None:
            return False
        scope = get_user_scope(request.user)
        self._receipt_access = (
            scope is None
            or scope.role.role_code in {"HQ_ADMIN", "FACTORY_MANAGER"}
        )
        return self._receipt_access

    def get_factory_receipt(self, instance):
        if not self._can_view_receipts() or getattr(
            instance, "trip_centre_count", 0
        ) != 1:
            return None

        try:
            receipt = instance.trip.receipt
        except FactoryReceipt.DoesNotExist:
            return None
        if receipt.factory_id != instance.factory_id:
            return None

        return {
            "id": receipt.pk,
            "code": receipt.code,
            "receipt_date": receipt.receipt_date,
            "dispatched_weight_kg": receipt.dispatched_weight_kg,
            "received_weight_kg": receipt.received_weight_kg,
            "dispatch_variance_kg": (
                receipt.dispatched_weight_kg - receipt.received_weight_kg
            ),
            "data_origin": receipt.data_origin,
            "is_synthetic": receipt.is_synthetic,
        }


class FactoryReceiptSerializer(ValidatedModelSerializer):
    dispatch_variance_kg = serializers.SerializerMethodField()
    scope_field_map = {"FACTORY_MANAGER": ("factory_id", "factory_id")}

    class Meta:
        model = FactoryReceipt
        fields = "__all__"

    def get_dispatch_variance_kg(self, instance):
        return instance.dispatched_weight_kg - instance.received_weight_kg
