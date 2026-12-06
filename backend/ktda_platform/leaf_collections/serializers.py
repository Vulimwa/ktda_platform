from rest_framework import serializers

from leaf_collections.models import CentreCollection, CollectionRecord, FactoryReceipt
from ktda_platform.api import ValidatedModelSerializer


class CollectionRecordSerializer(ValidatedModelSerializer):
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


class CentreCollectionSerializer(serializers.ModelSerializer):
    class Meta:
        model = CentreCollection
        fields = "__all__"


class FactoryReceiptSerializer(ValidatedModelSerializer):
    scope_field_map = {"FACTORY_MANAGER": ("factory_id", "factory_id")}

    class Meta:
        model = FactoryReceipt
        fields = "__all__"
