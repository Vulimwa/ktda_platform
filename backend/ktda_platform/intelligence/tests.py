from decimal import Decimal

from django.contrib.gis.geos import Point
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import Role, User, UserScope
from finance.models import ExportShipment, FarmerPayment, TeaSale
from farmers.models import Farmer
from geography.models import BuyingCentre, County, Factory
from leaf_collections.models import CollectionRecord, FactoryReceipt
from logistics.models import Driver, Route, RouteStop, Vehicle, VehicleTrip
from processing.models import ProcessingBatch, ProductionRecord, TeaLot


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
        self.centre = BuyingCentre.objects.create(
            code="CENTRE-DASH-TEST",
            name="Dashboard Test Centre",
            county=county,
            factory=self.factory,
            location=Point(34.8, -0.15, srid=4326),
            source_record_type="source_supplied",
            assignment_source="user_specified_assignment",
            assignment_verification_status="verified",
        )
        self.farmer = Farmer.objects.create(
            code="FARMER-DASH-TEST",
            farmer_number="FARMER-DASH-TEST",
            full_name="Dashboard Test Farmer",
            county=county,
            buying_centre=self.centre,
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

    def test_centre_dashboard_hides_factory_only_aggregates(self):
        user = User.objects.create_user(
            username="clerk-dashboard@example.test",
            password="test-password-123",
        )
        role = Role.objects.create(
            code="ROLE-CLERK-DASH-TEST",
            role_code=Role.Code.CENTRE_CLERK,
            permissions_summary="Centre-scoped access",
        )
        UserScope.objects.create(
            code="SCOPE-CLERK-DASH-TEST",
            user=user,
            role=role,
            scope_type=UserScope.Type.BUYING_CENTRE,
            buying_centre=self.centre,
        )
        self.client.force_authenticate(user)

        response = self.client.get("/api/v1/intelligence/dashboard/")

        self.assertEqual(response.status_code, 200)
        self.assertNotIn("green_leaf_received_kg", response.data)
        self.assertNotIn("processing_batches", response.data)
        self.assertNotIn("made_tea_output_kg", response.data)
        self.assertNotIn("financial", response.data)

    def test_factory_dashboard_aggregates_transport_and_processing_records(self):
        driver = Driver.objects.create(
            code="DRIVER-DASH-TEST",
            full_name="Dashboard Test Driver",
            licence_number="DASH-TEST-LICENCE",
        )
        vehicle = Vehicle.objects.create(
            code="VEHICLE-DASH-TEST",
            registration="DASH-TEST",
            vehicle_type="Truck",
            capacity_kg=1000,
            home_factory=self.factory,
        )
        route = Route.objects.create(
            code="ROUTE-DASH-TEST",
            name="Dashboard Test Route",
            factory=self.factory,
            route_source="user_entered",
        )
        RouteStop.objects.create(
            code="STOP-DASH-TEST",
            route=route,
            buying_centre=self.centre,
            stop_sequence=1,
        )
        trip = VehicleTrip.objects.create(
            code="TRIP-DASH-TEST",
            route=route,
            vehicle=vehicle,
            driver=driver,
            factory=self.factory,
            trip_date="2026-01-02",
            status="completed",
        )
        FactoryReceipt.objects.create(
            code="RECEIPT-DASH-TEST",
            trip=trip,
            factory=self.factory,
            receipt_date="2026-01-02",
            dispatched_weight_kg=125,
            received_weight_kg=120,
            data_origin="source_supplied",
        )
        batch = ProcessingBatch.objects.create(
            code="BATCH-DASH-TEST",
            factory=self.factory,
            processing_start_date="2026-01-02",
            processing_end_date="2026-01-03",
            green_leaf_input_kg=120,
            green_leaf_processed_kg=110,
            status="completed",
        )
        ProductionRecord.objects.create(
            code="PRODUCTION-DASH-TEST",
            batch=batch,
            factory=self.factory,
            production_date="2026-01-02",
            made_tea_output_kg=25,
            process_loss_kg=2,
        )
        TeaLot.objects.create(
            code="LOT-DASH-TEST",
            factory=self.factory,
            lot_date="2026-01-02",
            quantity_kg=25,
            status="available",
        )

        response = self.client.get(
            f"/api/v1/intelligence/dashboard/factories/{self.factory.pk}/"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["factory_receipts"], 1)
        self.assertEqual(response.data["vehicles"], 1)
        self.assertEqual(response.data["active_vehicles"], 1)
        self.assertEqual(response.data["drivers"], 1)
        self.assertEqual(response.data["active_routes"], 1)
        self.assertEqual(response.data["completed_trips"], 1)
        self.assertEqual(
            response.data["green_leaf_dispatched_kg"],
            Decimal("125.000"),
        )
        self.assertEqual(
            response.data["green_leaf_received_kg"],
            Decimal("120.000"),
        )
        self.assertEqual(response.data["processing_batches"], 1)
        self.assertEqual(
            response.data["green_leaf_processed_kg"],
            Decimal("110.000"),
        )
        self.assertEqual(
            response.data["green_leaf_input_kg"],
            Decimal("120.000"),
        )
        self.assertEqual(response.data["open_processing_batches"], 0)
        self.assertEqual(response.data["production_records"], 1)
        self.assertEqual(
            response.data["made_tea_output_kg"],
            Decimal("25.000"),
        )
        self.assertEqual(response.data["tea_lots"], 1)
        self.assertEqual(
            response.data["tea_lot_quantity_kg"],
            Decimal("25.000"),
        )

        for filter_name, value in (
            ("route", route.pk),
            ("vehicle", vehicle.pk),
            ("driver", driver.pk),
        ):
            filtered = self.client.get(
                "/api/v1/logistics/trips/",
                {filter_name: value},
            )
            self.assertEqual(filtered.status_code, 200)
            self.assertEqual(filtered.data["count"], 1)

        route_stops = self.client.get(
            "/api/v1/logistics/route-stops/",
            {"route": route.pk, "ordering": "stop_sequence"},
        )
        self.assertEqual(route_stops.status_code, 200)
        self.assertEqual(route_stops.data["results"][0]["buying_centre_name"], self.centre.name)

        receipts = self.client.get(
            "/api/v1/collections/factory-receipts/",
            {"trip": trip.pk},
        )
        self.assertEqual(receipts.status_code, 200)
        self.assertEqual(
            receipts.data["results"][0]["dispatch_variance_kg"],
            Decimal("5.000"),
        )

    def test_hq_factory_dashboard_groups_finance_by_currency(self):
        driver = Driver.objects.create(
            code="DRIVER-FIN-DASH-TEST",
            full_name="Finance Dashboard Driver",
            licence_number="FIN-DASH-TEST-LICENCE",
        )
        vehicle = Vehicle.objects.create(
            code="VEHICLE-FIN-DASH-TEST",
            registration="FIN-DASH-TEST",
            vehicle_type="Truck",
            capacity_kg=1000,
            home_factory=self.factory,
        )
        route = Route.objects.create(
            code="ROUTE-FIN-DASH-TEST",
            name="Finance Dashboard Route",
            factory=self.factory,
            route_source="user_entered",
        )
        trip = VehicleTrip.objects.create(
            code="TRIP-FIN-DASH-TEST",
            route=route,
            vehicle=vehicle,
            driver=driver,
            factory=self.factory,
            trip_date="2026-01-02",
            status="completed",
        )
        collection = CollectionRecord.objects.create(
            code="COLLECTION-FIN-DASH-TEST",
            farmer=self.farmer,
            buying_centre=self.centre,
            factory=self.factory,
            trip=trip,
            collection_date="2026-01-02",
            green_leaf_kg=10,
            farmer_rate_per_kg=2,
            currency="KES",
            gross_amount=20,
            status="recorded",
            data_origin="source_supplied",
        )
        FarmerPayment.objects.create(
            code="PAYMENT-FIN-DASH-TEST",
            farmer=self.farmer,
            collection_record=collection,
            accrual_date="2026-01-02",
            amount_due=20,
            amount_paid=0,
            currency="KES",
            status="pending",
            data_origin="source_supplied",
        )
        lot = TeaLot.objects.create(
            code="LOT-FIN-DASH-TEST",
            factory=self.factory,
            lot_date="2026-01-02",
            quantity_kg=25,
            status="available",
        )
        sale = TeaSale.objects.create(
            code="SALE-FIN-DASH-TEST",
            factory=self.factory,
            tea_lot=lot,
            sale_date="2026-01-02",
            sales_channel="auction",
            quantity_kg=10,
            unit_price=5,
            currency="KES",
            gross_amount=50,
            selling_costs=5,
            data_origin="source_supplied",
        )
        ExportShipment.objects.create(
            code="EXPORT-FIN-DASH-TEST",
            sale=sale,
            factory=self.factory,
            shipment_date="2026-01-02",
            destination_placeholder="Test market",
            quantity_kg=5,
            unit_price=4,
            currency="USD",
            gross_amount=20,
            fx_rate_to_kes=130,
            fx_rate_basis="Test conversion basis",
            gross_amount_kes=2600,
            status="shipped",
        )
        hq_user = User.objects.create_user(
            username="hq-finance-dashboard@example.test",
            password="test-password-123",
        )
        hq_role = Role.objects.create(
            code="ROLE-HQ-FIN-DASH-TEST",
            role_code=Role.Code.HQ_ADMIN,
            permissions_summary="Network-wide access",
        )
        UserScope.objects.create(
            code="SCOPE-HQ-FIN-DASH-TEST",
            user=hq_user,
            role=hq_role,
            scope_type=UserScope.Type.NETWORK,
        )
        self.client.force_authenticate(hq_user)

        response = self.client.get(
            f"/api/v1/intelligence/dashboard/factories/{self.factory.pk}/"
        )

        self.assertEqual(response.status_code, 200)
        financial = response.data["financial"]
        self.assertEqual(financial["farmer_payments"][0]["currency"], "KES")
        self.assertEqual(
            financial["farmer_payments"][0]["outstanding_amount"],
            Decimal("20.00"),
        )
        self.assertEqual(financial["tea_sales"][0]["currency"], "KES")
        self.assertEqual(
            financial["tea_sales"][0]["net_amount"],
            Decimal("45.00"),
        )
        self.assertEqual(financial["export_shipments"][0]["currency"], "USD")
        self.assertEqual(
            financial["export_shipments"][0]["gross_amount_kes"],
            Decimal("2600.00"),
        )
