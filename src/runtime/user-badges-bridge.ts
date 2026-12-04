/* ==========================================================================
   Rate-Limit-Safe User Badges + Registration Days Bridge

   Delegates directly to upstream `@ns-shared/services/user-badges`, which now
   implements the unified rate-limit-safe queue (concurrency 2 -> 1 under
   pressure, 320ms pacing, 12h cache, 429/403/503 circuit breaker), captures
   `created_at` / `joinDays` in zero extra requests, and publishes metadata to
   `window.__NS_EXT_USER_META_MAP__` for extension enhancements.
   ========================================================================== */

export * from '@ns-shared/services/user-badges';
