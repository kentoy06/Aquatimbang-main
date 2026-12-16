"""
Fair Price Calculator markup limits, set by the Administrator: markups up to
20% are fair, above 30% too high (default values until replaced by the
team's survey results), and a note on where the numbers come from.
"""

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("api", "0047_auto_publish_min_100")]
    operations = [
        migrations.AddField(
            model_name="systemsetting",
            name="fair_markup_percent",
            field=models.DecimalField(decimal_places=2, default=20, max_digits=5),
        ),
        migrations.AddField(
            model_name="systemsetting",
            name="high_markup_percent",
            field=models.DecimalField(decimal_places=2, default=30, max_digits=5),
        ),
        migrations.AddField(
            model_name="systemsetting",
            name="markup_basis",
            field=models.CharField(blank=True, default="", max_length=300),
        ),
    ]
