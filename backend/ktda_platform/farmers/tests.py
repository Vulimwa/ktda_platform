from datetime import timedelta
from decimal import Decimal

from django.contrib.gis.geos import Point
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import AuditLog, Role, User, UserScope
from farmers.models import Farmer, FarmerAssignment
from geography.models import BuyingCentre, County, Factory
from leaf_collections.models import CollectionRecord
from logistics.models import Driver, Route, Vehicle, VehicleTrip


class FarmerIntelligenceAPITests(TestCase):
    def setUp(self):
        self.county = County.objects.create(
            code="COUNTY-FARMER-TEST",
            name="Farmer Test County",
            source_record_type="source_supplied",
        )
        self.factory = Factory.objects.create(
            code="FACTORY-FARMER-TEST",
            name="Farmer Test Factory",
            county=self.county,
            location=Point(34.7, -0.1, srid=4326),
            source_record_type="source_supplied",
        )
        self.centre = BuyingCentre.objects.create(
            code="CENTRE-FARMER-TEST",
            name="Farmer Test Centre",
            county=self.county,
            factory=self.factory,
            location=Point(34.8, -0.15, srid=4326),
            source_record_type="source_supplied",
            assignment_source="user_specified_assignment",
            assignment_verification_status="verified",
        )
        self.active_farmer = Farmer.objects.create(
            code="FARMER-ACTIVE-TEST",
            farmer_number="FARMER-ACTIVE-TEST",
            full_name="Active Test Farmer",
            county=self.county,
            buying_centre=self.centre,
            registration_date="2025-01-01",
            contact_placeholder="private-contact",
            status=Farmer.Status.ACTIVE,
        )
        self.inactive_farmer = Farmer.objects.create(
            code="FARMER-INACTIVE-TEST",
            farmer_number="FARMER-INACTIVE-TEST",
            full_name="Inactive Test Farmer",
            county=self.county,
            buying_centre=self.centre,
            registration_date="2025-01-02",
            status="inactive",
        )
        self.other_factory = Factory.objects.create(
            code="FACTORY-OUTSIDE-TEST",
            name="Outside Test Factory",
            county=self.county,
            location=Point(35.0, -0.2, srid=4326),
            source_record_type="source_supplied",
        )
        self.other_centre = BuyingCentre.objects.create(
            code="CENTRE-OUTSIDE-TEST",
            name="Outside Test Centre",
            county=self.county,
            factory=self.other_factory,
            location=Point(35.1, -0.25, srid=4326),
            source_record_type="source_supplied",
            assignment_source="user_specified_assignment",
            assignment_verification_status="verified",
        )
        self.outside_farmer = Farmer.objects.create(
            code="FARMER-OUTSIDE-TEST",
            farmer_number="FARMER-OUTSIDE-TEST",
            full_name="Outside Test Farmer",
            county=self.county,
            buying_centre=self.other_centre,
            registration_date="2025-01-03",
            status=Farmer.Status.ACTIVE,
        )

        user = User.objects.create_user(
            username="manager-farmer-test@example.test",
            password="test-password-123",
        )
        role = Role.objects.create(
            code="ROLE-FARMER-TEST",
            role_code=Role.Code.FACTORY_MANAGER,
            permissions_summary="Factory-scoped farmer access",
        )
        UserScope.objects.create(
            code="SCOPE-FARMER-TEST",
            user=user,
            role=role,
            scope_type=UserScope.Type.FACTORY,
            factory=self.factory,
        )
        self.client = APIClient()
        self.client.force_authenticate(user)

    def _create_collection(
        self, suffix, farmer, collection_date, weight, factory=None, centre=None
    ):
        factory = factory or self.factory
        centre = centre or self.centre
        driver = Driver.objects.create(
            code=f"DRIVER-{suffix}",
            full_name=f"Driver {suffix}",
            licence_number=f"LIC-{suffix}",
        )
        vehicle = Vehicle.objects.create(
            code=f"VEHICLE-{suffix}",
            registration=f"TEST-{suffix}",
            vehicle_type="Truck",
            capacity_kg=Decimal("1000"),
            home_factory=factory,
        )
        route = Route.objects.create(
            code=f"ROUTE-{suffix}",
            name=f"Route {suffix}",
            factory=factory,
            route_source="test_route",
        )
        trip = VehicleTrip.objects.create(
            code=f"TRIP-{suffix}",
            route=route,
            vehicle=vehicle,
            driver=driver,
            factory=factory,
            trip_date=collection_date,
            status="completed",
        )
        return CollectionRecord.objects.create(
            code=f"COLLECTION-{suffix}",
            farmer=farmer,
            buying_centre=centre,
            factory=factory,
            trip=trip,
            collection_date=collection_date,
            green_leaf_kg=Decimal(weight),
            farmer_rate_per_kg=Decimal("50.00"),
            currency="KES",
            gross_amount=Decimal(weight) * Decimal("50.00"),
            status="verified",
            data_origin="synthetic",
        )

    def test_summary_aggregates_only_scoped_farmer_data_for_period(self):
        today = timezone.localdate()
        self._create_collection(
            "CURRENT",
            self.active_farmer,
            today,
            "12.500",
        )
        self._create_collection(
            "OLDER",
            self.inactive_farmer,
            today - timedelta(days=45),
            "5.000",
        )
        self._create_collection(
            "OUTSIDE",
            self.outside_farmer,
            today,
            "80.000",
            factory=self.other_factory,
            centre=self.other_centre,
        )

        response = self.client.get(
            "/api/v1/farmers/farmers/summary/?period=30"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["total_farmers"], 2)
        self.assertEqual(response.data["active_farmers"], 1)
        self.assertEqual(response.data["buying_centres_represented"], 1)
        self.assertEqual(
            response.data["buying_centres"],
            [{"id": self.centre.pk, "name": self.centre.name}],
        )
        self.assertEqual(response.data["farmers_with_collection_activity"], 1)
        self.assertEqual(response.data["green_leaf_kg"], Decimal("12.500"))

    def test_factory_and_status_filters_are_shared_by_summary_and_map(self):
        today = timezone.localdate()
        self._create_collection(
            "ACTIVE",
            self.active_farmer,
            today,
            "12.500",
        )
        self._create_collection(
            "INACTIVE",
            self.inactive_farmer,
            today,
            "4.500",
        )
        self._create_collection(
            "OUTSIDE",
            self.outside_farmer,
            today,
            "80.000",
            factory=self.other_factory,
            centre=self.other_centre,
        )
        filters = "factory={}&status=inactive&search=Inactive".format(
            self.factory.pk
        )

        list_response = self.client.get(
            f"/api/v1/farmers/farmers/?{filters}"
        )
        summary_response = self.client.get(
            f"/api/v1/farmers/farmers/summary/?{filters}&period=30"
        )

        self.assertEqual(list_response.status_code, 200)
        self.assertEqual(list_response.data["count"], 1)
        self.assertEqual(
            list_response.data["results"][0]["id"], self.inactive_farmer.pk
        )
        self.assertEqual(summary_response.status_code, 200)
        self.assertEqual(summary_response.data["total_farmers"], 1)
        self.assertEqual(summary_response.data["active_farmers"], 0)
        self.assertEqual(
            summary_response.data["farmers_with_collection_activity"], 1
        )
        self.assertEqual(
            summary_response.data["green_leaf_kg"], Decimal("4.500")
        )

        factory = summary_response.data["map"]["factories"][0]
        self.assertEqual(factory["id"], self.factory.pk)
        self.assertEqual(factory["farmer_count"], 1)
        self.assertEqual(factory["active_farmers"], 0)
        self.assertEqual(factory["buying_centre_count"], 1)
        self.assertEqual(factory["collection_count"], 1)
        self.assertEqual(factory["green_leaf_kg"], Decimal("4.500"))
        centre = summary_response.data["map"]["buying_centres"][0]
        self.assertEqual(centre["factory_id"], self.factory.pk)
        self.assertEqual(centre["farmer_count"], 1)
        self.assertEqual(centre["green_leaf_kg"], Decimal("4.500"))

        outside_response = self.client.get(
            f"/api/v1/farmers/farmers/?factory={self.other_factory.pk}"
        )
        self.assertEqual(outside_response.status_code, 200)
        self.assertEqual(outside_response.data["count"], 0)

    def test_farmer_registration_requires_submission_and_scoped_manager_approval(self):
        created = self.client.post(
            "/api/v1/farmers/farmers/",
            {
                "code": "FARMER-REGISTRATION-WORKFLOW",
                "farmer_number": "FARMER-REGISTRATION-1",
                "full_name": "New Farmer",
                "county": self.county.pk,
                "buying_centre": self.centre.pk,
                "registration_date": "2026-12-11",
                "status": Farmer.Status.ACTIVE,
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201, created.data)
        farmer_id = created.data["id"]
        self.assertEqual(created.data["status"], Farmer.Status.DRAFT)

        premature_approval = self.client.post(
            f"/api/v1/farmers/farmers/{farmer_id}/approve/",
            {},
            format="json",
        )
        self.assertEqual(premature_approval.status_code, 400)

        submitted = self.client.post(
            f"/api/v1/farmers/farmers/{farmer_id}/submit/",
            {},
            format="json",
        )
        self.assertEqual(submitted.status_code, 200, submitted.data)
        self.assertEqual(submitted.data["status"], Farmer.Status.SUBMITTED)
        submitted_edit = self.client.patch(
            f"/api/v1/farmers/farmers/{farmer_id}/",
            {"full_name": "Changed While Awaiting Review"},
            format="json",
        )
        self.assertEqual(submitted_edit.status_code, 400)

        approved = self.client.post(
            f"/api/v1/farmers/farmers/{farmer_id}/approve/",
            {},
            format="json",
        )
        self.assertEqual(approved.status_code, 200, approved.data)
        self.assertEqual(approved.data["status"], Farmer.Status.ACTIVE)
        self.assertTrue(
            FarmerAssignment.objects.filter(
                farmer_id=farmer_id,
                buying_centre=self.centre,
                valid_to__isnull=True,
            ).exists()
        )
        self.assertTrue(
            AuditLog.objects.filter(
                action="approved",
                model_label="farmers.farmer",
                object_code="FARMER-REGISTRATION-WORKFLOW",
            ).exists()
        )

    def test_farmer_assignment_cannot_be_rewritten_by_profile_update(self):
        response = self.client.patch(
            f"/api/v1/farmers/farmers/{self.active_farmer.pk}/",
            {"buying_centre": self.other_centre.pk},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_farmer_deactivation_requires_manager_and_reason(self):
        missing_reason = self.client.delete(
            f"/api/v1/farmers/farmers/{self.active_farmer.pk}/"
        )
        self.assertEqual(missing_reason.status_code, 400)
        self.assertEqual(self.active_farmer.status, Farmer.Status.ACTIVE)

        deactivated = self.client.delete(
            f"/api/v1/farmers/farmers/{self.active_farmer.pk}/",
            {"reason": "Registration confirmed as duplicate."},
            format="json",
        )
        self.assertEqual(deactivated.status_code, 204)
        self.active_farmer.refresh_from_db()
        self.assertEqual(self.active_farmer.status, Farmer.Status.INACTIVE)
        audit = AuditLog.objects.get(
            action="deactivated",
            model_label="farmers.farmer",
            object_code=self.active_farmer.code,
        )
        self.assertEqual(
            audit.changes["reason"],
            "Registration confirmed as duplicate.",
        )

    def test_farmer_list_includes_known_geography_but_hides_contact_from_manager(self):
        response = self.client.get("/api/v1/farmers/farmers/")

        self.assertEqual(response.status_code, 200)
        farmer = next(
            item
            for item in response.data["results"]
            if item["id"] == self.active_farmer.pk
        )
        self.assertNotIn("contact_placeholder", farmer)
        self.assertEqual(farmer["buying_centre_detail"]["name"], self.centre.name)
        self.assertEqual(
            farmer["buying_centre_detail"]["location"]["coordinates"],
            [34.8, -0.15],
        )
        self.assertEqual(
            farmer["buying_centre_detail"]["factory"]["name"],
            self.factory.name,
        )

    def test_summary_rejects_unsupported_period(self):
        response = self.client.get(
            "/api/v1/farmers/farmers/summary/?period=365"
        )

        self.assertEqual(response.status_code, 400)
