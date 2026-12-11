from datetime import date
from decimal import Decimal

from django.contrib.gis.geos import Point
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import AuditLog, Role, User, UserScope
from geography.models import County, Factory
from logistics.models import Driver, Route, Vehicle, VehicleTrip


class VehicleTripLifecycleAPITests(TestCase):
    def setUp(self):
        county = County.objects.create(
            code="TRIP-COUNTY",
            name="Trip County",
            source_record_type="source_supplied",
        )
        self.factory = Factory.objects.create(
            code="TRIP-FACTORY",
            name="Trip Factory",
            county=county,
            location=Point(34.7, -0.1, srid=4326),
            source_record_type="source_supplied",
        )
        self.driver = Driver.objects.create(
            code="TRIP-DRIVER",
            full_name="Trip Test Driver",
            licence_number="TRIP-LICENCE",
        )
        self.vehicle = Vehicle.objects.create(
            code="TRIP-VEHICLE",
            registration="KXX-TRIP",
            vehicle_type="lorry",
            capacity_kg=Decimal("1000.000"),
            home_factory=self.factory,
        )
        self.route = Route.objects.create(
            code="TRIP-ROUTE",
            name="Trip test route",
            factory=self.factory,
            route_source="source_supplied",
        )
        user = User.objects.create_superuser(
            username="trip-admin",
            email="trip-admin@example.test",
            password="test-password-123",
        )
        self.client = APIClient()
        self.client.force_authenticate(user)

    def create_trip(self, code, trip_date):
        return self.client.post(
            "/api/v1/logistics/trips/",
            {
                "code": code,
                "route": self.route.pk,
                "vehicle": self.vehicle.pk,
                "driver": self.driver.pk,
                "factory": self.factory.pk,
                "trip_date": trip_date.isoformat(),
                "status": "completed",
                "arrival_time": "12:00:00",
            },
            format="json",
        )

    def test_dispatch_completion_and_reasoned_soft_cancellation(self):
        created = self.create_trip("TRIP-LIFECYCLE-1", date(2026, 12, 1))

        self.assertEqual(created.status_code, 201, created.data)
        trip_id = created.data["id"]
        self.assertEqual(created.data["status"], VehicleTrip.Status.PLANNED)
        self.assertIsNone(created.data["arrival_time"])

        dispatched = self.client.post(
            f"/api/v1/logistics/trips/{trip_id}/dispatch/",
            {"departure_time": "08:15:00"},
            format="json",
        )
        self.assertEqual(dispatched.status_code, 200, dispatched.data)
        self.assertEqual(dispatched.data["status"], VehicleTrip.Status.IN_PROGRESS)
        self.assertEqual(dispatched.data["departure_time"], "08:15:00")

        missing_arrival = self.client.post(
            f"/api/v1/logistics/trips/{trip_id}/complete/",
            {},
            format="json",
        )
        self.assertEqual(missing_arrival.status_code, 400)
        self.assertEqual(
            VehicleTrip.objects.get(pk=trip_id).status,
            VehicleTrip.Status.IN_PROGRESS,
        )

        completed = self.client.post(
            f"/api/v1/logistics/trips/{trip_id}/complete/",
            {"arrival_time": "10:45:00"},
            format="json",
        )
        self.assertEqual(completed.status_code, 200, completed.data)
        self.assertEqual(completed.data["status"], VehicleTrip.Status.COMPLETED)
        self.assertEqual(completed.data["arrival_time"], "10:45:00")
        self.assertTrue(
            AuditLog.objects.filter(
                action="dispatched",
                model_label="logistics.vehicletrip",
                object_code="TRIP-LIFECYCLE-1",
            ).exists()
        )
        self.assertTrue(
            AuditLog.objects.filter(
                action="completed",
                model_label="logistics.vehicletrip",
                object_code="TRIP-LIFECYCLE-1",
            ).exists()
        )

        cancellable = self.create_trip("TRIP-LIFECYCLE-2", date(2026, 12, 2))
        self.assertEqual(cancellable.status_code, 201, cancellable.data)
        cancellable_id = cancellable.data["id"]
        url = f"/api/v1/logistics/trips/{cancellable_id}/"
        rejected_delete = self.client.delete(url)
        self.assertEqual(rejected_delete.status_code, 400)
        self.assertEqual(
            VehicleTrip.objects.get(pk=cancellable_id).status,
            VehicleTrip.Status.PLANNED,
        )

        cancelled = self.client.delete(
            url,
            {"reason": "Vehicle withdrawn from service"},
            format="json",
        )
        self.assertEqual(cancelled.status_code, 204)
        self.assertEqual(
            VehicleTrip.objects.get(pk=cancellable_id).status,
            VehicleTrip.Status.CANCELLED,
        )
        cancellation_audit = AuditLog.objects.get(
            action="cancelled",
            model_label="logistics.vehicletrip",
            object_code="TRIP-LIFECYCLE-2",
        )
        self.assertEqual(
            cancellation_audit.changes["reason"],
            "Vehicle withdrawn from service",
        )

    def test_factory_manager_can_create_drivers_only_in_their_factory(self):
        manager = User.objects.create_user(
            username="driver-manager",
            password="test-password-123",
        )
        role = Role.objects.create(
            code="DRIVER-MANAGER-ROLE",
            role_code=Role.Code.FACTORY_MANAGER,
            permissions_summary="Factory-scoped logistics access",
        )
        UserScope.objects.create(
            code="DRIVER-MANAGER-SCOPE",
            user=manager,
            role=role,
            scope_type=UserScope.Type.FACTORY,
            factory=self.factory,
        )
        client = APIClient()
        client.force_authenticate(manager)

        created = client.post(
            "/api/v1/logistics/drivers/",
            {
                "code": "SCOPED-DRIVER",
                "full_name": "Factory Driver",
                "licence_number": "SCOPED-LICENCE",
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201, created.data)
        self.assertEqual(created.data["home_factory"], self.factory.pk)

        listed = client.get("/api/v1/logistics/drivers/")
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(listed.data["count"], 1)

        other_factory = Factory.objects.create(
            code="OTHER-DRIVER-FACTORY",
            name="Other Driver Factory",
            county=self.factory.county,
            location=Point(35.0, -0.2, srid=4326),
            source_record_type="source_supplied",
        )
        rejected = client.post(
            "/api/v1/logistics/drivers/",
            {
                "code": "FOREIGN-DRIVER",
                "full_name": "Foreign Factory Driver",
                "licence_number": "FOREIGN-LICENCE",
                "home_factory": other_factory.pk,
            },
            format="json",
        )
        self.assertEqual(rejected.status_code, 400, rejected.data)
