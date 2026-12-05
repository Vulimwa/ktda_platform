from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from accounts.models import AuditLog, Role, User, UserScope

admin.site.register(User, UserAdmin)
admin.site.register(Role)
admin.site.register(UserScope)
admin.site.register(AuditLog)
