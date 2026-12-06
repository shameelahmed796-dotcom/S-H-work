# Configure Google OAuth for SH Works

The frontend is hosted at `https://shameelahmed796-dotcom.github.io/S-H-work/` and uses the Supabase project `https://zsmeakenbxtdmpkniiat.supabase.co`.

A browser `400 Bad Request` from Supabase's `/auth/v1/authorize` endpoint is usually caused by Auth provider credentials or redirect configuration in the Supabase/Google dashboards. Those settings are not stored in this repository, so changing frontend code alone cannot enable Google OAuth.

## 1. Google Cloud Console

Create or select a Google OAuth client with application type **Web application**. Add:

- **Authorized JavaScript origin:** `https://shameelahmed796-dotcom.github.io`
- **Authorized redirect URI:** `https://zsmeakenbxtdmpkniiat.supabase.co/auth/v1/callback`

The JavaScript origin is only the scheme and hostname (no `/S-H-work/` path). The redirect URI is the Supabase callback, not the GitHub Pages URL.

Configure the OAuth consent screen / Google Auth Platform as required for your app. For an app in testing mode, add the Google account you use to sign in as a test user.

## 2. Supabase Dashboard

Open **Authentication → Providers → Google**:

- Enable Google.
- Enter the Google OAuth **Client ID** and **Client Secret** from the Web application OAuth client.
- Confirm the callback shown by Supabase is exactly `https://zsmeakenbxtdmpkniiat.supabase.co/auth/v1/callback`.

Open **Authentication → URL Configuration**:

- **Site URL:** `https://shameelahmed796-dotcom.github.io/S-H-work/`
- Add `https://shameelahmed796-dotcom.github.io/S-H-work/` to the **Redirect URLs** allow list.

The frontend calls `signInWithOAuth` with `location.origin + location.pathname`, which resolves to the GitHub Pages URL above. Keep that exact URL allowed, including its trailing slash. Add any additional frontend callback URLs to the allow list only if the frontend is changed to redirect to them.

## 3. Test and troubleshoot

1. Save both dashboards' settings, then reload the deployed site and try **Continue with Google** again.
2. If Google reports `redirect_uri_mismatch`, compare the URI in Google Cloud's Authorized redirect URIs with the Supabase callback character-for-character.
3. If Supabase reports that a redirect URL is not allowed, check the URL in the request's `redirect_to` parameter against Supabase's Redirect URLs allow list, including path and trailing slash.
4. If Google reports `invalid_client` or `unauthorized_client`, verify that the Client ID and Client Secret belong to the same Google Web application OAuth client and that they were entered in the correct Supabase project.
5. If Google OAuth is in testing mode, confirm the signing-in account is listed as a test user.

The `favicon.ico` 404 from the Supabase domain is separate from the OAuth authorization error and normally does not prevent sign-in. Do not put the Google Client Secret, Supabase `service_role` key, or other private credentials in this repository, frontend code, or a chat message.