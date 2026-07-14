/**
 * Shared type definitions for Rate Limiter service
 * Reused across all omnichannel services
 */

/**
 * Rate limiter statistics for a specific preset
 */
export interface RateLimiterStats {
    trackedResources: number;
    trackedTenants: number;
    activeConcurrentRequests: number;
}

/**
 * Rate limiter statistics by preset name
 */
export type RateLimiterStatsByPreset = Record<string, RateLimiterStats>;
