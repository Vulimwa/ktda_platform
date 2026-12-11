from datetime import timedelta
from decimal import Decimal

from django.contrib.gis.geos import Point
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import AuditLog, Role, User, UserScope
from farmers.models import Farmer
from geography.models import BuyingCentre, County, Factory
from leaf_collections.models import CentreCollection, CollectionRecord, FactoryReceipt
from logistics.models import Driver, Route, RouteStop, Vehicle, VehicleTrip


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
        self.other_centre = BuyingCentre.objects.create(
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
        self.assertEqual(
            factories.data["results"][0]["county_name"],
            self.county.name,
        )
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

    def test_factory_manager_can_update_operations_but_not_centre_master_data(self):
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

        self.assertEqual(response.status_code, 403, response.data)

        operational_update = self.client.patch(
            f"/api/v1/geography/buying-centres/{self.centre.pk}/",
            {"address": "Updated operational address"},
            format="json",
        )
        self.assertEqual(operational_update.status_code, 200, operational_update.data)
        self.assertEqual(
            operational_update.data["address"],
            "Updated operational address",
        )

        protected_update = self.client.patch(
            f"/api/v1/geography/buying-centres/{self.centre.pk}/",
            {
                "name": "Updated Manager Centre",
                "location": {"latitude": -0.31, "longitude": 34.91},
            },
            format="json",
        )
        self.assertEqual(protected_update.status_code, 400, protected_update.data)

        delete = self.client.delete(
            f"/api/v1/geography/buying-centres/{self.centre.pk}/",
            {"reason": "Centre operations ended"},
            format="json",
        )
        self.assertEqual(delete.status_code, 204)
        self.assertEqual(
            BuyingCentre.objects.get(pk=self.centre.pk).status,
            "inactive",
        )
        self.assertEqual(
            AuditLog.objects.filter(
                model_label="geography.buyingcentre",
                object_code=self.centre.code,
            ).count(),
            2,
        )
        deletion_audit = AuditLog.objects.get(
            action="deactivated",
            model_label="geography.buyingcentre",
            object_code=self.centre.code,
        )
        self.assertEqual(
            deletion_audit.changes["reason"],
            "Centre operations ended",
        )
        self.assertEqual(
            deletion_audit.changes["scope"],
            {
                "factory": {
                    "id": self.factory.pk,
                    "code": self.factory.code,
                },
                "centre": {
                    "id": self.centre.pk,
                    "code": self.centre.code,
                },
            },
        )

    def test_centre_deactivation_requires_a_reason(self):
        response = self.client.delete(
            f"/api/v1/geography/buying-centres/{self.centre.pk}/"
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("reason", response.data)
        self.centre.refresh_from_db()
        self.assertEqual(self.centre.status, "active")
        self.assertFalse(
            AuditLog.objects.filter(
                model_label="geography.buyingcentre",
                object_code=self.centre.code,
            ).exists()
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

    def test_centre_clerk_can_update_only_operational_fields_in_assigned_centre(self):
        clerk = User.objects.create_user(
            username="centre-operations-clerk@example.test",
            password="test-password-123",
        )
        role = Role.objects.create(
            code="ROLE-CENTRE-OPERATIONS-TEST",
            role_code=Role.Code.CENTRE_CLERK,
            permissions_summary="Centre operational access",
        )
        UserScope.objects.create(
            code="SCOPE-CENTRE-OPERATIONS-TEST",
            user=clerk,
            role=role,
            scope_type=UserScope.Type.BUYING_CENTRE,
            buying_centre=self.centre,
        )
        client = APIClient()
        client.force_authenticate(clerk)

        updated = client.patch(
            f"/api/v1/geography/buying-centres/{self.centre.pk}/",
            {"address": "Clerk-maintained address"},
            format="json",
        )
        self.assertEqual(updated.status_code, 200, updated.data)
        self.assertEqual(updated.data["address"], "Clerk-maintained address")

        protected = client.patch(
            f"/api/v1/geography/buying-centres/{self.centre.pk}/",
            {"factory": self.other_factory.pk},
            format="json",
        )
        self.assertEqual(protected.status_code, 400, protected.data)

        outside = client.patch(
            f"/api/v1/geography/buying-centres/{self.other_centre.pk}/",
            {"address": "Outside scope"},
            format="json",
        )
        self.assertEqual(outside.status_code, 404)

    def test_centre_summary_uses_records_and_only_attributes_unambiguous_receipts(self):
        farmer = Farmer.objects.create(
            code="FARMER-CENTRE-TEST",
            farmer_number="FARMER-TEST-1",
            full_name="Test Farmer",
            county=self.county,
            buying_centre=self.centre,
            registration_date=timezone.localdate(),
            status=Farmer.Status.ACTIVE,
        )
        shared_centre = BuyingCentre.objects.create(
            code="CENTRE-TEST-SHARED",
            name="Shared Trip Centre",
            county=self.county,
            factory=self.factory,
            location=Point(34.85, -0.16, srid=4326),
            source_record_type="source_supplied",
            assignment_source="user_specified_assignment",
            assignment_verification_status="verified",
        )
        driver = Driver.objects.create(
            code="DRIVER-CENTRE-TEST",
            full_name="Test Driver",
            licence_number="LIC-CENTRE-TEST",
        )
        vehicle = Vehicle.objects.create(
            code="VEHICLE-CENTRE-TEST",
            registration="KXX-TEST",
            vehicle_type="lorry",
            capacity_kg=Decimal("1000.000"),
            home_factory=self.factory,
        )
        route = Route.objects.create(
            code="ROUTE-CENTRE-TEST",
            name="Centre test route",
            factory=self.factory,
            route_source="source_supplied",
        )
        today = timezone.localdate()
        unique_trip = VehicleTrip.objects.create(
            code="TRIP-CENTRE-UNIQUE",
            route=route,
            vehicle=vehicle,
            driver=driver,
            factory=self.factory,
            trip_date=today,
            status="completed",
        )
        shared_trip = VehicleTrip.objects.create(
            code="TRIP-CENTRE-SHARED",
            route=route,
            vehicle=vehicle,
            driver=driver,
            factory=self.factory,
            trip_date=today - timedelta(days=1),
            status="completed",
        )
        historical_trip = VehicleTrip.objects.create(
            code="TRIP-CENTRE-HISTORICAL",
            route=route,
            vehicle=vehicle,
            driver=driver,
            factory=self.factory,
            trip_date=today - timedelta(days=120),
            status="completed",
        )
        CollectionRecord.objects.create(
            code="COLLECTION-CENTRE-TEST",
            farmer=farmer,
            buying_centre=self.centre,
            factory=self.factory,
            trip=unique_trip,
            collection_date=today,
            green_leaf_kg=Decimal("12.500"),
            farmer_rate_per_kg=Decimal("50.00"),
            currency="KES",
            gross_amount=Decimal("625.00"),
            status="verified",
            data_origin="synthetic",
        )
        CollectionRecord.objects.create(
            code="COLLECTION-CENTRE-HISTORICAL",
            farmer=farmer,
            buying_centre=self.centre,
            factory=self.factory,
            trip=historical_trip,
            collection_date=today - timedelta(days=120),
            green_leaf_kg=Decimal("100.000"),
            farmer_rate_per_kg=Decimal("50.00"),
            currency="KES",
            gross_amount=Decimal("5000.00"),
            status="verified",
            data_origin="synthetic",
        )
        CentreCollection.objects.create(
            code="CENTRE-COLLECTION-UNIQUE",
            buying_centre=self.centre,
            factory=self.factory,
            trip=unique_trip,
            collection_date=today,
            total_green_leaf_kg=Decimal("12.500"),
            delivery_count=1,
        )
        CentreCollection.objects.create(
            code="CENTRE-COLLECTION-SHARED-1",
            buying_centre=self.centre,
            factory=self.factory,
            trip=shared_trip,
            collection_date=today - timedelta(days=1),
            total_green_leaf_kg=Decimal("8.000"),
            delivery_count=1,
        )
        CentreCollection.objects.create(
            code="CENTRE-COLLECTION-SHARED-2",
            buying_centre=shared_centre,
            factory=self.factory,
            trip=shared_trip,
            collection_date=today - timedelta(days=1),
            total_green_leaf_kg=Decimal("9.000"),
            delivery_count=1,
        )
        FactoryReceipt.objects.create(
            code="RECEIPT-CENTRE-UNIQUE",
            trip=unique_trip,
            factory=self.factory,
            receipt_date=today,
            dispatched_weight_kg=Decimal("12.500"),
            received_weight_kg=Decimal("11.900"),
            data_origin="synthetic",
        )
        FactoryReceipt.objects.create(
            code="RECEIPT-CENTRE-SHARED",
            trip=shared_trip,
            factory=self.factory,
            receipt_date=today - timedelta(days=1),
            dispatched_weight_kg=Decimal("17.000"),
            received_weight_kg=Decimal("16.500"),
            data_origin="synthetic",
        )

        centres = self.client.get(
            "/api/v1/geography/buying-centres/?period=30"
        )
        centres_all = self.client.get(
            "/api/v1/geography/buying-centres/?period=all"
        )
        centre = next(
            item for item in centres.data["results"]
            if item["id"] == self.centre.pk
        )
        summary = self.client.get(
            "/api/v1/geography/buying-centres/summary/?period=all"
        )
        network_map = self.client.get(
            "/api/v1/intelligence/map/?period=30"
        )
        network_map_all = self.client.get(
            "/api/v1/intelligence/map/?period=all"
        )
        trip_summaries = self.client.get(
            f"/api/v1/collections/centre-summaries/?buying_centre={self.centre.pk}"
        )

        self.assertEqual(centres.status_code, 200)
        self.assertEqual(centres_all.status_code, 200)
        self.assertEqual(centre["farmer_count"], 1)
        self.assertEqual(Decimal(centre["green_leaf_collected_kg"]), Decimal("12.500"))
        centre_all = next(
            item for item in centres_all.data["results"]
            if item["id"] == self.centre.pk
        )
        self.assertEqual(
            Decimal(centre_all["green_leaf_collected_kg"]),
            Decimal("112.500"),
        )
        self.assertEqual(Decimal(centre["dispatched_weight_kg"]), Decimal("12.500"))
        self.assertEqual(Decimal(centre["received_weight_kg"]), Decimal("11.900"))
        self.assertEqual(summary.status_code, 200)
        self.assertEqual(network_map.status_code, 200)
        self.assertEqual(network_map_all.status_code, 200)
        self.assertEqual(summary.data["associated_farmers"], 1)
        self.assertEqual(summary.data["collection_record_count"], 2)
        self.assertEqual(len(summary.data["daily_collection_activity"]), 1)
        self.assertEqual(
            str(summary.data["daily_collection_activity"][0]["collection_date"]),
            timezone.localdate().isoformat(),
        )
        self.assertEqual(len(summary.data["monthly_collection_activity"]), 2)
        self.assertEqual(len(summary.data["factory_distribution"]), 1)
        self.assertEqual(
            summary.data["factory_distribution"][0]["centre_count"],
            2,
        )
        self.assertEqual(
            summary.data["factory_distribution"][0]["collection_record_count"],
            2,
        )
        self.assertEqual(summary.data["unallocated_trip_count"], 1)
        self.assertEqual(
            Decimal(summary.data["green_leaf_dispatched_kg"]),
            Decimal("12.500"),
        )
        self.assertEqual(
            Decimal(summary.data["green_leaf_received_kg"]),
            Decimal("11.900"),
        )
        centre_feature = next(
            feature for feature in network_map.data["features"]
            if feature["properties"]["type"] == "buying_centre"
            and feature["properties"]["id"] == self.centre.pk
        )
        self.assertEqual(centre_feature["properties"]["farmer_count"], 1)
        self.assertEqual(centre_feature["properties"]["active_farmers"], 1)
        self.assertEqual(centre_feature["properties"]["collection_count"], 1)
        self.assertEqual(
            Decimal(centre_feature["properties"]["green_leaf_kg"]),
            Decimal("12.500"),
        )
        centre_feature_all = next(
            feature for feature in network_map_all.data["features"]
            if feature["properties"]["type"] == "buying_centre"
            and feature["properties"]["id"] == self.centre.pk
        )
        self.assertEqual(
            Decimal(centre_feature_all["properties"]["green_leaf_kg"]),
            Decimal("112.500"),
        )
        unique = next(
            item for item in trip_summaries.data["results"]
            if item["trip"] == unique_trip.pk
        )
        shared = next(
            item for item in trip_summaries.data["results"]
            if item["trip"] == shared_trip.pk
        )
        self.assertEqual(unique["trip_centre_count"], 1)
        self.assertEqual(
            Decimal(unique["factory_receipt"]["received_weight_kg"]),
            Decimal("11.900"),
        )
        self.assertEqual(shared["trip_centre_count"], 2)
        self.assertIsNone(shared["factory_receipt"])

    def test_farmer_cannot_access_buying_centre_administration_apis(self):
        farmer_record = Farmer.objects.create(
            code="FARMER-SCOPE-TEST",
            farmer_number="FARMER-SCOPE-TEST-1",
            full_name="Scoped Farmer",
            county=self.county,
            buying_centre=self.centre,
            registration_date=timezone.localdate(),
            status=Farmer.Status.ACTIVE,
        )
        farmer_user = User.objects.create_user(
            username="farmer@example.test",
            password="test-password-123",
        )
        farmer_role = Role.objects.create(
            code="ROLE-FARMER-SCOPE-TEST",
            role_code=Role.Code.FARMER,
            permissions_summary="Own farmer records only",
        )
        UserScope.objects.create(
            code="SCOPE-FARMER-TEST",
            user=farmer_user,
            role=farmer_role,
            scope_type=UserScope.Type.FARMER,
            farmer=farmer_record,
        )
        client = APIClient()
        client.force_authenticate(farmer_user)

        centre_response = client.get("/api/v1/geography/buying-centres/")
        summary_response = client.get("/api/v1/collections/centre-summaries/")
        factory_response = client.get("/api/v1/geography/factories/")

        self.assertEqual(centre_response.status_code, 403)
        self.assertEqual(summary_response.status_code, 403)
        self.assertEqual(factory_response.status_code, 403)

    def test_centre_clerk_sees_own_centre_but_not_factory_receipts(self):
        clerk = User.objects.create_user(
            username="centre-clerk@example.test",
            password="test-password-123",
        )
        role = Role.objects.create(
            code="ROLE-CENTRE-CLERK-TEST",
            role_code=Role.Code.CENTRE_CLERK,
            permissions_summary="Centre-scoped access",
        )
        UserScope.objects.create(
            code="SCOPE-CENTRE-CLERK-TEST",
            user=clerk,
            role=role,
            scope_type=UserScope.Type.BUYING_CENTRE,
            buying_centre=self.centre,
        )
        driver = Driver.objects.create(
            code="DRIVER-CENTRE-CLERK-TEST",
            full_name="Centre Clerk Test Driver",
            licence_number="LIC-CENTRE-CLERK-TEST",
        )
        vehicle = Vehicle.objects.create(
            code="VEHICLE-CENTRE-CLERK-TEST",
            registration="KXY-TEST",
            vehicle_type="lorry",
            capacity_kg=Decimal("1000.000"),
            home_factory=self.factory,
        )
        route = Route.objects.create(
            code="ROUTE-CENTRE-CLERK-TEST",
            name="Centre clerk test route",
            factory=self.factory,
            route_source="source_supplied",
        )
        other_route_centre = BuyingCentre.objects.create(
            code="CENTRE-ROUTE-CLERK-OTHER",
            name="Other centre on clerk route",
            county=self.county,
            factory=self.factory,
            location=Point(34.85, -0.16, srid=4326),
            source_record_type="source_supplied",
            assignment_source="user_specified_assignment",
            assignment_verification_status="verified",
        )
        RouteStop.objects.create(
            code="ROUTE-STOP-CENTRE-CLERK-TEST",
            route=route,
            buying_centre=self.centre,
            stop_sequence=1,
        )
        RouteStop.objects.create(
            code="ROUTE-STOP-CENTRE-CLERK-OTHER",
            route=route,
            buying_centre=other_route_centre,
            stop_sequence=2,
        )
        trip = VehicleTrip.objects.create(
            code="TRIP-CENTRE-CLERK-TEST",
            route=route,
            vehicle=vehicle,
            driver=driver,
            factory=self.factory,
            trip_date=timezone.localdate(),
            status="completed",
        )
        CentreCollection.objects.create(
            code="CENTRE-COLLECTION-CLERK-TEST",
            buying_centre=self.centre,
            factory=self.factory,
            trip=trip,
            collection_date=timezone.localdate(),
            total_green_leaf_kg=Decimal("10.000"),
            delivery_count=1,
        )
        FactoryReceipt.objects.create(
            code="RECEIPT-CENTRE-CLERK-TEST",
            trip=trip,
            factory=self.factory,
            receipt_date=timezone.localdate(),
            dispatched_weight_kg=Decimal("10.000"),
            received_weight_kg=Decimal("9.500"),
            data_origin="synthetic",
        )
        client = APIClient()
        client.force_authenticate(clerk)

        centres = client.get("/api/v1/geography/buying-centres/")
        summary = client.get(
            f"/api/v1/geography/buying-centres/summary/?buying_centre={self.centre.pk}"
        )
        factories = client.get("/api/v1/geography/factories/")
        counties = client.get("/api/v1/geography/counties/")
        network_map = client.get("/api/v1/intelligence/map/")
        trip_summaries = client.get(
            f"/api/v1/collections/centre-summaries/?buying_centre={self.centre.pk}"
        )
        routes = client.get(
            f"/api/v1/logistics/routes/?buying_centre={self.centre.pk}"
        )
        route_stops = client.get(
            f"/api/v1/logistics/route-stops/?buying_centre={self.centre.pk}"
        )
        trips = client.get(
            "/api/v1/logistics/trips/"
            f"?buying_centre={self.centre.pk}"
            f"&date_from={timezone.localdate()}"
            f"&date_to={timezone.localdate()}"
        )
        out_of_scope_trips = client.get(
            "/api/v1/logistics/trips/"
            f"?buying_centre={self.other_centre.pk}"
        )
        reversed_trip_dates = client.get(
            "/api/v1/logistics/trips/"
            f"?buying_centre={self.centre.pk}"
            f"&date_from={timezone.localdate()}"
            f"&date_to={timezone.localdate() - timedelta(days=1)}"
        )

        self.assertEqual(centres.status_code, 200)
        self.assertEqual(centres.data["count"], 1)
        self.assertEqual(summary.status_code, 200)
        self.assertFalse(summary.data["receipt_access"])
        self.assertIsNone(summary.data["green_leaf_dispatched_kg"])
        self.assertIsNone(summary.data["green_leaf_received_kg"])
        self.assertEqual(factories.status_code, 200)
        self.assertEqual(factories.data["count"], 1)
        self.assertEqual(counties.status_code, 200)
        self.assertEqual(counties.data["count"], 1)
        self.assertEqual(network_map.status_code, 200)
        self.assertEqual(len(network_map.data["features"]), 2)
        self.assertIsNone(trip_summaries.data["results"][0]["factory_receipt"])
        self.assertEqual(routes.status_code, 200)
        self.assertEqual(routes.data["count"], 1)
        self.assertEqual(
            routes.data["results"][0]["route_stops"][0]["buying_centre"],
            self.centre.pk,
        )
        self.assertEqual(len(routes.data["results"][0]["route_stops"]), 1)
        self.assertEqual(route_stops.status_code, 200)
        self.assertEqual(route_stops.data["count"], 1)
        self.assertEqual(trips.status_code, 200)
        self.assertEqual(trips.data["count"], 1)
        self.assertEqual(
            trips.data["results"][0]["vehicle_registration"],
            "KXY-TEST",
        )
        self.assertEqual(
            trips.data["results"][0]["driver_name"],
            "Centre Clerk Test Driver",
        )
        self.assertEqual(out_of_scope_trips.status_code, 200)
        self.assertEqual(out_of_scope_trips.data["count"], 0)
        self.assertEqual(reversed_trip_dates.status_code, 400)
