from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from accounts.models import AuditLog, Role, User, UserScope
from ktda_platform.api import ValidatedModelSerializer


class CurrentUserSerializer(serializers.ModelSerializer):
    role = serializers.SerializerMethodField()
    scope = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "username", "email", "first_name", "last_name", "code", "role", "scope"]
        read_only_fields = fields

    def _user_scope(self, user):
        if user.is_superuser:
            return None
        return getattr(user, "scope", None)

    def get_role(self, user):
        scope = self._user_scope(user)
        if scope is None:
            return "HQ_ADMIN" if user.is_superuser else None
        return scope.role.role_code

    def get_scope(self, user):
        scope = self._user_scope(user)
        if scope is None:
            return {"type": "NETWORK"} if user.is_superuser else None
        return {
            "type": scope.scope_type,
            "factory_id": scope.factory_id,
            "buying_centre_id": scope.buying_centre_id,
            "farmer_id": scope.farmer_id,
        }


class AuditLogSerializer(serializers.ModelSerializer):
    actor_username = serializers.CharField(
        source="actor.username",
        read_only=True,
        allow_null=True,
    )

    class Meta:
        model = AuditLog
        fields = "__all__"


class UserManagementSerializer(ValidatedModelSerializer):
    password = serializers.CharField(write_only=True, required=False)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "code",
            "is_active",
            "is_synthetic",
            "password",
        ]
        read_only_fields = ["id"]

    def validate(self, attrs):
        attrs = super().validate(attrs)
        password = attrs.get("password")
        if self.instance is None and not password:
            raise serializers.ValidationError(
                {"password": "A password is required when creating an account."}
            )
        if password:
            user = self.instance or self.Meta.model(
                **{
                    key: value
                    for key, value in attrs.items()
                    if key != "password"
                }
            )
            try:
                validate_password(password, user)
            except DjangoValidationError as exc:
                raise serializers.ValidationError(
                    {"password": exc.messages}
                ) from exc
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        instance = super().update(instance, validated_data)
        if password:
            instance.set_password(password)
            instance.save(update_fields=["password"])
        return instance


class RoleSerializer(ValidatedModelSerializer):
    class Meta:
        model = Role
        fields = "__all__"


class UserScopeSerializer(ValidatedModelSerializer):
    class Meta:
        model = UserScope
        fields = "__all__"
