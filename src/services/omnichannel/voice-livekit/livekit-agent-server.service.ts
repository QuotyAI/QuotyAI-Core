import { AgentServer, initializeLogger, ServerOptions } from '@livekit/agents';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { env } from '../../../config/env.config.js';
import { getLogger } from '@logtape/logtape';

export class LivekitAgentServerService {
    private readonly logger = getLogger(LivekitAgentServerService.name);
    private agentServer: AgentServer | null = null;
    
    constructor() {}

    /**
     * Initializes the LiveKit agent server.
     * Call this method when starting the application.
     */
    async initialize(): Promise<void> {
        await this.initializeAgentServer();
    }

    /**
     * Shuts down the LiveKit agent server.
     * Call this method when shutting down the application.
     */
    async shutdown(): Promise<void> {
        await this.cleanupAgentServer();
    }

    private async initializeAgentServer(): Promise<void> {
        try {
            // Check if LiveKit agent server is enabled via config
            const isEnabled = env('LIVEKIT_AGENT_SERVER_ENABLED');
            if (isEnabled === 'FALSE') {
                this.logger.info('LiveKit Agents server is disabled via configuration.');
                return;
            }

            const livekitApiKey = env('LIVEKIT_API_KEY');
            const livekitApiSecret = env('LIVEKIT_API_SECRET');
            const livekitUrl = env('LIVEKIT_API_URL');

            // Check if LiveKit is configured
            if (!livekitApiKey || !livekitApiSecret || !livekitUrl) {
                this.logger.warn('LiveKit API credentials not configured. Agent server will not start.');
                return;
            }

            this.logger.info('Initializing LiveKit Agents server...');

            // Initialize logger for LiveKit agents
            initializeLogger({ level: 'debug', pretty: true });

            // Construct the agent file path using ESM-compatible method
            const __filename = fileURLToPath(import.meta.url);
            const __dirname = dirname(__filename);
            const agentPath = resolve(__dirname, 'livekit-agent-factory.service.js');

            // Create server options with explicit agent name for controlled dispatch
            const serverOptions = new ServerOptions({
                agent: agentPath,
                wsURL: livekitUrl,
                apiKey: livekitApiKey,
                apiSecret: livekitApiSecret,
                agentName: 'sales_assistant_voice_livekit_agent', // Enable explicit dispatch
            });

            this.agentServer = new AgentServer(serverOptions);
            this.agentServer.run();

            this.logger.info('LiveKit Agents server started successfully');
        } catch (error) {
            this.logger.error('Failed to initialize LiveKit Agents server:', error as Error);
            // Don't throw error to prevent the main app from crashing
            // The agent server is optional functionality
        }
    }

    private async cleanupAgentServer(): Promise<void> {
        if (!this.agentServer) {
            return;
        }

        try {
            this.logger.info('Shutting down LiveKit Agents server...');

            // Stop the agent server gracefully
            if (this.agentServer && typeof this.agentServer.close === 'function') {
                await this.agentServer.close();
            }

            this.agentServer = null;
            this.logger.info('LiveKit Agents server shutdown completed');

        } catch (error) {
            this.logger.error('Error during LiveKit Agents server shutdown:', error as Error);
        }
    }
}
