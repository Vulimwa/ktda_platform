import json

from django.contrib.auth import authenticate, login, logout
from django.core.exceptions import ObjectDoesNotExist
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Role, User, UserScope
from accounts.serializers import (
    CurrentUserSerializer,
    RoleSerializer,
    UserManagementSerializer,
    UserScopeSerializer,
)
from ktda_platform.api import ScopedModelViewSet, get_user_scope


@require_GET
@ensure_csrf_cookie
def csrf_token(request):
    return JsonResponse({"csrfToken": get_token(request)})


@require_POST
@csrf_protect
def session_login(request):
    try:
        payload = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"detail": "A valid JSON body is required."}, status=400)

    if not isinstance(payload, dict):
        return JsonResponse({"detail": "A JSON object is required."}, status=400)

    username = payload.get("username") or payload.get("email")
    password = payload.get("password")
    if not isinstance(username, str) or not isinstance(password, str):
        return JsonResponse(
            {"detail": "Username and password are required."}, status=400
        )

    user = authenticate(request, username=username, password=password)
    if user is None:
        return JsonResponse({"detail": "Invalid username or password."}, status=401)
    if not user.is_superuser:
        try:
            user.scope
        except ObjectDoesNotExist:
            return JsonResponse(
                {"detail": "Your account does not have an assigned data scope."},
                status=403,
            )

    login(request, user)
    return JsonResponse(CurrentUserSerializer(user).data)


@require_POST
@csrf_protect
def session_logout(request):
    if not request.user.is_authenticated:
        return JsonResponse({"detail": "Authentication credentials were not provided."}, status=401)
    logout(request)
    return JsonResponse({"detail": "Logged out."})


class CurrentUserView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        get_user_scope(request.user)
        return Response(CurrentUserSerializer(request.user).data)


class UserViewSet(ScopedModelViewSet):
    queryset = User.objects.all()
    serializer_class = UserManagementSerializer
    allowed_roles = {"HQ_ADMIN"}
    write_roles = {"HQ_ADMIN"}
    soft_delete_field = "is_active"
    soft_delete_value = False
    allow_hard_delete = False
    ordering = ["username"]
    search_fields = ["username", "email", "code", "first_name", "last_name"]
    ordering_fields = ["username", "email", "date_joined", "is_active"]


class RoleViewSet(ScopedModelViewSet):
    queryset = Role.objects.all()
    serializer_class = RoleSerializer
    allowed_roles = {"HQ_ADMIN"}
    write_roles = {"HQ_ADMIN"}
    allow_hard_delete = False
    search_fields = ["code", "role_code", "permissions_summary"]
    ordering_fields = ["code", "role_code"]


class UserScopeViewSet(ScopedModelViewSet):
    queryset = UserScope.objects.select_related(
        "user", "role", "factory", "buying_centre", "farmer"
    )
    serializer_class = UserScopeSerializer
    allowed_roles = {"HQ_ADMIN"}
    write_roles = {"HQ_ADMIN"}
    search_fields = ["code", "user__username", "role__role_code"]
    ordering_fields = ["code", "scope_type", "created_at"]
