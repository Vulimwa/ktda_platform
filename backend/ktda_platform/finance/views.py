from finance.models import ExportShipment, FarmerPayment, TeaSale
from finance.serializers import (
    ExportShipmentSerializer,
    FarmerPaymentSerializer,
    TeaSaleSerializer,
)
from ktda_platform.api import ScopedModelViewSet


class FarmerPaymentViewSet(ScopedModelViewSet):
    queryset = FarmerPayment.objects.select_related("farmer", "collection_record")
    serializer_class = FarmerPaymentSerializer
    allowed_roles = {"HQ_ADMIN", "FARMER"}
    write_roles = {"HQ_ADMIN"}
    allow_hard_delete = False
    farmer_lookup = "farmer_id"
    search_fields = ["code", "farmer__farmer_number", "farmer__full_name"]
    ordering_fields = [
        "accrual_date",
        "payment_date",
        "amount_due",
        "amount_paid",
        "status",
        "code",
    ]
    query_param_filters = {
        "farmer": "farmer_id",
        "status": "status",
        "date": "accrual_date",
    }


class TeaSaleViewSet(ScopedModelViewSet):
    queryset = TeaSale.objects.select_related("factory", "tea_lot")
    serializer_class = TeaSaleSerializer
    allowed_roles = {"HQ_ADMIN"}
    write_roles = {"HQ_ADMIN"}
    allow_hard_delete = False
    search_fields = ["code", "factory__name", "tea_lot__code", "sales_channel"]
    ordering_fields = [
        "sale_date",
        "quantity_kg",
        "gross_amount",
        "net_amount",
        "code",
    ]
    query_param_filters = {"factory": "factory_id", "date": "sale_date"}


class ExportShipmentViewSet(ScopedModelViewSet):
    queryset = ExportShipment.objects.select_related("factory", "sale")
    serializer_class = ExportShipmentSerializer
    allowed_roles = {"HQ_ADMIN"}
    write_roles = {"HQ_ADMIN"}
    allow_hard_delete = False
    search_fields = ["code", "factory__name", "destination_placeholder", "status"]
    ordering_fields = ["shipment_date", "quantity_kg", "gross_amount_kes", "code"]
    query_param_filters = {
        "factory": "factory_id",
        "date": "shipment_date",
        "status": "status",
    }
