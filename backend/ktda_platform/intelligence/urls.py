from django.urls import path
from rest_framework.routers import DefaultRouter

from intelligence.views import (
    AlertViewSet,
    AuditLogViewSet,
    dashboard,
    factory_dashboard,
    network_map,
)

router = DefaultRouter()
router.register("alerts", AlertViewSet, basename="alert")
router.register("audit-logs", AuditLogViewSet, basename="audit-log")

urlpatterns = [
    path("dashboard/", dashboard, name="dashboard"),
    path(
        "dashboard/factories/<int:factory_id>/",
        factory_dashboard,
        name="factory-dashboard",
    ),
    path("map/", network_map, name="network-map"),
] + router.urls
