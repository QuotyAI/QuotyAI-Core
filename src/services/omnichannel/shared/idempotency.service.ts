import { getLogger } from '@logtape/logtape';

/**
 * Idempotency record for tracking processed events
 */
interface IdempotencyRecord {
    eventId: string;
    processedAt: Date;
    result?: string;
}

/**
 * Idempotency metrics interface
 */
export interface IdempotencyMetrics {
    checked: number;
    duplicates: number;
    stored: number;
    cleaned: number;
    currentSize: number;
}

/**
 * Generic Service for idempotent event processing
 * Prevents duplicate processing of the same webhook event
 * 
 * Uses in-memory storage with TTL. For production with multiple
 * server instances, replace with Redis-based storage.
 * 
 * Channel-agnostic - can be used by any channel (Facebook, Telegram, etc.)
 */
export class IdempotencyService {
    private readonly logger = getLogger(IdempotencyService.name);
    
    // In-memory store of processed event IDs
    private processedEvents: Map<string, IdempotencyRecord> = new Map();
    
    // Configuration
    private readonly ttlMs: number;
    private readonly cleanupIntervalMs: number;
    
    // Metrics
    private metrics = {
        checked: 0,
        duplicates: 0,
        stored: 0,
        cleaned: 0,
    };

    constructor() {
        this.ttlMs = 24 * 60 * 60 * 1000; // 24 hours default
        this.cleanupIntervalMs = 60 * 60 * 1000; // 60 minutes default
        
        // Start cleanup interval
        this.startCleanupInterval();
    }

    /**
     * Check if an event has already been processed
     * @param eventId - Unique event identifier (e.g., message ID)
     * @returns true if already processed, false otherwise
     */
    isProcessed(eventId: string): boolean {
        this.logger.debug(`Checking isProcessed: ${eventId}`);
        this.metrics.checked++;
        
        const record = this.processedEvents.get(eventId);
        
        if (!record) {
            this.logger.debug(`Event NOT processed: ${eventId}`);
            return false;
        }
        
        // Check if record has expired
        if (Date.now() - record.processedAt.getTime() > this.ttlMs) {
            this.processedEvents.delete(eventId);
            this.logger.debug(`Event expired, treating as new: ${eventId}`);
            return false;
        }
        
        this.metrics.duplicates++;
        this.logger.debug(`Duplicate event detected: ${eventId}`);
        this.logger.debug(`Duplicate event detected: ${eventId}`);
        return true;
    }

    /**
     * Mark an event as processed
     * @param eventId - Unique event identifier
     * @param result - Optional result/status of processing
     */
    markProcessed(eventId: string, result?: string): void {
        this.logger.debug(`Marking event as processed: ${eventId}`);
        const record: IdempotencyRecord = {
            eventId,
            processedAt: new Date(),
            result,
        };
        
        this.processedEvents.set(eventId, record);
        this.metrics.stored++;
        
        this.logger.debug(`Marked event as processed: ${eventId}`);
    }

    /**
     * Get processing result for an event if it was already processed
     * @param eventId - Unique event identifier
     * @returns The processing result or undefined
     */
    getResult(eventId: string): string | undefined {
        const record = this.processedEvents.get(eventId);
        return record?.result;
    }

    /**
     * Get idempotency metrics
     */
    getMetrics(): IdempotencyMetrics {
        return {
            ...this.metrics,
            currentSize: this.processedEvents.size,
        };
    }

    /**
     * Clear all idempotency records (use with caution)
     */
    clearAll(): void {
        const count = this.processedEvents.size;
        this.processedEvents.clear();
        this.logger.warn(`Cleared ${count} idempotency records`);
    }

    /**
     * Get the number of stored records
     */
    get size(): number {
        return this.processedEvents.size;
    }

    /**
     * Start the cleanup interval to remove expired records
     */
    private startCleanupInterval(): void {
        setInterval(() => {
            this.cleanupExpiredRecords();
        }, this.cleanupIntervalMs);
    }

    /**
     * Remove expired records from the store
     */
    private cleanupExpiredRecords(): void {
        const now = Date.now();
        let cleaned = 0;
        
        for (const [eventId, record] of this.processedEvents.entries()) {
            if (now - record.processedAt.getTime() > this.ttlMs) {
                this.processedEvents.delete(eventId);
                cleaned++;
            }
        }
        
        if (cleaned > 0) {
            this.metrics.cleaned += cleaned;
            this.logger.debug(`Cleaned up ${cleaned} expired idempotency records`);
        }
    }
}
