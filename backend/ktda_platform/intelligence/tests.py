from django.contrib.gis.geos import Point
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import Role, User, UserScope
from farmers.models import Farmer
from geography.models import BuyingCentre, County, Factory


class DashboardAPITests(TestCase):
    def setUp(self):
        county = County.objects.create(
            code="COUNTY-DASH-TEST",
            name="Dashboard Test County",
            source_record_type="source_supplied",
        )
        self.factory = Factory.objects.create(
            code="FACTORY-DASH-TEST",
            name="Dashboard Test Factory",
            county=county,
            location=Point(34.7, -0.1, srid=4326),
            source_record_type="source_supplied",
        )
        centre = BuyingCentre.objects.create(
            code="CENTRE-DASH-TEST",
            name="Dashboard Test Centre",
            county=county,
            factory=self.factory,
            location=Point(34.8, -0.15, srid=4326),
            source_record_type="source_supplied",
            assignment_source="user_specified_assignment",
            assignment_verification_status="verified",
        )
        Farmer.objects.create(
            code="FARMER-DASH-TEST",
            farmer_number="FARMER-DASH-TEST",
            full_name="Dashboard Test Farmer",
            county=county,
            buying_centre=centre,
            registration_date="2026-01-01",
            status="active",
        )
        user = User.objects.create_user(
            username="manager-dashboard@example.test",
            password="test-password-123",
        )
        role = Role.objects.create(
            code="ROLE-DASH-TEST",
            role_code=Role.Code.FACTORY_MANAGER,
            permissions_summary="Factory-scoped access",
        )
        UserScope.objects.create(
            code="SCOPE-DASH-TEST",
            user=user,
            role=role,
            scope_type=UserScope.Type.FACTORY,
            factory=self.factory,
        )
        self.client = APIClient()
        self.client.force_authenticate(user)

    def test_factory_dashboard_returns_scoped_counts(self):
        response = self.client.get(
            f"/api/v1/intelligence/dashboard/factories/{self.factory.pk}/"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["factories"], 1)
        self.assertEqual(response.data["buying_centres"], 1)
        self.assertEqual(response.data["farmers"], 1)
        self.assertEqual(response.data["active_farmers"], 1)
        self.assertEqual(
            response.data["factory"]["id"],
            self.factory.pk,
        )

    def test_factory_dashboard_hides_out_of_scope_factory(self):
        response = self.client.get(
            "/api/v1/intelligence/dashboard/factories/999999/"
        )

        self.assertEqual(response.status_code, 404)
