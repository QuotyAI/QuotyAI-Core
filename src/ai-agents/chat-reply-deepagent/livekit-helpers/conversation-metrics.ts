import { injectable } from 'tsyringe';
import { VoiceLanguage } from '../../../schemas/enums.schema.js';
import { getLogger } from '@logtape/logtape';

const logger = getLogger('conversation-metrics');

export interface ConversationMetricsData {
  sessionId: string;
  startTime: Date;
  totalDuration: number;
  turnCount: number;
  userTurnCount: number;
  agentTurnCount: number;
  errorCount: number;
  rpcErrorCount: number;
  transcriptionErrorCount: number;
  connectionErrorCount: number;
  averageResponseTime: number;
  responseTimes: number[];
  lastActivityTime: Date;
  totalCharactersTranscribed: number;
  totalWordsSpoken: number;
  languageSwitches: number;
  interruptions: number;
}

export interface ExportedConversationMetrics extends ConversationMetricsData {
  exportTimestamp: string;
  summary: {
    totalTurns: number;
    userToAgentRatio: number;
    errorRate: number;
    averageWordsPerTurn: number;
    conversationEfficiency: number;
  };
}

@injectable()
export class ConversationMetrics {
  private data: ConversationMetricsData;

  constructor(sessionId: string) {
    this.data = {
      sessionId,
      startTime: new Date(),
      totalDuration: 0,
      turnCount: 0,
      userTurnCount: 0,
      agentTurnCount: 0,
      errorCount: 0,
      rpcErrorCount: 0,
      transcriptionErrorCount: 0,
      connectionErrorCount: 0,
      averageResponseTime: 0,
      responseTimes: [],
      lastActivityTime: new Date(),
      totalCharactersTranscribed: 0,
      totalWordsSpoken: 0,
      languageSwitches: 0,
      interruptions: 0
    };
    logger.info(`Initialized for session: ${sessionId}`);
  }

  /**
   * Record a user turn (speech/transcription)
   */
  recordUserTurn(text: string, confidence?: number): void {
    const wordCount = text.split(/\s+/).filter(word => word.length > 0).length;
    const characterCount = text.length;

    this.data.turnCount++;
    this.data.userTurnCount++;
    this.data.lastActivityTime = new Date();
    this.data.totalCharactersTranscribed += characterCount;
    this.data.totalWordsSpoken += wordCount;

    logger.info(`User turn recorded: ${JSON.stringify({text: text.substring(0, 50) + (text.length > 50 ? '...' : ''), confidence, wordCount, characterCount, sessionId: this.data.sessionId})}`);
  }

  /**
   * Record an agent turn (response)
   */
  recordAgentTurn(text: string, responseTime?: number): void {
    const wordCount = text.split(/\s+/).filter(word => word.length > 0).length;
    const characterCount = text.length;

    if (responseTime !== undefined) {
      this.data.responseTimes.push(responseTime);
      this.data.averageResponseTime =
        this.data.responseTimes.reduce((a, b) => a + b, 0) / this.data.responseTimes.length;
    }

    this.data.turnCount++;
    this.data.agentTurnCount++;
    this.data.lastActivityTime = new Date();
    this.data.totalCharactersTranscribed += characterCount;
    this.data.totalWordsSpoken += wordCount;

    logger.info(`Agent turn recorded: ${JSON.stringify({text: text.substring(0, 50) + (text.length > 50 ? '...' : ''), responseTime, wordCount, characterCount, sessionId: this.data.sessionId})}`);
  }

  /**
   * Record an RPC error
   */
  recordRpcError(method: string, error: unknown): void {
    this.data.errorCount++;
    this.data.rpcErrorCount++;
    this.data.lastActivityTime = new Date();

    logger.error(`RPC error recorded: ${JSON.stringify({method, error: error instanceof Error ? error.message : String(error), sessionId: this.data.sessionId})}`);
  }

  /**
   * Record a transcription error
   */
  recordTranscriptionError(error: unknown): void {
    this.data.errorCount++;
    this.data.transcriptionErrorCount++;
    this.data.lastActivityTime = new Date();

    logger.error(`Transcription error recorded: ${JSON.stringify({error: error instanceof Error ? error.message : String(error), sessionId: this.data.sessionId})}`);
  }

  /**
   * Record a connection error
   */
  recordConnectionError(error: unknown): void {
    this.data.errorCount++;
    this.data.connectionErrorCount++;
    this.data.lastActivityTime = new Date();

    logger.error(`Connection error recorded: ${JSON.stringify({error: error instanceof Error ? error.message : String(error), sessionId: this.data.sessionId})}`);
  }

  /**
   * Record a language switch
   */
  recordLanguageSwitch(fromLanguage: VoiceLanguage, toLanguage: VoiceLanguage): void {
    this.data.languageSwitches++;
    this.data.lastActivityTime = new Date();

    logger.info(`Language switch recorded: ${JSON.stringify({from: fromLanguage, to: toLanguage, sessionId: this.data.sessionId})}`);
  }

  /**
   * Record an interruption
   */
  recordInterruption(): void {
    this.data.interruptions++;
    this.data.lastActivityTime = new Date();

    logger.info(`Interruption recorded: ${JSON.stringify({sessionId: this.data.sessionId})}`);
  }

  /**
   * Update conversation duration
   */
  private updateConversationDuration(): void {
    this.data.totalDuration = Date.now() - this.data.startTime.getTime();
  }

  /**
   * Get current conversation metrics
   */
  getMetrics(): ConversationMetricsData {
    this.updateConversationDuration();
    return { ...this.data };
  }

  /**
   * Export conversation metrics for analysis
   */
  exportMetrics(): ExportedConversationMetrics {
    const metrics = this.getMetrics();
    const exportData: ExportedConversationMetrics = {
      ...metrics,
      exportTimestamp: new Date().toISOString(),
      summary: {
        totalTurns: metrics.turnCount,
        userToAgentRatio: metrics.agentTurnCount > 0 ? metrics.userTurnCount / metrics.agentTurnCount : 0,
        errorRate: metrics.turnCount > 0 ? metrics.errorCount / metrics.turnCount : 0,
        averageWordsPerTurn: metrics.turnCount > 0 ? metrics.totalWordsSpoken / metrics.turnCount : 0,
        conversationEfficiency: metrics.averageResponseTime > 0 ? 1 / metrics.averageResponseTime : 0
      }
    };

    logger.info(`Exported metrics: ${JSON.stringify(exportData)}`);
    return exportData;
  }
}
