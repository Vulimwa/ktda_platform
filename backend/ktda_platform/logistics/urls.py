from rest_framework.routers import DefaultRouter

from logistics.views import (
    DriverViewSet,
    RouteStopViewSet,
    RouteViewSet,
    VehicleTripViewSet,
    VehicleViewSet,
)

router = DefaultRouter()
router.register("drivers", DriverViewSet, basename="driver")
router.register("vehicles", VehicleViewSet, basename="vehicle")
router.register("routes", RouteViewSet, basename="route")
router.register("route-stops", RouteStopViewSet, basename="route-stop")
router.register("trips", VehicleTripViewSet, basename="vehicle-trip")

urlpatterns = router.urls
