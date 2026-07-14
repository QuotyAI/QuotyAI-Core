import { ObjectId } from "mongodb";
import { LLMAgentId, LLMOverrideLevel, LLMProcessType, LLMProvider } from "../schemas/enums.schema";

export type LlmSelectionStrategy = 'priority' | 'loop';// Langchain Init Model Config (moved from langchain-config.service.ts)

export interface LangchainInitModelConfigDoc {
  provider: LLMProvider;
  model: string;
  apiKey: string;
  baseUrl?: string;
  additionalConfig?: Record<string, unknown>;
  modelConfigs?: LangchainInitModelConfigDoc[];
  selectionStrategy?: LlmSelectionStrategy;
  _modelConfigId?: ObjectId;
  _llmOverrideId?: ObjectId;
}
// LLM Provider Credential (BYOK - provider credentials only)

export interface LlmProviderCredentialDoc {
  _id: ObjectId;
  tenantId: ObjectId;
  name: string;
  provider: LLMProvider;
  apiKey: string;
  baseUrl?: string;
  additionalConfig?: Record<string, unknown>;
  createdAt: Date;
  updatedAt?: Date;
  deletedAt?: Date;
}
// LLM Model Config (BYOK + model selection)

export interface LlmModelConfigDoc {
  _id: ObjectId;
  tenantId: ObjectId;
  name: string;
  llmProviderCredentialId: ObjectId;
  model: string;
  temperature?: number;
  maxTokens?: number;
  additionalModelConfig?: Record<string, unknown>;
  isActive: boolean;
  createdAt: Date;
  updatedAt?: Date;
  deletedAt?: Date;
}
// LLM Override Context (contextual information for LLM config resolution)
// Matches the decision matrix stack: conversationId (CONVERSATION), inboxId (INBOX), businessEntityId (BUSINESS_ENTITY)

export interface OverrideContext {
  assistantId?: ObjectId;
  conversationId?: string;
  inboxId?: string;
  businessEntityId?: ObjectId;
}
// LLM Config Override Filter (for database queries)

export interface OverrideFilter {
  tenantId?: ObjectId;
  processType?: LLMProcessType;
  agentId?: LLMAgentId;
  level?: LLMOverrideLevel;
  assistantId?: ObjectId;
  conversationId?: string;
  inboxId?: string;
  businessEntityId?: ObjectId;
  deletedAt?: { $exists: boolean; };
}
// LLM Config Override (decision matrix - stored separately)

export interface LlmConfigOverrideDoc {
  _id: ObjectId;
  tenantId: ObjectId;
  processType: LLMProcessType;
  agentId?: string; // LLMAgentId - specific agent (optional)
  assistantId?: ObjectId; // Reference to assistant (optional)
  level: LLMOverrideLevel;

  // Context-specific IDs (replaces referenceId)
  conversationId?: string; // For CONVERSATION level
  inboxId?: string; // For INBOX level
  businessEntityId?: ObjectId; // For BUSINESS_ENTITY level
  llmModelConfigIds: ObjectId[];
  selectionStrategy: LlmSelectionStrategy;

  createdAt: Date;
  updatedAt?: Date;
}

