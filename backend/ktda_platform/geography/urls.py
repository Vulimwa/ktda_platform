from rest_framework.routers import DefaultRouter

from geography.views import BuyingCentreViewSet, CountyViewSet, FactoryViewSet

router = DefaultRouter()
router.register("counties", CountyViewSet, basename="county")
router.register("factories", FactoryViewSet, basename="factory")
router.register("buying-centres", BuyingCentreViewSet, basename="buying-centre")

urlpatterns = router.urls
