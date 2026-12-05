from django.urls import path
from rest_framework.routers import DefaultRouter

from accounts.views import (
    CurrentUserView,
    RoleViewSet,
    UserScopeViewSet,
    UserViewSet,
    csrf_token,
    session_login,
    session_logout,
)

router = DefaultRouter()
router.register("users", UserViewSet, basename="user")
router.register("roles", RoleViewSet, basename="role")
router.register("scopes", UserScopeViewSet, basename="user-scope")

urlpatterns = [
    path("csrf/", csrf_token, name="csrf-token"),
    path("login/", session_login, name="session-login"),
    path("logout/", session_logout, name="session-logout"),
    path("me/", CurrentUserView.as_view(), name="current-user"),
] + router.urls
