from rest_framework import serializers

from farmers.models import Farmer, FarmerAssignment
from geography.models import BuyingCentre, Factory
from geography.serializers import GeoJSONField
from ktda_platform.api import ValidatedModelSerializer, get_user_scope


class FarmerFactoryDetailSerializer(serializers.ModelSerializer):
    location = GeoJSONField(read_only=True)

    class Meta:
        model = Factory
        fields = ["id", "code", "name", "location", "status"]


class FarmerCentreDetailSerializer(serializers.ModelSerializer):
    location = GeoJSONField(read_only=True)
    factory = FarmerFactoryDetailSerializer(read_only=True)
    county_name = serializers.CharField(source="county.name", read_only=True)

    class Meta:
        model = BuyingCentre
        fields = [
            "id",
            "code",
            "name",
            "county",
            "county_name",
            "location",
            "factory",
            "status",
            "assignment_is_synthetic",
            "assignment_verification_status",
        ]


class FarmerSerializer(ValidatedModelSerializer):
    county_name = serializers.CharField(source="county.name", read_only=True)
    buying_centre_detail = FarmerCentreDetailSerializer(
        source="buying_centre", read_only=True
    )

    scope_field_map = {
        "FACTORY_MANAGER": ("buying_centre__factory_id", "factory_id"),
        "CENTRE_CLERK": ("buying_centre_id", "buying_centre_id"),
    }

    class Meta:
        model = Farmer
        fields = "__all__"
        read_only_fields = ("status",)

    def validate(self, attrs):
        if (
            self.instance is not None
            and "buying_centre" in attrs
            and attrs["buying_centre"].pk != self.instance.buying_centre_id
        ):
            raise serializers.ValidationError(
                {"buying_centre": "Centre transfers require a separate approved assignment workflow."}
            )
        return super().validate(attrs)

    def to_representation(self, farmer):
        representation = super().to_representation(farmer)
        if not hasattr(self, "_contact_scope"):
            request = self.context.get("request")
            self._contact_scope = (
                get_user_scope(request.user) if request is not None else None
            )
        scope = self._contact_scope
        request = self.context.get("request")
        may_view_contact = request is not None and (
            scope is None
            or scope.role.role_code == "HQ_ADMIN"
            or (
                scope.role.role_code == "FARMER"
                and scope.farmer_id == farmer.pk
            )
        )
        if not may_view_contact:
            representation.pop("contact_placeholder", None)
        return representation


class FarmerAssignmentSerializer(ValidatedModelSerializer):
    class Meta:
        model = FarmerAssignment
        fields = "__all__"
