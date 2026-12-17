from django.core.management.base import BaseCommand

from api.auto_factors import update_external_factors


class Command(BaseCommand):
    help = "Fill in holidays, weather and fuel price for the last 30 days and the next 7 (runs daily on its own too)."

    def handle(self, *args, **options):
        result = update_external_factors()
        self.stdout.write(self.style.SUCCESS(
            f"{result['created']} days added, {result['updated']} updated, "
            f"{result['kept_manual']} kept as entered by staff; weather {result['weather']}."
        ))
