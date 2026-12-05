from rest_framework import serializers

from finance.models import ExportShipment, FarmerPayment, TeaSale
from ktda_platform.api import ValidatedModelSerializer


class FarmerPaymentSerializer(ValidatedModelSerializer):
    class Meta:
        model = FarmerPayment
        fields = "__all__"


class TeaSaleSerializer(ValidatedModelSerializer):
    class Meta:
        model = TeaSale
        fields = "__all__"


class ExportShipmentSerializer(ValidatedModelSerializer):
    class Meta:
        model = ExportShipment
        fields = "__all__"
