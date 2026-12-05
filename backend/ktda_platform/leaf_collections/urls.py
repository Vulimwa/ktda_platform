from rest_framework.routers import DefaultRouter

from leaf_collections.views import (
    CentreCollectionViewSet,
    CollectionRecordViewSet,
    FactoryReceiptViewSet,
)

router = DefaultRouter()
router.register("records", CollectionRecordViewSet, basename="collection-record")
router.register(
    "centre-summaries", CentreCollectionViewSet, basename="centre-collection"
)
router.register(
    "factory-receipts", FactoryReceiptViewSet, basename="factory-receipt"
)

urlpatterns = router.urls
