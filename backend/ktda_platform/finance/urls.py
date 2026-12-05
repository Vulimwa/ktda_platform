from rest_framework.routers import DefaultRouter

from finance.views import ExportShipmentViewSet, FarmerPaymentViewSet, TeaSaleViewSet

router = DefaultRouter()
router.register("farmer-payments", FarmerPaymentViewSet, basename="farmer-payment")
router.register("tea-sales", TeaSaleViewSet, basename="tea-sale")
router.register("export-shipments", ExportShipmentViewSet, basename="export-shipment")

urlpatterns = router.urls
