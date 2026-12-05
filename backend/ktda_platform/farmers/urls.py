from rest_framework.routers import DefaultRouter

from farmers.views import FarmerAssignmentViewSet, FarmerViewSet

router = DefaultRouter()
router.register("farmers", FarmerViewSet, basename="farmer")
router.register("assignments", FarmerAssignmentViewSet, basename="farmer-assignment")

urlpatterns = router.urls