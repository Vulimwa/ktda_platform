from datetime import date
from decimal import Decimal

from django.contrib.gis.geos import Point
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import AuditLog, Role, User, UserScope
from geography.models import BuyingCentre, County, Factory
from farmers.models import Farmer
from leaf_collections.models import CollectionRecord
from logistics.models import Driver, Route, RouteStop, Vehicle, VehicleTrip


class CollectionLifecycleAPITests(TestCase):
    def setUp(self):
        self.county = County.objects.create(
            code="COLLECTION-COUNTY",
            name="Collection County",
            source_record_type="source_supplied",
        )
        self.factory = Factory.objects.create(
            code="COLLECTION-FACTORY",
            name="Collection Factory",
            county=self.county,
            location=Point(34.7, -0.1, srid=4326),
            source_record_type="source_supplied",
        )
        self.centre = BuyingCentre.objects.create(
            code="COLLECTION-CENTRE",
            name="Collection Centre",
            county=self.county,
            factory=self.factory,
            location=Point(34.8, -0.2, srid=4326),
            source_record_type="source_supplied",
            assignment_source="user_specified_assignment",
            assignment_verification_status="verified",
        )
        self.farmer = Farmer.objects.create(
            code="COLLECTION-FARMER",
            farmer_number="COLLECTION-FARMER-1",
            full_name="Collection Test Farmer",
            county=self.county,
            buying_centre=self.centre,
            registration_date=date(2026, 12, 1),
            status=Farmer.Status.ACTIVE,
        )
        self.driver = Driver.objects.create(
            code="COLLECTION-DRIVER",
            full_name="Collection Test Driver",
            licence_number="COLLECTION-LICENCE",
        )
        self.vehicle = Vehicle.objects.create(
            code="COLLECTION-VEHICLE",
            registration="KXX-COL",
            vehicle_type="lorry",
            capacity_kg=Decimal("1000.000"),
            home_factory=self.factory,
        )
        self.route = Route.objects.create(
            code="COLLECTION-ROUTE",
            name="Collection route",
            factory=self.factory,
            route_source="source_supplied",
        )
        RouteStop.objects.create(
            code="COLLECTION-ROUTE-STOP",
            route=self.route,
            buying_centre=self.centre,
            stop_sequence=1,
        )
        self.trip = VehicleTrip.objects.create(
            code="COLLECTION-TRIP",
            route=self.route,
            vehicle=self.vehicle,
            driver=self.driver,
            factory=self.factory,
            trip_date=date(2026, 12, 1),
            status=VehicleTrip.Status.IN_PROGRESS,
        )
        self.user = User.objects.create_superuser(
            username="collection-admin",
            email="collection-admin@example.test",
            password="test-password-123",
        )
        self.clerk = User.objects.create_user(
            username="collection-clerk",
            password="test-password-123",
        )
        clerk_role = Role.objects.create(
            code="COLLECTION-CLERK-ROLE",
            role_code=Role.Code.CENTRE_CLERK,
            permissions_summary="Centre collection submission",
        )
        UserScope.objects.create(
            code="COLLECTION-CLERK-SCOPE",
            user=self.clerk,
            role=clerk_role,
            scope_type=UserScope.Type.BUYING_CENTRE,
            buying_centre=self.centre,
        )
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def create_collection(self):
        return self.client.post(
            "/api/v1/collections/records/",
            {
                "code": "COLLECTION-LIFECYCLE-1",
                "farmer": self.farmer.pk,
                "buying_centre": self.centre.pk,
                "factory": self.factory.pk,
                "trip": self.trip.pk,
                "collection_date": "2026-12-01",
                "collection_time": "08:00:00",
                "green_leaf_kg": "25.000",
                "farmer_rate_per_kg": "50.00",
                "currency": "KES",
                "gross_amount": "1250.00",
                "data_origin": "user_entered",
                "status": "verified",
            },
            format="json",
        )

    def test_submit_verify_actions_guard_updates_roles_and_audit_transitions(self):
        created = self.create_collection()

        self.assertEqual(created.status_code, 201, created.data)
        collection_id = created.data["id"]
        record = CollectionRecord.objects.get(pk=collection_id)
        self.assertEqual(record.status, CollectionRecord.Status.DRAFT)
        self.assertEqual(record.recorded_by, self.user)

        status_spoof = self.client.patch(
            f"/api/v1/collections/records/{collection_id}/",
            {"status": "verified"},
            format="json",
        )
        self.assertEqual(status_spoof.status_code, 200, status_spoof.data)
        self.assertEqual(status_spoof.data["status"], CollectionRecord.Status.DRAFT)

        submitted = self.client.post(
            f"/api/v1/collections/records/{collection_id}/submit/",
            {},
            format="json",
        )
        self.assertEqual(submitted.status_code, 200, submitted.data)
        self.assertEqual(submitted.data["status"], CollectionRecord.Status.RECORDED)

        ordinary_update = self.client.patch(
            f"/api/v1/collections/records/{collection_id}/",
            {"green_leaf_kg": "30.000"},
            format="json",
        )
        self.assertEqual(ordinary_update.status_code, 400)

        clerk_client = APIClient()
        clerk_client.force_authenticate(self.clerk)
        forbidden_verify = clerk_client.post(
            f"/api/v1/collections/records/{collection_id}/verify/",
            {},
            format="json",
        )
        self.assertEqual(forbidden_verify.status_code, 403)

        verified = self.client.post(
            f"/api/v1/collections/records/{collection_id}/verify/",
            {},
            format="json",
        )
        self.assertEqual(verified.status_code, 200, verified.data)
        self.assertEqual(verified.data["status"], CollectionRecord.Status.VERIFIED)
        refused_void = self.client.delete(
            f"/api/v1/collections/records/{collection_id}/",
            {"reason": "Attempt to void a verified collection"},
            format="json",
        )
        self.assertEqual(refused_void.status_code, 400)
        record.refresh_from_db()
        self.assertEqual(record.status, CollectionRecord.Status.VERIFIED)

        self.assertEqual(
            AuditLog.objects.filter(
                model_label="leaf_collections.collectionrecord",
                object_code="COLLECTION-LIFECYCLE-1",
            ).count(),
            3,
        )
        submitted_audit = AuditLog.objects.get(
            action="submitted",
            model_label="leaf_collections.collectionrecord",
            object_code="COLLECTION-LIFECYCLE-1",
        )
        self.assertEqual(submitted_audit.changes["before"]["status"], "draft")
        self.assertEqual(submitted_audit.changes["after"]["status"], "recorded")

    def test_only_a_manager_can_void_a_draft_collection_with_a_reason(self):
        created = self.create_collection()
        collection_id = created.data["id"]
        draft = CollectionRecord.objects.get(pk=collection_id)

        clerk_client = APIClient()
        clerk_client.force_authenticate(self.clerk)
        clerk_delete = clerk_client.delete(
            f"/api/v1/collections/records/{collection_id}/",
            {"reason": "Clerk cannot void records"},
            format="json",
        )
        self.assertEqual(clerk_delete.status_code, 403)

        missing_reason = self.client.delete(
            f"/api/v1/collections/records/{collection_id}/"
        )
        self.assertEqual(missing_reason.status_code, 400)
        draft.refresh_from_db()
        self.assertEqual(draft.status, CollectionRecord.Status.DRAFT)

        voided = self.client.delete(
            f"/api/v1/collections/records/{collection_id}/",
            {"reason": "Duplicate draft entry"},
            format="json",
        )
        self.assertEqual(voided.status_code, 204)
        draft.refresh_from_db()
        self.assertEqual(draft.status, CollectionRecord.Status.VOIDED)

    def test_collection_requires_route_centre_and_remaining_vehicle_capacity(self):
        created = self.create_collection()
        self.assertEqual(created.status_code, 201, created.data)

        self.vehicle.capacity_kg = Decimal("25.000")
        self.vehicle.save(update_fields=["capacity_kg"])
        over_capacity = self.client.post(
            "/api/v1/collections/records/",
            {
                "code": "COLLECTION-OVER-CAPACITY",
                "farmer": self.farmer.pk,
                "buying_centre": self.centre.pk,
                "factory": self.factory.pk,
                "trip": self.trip.pk,
                "collection_date": "2026-12-01",
                "green_leaf_kg": "1.000",
                "farmer_rate_per_kg": "50.00",
                "currency": "KES",
                "gross_amount": "50.00",
                "data_origin": "user_entered",
            },
            format="json",
        )
        self.assertEqual(over_capacity.status_code, 400, over_capacity.data)
        self.assertIn("green_leaf_kg", over_capacity.data)

        off_route_centre = BuyingCentre.objects.create(
            code="COLLECTION-OFF-ROUTE-CENTRE",
            name="Off route collection centre",
            county=self.county,
            factory=self.factory,
            location=Point(34.85, -0.21, srid=4326),
            source_record_type="user_entered",
            assignment_source="user_specified_assignment",
            assignment_verification_status="verified",
        )
        off_route_farmer = Farmer.objects.create(
            code="COLLECTION-OFF-ROUTE-FARMER",
            farmer_number="COLLECTION-OFF-ROUTE-FARMER",
            full_name="Off Route Farmer",
            county=self.county,
            buying_centre=off_route_centre,
            registration_date=date(2026, 12, 1),
            status=Farmer.Status.ACTIVE,
        )
        off_route = self.client.post(
            "/api/v1/collections/records/",
            {
                "code": "COLLECTION-OFF-ROUTE",
                "farmer": off_route_farmer.pk,
                "buying_centre": off_route_centre.pk,
                "factory": self.factory.pk,
                "trip": self.trip.pk,
                "collection_date": "2026-12-01",
                "green_leaf_kg": "1.000",
                "farmer_rate_per_kg": "50.00",
                "currency": "KES",
                "gross_amount": "50.00",
                "data_origin": "user_entered",
            },
            format="json",
        )
        self.assertEqual(off_route.status_code, 400, off_route.data)
        self.assertIn("buying_centre_route", off_route.data)
