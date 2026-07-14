import { injectable } from 'tsyringe';
import { voice, llm } from '@livekit/agents';
import { VoiceLanguage } from '../../schemas/enums.schema.js';
import { ConversationMetrics, ConversationMetricsData, ExportedConversationMetrics } from './livekit-helpers/conversation-metrics.js';
import { TranscriptHandler } from './livekit-helpers/transcript-handler.js';
import { getLogger } from '@logtape/logtape';
import { ISkilledAgentRunContext } from './sales-skills/sales-skill-channel-contexts.interfaces.js';

@injectable()
export class LivekitVoiceSkilledSalesAgentService extends voice.Agent<ISkilledAgentRunContext> {
  private readonly logger = getLogger(LivekitVoiceSkilledSalesAgentService.name);

  public constructor(
    private sessionId: string,
    private conversationMetrics: ConversationMetrics,
    private transcriptHandler: TranscriptHandler,
    private currentLanguage: VoiceLanguage,
    private agentSession: voice.AgentSession,
    private instructionsText: string,
    private toolsSet: llm.ToolContext<ISkilledAgentRunContext>
  ) {
    super({
      instructions: instructionsText,
      tools: toolsSet,
      allowInterruptions: true
    });
  }

  /**
   * Handle agent entering the session
   */
  async onEnter(): Promise<void> {
    this.logger.info('Sales assistant entering session');
    this.sendWelcomeMessage();
  }

  /**
   * Handle user input transcription events
   */
  protected async onUserInputTranscribed(text: string, isPartial: boolean = false, confidence?: number): Promise<void> {
    if (!this.transcriptHandler || !this.conversationMetrics) {
      this.logger.warn('Dependencies not initialized, skipping transcription');
      return;
    }

    try {
      await this.transcriptHandler.onUserInputTranscribed(text, isPartial, confidence);
      if (!isPartial) this.conversationMetrics.recordUserTurn(text, confidence);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(`User transcript handling failed: ${errMsg} ${this.sessionId}`);
      this.conversationMetrics.recordTranscriptionError(error);
    }
  }

  /**
   * Handle agent speech synthesis (when agent starts speaking)
   */
  protected async onAgentSpeechStarted(text: string): Promise<void> {
    if (!this.transcriptHandler || !this.conversationMetrics) {
      this.logger.warn('Dependencies not initialized, skipping speech handling');
      return;
    }

    try {
      await this.transcriptHandler.onAgentSpeechStarted(text);
      this.conversationMetrics.recordAgentTurn(text);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Agent speech handling failed: ${errMsg} ${this.sessionId}`);
      this.conversationMetrics.recordTranscriptionError(error);
    }
  }

  /**
   * Record a connection error
   */
  public recordConnectionError(error: unknown): void {
    this.conversationMetrics?.recordConnectionError(error);
  }

  /**
   * Get current conversation metrics
   */
  public getConversationMetrics(): ConversationMetricsData {
    return this.conversationMetrics.getMetrics();
  }

  /**
   * Export conversation metrics for analysis
   */
  public exportConversationMetrics(): ExportedConversationMetrics {
    return this.conversationMetrics.exportMetrics();
  }

  /**
   * Generate a welcome message based on the selected language
   */
  private getWelcomeMessage(): string {
    switch (this.currentLanguage) {
      case VoiceLanguage.VIETNAMESE:
        return 'Xin chào! Tôi là trợ lý bán hàng. Tôi có thể giúp gì cho bạn hôm nay?';
      case VoiceLanguage.ENGLISH:
      default:
        return 'Hello! I\'m your sales assistant. How can I help you today?';
    }
  }

  /**
   * Send a welcome message to a human participant
   */
  public async sendWelcomeMessage(): Promise<void> {
    if (!this.agentSession) return;

    try {
      await this.agentSession.say(this.getWelcomeMessage());
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Welcome message failed: ${errMsg} ${this.currentLanguage}`);
    }
  }
}
