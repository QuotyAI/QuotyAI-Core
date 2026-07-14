import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';
import { initChatModel } from 'langchain/chat_models/universal';
import { LlmConfigError, LlmConfigErrorCode } from '../errors/llm-config.error.js';
import {
  LlmConfigOverrideDoc,
  OverrideContext,
  LlmProviderCredentialDoc,
  LangchainInitModelConfigDoc,
  LlmSelectionStrategy,
} from '../collections/byok.collections.js';
import { LLMProvider, LLMAgentId, LLMProcessType, LLMOverrideLevel } from '../schemas/enums.schema.js';
import type { TestModelConfigResponse } from '../schemas/settings/llm-config.schema.js';
import { EncryptionService } from './encryption.service.js';
import {
  LlmConfigStorage,
  LlmCredential,
  LlmModelConfig,
  LlmConfigOverride,
} from '../storage/llm-config-storage.js';
import { TenantStorage } from '../storage/tenant-storage.js';

// --- Types & Interfaces ---

type ContextStackEntry =
  | { level: LLMOverrideLevel.CONVERSATION; conversationId: string }
  | { level: LLMOverrideLevel.INBOX; inboxId: string }
  | { level: LLMOverrideLevel.BUSINESS_ENTITY; businessEntityId: ObjectId }
  | { level: LLMOverrideLevel.TENANT }
  | { level: LLMOverrideLevel.QUOTYAI_DEFAULT };

interface ResolveLlmConfigRequest {
  processType: LLMProcessType;
  tenantId: ObjectId;
  agentId?: LLMAgentId;
  context: OverrideContext;
}

interface CreateProviderCredentialData {
  name: string;
  provider: LLMProvider;
  apiKey: string;
  baseUrl?: string;
  additionalConfig?: Record<string, unknown>;
}

interface UpdateProviderCredentialData {
  name?: string;
  provider?: LLMProvider;
  apiKey?: string;
  baseUrl?: string;
  additionalConfig?: Record<string, unknown>;
}

interface CreateModelConfigData {
  name: string;
  llmProviderCredentialId: ObjectId;
  model: string;
  temperature?: number;
  maxTokens?: number;
  additionalModelConfig?: Record<string, unknown>;
  isActive?: boolean;
}

interface UpdateModelConfigData {
  name?: string;
  llmProviderCredentialId?: ObjectId;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  additionalModelConfig?: Record<string, unknown>;
  isActive?: boolean;
}

interface CreateOverrideData {
  processType: LLMProcessType;
  level: LLMOverrideLevel;
  llmModelConfigIds: ObjectId[];
  selectionStrategy: LlmSelectionStrategy;
  agentId?: string;
  assistantId?: ObjectId;
  conversationId?: string;
  inboxId?: string;
  businessEntityId?: ObjectId;
}

// --- Constants ---

const PROVIDER_TEST_TIMEOUT_MS = 10_000;

const DECISION_MATRICES: Record<LLMProcessType, LLMOverrideLevel[]> = {
  [LLMProcessType.SALES_ASSISTANT]: [
    LLMOverrideLevel.CONVERSATION,
    LLMOverrideLevel.INBOX,
    LLMOverrideLevel.BUSINESS_ENTITY,
    LLMOverrideLevel.TENANT,
    LLMOverrideLevel.QUOTYAI_DEFAULT,
  ],
  [LLMProcessType.MANAGEMENT_AGENT]: [
    LLMOverrideLevel.BUSINESS_ENTITY,
    LLMOverrideLevel.TENANT,
    LLMOverrideLevel.QUOTYAI_DEFAULT,
  ],
  [LLMProcessType.CODING_AGENT]: [
    LLMOverrideLevel.BUSINESS_ENTITY,
    LLMOverrideLevel.TENANT,
    LLMOverrideLevel.QUOTYAI_DEFAULT,
  ],
};

// --- Service ---

@injectable()
export class LlmConfigService {
  private readonly logger = getLogger(LlmConfigService.name);

  constructor(
    private readonly llmConfigStorage: LlmConfigStorage,
    private readonly tenantStorage: TenantStorage,
    private readonly encryptionService: EncryptionService,
  ) {
    this.logger.info('LlmConfigService initialized');
  }

  // --- Provider Credentials (Public) ---

  async createProviderCredential(tenantId: ObjectId, data: CreateProviderCredentialData): Promise<LlmCredential> {
    const dek = await this.getTenantDek(tenantId);
    const encryptedApiKey = this.encryptionService.encryptApiKey(data.apiKey, dek);

    const result = await this.llmConfigStorage.createProviderCredential({
      tenantId,
      name: data.name,
      provider: data.provider,
      apiKey: encryptedApiKey,
      baseUrl: data.baseUrl,
      additionalConfig: data.additionalConfig,
    });

    this.logger.info(`Created provider credential: ${data.name} for tenant: ${tenantId}`);
    return { ...result, apiKeyMasked: this.encryptionService.maskApiKey(data.apiKey) };
  }

  async findAllProviderCredentials(tenantId: ObjectId): Promise<LlmCredential[]> {
    const credentials = await this.llmConfigStorage.findAllProviderCredentials(tenantId);
    this.logger.info(`Found ${credentials.length} provider credentials for tenant: ${tenantId}`);
    if (credentials.length === 0) return credentials;

    const dek = await this.getTenantDek(tenantId);
    return Promise.all(
      credentials.map(async (c) => {
        const apiKeyMasked = await this.maskCredentialApiKey(c._id, dek);
        return apiKeyMasked ? { ...c, apiKeyMasked } : c;
      }),
    );
  }

  async findOneProviderCredential(tenantId: ObjectId, credentialId: ObjectId): Promise<LlmCredential | null> {
    const credential = await this.llmConfigStorage.findOneProviderCredential(tenantId, credentialId);
    if (!credential) {
      this.logger.warn(`Provider credential not found: ${credentialId} for tenant: ${tenantId}`);
      return null;
    }

    this.logger.info(`Found provider credential: ${credential.name} (${credentialId})`);
    const dek = await this.getTenantDek(tenantId);
    const apiKeyMasked = await this.maskCredentialApiKey(credential._id, dek);
    return apiKeyMasked ? { ...credential, apiKeyMasked } : credential;
  }

  async updateProviderCredential(tenantId: ObjectId, credentialId: ObjectId, data: UpdateProviderCredentialData): Promise<LlmCredential | null> {
    let encryptedApiKey: string | undefined;

    if (data.apiKey) {
      const dek = await this.getTenantDek(tenantId);
      encryptedApiKey = this.encryptionService.encryptApiKey(data.apiKey, dek);
    }

    const result = await this.llmConfigStorage.updateProviderCredential({
      tenantId,
      credentialId,
      name: data.name,
      provider: data.provider,
      apiKey: encryptedApiKey,
      baseUrl: data.baseUrl,
      additionalConfig: data.additionalConfig,
    });

    if (result) {
      this.logger.info(`Updated provider credential: ${result.name} (${credentialId})`);
      if (data.apiKey) {
        return { ...result, apiKeyMasked: this.encryptionService.maskApiKey(data.apiKey) };
      }
    }
    return result;
  }

  async deleteProviderCredential(tenantId: ObjectId, credentialId: ObjectId): Promise<boolean> {
    const result = await this.llmConfigStorage.deleteProviderCredential({ tenantId, credentialId });
    if (result) {
      this.logger.info(`Soft deleted provider credential: ${credentialId}`);
    }
    return result;
  }

  async testProviderCredential(credential: LlmCredential): Promise<boolean> {
    this.logger.info(`Testing provider credential: ${credential.name} (${credential.provider})`);

    const raw = await this.llmConfigStorage.getRawProviderCredentialById(credential._id);
    if (!raw) {
      throw new Error(`Provider credential not found: ${credential._id}`);
    }

    const dek = await this.getTenantDek(credential.tenantId);
    const decrypted = this.transformCredential(raw, dek, false);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), PROVIDER_TEST_TIMEOUT_MS);

    try {
      switch (credential.provider) {
        case LLMProvider.OPENAI:
          await this.testOpenAI(decrypted, controller.signal);
          break;
        case LLMProvider.ANTHROPIC:
          await this.testAnthropic(decrypted, controller.signal);
          break;
        case LLMProvider.GOOGLE_GENAI:
        case LLMProvider.GOOGLE_VERTEXAI:
          await this.testGoogle(decrypted, controller.signal);
          break;
        case LLMProvider.AZURE_OPENAI:
          await this.testAzureOpenAI(decrypted, controller.signal);
          break;
        default:
          if (!decrypted.apiKey) throw new Error('API key is required');
          this.logger.warn(`No test implemented for provider: ${credential.provider}`);
      }

      clearTimeout(timeout);
      this.logger.info(`Provider credential test successful: ${credential.name}`);
      return true;
    } catch (error: unknown) {
      clearTimeout(timeout);
      const err = error instanceof Error ? error : new Error(String(error));
      this.logger.error(`Provider credential test failed: ${err.message}`);
      throw error;
    }
  }

  // --- Model Configs (Public) ---

  async createModelConfig(tenantId: ObjectId, data: CreateModelConfigData): Promise<LlmModelConfig> {
    const existingConfigs = await this.llmConfigStorage.findAllModelConfigs(tenantId);
    const isFirstModelConfig = existingConfigs.length === 0;

    const result = await this.llmConfigStorage.createModelConfig({
      tenantId,
      name: data.name,
      llmProviderCredentialId: data.llmProviderCredentialId,
      model: data.model,
      temperature: data.temperature,
      maxTokens: data.maxTokens,
      additionalModelConfig: data.additionalModelConfig,
      isActive: data.isActive,
    });
    this.logger.info(`Created model config: ${data.name} for tenant: ${tenantId}`);

    if (isFirstModelConfig) {
      await this.createTenantLevelDefaults(tenantId, result._id);
    }

    return result;
  }

  async updateModelConfig(tenantId: ObjectId, configId: ObjectId, data: UpdateModelConfigData): Promise<LlmModelConfig | null> {
    const result = await this.llmConfigStorage.updateModelConfig({
      tenantId,
      configId,
      name: data.name,
      llmProviderCredentialId: data.llmProviderCredentialId,
      model: data.model,
      temperature: data.temperature,
      maxTokens: data.maxTokens,
      additionalModelConfig: data.additionalModelConfig,
      isActive: data.isActive,
    });
    if (result) {
      this.logger.info(`Updated model config: ${result.name} (${configId})`);
    }
    return result;
  }

  async testModelConfig(tenantId: ObjectId, modelConfigId: ObjectId): Promise<TestModelConfigResponse> {
    const startTime = Date.now();
    this.logger.info(`Testing model config: ${modelConfigId} for tenant: ${tenantId}`);

    const llmConfig = await this.buildSingleModelConfig(modelConfigId, true, tenantId);
    if (!llmConfig) {
      throw new Error(`Model config not found: ${modelConfigId}`);
    }

    try {
      const model = await initChatModel(llmConfig.model, {
        ...llmConfig.additionalConfig,
        modelProvider: llmConfig.provider,
      });

      const result = await model.invoke([
        new SystemMessage('You are a helpful assistant. Respond with exactly one word: hello'),
        new HumanMessage('Say hello'),
      ]);

      const durationMs = Date.now() - startTime;
      const responseContent = typeof result.content === 'string'
        ? result.content
        : JSON.stringify(result.content);

      const tokenUsage = result.usage_metadata
        ? {
            prompt: result.usage_metadata.input_tokens ?? 0,
            completion: result.usage_metadata.output_tokens ?? 0,
            total: result.usage_metadata.total_tokens ?? 0,
          }
        : undefined;

      this.logger.info(`Model config test successful: ${modelConfigId}`, {
        durationMs,
        response: responseContent.substring(0, 100),
      });

      return {
        success: true,
        message: 'Model test completed successfully',
        response: responseContent,
        model: llmConfig.model,
        provider: llmConfig.provider,
        durationMs,
        tokenUsage,
      };
    } catch (error) {
      const durationMs = Date.now() - startTime;
      const err = error instanceof Error ? error : new Error(String(error));
      this.logger.error(`Model config test failed: ${modelConfigId}`, { durationMs, error: err.message });

      return {
        success: false,
        message: err.message,
        model: llmConfig.model,
        provider: llmConfig.provider,
        durationMs,
      };
    }
  }

  // --- Overrides (Public) ---

  async createOverride(tenantId: ObjectId, data: CreateOverrideData): Promise<LlmConfigOverride> {
    const result = await this.llmConfigStorage.createOverride({
      tenantId,
      processType: data.processType,
      level: data.level,
      llmModelConfigIds: data.llmModelConfigIds,
      selectionStrategy: data.selectionStrategy,
      agentId: data.agentId,
      assistantId: data.assistantId,
      conversationId: data.conversationId,
      inboxId: data.inboxId,
      businessEntityId: data.businessEntityId,
    });
    this.logger.info(`Created config override for ${data.processType} at ${data.level} level`);
    return result;
  }

  async updateOverride(overrideId: ObjectId, data: Partial<LlmConfigOverrideDoc>): Promise<LlmConfigOverride | null> {
    const result = await this.llmConfigStorage.updateOverride({
      overrideId,
      processType: data.processType,
      level: data.level,
      llmModelConfigIds: data.llmModelConfigIds,
      selectionStrategy: data.selectionStrategy,
      agentId: data.agentId,
      assistantId: data.assistantId,
      conversationId: data.conversationId,
      inboxId: data.inboxId,
      businessEntityId: data.businessEntityId,
    });
    if (result) {
      this.logger.info(`Updated config override: ${overrideId}`);
    }
    return result;
  }

  // --- Resolution (Public) ---

  resolveDefault(): LangchainInitModelConfigDoc {
    return {
      provider: LLMProvider.GOOGLE_GENAI,
      model: `${LLMProvider.GOOGLE_GENAI}:gemini-2.5-flash`,
      apiKey: '',
      baseUrl: undefined,
      additionalConfig: {},
    };
  }

  async resolve(request: ResolveLlmConfigRequest): Promise<LangchainInitModelConfigDoc> {
    const { processType, tenantId, context } = request;

    const priorityStack = DECISION_MATRICES[processType] || [LLMOverrideLevel.QUOTYAI_DEFAULT];
    const contextStack = this.buildContextStack(priorityStack, context);
    const overrides = await this.llmConfigStorage.findOverridesByFilter({ tenantId });

    for (const level of priorityStack) {
      if (!contextStack.has(level)) continue;

      const override = this.findOverrideForLevel(overrides, level, contextStack.get(level));
      if (override) {
        this.logger.info(`Resolved LLM config via ${level} override: ${override._id}`);
        return this.buildLangchainConfig(override.llmModelConfigIds, override.selectionStrategy, tenantId, override._id);
      }
    }

    this.logger.info(`No override found for tenant: ${tenantId}`);
    throw new LlmConfigError(
      LlmConfigErrorCode.LLM_CONFIG_OVERRIDE_NOT_FOUND,
      `No LLM configuration override found for tenant ${tenantId}. Please configure BYOK.`,
    );
  }

  // --- Private: Credential Helpers ---

  private async getTenantDek(tenantId: ObjectId): Promise<Buffer> {
    const tenant = await this.tenantStorage.getTenantById(tenantId);
    if (!tenant) {
      throw new Error(`Tenant not found: ${tenantId}`);
    }

    if (tenant.encryptedDek) {
      return this.encryptionService.unwrapDek(tenant.encryptedDek);
    }

    const dek = this.encryptionService.generateTenantDek();
    const wrappedDek = this.encryptionService.wrapDek(dek);
    await this.tenantStorage.updateTenantDek({ tenantId, encryptedDek: wrappedDek });
    this.logger.info(`Generated and stored new DEK for tenant: ${tenantId}`);
    return dek;
  }

  private transformCredential(credential: LlmProviderCredentialDoc, dek: Buffer, mask: boolean): LlmProviderCredentialDoc {
    if (!this.encryptionService.isEncrypted(credential.apiKey)) return credential;
    const plaintext = this.encryptionService.decryptApiKey(credential.apiKey, dek);
    return { ...credential, apiKey: mask ? this.encryptionService.maskApiKey(plaintext) : plaintext };
  }

  private async maskCredentialApiKey(credentialId: ObjectId, dek: Buffer): Promise<string | undefined> {
    const raw = await this.llmConfigStorage.getRawProviderCredentialById(credentialId);
    if (!raw) return undefined;
    return this.transformCredential(raw, dek, true).apiKey;
  }

  // --- Private: Test Helpers ---

  private async testProviderApi(
    url: string,
    options: RequestInit,
    signal?: AbortSignal,
    isError?: (response: Response) => boolean,
  ): Promise<void> {
    const response = await fetch(url, { ...options, signal });
    const failed = isError ? isError(response) : !response.ok;
    if (failed) {
      const fallback = { error: { message: `HTTP ${response.status}` } };
      const body = (await response.json().catch(() => fallback)) as { error?: { message?: string } };
      throw new Error(body.error?.message || `HTTP ${response.status}`);
    }
  }

  private async testOpenAI(credential: LlmProviderCredentialDoc, signal?: AbortSignal): Promise<void> {
    const baseUrl = credential.baseUrl || 'https://api.openai.com/v1';
    await this.testProviderApi(`${baseUrl}/models`, {
      headers: { Authorization: `Bearer ${credential.apiKey}` },
    }, signal);
  }

  private async testAnthropic(credential: LlmProviderCredentialDoc, signal?: AbortSignal): Promise<void> {
    const baseUrl = credential.baseUrl || 'https://api.anthropic.com';
    await this.testProviderApi(`${baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'x-api-key': credential.apiKey!,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: 'claude-3-haiku-20240307',
        max_tokens: 1,
        messages: [{ role: 'user', content: 'test' }],
      }),
    }, signal, (res) => res.status === 401 || res.status === 403);
  }

  private async testGoogle(credential: LlmProviderCredentialDoc, signal?: AbortSignal): Promise<void> {
    if (!credential.apiKey) throw new Error('API key is required for Google AI');
    const baseUrl = credential.baseUrl || 'https://generativelanguage.googleapis.com/v1';
    await this.testProviderApi(
      `${baseUrl}/models?key=${encodeURIComponent(credential.apiKey)}`,
      {},
      signal,
    );
  }

  private async testAzureOpenAI(credential: LlmProviderCredentialDoc, signal?: AbortSignal): Promise<void> {
    if (!credential.baseUrl) throw new Error('Base URL is required for Azure OpenAI');
    await this.testProviderApi(`${credential.baseUrl}/openai/models?api-version=2023-05-15`, {
      headers: { 'api-key': credential.apiKey! },
    }, signal);
  }

  // --- Private: Model Config Helpers ---

  private async createTenantLevelDefaults(tenantId: ObjectId, modelConfigId: ObjectId): Promise<void> {
    this.logger.info('Creating tenant-level default overrides for first model config', { tenantId, modelConfigId });

    const processTypes = [
      LLMProcessType.SALES_ASSISTANT,
      LLMProcessType.MANAGEMENT_AGENT,
      LLMProcessType.CODING_AGENT,
    ];

    const existingOverrides = await this.llmConfigStorage.findOverridesByFilter({
      tenantId,
      level: LLMOverrideLevel.TENANT,
    });
    const existingProcessTypes = new Set(existingOverrides.map((o) => o.processType));

    for (const processType of processTypes) {
      if (existingProcessTypes.has(processType)) {
        this.logger.info(`Tenant-level override already exists for ${processType}, skipping`, { tenantId });
        continue;
      }

      await this.createOverride(tenantId, {
        processType,
        level: LLMOverrideLevel.TENANT,
        llmModelConfigIds: [modelConfigId],
        selectionStrategy: 'priority',
      });
      this.logger.info(`Created tenant-level default override for ${processType}`, { tenantId, modelConfigId });
    }
  }

  private async buildLangchainConfig(
    modelConfigIds: ObjectId[],
    selectionStrategy: LlmSelectionStrategy,
    tenantId?: ObjectId,
    overrideId?: ObjectId,
  ): Promise<LangchainInitModelConfigDoc> {
    const primaryConfig = await this.buildSingleModelConfig(modelConfigIds[0], true, tenantId);
    if (!primaryConfig) {
      throw new Error(`Primary model config not found: ${modelConfigIds[0]}`);
    }

    const modelConfigs: LangchainInitModelConfigDoc[] = [primaryConfig];

    for (let i = 1; i < modelConfigIds.length; i++) {
      const entry = await this.buildSingleModelConfig(modelConfigIds[i], false, tenantId);
      if (entry) {
        modelConfigs.push(entry);
      }
    }

    return {
      ...primaryConfig,
      _llmOverrideId: overrideId,
      modelConfigs,
      selectionStrategy,
    };
  }

  private async buildSingleModelConfig(
    modelConfigId: ObjectId,
    required: boolean,
    tenantId?: ObjectId,
  ): Promise<LangchainInitModelConfigDoc | undefined> {
    try {
      const modelConfig = await this.llmConfigStorage.getRawModelConfigById(modelConfigId);
      if (!modelConfig || modelConfig.deletedAt) {
        if (required) throw new Error(`Model config not found: ${modelConfigId}`);
        this.logger.warn(`Model config not found: ${modelConfigId}`);
        return undefined;
      }

      if (tenantId && modelConfig.tenantId.toString() !== tenantId.toString()) {
        if (required) throw new Error(`Model config ${modelConfigId} does not belong to tenant ${tenantId}`);
        this.logger.warn(`Model config ${modelConfigId} does not belong to tenant ${tenantId}`);
        return undefined;
      }

      const credential = await this.llmConfigStorage.getRawProviderCredentialById(modelConfig.llmProviderCredentialId);
      if (!credential || credential.deletedAt) {
        if (required) throw new Error(`Provider credential not found: ${modelConfig.llmProviderCredentialId}`);
        this.logger.warn(`Provider credential not found: ${modelConfig.llmProviderCredentialId}`);
        return undefined;
      }

      if (tenantId && credential.tenantId.toString() !== tenantId.toString()) {
        if (required) throw new Error(`Provider credential ${credential._id} does not belong to tenant ${tenantId}`);
        this.logger.warn(`Provider credential ${credential._id} does not belong to tenant ${tenantId}`);
        return undefined;
      }

      const dek = tenantId ? await this.getTenantDek(tenantId) : Buffer.alloc(0);
      const apiKey = this.transformCredential(credential, dek, false).apiKey;

      return {
        provider: credential.provider,
        model: `${modelConfig.model}`,
        apiKey,
        baseUrl: credential.baseUrl,
        additionalConfig: {
          apiKey,
          ...credential.additionalConfig,
          ...modelConfig.additionalModelConfig,
        },
        _modelConfigId: modelConfigId,
      };
    } catch (error) {
      this.logger.error(`Error building model config ${modelConfigId}: ${error}`);
      if (required) throw error;
      return undefined;
    }
  }

  // --- Private: Resolution Helpers ---

  private buildContextStack(
    priorityStack: LLMOverrideLevel[],
    context: OverrideContext,
  ): Map<LLMOverrideLevel, ContextStackEntry> {
    const stack = new Map<LLMOverrideLevel, ContextStackEntry>();

    for (const level of priorityStack) {
      switch (level) {
        case LLMOverrideLevel.CONVERSATION:
          if (context.conversationId) {
            stack.set(level, { level, conversationId: context.conversationId });
          }
          break;
        case LLMOverrideLevel.INBOX:
          if (context.inboxId) {
            stack.set(level, { level, inboxId: context.inboxId });
          }
          break;
        case LLMOverrideLevel.BUSINESS_ENTITY:
          if (context.businessEntityId) {
            stack.set(level, { level, businessEntityId: context.businessEntityId });
          }
          break;
        case LLMOverrideLevel.TENANT:
          stack.set(level, { level });
          break;
        case LLMOverrideLevel.QUOTYAI_DEFAULT:
          stack.set(level, { level });
          break;
      }
    }

    return stack;
  }

  private findOverrideForLevel(
    overrides: LlmConfigOverride[],
    level: LLMOverrideLevel,
    contextEntry?: ContextStackEntry,
  ): LlmConfigOverride | undefined {
    return overrides.find((ov) => {
      if (ov.level !== level) return false;

      if (contextEntry) {
        switch (contextEntry.level) {
          case LLMOverrideLevel.CONVERSATION:
            return ov.conversationId === contextEntry.conversationId;
          case LLMOverrideLevel.INBOX:
            return ov.inboxId === contextEntry.inboxId;
          case LLMOverrideLevel.BUSINESS_ENTITY:
            return ov.businessEntityId?.toString() === contextEntry.businessEntityId.toString();
          default:
            return true;
        }
      }

      return true;
    });
  }
}
