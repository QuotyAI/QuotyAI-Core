import {
  type JobContext,
  type JobProcess,
  defineAgent,
  inference,
  initializeLogger,
  llm,
  voice,
} from '@livekit/agents';
import * as silero from '@livekit/agents-plugin-silero';
import { getLogger } from '@logtape/logtape';
import { LivekitVoiceSkilledSalesAgentService } from '../../../ai-agents/chat-reply-deepagent/ai-livekit-voice-skilled-sales.agent.js';
import { getVoiceLanguageConfig } from '../../../ai-agents/chat-reply-deepagent/livekit-helpers/language-helpers.js';
import { LivekitJobMetadata } from '../../../collections/omnichannel.collections.js';
import { LLMProcessType, VoiceLanguage } from '../../../schemas/enums.schema.js';
import { Room } from 'livekit-client';
import { container } from 'tsyringe';
import { SalesAgentPromptBuilder } from '../../../ai-agents/chat-reply-deepagent/prompt-components/sales-agent-prompt.builder.js';
import { SkillsDirectoryService } from '../../../ai-agents/chat-reply-deepagent/sales-skills/skills-directory.service.js';
import { BusinessStorage } from '../../../storage/businesses/business-storage.js';
import { ConversationMetrics } from '../../../ai-agents/chat-reply-deepagent/livekit-helpers/conversation-metrics.js';
import { TranscriptHandler } from '../../../ai-agents/chat-reply-deepagent/livekit-helpers/transcript-handler.js';
import { VoiceTranscriptService } from '../../voice-transcript.service.js';
import { SalesSkillToolName } from '../../../ai-agents/chat-reply-deepagent/sales-skills/sales-skills-tools.constants.js';
import { LivekitTool } from '../../../ai-agents/chat-reply-deepagent/sales-skills/simplified-order-input-tools.handler.js';
import { ISkilledAgentRunContext } from '../../../ai-agents/chat-reply-deepagent/sales-skills/sales-skill-channel-contexts.interfaces.js';
import { LlmConfigService } from '../../../services/llm-config.service.js';
import { LivekitVoiceAdapter, LivekitVoiceRunContextInput } from '../../assistants/inbox-adapters/livekit-voice.adapter.js';
import { LLMAgentId, VoiceInboxChannelType } from '../../../schemas/enums.schema.js';
import { ObjectId } from 'mongodb';

const logger = getLogger('livekit-agent-factory');

export async function createInstance(
  livekitJobMetadata: LivekitJobMetadata,
  room: Room,
  agentSession: voice.AgentSession
): Promise<LivekitVoiceSkilledSalesAgentService> {
  try {
    // Resolve services from DI container
    const llmService = container.resolve(LlmConfigService);
    const promptBuilder = container.resolve(SalesAgentPromptBuilder);
    const skillsService = container.resolve(SkillsDirectoryService);
    const businessStorage = container.resolve(BusinessStorage);
    const transcriptService = container.resolve(VoiceTranscriptService);
    const livekitVoiceAdapter = container.resolve(LivekitVoiceAdapter);

    const businessEntity = await businessStorage.getBusinessEntityById(livekitJobMetadata.tenantId, livekitJobMetadata.businessEntityId);
    if (!businessEntity) {
      throw new Error(`Business entity ${livekitJobMetadata.businessEntityId} not found`);
    }

    const environmentName = livekitJobMetadata.environmentName;

    // Get LLM configuration
    const llmConfig = await llmService.resolve({
      processType: LLMProcessType.CHAT_AGENT,
      tenantId: new ObjectId(livekitJobMetadata.tenantId),
      agentId: LLMAgentId.LIVEKIT_VOICE_SKILLED_SALES,
      context: {
        businessEntityId: businessEntity._id,
      },
    });

    // Build run context using LivekitVoiceAdapter
    const adapterInput: LivekitVoiceRunContextInput = {
      conversationId: { channel: VoiceInboxChannelType.LIVEKIT, value: livekitJobMetadata.voiceSessionId },
      voiceSessionId: livekitJobMetadata.voiceSessionId,
      roomName: room.name,
      participantIdentity: room.localParticipant?.identity,
    };

    const runContext = await livekitVoiceAdapter.buildSkilledAgentRunContext(
      livekitJobMetadata.tenantId,
      businessEntity,
      environmentName,
      adapterInput,
      llmConfig,
      new AbortController().signal,
    );

    // Initialize dependencies
    const conversationMetrics = new ConversationMetrics(livekitJobMetadata.voiceSessionId);
    const transcriptHandler = new TranscriptHandler(transcriptService, livekitJobMetadata.voiceSessionId, room);

    // Build instructions using skills and prompt builder
    const skillsInstructions = await skillsService.getSkillsInstructions(runContext);
    const tools = await skillsService.getLivekitTools(runContext);
    const livekitToolSet = new llm.ToolContext<ISkilledAgentRunContext>(
      tools.map(t => t.tool as llm.ToolContextEntry)
    );
    const availableToolNames = tools.map((t: LivekitTool) => t.name) as SalesSkillToolName[];
    const { systemPrompt } = await promptBuilder.buildSystemPrompt(runContext, skillsInstructions);
    const humanPrompt = promptBuilder.buildHumanPrompt(runContext);

    logger.debug(`LiveKit tools: ${JSON.stringify(livekitToolSet)}`);

    // Create the actual agent instance
    const agent = new LivekitVoiceSkilledSalesAgentService(
      livekitJobMetadata.voiceSessionId,
      conversationMetrics,
      transcriptHandler,
      livekitJobMetadata.language,
      agentSession,
      systemPrompt + '\n\n' + humanPrompt,
      livekitToolSet
    );

    return agent;
  } catch (error) {
    logger.error(`Failed to create LiveKitVoiceSkilledSalesAgentService: ${error}`);
    throw new Error(`Agent creation failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export default defineAgent({
  prewarm: async (proc: JobProcess) => {
    logger.debug('Voice Assistant Agent - Prewarm started');
    try {
      // Setup DI container first
      // TODO

      // Load VAD model for improved voice activity detection
      const vad = await silero.VAD.load();
      proc.userData.vad = vad;
      logger.debug('Prewarm completed successfully');
    } catch (error) {
      logger.error(`Prewarm failed: ${error instanceof Error ? error.message : String(error)} ${error}`);
      throw error;
    }
  },
  entry: async (ctx: JobContext) => {
    logger.debug('Voice Assistant Agent - Entry started');

    const sessionStartTime = Date.now();

    try {
      initializeLogger({ level: 'debug', pretty: true });

      const metadata = JSON.parse(ctx.job.metadata || '{}') as LivekitJobMetadata;

      // Get language-specific model configuration
      const language: VoiceLanguage = metadata?.language === 'vi' ? VoiceLanguage.VIETNAMESE : VoiceLanguage.ENGLISH;
      const langConfig = getVoiceLanguageConfig(language);

      logger.debug(`Creating AgentSession: ${JSON.stringify(langConfig)}`);

      const session = new voice.AgentSession({
        stt: new inference.STT({
          model: langConfig.stt.model,
          language: langConfig.stt.language,
        }),
        llm: new inference.LLM({
          model: langConfig.llm.model,
        }),
        tts: new inference.TTS({
          model: langConfig.tts.model,
          voice: langConfig.tts.voice,
          language: langConfig.tts.language,
        }),
        vad: ctx.proc.userData.vad as any,
        voiceOptions: {
          preemptiveGeneration: true,
          maxToolSteps: 5,
        },
      });

      logger.debug('AgentSession created');

      // Create agent instance with proper instructions using factory method
      const agent = await createInstance(metadata, ctx.room as unknown as Room, session);

      logger.debug('Agent created with MongoDB context and dependencies');

      await session.start({
        agent,
        room: ctx.room,
      });

      logger.debug(`AgentSession started: ${Date.now() - sessionStartTime}ms`);

      // Monitor room connection and events
      ctx.room.on('connected', () => {
        logger.debug(`Room connected: ${ctx.room.name} ${ctx.room.localParticipant?.identity}`);
      });

      ctx.room.on('disconnected', (reason: any) => {
        logger.warn(`Room disconnected: ${ctx.room.name} ${reason?.toString()}`);

        // Record connection error if unexpected
        if (reason) {
          agent.recordConnectionError(reason);
        }
      });

      ctx.room.on('participantConnected', async (participant: any) => {
        logger.debug(`Participant connected: ${participant.identity} ${participant.name} ${participant.kind}`);
      });

      ctx.room.on('participantDisconnected', (participant: any) => {
        logger.debug(`Participant disconnected: ${participant.identity} ${participant.name}`);
      });

      ctx.room.on('trackSubscribed', (track: any, publication: any, participant: any) => {
        logger.debug(`Track subscribed: ${track.sid} ${track.kind} ${publication.name} ${participant.identity}`);
      });

      ctx.room.on('trackUnsubscribed', (track: any, publication: any, participant: any) => {
        logger.debug(`Track unsubscribed: ${track.sid} ${track.kind} ${publication.name} ${participant.identity}`);
      });

      // Monitor connection health
      const healthCheckInterval = setInterval(() => {
        try {
          const roomConnectionState = ctx.room.connectionState;
          const participantCount = ctx.room.remoteParticipants?.size || 0;

          logger.debug(`Health check: ${roomConnectionState} ${participantCount} ${ctx.room.localParticipant?.identity} ${new Date().toISOString()}`);
        } catch (error) {
          logger.error(`Health check error: ${error instanceof Error ? error.message : String(error)} ${new Date().toISOString()}`);
        }
      }, 30000); // Check every 30 seconds

      // Add session-level error monitoring
      process.on('unhandledRejection', (reason, promise) => {
        logger.error(`Unhandled promise rejection: ${reason?.toString()} ${new Date().toISOString()}`);
      });

      process.on('uncaughtException', (error) => {
        logger.error(`Uncaught exception: ${error instanceof Error ? error.message : String(error)} ${error} ${new Date().toISOString()}`);
      });

      // Cleanup on session end
      ctx.addShutdownCallback(async () => {
        logger.debug('Shutdown initiated');
        clearInterval(healthCheckInterval);

        // Export final conversation metrics
        const finalMetrics = agent.exportConversationMetrics();
        logger.debug(`Final conversation metrics: ${JSON.stringify(finalMetrics)}`);

        // Log final session statistics
        const sessionDuration = Date.now() - sessionStartTime;
        logger.debug(`Session stats: ${sessionDuration}ms ${ctx.room.name} ${ctx.room.remoteParticipants?.size || 0} ${new Date().toISOString()}`);

        logger.debug('Cleanup completed');
      });

    } catch (error) {
      const initializationTime = Date.now() - sessionStartTime;
      logger.error(`Initialization failed: ${error instanceof Error ? error.message : String(error)} ${error} ${initializationTime}ms ${new Date().toISOString()}`);
      throw error;
    }
  },
});
