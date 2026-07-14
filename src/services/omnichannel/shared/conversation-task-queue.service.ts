import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';

/**
 * Task context for chatbot operations
 */
export interface ChatbotTaskContext {
    signal: AbortSignal;
    markAsStateChanging: () => void;
}

/**
 * Chatbot task function type
 */
export type ChatbotTask = (context: ChatbotTaskContext) => Promise<void>;

/**
 * Task with metadata for internal tracking
 */
interface TaskWithMetadata {
    task: ChatbotTask;
    enqueuedAt: Date;
    priority?: number;
}

/**
 * Conversation state tracking
 */
interface ConversationState {
    activeTask: ActiveTaskState | null;
    queue: TaskWithMetadata[];
    lastActivityAt: Date;
}

/**
 * Active task state type
 */
interface ActiveTaskState {
    controller: AbortController;
    isStateChanging: boolean;
    promise: Promise<void> | null;
    startedAt: Date;
}

/**
 * Conversation Task Queue Configuration Service
 * 
 * Provides configuration options for the conversation task queue with sensible defaults.
 */
@injectable()
export class ConversationTaskQueueConfigService {
    readonly defaultTimeoutMs = 60000;   // 60 seconds
    readonly maxQueueSize = 100;         // Max 100 queued tasks per conversation
    readonly cleanupIntervalMs = 300000; // 5 minutes
    readonly idleTimeoutMs = 3600000;     // 1 hour
}

/**
 * Configuration for the conversation task queue
 */
export interface ConversationTaskQueueConfig {
    defaultTimeoutMs?: number;
    maxQueueSize?: number;
    cleanupIntervalMs?: number;
    idleTimeoutMs?: number;
}

/**
 * Queue metrics for monitoring
 */
export interface ConversationTaskQueueMetrics {
    activeConversations: number;
    totalQueuedTasks: number;
    activeTasks: number;
    averageQueueDepth: number;
}

/**
 * Unified Conversation Task Queue Service
 * 
 * Manages per-conversation task queues for AI chatbot processing.
 * Ensures sequential processing of messages within a conversation while
 * allowing cancellation of read-only tasks when new messages arrive.
 * 
 * Features:
 * - Per-conversation task queuing with FIFO processing
 * - AbortController support for task cancellation
 * - State-changing vs read-only task distinction
 * - Automatic cleanup of idle conversation states
 * - Comprehensive metrics and monitoring
 * 
 * Use Cases:
 * - Chatwoot webhook message processing
 * - Facebook Messenger AI responses
 * - Telegram bot message handling
 * - Any channel requiring sequential conversation processing
 */
@injectable()
export class ConversationTaskQueueService {
    private readonly logger = getLogger(ConversationTaskQueueService.name);
    
    // Configuration with defaults
    private readonly config: Required<ConversationTaskQueueConfig>;
    private readonly conversationStates = new Map<string, ConversationState>();
    private cleanupInterval?: NodeJS.Timeout;

    constructor(private readonly configService: ConversationTaskQueueConfigService) {
        // Build config from service with defaults
        this.config = {
            defaultTimeoutMs: this.configService.defaultTimeoutMs,
            maxQueueSize: this.configService.maxQueueSize,
            cleanupIntervalMs: this.configService.cleanupIntervalMs,
            idleTimeoutMs: this.configService.idleTimeoutMs,
        };

        // Start cleanup interval
        this.startCleanupInterval();
    }

    /**
     * Enqueue or run a chatbot task for a specific conversation
     * 
     * Behavior:
     * - If no active task, starts immediately
     * - If active task is read-only, cancels it and starts new task
     * - If active task is state-changing, queues behind it
     * - Clears queue of pending tasks when cancelling read-only operations
     * 
     * @param conversationKey - Unique conversation identifier (e.g., "tenantId:conversationId")
     * @param task - The task to execute
     * @param options - Optional configuration for this specific task
     * @returns Promise that resolves when task completes or is cancelled
     */
    async enqueue(
        conversationKey: string,
        task: ChatbotTask,
        options?: {
            timeoutMs?: number;
            priority?: number;
        }
    ): Promise<void> {
        this.logger.debug(`enqueue called: ${conversationKey}`);
        
        let state = this.conversationStates.get(conversationKey);
        
        if (!state) {
            state = { 
                activeTask: null, 
                queue: [],
                lastActivityAt: new Date(),
            };
            this.conversationStates.set(conversationKey, state);
        }

        state.lastActivityAt = new Date();

        // Check queue size limit
        if (state.queue.length >= this.config.maxQueueSize) {
            this.logger.warn(
                `Queue size limit (${this.config.maxQueueSize}) reached for conversation: ${conversationKey}. ` +
                `Dropping oldest task.`
            );
            state.queue.shift(); // Remove oldest
        }

        if (state.activeTask) {
            if (!state.activeTask.isStateChanging) {
                this.logger.info(`Cancelling read-only task for conversation: ${conversationKey}`);
                state.activeTask.controller.abort('New message received, cancelling read-only operation.');

                // Strategy: if the active task is read-only, we can also clear the queue of any 
                // other tasks that haven't started yet, because the newest message includes history.
                const droppedCount = state.queue.length;
                state.queue = [];
                if (droppedCount > 0) {
                    this.logger.debug(`Cleared ${droppedCount} pending tasks from queue for ${conversationKey}`);
                }
            } else {
                this.logger.info(`Queueing task for state-changing operation in conversation: ${conversationKey}`);
            }
        }

        // Add task to queue with metadata
        state.queue.push({
            task,
            enqueuedAt: new Date(),
            priority: options?.priority,
        });

        this.logQueueStats();

        // Start processing if no active task
        if (!state.activeTask) {
            this.runNext(conversationKey, options?.timeoutMs);
        }
    }

    /**
     * Check if a conversation has an active task
     * @param conversationKey - The conversation identifier
     * @returns true if there's an active task
     */
    hasActiveTask(conversationKey: string): boolean {
        const state = this.conversationStates.get(conversationKey);
        return state?.activeTask !== null;
    }

    /**
     * Get the number of queued tasks for a conversation
     * @param conversationKey - The conversation identifier
     * @returns Number of queued tasks (excluding active task)
     */
    getQueueLength(conversationKey: string): number {
        const state = this.conversationStates.get(conversationKey);
        return state?.queue.length || 0;
    }

    /**
     * Clear all queued tasks for a conversation (use with caution)
     * @param conversationKey - The conversation identifier
     * @returns Number of tasks cleared
     */
    clearQueue(conversationKey: string): number {
        const state = this.conversationStates.get(conversationKey);
        if (!state) return 0;

        const count = state.queue.length;
        state.queue = [];
        this.logger.warn(`Cleared ${count} tasks from queue for ${conversationKey}`);
        return count;
    }

    /**
     * Cancel the active task for a conversation
     * @param conversationKey - The conversation identifier
     * @param reason - Reason for cancellation
     * @returns true if a task was cancelled
     */
    cancelActiveTask(conversationKey: string, reason: string): boolean {
        const state = this.conversationStates.get(conversationKey);
        if (!state?.activeTask) return false;

        state.activeTask.controller.abort(reason);
        this.logger.info(`Cancelled active task for ${conversationKey}: ${reason}`);
        return true;
    }

    /**
     * Remove conversation state entirely (force cleanup)
     * @param conversationKey - The conversation identifier
     */
    removeConversation(conversationKey: string): void {
        const state = this.conversationStates.get(conversationKey);
        if (state?.activeTask) {
            state.activeTask.controller.abort('Conversation state removed');
        }
        this.conversationStates.delete(conversationKey);
        this.logger.info(`Removed conversation state for ${conversationKey}`);
    }

    /**
     * Returns current queue metrics for monitoring
     */
    getMetrics(): ConversationTaskQueueMetrics {
        let totalQueuedTasks = 0;
        let activeTasks = 0;

        this.conversationStates.forEach(state => {
            totalQueuedTasks += state.queue.length;
            if (state.activeTask) activeTasks++;
        });

        const activeConversations = this.conversationStates.size;
        const averageQueueDepth = activeConversations > 0 
            ? totalQueuedTasks / activeConversations 
            : 0;

        return {
            activeConversations,
            totalQueuedTasks,
            activeTasks,
            averageQueueDepth: Math.round(averageQueueDepth * 100) / 100,
        };
    }

    /**
     * Get detailed stats for all conversations
     */
    getAllConversationStats(): Array<{
        conversationKey: string;
        queueLength: number;
        hasActiveTask: boolean;
        isStateChanging: boolean;
        lastActivityAt: Date;
    }> {
        const stats: Array<{
            conversationKey: string;
            queueLength: number;
            hasActiveTask: boolean;
            isStateChanging: boolean;
            lastActivityAt: Date;
        }> = [];
        
        for (const [key, state] of this.conversationStates) {
            stats.push({
                conversationKey: key,
                queueLength: state.queue.length,
                hasActiveTask: state.activeTask !== null,
                isStateChanging: state.activeTask?.isStateChanging || false,
                lastActivityAt: state.lastActivityAt,
            });
        }

        return stats;
    }

    /**
     * Graceful shutdown - cancel all tasks and clear state
     */
    async shutdown(): Promise<void> {
        this.logger.info('Shutting down ConversationTaskQueueService...');

        // Stop cleanup interval
        if (this.cleanupInterval) {
            clearInterval(this.cleanupInterval);
        }

        // Cancel all active tasks
        for (const [key, state] of this.conversationStates) {
            if (state.activeTask) {
                state.activeTask.controller.abort('Service shutdown');
            }
        }

        // Wait a bit for tasks to acknowledge cancellation
        await new Promise(resolve => setTimeout(resolve, 1000));

        // Clear all state
        this.conversationStates.clear();
        
        this.logger.info('ConversationTaskQueueService shutdown complete');
    }

    /**
     * Run the next queued task for a conversation
     */
    private runNext(conversationKey: string, timeoutMs?: number): void {
        const state = this.conversationStates.get(conversationKey);
        if (!state || state.queue.length === 0 || state.activeTask) return;

        const taskWithMetadata = state.queue.shift();
        if (!taskWithMetadata) return;

        const { task } = taskWithMetadata;
        const controller = new AbortController();
        const startTime = Date.now();
        const effectiveTimeout = timeoutMs || this.config.defaultTimeoutMs;

        // Execution timeout
        const timeout = setTimeout(() => {
            this.logger.warn(`Execution timeout reached for conversation: ${conversationKey}. Aborting.`);
            controller.abort('Execution Timeout');
        }, effectiveTimeout);

        const activeTaskState: ActiveTaskState = {
            controller,
            isStateChanging: false,
            promise: null,
            startedAt: new Date(),
        };
        state.activeTask = activeTaskState;

        const context: ChatbotTaskContext = {
            signal: controller.signal,
            markAsStateChanging: () => {
                activeTaskState.isStateChanging = true;
                this.logger.info(`Task marked as state-changing for conversation: ${conversationKey}`);
            },
        };

        activeTaskState.promise = (async () => {
            try {
                await task(context);
            } catch (error) {
                if (error instanceof Error && 
                    (error.name === 'AbortError' || error.message.toLowerCase().includes('abort'))) {
                    this.logger.info(
                        `Task aborted for conversation: ${conversationKey} ` +
                        `(Reason: ${controller.signal.reason || 'N/A'})`
                    );
                } else {
                    this.logger.error('Error in chatbot task for conversation {*}', { conversationKey, error: error instanceof Error ? error.message : 'Unknown error' });
                }
            } finally {
                clearTimeout(timeout);
                const duration = Date.now() - startTime;
                this.logger.info(
                    `Task finished for ${conversationKey} - ` +
                    `duration: ${duration}ms, state-changing: ${activeTaskState.isStateChanging}`
                );
                this.onTaskFinished(conversationKey, activeTaskState);
            }
        })();
    }

    /**
     * Handle task completion
     */
    private onTaskFinished(conversationKey: string, finishedTask: ActiveTaskState): void {
        const state = this.conversationStates.get(conversationKey);
        if (!state || state.activeTask !== finishedTask) return;

        state.activeTask = null;
        state.lastActivityAt = new Date();

        if (state.queue.length > 0) {
            this.logger.info(`Running next queued task for conversation: ${conversationKey}`);
            setTimeout(() => this.runNext(conversationKey), 0);
        } else {
            this.logger.debug(`No more tasks for conversation: ${conversationKey}`);
        }

        this.logQueueStats();
    }

    /**
     * Log current queue statistics
     */
    private logQueueStats(): void {
        const metrics = this.getMetrics();
        this.logger.debug(
            `Queue Stats => Active Conversations: ${metrics.activeConversations}, ` +
            `Active Tasks: ${metrics.activeTasks}, ` +
            `Total Queued Tasks: ${metrics.totalQueuedTasks}, ` +
            `Avg Queue Depth: ${metrics.averageQueueDepth}`
        );
    }

    /**
     * Start periodic cleanup of idle conversation states
     */
    private startCleanupInterval(): void {
        this.cleanupInterval = setInterval(() => {
            this.cleanupIdleConversations();
        }, this.config.cleanupIntervalMs);
    }

    /**
     * Remove conversation states that have been idle for too long
     */
    private cleanupIdleConversations(): void {
        const now = new Date().getTime();
        let cleanedCount = 0;

        for (const [key, state] of this.conversationStates) {
            const idleTime = now - state.lastActivityAt.getTime();
            
            // Only clean up if idle and no active task
            if (idleTime > this.config.idleTimeoutMs && !state.activeTask) {
                this.conversationStates.delete(key);
                cleanedCount++;
            }
        }

        if (cleanedCount > 0) {
            this.logger.info(`Cleaned up ${cleanedCount} idle conversation states`);
        }
    }
}
