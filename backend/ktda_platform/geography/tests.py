from django.contrib.gis.geos import Point
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import AuditLog, Role, User, UserScope
from geography.models import BuyingCentre, County, Factory


class GeographyAPITests(TestCase):
    def setUp(self):
        self.county = County.objects.create(
            code="COUNTY-TEST-1",
            name="Test County One",
            source_record_type="source_supplied",
        )
        other_county = County.objects.create(
            code="COUNTY-TEST-2",
            name="Test County Two",
            source_record_type="source_supplied",
        )
        self.factory = Factory.objects.create(
            code="FACTORY-TEST-1",
            name="Test Factory One",
            county=self.county,
            location=Point(34.7, -0.1, srid=4326),
            source_record_type="source_supplied",
        )
        self.other_factory = Factory.objects.create(
            code="FACTORY-TEST-2",
            name="Test Factory Two",
            county=other_county,
            location=Point(35.0, -0.2, srid=4326),
            source_record_type="source_supplied",
        )
        self.centre = BuyingCentre.objects.create(
            code="CENTRE-TEST-1",
            name="Test Centre One",
            county=self.county,
            factory=self.factory,
            location=Point(34.8, -0.15, srid=4326),
            source_record_type="source_supplied",
            assignment_source="user_specified_assignment",
            assignment_verification_status="verified",
        )
        BuyingCentre.objects.create(
            code="CENTRE-TEST-2",
            name="Test Centre Two",
            county=other_county,
            factory=self.other_factory,
            location=Point(35.1, -0.25, srid=4326),
            source_record_type="source_supplied",
            assignment_source="user_specified_assignment",
            assignment_verification_status="verified",
        )

        self.user = User.objects.create_user(
            username="manager@example.test", password="test-password-123"
        )
        role = Role.objects.create(
            code="ROLE-FACTORY-TEST",
            role_code=Role.Code.FACTORY_MANAGER,
            permissions_summary="Factory-scoped access",
        )
        UserScope.objects.create(
            code="SCOPE-FACTORY-TEST",
            user=self.user,
            role=role,
            scope_type=UserScope.Type.FACTORY,
            factory=self.factory,
        )
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def test_factory_manager_sees_only_their_factory_and_centres(self):
        factories = self.client.get("/api/v1/geography/factories/")
        centres = self.client.get("/api/v1/geography/buying-centres/")

        self.assertEqual(factories.status_code, 200)
        self.assertEqual(factories.data["count"], 1)
        self.assertEqual(factories.data["results"][0]["id"], self.factory.pk)
        self.assertEqual(centres.data["count"], 1)
        self.assertEqual(centres.data["results"][0]["id"], self.centre.pk)

    def test_map_returns_geojson_features_with_coordinate_order(self):
        response = self.client.get("/api/v1/intelligence/map/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["type"], "FeatureCollection")
        self.assertEqual(len(response.data["features"]), 2)
        factory_feature = next(
            feature
            for feature in response.data["features"]
            if feature["properties"]["type"] == "factory"
        )
        self.assertEqual(factory_feature["geometry"]["type"], "Point")
        self.assertEqual(factory_feature["geometry"]["coordinates"], [34.7, -0.1])

    def test_factory_manager_cannot_write_factory_master_data(self):
        response = self.client.post(
            "/api/v1/geography/factories/",
            {"code": "NEW", "name": "New Factory"},
            format="json",
        )

        self.assertEqual(response.status_code, 403)

    def test_factory_manager_can_create_update_and_deactivate_centre(self):
        response = self.client.post(
            "/api/v1/geography/buying-centres/",
            {
                "code": "CENTRE-MANAGER-CREATED",
                "name": "Manager Created Centre",
                "county": self.county.pk,
                "factory": self.factory.pk,
                "location": {
                    "type": "Point",
                    "coordinates": [34.9, -0.3],
                },
                "status": "active",
                "source_record_type": "user_entered",
                "assignment_source": "user_specified_assignment",
                "assignment_verification_status": "verified",
                "assignment_basis": "Test assignment",
                "assignment_is_synthetic": False,
                "address": "",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        centre_id = response.data["id"]
        self.assertEqual(response.data["location"]["coordinates"], [34.9, -0.3])

        update = self.client.patch(
            f"/api/v1/geography/buying-centres/{centre_id}/",
            {
                "name": "Updated Manager Centre",
                "location": {"latitude": -0.31, "longitude": 34.91},
            },
            format="json",
        )
        self.assertEqual(update.status_code, 200, update.data)
        self.assertEqual(update.data["name"], "Updated Manager Centre")
        self.assertEqual(
            update.data["location"]["coordinates"], [34.91, -0.31]
        )

        delete = self.client.delete(
            f"/api/v1/geography/buying-centres/{centre_id}/"
        )
        self.assertEqual(delete.status_code, 204)
        self.assertEqual(
            BuyingCentre.objects.get(pk=centre_id).status,
            "inactive",
        )
        self.assertEqual(
            AuditLog.objects.filter(
                model_label="geography.buyingcentre",
                object_code="CENTRE-MANAGER-CREATED",
            ).count(),
            3,
        )

    def test_map_location_rejects_out_of_range_google_maps_coordinates(self):
        response = self.client.post(
            "/api/v1/geography/buying-centres/",
            {
                "code": "CENTRE-INVALID-COORDINATES",
                "name": "Invalid Coordinates Centre",
                "county": self.county.pk,
                "factory": self.factory.pk,
                "location": {"latitude": 91, "longitude": 34.9},
                "source_record_type": "user_entered",
                "assignment_source": "user_specified_assignment",
                "assignment_verification_status": "verified",
                "assignment_is_synthetic": False,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("location", response.data)

    def test_factory_manager_cannot_create_centre_in_another_factory(self):
        response = self.client.post(
            "/api/v1/geography/buying-centres/",
            {
                "code": "CENTRE-OUT-OF-SCOPE",
                "name": "Out of Scope Centre",
                "county": self.other_factory.county_id,
                "factory": self.other_factory.pk,
                "location": {"type": "Point", "coordinates": [35.0, -0.2]},
                "status": "active",
                "source_record_type": "user_entered",
                "assignment_source": "user_specified_assignment",
                "assignment_verification_status": "verified",
                "assignment_basis": "",
                "assignment_is_synthetic": False,
                "address": "",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400, response.data)

    def test_centre_clerk_cannot_access_financial_records(self):
        clerk = User.objects.create_user(
            username="clerk@example.test", password="test-password-123"
        )
        role = Role.objects.create(
            code="ROLE-CENTRE-TEST",
            role_code=Role.Code.CENTRE_CLERK,
            permissions_summary="Centre-scoped access",
        )
        UserScope.objects.create(
            code="SCOPE-CENTRE-TEST",
            user=clerk,
            role=role,
            scope_type=UserScope.Type.BUYING_CENTRE,
            buying_centre=self.centre,
        )
        client = APIClient()
        client.force_authenticate(clerk)

        response = client.get("/api/v1/finance/tea-sales/")

        self.assertEqual(response.status_code, 403)
