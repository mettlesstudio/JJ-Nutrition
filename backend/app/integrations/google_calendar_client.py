from datetime import datetime
from typing import List, Optional, Tuple

from google.auth.transport.requests import Request as GoogleAuthRequest
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import Flow
from googleapiclient.discovery import build

from app.core.config import get_settings
from app.core.exceptions import BookingDisabledError
from app.core.security import decrypt_secret, encrypt_secret


class GoogleCalendarClient:
    def __init__(self) -> None:
        self.settings = get_settings()

    def is_configured(self) -> bool:
        return self.settings.google_oauth_configured

    def _client_config(self) -> dict:
        if not self.is_configured():
            raise BookingDisabledError("Google Calendar OAuth credentials are not configured.")
        return {
            "web": {
                "client_id": self.settings.GOOGLE_CLIENT_ID,
                "client_secret": self.settings.GOOGLE_CLIENT_SECRET,
                "auth_uri": "https://accounts.google.com/o/oauth2/auth",
                "token_uri": "https://oauth2.googleapis.com/token",
                "redirect_uris": [self.settings.GOOGLE_OAUTH_REDIRECT_URI],
            }
        }

    def build_auth_url(self, state: str) -> Tuple[str, Optional[str]]:
        flow = Flow.from_client_config(
            self._client_config(),
            scopes=self.settings.google_scopes_list,
            redirect_uri=self.settings.GOOGLE_OAUTH_REDIRECT_URI,
            autogenerate_code_verifier=True,
        )
        auth_url, _ = flow.authorization_url(
            access_type="offline",
            include_granted_scopes="true",
            prompt="consent",
            state=state,
        )
        return auth_url, getattr(flow, "code_verifier", None)

    def exchange_code(
        self, code: str, code_verifier: Optional[str] = None
    ) -> Tuple[str, Optional[str], Optional[str]]:
        flow = Flow.from_client_config(
            self._client_config(),
            scopes=self.settings.google_scopes_list,
            redirect_uri=self.settings.GOOGLE_OAUTH_REDIRECT_URI,
            code_verifier=code_verifier,
        )
        flow.fetch_token(code=code)
        creds = flow.credentials
        if not creds.refresh_token:
            raise BookingDisabledError(
                "Google did not return a refresh token. Please revoke and reconnect with consent."
            )
        encrypted_refresh = encrypt_secret(creds.refresh_token)
        service = build("calendar", "v3", credentials=creds, cache_discovery=False)
        primary = service.calendars().get(calendarId="primary").execute()
        return encrypted_refresh, primary.get("id", "primary"), primary.get("summary")

    def _build_credentials(self, encrypted_refresh_token: str) -> Credentials:
        refresh_token = decrypt_secret(encrypted_refresh_token)
        creds = Credentials(
            token=None,
            refresh_token=refresh_token,
            token_uri="https://oauth2.googleapis.com/token",
            client_id=self.settings.GOOGLE_CLIENT_ID,
            client_secret=self.settings.GOOGLE_CLIENT_SECRET,
            scopes=self.settings.google_scopes_list,
        )
        creds.refresh(GoogleAuthRequest())
        return creds

    def fetch_free_busy(
        self,
        encrypted_refresh_token: str,
        calendar_id: str,
        time_min_utc: datetime,
        time_max_utc: datetime,
    ) -> List[Tuple[datetime, datetime]]:
        creds = self._build_credentials(encrypted_refresh_token)
        service = build("calendar", "v3", credentials=creds, cache_discovery=False)
        body = {
            "timeMin": time_min_utc.isoformat(),
            "timeMax": time_max_utc.isoformat(),
            "items": [{"id": calendar_id or "primary"}],
        }
        resp = service.freebusy().query(body=body).execute()
        cal_data = resp.get("calendars", {}).get(calendar_id or "primary", {})
        busy_intervals: List[Tuple[datetime, datetime]] = []
        for item in cal_data.get("busy", []):
            start_dt = datetime.fromisoformat(item["start"].replace("Z", "+00:00"))
            end_dt = datetime.fromisoformat(item["end"].replace("Z", "+00:00"))
            busy_intervals.append((start_dt, end_dt))
        return busy_intervals

    def create_private_event_with_meet(
        self,
        encrypted_refresh_token: str,
        calendar_id: str,
        start_utc: datetime,
        reserved_until_utc: datetime,
        request_id: str,
        booking_reference: str,
        create_meet: bool = True,
    ) -> Tuple[str, Optional[str]]:
        """Creates a private calendar event spanning start_utc..reserved_until_utc (including buffer)
        with zero patient medical details in the title or description."""
        creds = self._build_credentials(encrypted_refresh_token)
        service = build("calendar", "v3", credentials=creds, cache_discovery=False)

        event_body: dict = {
            "summary": f"JJ Nutrition Consultation ({booking_reference})",
            "description": "Private clinical telehealth consultation. Refer to the JJ Nutrition admin portal for details.",
            "visibility": "private",
            "start": {"dateTime": start_utc.isoformat()},
            "end": {"dateTime": reserved_until_utc.isoformat()},
        }
        if create_meet:
            event_body["conferenceData"] = {
                "createRequest": {
                    "requestId": request_id,
                    "conferenceSolutionKey": {"type": "hangoutsMeet"},
                }
            }

        created = (
            service.events()
            .insert(
                calendarId=calendar_id or "primary",
                body=event_body,
                conferenceDataVersion=1 if create_meet else 0,
            )
            .execute()
        )
        event_id = created["id"]
        meet_url = created.get("hangoutLink")
        if not meet_url and created.get("conferenceData"):
            for ep in created["conferenceData"].get("entryPoints", []):
                if ep.get("entryPointType") == "video" and ep.get("uri"):
                    meet_url = ep["uri"]
                    break
        return event_id, meet_url

    def update_event_times(
        self,
        encrypted_refresh_token: str,
        calendar_id: str,
        event_id: str,
        start_utc: datetime,
        reserved_until_utc: datetime,
    ) -> None:
        creds = self._build_credentials(encrypted_refresh_token)
        service = build("calendar", "v3", credentials=creds, cache_discovery=False)
        service.events().patch(
            calendarId=calendar_id or "primary",
            eventId=event_id,
            body={
                "start": {"dateTime": start_utc.isoformat()},
                "end": {"dateTime": reserved_until_utc.isoformat()},
            },
        ).execute()

    def delete_event(
        self,
        encrypted_refresh_token: str,
        calendar_id: str,
        event_id: str,
    ) -> None:
        creds = self._build_credentials(encrypted_refresh_token)
        service = build("calendar", "v3", credentials=creds, cache_discovery=False)
        service.events().delete(
            calendarId=calendar_id or "primary",
            eventId=event_id,
        ).execute()
