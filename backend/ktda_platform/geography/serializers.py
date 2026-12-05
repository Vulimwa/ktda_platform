import json

from django.contrib.gis.geos import GEOSGeometry, Point
from django.contrib.gis.geos.error import GEOSException
from rest_framework import serializers

from geography.models import BuyingCentre, County, Factory
from ktda_platform.api import ValidatedModelSerializer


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
    scope_field_map = {"FACTORY_MANAGER": ("pk", "factory_id")}

    class Meta:
        model = Factory
        fields = "__all__"


class BuyingCentreSerializer(ValidatedModelSerializer):
    location = GeoJSONField()
    scope_field_map = {"FACTORY_MANAGER": ("factory_id", "factory_id")}

    class Meta:
        model = BuyingCentre
        fields = "__all__"
