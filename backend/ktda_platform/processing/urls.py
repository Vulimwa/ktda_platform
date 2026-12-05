from rest_framework.routers import DefaultRouter

from processing.views import (
    ProcessingBatchViewSet,
    ProductionRecordViewSet,
    TeaLotAllocationViewSet,
    TeaLotViewSet,
)

router = DefaultRouter()
router.register("batches", ProcessingBatchViewSet, basename="processing-batch")
router.register("production", ProductionRecordViewSet, basename="production-record")
router.register("tea-lots", TeaLotViewSet, basename="tea-lot")
router.register(
    "allocations", TeaLotAllocationViewSet, basename="tea-lot-allocation"
)

urlpatterns = router.urls
