from django.core.exceptions import ObjectDoesNotExist, ValidationError
from django.db import transaction
from django.db.models.deletion import ProtectedError
from django.utils import timezone
from rest_framework import serializers, status, viewsets
from rest_framework.exceptions import APIException, MethodNotAllowed
from rest_framework.exceptions import PermissionDenied, ValidationError as APIValidationError
from rest_framework.filters import OrderingFilter, SearchFilter
from rest_framework.permissions import BasePermission, IsAuthenticated

from accounts.models import AuditLog, UserScope


def get_user_scope(user):
    if user.is_superuser:
        return None

    try:
        return UserScope.objects.select_related(
            "role",
            "factory",
            "buying_centre__factory",
            "farmer__buying_centre__factory",
        ).get(user=user)
    except UserScope.DoesNotExist as exc:
        raise PermissionDenied("Your account does not have a data scope.") from exc


def apply_user_scope(
    queryset,
    scope,
    *,
    factory_lookup=None,
    centre_lookup=None,
    farmer_lookup=None,
):
    if scope is None or scope.role.role_code == "HQ_ADMIN":
        return queryset

    role_code = scope.role.role_code
    if role_code == "FACTORY_MANAGER" and factory_lookup:
        return queryset.filter(**{factory_lookup: scope.factory_id}).distinct()

    if role_code == "CENTRE_CLERK":
        if centre_lookup:
            return queryset.filter(
                **{centre_lookup: scope.buying_centre_id}
            ).distinct()
        if factory_lookup:
            return queryset.filter(
                **{factory_lookup: scope.buying_centre.factory_id}
            ).distinct()

    if role_code == "FARMER":
        if farmer_lookup:
            return queryset.filter(**{farmer_lookup: scope.farmer_id}).distinct()
        if centre_lookup:
            return queryset.filter(
                **{centre_lookup: scope.farmer.buying_centre_id}
            ).distinct()
        if factory_lookup:
            return queryset.filter(
                **{factory_lookup: scope.farmer.buying_centre.factory_id}
            ).distinct()

    return queryset.none()


class ScopedQuerysetMixin:
    filter_backends = [SearchFilter, OrderingFilter]
    allowed_roles = None
    factory_lookup = None
    centre_lookup = None
    farmer_lookup = None
    query_param_filters = {}

    def get_queryset(self):
        queryset = super().get_queryset()
        scope = get_user_scope(self.request.user)

        if scope is not None and self.allowed_roles is not None:
            if scope.role.role_code not in self.allowed_roles:
                raise PermissionDenied("Your role cannot access this resource.")

        return apply_user_scope(
            queryset,
            scope,
            factory_lookup=self.factory_lookup,
            centre_lookup=self.centre_lookup,
            farmer_lookup=self.farmer_lookup,
        )

    def filter_queryset(self, queryset):
        for parameter, lookup in self.query_param_filters.items():
            raw_value = self.request.query_params.get(parameter)
            if raw_value is None:
                continue

            try:
                field_name = lookup.split("__", 1)[0]
                field = queryset.model._meta.get_field(field_name)
                if field.is_relation:
                    field = field.target_field
                value = field.to_python(raw_value)
                queryset = queryset.filter(**{lookup: value})
            except (ObjectDoesNotExist, TypeError, ValueError, ValidationError):
                raise APIValidationError(
                    {parameter: "Enter a valid filter value."}
                ) from None

        return super().filter_queryset(queryset)


class ScopedReadOnlyModelViewSet(
    ScopedQuerysetMixin, viewsets.ReadOnlyModelViewSet
):
    pass


class ScopedWritePermission(BasePermission):
    def has_permission(self, request, view):
        scope = get_user_scope(request.user)
        role_code = "HQ_ADMIN" if scope is None else scope.role.role_code

        if view.allowed_roles is not None and role_code not in view.allowed_roles:
            return False

        if getattr(view, "action", None) in {
            "create",
            "update",
            "partial_update",
            "destroy",
        }:
            return role_code in view.write_roles

        return True


class Conflict(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "This record is still referenced and cannot be deleted."
    default_code = "protected_record"


class ValidatedModelSerializer(serializers.ModelSerializer):
    """Run model-level clean methods before persisting API writes."""

    scope_field_map = {}

    def validate(self, attrs):
        instance = self.instance or self.Meta.model()
        for field_name, value in attrs.items():
            setattr(instance, field_name, value)

        self._validate_scope(instance)
        try:
            instance.full_clean()
        except ValidationError as exc:
            raise APIValidationError(
                getattr(exc, "message_dict", {"non_field_errors": exc.messages})
            ) from exc
        return attrs

    def _validate_scope(self, instance):
        request = self.context.get("request")
        if request is None:
            return

        scope = get_user_scope(request.user)
        if scope is None or scope.role.role_code == "HQ_ADMIN":
            return

        constraint = self.scope_field_map.get(scope.role.role_code)
        if constraint is None:
            raise APIValidationError(
                "Your role cannot create or change this record."
            )

        field_path, scope_path = constraint
        actual = _get_related_value(instance, field_path)
        expected = _get_related_value(scope, scope_path)
        if actual != expected:
            raise APIValidationError(
                {field_path.replace("__", "_"): "This record is outside your data scope."}
            )


def _get_related_value(instance, path):
    value = instance
    for component in path.split("__"):
        value = getattr(value, component, None)
        if value is None:
            return None
    return value


def _audit_snapshot(serializer, instance):
    return dict(serializer(instance).data)


def _audit_scope(instance):
    def related_value(obj, relation_names):
        for relation_name in relation_names:
            try:
                related = getattr(obj, relation_name, None)
            except ObjectDoesNotExist:
                related = None
            if related is not None:
                return related
        return None

    centre = related_value(instance, ("buying_centre", "centre"))
    if centre is None:
        farmer = related_value(instance, ("farmer",))
        if farmer is not None:
            centre = related_value(farmer, ("buying_centre", "centre"))

    factory = related_value(instance, ("factory",))
    if factory is None and centre is not None:
        factory = related_value(centre, ("factory",))

    def reference(obj):
        if obj is None:
            return None
        return {"id": obj.pk, "code": getattr(obj, "code", None)}

    return {"factory": reference(factory), "centre": reference(centre)}


def record_api_audit(actor, action, instance, changes):
    AuditLog.objects.create(
        actor=actor,
        action=action,
        model_label=instance._meta.label_lower,
        object_code=str(instance.code or instance.pk),
        changes=changes,
    )


class ScopedModelViewSet(ScopedQuerysetMixin, viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated, ScopedWritePermission]
    write_roles = {"HQ_ADMIN"}
    soft_delete_field = None
    soft_delete_value = None
    allow_hard_delete = False
    soft_delete_status = None

    def perform_create(self, serializer):
        with transaction.atomic():
            instance = serializer.save()
            record_api_audit(
                self.request.user,
                "created",
                instance,
                {"after": _audit_snapshot(self.get_serializer, instance)},
            )

    def perform_update(self, serializer):
        instance = serializer.instance
        before = _audit_snapshot(self.get_serializer, instance)
        with transaction.atomic():
            instance = serializer.save()
            record_api_audit(
                self.request.user,
                "updated",
                instance,
                {
                    "before": before,
                    "after": _audit_snapshot(self.get_serializer, instance),
                },
            )

    def perform_destroy(self, instance):
        reason = None
        if self.soft_delete_field or self.soft_delete_status:
            payload = self.request.data
            raw_reason = payload.get("reason") if hasattr(payload, "get") else None
            reason = raw_reason.strip() if isinstance(raw_reason, str) else ""
            if not reason:
                raise APIValidationError(
                    {"reason": "A reason is required for this operation."}
                )

        before = _audit_snapshot(self.get_serializer, instance)
        if self.soft_delete_field or self.soft_delete_status:
            with transaction.atomic():
                if self.soft_delete_field:
                    setattr(instance, self.soft_delete_field, self.soft_delete_value)
                if self.soft_delete_status:
                    instance.status = self.soft_delete_status
                if self.soft_delete_status == "resolved" and hasattr(instance, "resolved_at"):
                    instance.resolved_at = timezone.now()
                instance.save()
                action = {
                    "voided": "voided",
                    "cancelled": "cancelled",
                    "resolved": "resolved",
                }.get(self.soft_delete_status, "deactivated")
                record_api_audit(
                    self.request.user,
                    action,
                    instance,
                    {
                        "before": before,
                        "after": _audit_snapshot(self.get_serializer, instance),
                        "reason": reason,
                        "scope": _audit_scope(instance),
                    },
                )
            return

        if not self.allow_hard_delete:
            raise MethodNotAllowed("DELETE")

        try:
            with transaction.atomic():
                instance.delete()
                record_api_audit(
                    self.request.user,
                    "deleted",
                    instance,
                    {"before": before},
                )
        except ProtectedError as exc:
            raise Conflict() from exc
