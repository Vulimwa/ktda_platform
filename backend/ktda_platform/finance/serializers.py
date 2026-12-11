from rest_framework import serializers

from finance.models import ExportShipment, FarmerPayment, TeaSale
from ktda_platform.api import ValidatedModelSerializer


class FarmerPaymentSerializer(ValidatedModelSerializer):
    class Meta:
        model = FarmerPayment
        fields = "__all__"
        read_only_fields = ("amount_paid", "payment_date", "status")

    def validate(self, attrs):
        if self.instance is not None and self.instance.status != FarmerPayment.Status.PENDING:
            raise serializers.ValidationError(
                {"non_field_errors": "Settled payment records cannot be edited."}
            )
        return super().validate(attrs)


class TeaSaleSerializer(ValidatedModelSerializer):
    class Meta:
        model = TeaSale
        fields = "__all__"

    def validate(self, attrs):
        if self.instance is not None:
            raise serializers.ValidationError(
                {"non_field_errors": "Sales records cannot be edited after creation."}
            )
        return super().validate(attrs)


class ExportShipmentSerializer(ValidatedModelSerializer):
    class Meta:
        model = ExportShipment
        fields = "__all__"

    def validate(self, attrs):
        if self.instance is not None:
            raise serializers.ValidationError(
                {"non_field_errors": "Export records cannot be edited after creation."}
            )
        return super().validate(attrs)
