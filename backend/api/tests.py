# Django's TestCase provides a temporary test database.
from django.test import TestCase, TransactionTestCase
# Django's built-in User model.
from django.contrib.auth.models import User
# Import the AquaTimbang models needed for testing.
from .models import (
    Role,
    Municipality,
    UserProfile,
    PriceRecord,
    FishSpecies,
    ActivityLog,
)
# DRF utility for testing API requests.
from rest_framework.test import APIClient
# Token model used by AquaTimbang authentication.
from rest_framework.authtoken.models import Token
class AquaTimbangPermissionTests(TestCase):
    """
    Automated tests for AquaTimbang's role-based permissions.
    """
    def setUp(self):
        # =========================================================
        # SHARED TEST DATA
        # =========================================================
        # Create Cebu City first because both users need it.
        self.municipality = Municipality.objects.create(
            name="Cebu City"
        )
        # Create Bangus for price-record testing.
        self.fish_species = FishSpecies.objects.create(
            name="bangus"
        )
        # =========================================================
        # FISH VENDOR SETUP
        # =========================================================
        # Create the Fish Vendor role.
        self.vendor_role = Role.objects.create(
            name="Fish Vendor"
        )
        # Create the Fish Vendor user.
        self.vendor = User.objects.create_user(
            username="test_vendor",
            password="TestPassword123!"
        )
        # Create the Fish Vendor profile.
        self.vendor_profile = UserProfile.objects.create(
            user=self.vendor,
            role=self.vendor_role,
            municipality=self.municipality,
            is_active=True,
            account_status="approved",
        )
        # Create an authentication token for the Fish Vendor.
        self.vendor_token = Token.objects.create(
            user=self.vendor
        )
        # Create an API client that acts as the Fish Vendor.
        self.vendor_client = APIClient()
        # Attach the Fish Vendor token to every request.
        self.vendor_client.credentials(
            HTTP_AUTHORIZATION=f"Token {self.vendor_token.key}"
        )
        # =========================================================
        # LGU OFFICER SETUP
        # =========================================================
        # Create the LGU Officer role.
        self.lgu_role = Role.objects.create(
            name="LGU Officer"
        )
        # Create the LGU Officer user.
        self.lgu_officer = User.objects.create_user(
            username="test_lgu",
            password="TestPassword123!"
        )
        # Create the LGU Officer profile.
        self.lgu_profile = UserProfile.objects.create(
            user=self.lgu_officer,
            role=self.lgu_role,
            municipality=self.municipality,
            is_active=True,
            account_status="approved",
        )
        # Create an authentication token for the LGU Officer.
        self.lgu_token = Token.objects.create(
            user=self.lgu_officer
        )
        # Create an API client that acts as the LGU Officer.
        self.lgu_client = APIClient()
        # Attach the LGU Officer token to every request.
        self.lgu_client.credentials(
            HTTP_AUTHORIZATION=f"Token {self.lgu_token.key}"
        )
        # =========================================================
        # ADMINISTRATOR SETUP
        # =========================================================
        # Create the Administrator role.
        self.admin_role = Role.objects.create(
            name="Administrator"
        )
        # Create the Administrator user.
        self.admin_user = User.objects.create_user(
            username="test_admin",
            password="TestPassword123!"
        )
        # Create the Administrator AquaTimbang profile.
        # Administrator does not need to belong to a municipality.
        self.admin_profile = UserProfile.objects.create(
            user=self.admin_user,
            role=self.admin_role,
            municipality=None,
            is_active=True,
            account_status="approved",
        )
        # Create an authentication token for the Administrator.
        self.admin_token = Token.objects.create(
            user=self.admin_user
        )
        # Create an API client that acts as the Administrator.
        self.admin_client = APIClient()
        # Attach the Administrator token to every request.
        self.admin_client.credentials(
            HTTP_AUTHORIZATION=f"Token {self.admin_token.key}"
        )
    def test_fish_vendor_profile_created(self):
        """
        Check that the Fish Vendor profile has the correct role.
        """
        # Verify the user's role.
        self.assertEqual(
            self.vendor.aquatimbang_profile.role.name,
            "Fish Vendor"
        )
    def test_fish_vendor_can_view_prices(self):
        """
        Fish Vendors should be able to view price records.
        """
        # Request the price records as the Fish Vendor.
        response = self.vendor_client.get("/api/prices/")
        # GET should be allowed.
        self.assertEqual(response.status_code, 200)
    def test_fish_vendor_can_create_price(self):
        """
        Fish Vendors should be allowed to submit their own price records.
        """
        # Data submitted by the Fish Vendor.
        data = {
            "fish_species": self.fish_species.id,
            "municipality": self.municipality.id,
            "price_per_kg": "225.00",
            "recorded_date": "2026-10-01",
            "source": "Fish Vendor Submission"
        }
        # Submit the price using the authenticated Vendor client.
        response = self.vendor_client.post(
            "/api/prices/",
            data,
            format="json"
        )
        # Successful creation should return HTTP 201.
        self.assertEqual(
            response.status_code,
            201
        )
    def test_fish_vendor_can_update_own_price_record(self):
        """
        Fish Vendors should be allowed to update a price record
        that belongs to them.
        """
        # Create a price record owned by the Fish Vendor.
        price_record = PriceRecord.objects.create(
            fish_species=self.fish_species,
            municipality=self.municipality,
            price_per_kg=225.00,
            recorded_date="2026-10-05",
            source="Fish Vendor Submission",
            recorded_by=self.vendor
        )
        # Update only the price.
        response = self.vendor_client.patch(
            f"/api/prices/{price_record.id}/",
            {
                "price_per_kg": "230.00"
            },
            format="json"
        )
        # The Vendor should be allowed to edit their own record.
        self.assertEqual(
            response.status_code,
            200
        )
        # Reload the record from the test database.
        price_record.refresh_from_db()
        # Verify that the new price was saved.
        self.assertEqual(
            str(price_record.price_per_kg),
            "230.00"
        )
    def test_fish_vendor_cannot_update_another_users_price_record(self):
        """
        Fish Vendors must not be allowed to update a price record
        that belongs to another user.
        """
        # Create another user who will own the price record.
        other_user = User.objects.create_user(
            username="other_user",
            password="OtherPassword123!"
        )
        # Create a price record owned by the other user.
        price_record = PriceRecord.objects.create(
            fish_species=self.fish_species,
            municipality=self.municipality,
            price_per_kg=235.00,
            recorded_date="2026-10-06",
            source="LGU Officer Test",
            recorded_by=other_user
        )
        # Fish Vendor attempts to change the other user's price.
        response = self.vendor_client.patch(
            f"/api/prices/{price_record.id}/",
            {
                "price_per_kg": "999.00"
            },
            format="json"
        )
        # The API should reject the request with HTTP 403 Forbidden.
        self.assertEqual(
            response.status_code,
            403
        )
        # Reload the record from the database.
        price_record.refresh_from_db()
        # Make sure the unauthorized price change did NOT happen.
        self.assertEqual(
            str(price_record.price_per_kg),
            "235.00"
        )
    def test_lgu_officer_can_view_prices(self):
        """
        LGU Officers should be able to view price records.
        """
        # Request all price records using the LGU Officer account.
        response = self.lgu_client.get("/api/prices/")
        # The request should succeed.
        self.assertEqual(response.status_code, 200)
    def test_lgu_officer_can_create_price(self):
        """
        LGU Officers should be able to create price records.
        """
        # Prepare a new price record.
        data = {
            "fish_species": self.fish_species.id,
            "municipality": self.municipality.id,
            "price_per_kg": "245.00",
            "recorded_date": "2026-10-07",
            "source": "LGU Officer Test"
        }
        # Submit the price using the LGU Officer account.
        response = self.lgu_client.post(
            "/api/prices/",
            data,
            format="json"
        )
        # Successful creation should return HTTP 201.
        self.assertEqual(response.status_code, 201)
    def test_lgu_officer_can_update_vendor_price(self):
        """
        LGU Officers should be able to update a price record
        submitted by a Fish Vendor.
        """
        # Create a price record belonging to the Fish Vendor.
        price_record = PriceRecord.objects.create(
            fish_species=self.fish_species,
            municipality=self.municipality,
            price_per_kg=225.00,
            recorded_date="2026-10-08",
            source="Fish Vendor Submission",
            recorded_by=self.vendor
        )
        # LGU Officer updates the Vendor's submitted price.
        response = self.lgu_client.patch(
            f"/api/prices/{price_record.id}/",
            {
                "price_per_kg": "230.00"
            },
            format="json"
        )
        # The LGU Officer should be allowed to make the change.
        self.assertEqual(response.status_code, 200)
        # Reload the price record from the database.
        price_record.refresh_from_db()
        # Verify that the new price was actually saved.
        self.assertEqual(
            str(price_record.price_per_kg),
            "230.00"
        )
    def test_administrator_can_view_prices(self):
        """
        Administrators should be able to view price records.
        """
        # Request price records using the Administrator account.
        response = self.admin_client.get("/api/prices/")
        # The request should succeed.
        self.assertEqual(response.status_code, 200)
    def test_administrator_can_create_price(self):
        """
        Administrators should be able to create price records.
        """
        # Prepare a price record for the Administrator to create.
        data = {
            "fish_species": self.fish_species.id,
            "municipality": self.municipality.id,
            "price_per_kg": "250.00",
            "recorded_date": "2026-10-09",
            "source": "Administrator Test"
        }
        # Submit the new price record.
        response = self.admin_client.post(
            "/api/prices/",
            data,
            format="json"
        )
        # Successful creation should return HTTP 201.
        self.assertEqual(response.status_code, 201)
    def test_administrator_can_update_price(self):
        """
        Administrators should be able to update price records.
        """
        # Create a Fish Vendor price record.
        price_record = PriceRecord.objects.create(
            fish_species=self.fish_species,
            municipality=self.municipality,
            price_per_kg=225.00,
            recorded_date="2026-10-10",
            source="Fish Vendor Submission",
            recorded_by=self.vendor
        )
        # Administrator changes the price.
        response = self.admin_client.patch(
            f"/api/prices/{price_record.id}/",
            {
                "price_per_kg": "255.00"
            },
            format="json"
        )
        # Administrator should be allowed to update it.
        self.assertEqual(response.status_code, 200)
        # Reload the record from the database.
        price_record.refresh_from_db()
        # Verify that the update was saved.
        self.assertEqual(
            str(price_record.price_per_kg),
            "255.00"
        )
    def test_administrator_can_delete_price(self):
        """
        Administrators should be able to delete price records.
        """
        # Create a price record that will be deleted.
        price_record = PriceRecord.objects.create(
            fish_species=self.fish_species,
            municipality=self.municipality,
            price_per_kg=260.00,
            recorded_date="2026-10-11",
            source="Administrator Delete Test",
            recorded_by=self.vendor
        )
        # Save the ID before deleting the record.
        price_record_id = price_record.id
        # Administrator deletes the price record.
        response = self.admin_client.delete(
            f"/api/prices/{price_record_id}/"
        )
        # Successful deletion should return HTTP 204.
        self.assertEqual(response.status_code, 204)
        # Confirm that the record no longer exists.
        self.assertFalse(
            PriceRecord.objects.filter(
                id=price_record_id
            ).exists()
        )
    def test_unauthenticated_user_cannot_view_prices(self):
        """
        Users without a valid authentication token
        must not be able to access protected price records.
        """
        # Create a new API client with NO authentication token.
        unauthenticated_client = APIClient()
        # Attempt to access the protected price endpoint.
        response = unauthenticated_client.get(
            "/api/prices/"
        )
        # TokenAuthentication should reject the request.
        self.assertEqual(
            response.status_code,
            401
        )
class FishSpeciesPermissionTests(TestCase):
    """API-level permissions and historical price deletion protection."""
    URL = "/api/fish-species/"
    def setUp(self):
        self.municipality = Municipality.objects.create(name="Fish Species Test City")
        self.admin_client, self.admin_user, self.admin_profile = self.make_client("Administrator", "species_admin")
        self.lgu_client, self.lgu_user, self.lgu_profile = self.make_client("LGU Officer", "species_lgu")
        self.vendor_client, self.vendor_user, self.vendor_profile = self.make_client("Fish Vendor", "species_vendor")
        self.species = FishSpecies.objects.create(name="Species Permission Test Fish")
    def make_client(self, role_name, username):
        role, _ = Role.objects.get_or_create(name=role_name)
        user = User.objects.create_user(username=username, password="TestPassword123!")
        profile = UserProfile.objects.create(
            user=user,
            role=role,
            municipality=self.municipality,
            is_active=True,
            account_status="approved",
        )
        token = Token.objects.create(user=user)
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
        return client, user, profile
    def test_authenticated_roles_can_view_species(self):
        for client in (self.admin_client, self.lgu_client, self.vendor_client):
            with self.subTest(client=client):
                self.assertEqual(client.get(self.URL).status_code, 200)
    def test_lgu_can_create_and_edit_species(self):
        response = self.lgu_client.post(
            self.URL,
            {"name": "LGU Created Test Fish", "scientific_name": "Testus fishus"},
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        species_id = response.data["id"]
        response = self.lgu_client.patch(
            f"{self.URL}{species_id}/",
            {"name": "LGU Edited Test Fish"},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(FishSpecies.objects.get(pk=species_id).name, "LGU Edited Test Fish")
    def test_lgu_can_deactivate_and_reactivate_species(self):
        url = f"{self.URL}{self.species.pk}/"
        for active in (False, True):
            with self.subTest(active=active):
                response = self.lgu_client.patch(url, {"is_active": active}, format="json")
                self.assertEqual(response.status_code, 200, response.data)
                self.species.refresh_from_db()
                self.assertEqual(self.species.is_active, active)
    def test_lgu_cannot_delete_species_with_prices(self):
        # LGU Officers may remove a fish added by mistake, but never one with
        # prices (those are merged into the correct fish instead).
        PriceRecord.objects.create(fish_species=self.species, municipality=Municipality.objects.create(name="Del Town"),
                                   price_per_kg=Decimal("150"), recorded_date=timezone.localdate(), status="published")
        response = self.lgu_client.delete(f"{self.URL}{self.species.pk}/")
        self.assertEqual(response.status_code, 400)
        self.assertTrue(FishSpecies.objects.filter(pk=self.species.pk).exists())
    def test_vendor_can_only_read_species(self):
        url = f"{self.URL}{self.species.pk}/"
        responses = (
            self.vendor_client.post(self.URL, {"name": "Unauthorized Fish"}, format="json"),
            self.vendor_client.patch(url, {"name": "Unauthorized Rename"}, format="json"),
            self.vendor_client.delete(url),
        )
        for response in responses:
            self.assertEqual(response.status_code, 403, getattr(response, "data", None))
        self.species.refresh_from_db()
        self.assertEqual(self.species.name, "Species Permission Test Fish")
    def test_admin_can_delete_unreferenced_species(self):
        species_id = self.species.pk
        response = self.admin_client.delete(f"{self.URL}{species_id}/")
        self.assertEqual(response.status_code, 204, getattr(response, "data", None))
        self.assertFalse(FishSpecies.objects.filter(pk=species_id).exists())
    def test_admin_cannot_delete_species_with_price_history(self):
        PriceRecord.objects.create(
            fish_species=self.species,
            municipality=self.municipality,
            price_per_kg="150.00",
            recorded_date="2026-10-15",
            source="Permission Test",
            recorded_by=self.lgu_user,
        )
        response = self.admin_client.delete(f"{self.URL}{self.species.pk}/")
        self.assertEqual(response.status_code, 400, getattr(response, "data", None))
        self.assertTrue(FishSpecies.objects.filter(pk=self.species.pk).exists())
    def test_pending_and_rejected_lgu_cannot_modify_species(self):
        for account_status in ("pending", "rejected"):
            with self.subTest(account_status=account_status):
                self.lgu_profile.account_status = account_status
                self.lgu_profile.save(update_fields=["account_status"])
                response = self.lgu_client.post(
                    self.URL,
                    {"name": f"Unapproved {account_status} Fish"},
                    format="json",
                )
                self.assertEqual(response.status_code, 403, getattr(response, "data", None))
                self.assertFalse(FishSpecies.objects.filter(name=f"Unapproved {account_status} Fish").exists())
    def test_unauthenticated_user_cannot_view_species(self):
        response = APIClient().get(self.URL)
        self.assertEqual(response.status_code, 401)


class UserManagementActivityLogTests(TestCase):
    def setUp(self):
        from .models import ActivityLog
        self.ActivityLog = ActivityLog
        self.admin_role = Role.objects.create(name="Administrator")
        self.vendor_role = Role.objects.create(name="Fish Vendor")
        self.admin = User.objects.create_user(username="audit_admin", password="Password123!")
        UserProfile.objects.create(user=self.admin, role=self.admin_role,
                                   is_active=True, account_status="approved")
        token = Token.objects.create(user=self.admin)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
        self.pending = User.objects.create_user(username="pending_audit", password="Password123!",
                                                is_active=False)
        self.municipality = Municipality.objects.create(name="Audit City", province="Cebu")
        UserProfile.objects.create(user=self.pending, role=self.vendor_role, municipality=self.municipality,
                                   is_active=False, account_status="pending")

    def test_approval_creates_one_permanent_log(self):
        response = self.client.post(
            f"/api/auth/users/{self.pending.pk}/approve/",
            {"verification_confirmed": True}, format="json"
        )
        self.assertEqual(response.status_code, 200, response.data)
        log = self.ActivityLog.objects.get(target_type="UserAccount", target_id=self.pending.pk)
        self.assertEqual(log.action, "approved")
        self.assertEqual(log.actor, self.admin)
        self.assertEqual(log.details["changes"]["account_status"]["to"], "approved")

    def test_rejection_creates_one_permanent_log(self):
        response = self.client.post(
            f"/api/auth/users/{self.pending.pk}/reject/",
            {"reason": "Insufficient verification"}, format="json"
        )
        self.assertEqual(response.status_code, 200, response.data)
        log = self.ActivityLog.objects.get(target_type="UserAccount", target_id=self.pending.pk)
        self.assertEqual(log.action, "rejected")
        self.assertEqual(log.details["reason"], "Insufficient verification")

    def test_failed_approval_does_not_create_log(self):
        response = self.client.post(
            f"/api/auth/users/{self.pending.pk}/approve/", {}, format="json"
        )
        self.assertEqual(response.status_code, 400)
        self.assertFalse(self.ActivityLog.objects.filter(target_type="UserAccount").exists())

    def test_failed_rejection_does_not_create_log(self):
        response = self.client.post(
            f"/api/auth/users/{self.pending.pk}/reject/", {}, format="json"
        )
        self.assertEqual(response.status_code, 400)
        self.assertFalse(self.ActivityLog.objects.filter(target_type="UserAccount").exists())


class PriceRecordActivityLogTests(TestCase):
    def setUp(self):
        from .models import ActivityLog
        self.ActivityLog = ActivityLog
        role = Role.objects.create(name="Administrator")
        self.user = User.objects.create_user(username="price_audit_admin", password="Password123!")
        UserProfile.objects.create(user=self.user, role=role, is_active=True, account_status="approved")
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.create(user=self.user).key}")
        self.municipality = Municipality.objects.create(name="Price Audit Municipality", province="Cebu")
        self.species = FishSpecies.objects.create(name="Price Audit Fish")

    def create_price(self, day="2026-10-12"):
        return self.client.post("/api/prices/", {
            "fish_species": self.species.pk,
            "municipality": self.municipality.pk,
            "price_per_kg": "150.00",
            "recorded_date": day,
        }, format="json")

    def test_create_edit_and_delete_are_logged(self):
        response = self.create_price()
        self.assertEqual(response.status_code, 201, response.data)
        pk = response.data["id"]
        self.assertEqual(self.ActivityLog.objects.filter(target_type="PriceRecord", action="created").count(), 1)
        response = self.client.patch(f"/api/prices/{pk}/", {"price_per_kg": "160.00"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(self.ActivityLog.objects.filter(target_type="PriceRecord", action="updated", target_id=pk).exists())
        response = self.client.delete(f"/api/prices/{pk}/")
        self.assertEqual(response.status_code, 204, getattr(response, "data", None))
        self.assertTrue(self.ActivityLog.objects.filter(target_type="PriceRecord", action="deleted", target_id=pk).exists())

    def test_submit_approve_publish_are_logged(self):
        response = self.create_price()
        self.assertEqual(response.status_code, 201, response.data)
        pk = response.data["id"]
        for route, action in (("submit-review", "submitted"), ("approve", "approved"), ("publish", "published")):
            response = self.client.post(f"/api/prices/{pk}/{route}/", {}, format="json")
            self.assertEqual(response.status_code, 200, getattr(response, "data", None))
            self.assertTrue(self.ActivityLog.objects.filter(target_type="PriceRecord", target_id=pk, action=action).exists())
        # The published log keeps the fish, municipality and price separately.
        log = self.ActivityLog.objects.get(target_type="PriceRecord", target_id=pk, action="published")
        for key in ("fish", "fish_id", "municipality", "price_per_kg", "recorded_date"):
            self.assertIn(key, log.details)
        self.assertEqual(log.details["status"], "published")

    def test_failed_review_does_not_log(self):
        response = self.create_price()
        self.assertEqual(response.status_code, 201, response.data)
        pk = response.data["id"]
        response = self.client.post(f"/api/prices/{pk}/publish/", {}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(self.ActivityLog.objects.filter(target_type="PriceRecord", action="published").exists())

    def test_submit_all_creates_individual_logs(self):
        for day in ("2026-10-12", "2026-10-13"):
            response = self.create_price(day)
            self.assertEqual(response.status_code, 201, response.data)
        response = self.client.post("/api/prices/submit-all-review/", {}, format="json")
        self.assertEqual(response.status_code, 200, getattr(response, "data", None))
        self.assertEqual(self.ActivityLog.objects.filter(target_type="PriceRecord", action="submitted").count(), 2)


class ProfileAndSummaryTests(TestCase):
    """Own-profile endpoint, own activity logs and the public summary."""

    def setUp(self):
        role = Role.objects.create(name="Fish Vendor")
        self.user = User.objects.create_user("me_vendor", "me@example.com", "TestPass123!", first_name="Me")
        UserProfile.objects.create(user=self.user, role=role, account_status="approved", is_active=True)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.create(user=self.user).key}")

    def test_read_own_profile(self):
        response = self.client.get("/api/auth/me/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["username"], "me_vendor")
        self.assertEqual(response.data["role"], "Fish Vendor")

    def test_update_own_profile(self):
        response = self.client.patch("/api/auth/me/", {"contact_number": "0917 000 0000", "last_name": "Vendor"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.last_name, "Vendor")
        self.assertEqual(self.user.aquatimbang_profile.contact_number, "0917 000 0000")

    def test_profile_rejects_duplicate_email(self):
        User.objects.create_user("other", "taken@example.com", "TestPass123!")
        response = self.client.patch("/api/auth/me/", {"email": "TAKEN@example.com"}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_vendor_sees_only_own_activity(self):
        ActivityLog.objects.create(actor=self.user, actor_username="me_vendor", actor_role="Fish Vendor", action="created", target_id=1, target_name="x")
        other = User.objects.create_user("someone", "s@example.com", "TestPass123!")
        ActivityLog.objects.create(actor=other, actor_username="someone", actor_role="Fish Vendor", action="created", target_id=2, target_name="y")
        response = self.client.get("/api/activity-logs/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([row["actor_username"] for row in response.data], ["me_vendor"])

    def test_login_ignores_spaces_around_username(self):
        response = APIClient().post("/api/auth/login/", {"username": "  me_vendor ", "password": "TestPass123!"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)

    def test_login_records_last_login(self):
        self.assertIsNone(self.user.last_login)
        response = APIClient().post("/api/auth/login/", {"username": "me_vendor", "password": "TestPass123!"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertIsNotNone(self.user.last_login)

    def test_public_summary_needs_no_login(self):
        response = APIClient().get("/api/public/summary/")
        self.assertEqual(response.status_code, 200)
        self.assertIn("species_count", response.data)
        self.assertEqual(response.data["featured_prices"], [])
        self.assertEqual(response.data["today_prices"], [])

    def test_public_summary_lists_latest_price_per_fish(self):
        from datetime import timedelta
        city = Municipality.objects.create(name="Lapu-Lapu City", province="Cebu")
        fish = FishSpecies.objects.create(name="Tamban")
        today = timezone.localdate()
        PriceRecord.objects.create(fish_species=fish, municipality=city, price_per_kg=Decimal("90"), recorded_date=today - timedelta(days=1), status="published")
        PriceRecord.objects.create(fish_species=fish, municipality=city, price_per_kg=Decimal("95"), recorded_date=today, status="published")
        rows = APIClient().get("/api/public/summary/").data["today_prices"]
        self.assertEqual([(r["fish_name"], str(r["price_per_kg"])) for r in rows], [("Tamban", "95.00")])

    def test_public_summary_featured_prices_rank_by_weekly_change(self):
        from datetime import timedelta
        city = Municipality.objects.create(name="Cebu City", province="Cebu")
        today = timezone.localdate()
        # (fish, price a week ago, price now, days ago for the new price)
        rows = [("Alumahan", "100", "101", 0), ("Bangus", "100", "130", 2), ("Tamban", "100", "90", 1),
                ("Yellow Fin", "100", "105", 0), ("Galunggong", "100", "100", 3)]
        for name, before, now, days in rows:
            fish = FishSpecies.objects.create(name=name)
            PriceRecord.objects.create(fish_species=fish, municipality=city, price_per_kg=Decimal(before), recorded_date=today - timedelta(days=days + 8), status="published")
            PriceRecord.objects.create(fish_species=fish, municipality=city, price_per_kg=Decimal(now), recorded_date=today - timedelta(days=days), status="published")
        FishSpecies.objects.create(name="Danggit")
        PriceRecord.objects.create(fish_species=FishSpecies.objects.get(name="Danggit"), municipality=city, price_per_kg=Decimal("300"), recorded_date=today, status="published")
        featured = APIClient().get("/api/public/summary/").data["featured_prices"]
        self.assertEqual(
            [(r["fish_name"], r["weekly_change_percent"]) for r in featured],
            [("Bangus", 30.0), ("Tamban", -10.0), ("Yellow Fin", 5.0), ("Alumahan", 1.0)],
        )


class FisherfolkListTests(TestCase):
    """LGU Officers see only vendors from their own municipality."""

    def setUp(self):
        self.cebu = Municipality.objects.create(name="Cebu City", province="Cebu")
        mandaue = Municipality.objects.create(name="Mandaue City", province="Cebu")
        vendor_role = Role.objects.create(name="Fish Vendor")
        lgu_role = Role.objects.create(name="LGU Officer")
        for username, muni in (("cebu_vendor", self.cebu), ("mandaue_vendor", mandaue)):
            user = User.objects.create_user(username, f"{username}@example.com", "TestPass123!")
            UserProfile.objects.create(user=user, role=vendor_role, municipality=muni, account_status="approved", is_active=True)
        officer = User.objects.create_user("officer", "officer@example.com", "TestPass123!")
        UserProfile.objects.create(user=officer, role=lgu_role, municipality=self.cebu, account_status="approved", is_active=True)
        self.lgu_client = APIClient()
        self.lgu_client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.create(user=officer).key}")
        self.vendor_client = APIClient()
        self.vendor_client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.create(user=User.objects.get(username='cebu_vendor')).key}")

    def test_lgu_sees_own_municipality_vendors(self):
        response = self.lgu_client.get("/api/auth/fisherfolk/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([row["username"] for row in response.data], ["cebu_vendor"])

    def test_vendor_cannot_list_fisherfolk(self):
        self.assertEqual(self.vendor_client.get("/api/auth/fisherfolk/").status_code, 403)


# ============================================================
# PREDICTIVE ANALYTICS (SARIMAX)
# ============================================================
import datetime
import random
from decimal import Decimal
from unittest import mock

from django.utils import timezone

from .forecasting import NotEnoughData, generate_forecast
from .models import ExternalFactor, ForecastRun, Prediction


class ForecastingTests(TestCase):
    """SARIMAX forecasts, the trend fallback and the forecast API."""

    @classmethod
    def setUpTestData(cls):
        cls.municipality = Municipality.objects.create(name="Cebu City", province="Cebu")
        cls.species = FishSpecies.objects.create(name="Galunggong")
        cls.short_species = FishSpecies.objects.create(name="Bangus")
        cls.tiny_species = FishSpecies.objects.create(name="Tilapia")
        roles = {name: Role.objects.create(name=name) for name in ("Fish Vendor", "LGU Officer")}
        cls.vendor = User.objects.create_user("fc_vendor", "fcv@example.com", "TestPass123!")
        UserProfile.objects.create(user=cls.vendor, role=roles["Fish Vendor"], municipality=cls.municipality, account_status="approved", is_active=True)
        cls.officer = User.objects.create_user("fc_officer", "fco@example.com", "TestPass123!")
        UserProfile.objects.create(user=cls.officer, role=roles["LGU Officer"], municipality=cls.municipality, account_status="approved", is_active=True)

        # 70 days of prices with a weekly pattern; storms add ₱12.
        rng = random.Random(3)
        today = timezone.localdate()
        weekly = [0, -2, -3, -1, 1, 4, 5]
        for back in range(70, 0, -1):
            day = today - datetime.timedelta(days=back)
            stormy = rng.random() < 0.12
            ExternalFactor.objects.create(
                date=day, fuel_price=Decimal("62.00") + Decimal(back % 5) / 10,
                weather="stormy" if stormy else "sunny", is_holiday=False,
            )
            price = 180 + weekly[day.weekday()] + (12 if stormy else 0) + rng.gauss(0, 1)
            PriceRecord.objects.create(
                fish_species=cls.species, municipality=cls.municipality,
                price_per_kg=Decimal(f"{price:.2f}"), recorded_date=day, status="published",
            )
        # 14 days only: too short for SARIMAX.
        for back in range(14, 0, -1):
            PriceRecord.objects.create(
                fish_species=cls.short_species, municipality=cls.municipality,
                price_per_kg=Decimal(200 + back), recorded_date=today - datetime.timedelta(days=back), status="published",
            )
        # 3 days only: too short for any forecast.
        for back in range(3, 0, -1):
            PriceRecord.objects.create(
                fish_species=cls.tiny_species, municipality=cls.municipality,
                price_per_kg=Decimal(100), recorded_date=today - datetime.timedelta(days=back), status="published",
            )

    def client_for(self, user):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.get_or_create(user=user)[0].key}")
        return client

    def test_sarimax_forecast_with_external_factors(self):
        result = generate_forecast(self.species.pk, self.municipality.pk, horizon=7)
        self.assertEqual(result["model_type"], "sarimax")
        self.assertTrue(result["model_used"].startswith("SARIMAX("))
        self.assertIn("stormy", result["exogenous"])
        # The model should find that storms raise the price by roughly ₱12.
        self.assertAlmostEqual(result["coefficients"]["stormy"], 12, delta=4)
        self.assertEqual(len(result["forecast"]), 7)
        for point in result["forecast"]:
            self.assertLessEqual(point["lower"], point["price"])
            self.assertLessEqual(point["price"], point["upper"])
        self.assertLess(result["mape"], 10)
        self.assertIsNotNone(result["rmse"])

    def test_short_history_falls_back_to_trend(self):
        result = generate_forecast(self.short_species.pk, None, horizon=5)
        self.assertEqual(result["model_type"], "trend")
        self.assertEqual(len(result["forecast"]), 5)
        self.assertTrue(any("Not enough historical data" in w for w in result["warnings"]))

    def test_too_little_data_raises(self):
        with self.assertRaises(NotEnoughData):
            generate_forecast(self.tiny_species.pk, None, horizon=7)

    def test_model_failure_falls_back_to_trend(self):
        with mock.patch("api.forecasting.select_order", side_effect=ValueError("boom")):
            result = generate_forecast(self.species.pk, None, horizon=7)
        self.assertEqual(result["model_type"], "trend")
        self.assertIn("Forecast unavailable. Showing trend only.", result["warnings"])

    def test_forecast_api_saves_and_reuses_run(self):
        client = self.client_for(self.vendor)
        url = f"/api/forecasts/?species={self.short_species.pk}&horizon=5"
        first = client.get(url)
        self.assertEqual(first.status_code, 200)
        self.assertFalse(first.data["cached"])
        self.assertEqual(len(first.data["forecast"]), 5)
        self.assertTrue(first.data["history"])
        self.assertEqual(Prediction.objects.filter(run_id=first.data["id"]).count(), 5)

        second = client.get(url)
        self.assertTrue(second.data["cached"])
        self.assertEqual(second.data["id"], first.data["id"])

        # New published price → the saved forecast is out of date.
        PriceRecord.objects.create(
            fish_species=self.short_species, municipality=self.municipality,
            price_per_kg=Decimal(210), recorded_date=timezone.localdate(), status="published",
        )
        third = client.get(url)
        self.assertFalse(third.data["cached"])
        self.assertEqual(ForecastRun.objects.filter(fish_species=self.short_species).count(), 2)

    def test_forecast_api_validates_input(self):
        client = self.client_for(self.vendor)
        self.assertEqual(client.get("/api/forecasts/?species=999").status_code, 400)
        self.assertEqual(client.get(f"/api/forecasts/?species={self.species.pk}&horizon=90").status_code, 400)
        response = client.get(f"/api/forecasts/?species={self.tiny_species.pk}")
        self.assertTrue(response.data["not_enough_data"])

    def test_only_lgu_and_admin_can_change_external_factors(self):
        payload = {"date": "2030-01-01", "fuel_price": "63.50", "weather": "rainy", "is_holiday": True}
        self.assertEqual(self.client_for(self.vendor).post("/api/external-factors/", payload, format="json").status_code, 403)
        self.assertEqual(self.client_for(self.vendor).get("/api/external-factors/").status_code, 200)
        response = self.client_for(self.officer).post("/api/external-factors/", payload, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["weather_display"], "Rainy")
        self.assertTrue(ActivityLog.objects.filter(target_type="ExternalFactor", action="created").exists())

    def test_external_factor_date_is_unique(self):
        client = self.client_for(self.officer)
        day = ExternalFactor.objects.first().date.isoformat()
        response = client.post("/api/external-factors/", {"date": day, "weather": "sunny"}, format="json")
        self.assertEqual(response.status_code, 400)


# ============================================================
# USER MANAGEMENT (UC-7) AND LOGIN MESSAGES (UC-1)
# ============================================================

class AccountManagementTests(TestCase):
    """Creating, editing, deactivating and deleting accounts; reviews; passwords."""

    def setUp(self):
        self.roles = {name: Role.objects.create(name=name) for name in ("Administrator", "LGU Officer", "Fish Vendor")}
        self.cebu = Municipality.objects.create(name="Cebu City", province="Cebu")
        self.mandaue = Municipality.objects.create(name="Mandaue City", province="Cebu")
        self.admin = self.make_user("um_admin", "Administrator", self.cebu)
        self.officer = self.make_user("um_officer", "LGU Officer", self.cebu)
        self.vendor = self.make_user("um_vendor", "Fish Vendor", self.cebu)

    def make_user(self, username, role, municipality, status="approved"):
        active = status == "approved"
        user = User.objects.create_user(username, f"{username}@example.com", "TestPass123!", first_name=username, is_active=status != "rejected")
        UserProfile.objects.create(user=user, role=self.roles[role], municipality=municipality, account_status=status, is_active=active)
        return user

    def client_for(self, user):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.get_or_create(user=user)[0].key}")
        return client

    def login(self, username, password="TestPass123!"):
        return APIClient().post("/api/auth/login/", {"username": username, "password": password}, format="json")

    # ---- creating and editing ----

    def test_admin_creates_active_lgu_account(self):
        response = self.client_for(self.admin).post("/api/auth/users/", {
            "username": "new_officer", "email": "new@lgu.gov.ph", "first_name": "New", "last_name": "Officer",
            "password": "Str0ng-Pass-2026", "role": "LGU Officer", "municipality": self.cebu.pk,
        }, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["account_status"], "approved")
        self.assertEqual(self.login("new_officer", "Str0ng-Pass-2026").status_code, 200)
        self.assertTrue(ActivityLog.objects.filter(action="created", target_name="new_officer").exists())

    def test_create_validates_fields(self):
        response = self.client_for(self.admin).post("/api/auth/users/", {
            "username": "um_vendor", "email": "UM_ADMIN@example.com", "first_name": "",
            "password": "123", "role": "Boss", "municipality": "",
        }, format="json")
        self.assertEqual(response.status_code, 400)
        for field in ("username", "email", "first_name", "password", "role"):
            self.assertIn(field, response.data)

    def test_vendor_or_lgu_needs_municipality(self):
        response = self.client_for(self.admin).post("/api/auth/users/", {
            "username": "no_muni", "email": "nm@example.com", "first_name": "No", "password": "Str0ng-Pass-2026",
            "role": "Fish Vendor", "municipality": None,
        }, format="json")
        self.assertIn("municipality", response.data)

    def test_non_admin_cannot_manage_users(self):
        client = self.client_for(self.officer)
        self.assertEqual(client.get("/api/auth/users/").status_code, 403)
        self.assertEqual(client.patch(f"/api/auth/users/{self.vendor.pk}/", {"first_name": "X"}, format="json").status_code, 403)

    def test_edit_and_change_role_ends_sessions(self):
        Token.objects.create(user=self.vendor)
        response = self.client_for(self.admin).patch(f"/api/auth/users/{self.vendor.pk}/", {
            "first_name": "Renamed", "role": "LGU Officer", "municipality": self.mandaue.pk,
            "role_change_reason": "Transferred to the Mandaue price office",
        }, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["role"], "LGU Officer")
        self.assertEqual(response.data["municipality"], "Mandaue City")
        self.assertFalse(Token.objects.filter(user=self.vendor).exists())
        self.assertTrue(ActivityLog.objects.filter(action="role changed", target_name="um_vendor").exists())

    def test_admin_cannot_change_own_role(self):
        response = self.client_for(self.admin).patch(f"/api/auth/users/{self.admin.pk}/", {"role": "Fish Vendor"}, format="json")
        self.assertEqual(response.status_code, 400)

    # ---- deactivate, delete ----

    def test_deactivate_blocks_login_and_reactivate_restores_it(self):
        client = self.client_for(self.admin)
        response = client.post(f"/api/auth/users/{self.vendor.pk}/status/", {"active": False}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertFalse(response.data["is_active"])
        login = self.login("um_vendor")
        self.assertEqual(login.status_code, 403)
        self.assertEqual(login.data["message"], "Account disabled. Contact administrator.")
        client.post(f"/api/auth/users/{self.vendor.pk}/status/", {"active": True}, format="json")
        self.assertEqual(self.login("um_vendor").status_code, 200)

    def test_cannot_deactivate_self_or_last_admin(self):
        client = self.client_for(self.admin)
        self.assertEqual(client.post(f"/api/auth/users/{self.admin.pk}/status/", {"active": False}, format="json").status_code, 400)
        self.assertEqual(client.delete(f"/api/auth/users/{self.admin.pk}/").status_code, 400)

    def test_delete_account_without_records(self):
        response = self.client_for(self.admin).delete(f"/api/auth/users/{self.vendor.pk}/")
        self.assertEqual(response.status_code, 200)
        self.assertFalse(User.objects.filter(pk=self.vendor.pk).exists())
        self.assertTrue(ActivityLog.objects.filter(action="deleted", target_name="um_vendor").exists())

    def test_delete_account_keeps_its_suggestions(self):
        from .models import FishSpecies, VendorPriceSuggestion
        species = FishSpecies.objects.create(name="Galunggong")
        VendorPriceSuggestion.objects.create(vendor=self.vendor, fish_species=species, municipality=self.cebu,
                                             suggested_price=180, reason_category="fuel_price")
        response = self.client_for(self.admin).delete(f"/api/auth/users/{self.vendor.pk}/")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertIn("1 suggested price", response.data["message"])
        self.assertFalse(User.objects.filter(pk=self.vendor.pk).exists())
        suggestion = VendorPriceSuggestion.objects.get()
        self.assertIsNone(suggestion.vendor)
        rows = self.client_for(self.admin).get("/api/vendor-suggestions/").data
        rows = rows.get("results", rows) if isinstance(rows, dict) else rows
        self.assertEqual(rows[0]["submitted_by"], "Deleted vendor")
        log = ActivityLog.objects.get(action="deleted", target_name="um_vendor")
        self.assertEqual(log.details["suggestions_kept"], 1)

    # ---- passwords ----

    def test_admin_reset_gives_working_temporary_password(self):
        Token.objects.create(user=self.vendor)
        response = self.client_for(self.admin).post(f"/api/auth/users/{self.vendor.pk}/reset-password/")
        self.assertEqual(response.status_code, 200)
        temporary = response.data["temporary_password"]
        self.assertFalse(Token.objects.filter(user=self.vendor).exists())
        self.assertEqual(self.login("um_vendor", temporary).status_code, 200)
        self.assertEqual(self.login("um_vendor").status_code, 401)

    def test_change_own_password(self):
        client = self.client_for(self.vendor)
        wrong = client.post("/api/auth/change-password/", {"current_password": "nope", "new_password": "An0ther-Pass-2026"}, format="json")
        self.assertIn("current_password", wrong.data)
        weak = client.post("/api/auth/change-password/", {"current_password": "TestPass123!", "new_password": "123"}, format="json")
        self.assertIn("new_password", weak.data)
        response = client.post("/api/auth/change-password/", {"current_password": "TestPass123!", "new_password": "An0ther-Pass-2026"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["token"])
        self.assertEqual(self.login("um_vendor", "An0ther-Pass-2026").status_code, 200)

    def test_temporary_password_is_readable_and_must_be_changed(self):
        temporary = self.client_for(self.admin).post(f"/api/auth/users/{self.vendor.pk}/reset-password/").data["temporary_password"]
        self.assertRegex(temporary, r"^[A-Z][a-z]+-[A-Z][a-z]+-\d{4}$")
        login = self.login("um_vendor", temporary)
        self.assertTrue(login.data["must_change_password"])
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {login.data['token']}")
        changed = client.post("/api/auth/change-password/", {"current_password": temporary, "new_password": "My-Own-Pass-2026"}, format="json")
        self.assertEqual(changed.status_code, 200)
        self.assertFalse(self.login("um_vendor", "My-Own-Pass-2026").data["must_change_password"])

    def test_admin_emails_a_reset_link(self):
        from django.core import mail
        response = self.client_for(self.admin).post(f"/api/auth/users/{self.vendor.pk}/send-reset-link/")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("reset_uid=", mail.outbox[0].body)
        self.assertEqual(mail.outbox[0].to, ["um_vendor@example.com"])
        log = ActivityLog.objects.filter(action="password reset", target_name="um_vendor").latest("created_at")
        self.assertEqual(log.details["method"], "email link")
        # Only Administrators can do this.
        self.assertEqual(self.client_for(self.officer).post(f"/api/auth/users/{self.vendor.pk}/send-reset-link/").status_code, 403)

    def test_role_change_needs_a_reason_and_tells_the_user(self):
        from django.core import mail
        url = f"/api/auth/users/{self.vendor.pk}/"
        refused = self.client_for(self.admin).patch(url, {"role": "LGU Officer"}, format="json")
        self.assertEqual(refused.status_code, 400)
        self.assertIn("role_change_reason", refused.data)
        self.assertEqual(UserProfile.objects.get(user=self.vendor).role.name, "Fish Vendor")
        done = self.client_for(self.admin).patch(url, {"role": "LGU Officer", "role_change_reason": "Hired as price encoder, memo Nov 5"}, format="json")
        self.assertEqual(done.status_code, 200, done.data)
        log = ActivityLog.objects.filter(action="role changed", target_name="um_vendor").latest("created_at")
        self.assertEqual(log.details["reason"], "Hired as price encoder, memo Nov 5")
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("LGU Officer", mail.outbox[0].body)

    def test_admin_created_account_must_choose_own_password(self):
        self.client_for(self.admin).post("/api/auth/users/", {
            "username": "first_login", "email": "first@lgu.gov.ph", "first_name": "First", "last_name": "Login",
            "password": "Str0ng-Pass-2026", "role": "LGU Officer", "municipality": self.cebu.pk,
        }, format="json")
        self.assertTrue(self.login("first_login", "Str0ng-Pass-2026").data["must_change_password"])

    def test_pending_message_names_the_right_reviewer(self):
        self.make_user("wait_vendor", "Fish Vendor", self.cebu, status="pending")
        self.make_user("wait_officer", "LGU Officer", self.cebu, status="pending")
        self.assertIn("LGU Officer", self.login("wait_vendor").data["message"])
        self.assertIn("Administrator", self.login("wait_officer").data["message"])

    # ---- reviewing registrations ----

    def test_lgu_officer_reviews_vendors_in_own_municipality_only(self):
        local = self.make_user("local_vendor", "Fish Vendor", self.cebu, status="pending")
        other = self.make_user("other_vendor", "Fish Vendor", self.mandaue, status="pending")
        pending_lgu = self.make_user("pending_lgu", "LGU Officer", self.cebu, status="pending")
        client = self.client_for(self.officer)

        listed = [row["username"] for row in client.get("/api/auth/users/pending/").data["results"]]
        self.assertEqual(listed, ["local_vendor"])

        self.assertEqual(client.post(f"/api/auth/users/{local.pk}/approve/", {"verification_confirmed": True}, format="json").status_code, 200)
        self.assertEqual(client.post(f"/api/auth/users/{other.pk}/approve/", {"verification_confirmed": True}, format="json").status_code, 403)
        self.assertEqual(client.post(f"/api/auth/users/{pending_lgu.pk}/approve/", {"verification_confirmed": True}, format="json").status_code, 403)

    def test_approval_requires_municipality(self):
        no_muni = self.make_user("no_muni_vendor", "Fish Vendor", None, status="pending")
        response = self.client_for(self.admin).post(f"/api/auth/users/{no_muni.pk}/approve/", {"verification_confirmed": True}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("municipality", response.data["message"])

    # ---- login messages ----

    def test_login_messages_for_pending_and_rejected(self):
        self.make_user("waiting", "Fish Vendor", self.cebu, status="pending")
        self.make_user("refused", "Fish Vendor", self.cebu, status="rejected")
        pending = self.login("waiting")
        self.assertEqual(pending.status_code, 403)
        self.assertIn("pending approval", pending.data["message"])
        rejected = self.login("refused")
        self.assertEqual(rejected.status_code, 403)
        self.assertIn("rejected", rejected.data["message"])
        # A wrong password never reveals the account's status.
        self.assertEqual(self.login("refused", "wrong-password").data["message"], "Invalid username or password.")


# ============================================================
# LOGIN SECURITY (UC-1 3d, Tables 24 and 41)
# ============================================================
from datetime import timedelta as _timedelta

from django.core.cache import cache
from django.test import override_settings

from .models import LoginLockout, TokenActivity


@override_settings(LOGIN_MAX_ATTEMPTS=5, LOGIN_LOCKOUT_MINUTES=15, SESSION_IDLE_MINUTES=30)
class LoginSecurityTests(TestCase):

    def setUp(self):
        cache.clear()  # reset rate-limit counters between tests
        role = Role.objects.create(name="Fish Vendor")
        self.user = User.objects.create_user("sec_vendor", "sec@example.com", "TestPass123!")
        UserProfile.objects.create(user=self.user, role=role, account_status="approved", is_active=True)

    def login(self, password="TestPass123!", username="sec_vendor"):
        return APIClient().post("/api/auth/login/", {"username": username, "password": password}, format="json")

    def test_lockout_after_five_wrong_passwords(self):
        for _ in range(4):
            self.assertEqual(self.login("wrong").status_code, 401)
        locked = self.login("wrong")
        self.assertEqual(locked.status_code, 429)
        self.assertIn("locked", locked.data["message"])
        # Even the right password is refused while locked.
        self.assertEqual(self.login().status_code, 429)
        self.assertTrue(ActivityLog.objects.filter(action="locked", target_name="sec_vendor").exists())
        self.assertEqual(ActivityLog.objects.filter(action="login failed", target_name="sec_vendor").count(), 5)

    def test_lock_expires_after_fifteen_minutes(self):
        for _ in range(5):
            self.login("wrong")
        LoginLockout.objects.filter(username="sec_vendor").update(
            locked_until=timezone.now() - _timedelta(seconds=1)
        )
        self.assertEqual(self.login().status_code, 200)
        self.assertFalse(LoginLockout.objects.filter(username="sec_vendor").exists())

    def test_successful_login_resets_counter_and_is_logged(self):
        for _ in range(3):
            self.login("wrong")
        response = self.login()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["session_idle_minutes"], 30)
        self.assertFalse(LoginLockout.objects.filter(username="sec_vendor").exists())
        self.assertTrue(ActivityLog.objects.filter(action="logged in", target_name="sec_vendor").exists())

    def test_username_case_shares_one_counter(self):
        for name in ("SEC_VENDOR", "Sec_Vendor", "sec_vendor", "SEC_vendor", "sec_VENDOR"):
            self.login("wrong", username=name)
        self.assertEqual(self.login().status_code, 429)

    def test_idle_session_expires(self):
        token = self.login().data["token"]
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {token}")
        self.assertEqual(client.get("/api/auth/me/").status_code, 200)
        TokenActivity.objects.filter(token_id=token).update(last_seen=timezone.now() - _timedelta(minutes=31))
        expired = client.get("/api/auth/me/")
        self.assertEqual(expired.status_code, 401)
        self.assertIn("inactivity", expired.data["detail"])
        self.assertFalse(Token.objects.filter(key=token).exists())

    def test_activity_keeps_session_alive(self):
        token = self.login().data["token"]
        TokenActivity.objects.filter(token_id=token).update(last_seen=timezone.now() - _timedelta(minutes=29))
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {token}")
        self.assertEqual(client.get("/api/auth/me/").status_code, 200)
        activity = TokenActivity.objects.get(token_id=token)
        self.assertLess(timezone.now() - activity.last_seen, _timedelta(minutes=1))

    def test_logout_deletes_token(self):
        token = self.login().data["token"]
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {token}")
        self.assertEqual(client.post("/api/auth/logout/").status_code, 200)
        self.assertFalse(Token.objects.filter(key=token).exists())
        self.assertEqual(client.get("/api/auth/me/").status_code, 401)
        self.assertTrue(ActivityLog.objects.filter(action="logged out", target_name="sec_vendor").exists())

    def test_rate_limit(self):
        from rest_framework.throttling import AnonRateThrottle
        with mock.patch.object(AnonRateThrottle, "THROTTLE_RATES", {"anon": "3/minute"}):
            client = APIClient()
            codes = [client.get("/api/health/").status_code for _ in range(4)]
        self.assertEqual(codes, [200, 200, 200, 429])


# ============================================================
# PRICE CORRECTIONS AND SYSTEM CONFIGURATION
# ============================================================
from .models import PriceCorrection, SystemSetting


class PriceCorrectionAndSettingsTests(TestCase):

    def setUp(self):
        cache.clear()
        roles = {name: Role.objects.create(name=name) for name in ("Administrator", "LGU Officer", "Fish Vendor")}
        self.cebu = Municipality.objects.create(name="Cebu City", province="Cebu")
        self.species = FishSpecies.objects.create(name="Galunggong")
        self.users = {}
        for username, role in (("pc_admin", "Administrator"), ("pc_lgu", "LGU Officer"), ("pc_vendor", "Fish Vendor")):
            user = User.objects.create_user(username, f"{username}@example.com", "TestPass123!")
            UserProfile.objects.create(user=user, role=roles[role], municipality=self.cebu, account_status="approved", is_active=True)
            self.users[role] = user
        self.published = PriceRecord.objects.create(
            fish_species=self.species, municipality=self.cebu, price_per_kg=Decimal("180.00"),
            recorded_date=timezone.localdate(), status="published",
        )

    def client_for(self, role):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.get_or_create(user=self.users[role])[0].key}")
        return client

    def test_correct_published_price_keeps_original(self):
        response = self.client_for("LGU Officer").post(
            f"/api/prices/{self.published.pk}/correct/", {"price_per_kg": "175.50", "reason_category": "encoding_error", "reason": "Typed one digit wrong; the DVMF sheet shows the correct price."}, format="json"
        )
        self.assertEqual(response.status_code, 200, response.data)
        record = response.data["record"]
        self.assertEqual(record["price_per_kg"], "175.50")
        self.assertTrue(record["is_correction"])
        self.assertEqual(record["corrections"][0]["previous_price"], "180.00")
        self.assertEqual(record["corrections"][0]["reason"], "Typed one digit wrong; the DVMF sheet shows the correct price.")
        self.assertTrue(ActivityLog.objects.filter(action="corrected", target_type="PriceRecord").exists())

    def test_correct_wrong_fish_keeps_original(self):
        bangus = FishSpecies.objects.create(name="Bangus")
        response = self.client_for("LGU Officer").post(
            f"/api/prices/{self.published.pk}/correct/",
            {"fish_species": bangus.pk, "price_per_kg": "190", "reason_category": "wrong_fish", "reason": "Encoded under the wrong fish; the DVMF list says Bangus."}, format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        record = response.data["record"]
        self.assertEqual(record["fish_name"], "Bangus")
        self.assertEqual(record["price_per_kg"], "190.00")
        correction = record["corrections"][0]
        self.assertEqual((correction["previous_fish"], correction["new_fish"]), ("Galunggong", "Bangus"))
        self.assertEqual(correction["previous_price"], "180.00")
        log = ActivityLog.objects.filter(action="corrected").latest("created_at")
        self.assertEqual(log.details["changes"]["fish_species"], {"from": "Galunggong", "to": "Bangus"})

        # Fish only, price unchanged, works too; nothing changed is refused.
        tamban = FishSpecies.objects.create(name="Tamban")
        only_fish = self.client_for("Administrator").post(
            f"/api/prices/{self.published.pk}/correct/", {"fish_species": tamban.pk, "reason_category": "wrong_fish", "reason": "The price was recorded under the wrong fish on the DVMF list."}, format="json")
        self.assertEqual(only_fish.status_code, 200, only_fish.data)
        self.assertEqual(only_fish.data["record"]["price_per_kg"], "190.00")
        same = self.client_for("Administrator").post(
            f"/api/prices/{self.published.pk}/correct/", {"fish_species": tamban.pk, "reason_category": "wrong_fish", "reason": "The price was recorded under the wrong fish on the DVMF list."}, format="json")
        self.assertEqual(same.status_code, 400)

    def test_correction_cannot_create_a_duplicate(self):
        bangus = FishSpecies.objects.create(name="Bangus")
        PriceRecord.objects.create(fish_species=bangus, municipality=self.cebu, price_per_kg=Decimal("200"),
                                   recorded_date=self.published.recorded_date, status="published")
        response = self.client_for("LGU Officer").post(
            f"/api/prices/{self.published.pk}/correct/", {"fish_species": bangus.pk, "reason_category": "wrong_fish", "reason": "The price was recorded under the wrong fish on the DVMF list."}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("already has a price", response.data["fish_species"])

    def test_remove_price_published_today_by_mistake(self):
        url = f"/api/prices/{self.published.pk}/withdraw/"
        self.assertEqual(self.client_for("Fish Vendor").post(url, {"reason": "Encoded by mistake"}, format="json").status_code, 403)
        self.assertIn("reason", self.client_for("LGU Officer").post(url, {"reason": ""}, format="json").data)
        response = self.client_for("LGU Officer").post(url, {"reason": "Encoded by mistake, no catch today"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.published.refresh_from_db()
        self.assertEqual(self.published.status, "withdrawn")
        self.assertEqual(self.published.rejection_reason, "Encoded by mistake, no catch today")
        log = ActivityLog.objects.filter(action="withdrawn").latest("created_at")
        self.assertEqual(log.details["price_per_kg"], "180.00")
        # Vendors no longer see it among published prices.
        published = self.client_for("Fish Vendor").get("/api/prices/published/").data
        rows = published["results"] if isinstance(published, dict) else published
        self.assertNotIn(self.published.pk, [r["id"] for r in rows])
        # The right price can be entered again for that day.
        again = self.client_for("LGU Officer").post("/api/prices/", {
            "fish_species": self.species.pk, "municipality": self.cebu.pk, "price_per_kg": "175",
            "recorded_date": str(self.published.recorded_date),
        }, format="json")
        self.assertEqual(again.status_code, 201, again.data)
        twice = self.client_for("LGU Officer").post("/api/prices/", {
            "fish_species": self.species.pk, "municipality": self.cebu.pk, "price_per_kg": "176",
            "recorded_date": str(self.published.recorded_date),
        }, format="json")
        self.assertEqual(twice.status_code, 400)  # a real duplicate is still refused

    def test_older_published_price_cannot_be_withdrawn(self):
        import datetime as _dt
        PriceRecord.objects.filter(pk=self.published.pk).update(created_at=timezone.now() - _dt.timedelta(days=2))
        response = self.client_for("Administrator").post(
            f"/api/prices/{self.published.pk}/withdraw/", {"reason": "Old mistake"}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("encoded today", response.data["message"])

    def test_correction_requires_reason_and_lgu_or_admin(self):
        self.assertIn("reason_category", self.client_for("Administrator").post(
            f"/api/prices/{self.published.pk}/correct/", {"price_per_kg": "170"}, format="json").data)
        # A category with a short reason is not enough.
        self.assertIn("reason", self.client_for("Administrator").post(
            f"/api/prices/{self.published.pk}/correct/", {"price_per_kg": "170", "reason_category": "encoding_error", "reason": "typo"}, format="json").data)
        self.assertEqual(self.client_for("Fish Vendor").post(
            f"/api/prices/{self.published.pk}/correct/", {"price_per_kg": "170", "reason": "x"}, format="json").status_code, 403)
        self.assertFalse(PriceCorrection.objects.exists())

    def test_published_price_cannot_be_edited_or_deleted(self):
        client = self.client_for("Administrator")
        self.assertEqual(client.patch(f"/api/prices/{self.published.pk}/", {"price_per_kg": "170"}, format="json").status_code, 403)
        self.assertEqual(client.delete(f"/api/prices/{self.published.pk}/").status_code, 403)
        self.assertTrue(PriceRecord.objects.filter(pk=self.published.pk).exists())

    def test_prices_outside_range_are_rejected(self):
        client = self.client_for("LGU Officer")
        response = client.post("/api/prices/", {
            "fish_species": self.species.pk, "municipality": self.cebu.pk, "price_per_kg": "1500",
            "recorded_date": "2030-01-01",
        }, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("between", str(response.data["price_per_kg"]))
        too_low = client.post(f"/api/prices/{self.published.pk}/correct/", {"price_per_kg": "10", "reason_category": "encoding_error", "reason": "Typed one digit wrong; the DVMF sheet shows the correct price."}, format="json")
        self.assertEqual(too_low.status_code, 400)

    def test_admin_sets_markup_limits(self):
        admin = self.client_for("Administrator")
        vendor_view = self.client_for("Fish Vendor").get("/api/system-settings/").data
        self.assertEqual(vendor_view["fair_markup_percent"], "20.00")
        self.assertEqual(vendor_view["high_markup_percent"], "30.00")
        self.assertEqual(vendor_view["markup_basis"], "")
        self.assertEqual(self.client_for("Fish Vendor").patch("/api/system-settings/", {"fair_markup_percent": "50"}, format="json").status_code, 403)
        # The too-high limit must stay above the fair markup.
        bad = admin.patch("/api/system-settings/", {"fair_markup_percent": "35"}, format="json")
        self.assertEqual(bad.status_code, 400)
        self.assertIn("high_markup_percent", bad.data)
        self.assertEqual(admin.patch("/api/system-settings/", {"fair_markup_percent": "0"}, format="json").status_code, 400)
        ok = admin.patch("/api/system-settings/", {
            "fair_markup_percent": "18", "high_markup_percent": "28",
            "markup_basis": "  Survey of 25 vendors,\n Carbon Market  ",
        }, format="json")
        self.assertEqual(ok.status_code, 200)
        saved = SystemSetting.load()
        self.assertEqual((saved.fair_markup_percent, saved.high_markup_percent), (Decimal("18"), Decimal("28")))
        self.assertEqual(saved.markup_basis, "Survey of 25 vendors, Carbon Market")

    def test_admin_changes_price_range(self):
        admin = self.client_for("Administrator")
        self.assertEqual(self.client_for("Fish Vendor").get("/api/system-settings/").data["min_price_per_kg"], "50.00")
        self.assertEqual(self.client_for("LGU Officer").patch("/api/system-settings/", {"max_price_per_kg": "2000"}, format="json").status_code, 403)
        bad = admin.patch("/api/system-settings/", {"min_price_per_kg": "500", "max_price_per_kg": "100"}, format="json")
        self.assertEqual(bad.status_code, 400)
        ok = admin.patch("/api/system-settings/", {"max_price_per_kg": "2000"}, format="json")
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(SystemSetting.load().max_price_per_kg, Decimal("2000"))
        self.assertTrue(ActivityLog.objects.filter(target_type="SystemSetting").exists())
        # A ₱1,500 price is now allowed.
        response = self.client_for("LGU Officer").post("/api/prices/", {
            "fish_species": self.species.pk, "municipality": self.cebu.pk, "price_per_kg": "1500",
            "recorded_date": "2030-01-01",
        }, format="json")
        self.assertEqual(response.status_code, 201, response.data)


# ============================================================
# FAIR PRICE CALCULATOR HISTORY AND REPORT LOG
# ============================================================
from .models import ReportLog, WeightEntry


class CalculatorAndReportTests(TestCase):

    def setUp(self):
        cache.clear()
        roles = {name: Role.objects.create(name=name) for name in ("Administrator", "LGU Officer", "Fish Vendor")}
        self.cebu = Municipality.objects.create(name="Cebu City", province="Cebu")
        self.species = FishSpecies.objects.create(name="Galunggong")
        self.other_species = FishSpecies.objects.create(name="Bangus")
        self.users = {}
        for username, role in (("cr_admin", "Administrator"), ("cr_lgu", "LGU Officer"), ("cr_vendor", "Fish Vendor"), ("cr_vendor2", "Fish Vendor")):
            user = User.objects.create_user(username, f"{username}@example.com", "TestPass123!")
            UserProfile.objects.create(user=user, role=roles["Fish Vendor" if username == "cr_vendor2" else role], municipality=self.cebu, account_status="approved", is_active=True)
            self.users[username] = user
        PriceRecord.objects.create(fish_species=self.species, municipality=self.cebu, price_per_kg=Decimal("180.00"),
                                   recorded_date=timezone.localdate() - _timedelta(days=1), status="published")
        PriceRecord.objects.create(fish_species=self.species, municipality=self.cebu, price_per_kg=Decimal("190.00"),
                                   recorded_date=timezone.localdate(), status="pending")

    def client_for(self, username):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.get_or_create(user=self.users[username])[0].key}")
        return client

    def test_save_calculation_uses_latest_published_price(self):
        response = self.client_for("cr_vendor").post("/api/weight-entries/", {
            "fish_species": self.species.pk, "municipality": self.cebu.pk, "weight_kg": "2.5",
        }, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        # The pending ₱190 price is ignored; 2.5 × ₱180 = ₱450.
        self.assertEqual(response.data["price_per_kg"], "180.00")
        self.assertEqual(response.data["computed_price"], "450.00")

    def test_calculation_messages_from_uc3(self):
        client = self.client_for("cr_vendor")
        zero = client.post("/api/weight-entries/", {"fish_species": self.species.pk, "municipality": self.cebu.pk, "weight_kg": "0"}, format="json")
        self.assertEqual(zero.data["weight_kg"], "Weight must be greater than zero.")
        no_price = client.post("/api/weight-entries/", {"fish_species": self.other_species.pk, "municipality": self.cebu.pk, "weight_kg": "1"}, format="json")
        self.assertIn("No current price found", no_price.data["message"])

    def test_history_is_private_and_deletable(self):
        mine = self.client_for("cr_vendor").post("/api/weight-entries/", {
            "fish_species": self.species.pk, "municipality": self.cebu.pk, "weight_kg": "1",
        }, format="json").data
        self.assertEqual(self.client_for("cr_vendor2").get("/api/weight-entries/").data, [])
        self.assertEqual(self.client_for("cr_vendor2").delete(f"/api/weight-entries/{mine['id']}/").status_code, 404)
        self.assertEqual(self.client_for("cr_vendor").delete(f"/api/weight-entries/{mine['id']}/").status_code, 200)
        self.assertFalse(WeightEntry.objects.exists())

    def test_report_log(self):
        payload = {"report_type": "Price History Report", "format": "pdf", "row_count": 12, "parameters": {"species": "Galunggong"}}
        self.assertEqual(self.client_for("cr_vendor").post("/api/reports/", payload, format="json").status_code, 403)
        created = self.client_for("cr_lgu").post("/api/reports/", payload, format="json")
        self.assertEqual(created.status_code, 201, created.data)
        self.assertEqual(created.data["format"], "PDF")
        self.assertEqual(created.data["generated_by_role"], "LGU Officer")
        self.client_for("cr_admin").post("/api/reports/", {**payload, "format": "CSV"}, format="json")
        self.assertEqual(len(self.client_for("cr_lgu").get("/api/reports/").data), 1)
        self.assertEqual(len(self.client_for("cr_admin").get("/api/reports/").data), 2)
        bad = self.client_for("cr_lgu").post("/api/reports/", {**payload, "format": "DOCX"}, format="json")
        self.assertEqual(bad.status_code, 400)


def _png_upload(name="photo.png"):
    from io import BytesIO
    from PIL import Image
    from django.core.files.uploadedfile import SimpleUploadedFile
    buffer = BytesIO()
    Image.new("RGB", (8, 8), (14, 124, 134)).save(buffer, format="PNG")
    return SimpleUploadedFile(name, buffer.getvalue(), content_type="image/png")


class RegistrationPhotoAndSpeciesTests(TestCase):
    """Profile photo, registration reason, fish sold, and species photos."""

    def setUp(self):
        import tempfile
        from django.test import override_settings
        media = override_settings(MEDIA_ROOT=tempfile.mkdtemp())
        media.enable()
        self.addCleanup(media.disable)
        cache.clear()
        self.roles = {name: Role.objects.create(name=name) for name in ("Administrator", "LGU Officer", "Fish Vendor")}
        self.cebu = Municipality.objects.create(name="Cebu City", province="Cebu")
        self.bangus = FishSpecies.objects.create(name="Bangus")
        self.tilapia = FishSpecies.objects.create(name="Tilapia")
        self.users = {}
        for username, role in (("rp_admin", "Administrator"), ("rp_lgu", "LGU Officer")):
            user = User.objects.create_user(username, f"{username}@example.com", "TestPass123!")
            UserProfile.objects.create(user=user, role=self.roles[role], municipality=self.cebu, account_status="approved", is_active=True)
            self.users[username] = user

    def client_for(self, user):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.get_or_create(user=user)[0].key}")
        return client

    def vendor_payload(self, **overrides):
        payload = {
            "username": "new_vendor", "email": "new_vendor@example.com", "password": "TestPass123!",
            "first_name": "Maria", "last_name": "Santos", "role": self.roles["Fish Vendor"].id,
            "municipality": self.cebu.id, "market_name": "Carbon Market", "stall_number": "A-15",
            "registration_reason": "I sell bangus daily and want to follow the official prices.",
            "species_sold": [self.bangus.id, self.tilapia.id],
            "profile_photo": _png_upload("face.png"), "stall_photo": _png_upload("stall.png"),
        }
        payload.update(overrides)
        return {key: value for key, value in payload.items() if value is not None}

    def test_options_list_active_species(self):
        response = APIClient().get("/api/auth/registration-options/")
        self.assertEqual([s["name"] for s in response.data["fish_species"]], ["Bangus", "Tilapia"])

    def test_vendor_registration_saves_photo_reason_and_species(self):
        response = APIClient().post("/api/auth/register/", self.vendor_payload(), format="multipart")
        self.assertEqual(response.status_code, 201, response.data)
        vendor = User.objects.get(username="new_vendor")
        self.assertTrue(vendor.aquatimbang_profile.profile_photo)

        pending = self.client_for(self.users["rp_admin"]).get("/api/auth/users/pending/").data["results"][0]
        verification = pending["verification"]
        self.assertTrue(verification["documents"]["profile_photo"])
        self.assertIn("bangus daily", verification["registration_reason"])
        self.assertEqual([s["name"] for s in verification["species_sold"]], ["Bangus", "Tilapia"])

        photo = self.client_for(self.users["rp_lgu"]).get(f"/api/auth/users/{vendor.id}/verification/profile-photo/")
        self.assertEqual(photo.status_code, 200)

    def test_vendor_registration_requires_species_stall_photo_and_reason(self):
        for missing, field in (("species_sold", "species_sold"), ("stall_photo", "stall_photo"), ("profile_photo", "profile_photo")):
            response = APIClient().post("/api/auth/register/", self.vendor_payload(**{missing: None}), format="multipart")
            self.assertEqual(response.status_code, 400, missing)
            self.assertIn(field, response.data)
        short = APIClient().post("/api/auth/register/", self.vendor_payload(registration_reason="Hi"), format="multipart")
        self.assertIn("registration_reason", short.data)

    def test_vendor_updates_fish_sold_and_reads_own_photo(self):
        APIClient().post("/api/auth/register/", self.vendor_payload(), format="multipart")
        vendor = User.objects.get(username="new_vendor")
        UserProfile.objects.filter(user=vendor).update(account_status="approved", is_active=True)
        client = self.client_for(vendor)
        response = client.patch("/api/auth/me/", {"species_sold": [self.tilapia.id]}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual([s["name"] for s in response.data["verification"]["species_sold"]], ["Tilapia"])
        self.assertTrue(response.data["has_photo"])
        self.assertEqual(client.patch("/api/auth/me/", {"species_sold": []}, format="json").status_code, 400)
        self.assertEqual(client.get("/api/auth/me/photo/").status_code, 200)
        # LGU Officers do not sell fish.
        lgu = self.client_for(self.users["rp_lgu"]).patch("/api/auth/me/", {"species_sold": [self.bangus.id]}, format="json")
        self.assertEqual(lgu.status_code, 400)

    def test_species_photo_upload_and_view(self):
        lgu = self.client_for(self.users["rp_lgu"])
        response = lgu.patch(f"/api/fish-species/{self.bangus.id}/", {"photo": _png_upload("bangus.png")}, format="multipart")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(response.data["has_photo"])
        self.assertEqual(lgu.get(f"/api/fish-species/{self.bangus.id}/photo/").status_code, 200)
        self.assertEqual(lgu.get(f"/api/fish-species/{self.tilapia.id}/photo/").status_code, 404)
        # Fish photos are public so the registration page can show them.
        self.assertEqual(APIClient().get(f"/api/fish-species/{self.bangus.id}/photo/").status_code, 200)
        stale = APIClient()
        stale.credentials(HTTP_AUTHORIZATION="Token expired-or-invalid")
        self.assertEqual(stale.get(f"/api/fish-species/{self.bangus.id}/photo/").status_code, 200)


class SuggestionEditAnnouncementMarketTests(TestCase):
    """Editing/withdrawing suggestions, announcements, and the market list."""

    def setUp(self):
        cache.clear()
        roles = {name: Role.objects.create(name=name) for name in ("Administrator", "LGU Officer", "Fish Vendor")}
        self.cebu = Municipality.objects.create(name="Cebu City", province="Cebu")
        self.fish = FishSpecies.objects.create(name="Bangus")
        self.users = {}
        for username, role in (("se_admin", "Administrator"), ("se_lgu", "LGU Officer"), ("se_vendor", "Fish Vendor"), ("se_vendor2", "Fish Vendor")):
            user = User.objects.create_user(username, f"{username}@example.com", "TestPass123!")
            UserProfile.objects.create(user=user, role=roles[role], municipality=self.cebu, account_status="approved", is_active=True)
            self.users[username] = user

    def client_for(self, username):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.get_or_create(user=self.users[username])[0].key}")
        return client

    def test_vendor_edits_and_withdraws_own_pending_suggestion(self):
        vendor = self.client_for("se_vendor")
        created = vendor.post("/api/vendor-suggestions/", {"fish_species": self.fish.id, "municipality": self.cebu.id, "suggested_price": "180.00", "comment": "Low catch", "reason_category": "low_catch"}, format="json")
        self.assertEqual(created.status_code, 201, created.data)
        url = f"/api/vendor-suggestions/{created.data['id']}/"

        edited = vendor.patch(url, {"suggested_price": "175.50", "comment": "Many boats today"}, format="json")
        self.assertEqual(edited.status_code, 200, edited.data)
        self.assertEqual(edited.data["suggested_price"], "175.50")
        self.assertEqual(vendor.patch(url, {"suggested_price": "0"}, format="json").status_code, 400)
        # Another vendor cannot see it; the LGU Officer cannot edit it.
        self.assertEqual(self.client_for("se_vendor2").patch(url, {"comment": "x"}, format="json").status_code, 404)
        self.assertEqual(self.client_for("se_lgu").patch(url, {"comment": "x"}, format="json").status_code, 403)

        withdrawn = vendor.post(f"{url}withdraw/")
        self.assertEqual(withdrawn.data["status"], "withdrawn")
        # Withdrawn suggestions can no longer be changed or reviewed.
        self.assertEqual(vendor.patch(url, {"comment": "again"}, format="json").status_code, 403)
        review = self.client_for("se_lgu").post(f"{url}review/", {"status": "reviewed"}, format="json")
        self.assertEqual(review.status_code, 400)
        self.assertTrue(ActivityLog.objects.filter(action="withdrawn", target_type="VendorPriceSuggestion").exists())

    def test_announcements_by_audience(self):
        admin = self.client_for("se_admin")
        for title, audience in (("Market closed Monday", "all"), ("Vendor meeting", "vendors"), ("Encoding deadline", "lgu")):
            self.assertEqual(admin.post("/api/announcements/", {"title": title, "message": "Details here.", "audience": audience}, format="json").status_code, 201)
        hidden = admin.post("/api/announcements/", {"title": "Draft", "message": "Not yet.", "is_active": False}, format="json")

        titles = lambda name: sorted(a["title"] for a in self.client_for(name).get("/api/announcements/").data)
        self.assertEqual(titles("se_vendor"), ["Market closed Monday", "Vendor meeting"])
        self.assertEqual(titles("se_lgu"), ["Encoding deadline", "Market closed Monday"])
        self.assertEqual(len(titles("se_admin")), 4)
        self.assertEqual(self.client_for("se_vendor").post("/api/announcements/", {"title": "x", "message": "y"}, format="json").status_code, 403)
        self.assertEqual(admin.patch(f"/api/announcements/{hidden.data['id']}/", {"is_active": True}, format="json").status_code, 200)
        self.assertEqual(len(titles("se_vendor")), 3)

    def test_market_list(self):
        from .models import FishVendorVerification
        FishVendorVerification.objects.create(profile=self.users["se_vendor"].aquatimbang_profile, market_name="Carbon  Market", stall_number="A1")
        admin = self.client_for("se_admin")
        created = admin.post("/api/markets/", {"name": "Carbon Market", "municipality": self.cebu.id}, format="json")
        self.assertEqual(created.status_code, 201, created.data)
        self.assertEqual(created.data["vendor_count"], 1)
        duplicate = admin.post("/api/markets/", {"name": "carbon market", "municipality": self.cebu.id}, format="json")
        self.assertEqual(duplicate.status_code, 400)
        admin.post("/api/markets/", {"name": "Pasil Market", "municipality": self.cebu.id, "is_active": False}, format="json")
        self.assertEqual([m["name"] for m in self.client_for("se_vendor").get("/api/markets/").data], ["Carbon Market"])
        self.assertEqual(self.client_for("se_lgu").post("/api/markets/", {"name": "X", "municipality": self.cebu.id}, format="json").status_code, 403)
        options = APIClient().get("/api/auth/registration-options/").data
        self.assertEqual([m["name"] for m in options["markets"]], ["Carbon Market"])


class PasswordResetEmailTests(TestCase):
    """Forgot password by email (UC-1 3e) and the lockout email (UC-1 3d)."""

    def setUp(self):
        cache.clear()
        role = Role.objects.create(name="Fish Vendor")
        city = Municipality.objects.create(name="Cebu City", province="Cebu")
        self.user = User.objects.create_user("pr_vendor", "pr_vendor@example.com", "OldPass123!")
        UserProfile.objects.create(user=self.user, role=role, municipality=city, account_status="approved", is_active=True)
        pending = User.objects.create_user("pr_pending", "pending@example.com", "OldPass123!")
        UserProfile.objects.create(user=pending, role=role, municipality=city)

    def reset_params(self):
        from django.core import mail
        from urllib.parse import parse_qs, urlparse
        link = next(line for line in mail.outbox[-1].body.splitlines() if "reset_uid=" in line)
        query = parse_qs(urlparse(link.strip()).query)
        return query["reset_uid"][0], query["reset_token"][0]

    def test_reset_flow(self):
        from django.core import mail
        client = APIClient()
        response = client.post("/api/auth/password-reset/", {"email": "PR_VENDOR@example.com"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("expires in 1 hour", mail.outbox[0].body)
        uid, token = self.reset_params()

        weak = client.post("/api/auth/password-reset/confirm/", {"uid": uid, "token": token, "new_password": "123"}, format="json")
        self.assertEqual(weak.status_code, 400)
        done = client.post("/api/auth/password-reset/confirm/", {"uid": uid, "token": token, "new_password": "NewPass456!"}, format="json")
        self.assertEqual(done.status_code, 200, done.data)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("NewPass456!"))
        # The link works only once.
        again = client.post("/api/auth/password-reset/confirm/", {"uid": uid, "token": token, "new_password": "Other789!"}, format="json")
        self.assertEqual(again.status_code, 400)
        self.assertTrue(ActivityLog.objects.filter(action="password reset", actor=self.user).exists())

    def test_unknown_or_unapproved_email_gets_same_answer_and_no_mail(self):
        from django.core import mail
        client = APIClient()
        unknown = client.post("/api/auth/password-reset/", {"email": "nobody@example.com"}, format="json")
        pending = client.post("/api/auth/password-reset/", {"email": "pending@example.com"}, format="json")
        self.assertEqual(unknown.data, pending.data)
        self.assertEqual(len(mail.outbox), 0)

    def test_expired_link_is_refused(self):
        from datetime import timedelta as td
        from unittest import mock
        from django.contrib.auth.tokens import default_token_generator
        client = APIClient()
        client.post("/api/auth/password-reset/", {"email": "pr_vendor@example.com"}, format="json")
        uid, token = self.reset_params()
        later = default_token_generator._now() + td(hours=1, minutes=1)
        with mock.patch.object(default_token_generator, "_now", return_value=later):
            response = client.post("/api/auth/password-reset/confirm/", {"uid": uid, "token": token, "new_password": "NewPass456!"}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_lockout_sends_email(self):
        from django.core import mail
        from django.test.utils import override_settings
        client = APIClient()
        with self.captureOnCommitCallbacks(execute=True):
            for _ in range(5):
                client.post("/api/auth/login/", {"username": "pr_vendor", "password": "wrong"}, format="json")
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("locked", mail.outbox[0].subject)
        self.assertEqual(mail.outbox[0].to, ["pr_vendor@example.com"])


class SetupCommandTests(TestCase):
    def test_setup_creates_roles_and_admin_once(self):
        from io import StringIO
        from django.core.management import call_command
        call_command("setup_aquatimbang", admin_username="boss", admin_email="boss@example.com", admin_password="StrongPass123!", stdout=StringIO())
        call_command("setup_aquatimbang", admin_username="boss", admin_password="StrongPass123!", stdout=StringIO())
        self.assertEqual(Role.objects.count(), 3)
        profile = UserProfile.objects.get(user__username="boss")
        self.assertEqual(profile.role.name, "Administrator")
        self.assertTrue(profile.is_active)
        login = APIClient().post("/api/auth/login/", {"username": "boss", "password": "StrongPass123!"}, format="json")
        self.assertEqual(login.status_code, 200, login.data)


class PriceImportTests(TestCase):
    """Importing historical prices and loading only recent published prices."""

    def setUp(self):
        cache.clear()
        roles = {name: Role.objects.create(name=name) for name in ("Administrator", "LGU Officer", "Fish Vendor")}
        self.cebu = Municipality.objects.create(name="Cebu City", province="Cebu")
        self.bangus = FishSpecies.objects.create(name="Bangus")
        self.users = {}
        for username, role in (("im_lgu", "LGU Officer"), ("im_vendor", "Fish Vendor")):
            user = User.objects.create_user(username, f"{username}@example.com", "TestPass123!")
            UserProfile.objects.create(user=user, role=roles[role], municipality=self.cebu, account_status="approved", is_active=True)
            self.users[username] = user

    def client_for(self, username):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.get_or_create(user=self.users[username])[0].key}")
        return client

    def rows(self):
        return [
            {"row": 2, "date": "2022-01-03", "fish": "bangus", "municipality": "CEBU CITY", "price": "150.00"},
            {"row": 3, "date": "2022-01-04", "fish": "Bangus", "municipality": "Cebu City", "price": "₱152.5"},
            {"row": 4, "date": "2022-01-04", "fish": "Bangus", "municipality": "Cebu City", "price": "153"},
            {"row": 5, "date": "2022-13-01", "fish": "Bangus", "municipality": "Cebu City", "price": "150"},
            {"row": 6, "date": "2022-01-05", "fish": "Tuna", "municipality": "Cebu City", "price": "150"},
            {"row": 7, "date": "2022-01-06", "fish": "Bangus", "municipality": "Cebu City", "price": "5"},
            {"row": 8, "date": "2099-01-01", "fish": "Bangus", "municipality": "Cebu City", "price": "150"},
        ]

    def test_check_then_import(self):
        lgu = self.client_for("im_lgu")
        check = lgu.post("/api/prices/import/", {"rows": self.rows(), "source": "DVFM", "dry_run": True}, format="json")
        self.assertEqual(check.status_code, 200, check.data)
        # "Tuna" is not in the fish list yet: it is added, not refused.
        self.assertEqual(check.data["ready"], 3)
        self.assertEqual(check.data["imported"], 0)
        self.assertEqual(check.data["new_fish"], ["Tuna"])
        self.assertEqual(sorted(e["row"] for e in check.data["errors"]), [4, 5, 7, 8])
        self.assertEqual(PriceRecord.objects.count(), 0)
        self.assertFalse(FishSpecies.objects.filter(name="Tuna").exists())  # a check adds nothing

        done = lgu.post("/api/prices/import/", {"rows": self.rows(), "source": "DVFM"}, format="json")
        self.assertEqual(done.data["imported"], 3)
        self.assertTrue(FishSpecies.objects.filter(name="Tuna").exists())
        record = PriceRecord.objects.get(recorded_date="2022-01-04")
        self.assertEqual(record.status, "published")
        self.assertEqual(str(record.price_per_kg), "152.50")
        self.assertEqual(record.source, "DVFM")
        self.assertTrue(ActivityLog.objects.filter(action="imported").exists())

        again = lgu.post("/api/prices/import/", {"rows": self.rows(), "source": "DVFM"}, format="json")
        self.assertEqual(again.data["imported"], 0)
        self.assertEqual(again.data["already_recorded"], 3)

    def test_vendor_cannot_import(self):
        response = self.client_for("im_vendor").post("/api/prices/import/", {"rows": self.rows()}, format="json")
        self.assertEqual(response.status_code, 403)

    def test_since_limits_published_prices_only(self):
        from datetime import date
        PriceRecord.objects.create(fish_species=self.bangus, municipality=self.cebu, price_per_kg=Decimal("150"), recorded_date=date(2022, 1, 3), status="published")
        PriceRecord.objects.create(fish_species=self.bangus, municipality=self.cebu, price_per_kg=Decimal("170"), recorded_date=date(2022, 1, 4), status="pending")
        recent = PriceRecord.objects.create(fish_species=self.bangus, municipality=self.cebu, price_per_kg=Decimal("180"), recorded_date=timezone.localdate(), status="published")
        lgu = self.client_for("im_lgu")
        published = lgu.get("/api/prices/published/?since=2023-01-01").data
        ids = [r["id"] for r in (published if isinstance(published, list) else published["results"])]
        self.assertEqual(ids, [recent.id])
        listed = lgu.get("/api/prices/?since=2023-01-01").data
        statuses = sorted(r["status"] for r in (listed if isinstance(listed, list) else listed["results"]))
        self.assertEqual(statuses, ["pending", "published"])
        old = lgu.get("/api/prices/published/?since=2022-01-01&until=2022-12-31").data
        self.assertEqual(len(old if isinstance(old, list) else old["results"]), 1)
        self.assertEqual(lgu.get("/api/prices/?since=yesterday").status_code, 400)


    def good_rows(self, start_day=3):
        return [
            {"row": n, "date": f"2022-02-{start_day + n:02d}", "fish": "Bangus", "municipality": "Cebu City", "price": "160"}
            for n in range(1, 4)
        ]

    def test_import_in_chunks_is_one_batch_that_can_be_undone(self):
        from .models import PriceImportBatch
        lgu = self.client_for("im_lgu")
        rows = self.good_rows()
        for part in (rows[:2], rows[2:]):
            response = lgu.post("/api/prices/import/", {"rows": part, "source": "DVFM", "batch_id": "abc123", "file_name": "wrong.csv"}, format="json")
            self.assertEqual(response.status_code, 200, response.data)
        batch = PriceImportBatch.objects.get(batch_key="abc123")
        self.assertEqual(batch.record_count, 3)
        self.assertEqual(PriceRecord.objects.filter(import_batch=batch, status="published").count(), 3)
        listed = lgu.get("/api/prices/import-batches/").data
        self.assertEqual(listed[0]["file_name"], "wrong.csv")
        self.assertEqual(listed[0]["remaining"], 3)

        self.assertEqual(self.client_for("im_vendor").post(f"/api/prices/import-batches/{batch.pk}/undo/").status_code, 403)
        undo = lgu.post(f"/api/prices/import-batches/{batch.pk}/undo/")
        self.assertEqual(undo.status_code, 200, undo.data)
        self.assertEqual(undo.data["removed"], 3)
        self.assertFalse(PriceRecord.objects.filter(import_batch=batch).exists())
        self.assertTrue(ActivityLog.objects.filter(action="undid import").exists())
        self.assertEqual(lgu.post(f"/api/prices/import-batches/{batch.pk}/undo/").status_code, 400)

    def test_undo_one_fish_from_an_import(self):
        from .models import PriceImportBatch
        tilapia = FishSpecies.objects.create(name="Tilapia")
        lgu = self.client_for("im_lgu")
        rows = self.good_rows() + [
            {"row": 9, "date": "2022-02-08", "fish": "Tilapia", "municipality": "Cebu City", "price": "120"},
            {"row": 10, "date": "2022-02-09", "fish": "Tilapia", "municipality": "Cebu City", "price": "121"},
        ]
        lgu.post("/api/prices/import/", {"rows": rows, "source": "DVFM", "batch_id": "mix1"}, format="json")
        batch = PriceImportBatch.objects.get(batch_key="mix1")
        fish = lgu.get(f"/api/prices/import-batches/{batch.pk}/fish/").data["fish"]
        self.assertEqual({f["name"]: f["prices"] for f in fish}, {"Bangus": 3, "Tilapia": 2})

        done = lgu.post(f"/api/prices/import-batches/{batch.pk}/undo/", {"fish_species": tilapia.pk}, format="json")
        self.assertEqual(done.status_code, 200, done.data)
        self.assertEqual(done.data["removed"], 2)
        self.assertFalse(PriceRecord.objects.filter(import_batch=batch, fish_species=tilapia).exists())
        self.assertEqual(PriceRecord.objects.filter(import_batch=batch).count(), 3)
        batch.refresh_from_db()
        self.assertIsNone(batch.undone_at)  # the Bangus prices are still there
        again = lgu.post(f"/api/prices/import-batches/{batch.pk}/undo/", {"fish_species": tilapia.pk}, format="json")
        self.assertEqual(again.status_code, 400)

        # Removing the last fish marks the whole import as undone.
        lgu.post(f"/api/prices/import-batches/{batch.pk}/undo/", {"fish_species": self.bangus.pk}, format="json")
        batch.refresh_from_db()
        self.assertIsNotNone(batch.undone_at)

    def test_import_can_go_to_review_first(self):
        lgu = self.client_for("im_lgu")
        response = lgu.post("/api/prices/import/", {"rows": self.good_rows(10), "source": "Market survey", "send_to_review": True, "batch_id": "rev1"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        records = PriceRecord.objects.filter(import_batch__batch_key="rev1")
        self.assertEqual(records.count(), 3)
        self.assertTrue(all(r.status == "pending" and r.published_at is None for r in records))

class OwnProfilePhotoTests(TestCase):
    def setUp(self):
        import tempfile
        media = override_settings(MEDIA_ROOT=tempfile.mkdtemp())
        media.enable()
        self.addCleanup(media.disable)
        role = Role.objects.create(name="Administrator")
        self.user = User.objects.create_user("pp_admin", "pp@example.com", "TestPass123!")
        UserProfile.objects.create(user=self.user, role=role, account_status="approved", is_active=True)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.create(user=self.user).key}")

    def test_upload_view_and_remove_own_photo(self):
        self.assertEqual(self.client.get("/api/auth/me/photo/").status_code, 404)
        uploaded = self.client.post("/api/auth/me/photo/", {"photo": _png_upload("me.png")}, format="multipart")
        self.assertEqual(uploaded.status_code, 200, uploaded.data)
        self.assertTrue(uploaded.data["has_photo"])
        self.assertTrue(uploaded.data["photo_version"])
        self.assertEqual(self.client.get("/api/auth/me/photo/").status_code, 200)
        from django.core.files.uploadedfile import SimpleUploadedFile
        bad = self.client.post("/api/auth/me/photo/", {"photo": SimpleUploadedFile("x.png", b"not an image", content_type="image/png")}, format="multipart")
        self.assertEqual(bad.status_code, 400)
        removed = self.client.delete("/api/auth/me/photo/")
        self.assertFalse(removed.data["has_photo"])
        self.assertEqual(self.client.get("/api/auth/me/photo/").status_code, 404)


class LoadFishSpeciesCommandTests(TestCase):
    def test_adds_missing_species_and_keeps_existing_ones(self):
        from io import StringIO
        from django.core.management import call_command
        FishSpecies.objects.create(name="bangus", scientific_name="", description="Our own note")
        FishSpecies.objects.create(name="Tilapia", scientific_name="Custom name", description="Mine")
        call_command("load_fish_species", stdout=StringIO())
        call_command("load_fish_species", stdout=StringIO())  # running twice adds nothing more
        self.assertEqual(FishSpecies.objects.filter(name__iexact="bangus").count(), 1)
        bangus = FishSpecies.objects.get(name__iexact="bangus")
        self.assertEqual(bangus.scientific_name, "Chanos chanos")
        self.assertEqual(bangus.description, "Our own note")
        self.assertEqual(FishSpecies.objects.get(name="Tilapia").scientific_name, "Custom name")
        self.assertTrue(FishSpecies.objects.filter(name="Galunggong", scientific_name="Decapterus macrosoma").exists())
        self.assertEqual(FishSpecies.objects.count(), 23)


class LoadFishPhotosTests(TestCase):
    def setUp(self):
        import tempfile
        media = override_settings(MEDIA_ROOT=tempfile.mkdtemp())
        media.enable()
        self.addCleanup(media.disable)

    def test_photos_are_attached_once(self):
        from io import StringIO
        from django.core.management import call_command
        call_command("load_fish_species", stdout=StringIO())
        bangus = FishSpecies.objects.get(name="Bangus")
        self.assertTrue(bangus.photo)
        first = bangus.photo.name
        call_command("load_fish_species", stdout=StringIO())
        bangus.refresh_from_db()
        self.assertEqual(bangus.photo.name, first)  # not replaced without --replace-photos
        self.assertTrue(FishSpecies.objects.get(name="Bisugo").photo)
        self.assertTrue(FishSpecies.objects.get(name="Alumahan").photo)
        self.assertTrue(FishSpecies.objects.get(name="Dalagang Bukid").photo)  # multi-word name
        self.assertTrue(FishSpecies.objects.get(name="Lapu-Lapu").photo)  # hyphenated name
        self.assertFalse(FishSpecies.objects.get(name="Galunggong").photo)


class PriceExplanationTests(TestCase):
    """Closed fishing seasons and the "Why is the price changing?" explanation."""

    @classmethod
    def setUpTestData(cls):
        from .models import ClosedFishingSeason
        cls.municipality = Municipality.objects.create(name="Cebu City", province="Cebu")
        cls.fish = FishSpecies.objects.create(name="Tamban")
        cls.other = FishSpecies.objects.create(name="Tilapia")
        roles = {name: Role.objects.get_or_create(name=name)[0] for name in ("Fish Vendor", "LGU Officer")}
        cls.vendor = User.objects.create_user("px_vendor", "pxv@example.com", "TestPass123!")
        UserProfile.objects.create(user=cls.vendor, role=roles["Fish Vendor"], municipality=cls.municipality, account_status="approved", is_active=True)
        cls.officer = User.objects.create_user("px_officer", "pxo@example.com", "TestPass123!")
        UserProfile.objects.create(user=cls.officer, role=roles["LGU Officer"], municipality=cls.municipality, account_status="approved", is_active=True)

        # Price jumps from ₱150 to ₱180 in the last week, after storms and a fuel increase.
        cls.today = datetime.date(2026, 11, 20)
        for back in range(20, -1, -1):
            day = cls.today - datetime.timedelta(days=back)
            PriceRecord.objects.create(
                fish_species=cls.fish, municipality=cls.municipality,
                price_per_kg=Decimal("180.00") if back <= 3 else Decimal("150.00"),
                recorded_date=day, status="published",
            )
            PriceRecord.objects.create(
                fish_species=cls.other, municipality=cls.municipality,
                price_per_kg=Decimal("120.00"), recorded_date=day, status="published",
            )
        ExternalFactor.objects.create(date=cls.today - datetime.timedelta(days=30), fuel_price=Decimal("60.00"), weather="sunny")
        ExternalFactor.objects.create(date=cls.today - datetime.timedelta(days=2), fuel_price=Decimal("65.00"), weather="stormy")
        ExternalFactor.objects.create(date=cls.today - datetime.timedelta(days=1), weather="stormy")
        cls.season = ClosedFishingSeason.objects.get(name="Visayan Sea closed season")  # added by the migration
        cls.season.species.add(cls.fish)

    def client_for(self, user):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.get_or_create(user=user)[0].key}")
        return client

    def test_season_dates_cross_the_new_year(self):
        # Visayan Sea: Nov 15 - Feb 15.
        self.assertTrue(self.season.covers(datetime.date(2026, 12, 25)))
        self.assertTrue(self.season.covers(datetime.date(2027, 2, 15)))
        self.assertTrue(self.season.covers(datetime.date(2026, 11, 15)))
        self.assertFalse(self.season.covers(datetime.date(2026, 11, 14)))
        self.assertFalse(self.season.covers(datetime.date(2027, 6, 1)))

    def test_rising_price_is_explained(self):
        from .explanations import explain_price
        result = explain_price(self.fish, self.municipality)
        self.assertEqual(result["direction"], "up")
        self.assertEqual(result["change_pct"], 20.0)
        kinds = {r["kind"]: r for r in result["reasons"]}
        self.assertTrue(kinds["season"]["matches"])
        self.assertIn("Visayan Sea", kinds["season"]["title"])
        self.assertIn("2 stormy days", kinds["weather"]["detail"])
        self.assertEqual(kinds["fuel"]["effect"], "up")
        self.assertIn("Likely reasons", result["summary"])

    def test_steady_price_and_fish_outside_the_season(self):
        from .explanations import explain_price
        result = explain_price(self.other, self.municipality)
        self.assertEqual(result["direction"], "steady")
        self.assertNotIn("season", {r["kind"] for r in result["reasons"]})
        self.assertFalse(any(r["matches"] for r in result["reasons"]))

    def test_not_enough_data(self):
        from .explanations import explain_price
        empty = FishSpecies.objects.create(name="Lapu-lapu")
        self.assertFalse(explain_price(empty, self.municipality)["enough_data"])

    def test_explanation_api(self):
        response = self.client_for(self.vendor).get(
            "/api/price-explanation/", {"species": self.fish.pk, "municipality": self.municipality.pk}
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["direction"], "up")
        bad = self.client_for(self.vendor).get("/api/price-explanation/", {"species": "x"})
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(APIClient().get("/api/price-explanation/", {"species": self.fish.pk}).status_code, 401)

    def test_only_lgu_and_admin_can_change_seasons(self):
        payload = {
            "name": "Test closed season", "area": "Camotes Sea", "start_month": 12, "start_day": 1,
            "end_month": 2, "end_day": 28, "species": [self.fish.pk],
        }
        vendor = self.client_for(self.vendor)
        self.assertEqual(vendor.get("/api/closed-seasons/").status_code, 200)
        self.assertEqual(vendor.post("/api/closed-seasons/", payload, format="json").status_code, 403)
        officer = self.client_for(self.officer)
        created = officer.post("/api/closed-seasons/", payload, format="json")
        self.assertEqual(created.status_code, 201)
        self.assertEqual(created.data["species_names"], ["Tamban"])
        bad = officer.post("/api/closed-seasons/", {**payload, "end_month": 2, "end_day": 31}, format="json")
        self.assertEqual(bad.status_code, 400)

    def test_fish_loader_links_seasons_but_does_not_restore_deleted_ones(self):
        from io import StringIO
        from django.core.management import call_command
        from .models import ClosedFishingSeason
        ClosedFishingSeason.objects.filter(name="Davao Gulf closed season").delete()
        import tempfile
        with self.settings(MEDIA_ROOT=tempfile.mkdtemp()):
            call_command("load_fish_species", stdout=StringIO())
        galunggong = FishSpecies.objects.get(name="Galunggong")
        palawan = ClosedFishingSeason.objects.get(name="Galunggong closed season")
        self.assertIn(galunggong, palawan.species.all())
        self.assertFalse(ClosedFishingSeason.objects.filter(name="Davao Gulf closed season").exists())


class LoadDemoDataTests(TestCase):
    """load_demo_data adds clearly labelled simulated data and removes only that."""

    def test_load_and_clear_keep_real_data(self):
        from io import StringIO
        from django.core.management import call_command
        cebu = Municipality.objects.create(name="Cebu City", province="Cebu")
        bangus = FishSpecies.objects.create(name="Bangus")
        FishSpecies.objects.create(name="Tamban")
        today = timezone.localdate()
        real_day = today - datetime.timedelta(days=5)
        real = PriceRecord.objects.create(
            fish_species=bangus, municipality=cebu, price_per_kg=Decimal("199.00"),
            recorded_date=real_day, status="published", source="LGU",
        )
        ExternalFactor.objects.create(date=real_day, weather="sunny", notes="Logged by LGU")

        call_command("load_demo_data", "--days", "90", stdout=StringIO())
        demo = PriceRecord.objects.filter(source="SIMULATED DEMO DATA")
        self.assertEqual(demo.count(), 90 * 2 - 1)  # the real Bangus day is skipped
        self.assertTrue(all(p.status == "published" and p.price_per_kg > 0 for p in demo))
        self.assertEqual(ExternalFactor.objects.filter(notes__startswith="[Demo]").count(), 89)
        real.refresh_from_db()
        self.assertEqual(real.price_per_kg, Decimal("199.00"))

        call_command("load_demo_data", "--clear", stdout=StringIO())
        self.assertFalse(PriceRecord.objects.filter(source="SIMULATED DEMO DATA").exists())
        self.assertFalse(ExternalFactor.objects.filter(notes__startswith="[Demo]").exists())
        self.assertTrue(PriceRecord.objects.filter(pk=real.pk).exists())
        self.assertTrue(ExternalFactor.objects.filter(notes="Logged by LGU").exists())

    def test_needs_an_existing_municipality(self):
        from io import StringIO
        from django.core.management import call_command
        from django.core.management.base import CommandError
        with self.assertRaises(CommandError):
            call_command("load_demo_data", "--municipality", "Atlantis", stdout=StringIO())


class FishScanPhotoTests(TestCase):
    """Fish scanner phase 1: collecting and reviewing labelled fish photos."""

    @classmethod
    def setUpTestData(cls):
        cls.municipality = Municipality.objects.create(name="Cebu City", province="Cebu")
        cls.galunggong = FishSpecies.objects.create(name="Galunggong")
        cls.bangus = FishSpecies.objects.create(name="Bangus")
        roles = {name: Role.objects.get_or_create(name=name)[0] for name in ("Fish Vendor", "LGU Officer")}

        def make(username, role):
            user = User.objects.create_user(username, f"{username}@example.com", "TestPass123!")
            UserProfile.objects.create(user=user, role=roles[role], municipality=cls.municipality, account_status="approved", is_active=True)
            return user

        cls.vendor = make("scan_vendor", "Fish Vendor")
        cls.other_vendor = make("scan_vendor2", "Fish Vendor")
        cls.officer = make("scan_officer", "LGU Officer")

    def setUp(self):
        import tempfile
        media = self.settings(MEDIA_ROOT=tempfile.mkdtemp())
        media.enable()
        self.addCleanup(media.disable)

    def client_for(self, user):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.get_or_create(user=user)[0].key}")
        return client

    def photo(self, size=(1600, 1200)):
        from io import BytesIO
        from PIL import Image
        from django.core.files.uploadedfile import SimpleUploadedFile
        buffer = BytesIO()
        exif = Image.Exif()
        exif[0x010F] = "PhoneMaker"  # any EXIF tag; real phones also add GPS here
        Image.new("RGB", size, (40, 90, 160)).save(buffer, "JPEG", exif=exif)
        return SimpleUploadedFile("fish.jpg", buffer.getvalue(), content_type="image/jpeg")

    def upload(self, user, fish=None):
        return self.client_for(user).post(
            "/api/fish-scans/", {"image": self.photo(), "fish_species": (fish or self.galunggong).pk}, format="multipart"
        )

    def test_upload_is_shrunk_and_has_no_exif(self):
        from PIL import Image
        from .models import FishScanPhoto
        response = self.upload(self.vendor)
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["status"], "pending")
        scan = FishScanPhoto.objects.get(pk=response.data["id"])
        self.assertEqual(scan.municipality, self.municipality)
        with Image.open(scan.image.path) as image:
            self.assertLessEqual(max(image.size), 640)
            self.assertEqual(len(image.getexif()), 0)

    def test_rejects_non_images(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        bad = SimpleUploadedFile("fish.jpg", b"not an image", content_type="image/jpeg")
        response = self.client_for(self.vendor).post(
            "/api/fish-scans/", {"image": bad, "fish_species": self.galunggong.pk}, format="multipart"
        )
        self.assertEqual(response.status_code, 400)

    def test_vendors_only_see_their_own_photos(self):
        mine = self.upload(self.vendor).data["id"]
        theirs = self.upload(self.other_vendor).data["id"]
        listed = self.client_for(self.vendor).get("/api/fish-scans/").data
        rows = listed["results"] if isinstance(listed, dict) else listed
        self.assertEqual([r["id"] for r in rows], [mine])
        self.assertEqual(self.client_for(self.vendor).get(f"/api/fish-scans/{theirs}/image/").status_code, 404)
        self.assertEqual(self.client_for(self.vendor).get(f"/api/fish-scans/{mine}/image/").status_code, 200)
        officer_rows = self.client_for(self.officer).get("/api/fish-scans/").data
        officer_rows = officer_rows["results"] if isinstance(officer_rows, dict) else officer_rows
        self.assertEqual(len(officer_rows), 2)

    def test_lgu_reviews_and_fixes_the_fish_name(self):
        scan_id = self.upload(self.vendor).data["id"]
        self.assertEqual(
            self.client_for(self.vendor).post(f"/api/fish-scans/{scan_id}/review/", {"status": "approved"}).status_code, 403
        )
        response = self.client_for(self.officer).post(
            f"/api/fish-scans/{scan_id}/review/", {"status": "approved", "fish_species": self.bangus.pk}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["fish_name"], "Bangus")
        self.assertEqual(response.data["status"], "approved")
        # Once reviewed, the vendor can no longer delete it; the LGU can.
        self.assertEqual(self.client_for(self.vendor).delete(f"/api/fish-scans/{scan_id}/").status_code, 403)
        self.assertEqual(self.client_for(self.officer).delete(f"/api/fish-scans/{scan_id}/").status_code, 204)

    def test_summary_and_export(self):
        import zipfile
        from io import BytesIO
        first = self.upload(self.vendor).data["id"]
        self.upload(self.vendor, self.bangus)
        self.client_for(self.officer).post(f"/api/fish-scans/{first}/review/", {"status": "approved"}, format="json")
        summary = self.client_for(self.vendor).get("/api/fish-scans/summary/").data
        counts = {row["name"]: (row["approved"], row["pending"]) for row in summary["species"]}
        self.assertEqual(counts["Galunggong"], (1, 0))
        self.assertEqual(counts["Bangus"], (0, 1))
        self.assertEqual(summary["my_photos"], 2)
        self.assertEqual(summary["target"], 30)

        self.assertEqual(self.client_for(self.vendor).get("/api/fish-scans/export/").status_code, 403)
        response = self.client_for(self.officer).get("/api/fish-scans/export/")
        self.assertEqual(response.status_code, 200)
        archive = zipfile.ZipFile(BytesIO(b"".join(response.streaming_content)))
        self.assertEqual(archive.namelist(), [f"Galunggong/photo_{first}.jpg"])

    def test_daily_limit(self):
        from unittest import mock
        with mock.patch("api.views.SCAN_DAILY_LIMIT", 2):
            self.assertEqual(self.upload(self.vendor).status_code, 201)
            self.assertEqual(self.upload(self.vendor).status_code, 201)
            self.assertEqual(self.upload(self.vendor).status_code, 429)


class PublicFishProfileTests(TestCase):
    """Fish profile shown when a price is clicked on the landing page."""

    def setUp(self):
        cache.clear()
        self.cebu = Municipality.objects.create(name="Cebu City", province="Cebu")
        self.mandaue = Municipality.objects.create(name="Mandaue City", province="Cebu")
        self.fish = FishSpecies.objects.create(name="Galunggong", scientific_name="Decapterus spp.", description="Round scad.")
        today = timezone.localdate()
        for back in range(0, 10):
            PriceRecord.objects.create(
                fish_species=self.fish, municipality=self.cebu, price_per_kg=Decimal(200 - back),
                recorded_date=today - datetime.timedelta(days=back), status="published",
            )
        PriceRecord.objects.create(fish_species=self.fish, municipality=self.mandaue, price_per_kg=Decimal("190"),
                                   recorded_date=today, status="published")
        # Not official: must never appear publicly.
        PriceRecord.objects.create(fish_species=self.fish, municipality=self.cebu, price_per_kg=Decimal("999"),
                                   recorded_date=today + datetime.timedelta(days=1), status="pending")

    def test_profile_shows_only_published_prices(self):
        response = APIClient().get(f"/api/public/fish/{self.fish.pk}/", {"municipality": self.cebu.pk})
        self.assertEqual(response.status_code, 200)
        data = response.data
        self.assertEqual(data["fish"]["scientific_name"], "Decapterus spp.")
        self.assertEqual(data["latest"]["price_per_kg"], 200.0)
        self.assertEqual(data["week_ago"]["price_per_kg"], 193.0)
        self.assertEqual(data["weekly_change_percent"], 3.6)
        self.assertEqual(len(data["history"]), 10)
        self.assertEqual(data["stats_30_days"]["high"], 200.0)
        self.assertNotIn(999.0, [h["price"] for h in data["history"]])
        self.assertEqual(data["also_priced_in"], ["Mandaue City"])

    def _vendor(self, username, first_name, stall, municipality, market="Carbon Market", fish=None, **profile):
        from .models import FishVendorVerification
        role, _ = Role.objects.get_or_create(name="Fish Vendor")
        user = User.objects.create_user(username, f"{username}@example.com", "TestPass123!", first_name=first_name, last_name="Dela Cruz")
        values = {"account_status": "approved", "is_active": True}
        values.update(profile)
        vendor = UserProfile.objects.create(user=user, role=role, municipality=municipality, contact_number="09171234567", **values)
        verification = FishVendorVerification.objects.create(profile=vendor, market_name=market, stall_number=stall, permit_number="P-1")
        verification.species_sold.add(fish or self.fish)
        return verification

    def test_sold_at_lists_first_name_and_stall_only(self):
        self._vendor("v10", "Juan Carlos", "10", self.cebu)
        self._vendor("v2", "Maria", "Stall 2", self.cebu)
        self._vendor("vm", "Pedro", "Stall 1", self.mandaue)                         # other municipality
        self._vendor("vp", "Nena", "Stall 3", self.cebu, account_status="pending")  # not approved
        self._vendor("vi", "Ana", "Stall 4", self.cebu, is_active=False)            # deactivated
        self._vendor("va", "Lito", "Stall 5", self.cebu, archived_at=timezone.now())
        other_fish = FishSpecies.objects.create(name="Bangus")
        self._vendor("vb", "Rosa", "Stall 6", self.cebu, fish=other_fish)            # sells another fish

        data = APIClient().get(f"/api/public/fish/{self.fish.pk}/", {"municipality": self.cebu.pk}).data
        self.assertEqual(data["sold_at"], [
            {"first_name": "Maria", "stall_number": "Stall 2", "market": "Carbon Market"},
            {"first_name": "Juan Carlos", "stall_number": "10", "market": "Carbon Market"},
        ])
        text = str(data["sold_at"])
        for private in ("Dela Cruz", "0917", "example.com", "P-1"):
            self.assertNotIn(private, text)

        board = APIClient().get("/api/public/summary/").data["today_prices"]
        counts = {(row["fish_id"], row["municipality_name"]): row["stall_count"] for row in board}
        self.assertEqual(counts[(self.fish.pk, "Cebu City")], 2)
        self.assertEqual(counts[(self.fish.pk, "Mandaue City")], 1)

    def test_sold_at_is_empty_without_vendors(self):
        data = APIClient().get(f"/api/public/fish/{self.fish.pk}/", {"municipality": self.cebu.pk}).data
        self.assertEqual(data["sold_at"], [])

    def test_unknown_or_unpriced_fish(self):
        self.assertEqual(APIClient().get("/api/public/fish/9999/").status_code, 404)
        lonely = FishSpecies.objects.create(name="Lapu-lapu")
        self.assertEqual(APIClient().get(f"/api/public/fish/{lonely.pk}/").status_code, 404)


class ProfileRegistrationDetailsTests(TestCase):
    """My Profile returns what was asked at registration."""

    def test_profile_includes_registration_answers(self):
        role = Role.objects.create(name="Fish Vendor")
        cebu = Municipality.objects.create(name="Cebu City", province="Cebu")
        user = User.objects.create_user("reg_vendor", "rv@example.com", "TestPass123!")
        UserProfile.objects.create(
            user=user, role=role, municipality=cebu, account_status="approved", is_active=True,
            date_of_birth=datetime.date(1985, 3, 2), sex="female", reviewed_at=timezone.now(),
            registration_reason="I sell bangus at Carbon Market.",
        )
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.create(user=user).key}")
        data = client.get("/api/auth/me/").data
        self.assertEqual(data["date_of_birth"], "1985-03-02")
        self.assertEqual(data["sex"], "female")
        self.assertTrue(data["reviewed_at"])
        self.assertEqual(data["registration_reason"], "I sell bangus at Carbon Market.")


class VendorArchivingTests(TestCase):
    """Vendor accounts unused for 5 years are archived automatically."""

    def setUp(self):
        cache.clear()
        self.roles = {name: Role.objects.get_or_create(name=name)[0] for name in ("Administrator", "Fish Vendor", "LGU Officer")}
        self.cebu = Municipality.objects.create(name="Cebu City", province="Cebu")
        now = timezone.now()

        def make(username, role, last_login=None, joined=None):
            user = User.objects.create_user(username, f"{username}@example.com", "TestPass123!")
            User.objects.filter(pk=user.pk).update(last_login=last_login, date_joined=joined or now)
            UserProfile.objects.create(user=user, role=self.roles[role], municipality=self.cebu, account_status="approved", is_active=True)
            return User.objects.get(pk=user.pk)

        self.old_vendor = make("old_vendor", "Fish Vendor", last_login=now - datetime.timedelta(days=365 * 5 + 10))
        self.never_vendor = make("never_vendor", "Fish Vendor", joined=now - datetime.timedelta(days=365 * 6))
        self.recent_vendor = make("recent_vendor", "Fish Vendor", last_login=now - datetime.timedelta(days=365 * 4))
        self.old_officer = make("old_officer", "LGU Officer", last_login=now - datetime.timedelta(days=365 * 7))
        self.admin = make("arch_admin", "Administrator", last_login=now)

    def test_unused_vendors_are_archived_not_deleted(self):
        from .archiving import archive_inactive_vendors
        self.assertEqual(archive_inactive_vendors(), 2)
        for user in (self.old_vendor, self.never_vendor):
            profile = UserProfile.objects.get(user=user)
            self.assertFalse(profile.is_active)
            self.assertIsNotNone(profile.archived_at)
        self.assertTrue(UserProfile.objects.get(user=self.recent_vendor).is_active)
        self.assertTrue(UserProfile.objects.get(user=self.old_officer).is_active)  # only vendors
        self.assertEqual(ActivityLog.objects.filter(action="archived", actor_username="System").count(), 2)

        login = APIClient().post("/api/auth/login/", {"username": "old_vendor", "password": "TestPass123!"}, format="json")
        self.assertEqual(login.status_code, 403)
        self.assertIn("archived", login.data["message"])

    def test_archiving_runs_by_itself_and_admin_can_reactivate(self):
        # The first login of the day runs the check, even another user's login.
        APIClient().post("/api/auth/login/", {"username": "recent_vendor", "password": "TestPass123!"}, format="json")
        self.assertIsNotNone(UserProfile.objects.get(user=self.old_vendor).archived_at)
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.create(user=self.admin).key}")
        row = client.post(f"/api/auth/users/{self.old_vendor.pk}/status/", {"active": True}, format="json")
        self.assertEqual(row.status_code, 200, row.data)
        self.assertIsNone(row.data["archived_at"])
        self.assertEqual(
            APIClient().post("/api/auth/login/", {"username": "old_vendor", "password": "TestPass123!"}, format="json").status_code, 200
        )


class PriceInsightsTests(TestCase):
    """Learned anomaly detection and association-rule market insights."""

    def setUp(self):
        cache.clear()
        roles = {name: Role.objects.get_or_create(name=name)[0] for name in ("LGU Officer", "Fish Vendor")}
        self.cebu = Municipality.objects.create(name="Cebu City", province="Cebu")
        self.fish = FishSpecies.objects.create(name="Galunggong")
        self.officer = User.objects.create_user("ins_lgu", "il@example.com", "TestPass123!")
        UserProfile.objects.create(user=self.officer, role=roles["LGU Officer"], municipality=self.cebu, account_status="approved", is_active=True)
        self.vendor = User.objects.create_user("ins_vendor", "iv@example.com", "TestPass123!")
        UserProfile.objects.create(user=self.vendor, role=roles["Fish Vendor"], municipality=self.cebu, account_status="approved", is_active=True)

        # 120 days around ₱180; storms add about ₱20; one wrong entry of ₱320 yesterday.
        self.today = timezone.localdate()
        for back in range(120, 1, -1):
            day = self.today - datetime.timedelta(days=back)
            stormy = back % 6 == 0
            ExternalFactor.objects.create(date=day, weather="stormy" if stormy else "sunny", fuel_price=Decimal("62"))
            price = Decimal("200") if stormy else Decimal(180 + (back % 3))
            PriceRecord.objects.create(fish_species=self.fish, municipality=self.cebu, price_per_kg=price,
                                       recorded_date=day, status="published")
        self.wrong = PriceRecord.objects.create(fish_species=self.fish, municipality=self.cebu, price_per_kg=Decimal("320"),
                                                recorded_date=self.today - datetime.timedelta(days=1), status="published")

    def client_for(self, user):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.get_or_create(user=user)[0].key}")
        return client

    def test_price_check_learns_the_normal_range(self):
        client = self.client_for(self.officer)
        normal = client.get("/api/insights/price-check/", {"species": self.fish.pk, "municipality": self.cebu.pk, "price": "181"}).data
        self.assertEqual(normal["level"], "normal")
        high = client.get("/api/insights/price-check/", {"species": self.fish.pk, "municipality": self.cebu.pk, "price": "300"}).data
        self.assertEqual(high["level"], "very_unusual")
        self.assertIn("higher than the usual", high["message"])
        self.assertEqual(self.client_for(self.vendor).get(
            "/api/insights/price-check/", {"species": self.fish.pk, "municipality": self.cebu.pk, "price": "300"}).status_code, 403)

    def test_outliers_find_the_wrong_entry(self):
        data = self.client_for(self.officer).get("/api/insights/outliers/", {"days": 30}).data
        ids = [row["id"] for row in data["outliers"]]
        self.assertEqual(ids[0], self.wrong.pk)

    def test_rules_find_storms_raise_prices(self):
        data = self.client_for(self.officer).get("/api/insights/rules/", {"species": self.fish.pk}).data
        self.assertGreater(data["transactions"], 50)
        storm = [r for r in data["rules"] if r["conditions"] == ["stormy"] and r["outcome"] == "above"]
        self.assertTrue(storm, data["rules"])
        self.assertGreater(storm[0]["confidence"], 0.8)
        self.assertGreater(storm[0]["lift"], 2)

    def test_settings_preview_then_apply(self):
        from .models import ActivityLog, InsightSetting
        client = self.client_for(self.officer)
        settings_data = client.get("/api/insights/settings/").data
        self.assertEqual(settings_data["values"]["unusual_percent"], 12.0)

        # Preview only: the ₱320 entry (about 77% above usual) would no longer be flagged.
        loose = {"unusual_percent": 90, "very_unusual_percent": 150}
        preview = client.post("/api/insights/settings/preview/", loose, format="json").data
        self.assertIn(self.wrong.pk, [r["id"] for r in preview["outliers"]["no_longer_flagged"]])
        self.assertEqual(InsightSetting.load().values()["unusual_percent"], 12.0)

        # Bad values and a missing reason are refused; vendors cannot change it.
        self.assertEqual(client.post("/api/insights/settings/preview/", {"unusual_percent": 30, "very_unusual_percent": 20}, format="json").status_code, 400)
        self.assertEqual(client.put("/api/insights/settings/", loose, format="json").status_code, 400)
        self.assertEqual(self.client_for(self.vendor).put("/api/insights/settings/", {**loose, "reason": "x"}, format="json").status_code, 403)

        # Apply: the price check now uses the new cut-off and the change is logged.
        applied = client.put("/api/insights/settings/", {**loose, "reason": "Prices swing a lot here"}, format="json")
        self.assertEqual(applied.status_code, 200)
        self.assertEqual(applied.data["values"]["unusual_percent"], 90.0)
        check = client.get("/api/insights/price-check/", {"species": self.fish.pk, "municipality": self.cebu.pk, "price": "300"}).data
        self.assertEqual(check["level"], "normal")
        log = ActivityLog.objects.get(target_type="InsightSetting")
        self.assertEqual(log.details["reason"], "Prices swing a lot here")


class CommunityAverageTests(TestCase):
    """Community Average: vendors' suggestions of the last 30 days, with the main reason."""

    def test_recent_suggestions_with_main_reason(self):
        from .models import VendorPriceSuggestion
        role = Role.objects.get_or_create(name="Fish Vendor")[0]
        place = Municipality.objects.create(name="Talisay", province="Cebu")
        fish = FishSpecies.objects.create(name="Tulingan")
        vendors = []
        for i in range(2):
            v = User.objects.create_user(f"ca_vendor{i}", f"ca{i}@example.com", "TestPass123!")
            UserProfile.objects.create(user=v, role=role, municipality=place, account_status="approved", is_active=True)
            vendors.append(v)

        def suggest(vendor, price, status="pending", days_ago=0, reason="fuel_price"):
            s = VendorPriceSuggestion.objects.create(vendor=vendor, fish_species=fish, municipality=place,
                                                     suggested_price=Decimal(price), status=status, reason_category=reason)
            VendorPriceSuggestion.objects.filter(pk=s.pk).update(created_at=timezone.now() - datetime.timedelta(days=days_ago))

        suggest(vendors[0], "190")
        suggest(vendors[0], "200", days_ago=3)
        suggest(vendors[1], "180", days_ago=5, reason="weather")
        suggest(vendors[1], "100", status="withdrawn")   # withdrawn: ignored
        suggest(vendors[1], "120", status="rejected")    # rejected: ignored
        suggest(vendors[0], "300", days_ago=45)          # too old: ignored

        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.get_or_create(user=vendors[0])[0].key}")
        rows = client.get("/api/vendor-suggestions/community-average/").data
        self.assertEqual(len(rows), 1)
        row = rows[0]
        self.assertEqual(row["submission_count"], 3)
        self.assertEqual(row["vendor_count"], 2)
        self.assertEqual(row["average_price"], 190.0)
        self.assertIn("fuel", row["main_reason"].lower())
        self.assertEqual(row["main_reason_share"], 0.67)


class PresenceTests(TestCase):
    """Online / Offline in the Administrator's user list."""

    def test_online_until_logout_or_quiet(self):
        roles = {n: Role.objects.get_or_create(name=n)[0] for n in ("Administrator", "Fish Vendor")}
        place = Municipality.objects.create(name="Mandaue", province="Cebu")
        admin = User.objects.create_user("pr_admin", "pa@example.com", "TestPass123!")
        UserProfile.objects.create(user=admin, role=roles["Administrator"], account_status="approved", is_active=True)
        vendor = User.objects.create_user("pr_vendor", "pv@example.com", "TestPass123!")
        vprofile = UserProfile.objects.create(user=vendor, role=roles["Fish Vendor"], municipality=place, account_status="approved", is_active=True)

        def client_for(user):
            c = APIClient()
            c.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.get_or_create(user=user)[0].key}")
            return c

        def vendor_row():
            rows = client_for(admin).get("/api/auth/users/").data
            return next(r for r in rows if r["username"] == "pr_vendor")

        self.assertFalse(vendor_row()["is_online"])            # never used the site

        vclient = client_for(vendor)
        self.assertEqual(vclient.post("/api/auth/heartbeat/").status_code, 200)
        self.assertTrue(vendor_row()["is_online"])

        # Quiet for longer than the online window -> offline, last seen kept.
        UserProfile.objects.filter(pk=vprofile.pk).update(last_seen=timezone.now() - datetime.timedelta(minutes=10))
        row = vendor_row()
        self.assertFalse(row["is_online"])
        self.assertIsNotNone(row["last_seen"])

        # Back, then logged out -> offline immediately.
        vclient.post("/api/auth/heartbeat/")
        UserProfile.objects.filter(pk=vprofile.pk).update(last_seen=timezone.now())
        self.assertTrue(vendor_row()["is_online"])
        self.assertEqual(vclient.post("/api/auth/logout/").status_code, 200)
        self.assertFalse(vendor_row()["is_online"])


class MessagingTests(TestCase):
    """Vendor <-> LGU (same municipality), LGU <-> Admin, Vendor <-> Admin; no vendor to vendor."""

    def setUp(self):
        roles = {n: Role.objects.get_or_create(name=n)[0] for n in ("Administrator", "LGU Officer", "Fish Vendor")}
        self.cebu = Municipality.objects.create(name="Msg Cebu", province="Cebu")
        self.talisay = Municipality.objects.create(name="Msg Talisay", province="Cebu")

        def make(name, role, place=None):
            user = User.objects.create_user(name, f"{name}@example.com", "TestPass123!")
            UserProfile.objects.create(user=user, role=roles[role], municipality=place, account_status="approved", is_active=True)
            return user

        self.admin = make("m_admin", "Administrator")
        self.lgu = make("m_lgu", "LGU Officer", self.cebu)
        self.vendor = make("m_vendor", "Fish Vendor", self.cebu)
        self.vendor2 = make("m_vendor2", "Fish Vendor", self.cebu)
        self.far_vendor = make("m_far", "Fish Vendor", self.talisay)

    def client_for(self, user):
        c = APIClient()
        c.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.get_or_create(user=user)[0].key}")
        return c

    def test_who_can_message_whom(self):
        vendor = self.client_for(self.vendor)
        names = {r["username"] for r in vendor.get("/api/messages/contacts/").data}
        self.assertEqual(names, {"m_admin", "m_lgu"})          # no vendors, no other municipality
        self.assertEqual(vendor.post("/api/messages/conversations/", {"user_id": self.vendor2.pk}, format="json").status_code, 403)
        self.assertEqual(self.client_for(self.far_vendor).post("/api/messages/conversations/", {"user_id": self.lgu.pk}, format="json").status_code, 403)
        self.assertEqual(self.client_for(self.lgu).post("/api/messages/conversations/", {"user_id": self.admin.pk}, format="json").status_code, 200)
        self.assertEqual(self.client_for(self.far_vendor).post("/api/messages/conversations/", {"user_id": self.admin.pk}, format="json").status_code, 200)

    def test_send_read_and_privacy(self):
        vendor, lgu = self.client_for(self.vendor), self.client_for(self.lgu)
        convo = vendor.post("/api/messages/conversations/", {"user_id": self.lgu.pk}, format="json").data["id"]
        self.assertEqual(vendor.post(f"/api/messages/conversations/{convo}/", {"body": "  "}, format="json").status_code, 400)
        sent = vendor.post(f"/api/messages/conversations/{convo}/", {"body": "Why did Galunggong go up?"}, format="json")
        self.assertEqual(sent.status_code, 201)

        self.assertEqual(lgu.get("/api/messages/unread/").data["unread"], 1)
        listed = lgu.get("/api/messages/conversations/").data
        self.assertEqual(listed[0]["with"]["username"], "m_vendor")
        self.assertEqual(listed[0]["unread"], 1)
        thread = lgu.get(f"/api/messages/conversations/{convo}/").data
        self.assertEqual(thread["messages"][0]["body"], "Why did Galunggong go up?")
        self.assertFalse(thread["messages"][0]["from_me"])
        self.assertEqual(lgu.get("/api/messages/unread/").data["unread"], 0)   # opening marks it read

        lgu.post(f"/api/messages/conversations/{convo}/", {"body": "Storm this week."}, format="json")
        newer = vendor.get(f"/api/messages/conversations/{convo}/", {"after": sent.data["id"]}).data["messages"]
        self.assertEqual([m["body"] for m in newer], ["Storm this week."])

        # Someone outside the conversation cannot read it.
        self.assertEqual(self.client_for(self.vendor2).get(f"/api/messages/conversations/{convo}/").status_code, 404)
        self.assertEqual(self.client_for(self.admin).get(f"/api/messages/conversations/{convo}/").status_code, 404)


class MessagePhotoTests(MessagingTests):
    """Profile photos in Messages: only for people you may message."""

    def test_photo_access(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        import io
        from PIL import Image
        buf = io.BytesIO(); Image.new("RGB", (8, 8), "teal").save(buf, "JPEG")
        profile = self.lgu.aquatimbang_profile
        profile.profile_photo = SimpleUploadedFile("lgu.jpg", buf.getvalue(), content_type="image/jpeg")
        profile.save()
        contacts = self.client_for(self.vendor).get("/api/messages/contacts/").data
        lgu_row = next(r for r in contacts if r["username"] == "m_lgu")
        self.assertTrue(lgu_row["has_photo"])
        self.assertEqual(self.client_for(self.vendor).get(f"/api/messages/people/{self.lgu.pk}/photo/").status_code, 200)
        # A vendor from another municipality may not message this LGU, so no photo.
        self.assertEqual(self.client_for(self.far_vendor).get(f"/api/messages/people/{self.lgu.pk}/photo/").status_code, 404)
        # Vendors cannot see each other.
        self.assertEqual(self.client_for(self.vendor2).get(f"/api/messages/people/{self.vendor.pk}/photo/").status_code, 404)


class StallSampleTests(TestCase):
    """Price Entry with prices from several stalls: the official price is the median."""

    def setUp(self):
        role = Role.objects.get_or_create(name="LGU Officer")[0]
        self.place = Municipality.objects.create(name="Sample City", province="Cebu")
        self.fish = FishSpecies.objects.create(name="Sample Fish")
        self.officer = User.objects.create_user("ss_lgu", "ss@example.com", "TestPass123!")
        UserProfile.objects.create(user=self.officer, role=role, municipality=self.place, account_status="approved", is_active=True)
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.get_or_create(user=self.officer)[0].key}")

    def post(self, **extra):
        body = {"fish_species": self.fish.pk, "municipality": self.place.pk, "price_per_kg": "999",
                "recorded_date": str(timezone.localdate()), "source": "Carbon Market", **extra}
        return self.client.post("/api/prices/", body, format="json")

    def test_median_of_stalls(self):
        response = self.post(sampled_prices=[200, 180, 190])
        self.assertEqual(response.status_code, 201, response.data)
        record = PriceRecord.objects.get(pk=response.data["id"])
        self.assertEqual(record.price_per_kg, Decimal("190.00"))
        self.assertEqual(record.sampled_prices, ["200.00", "180.00", "190.00"])

    def test_needs_three_stalls(self):
        self.assertEqual(self.post(sampled_prices=[180, 190]).status_code, 400)
        self.assertEqual(self.post(sampled_prices=[180, -1, 190]).status_code, 400)


class FishNameTests(TestCase):
    """Fish names: tidy capitals and no duplicates that only differ in capitals."""

    def setUp(self):
        role = Role.objects.get_or_create(name="Administrator")[0]
        admin = User.objects.create_user("fn_admin", "fn@example.com", "TestPass123!")
        UserProfile.objects.create(user=admin, role=role, account_status="approved", is_active=True)
        FishSpecies.objects.create(name="Bangus")
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.get_or_create(user=admin)[0].key}")

    def test_lowercase_duplicate_is_refused(self):
        response = self.client.post("/api/fish-species/", {"name": "bangus"}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("Bangus is already", str(response.data))

    def test_new_name_gets_capitals(self):
        response = self.client.post("/api/fish-species/", {"name": "dalagang  bukid", "price_class": "first_class"}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["name"], "Dalagang Bukid")
        self.assertEqual(response.data["price_class"], "first_class")

    def test_repeated_word_names_get_a_hyphen_and_capitals(self):
        from .validators import clean_fish_name
        for typed in ["lapu lapu", "lapu-lapu", "Lapu-lapu", "LAPU LAPU", "lapulapu", "lapu - lapu"]:
            self.assertEqual(clean_fish_name(typed), "Lapu-Lapu", typed)
        self.assertEqual(clean_fish_name("salay salay"), "Salay-Salay")
        self.assertEqual(clean_fish_name("sapsap"), "Sapsap")  # a one-word name stays one word
        self.assertEqual(clean_fish_name("LGU Test Fish"), "LGU Test Fish")
        response = self.client.post("/api/fish-species/", {"name": "maya maya"}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["name"], "Maya-Maya")
        # The same fish typed differently is a duplicate.
        self.assertEqual(self.client.post("/api/fish-species/", {"name": "MAYA-MAYA"}, format="json").status_code, 400)


class PriceClassRangeTests(StallSampleTests):
    """First-class and common fish use their own allowed price ranges."""

    def test_ranges_by_class(self):
        from .models import SystemSetting
        settings_row = SystemSetting.load()
        settings_row.min_price_per_kg, settings_row.max_price_per_kg = Decimal("40"), Decimal("200")
        settings_row.first_class_min_price_per_kg, settings_row.first_class_max_price_per_kg = Decimal("150"), Decimal("800")
        settings_row.save()
        self.assertEqual(self.post(price_per_kg="500").status_code, 400)          # common fish: max ₱200
        self.fish.price_class = "first_class"
        self.fish.save()
        self.assertEqual(self.post(price_per_kg="500").status_code, 201)          # first-class: up to ₱800


class RelaxedRegistrationTests(RegistrationPhotoAndSpeciesTests):
    """Vendors may register without email; LGU officers with missing details."""

    def test_vendor_without_email(self):
        response = APIClient().post("/api/auth/register/", self.vendor_payload(email="", contact_number="09175550198"), format="multipart")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(User.objects.get(username="new_vendor").email, "")

    def test_lgu_with_missing_details(self):
        payload = self.vendor_payload(username="new_lgu", email="new_lgu@example.com", role=self.roles["LGU Officer"].id,
                                      market_name=None, stall_number=None, species_sold=None, stall_photo=None)
        response = APIClient().post("/api/auth/register/", payload, format="multipart")
        self.assertEqual(response.status_code, 201, response.data)
        # Without an email, a contact number is enough.
        payload = self.vendor_payload(username="lgu_two", email="", contact_number="09175550198", role=self.roles["LGU Officer"].id,
                                      market_name=None, stall_number=None, species_sold=None, stall_photo=None)
        self.assertEqual(APIClient().post("/api/auth/register/", payload, format="multipart").status_code, 201)

    def test_email_or_contact_number_is_needed(self):
        neither = APIClient().post("/api/auth/register/", self.vendor_payload(email="", contact_number=""), format="multipart")
        self.assertEqual(neither.status_code, 400)
        self.assertIn("at least an email address or a contact number", str(neither.data))
        only_email = APIClient().post("/api/auth/register/", self.vendor_payload(email="v@example.com", contact_number=""), format="multipart")
        self.assertEqual(only_email.status_code, 201, only_email.data)


class FishMergeTests(StallSampleTests):
    """A fish added by mistake is merged into the correct one."""

    def test_merge_moves_prices_and_removes_duplicates(self):
        wrong = FishSpecies.objects.create(name="Anduhao")
        right = FishSpecies.objects.create(name="Anduhaw")
        day1, day2 = datetime.date(2026, 11, 1), datetime.date(2026, 11, 2)
        PriceRecord.objects.create(fish_species=wrong, municipality=self.place, price_per_kg=Decimal("150"), recorded_date=day1, status="published")
        PriceRecord.objects.create(fish_species=wrong, municipality=self.place, price_per_kg=Decimal("151"), recorded_date=day2, status="published")
        PriceRecord.objects.create(fish_species=right, municipality=self.place, price_per_kg=Decimal("160"), recorded_date=day2, status="published")

        usage = self.client.get(f"/api/fish-species/{wrong.pk}/usage/").data
        self.assertEqual(usage["prices"], 2)
        # Deleting a fish with prices is refused; merging works.
        self.assertEqual(self.client.delete(f"/api/fish-species/{wrong.pk}/").status_code, 400)
        response = self.client.post(f"/api/fish-species/{wrong.pk}/merge/", {"into": right.pk, "reason": "Typo"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertFalse(FishSpecies.objects.filter(pk=wrong.pk).exists())
        prices = PriceRecord.objects.filter(fish_species=right).order_by("recorded_date")
        self.assertEqual([str(p.price_per_kg) for p in prices], ["150.00", "160.00"])  # day 2 keeps the correct fish's price
        self.assertTrue(ActivityLog.objects.filter(action="merged", target_name="Anduhao").exists())

    def test_lgu_can_delete_unused_fish(self):
        unused = FishSpecies.objects.create(name="Typo Fish")
        self.assertEqual(self.client.delete(f"/api/fish-species/{unused.pk}/").status_code, 204)

    def test_lgu_can_delete_fish_with_all_records(self):
        junk = FishSpecies.objects.create(name="Lumayagan")
        PriceRecord.objects.create(fish_species=junk, municipality=self.place, price_per_kg=Decimal("150"),
                                   recorded_date=datetime.date(2026, 11, 1), status="published")
        url = f"/api/fish-species/{junk.pk}/delete-everything/"
        # The exact name must be typed.
        self.assertEqual(self.client.post(url, {"confirm_name": "Lumayag"}, format="json").status_code, 400)
        self.assertTrue(FishSpecies.objects.filter(pk=junk.pk).exists())
        response = self.client.post(url, {"confirm_name": "lumayagan", "reason": "Not a fish"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["prices_deleted"], 1)
        self.assertFalse(FishSpecies.objects.filter(pk=junk.pk).exists())
        self.assertFalse(PriceRecord.objects.filter(fish_species_id=junk.pk).exists())
        self.assertTrue(ActivityLog.objects.filter(action="deleted with all records", target_name="Lumayagan").exists())


class FishNameVariantTests(StallSampleTests):
    """'lapu2x', 'lapu lapu' and 'Lapu-Lapu' are one fish; known fish get a scientific name."""

    def test_import_matches_name_variants(self):
        lapu = FishSpecies.objects.create(name="Lapu-Lapu")
        rows = [
            {"row": 2, "date": "2026-01-05", "fish": "lapu2x", "municipality": "Sample City", "price": "400"},
            {"row": 3, "date": "2026-01-06", "fish": "LAPU LAPU", "municipality": "Sample City", "price": "410"},
            {"row": 4, "date": "2026-01-07", "fish": "bolinaw", "municipality": "Sample City", "price": "120"},
        ]
        done = self.client.post("/api/prices/import/", {"rows": rows}, format="json").data
        self.assertEqual(done["imported"], 3, done)
        self.assertEqual(PriceRecord.objects.filter(fish_species=lapu).count(), 2)
        self.assertFalse(FishSpecies.objects.exclude(pk=lapu.pk).filter(name__icontains="lapu").exists())
        self.assertEqual(FishSpecies.objects.get(name="Bolinaw").scientific_name, "Stolephorus spp.")

    def test_new_fish_gets_scientific_name_and_variants_are_duplicates(self):
        response = self.client.post("/api/fish-species/", {"name": "tangigue"}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["scientific_name"], "Scomberomorus commerson")
        FishSpecies.objects.create(name="Maya-Maya")
        self.assertEqual(self.client.post("/api/fish-species/", {"name": "maya2x"}, format="json").status_code, 400)
        self.assertEqual(self.client.post("/api/fish-species/", {"name": "Mayamaya"}, format="json").status_code, 400)

    def test_known_names_list(self):
        FishSpecies.objects.create(name="Lapu-Lapu")
        rows = {r["name"]: r for r in self.client.get("/api/fish-species/known-names/").data}
        self.assertTrue(rows["Lapu-Lapu"]["registered"])
        self.assertTrue(rows["Sample Fish"]["registered"])
        self.assertFalse(rows["Bolinaw"]["registered"])
        self.assertEqual(rows["Bolinaw"]["scientific_name"], "Stolephorus spp.")

    def test_spelling_variants_map_to_the_same_fish(self):
        anduhaw = FishSpecies.objects.create(name="Anduhaw")
        rows = [
            {"row": 2, "date": "2026-01-05", "fish": "Andohaw", "municipality": "Sample City", "price": "150"},
            {"row": 3, "date": "2026-01-05", "fish": "Bolinao", "municipality": "Sample City", "price": "120"},
            {"row": 4, "date": "2026-01-06", "fish": "Bolinaw", "municipality": "Sample City", "price": "121"},
        ]
        check = self.client.post("/api/prices/import/", {"rows": rows, "dry_run": True}, format="json").data
        self.assertIn({"from": "Andohaw", "fish": "Anduhaw", "how": "spelling"}, check["matched_names"])
        done = self.client.post("/api/prices/import/", {"rows": rows}, format="json").data
        self.assertEqual(done["imported"], 3, done)
        self.assertEqual(PriceRecord.objects.filter(fish_species=anduhaw).count(), 1)
        self.assertEqual(FishSpecies.objects.filter(name__in=["Bolinao", "Bolinaw"]).count(), 1)  # one fish, not two
        self.assertIn("Andohaw", FishSpecies.objects.get(pk=anduhaw.pk).aliases)  # remembered
        # Adding the variant by hand is saved, with a warning that names the matching name.
        response = self.client.post("/api/fish-species/", {"name": "andohaw"}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertIn('"Andohaw" is also saved as another name of Anduhaw', response.data["duplicate_warning"])

    def test_similar_names_and_merge_keeps_the_spelling(self):
        keep = FishSpecies.objects.create(name="Timbongan")
        other = FishSpecies.objects.create(name="Timbungan")
        PriceRecord.objects.create(fish_species=keep, municipality=self.place, price_per_kg=Decimal("150"),
                                   recorded_date=datetime.date(2026, 1, 5), status="published")
        pairs = self.client.get("/api/fish-species/similar-names/").data
        self.assertEqual((pairs[0]["keep"]["name"], pairs[0]["other"]["name"]), ("Timbongan", "Timbungan"))
        self.assertEqual(self.client.post(f"/api/fish-species/{other.pk}/merge/", {"into": keep.pk}, format="json").status_code, 200)
        self.assertIn("Timbungan", FishSpecies.objects.get(pk=keep.pk).aliases)
        self.assertEqual(self.client.get("/api/fish-species/similar-names/").data, [])

    def test_duplicate_confidence_uses_prices_and_same_day(self):
        day = lambda d: datetime.date(2026, 1, d)
        def price(fish, value, d):
            PriceRecord.objects.create(fish_species=fish, municipality=self.place, price_per_kg=Decimal(value),
                                       recorded_date=day(d), status="published")
        # Same fish, two spellings: similar prices, never on the same day.
        a1, a2 = FishSpecies.objects.create(name="Anduhaw"), FishSpecies.objects.create(name="Andohaw")
        for d in (1, 2, 3): price(a1, "160", d)
        price(a2, "158", 4)
        # Look-alike names but priced side by side on the same days: different fish.
        b1, b2 = FishSpecies.objects.create(name="Bariles"), FishSpecies.objects.create(name="Barilis")
        for d in (1, 2, 3):
            price(b1, "300", d); price(b2, "120", d)
        pairs = {p["other"]["name"]: p for p in self.client.get("/api/fish-species/similar-names/").data}
        self.assertEqual(pairs["Andohaw"]["confidence"], "high")
        self.assertEqual(pairs["Andohaw"]["keep"]["name"], "Anduhaw")
        self.assertEqual(pairs["Andohaw"]["same_days"], 0)
        low = pairs.get("Barilis") or pairs.get("Bariles")
        self.assertEqual(low["confidence"], "low")
        self.assertEqual(low["same_days"], 3)

        done = self.client.post("/api/fish-species/merge-likely/", {}, format="json")
        self.assertEqual(done.status_code, 200, done.data)
        self.assertEqual(done.data["merged"], [{"from": "Andohaw", "into": "Anduhaw"}])
        self.assertFalse(FishSpecies.objects.filter(pk=a2.pk).exists())
        self.assertEqual(PriceRecord.objects.filter(fish_species=a1).count(), 4)
        self.assertIn("Andohaw", FishSpecies.objects.get(pk=a1.pk).aliases)
        self.assertTrue(FishSpecies.objects.filter(pk__in=[b1.pk, b2.pk]).count() == 2)  # left for a person

    def test_import_uses_existing_fish_when_duplicates_exist(self):
        first = FishSpecies.objects.create(name="Anduhaw")
        FishSpecies.objects.create(name="Andohaw")
        rows = [{"row": 2, "date": "2026-01-05", "fish": "Anduhao", "municipality": "Sample City", "price": "150"}]
        self.client.post("/api/prices/import/", {"rows": rows}, format="json")
        self.assertFalse(FishSpecies.objects.filter(name="Anduhao").exists())
        self.assertEqual(PriceRecord.objects.get().fish_species_id, first.pk)

    def test_cleanup_merges_spelling_variants(self):
        from importlib import import_module
        from django.apps import apps as django_apps
        cleanup = import_module("api.migrations.0037_fix_fish_name_variants")
        keep = FishSpecies.objects.create(name="Lapu-Lapu")
        extra = FishSpecies.objects.create(name="Lapu2x")
        PriceRecord.objects.create(fish_species=extra, municipality=self.place, price_per_kg=Decimal("400"),
                                   recorded_date=datetime.date(2026, 1, 5), status="published")
        lower = FishSpecies.objects.create(name="tasik")
        cleanup.fix_variants(django_apps, None)
        self.assertFalse(FishSpecies.objects.filter(pk=extra.pk).exists())
        self.assertEqual(PriceRecord.objects.get().fish_species_id, keep.pk)
        self.assertEqual(FishSpecies.objects.get(pk=keep.pk).scientific_name, "Epinephelus spp.")
        self.assertEqual(FishSpecies.objects.get(pk=lower.pk).name, "Tasik")


class MarketPriceTests(StallSampleTests):
    """Each market (e.g. Pasil, Carbon) has its own official price."""

    def setUp(self):
        super().setUp()
        from .models import Market
        self.pasil = Market.objects.create(municipality=self.place, name="Pasil Fish Market")
        self.carbon = Market.objects.create(municipality=self.place, name="Carbon Market")
        other = Municipality.objects.create(name="Other Town")
        self.elsewhere = Market.objects.create(municipality=other, name="Other Market")

    def test_one_price_per_market_and_day(self):
        self.assertEqual(self.post(price_per_kg="180", market=self.pasil.pk).status_code, 201)
        self.assertEqual(self.post(price_per_kg="200", market=self.carbon.pk).status_code, 201)   # Carbon differs
        again = self.post(price_per_kg="181", market=self.pasil.pk)
        self.assertEqual(again.status_code, 400)
        self.assertIn("Pasil Fish Market", str(again.data))
        self.assertEqual(self.post(price_per_kg="181", market=self.elsewhere.pk).status_code, 400)  # wrong municipality
        listed = self.client.get("/api/prices/", {"market": self.carbon.pk}).data
        rows = listed["results"] if isinstance(listed, dict) else listed
        self.assertEqual([(r["market_name"], r["price_per_kg"]) for r in rows], [("Carbon Market", "200.00")])

    def test_landing_hides_older_price_without_market(self):
        old = datetime.date(2026, 9, 1)
        new = datetime.date(2026, 9, 29)
        PriceRecord.objects.create(fish_species=self.fish, municipality=self.place, price_per_kg=Decimal("100"),
                                   recorded_date=old, status="published")
        PriceRecord.objects.create(fish_species=self.fish, municipality=self.place, market=self.pasil,
                                   price_per_kg=Decimal("110"), recorded_date=new, status="published")
        other = FishSpecies.objects.create(name="Newer Fish")
        PriceRecord.objects.create(fish_species=other, municipality=self.place, market=self.pasil,
                                   price_per_kg=Decimal("90"), recorded_date=datetime.date(2026, 11, 6), status="published")
        rows = APIClient().get("/api/public/summary/").data["today_prices"]
        self.assertEqual([(r["fish_name"], str(r["price_per_kg"])) for r in rows],
                         [("Newer Fish", "90.00"), ("Sample Fish", "110.00")])  # newest first, no duplicate

    def test_landing_splits_current_and_older_prices(self):
        from .models import SystemSetting
        fresh = FishSpecies.objects.create(name="Fresh Fish")
        PriceRecord.objects.create(fish_species=fresh, municipality=self.place, market=self.pasil,
                                   price_per_kg=Decimal("90"), recorded_date=datetime.date(2026, 11, 6), status="published")
        PriceRecord.objects.create(fish_species=self.fish, municipality=self.place, market=self.pasil,
                                   price_per_kg=Decimal("110"), recorded_date=datetime.date(2026, 10, 1), status="published")
        data = APIClient().get("/api/public/summary/").data
        self.assertEqual(data["fresh_days"], 15)
        # Counted from the latest update (Nov 6), not from today.
        self.assertEqual({r["fish_name"]: r["current"] for r in data["today_prices"]}, {"Fresh Fish": True, "Sample Fish": False})
        setting = SystemSetting.load()
        setting.landing_fresh_days = 60
        setting.save()
        rows = APIClient().get("/api/public/summary/").data["today_prices"]
        self.assertTrue(all(r["current"] for r in rows))

    def test_import_by_market(self):
        rows = [
            {"row": 2, "date": "2026-01-05", "fish": "Sample Fish", "municipality": "Sample City", "market": "pasil fish market", "price": "180"},
            {"row": 3, "date": "2026-01-05", "fish": "Sample Fish", "municipality": "Sample City", "market": "Carbon Market", "price": "200"},
            {"row": 4, "date": "2026-01-06", "fish": "Sample Fish", "municipality": "Sample City", "price": "182"},
            {"row": 5, "date": "2026-01-06", "fish": "Sample Fish", "municipality": "Sample City", "market": "Nowhere", "price": "182"},
        ]
        done = self.client.post("/api/prices/import/", {"rows": rows, "market": self.pasil.pk}, format="json").data
        self.assertEqual(done["imported"], 3)
        self.assertEqual([e["row"] for e in done["errors"]], [5])
        self.assertEqual(PriceRecord.objects.filter(market=self.pasil).count(), 2)
        self.assertEqual(PriceRecord.objects.filter(market=self.carbon).count(), 1)


class ProfileCompletionTests(StallSampleTests):
    """Users can complete their own profile details later."""

    def test_officer_completes_details(self):
        response = self.client.patch("/api/auth/me/", {
            "date_of_birth": "1990-05-04", "sex": "female",
            "department": "DVMF", "position": "Market Inspector", "official_email": "officer@cebucity.gov.ph",
        }, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["date_of_birth"], "1990-05-04")
        self.assertEqual(response.data["verification"]["details"]["department"], "DVMF")
        self.assertEqual(self.client.patch("/api/auth/me/", {"date_of_birth": "2024-01-01"}, format="json").status_code, 400)
        self.assertEqual(self.client.patch("/api/auth/me/", {"official_email": "not-an-email"}, format="json").status_code, 400)


class PriceRecommendationTests(StallSampleTests):
    """History + vendor suggestions -> recommended price; reasons are clustered."""

    def setUp(self):
        super().setUp()
        from .models import Market, VendorPriceSuggestion
        self.market = Market.objects.create(municipality=self.place, name="Pasil Fish Market")
        role = Role.objects.get_or_create(name="Fish Vendor")[0]
        self.vendors = []
        for i in range(6):
            user = User.objects.create_user(f"rv{i}", f"rv{i}@example.com", "TestPass123!")
            UserProfile.objects.create(user=user, role=role, municipality=self.place, account_status="approved", is_active=True)
            self.vendors.append(user)
        today = timezone.localdate()
        for days, price in enumerate([200, 200, 202, 198, 200, 201, 199]):
            PriceRecord.objects.create(fish_species=self.fish, municipality=self.place, market=self.market,
                                       price_per_kg=Decimal(price), recorded_date=today - datetime.timedelta(days=days + 1),
                                       status="published")
        self.Suggestion = VendorPriceSuggestion
        # The live default is 100 agreeing vendors; these tests use a small
        # market of 6 vendors, so the minimum is set to 3.
        from .models import SystemSetting
        setting = SystemSetting.load()
        setting.auto_publish_min_vendors = 3
        setting.save()

    def suggest(self, vendor, price, category, comment=""):
        return self.Suggestion.objects.create(vendor=vendor, fish_species=self.fish, municipality=self.place,
                                              suggested_price=Decimal(price), reason_category=category, comment=comment)

    def test_text_clustering_groups_same_meaning(self):
        from .reason_mining import cluster_reasons
        clusters = cluster_reasons([
            {"category": "fuel_price", "comment": "Mahal na ang krudo", "price": 230},
            {"category": "fuel_price", "comment": "diesel went up", "price": 228},
            {"category": "other", "comment": "taas ang presyo sa gasolina sa bangka", "price": 232},
            {"category": "weather", "comment": "bagyo, walay pumapalaot", "price": 240},
        ])
        self.assertEqual(clusters[0]["category"], "fuel_price")
        self.assertEqual(clusters[0]["size"], 3)  # the "Other" comment about gasolina joins the fuel group
        self.assertIn("fuel / diesel", clusters[0]["top_terms"])
        self.assertEqual(clusters[0]["share"], 0.75)

    def test_agreeing_vendors_move_the_price(self):
        for i, vendor in enumerate(self.vendors[:5]):
            self.suggest(vendor, 240, "fuel_price", "krudo is expensive" if i % 2 else "")
        rows = self.client.get("/api/price-recommendations/", {"market": self.market.pk}).data["results"]
        row = next(r for r in rows if r["fish_name"] == "Sample Fish")
        self.assertEqual((row["history_median"], row["vendor_median"], row["vendor_count"]), (200.0, 240.0, 5))
        self.assertEqual(row["vendor_weight"], 0.57)         # 30% at 3 vendors, +40% x (5 - 3) / 3
        self.assertEqual(row["recommended_price"], 222.8)    # 0.43 x 200 + 0.57 x 240
        self.assertIn("5 of 5 vendors (100%)", row["basis"])

    def submit(self, vendor, price, category, comment=""):
        self.client.force_authenticate(vendor)
        response = self.client.post("/api/vendor-suggestions/", {
            "fish_species": self.fish.pk, "suggested_price": str(price),
            "reason_category": category, "comment": comment,
        }, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        return response.data

    def auto_records(self):
        from .reason_mining import AUTO_SOURCE
        return PriceRecord.objects.filter(fish_species=self.fish, recorded_date=timezone.localdate(), source=AUTO_SOURCE)

    def test_vendor_agreement_publishes_automatically(self):
        self.submit(self.vendors[0], 150, "fuel_price", "Mahal ang krudo")
        self.submit(self.vendors[1], 240, "fuel_price")
        self.submit(self.vendors[2], 240, "fuel_price", "diesel went up")
        # Same reason, but ₱150 is far from the others' ₱240: only 2 agree.
        self.assertFalse(self.auto_records().exists())
        self.submit(self.vendors[3], 240, "fuel_price")
        record = self.auto_records().get()   # 3 of 4 (75%) agree
        self.assertEqual(record.status, "published")
        self.assertEqual(record.market, self.market)
        # history 200, agreeing vendors' median 240, weight 0.3 -> 212
        self.assertEqual(record.price_per_kg, Decimal("212.00"))
        self.assertIn("Main reason: Higher fuel", record.remarks)
        # A 5th vendor (4 now agree) updates the same automatic price:
        # weight 30% + 40% x (4 - 3) / 3 = 43%, so 0.57 x 200 + 0.43 x 240 = 217.20.
        self.submit(self.vendors[4], 240, "fuel_price")
        record.refresh_from_db()
        self.assertEqual(self.auto_records().count(), 1)
        self.assertEqual(record.price_per_kg, Decimal("217.20"))
        self.assertTrue(ActivityLog.objects.filter(action="auto-published", target_id=record.pk).exists())
        self.assertTrue(ActivityLog.objects.filter(action="auto-updated", target_id=record.pk).exists())
        self.assertTrue(PriceRecord.objects.filter(status="published", recorded_date=timezone.localdate()).exists())

    def test_contributing_vendors_are_recorded_and_told(self):
        for i, vendor in enumerate(self.vendors[:4]):
            vendor.first_name, vendor.last_name = f"Vendor{i}", "Santos"
            vendor.save()
        outlier = self.submit(self.vendors[0], 150, "fuel_price")
        ids = [self.submit(v, 240, "fuel_price")["id"] for v in self.vendors[1:4]]
        record = self.auto_records().get()
        names = [c["name"] for c in record.suggested_by]
        self.assertEqual(sorted(names), ["Vendor1 S.", "Vendor2 S.", "Vendor3 S."])
        # Only the agreeing vendors' suggestions are marked (and notified).
        for sid in ids:
            s = self.Suggestion.objects.get(pk=sid)
            self.assertEqual((s.published_record_id, s.published_price), (record.pk, record.price_per_kg))
        self.assertIsNone(self.Suggestion.objects.get(pk=outlier["id"]).published_record_id)
        self.client.force_authenticate(self.vendors[1])
        mine = self.client.get("/api/vendor-suggestions/").data
        mine = mine.get("results", mine) if isinstance(mine, dict) else mine
        self.assertEqual(mine[0]["published_price"], str(record.price_per_kg))
        # The public fish profile shows who suggested the price and the market.
        self.client.force_authenticate(None)
        latest = self.client.get(f"/api/public/fish/{self.fish.pk}/").data["latest"]
        self.assertTrue(latest["automatic"])
        self.assertEqual(latest["market"], "Pasil Fish Market")
        self.assertEqual(len(latest["suggested_by"]), 3)
        # Withdrawing so they no longer agree removes the links.
        self.client.force_authenticate(self.vendors[3])
        self.client.post(f"/api/vendor-suggestions/{ids[2]}/withdraw/")
        self.assertFalse(self.Suggestion.objects.filter(published_record__isnull=False).exists())

    def test_recommendation_lists_who_suggested(self):
        self.vendors[0].first_name, self.vendors[0].last_name = "Rio", "Sagaad"
        self.vendors[0].save()
        self.suggest(self.vendors[0], 240, "fuel_price", "krudo")
        row = self.client.get("/api/price-recommendations/").data["results"][0]
        self.assertEqual(row["suggesters"][0]["vendor"], "Rio Sagaad")
        self.assertEqual(row["suggesters"][0]["comment"], "krudo")

    def test_admin_settings_change_the_rule(self):
        from .models import SystemSetting
        settings = SystemSetting.load()
        settings.auto_publish_min_vendors = 2
        settings.save()
        self.submit(self.vendors[0], 240, "fuel_price")
        self.submit(self.vendors[1], 245, "fuel_price")
        self.assertTrue(self.auto_records().exists())   # 2 vendors are enough now

    def test_switched_off_does_not_publish(self):
        from .models import SystemSetting
        settings = SystemSetting.load()
        settings.auto_publish_enabled = False
        settings.save()
        for vendor in self.vendors[:4]:
            self.submit(vendor, 240, "fuel_price")
        self.assertFalse(self.auto_records().exists())

    def test_settings_are_validated(self):
        from .models import Role
        admin = User.objects.create_user("rec_admin", "ra@example.com", "TestPass123!")
        UserProfile.objects.create(user=admin, role=Role.objects.get_or_create(name="Administrator")[0],
                                   account_status="approved", is_active=True)
        self.client.force_authenticate(admin)
        bad = self.client.patch("/api/system-settings/", {"auto_publish_agreement_percent": 40}, format="json")
        self.assertEqual(bad.status_code, 400)
        ok = self.client.patch("/api/system-settings/", {"auto_publish_agreement_percent": 70, "auto_publish_min_vendors": 4}, format="json")
        self.assertEqual(ok.status_code, 200, ok.data)
        self.assertEqual(ok.data["auto_publish_agreement_percent"], 70)

    def test_mixed_reasons_do_not_publish(self):
        for vendor, reason in zip(self.vendors, ["fuel_price", "weather", "high_demand", "quality_size"]):
            self.submit(vendor, 260, reason)
        self.assertFalse(self.auto_records().exists())

    def test_withdraw_removes_automatic_price_when_agreement_lost(self):
        ids = [self.submit(v, 240, "fuel_price")["id"] for v in self.vendors[:3]]
        self.assertTrue(self.auto_records().filter(status="published").exists())
        self.client.force_authenticate(self.vendors[2])
        self.assertEqual(self.client.post(f"/api/vendor-suggestions/{ids[2]}/withdraw/").status_code, 200)
        self.assertEqual(self.auto_records().get().status, "withdrawn")

    def test_lgu_price_is_not_replaced_and_lgu_can_replace_automatic(self):
        for vendor in self.vendors[:3]:
            self.submit(vendor, 240, "fuel_price")
        auto = self.auto_records().get()
        self.client.force_authenticate(self.officer)
        response = self.client.post("/api/price-recommendations/publish/", {
            "fish_species": self.fish.pk, "market": self.market.pk, "price_per_kg": "205",
            "reason_category": "market_change", "reason": "Checked at Pasil this morning; most stalls sell at 205.",
        }, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        auto.refresh_from_db()
        self.assertEqual(auto.status, "withdrawn")
        # More vendor suggestions no longer touch the LGU's price.
        self.submit(self.vendors[3], 240, "fuel_price")
        self.assertFalse(self.auto_records().filter(status="published").exists())
        self.assertEqual(PriceRecord.objects.get(pk=response.data["id"]).price_per_kg, Decimal("205.00"))

    def test_mixed_reasons_keep_the_history(self):
        reasons = ["fuel_price", "weather", "high_demand", "quality_size"]
        for vendor, reason in zip(self.vendors, reasons):
            self.suggest(vendor, 260, reason, "")
        row = self.client.get("/api/price-recommendations/").data["results"][0]
        self.assertEqual(row["vendor_weight"], 0.0)
        self.assertEqual(row["recommended_price"], 200.0)
        self.assertIn("1 of 4 vendors gave the same reason", row["basis"])

    def test_publish_recommendation_and_override_needs_reason(self):
        for vendor in self.vendors[:3]:
            self.suggest(vendor, 230, "fuel_price")
        url = "/api/price-recommendations/publish/"
        bad = self.client.post(url, {"fish_species": self.fish.pk, "market": self.market.pk, "price_per_kg": "250"}, format="json")
        self.assertEqual(bad.status_code, 400)
        self.assertIn("reason_category", bad.data)
        ok = self.client.post(url, {"fish_species": self.fish.pk, "market": self.market.pk}, format="json")
        self.assertEqual(ok.status_code, 201, ok.data)
        record = PriceRecord.objects.get(pk=ok.data["id"])
        self.assertEqual((record.status, record.price_per_kg), ("published", Decimal("209.00")))  # 0.7x200 + 0.3x230
        again = self.client.post(url, {"fish_species": self.fish.pk, "market": self.market.pk}, format="json")
        self.assertEqual(again.status_code, 400)  # one price per day; corrections need a reason

    def test_suggestion_needs_a_reason(self):
        from rest_framework.authtoken.models import Token
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.get_or_create(user=self.vendors[0])[0].key}")
        body = {"fish_species": self.fish.pk, "municipality": self.place.pk, "suggested_price": "230"}
        self.assertEqual(client.post("/api/vendor-suggestions/", body, format="json").status_code, 400)
        self.assertEqual(client.post("/api/vendor-suggestions/", {**body, "reason_category": "other", "comment": "x"}, format="json").status_code, 400)
        self.assertEqual(client.post("/api/vendor-suggestions/", {**body, "reason_category": "fuel_price"}, format="json").status_code, 201)


class VendorWeightTests(TestCase):
    """The vendors' share grows from 30% at the minimum to 70% at double the minimum."""

    def test_weight_scales_with_the_minimum(self):
        from .reason_mining import vendor_weight
        self.assertEqual(vendor_weight(99, 100), 0.0)
        self.assertEqual(vendor_weight(100, 100), 0.3)
        self.assertEqual(vendor_weight(150, 100), 0.5)
        self.assertEqual(vendor_weight(200, 100), 0.7)
        self.assertEqual(vendor_weight(350, 100), 0.7)
        self.assertEqual(vendor_weight(3, 3), 0.3)

    def test_default_minimum_is_100_and_admin_can_set_up_to_200(self):
        from .models import SystemSetting
        self.assertEqual(SystemSetting.load().auto_publish_min_vendors, 100)
        admin = User.objects.create_user("wadmin", "wadmin@example.com", "TestPass123!")
        UserProfile.objects.create(user=admin, role=Role.objects.get_or_create(name="Administrator")[0],
                                   account_status="approved", is_active=True)
        client = APIClient()
        client.force_authenticate(admin)
        self.assertEqual(client.patch("/api/system-settings/", {"auto_publish_min_vendors": 200}, format="json").status_code, 200)
        self.assertEqual(client.patch("/api/system-settings/", {"auto_publish_min_vendors": 201}, format="json").status_code, 400)


class HistoryNotificationNonFishTests(StallSampleTests):
    """Imported history in charts and forecasts, saved notification state, and non-fish items."""

    def test_fish_card_includes_imported_history_without_market(self):
        from api.models import Market
        pasil = Market.objects.create(name="Pasil Fish Market", municipality=self.place)
        today = timezone.localdate()
        # Monthly DVMF history (no market), long before today's market price.
        for month in range(1, 13):
            PriceRecord.objects.create(fish_species=self.fish, municipality=self.place, price_per_kg=Decimal(150 + month),
                                       recorded_date=datetime.date(2025, month, 1), status="published", source="DVFM historical data")
        PriceRecord.objects.create(fish_species=self.fish, municipality=self.place, market=pasil, price_per_kg=Decimal("160"),
                                   recorded_date=today, status="published")
        data = APIClient().get(f"/api/public/fish/{self.fish.pk}/", {"municipality": self.place.pk, "market": pasil.pk}).data
        self.assertEqual(data["latest"]["price_per_kg"], 160.0)
        self.assertEqual(len(data["history"]), 13)
        self.assertEqual(data["stats_30_days"]["days"], 13)

    def test_forecast_reaches_back_to_older_history(self):
        from api.forecasting import daily_series
        today = timezone.localdate()
        start = today - datetime.timedelta(days=600)
        for back in range(60):
            PriceRecord.objects.create(fish_species=self.fish, municipality=self.place, price_per_kg=Decimal(150 + back % 5),
                                       recorded_date=start + datetime.timedelta(days=back), status="published")
        PriceRecord.objects.create(fish_species=self.fish, municipality=self.place, price_per_kg=Decimal("160"),
                                   recorded_date=today, status="published")
        series, observed = daily_series(self.fish.pk, self.place.pk)
        self.assertGreaterEqual(observed, 28)
        self.assertEqual(series.index.max().date(), today)

    def test_notification_state_is_saved_and_only_added_to(self):
        url = "/api/auth/notification-state/"
        self.assertEqual(self.client.get(url).data, {"seen": [], "dismissed": [], "announcements": []})
        self.client.post(url, {"seen": ["a", "b"], "announcements": [7]}, format="json")
        self.client.post(url, {"seen": ["b", "c"], "dismissed": ["x"]}, format="json")
        data = self.client.get(url).data
        self.assertEqual(data["seen"], ["a", "b", "c"])
        self.assertEqual(data["announcements"], ["7"])
        self.client.post(url, {"clear": ["dismissed"]}, format="json")
        self.assertEqual(self.client.get(url).data["dismissed"], [])

    def test_import_leaves_out_non_fish(self):
        rows = [
            {"row": 2, "date": "2026-01-05", "fish": "Sample Fish", "municipality": "Sample City", "price": "150"},
            {"row": 3, "date": "2026-01-05", "fish": "Pusit", "municipality": "Sample City", "price": "300"},
            {"row": 4, "date": "2026-01-05", "fish": "Hipon (shrimp)", "municipality": "Sample City", "price": "400"},
        ]
        done = self.client.post("/api/prices/import/", {"rows": rows}, format="json").data
        self.assertEqual(done["imported"], 1, done)
        self.assertEqual([f["name"] for f in done["non_fish_skipped"]], ["Hipon (Shrimp)", "Pusit"])
        self.assertFalse(FishSpecies.objects.filter(name__icontains="pusit").exists())

    def test_remove_non_fish_items(self):
        squid = FishSpecies.objects.create(name="Pusit")
        crab = FishSpecies.objects.create(name="Alimango")
        PriceRecord.objects.create(fish_species=squid, municipality=self.place, price_per_kg=Decimal("300"),
                                   recorded_date=datetime.date(2026, 1, 5), status="published")
        listed = {row["name"] for row in self.client.get("/api/fish-species/non-fish/").data}
        self.assertEqual(listed, {"Pusit", "Alimango"})
        done = self.client.post("/api/fish-species/remove-non-fish/", {"ids": [squid.pk, crab.pk]}, format="json")
        self.assertEqual(done.status_code, 200, done.data)
        self.assertFalse(FishSpecies.objects.filter(pk__in=[squid.pk, crab.pk]).exists())
        self.assertTrue(FishSpecies.objects.filter(pk=self.fish.pk).exists())
        self.assertEqual(PriceRecord.objects.filter(fish_species_id=squid.pk).count(), 0)


    def test_non_fish_check_finds_spellings_and_scientific_names(self):
        """NOTE: "Aninikad" (another spelling) and "Balisa" (ark clam genus) are found; real fish are not."""
        FishSpecies.objects.create(name="Aninikad")
        FishSpecies.objects.create(name="Balisa", scientific_name="Lamarcka ventricosa (formerly Arca ventricosa)")
        FishSpecies.objects.create(name="Haluan")  # a fish (Channa striata), though it looks like "halaan"
        FishSpecies.objects.create(name="Bangus", scientific_name="Chanos chanos")
        rows = {row["name"]: row for row in self.client.get("/api/fish-species/non-fish/").data}
        self.assertEqual(set(rows), {"Aninikad", "Balisa"})
        self.assertEqual(rows["Balisa"]["kind"], "shellfish")
        self.assertIn("aninicad", rows["Aninikad"]["why"])

    def test_scientific_name_decides_first(self):
        """NOTE: the scientific name is checked first: genus -> group of animals."""
        from api.species_tools import non_fish_reason
        # Not fish, from the genus (any capitals), a family, or a typo of a genus.
        self.assertEqual(non_fish_reason("Sugpo", "Penaeus monodon")["kind"], "shrimp or prawn")
        self.assertEqual(non_fish_reason("Kasag", "portunus pelagicus")["kind"], "crab or lobster")
        self.assertEqual(non_fish_reason("Lato", "Caulerpa lentillifera")["kind"], "seaweed")
        self.assertEqual(non_fish_reason("Saang", "Strombidae")["kind"], "shellfish")
        self.assertIn("typo", non_fish_reason("Tiger prawn", "Peneaus monodon")["why"])
        # A fish genus means a fish, even when the local name looks like a not-fish word.
        self.assertIsNone(non_fish_reason("Pusit-pusit", "Sardinella fimbriata"))
        self.assertIsNone(non_fish_reason("Danggit", "Siganus canaliculatus"))
        self.assertIsNone(non_fish_reason("Lapu-lapu", "Epinefelus coioides"))  # typo of a fish genus
        # A species name (second word) never counts as a genus: "rana" is a frog genus.
        self.assertIsNone(non_fish_reason("Bulgan", "Lutjanus rana"))
        # No or unknown scientific name: the name checks still work.
        self.assertEqual(non_fish_reason("Pusit", "")["kind"], "squid or octopus")
        self.assertIsNone(non_fish_reason("Atan", "Unknownus sample"))

    def test_saved_check_results_update_when_fish_change(self):
        """NOTE: results are saved for speed, but a new fish shows at once."""
        FishSpecies.objects.create(name="Pusit")
        self.assertEqual([r["name"] for r in self.client.get("/api/fish-species/non-fish/").data], ["Pusit"])
        FishSpecies.objects.create(name="Hipon")
        self.assertEqual([r["name"] for r in self.client.get("/api/fish-species/non-fish/").data], ["Hipon", "Pusit"])
        FishSpecies.objects.create(name="Andohaw")
        FishSpecies.objects.create(name="Anduhaw")
        names = {(p["keep"]["name"], p["other"]["name"]) for p in self.client.get("/api/fish-species/similar-names/").data}
        self.assertTrue({("Andohaw", "Anduhaw"), ("Anduhaw", "Andohaw")} & names)

    def test_its_a_fish_hides_an_item_from_the_check(self):
        item = FishSpecies.objects.create(name="Aninikad")
        done = self.client.post(f"/api/fish-species/{item.pk}/confirm-fish/", {"fish": True}, format="json")
        self.assertEqual(done.status_code, 200, done.data)
        self.assertEqual(self.client.get("/api/fish-species/non-fish/").data, [])
        self.client.post(f"/api/fish-species/{item.pk}/confirm-fish/", {"fish": False}, format="json")
        self.assertEqual([r["name"] for r in self.client.get("/api/fish-species/non-fish/").data], ["Aninikad"])

    def test_remove_an_item_chosen_by_hand(self):
        """Any fish can be removed as not fish, also one the check did not find."""
        item = FishSpecies.objects.create(name="Sample Item")
        done = self.client.post("/api/fish-species/remove-non-fish/", {"ids": [item.pk]}, format="json")
        self.assertEqual(done.status_code, 200, done.data)
        self.assertFalse(FishSpecies.objects.filter(pk=item.pk).exists())


class RemoveNonFishMigrationTests(StallSampleTests):
    def test_migration_removes_only_non_fish(self):
        from importlib import import_module
        from django.apps import apps as django_apps
        step = import_module("api.migrations.0046_remove_non_fish")
        squid = FishSpecies.objects.create(name="Pusit")
        FishSpecies.objects.create(name="Tahong")
        PriceRecord.objects.create(fish_species=squid, municipality=self.place, price_per_kg=Decimal("300"),
                                   recorded_date=datetime.date(2026, 1, 5), status="published")
        step.remove_non_fish(django_apps, None)
        self.assertFalse(FishSpecies.objects.filter(name__in=["Pusit", "Tahong"]).exists())
        self.assertTrue(FishSpecies.objects.filter(pk=self.fish.pk).exists())
        self.assertEqual(PriceRecord.objects.filter(fish_species_id=squid.pk).count(), 0)
        self.assertTrue(ActivityLog.objects.filter(target_name="Pusit", actor_username="system").exists())


class SpoilageTests(TestCase):
    """Expected unsold % from fish condition and end-of-day records."""

    def setUp(self):
        from .models import SystemSetting
        cache.clear()
        self.cebu = Municipality.objects.create(name="Cebu City", province="Cebu")
        self.fish = FishSpecies.objects.create(name="Alumahan")
        self.role = Role.objects.get_or_create(name="Fish Vendor")[0]
        self.vendors = [self.make(f"v{i}") for i in range(4)]
        SystemSetting.load()

    def make(self, username, role=None):
        user = User.objects.create_user(username, f"{username}@example.com", "TestPass123!")
        UserProfile.objects.create(user=user, role=role or self.role, municipality=self.cebu, account_status="approved", is_active=True)
        return user

    def api(self, user):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.get_or_create(user=user)[0].key}")
        return client

    def rate(self, user, condition="fresh"):
        return self.api(user).get("/api/spoilage-rate/", {"species": self.fish.pk, "condition": condition}).data

    def log(self, user, bought, left, condition="fresh"):
        return self.api(user).post("/api/leftover-records/", {
            "fish_species": self.fish.pk, "condition": condition, "kg_bought": bought, "kg_left": left,
        }, format="json")

    def test_default_then_all_vendors_then_own(self):
        # No records: the Administrator's default for the condition.
        self.assertEqual(self.rate(self.vendors[0]), {"percent": 5.0, "source": "default", "records": 0, "kg_bought": 0, "days": 60, "condition": "fresh"})
        self.assertEqual(self.rate(self.vendors[0], "poor")["percent"], 30.0)
        # 5 records from other vendors: all vendors' rate, weighted by kilos.
        for user, bought, left in [(self.vendors[1], 10, 1), (self.vendors[1], 30, 3), (self.vendors[2], 20, 4), (self.vendors[2], 20, 0), (self.vendors[3], 20, 2)]:
            self.assertEqual(self.log(user, bought, left).status_code, 201)
        data = self.rate(self.vendors[0])
        self.assertEqual((data["source"], data["records"], data["percent"]), ("all_vendors", 5, 10.0))  # 10 / 100 kg
        # Other conditions are counted separately.
        self.assertEqual(self.rate(self.vendors[0], "fair")["source"], "default")
        # 3 of the vendor's own records: their own rate.
        for bought, left in [(10, 2), (10, 2), (20, 4)]:
            self.log(self.vendors[0], bought, left)
        data = self.rate(self.vendors[0])
        self.assertEqual((data["source"], data["records"], data["percent"]), ("own", 3, 20.0))

    def test_old_records_are_ignored(self):
        from .models import LeftoverRecord
        old = timezone.localdate() - datetime.timedelta(days=90)
        for _ in range(3):
            LeftoverRecord.objects.create(user=self.vendors[0], fish_species=self.fish, date=old, kg_bought=10, kg_left=9)
        self.assertEqual(self.rate(self.vendors[0])["source"], "default")

    def test_record_validation_and_privacy(self):
        self.assertEqual(self.log(self.vendors[0], 10, 12).status_code, 400)      # more left than bought
        self.assertEqual(self.log(self.vendors[0], 0, 0).status_code, 400)        # nothing bought
        self.assertEqual(self.log(self.vendors[0], 10, 1, "rotten").status_code, 400)
        mine = self.log(self.vendors[0], 10, 1).data
        self.assertEqual(mine["percent_left"], 10.0)
        # Others can't see or delete it; LGU Officers can't add records.
        self.assertEqual(self.api(self.vendors[1]).get("/api/leftover-records/").data, [])
        self.assertEqual(self.api(self.vendors[1]).delete(f"/api/leftover-records/{mine['id']}/").status_code, 404)
        lgu = self.make("lgu", Role.objects.get_or_create(name="LGU Officer")[0])
        self.assertEqual(self.api(lgu).post("/api/leftover-records/", {}, format="json").status_code, 403)
        self.assertEqual(self.api(self.vendors[0]).delete(f"/api/leftover-records/{mine['id']}/").status_code, 200)

    def test_admin_sets_spoilage_defaults(self):
        from .models import SystemSetting
        admin = self.make("admin", Role.objects.get_or_create(name="Administrator")[0])
        bad = self.api(admin).patch("/api/system-settings/", {"spoilage_poor_percent": "95"}, format="json")
        self.assertEqual(bad.status_code, 400)
        ok = self.api(admin).patch("/api/system-settings/", {"spoilage_fresh_percent": "7", "spoilage_basis": " Survey "}, format="json")
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(SystemSetting.load().spoilage_basis, "Survey")
        self.assertEqual(self.rate(self.vendors[0])["percent"], 7.0)


class AutoExternalFactorTests(TestCase):
    """Automatic holidays, weather and fuel price (api/auto_factors.py)."""

    TODAY = datetime.date(2026, 4, 2)  # Maundy Thursday 2026

    def setUp(self):
        cache.clear()
        self.cebu = Municipality.objects.get_or_create(name="Cebu City", province="Cebu")[0]

    def weather(self, code=1, rain=0.0, wind=10.0, skip=()):
        """Fake Open-Meteo reply for every day in range (no internet)."""
        def fetch(lat, lon):
            start = self.TODAY - datetime.timedelta(days=30)
            return {
                start + datetime.timedelta(days=i): (code, rain, wind)
                for i in range(38)
                if start + datetime.timedelta(days=i) not in skip
            }
        return fetch

    def test_easter_and_holidays(self):
        from .auto_factors import easter_sunday, ph_holidays
        self.assertEqual(easter_sunday(2026), datetime.date(2026, 4, 5))
        self.assertEqual(easter_sunday(2027), datetime.date(2027, 3, 28))
        days = ph_holidays(2026)
        self.assertEqual(days[datetime.date(2026, 4, 3)], "Good Friday")
        self.assertEqual(days[datetime.date(2026, 8, 31)], "National Heroes Day")
        self.assertIn(datetime.date(2026, 12, 25), days)

    def test_classify_weather(self):
        from .auto_factors import classify_weather
        self.assertEqual(classify_weather(1, 0, 70), "stormy")
        self.assertEqual(classify_weather(95, 40, 20), "stormy")
        self.assertEqual(classify_weather(95, 5, 20), "rainy")
        self.assertEqual(classify_weather(3, 8, 10), "rainy")
        self.assertEqual(classify_weather(61, 1, 10), "rainy")
        self.assertEqual(classify_weather(3, 0, 10), "cloudy")
        self.assertEqual(classify_weather(0, 0, 10), "sunny")

    def test_fills_days_keeps_manual_and_carries_fuel(self):
        from .auto_factors import update_external_factors
        manual_day = self.TODAY - datetime.timedelta(days=10)
        ExternalFactor.objects.create(date=manual_day, fuel_price=Decimal("61.50"), weather="sunny")
        result = update_external_factors(today=self.TODAY, fetch=self.weather(code=63, rain=12))
        self.assertEqual(result["weather"], "ok")
        self.assertEqual(result["kept_manual"], 1)
        self.assertEqual(result["created"], 37)
        manual = ExternalFactor.objects.get(date=manual_day)
        self.assertFalse(manual.auto_filled)
        self.assertEqual(manual.weather, "sunny")
        holiday = ExternalFactor.objects.get(date=self.TODAY)
        self.assertTrue(holiday.auto_filled)
        self.assertTrue(holiday.is_holiday)
        self.assertEqual(holiday.weather, "rainy")
        self.assertEqual(holiday.fuel_price, Decimal("61.50"))
        before = ExternalFactor.objects.get(date=manual_day - datetime.timedelta(days=1))
        self.assertIsNone(before.fuel_price)
        # Running again changes nothing; a new forecast updates auto days only.
        again = update_external_factors(today=self.TODAY, fetch=self.weather(code=63, rain=12))
        self.assertEqual((again["created"], again["updated"]), (0, 0))
        stormy = update_external_factors(today=self.TODAY, fetch=self.weather(code=1, wind=80))
        self.assertEqual(stormy["updated"], 37)
        self.assertEqual(ExternalFactor.objects.get(date=manual_day).weather, "sunny")

    def test_no_weather_means_no_new_days(self):
        from .auto_factors import update_external_factors

        def offline(lat, lon):
            raise OSError("no internet")

        result = update_external_factors(today=self.TODAY, fetch=offline)
        self.assertEqual(result["created"], 0)
        self.assertIn("unavailable", result["weather"])
        self.assertEqual(ExternalFactor.objects.count(), 0)
        self.assertIn("unavailable", SystemSetting.load().auto_factors_last_result)

    def test_update_now_endpoint_permissions(self):
        def user(name, role):
            u = User.objects.create_user(name, f"{name}@example.com", "TestPass123!")
            UserProfile.objects.create(user=u, role=Role.objects.get_or_create(name=role)[0],
                                       municipality=self.cebu, account_status="approved", is_active=True)
            client = APIClient()
            client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.get_or_create(user=u)[0].key}")
            return client

        with mock.patch("api.auto_factors.fetch_weather", side_effect=OSError("offline")):
            self.assertEqual(user("vend", "Fish Vendor").post("/api/external-factors/auto-update/").status_code, 403)
            response = user("lgu", "LGU Officer").post("/api/external-factors/auto-update/")
        self.assertEqual(response.status_code, 200)
        self.assertIn("unavailable", response.data["weather"])

    def test_editing_an_auto_day_takes_it_over(self):
        day = ExternalFactor.objects.create(date=self.TODAY, weather="rainy", auto_filled=True)
        u = User.objects.create_user("lgu2", "lgu2@example.com", "TestPass123!")
        UserProfile.objects.create(user=u, role=Role.objects.get_or_create(name="LGU Officer")[0],
                                   municipality=self.cebu, account_status="approved", is_active=True)
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {Token.objects.get_or_create(user=u)[0].key}")
        response = client.patch(f"/api/external-factors/{day.pk}/", {"weather": "sunny"}, format="json")
        self.assertEqual(response.status_code, 200)
        day.refresh_from_db()
        self.assertFalse(day.auto_filled)


class PriceListCorrectionsBatchTests(TestCase):
    """
    NOTE: the price list loads each record's corrections in small groups, so a
    year of prices (over 32,000 records) no longer breaks SQLite's limit on
    values in one query. This checks every record still gets its own
    corrections when the records are split into several groups.
    """

    def test_corrections_are_loaded_for_every_group(self):
        import datetime
        from unittest import mock
        from decimal import Decimal
        from .models import PriceCorrection
        from .serializers import PriceRecordListSerializer, PriceRecordSerializer

        city = Municipality.objects.create(name="Cebu City")
        fish = FishSpecies.objects.create(name="bangus")
        day = datetime.date(2026, 1, 1)
        records = [
            PriceRecord.objects.create(
                fish_species=fish, municipality=city, recorded_date=day + datetime.timedelta(days=i),
                price_per_kg=Decimal("150.00"), status=PriceRecord.STATUS_PUBLISHED,
            )
            for i in range(5)
        ]
        # Corrections on the first and the last record (different groups of 2).
        for record in (records[0], records[4]):
            PriceCorrection.objects.create(
                price_record=record, previous_price=Decimal("150.00"), new_price=Decimal("160.00"), reason="Typo",
            )

        with mock.patch.object(PriceRecordListSerializer, "CORRECTIONS_BATCH", 2):
            rows = PriceRecordSerializer(PriceRecord.objects.order_by("recorded_date"), many=True).data

        counts = [len(row["corrections"]) for row in rows]
        self.assertEqual(counts, [1, 0, 0, 0, 1])
        self.assertEqual(rows[4]["corrections"][0]["new_price"], "160.00")


class SuggestionFromCostsTests(TestCase):
    """NOTE: one tap in the Profit Helper files the computed price with its costs."""

    URL = "/api/vendor-suggestions/from-costs/"
    setUp, make, api = SpoilageTests.setUp, SpoilageTests.make, SpoilageTests.api

    def costs(self, **extra):
        return {"fish_species": self.fish.pk, "kilos": "20", "buy_price": "180", "condition": "fresh",
                "costs": {"ice": "100", "transport": "120", "stall": "80"}, **extra}

    def official(self, price):
        PriceRecord.objects.create(fish_species=self.fish, municipality=self.cebu, price_per_kg=Decimal(price),
                                   recorded_date=timezone.localdate() - _timedelta(days=1), status="published")

    def test_preview_computes_but_saves_nothing(self):
        from .models import VendorPriceSuggestion
        data = self.api(self.vendors[0]).post(self.URL, self.costs(preview=True), format="json").data
        # 3,900 / 19 kg = 205.26 per kg; + 20% = 246.32 (the example in PANEL-NOTES).
        self.assertEqual(data["details"]["total_cost"], 3900)
        self.assertEqual(data["details"]["cost_per_kg"], 205.26)
        self.assertEqual(data["price"], 246.32)
        self.assertEqual(data["reason"]["category"], "own_costs")
        self.assertFalse(VendorPriceSuggestion.objects.exists())

    def test_submit_saves_price_costs_and_reason(self):
        done = self.api(self.vendors[0]).post(self.URL, self.costs(expected_price=246.32), format="json")
        self.assertEqual(done.status_code, 201, done.data)
        self.assertEqual(done.data["suggested_price"], "246.32")
        self.assertEqual(done.data["cost_details"]["costs"], {"ice": 100, "transport": 120, "stall": 80})
        self.assertTrue(done.data["cost_details"]["reason_auto"])
        self.assertEqual(done.data["municipality_name"], "Cebu City")

    def test_vendor_can_choose_another_reason(self):
        done = self.api(self.vendors[0]).post(self.URL, self.costs(expected_price=246.32, reason_category="low_catch"), format="json")
        self.assertEqual(done.data["reason_category"], "low_catch")
        self.assertFalse(done.data["cost_details"]["reason_auto"])

    def test_whole_peso_price_is_accepted(self):
        # The browser sends 240, not 240.0: 19 kg x 200 = 3,800 / 19 kg = 200; + 20% = 240.
        done = self.api(self.vendors[0]).post(self.URL, self.costs(buy_price="190", costs={}, expected_price=240), format="json")
        self.assertEqual(done.status_code, 201, done.data)

    def test_a_changed_price_is_not_saved(self):
        from .models import VendorPriceSuggestion
        done = self.api(self.vendors[0]).post(self.URL, self.costs(expected_price=200), format="json")
        self.assertEqual(done.status_code, 409)
        self.assertFalse(VendorPriceSuggestion.objects.exists())

    def test_wrong_input_and_other_roles_are_refused(self):
        api = self.api(self.vendors[0])
        for bad in ({"kilos": "0"}, {"buy_price": "NaN"}, {"costs": {"ice": "-5"}}, {"costs": {"bribe": "5"}}, {"fish_species": 99999}):
            self.assertEqual(api.post(self.URL, self.costs(preview=True, **bad), format="json").status_code, 400, bad)
        lgu = self.make("lgu", Role.objects.get_or_create(name="LGU Officer")[0])
        self.assertEqual(self.api(lgu).post(self.URL, self.costs(preview=True), format="json").status_code, 403)

    def test_costs_cannot_be_faked_in_the_normal_form(self):
        done = self.api(self.vendors[0]).post("/api/vendor-suggestions/", {
            "fish_species": self.fish.pk, "suggested_price": "500", "reason_category": "weather", "cost_details": {"price": 500}}, format="json")
        self.assertEqual(done.status_code, 201, done.data)
        self.assertIsNone(done.data["cost_details"])

    def test_reason_comes_from_the_records(self):
        from .cost_suggestion import pick_reason
        from .models import ClosedFishingSeason
        today = timezone.localdate()
        pick = lambda price: pick_reason(self.fish, self.cebu, price)["category"]  # noqa: E731
        self.official("200")
        ExternalFactor.objects.create(date=today - _timedelta(days=10), fuel_price=Decimal("60"))
        latest = ExternalFactor.objects.create(date=today, fuel_price=Decimal("61"))
        self.assertEqual(pick(246), "own_costs")   # fuel rose only 1.7%
        latest.fuel_price = Decimal("63")
        latest.save()
        self.assertEqual(pick(246), "fuel_price")  # fuel rose 5%
        self.assertEqual(pick(190), "own_costs")   # not above the official price
        season = ClosedFishingSeason.objects.create(name="Test", area="Cebu", start_month=1, start_day=1, end_month=12, end_day=31)
        season.species.add(self.fish)
        self.assertEqual(pick(246), "closed_season")
        latest.weather = "stormy"
        latest.save()
        self.assertEqual(pick(246), "weather")


class FishThumbnailTests(TestCase):
    """NOTE: small copies of fish photos for tables and the price board (api/thumbnails.py)."""

    def setUp(self):
        import tempfile
        from django.test import override_settings
        media = override_settings(MEDIA_ROOT=tempfile.mkdtemp())
        media.enable()
        self.addCleanup(media.disable)
        self.fish = FishSpecies.objects.create(name="Bangus")

    def _photo(self, size=(600, 800), mode="RGBA", name="big.png"):
        from io import BytesIO
        from PIL import Image
        from django.core.files.base import ContentFile
        buffer = BytesIO()
        Image.new(mode, size, (14, 124, 134, 200) if mode == "RGBA" else (14, 124, 134)).save(buffer, format="PNG")
        self.fish.photo.save(name, ContentFile(buffer.getvalue()), save=True)

    def _get(self, size="thumb"):
        from io import BytesIO
        from PIL import Image
        response = APIClient().get(f"/api/fish-species/{self.fish.pk}/photo/", {"size": size} if size else {})
        body = b"".join(response.streaming_content)
        return response, Image.open(BytesIO(body)), body

    def test_thumbnail_is_small_and_keeps_the_shape(self):
        self._photo()
        response, image, body = self._get()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "image/webp")
        self.assertEqual(image.size, (96, 128))  # 600 x 800 shrunk to fit 128 px, not cropped
        self.assertLess(len(body), len(self.fish.photo.read()))
        # The full photo is still sent without ?size=thumb.
        self.assertEqual(self._get(size=None)[1].size, (600, 800))

    def test_thumbnail_is_made_once_and_renewed_with_a_new_photo(self):
        from api.thumbnails import get_thumbnail
        self._photo()
        first, _ = get_thumbnail(self.fish)
        self.assertEqual(get_thumbnail(self.fish)[0], first)  # reused, not made again
        self._photo(size=(300, 200), mode="RGB", name="new.png")
        second, _ = get_thumbnail(self.fish)
        self.assertNotEqual(second, first)
        self.assertFalse(self.fish.photo.storage.exists(first))  # the old thumbnail is removed
        self.assertEqual(self._get()[1].size, (128, 85))

    def test_broken_photo_falls_back_to_the_full_file(self):
        from django.core.files.base import ContentFile
        self.fish.photo.save("broken.png", ContentFile(b"not a picture"), save=True)
        response = APIClient().get(f"/api/fish-species/{self.fish.pk}/photo/", {"size": "thumb"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(b"".join(response.streaming_content), b"not a picture")

    def test_command_makes_every_thumbnail(self):
        from io import StringIO
        from django.core.management import call_command
        self._photo()
        out = StringIO()
        call_command("make_fish_thumbnails", stdout=out)
        self.assertIn("1 thumbnail ready", out.getvalue())


class PossibleDuplicateTests(StallSampleTests):
    """NOTE: possible duplicates warn but never block, and scientific names decide."""

    def test_alias_of_another_fish_is_named_and_saved(self):
        FishSpecies.objects.create(name="Hinok", aliases=["Timbongan"])
        response = self.client.post("/api/fish-species/", {"name": "Timbungan"}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertIn('Hinok (other name "Timbongan")', response.data["duplicate_warning"])

    def test_different_genus_is_not_a_duplicate(self):
        from api.species_tools import possible_duplicate, similar_pairs
        a = FishSpecies.objects.create(name="Bariles", scientific_name="Thunnus albacares")
        b = FishSpecies.objects.create(name="Barilis", scientific_name="Katsuwonus pelamis")
        self.assertIsNone(possible_duplicate("Barilis", "Katsuwonus pelamis", [a]))
        self.assertEqual(similar_pairs([a, b]), [])
        response = self.client.patch(f"/api/fish-species/{b.pk}/", {"name": "Barilis"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("duplicate_warning", response.data)

    def test_same_scientific_name_is_a_hint(self):
        FishSpecies.objects.create(name="Danggit", scientific_name="Siganus canaliculatus")
        response = self.client.post("/api/fish-species/", {"name": "Samaral", "scientific_name": "Siganus canaliculatus"}, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertIn("same scientific name", response.data["duplicate_warning"])

    def test_exact_same_name_is_still_refused(self):
        FishSpecies.objects.create(name="Bangus")
        self.assertEqual(self.client.post("/api/fish-species/", {"name": "bangus"}, format="json").status_code, 400)


class DuplicateEvidenceTests(StallSampleTests):
    """NOTE: Duplicate names shows common-name and scientific-name evidence separately."""

    def _pairs(self):
        return {frozenset((p["keep"]["name"], p["other"]["name"])): p
                for p in self.client.get("/api/fish-species/similar-names/").data}

    def test_same_scientific_name_is_found_even_with_different_names(self):
        FishSpecies.objects.create(name="Mamsa", scientific_name="Caranx ignobilis")
        FishSpecies.objects.create(name="Talakitok", scientific_name="Caranx ignobillis")  # spelling slip
        pair = self._pairs()[frozenset(("Mamsa", "Talakitok"))]
        sci = next(e for e in pair["evidence"] if e["topic"] == "Scientific name")
        self.assertEqual((sci["level"], pair["confidence"]), ("Nearly the same", "medium"))
        self.assertFalse(pair["auto_merge"])  # different local names: a person decides
        self.assertEqual(self.client.post("/api/fish-species/merge-likely/", {}, format="json").data["merged"], [])

    def test_other_name_is_explained_and_no_spelling_rule_text(self):
        FishSpecies.objects.create(name="Bodboron")
        FishSpecies.objects.create(name="Matambaka", aliases=["Budburon"])
        pair = self._pairs()[frozenset(("Bodboron", "Matambaka"))]
        common = pair["evidence"][0]
        # A saved other name is not proof: rated "Check", never "Very likely", and left out of "Merge all".
        self.assertEqual(common["level"], "Saved name")
        self.assertIn('Matambaka has "Budburon" saved as another name', common["text"])
        self.assertEqual((pair["confidence"], pair["auto_merge"]), ("medium", False))
        text = str(pair["evidence"])
        self.assertNotIn("spelling rules", text)
        self.assertNotIn("Never priced", text)

    def test_different_species_rates_low(self):
        FishSpecies.objects.create(name="Mamsa", scientific_name="Caranx ignobilis")
        FishSpecies.objects.create(name="Mamsah", scientific_name="Caranx sexfasciatus")
        pair = self._pairs()[frozenset(("Mamsa", "Mamsah"))]
        self.assertEqual(pair["confidence"], "low")


class RememberMeTests(TestCase):
    """NOTE: "Remember me for 7 days" logs in again without the password."""

    setUp, make, api = SpoilageTests.setUp, SpoilageTests.make, SpoilageTests.api
    URL = "/api/auth/remembered-login/"

    def login(self, **extra):
        return APIClient().post("/api/auth/login/", {"username": "v0", "password": "TestPass123!", **extra}, format="json").data

    def again(self, key, **extra):
        return APIClient().post(self.URL, {"key": key, **extra}, format="json")

    def test_only_when_ticked(self):
        self.assertNotIn("remember_key", self.login())
        self.assertIn("remember_key", self.login(remember=True))

    def test_continue_after_logout_and_after_idle(self):
        first = self.login(remember=True)
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {first['token']}")
        client.post("/api/auth/logout/")
        again = self.again(first["remember_key"])
        self.assertEqual(again.status_code, 200, again.data)
        self.assertEqual(again.data["user"]["username"], "v0")
        # Idle for a day: the session ends, the device is still remembered.
        TokenActivity.objects.update(last_seen=timezone.now() - _timedelta(days=1))
        client.credentials(HTTP_AUTHORIZATION=f"Token {again.data['token']}")
        self.assertEqual(client.get("/api/auth/me/").status_code, 401)
        self.assertEqual(self.again(first["remember_key"]).status_code, 200)

    def test_ends_after_seven_days(self):
        from .models import RememberedDevice
        key = self.login(remember=True)["remember_key"]
        left = RememberedDevice.objects.get().expires_at - timezone.now()
        self.assertTrue(_timedelta(days=6, hours=23) < left <= _timedelta(days=7))
        RememberedDevice.objects.update(expires_at=timezone.now())
        self.assertEqual(self.again(key).status_code, 401)

    def test_key_is_not_stored_and_wrong_keys_fail(self):
        from .models import RememberedDevice
        key = self.login(remember=True)["remember_key"]
        self.assertNotEqual(RememberedDevice.objects.get().key_hash, key)
        for bad in ("", "wrong", None, 5, {"a": 1}, RememberedDevice.objects.get().key_hash):
            self.assertEqual(self.again(bad).status_code, 401)

    def test_forget_password_change_and_disabled_account_stop_it(self):
        key = self.login(remember=True)["remember_key"]
        self.again(key, forget=True)
        self.assertEqual(self.again(key).status_code, 401)

        data = self.login(remember=True)
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Token {data['token']}")
        changed = client.post("/api/auth/change-password/", {"current_password": "TestPass123!", "new_password": "NewPass456!x"}, format="json")
        self.assertEqual(changed.status_code, 200, changed.data)
        self.assertEqual(self.again(data["remember_key"]).status_code, 401)

        user = self.vendors[0]
        user.set_password("TestPass123!")
        user.save()
        key = self.login(remember=True)["remember_key"]
        UserProfile.objects.filter(user=user).update(is_active=False)
        self.assertEqual(self.again(key).status_code, 401)


class AutoMergeNamesTests(TestCase):
    """NOTE: clear double names are merged automatically; unclear ones wait; every merge can be undone."""

    def setUp(self):
        self.client = APIClient()
        self.place = Municipality.objects.create(name="Merge City", province="Cebu")
        role, _ = Role.objects.get_or_create(name="LGU Officer")
        self.officer = User.objects.create_user("mergeofficer", password="TestPass123!")
        UserProfile.objects.create(user=self.officer, role=role, account_status="approved", municipality=self.place, is_active=True)
        FishSpecies.objects.all().delete()
        self.keep = FishSpecies.objects.create(name="Anduhaw")
        self.other = FishSpecies.objects.create(name="Andohaw", scientific_name="Rastrelliger kanagurta")
        self.prices(self.keep, 160, 1, 2, 3)

    def prices(self, fish, price, *days):
        for d in days:
            PriceRecord.objects.create(fish_species=fish, municipality=self.place, price_per_kg=Decimal(price),
                                       recorded_date=datetime.date(2026, 1, d), status="published")

    def login(self):
        r = self.client.post("/api/auth/login/", {"username": "mergeofficer", "password": "TestPass123!"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {r.data['token']}")

    def names(self):
        return sorted(FishSpecies.objects.values_list("name", flat=True))

    def test_login_merges_and_undo_puts_everything_back(self):
        from .models import FishMerge, LeftoverRecord
        self.prices(self.other, 158, 4)
        LeftoverRecord.objects.create(user=self.officer, fish_species=self.other, date=datetime.date(2026, 1, 4),
                                      kg_bought=Decimal("10"), kg_left=Decimal("1"))
        old_id = self.other.pk
        self.login()
        self.assertEqual(self.names(), ["Anduhaw"])
        self.keep.refresh_from_db()
        self.assertIn("Andohaw", self.keep.aliases)
        self.assertEqual(self.keep.price_records.count(), 4)
        self.assertEqual(self.keep.leftover_records.count(), 1)
        self.assertEqual(ActivityLog.objects.get(action="merged").actor_role, "System")
        listed = self.client.get("/api/fish-species/merges/").data
        self.assertTrue(listed["merges"][0]["automatic"])
        self.assertEqual(listed["merges"][0]["cannot_undo"], "")
        self.prices(self.keep, 161, 5)  # added after the merge: stays with the kept fish

        undo = f"/api/fish-species/merges/{FishMerge.objects.get().pk}/undo/"
        self.assertEqual(self.client.post(undo).status_code, 200)
        back = FishSpecies.objects.get(name="Andohaw")
        self.keep.refresh_from_db()
        self.assertEqual((back.pk, back.scientific_name), (old_id, "Rastrelliger kanagurta"))
        self.assertEqual((back.price_records.count(), back.leftover_records.count()), (1, 1))
        self.assertEqual(self.keep.price_records.count(), 4)
        self.assertEqual((self.keep.aliases, self.keep.scientific_name), ([], ""))
        self.assertEqual(self.client.post(undo).status_code, 400)  # only once
        # The person's decision is remembered: not merged and not suggested again.
        self.login()
        self.assertEqual(self.names(), ["Andohaw", "Anduhaw"])
        self.assertEqual(self.client.get("/api/fish-species/similar-names/").data, [])

    def test_unclear_pairs_are_left_for_a_person(self):
        from .fish_merge import auto_merge_names
        self.assertEqual(auto_merge_names(), [])           # Andohaw has no prices to compare
        self.prices(self.other, 90, 4)
        self.assertEqual(auto_merge_names(), [])           # prices too far apart (56% alike)
        PriceRecord.objects.filter(fish_species=self.other).delete()
        self.prices(self.other, 158, 3)
        self.assertEqual(auto_merge_names(), [])           # both priced on January 3
        PriceRecord.objects.filter(fish_species=self.other).delete()
        self.prices(self.other, 158, 4)
        FishSpecies.objects.filter(pk=self.keep.pk).update(scientific_name="Decapterus macrosoma")
        self.assertEqual(auto_merge_names(), [])           # another scientific name
        self.assertEqual(self.names(), ["Andohaw", "Anduhaw"])

    def test_three_spellings_become_one_and_switch_off(self):
        from .fish_merge import auto_merge_names
        from .models import SystemSetting
        self.prices(self.other, 158, 4)
        third = FishSpecies.objects.create(name="Anduhao")
        self.prices(third, 162, 5)
        settings_row = SystemSetting.load()
        settings_row.auto_merge_names_enabled = False
        settings_row.save()
        self.assertEqual(auto_merge_names(), [])
        settings_row.auto_merge_names_enabled = True
        settings_row.save()
        self.assertEqual(len(auto_merge_names()), 2)
        self.assertEqual(self.names(), ["Anduhaw"])

    def test_vendors_cannot_see_or_undo_merges(self):
        role, _ = Role.objects.get_or_create(name="Fish Vendor")
        vendor = User.objects.create_user("mergevendor", password="TestPass123!")
        UserProfile.objects.create(user=vendor, role=role, account_status="approved", municipality=self.place)
        self.client.force_authenticate(vendor)
        self.assertEqual(self.client.get("/api/fish-species/merges/").status_code, 403)
        self.assertEqual(self.client.post("/api/fish-species/merges/1/undo/").status_code, 403)

    def test_a_merge_is_remembered(self):
        """Merged by hand once: added again, it goes to the same fish without comparing prices."""
        self.client.force_authenticate(self.officer)
        self.client.post(f"/api/fish-species/{self.other.pk}/merge/", {"into": self.keep.pk}, format="json")
        again = self.client.post("/api/fish-species/", {"name": "andohaw"}, format="json")
        self.assertEqual((again.status_code, again.data["id"]), (200, self.keep.pk))
        self.assertTrue(again.data["already_merged"])
        self.assertEqual(self.names(), ["Anduhaw"])
        # Added another way (e.g. a command): merged at the next login.
        FishSpecies.objects.create(name="Andohaw")
        self.login()
        self.assertEqual(self.names(), ["Anduhaw"])
        # The other name removed by hand: forgotten.
        FishSpecies.objects.filter(pk=self.keep.pk).update(aliases=[])
        self.client.post("/api/fish-species/", {"name": "Andohaw"}, format="json")
        self.assertEqual(self.names(), ["Andohaw", "Anduhaw"])

    def test_not_the_same_fish_is_remembered(self):
        self.client.force_authenticate(self.officer)
        sci = "Selar crumenophthalmus"
        a = FishSpecies.objects.create(name="Bodboron", scientific_name=sci, aliases=["Matambaka", "Budburon"])
        b = FishSpecies.objects.create(name="Matambaka", scientific_name=sci)
        listed = lambda: [p for p in self.client.get("/api/fish-species/similar-names/").data
                          if "Bodboron" in (p["keep"]["name"], p["other"]["name"])]
        self.assertEqual(listed()[0]["confidence"], "medium")
        done = self.client.post("/api/fish-species/not-same/", {"a": a.pk, "b": b.pk}, format="json")
        self.assertEqual(done.status_code, 200, done.data)
        self.assertIn("one is probably wrong", done.data["message"])
        a.refresh_from_db()
        self.assertEqual(a.aliases, ["Budburon"])
        self.assertEqual(listed(), [])
        self.assertEqual(self.client.post("/api/fish-species/not-same/", {"a": a.pk, "b": a.pk}, format="json").status_code, 400)

    def test_not_fish_is_listed_but_never_removed(self):
        self.client.force_authenticate(self.officer)
        r = self.client.post("/api/fish-species/", {"name": "Pusit"}, format="json")
        self.assertIn("may not be a fish", r.data["duplicate_warning"])
        data = self.client.get("/api/fish-species/merges/").data
        self.assertEqual((data["not_fish"], data["not_fish_names"]), (1, ["Pusit"]))
        self.login()
        self.assertIn("Pusit", self.names())

    def test_starter_list_does_not_bring_back_a_merged_name(self):
        from io import StringIO
        from django.core.management import call_command
        FishSpecies.objects.create(name="Bolinao", aliases=["Dilis"])
        call_command("load_fish_species", stdout=StringIO())
        self.assertNotIn("Dilis", self.names())


class PriceWithoutVendorsTests(TestCase):
    """NOTE: where the price comes from when there is no history or only a few vendors."""

    setUp, make, api = SpoilageTests.setUp, SpoilageTests.make, SpoilageTests.api

    def rows(self):
        officer = getattr(self, "officer", None)
        if officer is None:
            officer = self.officer = self.make("canvasser", Role.objects.get_or_create(name="LGU Officer")[0])
        data = self.api(officer).get("/api/price-recommendations/").data["results"]
        return next(r for r in data if r["fish_id"] == self.fish.pk)

    def suggest(self, vendor, price):
        from .models import VendorPriceSuggestion
        return VendorPriceSuggestion.objects.create(vendor=vendor, fish_species=self.fish, municipality=self.cebu,
                                                    suggested_price=Decimal(price), reason_category="fuel_price")

    def test_each_source_in_order(self):
        from .reason_mining import auto_publish
        row = self.rows()
        self.assertEqual((row["price_from"], row["recommended_price"]), ("none", None))
        self.suggest(self.vendors[0], "240")
        self.suggest(self.vendors[1], "250")
        row = self.rows()
        self.assertEqual((row["price_from"], row["recommended_price"], row["vendor_weight"]), ("vendors_check", 245.0, 0.0))
        self.assertEqual({s["price"] for s in row["suggesters"]}, {240.0, 250.0})
        self.assertEqual(auto_publish(self.fish, self.cebu), "")  # a few vendors never publish by themselves
        PriceRecord.objects.create(fish_species=self.fish, municipality=self.cebu, price_per_kg=Decimal("200"),
                                   recorded_date=timezone.localdate() - _timedelta(days=20), status="published")
        row = self.rows()
        self.assertEqual((row["price_from"], row["recommended_price"], row["history_age_days"]), ("history", 200.0, 20))

    def test_lgu_enters_a_first_price_from_the_market(self):
        self.rows()
        url, body = "/api/price-recommendations/publish/", {"fish_species": self.fish.pk}
        self.assertEqual(self.api(self.officer).post(url, body, format="json").status_code, 400)
        done = self.api(self.officer).post(url, {**body, "price_per_kg": "180", "reason_category": "market_canvass",
                                                 "reason": "Five stalls at Pasil sold it at 175 to 185 today."}, format="json")
        self.assertEqual(done.status_code, 201, done.data)
        self.assertIn("Entered by the LGU at ₱180", PriceRecord.objects.get(pk=done.data["id"]).remarks)

    def test_vendor_management_sends_the_profile(self):
        from .models import FishVendorVerification
        self.rows()
        check = FishVendorVerification.objects.create(profile=self.vendors[0].aquatimbang_profile, market_name="Pasil", stall_number="7")
        check.species_sold.add(self.fish)
        row = next(v for v in self.api(self.officer).get("/api/auth/fisherfolk/").data if v["id"] == self.vendors[0].pk)
        self.assertEqual((row["has_photo"], row["has_stall_photo"], row["species_sold"]), (False, False, ["Alumahan"]))


class PublishAllTests(TestCase):
    """NOTE: one button publishes the normal prices; unusual ones need a person."""

    setUp, make, api = SpoilageTests.setUp, SpoilageTests.make, SpoilageTests.api
    URL = "/api/price-recommendations/"

    def price(self, name, *prices, days_ago=1):
        """prices: newest first."""
        fish = FishSpecies.objects.get_or_create(name=name)[0]
        for i, p in enumerate(prices):
            PriceRecord.objects.create(fish_species=fish, municipality=self.cebu, price_per_kg=Decimal(p), status="published",
                                       recorded_date=timezone.localdate() - _timedelta(days=days_ago + i))
        return fish

    def test_only_normal_and_ticked_old_prices_are_published(self):
        from .models import VendorPriceSuggestion
        officer = self.make("bulk", Role.objects.get_or_create(name="LGU Officer")[0])
        normal = self.price("Bangus", "200", "198", "202")
        old = self.price("Tilapia", "150", "150", days_ago=20)
        jump = self.price("Tulingan", "300", "200", "200")
        disputed = self.price("Tamban", "100", "100")
        VendorPriceSuggestion.objects.create(vendor=self.vendors[0], fish_species=disputed, municipality=self.cebu,
                                             suggested_price=Decimal("140"), reason_category="fuel_price")
        client = self.api(officer)
        rows = {r["fish_name"]: r for r in client.get(self.URL).data["results"]}
        self.assertEqual({n: r["publish_status"] for n, r in rows.items()},
                         {"Bangus": "normal", "Tilapia": "old", "Tulingan": "check", "Tamban": "check", "Alumahan": "none"})
        items = [{"fish_species": r["fish_id"], "price": r["recommended_price"] or 1} for r in rows.values()]
        done = client.post(self.URL + "publish-all/", {"items": items}, format="json")
        self.assertEqual(done.status_code, 201, done.data)
        self.assertEqual({p["fish"] for p in done.data["published"]}, {"Bangus", "Tilapia"})
        today = PriceRecord.objects.filter(recorded_date=timezone.localdate(), status="published")
        self.assertEqual({r.fish_species_id for r in today}, {normal.pk, old.pk})
        self.assertFalse(today.filter(fish_species=jump).exists())
        # Pressing it twice never publishes the same fish twice.
        again = client.post(self.URL + "publish-all/", {"items": items}, format="json")
        self.assertEqual((again.status_code, again.data["published"]), (200, []))
        self.assertEqual(today.count(), 2)

    def test_a_price_that_changed_and_other_roles_are_refused(self):
        fish = self.price("Bangus", "200")
        body = {"items": [{"fish_species": fish.pk, "price": 190}]}
        self.assertEqual(self.api(self.vendors[0]).post(self.URL + "publish-all/", body, format="json").status_code, 403)
        client = self.api(self.make("bulk", Role.objects.get_or_create(name="LGU Officer")[0]))
        self.assertIn("just changed", client.post(self.URL + "publish-all/", body, format="json").data["skipped"][0]["reason"])
        for bad in ({}, {"items": []}, {"items": [{"fish_species": "x"}]}):
            self.assertEqual(client.post(self.URL + "publish-all/", bad, format="json").status_code, 400)


class RegistrationCheckTests(TestCase):
    """NOTE: the system checks files and duplicates before the officer does."""

    setUp, make, api = SpoilageTests.setUp, SpoilageTests.make, SpoilageTests.api

    def picture(self, seed, size=(640, 480), quality=90):
        import random
        from io import BytesIO
        from PIL import Image
        from django.core.files.base import ContentFile
        dots = random.Random(seed)
        small = Image.new("L", (12, 9))
        small.putdata([dots.randrange(256) for _ in range(108)])
        out = BytesIO()
        small.resize((640, 480), Image.BICUBIC).resize(size).convert("RGB").save(out, "JPEG", quality=quality)
        return ContentFile(out.getvalue(), name=f"{seed}.jpg")

    def vendor(self, username, first, last, phone, stall, face, stall_photo, municipality=None, pending=True):
        from .models import FishVendorVerification
        user = self.make(username)
        User.objects.filter(pk=user.pk).update(first_name=first, last_name=last)
        profile = user.aquatimbang_profile
        profile.contact_number, profile.profile_photo = phone, face
        if municipality:
            profile.municipality = municipality
        if pending:
            profile.account_status, profile.is_active = "pending", False
        profile.save()
        FishVendorVerification.objects.create(profile=profile, market_name="Pasil", stall_number=stall, stall_photo=stall_photo)
        return user

    def looks(self, client, user):
        row = next(r for r in client.get("/api/auth/users/pending/").data["results"] if r["id"] == user.pk)
        return {c["key"]: c["text"] for c in row["verification"]["checks"] if c["status"] == "look"}

    def test_checks(self):
        import tempfile
        from .models import ActivityLog, FileCheck, Market
        with tempfile.TemporaryDirectory() as folder, self.settings(MEDIA_ROOT=folder):
            Market.objects.get_or_create(name="Pasil Fish Market", municipality=self.cebu)
            mandaue = Municipality.objects.create(name="Mandaue City", province="Cebu")
            client = self.api(self.make("checker", Role.objects.get_or_create(name="LGU Officer")[0]))
            clean = self.vendor("clean", "Ana", "Cruz", "09170000001", "1", self.picture(1), self.picture(2))
            self.assertEqual(set(self.looks(client, clean)), {"permit"})  # only: no permit uploaded
            read_once = FileCheck.objects.count()
            self.looks(client, clean)
            self.assertEqual(FileCheck.objects.count(), read_once)

            self.vendor("first", "Maria", "Santos", "0917 555 0101", "A-15", self.picture(3), self.picture(4), pending=False)
            self.vendor("far", "Jose", "Reyes", "0917 555 0199", "9", self.picture(7), self.picture(8), municipality=mandaue, pending=False)
            # Same person again: name in another order, +63 number, same stall, stall photo resized.
            copy = self.vendor("second", "Santos", "MARIA", "+63 917 555 0101", "a15", self.picture(5), self.picture(4, (500, 375), 60))
            found = self.looks(client, copy)
            self.assertEqual(set(found), {"permit", "same_photo", "person", "stall"})
            self.assertIn("Same name and contact number as Maria Santos (@first), approved", found["person"])
            # A match in another municipality is told without the name.
            other = self.vendor("third", "Lito", "Go", "09175550199", "3", self.picture(9, (100, 80)), self.picture(9))
            found = self.looks(client, other)
            self.assertIn("another account (Mandaue City)", found["person"])
            self.assertNotIn("Jose", str(found))
            self.assertIn("very small", found["profilephoto"])
            self.assertIn("same picture", found["same_photo"])

            done = client.post(f"/api/auth/users/{copy.pk}/approve/", {"verification_confirmed": True}, format="json")
            self.assertEqual(done.status_code, 200, done.data)
            log = ActivityLog.objects.get(action="approved", target_id=copy.pk)
            self.assertTrue(any("Same stall" in t for t in log.details["system_check"]))


class EndOfDayAutofillTests(TestCase):
    """NOTE: the Profit Helper's kilos are remembered, so only the kilos left are asked."""

    setUp, make, api = SpoilageTests.setUp, SpoilageTests.make, SpoilageTests.api
    PENDING = "/api/leftover-records/pending/"

    def compute(self, kilos, condition="fresh"):
        return self.api(self.vendors[0]).post("/api/vendor-suggestions/from-costs/", {
            "fish_species": self.fish.pk, "kilos": kilos, "buy_price": "100", "condition": condition, "preview": True}, format="json")

    def test_latest_batch_is_offered_until_recorded(self):
        client = self.api(self.vendors[0])
        self.assertEqual(client.get(self.PENDING).data, [])
        self.compute("5")
        self.compute("50", "fair")
        rows = client.get(self.PENDING).data
        self.assertEqual([(r["fish_name"], r["kg_bought"], r["condition"], r["is_today"]) for r in rows], [("Alumahan", 50.0, "fair", True)])
        self.assertEqual(self.api(self.vendors[1]).get(self.PENDING).data, [])  # private to the vendor
        saved = client.post("/api/leftover-records/", {"fish_species": self.fish.pk, "condition": "fair", "kg_bought": rows[0]["kg_bought"],
                                                       "kg_left": "0", "date": str(rows[0]["date"])}, format="json")
        self.assertEqual(saved.status_code, 201, saved.data)
        self.assertEqual(client.get(self.PENDING).data, [])
        lgu = self.make("lgu_eod", Role.objects.get_or_create(name="LGU Officer")[0])
        self.assertEqual(self.api(lgu).get(self.PENDING).status_code, 403)

    def test_yesterday_is_kept_older_is_removed_and_merge_keeps_the_batch(self):
        from .fish_merge import merge_fish
        from .models import DailyBatch
        today = timezone.localdate()
        for days in (1, 2, 9):
            DailyBatch.objects.create(user=self.vendors[0], fish_species=self.fish, date=today - _timedelta(days=days), kg_bought=10)
        self.compute("20")
        client = self.api(self.vendors[0])
        self.assertEqual([(r["kg_bought"], r["is_today"]) for r in client.get(self.PENDING).data], [(20.0, True), (10.0, False)])
        self.assertEqual(DailyBatch.objects.count(), 2)
        other = FishSpecies.objects.create(name="Alumahang Dagat")
        DailyBatch.objects.create(user=self.vendors[0], fish_species=other, date=today, kg_bought=7)
        merge_fish(self.fish, other)
        self.assertEqual([(r["fish_name"], r["kg_bought"]) for r in client.get(self.PENDING).data],
                         [("Alumahang Dagat", 7.0), ("Alumahang Dagat", 10.0)])


class PriceAlertTests(TestCase):
    """NOTE: a vendor is told when a fish they sell changes price a lot."""

    setUp, make, api = SpoilageTests.setUp, SpoilageTests.make, SpoilageTests.api

    def price(self, fish, days_ago, amount, **extra):
        return PriceRecord.objects.create(**{"fish_species": fish, "municipality": self.cebu, "price_per_kg": Decimal(amount), "status": "published",
                                             "recorded_date": timezone.localdate() - _timedelta(days=days_ago), **extra})

    def alerts(self, user=None):
        response = self.api(user or self.vendors[0]).get("/api/price-alerts/")
        self.assertEqual(response.status_code, 200)
        return [(a["fish_name"], a["from_price"], a["price"], a["percent"]) for a in response.data["results"]]

    def test_slow_and_sudden_changes(self):
        from datetime import date
        from .price_alerts import find_changes
        days = [date(2026, 1, d) for d in range(1, 8)]
        found = find_changes(list(zip(days, [200, 210, 220, 228, 230, 228, 180])), 12)
        self.assertEqual([(c["from_price"], c["price"], c["percent"]) for c in found], [(200, 228, 14.0), (228, 180, -21.1)])
        self.assertEqual(find_changes(list(zip(days, [200, 205, 198, 203])), 12), [])

    def test_only_own_fish_published_and_recent(self):
        from .models import FishVendorVerification, Market
        check = FishVendorVerification.objects.create(profile=self.vendors[0].aquatimbang_profile, market_name="Pasil", stall_number="1")
        other, old = FishSpecies.objects.create(name="Bangus"), FishSpecies.objects.create(name="Tilapia")
        check.species_sold.add(self.fish, old)
        pasil = Market.objects.create(name="Pasil Fish Market", municipality=self.cebu)
        self.price(self.fish, 3, "200")
        self.price(other, 3, "100"), self.price(other, 1, "150")
        self.price(old, 20, "100"), self.price(old, 12, "150")
        self.price(self.fish, 2, "400", status="rejected")
        self.assertEqual(self.alerts(), [])
        # The older price had no market; it still counts for the usual market.
        rise = self.price(self.fish, 0, "236", market=pasil)
        self.assertEqual(self.alerts(), [("Alumahan", 200.0, 236.0, 18.0)])
        self.assertEqual(self.alerts(self.vendors[1]), [])  # has not chosen any fish
        PriceRecord.objects.filter(pk=rise.pk).update(status="withdrawn")
        self.assertEqual(self.alerts(), [])
        lgu = self.make("lgu_alert", Role.objects.get_or_create(name="LGU Officer")[0])
        self.assertEqual(self.api(lgu).get("/api/price-alerts/").status_code, 403)


class AutoReportTests(TestCase):
    """NOTE: weekly and monthly reports are made by the system."""

    setUp, make, api = SpoilageTests.setUp, SpoilageTests.make, SpoilageTests.api

    def price(self, fish, day, amount, status="published"):
        PriceRecord.objects.create(fish_species=fish, municipality=self.cebu, price_per_kg=Decimal(amount), recorded_date=day, status=status)

    def test_periods(self):
        from datetime import date
        from .auto_reports import finished_periods, period_label
        periods = finished_periods(date(2027, 1, 1))  # a Friday
        self.assertEqual(periods[0], ("weekly", date(2026, 12, 21), date(2026, 12, 27)))
        self.assertEqual(periods[4:6], [("monthly", date(2026, 12, 1), date(2026, 12, 31)), ("monthly", date(2026, 11, 1), date(2026, 11, 30))])
        self.assertEqual(period_label(*periods[0]), "Dec 21 – Dec 27, 2026")
        self.assertEqual(period_label("weekly", date(2026, 12, 28), date(2027, 1, 3)), "Dec 28, 2026 – Jan 3, 2027")
        self.assertEqual(finished_periods(date(2026, 12, 28))[0][1], date(2026, 12, 21))  # on Monday the week before is finished

    def test_numbers(self):
        from datetime import date
        from .auto_reports import build
        new, down = FishSpecies.objects.create(name="Bangus"), FishSpecies.objects.create(name="Tilapia")
        for day, amount in ((21, "210"), (27, "230"), (14, "200"), (20, "200")):
            self.price(self.fish, date(2026, 12, day), amount)
        self.price(self.fish, date(2026, 12, 22), "900", "rejected")
        self.price(new, date(2026, 12, 23), "150")
        self.price(down, date(2026, 12, 15), "100"), self.price(down, date(2026, 12, 24), "95")
        data = build("weekly", date(2026, 12, 21), date(2026, 12, 27))
        rows = {f["fish"]: f for f in data["fish"]}
        self.assertEqual((rows["Alumahan"]["average"], rows["Alumahan"]["lowest"], rows["Alumahan"]["highest"], rows["Alumahan"]["change_percent"]), (220, 210, 230, 10.0))
        self.assertIsNone(rows["Bangus"]["change_percent"])
        self.assertEqual((data["price_count"], data["fish_count"], data["compared_count"], data["overall_change_percent"]), (4, 3, 2, 2.5))
        self.assertEqual((data["biggest_rise"]["fish"], data["biggest_fall"]["fish"]), ("Alumahan", "Tilapia"))

    def test_made_once_kept_and_updated_on_request(self):
        from .auto_reports import finished_periods
        from .models import AutoReport
        admin = self.make("report_admin", Role.objects.get_or_create(name="Administrator")[0])
        self.assertEqual(self.api(self.vendors[0]).get("/api/auto-reports/").status_code, 403)
        done = APIClient().post("/api/auth/login/", {"username": "v0", "password": "TestPass123!"}, format="json")
        self.assertEqual(done.status_code, 200)
        self.assertEqual(AutoReport.objects.count(), 7)  # made at login, 4 weeks and 3 months
        client = self.api(admin)
        report = next(r for r in client.get("/api/auto-reports/").data if r["kind"] == "weekly")
        self.price(self.fish, finished_periods(timezone.localdate())[0][1], "200")  # a late price
        again = {r["id"]: r for r in client.get("/api/auto-reports/").data}
        self.assertEqual((len(again), again[report["id"]]["data"]["price_count"]), (7, 0))
        updated = client.post(f"/api/auto-reports/{report['id']}/refresh/")
        self.assertEqual((updated.status_code, updated.data["data"]["price_count"]), (200, 1))


class NeedsAttentionTests(TestCase):
    """NOTE: the Administrator's list shows only what needs a person."""

    setUp, make, api = SpoilageTests.setUp, SpoilageTests.make, SpoilageTests.api

    def found(self):
        from .attention import find_items
        return {i["key"]: i for i in find_items()}

    def test_nothing_when_all_is_well(self):
        from datetime import timedelta
        from .models import ExternalFactor, LoginLockout, VendorPriceSuggestion
        today = timezone.localdate()
        self.make("att_lgu", Role.objects.get_or_create(name="LGU Officer")[0])
        PriceRecord.objects.create(fish_species=self.fish, municipality=self.cebu, price_per_kg=200, recorded_date=today - timedelta(days=7), status="published")
        ExternalFactor.objects.create(date=today, fuel_price=60, weather="sunny")
        # Still on time: the LGU has 3 days to review.
        VendorPriceSuggestion.objects.create(vendor=self.vendors[0], fish_species=self.fish, municipality=self.cebu, suggested_price=200)
        self.assertEqual(self.found(), {})

    def test_what_is_listed(self):
        from datetime import timedelta
        from .models import ExternalFactor, LoginLockout, VendorPriceSuggestion
        now, today = timezone.now(), timezone.localdate()
        PriceRecord.objects.create(fish_species=self.fish, municipality=self.cebu, price_per_kg=200, recorded_date=today - timedelta(days=8), status="published")
        PriceRecord.objects.create(fish_species=self.fish, municipality=self.cebu, price_per_kg=900, recorded_date=today, status="flagged")
        late = PriceRecord.objects.create(fish_species=self.fish, municipality=self.cebu, price_per_kg=210, recorded_date=today - timedelta(days=5), status="pending")
        PriceRecord.objects.filter(pk=late.pk).update(created_at=now - timedelta(days=5))
        suggestion = VendorPriceSuggestion.objects.create(vendor=self.vendors[0], fish_species=self.fish, municipality=self.cebu, suggested_price=200)
        VendorPriceSuggestion.objects.filter(pk=suggestion.pk).update(created_at=now - timedelta(days=4))
        UserProfile.objects.filter(user=self.vendors[1]).update(account_status="pending", is_active=False, created_at=now - timedelta(days=6))
        ExternalFactor.objects.create(date=today - timedelta(days=10), fuel_price=60, weather="sunny")
        LoginLockout.objects.create(username="someone", failed_attempts=5, locked_until=now + timedelta(minutes=5))
        found = self.found()
        self.assertEqual(set(found), {"registrations", "flagged", "late-prices", "late-suggestions", "old-prices", "no-officer", "fuel", "weather", "locked"})
        self.assertEqual({k for k, i in found.items() if i["urgent"]}, {"registrations", "late-prices", "late-suggestions", "no-officer"})
        self.assertEqual((found["registrations"]["title"], found["registrations"]["detail"]), ("1 account waiting for approval", "Oldest: 6 days. Cebu City (1)"))
        self.assertIn("Cebu City (8 days old)", found["old-prices"]["detail"])
        self.assertIn("10 days old", found["fuel"]["title"])
        # A fuel price the system copied forward does not count as a new one.
        ExternalFactor.objects.create(date=today, fuel_price=60, weather="sunny", auto_filled=True)
        found = self.found()
        self.assertIn("fuel", found)
        self.assertNotIn("weather", found)

    def test_administrator_only_urgent_first(self):
        admin = self.make("att_admin", Role.objects.get_or_create(name="Administrator")[0])
        self.assertEqual(self.api(self.vendors[0]).get("/api/needs-attention/").status_code, 403)
        rows = self.api(admin).get("/api/needs-attention/")
        self.assertEqual((rows.status_code, rows.data[0]["key"]), (200, "no-officer"))


class BackupTests(TransactionTestCase):
    """NOTE: a backup is complete, has no login keys, and can be put back."""

    def setUp(self):
        import tempfile
        from pathlib import Path
        from django.test import override_settings
        from .models import RememberedDevice
        self.root = Path(tempfile.mkdtemp())
        changed = override_settings(BACKUP_ROOT=self.root / "backups")
        changed.enable()
        self.addCleanup(changed.disable)
        cebu = Municipality.objects.create(name="Backup City")
        self.admin = User.objects.create_user("backup_admin", password="TestPass123!")
        UserProfile.objects.create(
            user=self.admin, role=Role.objects.get_or_create(name="Administrator")[0], municipality=cebu,
            account_status="approved", is_active=True)
        PriceRecord.objects.create(
            fish_species=FishSpecies.objects.create(name="Backupfish"), municipality=cebu, price_per_kg=200,
            recorded_date=timezone.localdate(), status="published")
        Token.objects.create(user=self.admin)
        RememberedDevice.objects.create(user=self.admin, key_hash="k" * 64, expires_at=timezone.now())
        self.client = APIClient()
        self.client.force_authenticate(self.admin)

    def opened(self, packed):
        import gzip, sqlite3
        plain = self.root / "opened.sqlite3"
        plain.write_bytes(gzip.decompress(packed))
        return plain, sqlite3.connect(plain)

    def test_backup_download_and_restore(self):
        import sqlite3
        from .backups import BackupError, find, restore_sqlite, save_current_sqlite
        made = self.client.post("/api/backups/")
        self.assertEqual((made.status_code, len(made.data["backups"]), made.data["error"]), (200, 1, ""))
        name = made.data["backups"][0]["name"]
        url = f"/api/backups/{name}/download/"
        self.assertEqual(self.client.post(url, {"password": "wrong"}, format="json").status_code, 400)
        self.assertEqual(self.client.post("/api/backups/db.sqlite3/download/", {"password": "TestPass123!"}, format="json").status_code, 404)
        done = self.client.post(url, {"password": "TestPass123!"}, format="json")
        plain, database = self.opened(b"".join(done.streaming_content))
        count = lambda db, table: db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
        self.assertEqual([count(database, t) for t in ("auth_user", "api_pricerecord", "authtoken_token", "api_remembereddevice")], [1, 1, 0, 0])
        self.assertTrue(ActivityLog.objects.filter(action="downloaded", target_name=name).exists())
        # The prices are lost; the backup brings them back, and the restore can be undone.
        database.execute("DELETE FROM api_pricerecord")
        database.commit()
        database.close()
        before = save_current_sqlite(plain)
        restore_sqlite(find(name), plain)
        with sqlite3.connect(plain) as database:
            self.assertEqual(count(database, "api_pricerecord"), 1)
        restore_sqlite(before, plain)
        with sqlite3.connect(plain) as database:
            self.assertEqual(count(database, "api_pricerecord"), 0)
        # A damaged file is refused and changes nothing.
        bad = self.root / "bad.sqlite3.gz"
        bad.write_bytes(find(name).read_bytes()[:2000])
        with self.assertRaises(BackupError):
            restore_sqlite(bad, plain)
        with sqlite3.connect(plain) as database:
            self.assertEqual(count(database, "auth_user"), 1)

    def test_which_are_kept(self):
        from datetime import date, timedelta
        from .backups import _delete_old, folder, list_backups
        start = date(2026, 9, 1)
        for n in range(120):  # Sep 1 to Dec 29
            (folder() / f"aquatimbang-{start + timedelta(days=n)}.sqlite3.gz").write_bytes(b"x")
        (folder() / "notes.txt").write_bytes(b"x")
        _delete_old()
        self.assertEqual([r["date"] for r in list_backups()],
                         [f"2026-12-{d}" for d in range(29, 22, -1)] + ["2026-11-30", "2026-10-31"])
        self.assertTrue((folder() / "notes.txt").exists())

    def test_failure_is_shown_and_old_backup_stays(self):
        from unittest.mock import patch
        from .attention import find_items
        from .backups import folder, list_backups
        self.client.post("/api/backups/")
        with patch("api.backups._compress", side_effect=OSError("disk quota exceeded")), self.assertLogs("api.backups", "ERROR"):
            self.assertEqual(self.client.post("/api/backups/").status_code, 503)
        self.assertEqual((len(list_backups()), list(folder().glob("making-*"))), (1, []))
        self.assertIn("disk quota exceeded", next(i for i in find_items() if i["key"] == "backup")["detail"])
        self.assertEqual(self.client.post("/api/backups/").data["error"], "")

    def test_administrator_only(self):
        vendor = User.objects.create_user("backup_vendor", password="TestPass123!")
        UserProfile.objects.create(user=vendor, role=Role.objects.get_or_create(name="Fish Vendor")[0], account_status="approved", is_active=True)
        self.client.force_authenticate(vendor)
        self.assertEqual([self.client.get("/api/backups/").status_code, self.client.post("/api/backups/").status_code,
                          self.client.post("/api/backups/x/download/", {"password": "TestPass123!"}, format="json").status_code], [403] * 3)

    def test_json_copy_for_mysql(self):
        import json
        from .backups import _copy_json
        plain = self.root / "copy.json"
        _copy_json(plain)
        found = {row["model"] for row in json.loads(plain.read_text())}
        self.assertTrue({"auth.user", "api.pricerecord"} <= found)
        self.assertFalse({"authtoken.token", "api.remembereddevice"} & found)
