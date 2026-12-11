from django.db import migrations

import ktda_platform.common


def assign_unique_trip_factory(apps, schema_editor):
    Driver = apps.get_model("logistics", "Driver")
    VehicleTrip = apps.get_model("logistics", "VehicleTrip")
    database = schema_editor.connection.alias

    for driver in Driver.objects.using(database).all().iterator():
        factory_ids = list(
            VehicleTrip.objects.using(database)
            .filter(driver_id=driver.pk)
            .values_list("factory_id", flat=True)
            .distinct()[:2]
        )
        if len(factory_ids) == 1:
            Driver.objects.using(database).filter(pk=driver.pk).update(
                home_factory_id=factory_ids[0]
            )


class Migration(migrations.Migration):

    dependencies = [
        ("geography", "0001_initial"),
        ("logistics", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="driver",
            name="home_factory",
            field=ktda_platform.common.fk(
                "geography.Factory", "drivers", blank=True, null=True
            ),
        ),
        migrations.RunPython(assign_unique_trip_factory, migrations.RunPython.noop),
    ]
