import json

from django.contrib.gis.geos import GEOSGeometry, Point
from django.contrib.gis.geos.error import GEOSException
from rest_framework import serializers

from geography.models import BuyingCentre, County, Factory
from ktda_platform.api import ValidatedModelSerializer, get_user_scope


def geometry_to_geojson(value):
    if value is None:
        return None

    geometry_type = value.geom_type
    if geometry_type == "Polygon":
        coordinates = [list(ring.coords) for ring in value]
    elif geometry_type == "MultiPolygon":
        coordinates = [
            [list(ring.coords) for ring in polygon]
            for polygon in value
        ]
    elif geometry_type == "MultiPoint":
        coordinates = [list(point.coords) for point in value]
    elif geometry_type == "MultiLineString":
        coordinates = [list(line.coords) for line in value]
    else:
        coordinates = list(value.coords)

    return {"type": geometry_type, "coordinates": coordinates}


class GeoJSONField(serializers.Field):
    def to_internal_value(self, data):
        geometry_types = {
            "POINT": "Point",
            "MULTIPOINT": "MultiPoint",
            "LINESTRING": "LineString",
            "MULTILINESTRING": "MultiLineString",
            "POLYGON": "Polygon",
            "MULTIPOLYGON": "MultiPolygon",
        }
        expected_type = self.parent.Meta.model._meta.get_field(
            self.field_name
        ).geom_type
        geojson_type = geometry_types.get(expected_type, expected_type)
        try:
            if isinstance(data, dict) and {
                "latitude",
                "longitude",
            }.issubset(data):
                if geojson_type != "Point":
                    raise ValueError("Latitude/longitude is only valid for a Point.")
                geometry = Point(
                    float(data["longitude"]),
                    float(data["latitude"]),
                    srid=4326,
                )
            elif isinstance(data, dict) and data.get("type") == geojson_type:
                geometry = GEOSGeometry(json.dumps(data), srid=4326)
            else:
                raise ValueError(f"Expected a {geojson_type} GeoJSON geometry.")
        except (GEOSException, TypeError, ValueError, KeyError) as exc:
            raise serializers.ValidationError(
                f"Provide a valid {geojson_type} geometry in WGS84 (SRID 4326)."
            ) from exc

        if geometry.geom_type != geojson_type or geometry.srid != 4326:
            raise serializers.ValidationError(
                f"Expected a {geojson_type} geometry using SRID 4326."
            )
        if geometry.geom_type == "Point":
            longitude, latitude = geometry.coords
            if not (-180 <= longitude <= 180 and -90 <= latitude <= 90):
                raise serializers.ValidationError(
                    "Point coordinates must be longitude [-180, 180], latitude [-90, 90]."
                )
        return geometry

    def to_representation(self, value):
        return geometry_to_geojson(value)


class CountySerializer(ValidatedModelSerializer):
    boundary = GeoJSONField(required=False, allow_null=True)

    class Meta:
        model = County
        fields = "__all__"


class FactorySerializer(ValidatedModelSerializer):
    location = GeoJSONField()
    county_name = serializers.CharField(source="county.name", read_only=True)
    scope_field_map = {"FACTORY_MANAGER": ("pk", "factory_id")}

    class Meta:
        model = Factory
        fields = "__all__"


class BuyingCentreSerializer(ValidatedModelSerializer):
    location = GeoJSONField()
    county_name = serializers.CharField(source="county.name", read_only=True)
    factory_detail = FactorySerializer(source="factory", read_only=True)
    farmer_count = serializers.IntegerField(read_only=True)
    active_farmer_count = serializers.IntegerField(read_only=True)
    collection_record_count = serializers.IntegerField(
        read_only=True, allow_null=True
    )
    green_leaf_collected_kg = serializers.DecimalField(
        max_digits=12,
        decimal_places=3,
        read_only=True,
        allow_null=True,
    )
    dispatched_weight_kg = serializers.SerializerMethodField()
    received_weight_kg = serializers.SerializerMethodField()
    scope_field_map = {
        "FACTORY_MANAGER": ("factory_id", "factory_id"),
        "CENTRE_CLERK": ("pk", "buying_centre_id"),
    }

    class Meta:
        model = BuyingCentre
        fields = "__all__"

    def get_fields(self):
        fields = super().get_fields()
        request = self.context.get("request")
        if request is None:
            return fields
        scope = get_user_scope(request.user)
        role_code = "HQ_ADMIN" if scope is None else scope.role.role_code
        if role_code in {"FACTORY_MANAGER", "CENTRE_CLERK"}:
            for name in (
                "code",
                "name",
                "county",
                "factory",
                "location",
                "status",
                "source_record_type",
                "assignment_source",
                "assignment_verification_status",
                "assignment_basis",
                "assignment_is_synthetic",
                "verified_at",
            ):
                fields[name].read_only = True
        return fields

    def to_internal_value(self, data):
        request = self.context.get("request")
        if request is not None:
            scope = get_user_scope(request.user)
            role_code = "HQ_ADMIN" if scope is None else scope.role.role_code
            protected_fields = {
                "code",
                "name",
                "county",
                "factory",
                "location",
                "status",
                "source_record_type",
                "assignment_source",
                "assignment_verification_status",
                "assignment_basis",
                "assignment_is_synthetic",
                "verified_at",
            }
            if role_code in {"FACTORY_MANAGER", "CENTRE_CLERK"}:
                submitted_protected_fields = (
                    protected_fields.intersection(data.keys())
                    if hasattr(data, "keys")
                    else set()
                )
                if submitted_protected_fields:
                    raise serializers.ValidationError(
                        {
                            field: "This master-data field requires an authorised change request."
                            for field in sorted(submitted_protected_fields)
                        }
                    )
        return super().to_internal_value(data)

    def validate(self, attrs):
        if (
            self.instance is not None
            and "factory" in attrs
            and attrs["factory"].pk != self.instance.factory_id
        ):
            raise serializers.ValidationError(
                {"factory": "Factory transfers require a separate approved assignment workflow."}
            )
        return super().validate(attrs)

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

    def get_dispatched_weight_kg(self, instance):
        if not self._can_view_receipts():
            return None
        return getattr(instance, "attributed_dispatched_kg", None)

    def get_received_weight_kg(self, instance):
        if not self._can_view_receipts():
            return None
        return getattr(instance, "attributed_received_kg", None)
