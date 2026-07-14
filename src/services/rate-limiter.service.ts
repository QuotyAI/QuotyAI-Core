import { getLogger } from '@logtape/logtape';
import { RateLimiterStatsByPreset } from '../schemas/rate-limiter.schema.js';
import { ObjectId } from 'mongodb';

/**
 * Rate limit algorithm type
 */
export type RateLimitAlgorithm = 'fixed-window' | 'sliding-window';

/**
 * Rate limit configuration for a specific resource type
 */
export interface RateLimitRule {
    /** Unique identifier for this rate limit rule */
    name: string;
    /** Time window in milliseconds */
    windowMs: number;
    /** Maximum number of requests allowed in the window */
    maxRequests: number;
    /** Rate limiting algorithm to use */
    algorithm: RateLimitAlgorithm;
}

/**
 * Rate limit status
 */
export interface RateLimitStatus {
    allowed: boolean;
    remaining: number;
    resetAt: Date;
    limit: number;
}

/**
 * Request tracking entry for fixed window algorithm
 */
interface FixedWindowEntry {
    count: number;
    windowStart: number;
}

/**
 * Request tracking entry for sliding window algorithm
 */
interface SlidingWindowEntry {
    timestamps: number[];
}

/**
 * Rate limiter configuration preset for common use cases
 */
export interface RateLimiterPreset {
    /** Name of the preset */
    name: string;
    /** Rules for resource-scoped limits (e.g., per-page, per-chat) */
    resourceRules: RateLimitRule[];
    /** Rules for tenant-scoped limits */
    tenantRules: RateLimitRule[];
    /** Maximum concurrent requests per resource */
    maxConcurrentPerResource: number;
    /** Maximum concurrent webhook processing */
    webhookMaxConcurrent: number;
}

/**
 * Built-in presets for common rate limiting scenarios
 */
export const RateLimiterPresets = {
    /**
     * Facebook Messenger API preset
     * - Per-page: 60 requests/minute, 500 messages/hour
     * - Per-tenant: 300 requests/minute, 2000 messages/hour
     */
    facebook: (): RateLimiterPreset => ({
        name: 'facebook',
        resourceRules: [
            { name: 'requests_per_minute', windowMs: 60000, maxRequests: 60, algorithm: 'fixed-window' },
            { name: 'messages_per_hour', windowMs: 3600000, maxRequests: 500, algorithm: 'fixed-window' },
        ],
        tenantRules: [
            { name: 'requests_per_minute', windowMs: 60000, maxRequests: 300, algorithm: 'fixed-window' },
            { name: 'messages_per_hour', windowMs: 3600000, maxRequests: 2000, algorithm: 'fixed-window' },
        ],
        maxConcurrentPerResource: 5,
        webhookMaxConcurrent: 10,
    }),

    /**
     * Telegram Bot API preset
     * - Per-chat: 30 messages/second, 200 messages/minute
     * - Groups: 20 messages/minute
     * - Per-tenant: 300 requests/minute, 2000 messages/hour
     */
    telegram: (): RateLimiterPreset => ({
        name: 'telegram',
        resourceRules: [
            { name: 'messages_per_second', windowMs: 1000, maxRequests: 30, algorithm: 'sliding-window' },
            { name: 'messages_per_minute', windowMs: 60000, maxRequests: 200, algorithm: 'sliding-window' },
            { name: 'group_messages_per_minute', windowMs: 60000, maxRequests: 20, algorithm: 'sliding-window' },
        ],
        tenantRules: [
            { name: 'requests_per_minute', windowMs: 60000, maxRequests: 300, algorithm: 'sliding-window' },
            { name: 'messages_per_hour', windowMs: 3600000, maxRequests: 2000, algorithm: 'sliding-window' },
        ],
        maxConcurrentPerResource: 5,
        webhookMaxConcurrent: 10,
    }),

    /**
     * Generic/Custom preset with reasonable defaults
     */
    generic: (): RateLimiterPreset => ({
        name: 'generic',
        resourceRules: [
            { name: 'requests_per_minute', windowMs: 60000, maxRequests: 60, algorithm: 'sliding-window' },
        ],
        tenantRules: [
            { name: 'requests_per_minute', windowMs: 60000, maxRequests: 300, algorithm: 'sliding-window' },
        ],
        maxConcurrentPerResource: 5,
        webhookMaxConcurrent: 10,
    }),
};

/**
 * Channel-agnostic rate limiter service
 * Supports multiple rate limiting algorithms and configurable rules per resource type
 * 
 * Usage:
 * ```typescript
 * // Using a preset
 * const facebookLimiter = rateLimiterService.forPreset('facebook');
 * 
 * // Using custom configuration
 * const customLimiter = rateLimiterService.configure({
 *   name: 'custom',
 *   resourceRules: [...],
 *   tenantRules: [...],
 *   maxConcurrentPerResource: 10,
 *   webhookMaxConcurrent: 20
 * });
 * ```
 */
export class RateLimiterService {
    private readonly logger = getLogger(RateLimiterService.name);

    // Store for different limiter configurations
    private presets: Map<string, RateLimiterPreset> = new Map();

    // In-memory request tracking per preset
    private fixedWindows: Map<string, Map<string, FixedWindowEntry>> = new Map();
    private slidingWindows: Map<string, Map<string, SlidingWindowEntry>> = new Map();

    // Concurrent request tracking per preset
    private concurrentRequests: Map<string, Map<string, number>> = new Map();

    constructor() {
        // Initialize built-in presets
        this.registerPreset(RateLimiterPresets.facebook());
        this.registerPreset(RateLimiterPresets.telegram());
        this.registerPreset(RateLimiterPresets.generic());

        // Start cleanup interval
        setInterval(() => this.cleanupExpiredWindows(), 60000); // Every minute
    }

    /**
     * Register a custom preset
     */
    registerPreset(preset: RateLimiterPreset): void {
        this.presets.set(preset.name, preset);
        this.fixedWindows.set(preset.name, new Map());
        this.slidingWindows.set(preset.name, new Map());
        this.concurrentRequests.set(preset.name, new Map());
        this.logger.info(`Registered rate limiter preset: ${preset.name}`);
    }

    /**
     * Get a preset configuration
     */
    getPreset(name: string): RateLimiterPreset | undefined {
        return this.presets.get(name);
    }

    /**
     * Check if a request is allowed for a resource (page, chat, etc.)
     * @param presetName - Name of the preset to use
     * @param resourceId - Resource identifier (page ID, chat ID, etc.)
     * @param tenantId - Tenant identifier
     * @param ruleFilter - Optional rule name filter (e.g., 'requests_per_minute')
     * @returns Object indicating if request is allowed and reason if not
     */
    checkResourceLimit(
        presetName: string,
        resourceId: string,
        tenantId: ObjectId,
        ruleFilter?: string | string[]
    ): { allowed: boolean; reason?: string; statuses?: Record<string, RateLimitStatus> } {
        this.logger.debug(`checkResourceLimit called: ${presetName}, ${resourceId}, ${tenantId}`);
        
        const preset = this.presets.get(presetName);
        if (!preset) {
            this.logger.warn(`Unknown preset: ${presetName}`);
            this.logger.error(`Unknown preset: ${presetName}`);
            return { allowed: true };
        }

        const rules = this.filterRules(preset.resourceRules, ruleFilter);
        const statuses: Record<string, RateLimitStatus> = {};

        for (const rule of rules) {
            const key = this.buildKey(presetName, 'resource', resourceId, rule.name);
            const status = this.checkRateLimit(key, rule);
            statuses[rule.name] = status;

            if (!status.allowed) {
                this.logger.warn(`Resource rate limit EXCEEDED: ${resourceId}, ${rule.name}`);
                this.logger.warn(
                    `Resource rate limit exceeded for ${resourceId} [${presetName}/${rule.name}]`
                );
                return {
                    allowed: false,
                    reason: `${presetName}_rate_limit_${rule.name}_exceeded`,
                    statuses,
                };
            }
        }

        // Also check tenant limits
        const tenantCheck = this.checkTenantLimit(presetName, tenantId, ruleFilter);
        if (!tenantCheck.allowed) {
            this.logger.warn(`Tenant rate limit EXCEEDED: ${tenantId}`);
            return {
                allowed: false,
                reason: tenantCheck.reason,
                statuses: { ...statuses, ...tenantCheck.statuses },
            };
        }

        this.logger.debug(`checkResourceLimit ALLOWED: ${presetName}, ${resourceId}`);
        return { allowed: true, statuses: { ...statuses, ...tenantCheck.statuses } };
    }

    /**
     * Check if a message send is allowed for a resource
     * @param presetName - Name of the preset to use
     * @param resourceId - Resource identifier
     * @param tenantId - Tenant identifier
     * @param options - Additional options (e.g., isGroup for Telegram)
     * @returns Object indicating if message send is allowed
     */
    checkMessageLimit(
        presetName: string,
        resourceId: string,
        tenantId: ObjectId,
        options?: { isGroup?: boolean; ruleFilter?: string | string[] }
    ): { allowed: boolean; reason?: string; statuses?: Record<string, RateLimitStatus> } {
        const preset = this.presets.get(presetName);
        if (!preset) {
            this.logger.error(`Unknown preset: ${presetName}`);
            return { allowed: true };
        }

        const ruleFilter = options?.ruleFilter;
        const rules = this.filterRules(preset.resourceRules, ruleFilter);
        const statuses: Record<string, RateLimitStatus> = {};

        for (const rule of rules) {
            // Skip group-specific rules if not a group
            if (rule.name.includes('group') && !options?.isGroup) {
                continue;
            }

            const key = this.buildKey(presetName, 'resource', resourceId, rule.name);
            const status = this.checkRateLimit(key, rule);
            statuses[rule.name] = status;

            if (!status.allowed) {
                this.logger.warn(
                    `Resource message limit exceeded for ${resourceId} [${presetName}/${rule.name}]`
                );
                return {
                    allowed: false,
                    reason: `${presetName}_message_limit_${rule.name}_exceeded`,
                    statuses,
                };
            }
        }

        // Also check tenant message limits
        const tenantCheck = this.checkTenantLimit(presetName, tenantId, ruleFilter);
        if (!tenantCheck.allowed) {
            return {
                allowed: false,
                reason: tenantCheck.reason,
                statuses: { ...statuses, ...tenantCheck.statuses },
            };
        }

        return { allowed: true, statuses: { ...statuses, ...tenantCheck.statuses } };
    }

    /**
     * Check tenant rate limits
     */
    checkTenantLimit(
        presetName: string,
        tenantId: ObjectId,
        ruleFilter?: string | string[]
    ): { allowed: boolean; reason?: string; statuses?: Record<string, RateLimitStatus> } {
        const preset = this.presets.get(presetName);
        if (!preset) {
            this.logger.error(`Unknown preset: ${presetName}`);
            return { allowed: true };
        }

        const rules = this.filterRules(preset.tenantRules, ruleFilter);
        const statuses: Record<string, RateLimitStatus> = {};

        for (const rule of rules) {
            const key = this.buildKey(presetName, 'tenant', tenantId, rule.name);
            const status = this.checkRateLimit(key, rule);
            statuses[rule.name] = status;

            if (!status.allowed) {
                this.logger.warn(
                    `Tenant rate limit exceeded for ${tenantId} [${presetName}/${rule.name}]`
                );
                return {
                    allowed: false,
                    reason: `tenant_rate_limit_${rule.name}_exceeded`,
                    statuses,
                };
            }
        }

        return { allowed: true, statuses };
    }

    /**
     * Acquire a concurrent request slot for a resource
     * @param presetName - Name of the preset to use
     * @param resourceId - Resource identifier
     * @returns Object with allowed flag and release function
     */
    acquireConcurrentSlot(
        presetName: string,
        resourceId: string
    ): { allowed: boolean; release: () => void } {
        this.logger.debug(`acquireConcurrentSlot called: ${presetName}, ${resourceId}`);
        
        const preset = this.presets.get(presetName);
        if (!preset) {
            this.logger.warn(`Unknown preset: ${presetName}`);
            this.logger.error(`Unknown preset: ${presetName}`);
            return { allowed: true, release: () => {} };
        }

        const concurrentMap = this.concurrentRequests.get(presetName);
        if (!concurrentMap) {
            this.logger.error(`Concurrent map not found for preset: ${presetName}`);
            return { allowed: true, release: () => {} };
        }
        const current = concurrentMap.get(resourceId) || 0;

        if (current >= preset.maxConcurrentPerResource) {
            this.logger.warn(`Concurrent limit EXCEEDED: ${resourceId}, current: ${current}, max: ${preset.maxConcurrentPerResource}`);
            return {
                allowed: false,
                release: () => {},
            };
        }

        concurrentMap.set(resourceId, current + 1);
        this.logger.debug(`Concurrent slot acquired: ${resourceId}, new count: ${current + 1}`);

        const release = () => {
            const count = concurrentMap.get(resourceId) || 0;
            if (count > 0) {
                concurrentMap.set(resourceId, count - 1);
            }
        };

        return { allowed: true, release };
    }

    /**
     * Get rate limit status for a resource
     */
    getResourceStatus(
        presetName: string,
        resourceId: string
    ): Record<string, RateLimitStatus> | undefined {
        const preset = this.presets.get(presetName);
        if (!preset) return undefined;

        const statuses: Record<string, RateLimitStatus> = {};

        for (const rule of preset.resourceRules) {
            const key = this.buildKey(presetName, 'resource', resourceId, rule.name);
            statuses[rule.name] = this.checkRateLimit(key, rule, true);
        }

        return statuses;
    }

    /**
     * Get rate limit status for a tenant
     */
    getTenantStatus(
        presetName: string,
        tenantId: ObjectId
    ): Record<string, RateLimitStatus> | undefined {
        const preset = this.presets.get(presetName);
        if (!preset) return undefined;

        const statuses: Record<string, RateLimitStatus> = {};

        for (const rule of preset.tenantRules) {
            const key = this.buildKey(presetName, 'tenant', tenantId, rule.name);
            statuses[rule.name] = this.checkRateLimit(key, rule, true);
        }

        return statuses;
    }

    /**
     * Reset rate limits for a resource
     */
    resetResourceLimits(presetName: string, resourceId: string): void {
        const preset = this.presets.get(presetName);
        if (!preset) return;

        // Clear fixed windows
        const fixedMap = this.fixedWindows.get(presetName);
        if (fixedMap) {
            for (const rule of preset.resourceRules) {
                const key = this.buildKey(presetName, 'resource', resourceId, rule.name);
                fixedMap.delete(key);
            }
        }

        // Clear sliding windows
        const slidingMap = this.slidingWindows.get(presetName);
        if (slidingMap) {
            for (const rule of preset.resourceRules) {
                const key = this.buildKey(presetName, 'resource', resourceId, rule.name);
                slidingMap.delete(key);
            }
        }

        // Clear concurrent requests
        const concurrentMap = this.concurrentRequests.get(presetName);
        if (concurrentMap) {
            concurrentMap.delete(resourceId);
        }

        this.logger.info(`Reset rate limits for resource ${resourceId} [${presetName}]`);
    }

    /**
     * Reset rate limits for a tenant
     */
    resetTenantLimits(presetName: string, tenantId: ObjectId): void {
        const preset = this.presets.get(presetName);
        if (!preset) return;

        // Clear fixed windows
        const fixedMap = this.fixedWindows.get(presetName);
        if (fixedMap) {
            for (const rule of preset.tenantRules) {
                const key = this.buildKey(presetName, 'tenant', tenantId, rule.name);
                fixedMap.delete(key);
            }
        }

        // Clear sliding windows
        const slidingMap = this.slidingWindows.get(presetName);
        if (slidingMap) {
            for (const rule of preset.tenantRules) {
                const key = this.buildKey(presetName, 'tenant', tenantId, rule.name);
                slidingMap.delete(key);
            }
        }

        this.logger.info(`Reset rate limits for tenant ${tenantId} [${presetName}]`);
    }

    /**
     * Get overall rate limiting statistics
     */
    getStats(presetName?: string): RateLimiterStatsByPreset {
        const stats: RateLimiterStatsByPreset = {};

        const presetsToCheck = presetName ? [presetName] : Array.from(this.presets.keys());

        for (const name of presetsToCheck) {
            const preset = this.presets.get(name);
            if (!preset) continue;

            const fixedMap = this.fixedWindows.get(name);
            const slidingMap = this.slidingWindows.get(name);
            const concurrentMap = this.concurrentRequests.get(name);

            const fixedResourceCount = preset.resourceRules.reduce((sum, rule) => {
                const count = Array.from(fixedMap?.keys() || [])
                    .filter(k => k.includes(':resource:') && k.endsWith(`:${rule.name}`)).length;
                return sum + count;
            }, 0);

            const slidingResourceCount = preset.resourceRules.reduce((sum, rule) => {
                const count = Array.from(slidingMap?.keys() || [])
                    .filter(k => k.includes(':resource:') && k.endsWith(`:${rule.name}`)).length;
                return sum + count;
            }, 0);

            const fixedTenantCount = preset.tenantRules.reduce((sum, rule) => {
                const count = Array.from(fixedMap?.keys() || [])
                    .filter(k => k.includes(':tenant:') && k.endsWith(`:${rule.name}`)).length;
                return sum + count;
            }, 0);

            const slidingTenantCount = preset.tenantRules.reduce((sum, rule) => {
                const count = Array.from(slidingMap?.keys() || [])
                    .filter(k => k.includes(':tenant:') && k.endsWith(`:${rule.name}`)).length;
                return sum + count;
            }, 0);

            stats[name] = {
                trackedResources: fixedResourceCount + slidingResourceCount,
                trackedTenants: fixedTenantCount + slidingTenantCount,
                activeConcurrentRequests: Array.from(concurrentMap?.values() || [])
                    .reduce((sum, count) => sum + count, 0),
            };
        }

        return stats;
    }

    /**
     * Build a unique key for rate limit tracking
     */
    private buildKey(presetName: string, scope: 'resource' | 'tenant', id: string | ObjectId, ruleName: string): string {
        return `${presetName}:${scope}:${id.toString()}:${ruleName}`;
    }

    /**
     * Filter rules based on rule filter
     */
    private filterRules(rules: RateLimitRule[], filter?: string | string[]): RateLimitRule[] {
        if (!filter) return rules;

        const filters = Array.isArray(filter) ? filter : [filter];
        return rules.filter(rule => filters.some(f => rule.name.includes(f)));
    }

    /**
     * Generic rate limit check
     */
    private checkRateLimit(key: string, rule: RateLimitRule, readOnly: boolean = false): RateLimitStatus {
        const now = Date.now();

        if (rule.algorithm === 'fixed-window') {
            return this.checkFixedWindow(key, now, rule.windowMs, rule.maxRequests, readOnly);
        } else {
            return this.checkSlidingWindow(key, now, rule.windowMs, rule.maxRequests, readOnly);
        }
    }

    /**
     * Fixed window rate limit check
     */
    private checkFixedWindow(
        key: string,
        now: number,
        windowMs: number,
        maxRequests: number,
        readOnly: boolean
    ): RateLimitStatus {
        const presetName = key.split(':')[0];
        const windows = this.fixedWindows.get(presetName);
        if (!windows) {
            this.logger.error(`Fixed window map not found for preset: ${presetName}`);
            return {
                allowed: true,
                remaining: maxRequests,
                resetAt: new Date(now + windowMs),
                limit: maxRequests,
            };
        }
        const entry = windows.get(key);

        if (!entry || now - entry.windowStart > windowMs) {
            if (!readOnly) {
                windows.set(key, {
                    count: 1,
                    windowStart: now,
                });
            }

            return {
                allowed: true,
                remaining: maxRequests - 1,
                resetAt: new Date(now + windowMs),
                limit: maxRequests,
            };
        }

        if (entry.count >= maxRequests) {
            return {
                allowed: false,
                remaining: 0,
                resetAt: new Date(entry.windowStart + windowMs),
                limit: maxRequests,
            };
        }

        if (!readOnly) {
            entry.count++;
        }

        return {
            allowed: true,
            remaining: maxRequests - entry.count,
            resetAt: new Date(entry.windowStart + windowMs),
            limit: maxRequests,
        };
    }

    /**
     * Sliding window rate limit check
     */
    private checkSlidingWindow(
        key: string,
        now: number,
        windowMs: number,
        maxRequests: number,
        readOnly: boolean
    ): RateLimitStatus {
        const presetName = key.split(':')[0];
        const windows = this.slidingWindows.get(presetName);
        if (!windows) {
            this.logger.error(`Sliding window map not found for preset: ${presetName}`);
            return {
                allowed: true,
                remaining: maxRequests,
                resetAt: new Date(now + windowMs),
                limit: maxRequests,
            };
        }
        let entry = windows.get(key);

        if (!entry) {
            entry = { timestamps: [] };
            if (!readOnly) {
                windows.set(key, entry);
            }
        }

        // Remove timestamps outside the window
        const validTimestamps = entry.timestamps.filter(ts => now - ts < windowMs);

        if (!readOnly) {
            entry.timestamps = validTimestamps;
        }

        // Check if limit exceeded
        if (validTimestamps.length >= maxRequests) {
            const oldestTimestamp = validTimestamps[0];
            return {
                allowed: false,
                remaining: 0,
                resetAt: new Date(oldestTimestamp + windowMs),
                limit: maxRequests,
            };
        }

        if (!readOnly) {
            entry.timestamps.push(now);
        }

        return {
            allowed: true,
            remaining: maxRequests - validTimestamps.length - (readOnly ? 0 : 1),
            resetAt: new Date(now + windowMs),
            limit: maxRequests,
        };
    }

    /**
     * Clean up expired windows to prevent memory leaks
     */
    private cleanupExpiredWindows(): void {
        const now = Date.now();
        const maxAge = 7200000; // 2 hours

        // Cleanup fixed windows
        this.fixedWindows.forEach((windows) => {
            windows.forEach((entry, key) => {
                if (now - entry.windowStart > maxAge) {
                    windows.delete(key);
                }
            });
        });

        // Cleanup sliding windows
        this.slidingWindows.forEach((windows) => {
            windows.forEach((entry, key) => {
                entry.timestamps = entry.timestamps.filter(ts => now - ts < maxAge);
                if (entry.timestamps.length === 0) {
                    windows.delete(key);
                }
            });
        });

        //this.logger.debug('Cleaned up expired rate limit windows');
    }
}
