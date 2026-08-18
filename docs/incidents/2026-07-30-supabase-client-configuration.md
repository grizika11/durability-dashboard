# Postmortem: Dashboard Supabase client configuration

**Date:** July 30, 2026  
**Severity:** Minor production incident  
**Status:** Resolved with a temporary fallback; permanent configuration cleanup remains

## Summary

After roster upload [PR #1](https://github.com/grizika11/durability-dashboard/pull/1) was merged, the production dashboard could render but could not load the organization picker. This prevented organization administrators from signing in.

The release moved the browser Supabase client from hardcoded public client credentials to Vite environment variables. The Vercel production value for `VITE_SUPABASE_ANON_KEY` was whitespace-only. The application accepted that truthy value, built successfully, and then sent an invalid API key to Supabase.

The Supabase database, authentication service, organization RPC, migrations, and roster Edge Function remained healthy.

## Impact

- Organization administrators could not get past the organization picker.
- No data loss or database corruption occurred.
- The affected window was approximately 20–25 minutes, plus a short deployment/session propagation period.

## Timeline

- **4:37 PM PDT:** PR #1 merged and triggered the production deployment.
- **Shortly afterward:** Manual verification found that organizations would not load.
- **Investigation:** The organization RPC returned `200` when called directly, isolating the failure to the deployed frontend. Inspection of the production JavaScript bundle showed the correct Supabase URL but a whitespace-only anon key.
- **4:58 PM PDT:** Hotfix [PR #2](https://github.com/grizika11/durability-dashboard/pull/2) merged.
- **After deployment propagation:** Organization loading and sign-in were manually confirmed working.

## Root cause

The frontend changed its configuration source without first verifying that the corresponding Vercel production variables contained valid values:

```text
Before: source-controlled public Supabase URL and anon key
After:  VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY supplied at build time
```

The existing guard checked only whether the strings were truthy. Whitespace passed that check, so Vite produced a valid build containing an invalid API key.

## Contributing factors

- A successful Vercel build was treated as stronger release evidence than it actually was; it did not exercise the organization RPC.
- There was no post-deployment organization-loading or authenticated-login smoke check.
- The person responding to the incident did not have access to the owning Vercel team, so the production variable could not be corrected directly.
- The configuration change was bundled into a much larger feature PR, making its deployment impact less visible.

## Resolution

PR #2 trimmed the configured values and temporarily restored the previously working public production URL and anon key as fallbacks. Valid environment overrides still take precedence, so an explicitly configured local Supabase environment continues to work.

This is an availability hotfix, not the desired permanent configuration.

## Follow-up actions

- [ ] Correct `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the Vercel Production environment.
- [ ] Redeploy and verify organization loading plus password and email-code sign-in.
- [ ] Remove the hardcoded production fallbacks so an unconfigured local checkout fails closed instead of connecting to production.
- [ ] Retain whitespace trimming and add format-aware configuration validation with an actionable error.
- [ ] Add a lightweight post-deployment smoke check for the organization RPC and a controlled authenticated canary.
- [ ] Document Vercel project ownership and ensure at least two maintainers can manage production configuration.
- [ ] Keep future deployment-configuration changes in focused PRs when practical.

## What went well

- Directly testing the RPC quickly showed that Supabase and the database were healthy.
- Inspecting the deployed bundle identified the exact malformed build-time value.
- The fix was isolated to one frontend configuration file and did not require a database or roster rollback.
- Tests, production builds, and a malformed-environment build simulation passed before the hotfix was merged.

