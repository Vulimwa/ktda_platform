from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("leaf_collections", "0001_initial"),
    ]

    operations = [
        migrations.AlterField(
            model_name="collectionrecord",
            name="status",
            field=models.CharField(
                choices=[
                    ("draft", "Draft"),
                    ("recorded", "Recorded"),
                    ("verified", "Verified"),
                    ("voided", "Voided"),
                ],
                default="draft",
                max_length=10,
            ),
        ),
    ]
