import base64
import json

from django.test import Client, TestCase
from rest_framework.test import APIClient

from accounts.models import AuditLog, Role, User, UserScope


class AuthenticationAPITests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="hq@example.test",
            email="hq@example.test",
            password="test-password-123",
        )
        role = Role.objects.create(
            code="ROLE-HQ-TEST",
            role_code=Role.Code.HQ_ADMIN,
            permissions_summary="Network-wide access",
        )
        UserScope.objects.create(
            code="SCOPE-HQ-TEST",
            user=self.user,
            role=role,
            scope_type=UserScope.Type.NETWORK,
        )

    def test_api_requires_authentication(self):
        response = APIClient().get("/api/v1/accounts/me/")

        self.assertEqual(response.status_code, 401)
        self.assertEqual(response["WWW-Authenticate"], "Session")

    def test_basic_authentication_still_works(self):
        credentials = base64.b64encode(
            f"{self.user.username}:test-password-123".encode()
        ).decode()
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Basic {credentials}")

        response = client.get("/api/v1/accounts/me/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["username"], self.user.username)

    def test_browsable_api_login_page_is_available(self):
        response = Client().get("/api-auth/login/")

        self.assertEqual(response.status_code, 200)

    def test_browsable_api_login_redirects_to_current_user_endpoint(self):
        client = Client()
        response = client.post(
            "/api-auth/login/",
            {
                "username": self.user.username,
                "password": "test-password-123",
            },
        )

        self.assertRedirects(
            response,
            "/api/v1/accounts/me/",
            fetch_redirect_response=False,
        )
        current_user = client.get(response["Location"])
        self.assertEqual(current_user.status_code, 200)
        self.assertEqual(current_user.json()["username"], self.user.username)

    def test_current_user_response_excludes_password(self):
        client = APIClient()
        client.force_authenticate(self.user)

        response = client.get("/api/v1/accounts/me/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["role"], Role.Code.HQ_ADMIN)
        self.assertNotIn("password", response.data)

    def test_hq_can_create_user_without_exposing_password(self):
        client = APIClient()
        client.force_authenticate(self.user)

        response = client.post(
            "/api/v1/accounts/users/",
            {
                "username": "new-user@example.test",
                "email": "new-user@example.test",
                "password": "new-user-password-123",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        self.assertNotIn("password", response.data)
        created_user = User.objects.get(username="new-user@example.test")
        self.assertTrue(created_user.check_password("new-user-password-123"))
        self.assertTrue(
            AuditLog.objects.filter(
                action="created",
                model_label="accounts.user",
                object_code=str(created_user.pk),
            ).exists()
        )

    def test_hq_user_creation_rejects_weak_passwords(self):
        client = APIClient()
        client.force_authenticate(self.user)

        response = client.post(
            "/api/v1/accounts/users/",
            {
                "username": "weak-user@example.test",
                "email": "weak-user@example.test",
                "password": "password",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("password", response.data)

    def test_resources_without_soft_delete_reject_hard_delete_by_default(self):
        client = APIClient()
        client.force_authenticate(self.user)
        scope = UserScope.objects.get(user=self.user)

        response = client.delete(f"/api/v1/accounts/scopes/{scope.pk}/")

        self.assertEqual(response.status_code, 405)
        self.assertTrue(UserScope.objects.filter(pk=scope.pk).exists())

    def test_api_list_endpoints_are_reachable(self):
        client = APIClient()
        client.force_authenticate(self.user)
        paths = [
            "/api/v1/geography/counties/",
            "/api/v1/geography/factories/",
            "/api/v1/geography/buying-centres/",
            "/api/v1/accounts/users/",
            "/api/v1/accounts/roles/",
            "/api/v1/accounts/scopes/",
            "/api/v1/farmers/farmers/",
            "/api/v1/farmers/assignments/",
            "/api/v1/collections/records/",
            "/api/v1/collections/centre-summaries/",
            "/api/v1/collections/factory-receipts/",
            "/api/v1/logistics/drivers/",
            "/api/v1/logistics/vehicles/",
            "/api/v1/logistics/routes/",
            "/api/v1/logistics/route-stops/",
            "/api/v1/logistics/trips/",
            "/api/v1/processing/batches/",
            "/api/v1/processing/production/",
            "/api/v1/processing/tea-lots/",
            "/api/v1/processing/allocations/",
            "/api/v1/finance/farmer-payments/",
            "/api/v1/finance/tea-sales/",
            "/api/v1/finance/export-shipments/",
            "/api/v1/intelligence/alerts/",
            "/api/v1/intelligence/audit-logs/",
            "/api/v1/intelligence/dashboard/",
            "/api/v1/intelligence/map/",
        ]

        for path in paths:
            with self.subTest(path=path):
                response = client.get(path)
                self.assertEqual(response.status_code, 200)

    def test_session_login_requires_and_accepts_csrf_token(self):
        client = Client(enforce_csrf_checks=True)
        csrf_response = client.get("/api/v1/accounts/csrf/")
        csrf_token = csrf_response.json()["csrfToken"]

        response = client.post(
            "/api/v1/accounts/login/",
            data=json.dumps(
                {"username": self.user.username, "password": "test-password-123"}
            ),
            content_type="application/json",
            HTTP_X_CSRFTOKEN=csrf_token,
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["username"], self.user.username)
        self.assertIn("sessionid", client.cookies)
