import { Db, MongoClient, ObjectId } from 'mongodb';
import { getLogger } from '@logtape/logtape';
import {
  BusinessEntityDoc,
  BusinessEntitySocialMediaDataDoc,
  CuratedDialogExampleDoc,
  BusinessEntityReceiptDoc,
  BusinessEntityIntegrationDoc
} from '../collections/businesses.collections.js';
import { ApiKeyDoc } from '../collections/api-keys.collections.js';
import { UserTenantDoc } from '../collections/users-tenants.collections.js';
import { UserDoc } from '../collections/users-tenants.collections.js';
import { TenantDoc } from '../collections/users-tenants.collections.js';
import { ExternalChatwootAccountDoc } from '../collections/omnichannel.collections.js';
import { SalesAssistantPlaygroundTestDialogDoc } from '../collections/assistants.collections.js';
import { ExternalChatwootReviewedConversationDoc } from '../collections/omnichannel.collections.js';
import { ChatwootInboxBridgeDoc } from '../collections/omnichannel.collections.js';
import { ManagementAssistantDoc } from '../collections/assistants.collections.js';
import { SalesAssistantDoc } from '../collections/assistants.collections.js';
import { SalesAssistantConversationStateDoc } from '../collections/assistants.collections.js';
import { VoiceInboxSessionDoc } from '../collections/omnichannel.collections.js';
import { VoiceInboxDoc } from '../collections/omnichannel.collections.js';
import { BusinessEntityAttachmentFileDoc } from '../collections/businesses.collections.js';
import { NativeInboxFacebookMessageDoc } from '../collections/omnichannel.collections.js';
import { NativeInboxTelegramMessageDoc } from '../collections/omnichannel.collections.js';
import { NativeInboxContactDoc } from '../collections/omnichannel.collections.js';
import { NativeInboxConversationDoc } from '../collections/omnichannel.collections.js';
import { NativeInboxDoc } from '../collections/omnichannel.collections.js';
import { CrossTenantAnalyticalEventDoc } from '../collections/analytics.collections.js';
import { CrossTenantAnalyticalEventSubscriptionDoc } from '../collections/analytics.collections.js';
import { CrossTenantAnalyticalEventNotificationDoc } from '../collections/analytics.collections.js';
import { LlmConfigOverrideDoc } from '../collections/byok.collections.js';
import { LlmModelConfigDoc } from '../collections/byok.collections.js';
import { LlmProviderCredentialDoc } from '../collections/byok.collections.js';
import { LangchainObservabilityRunDoc, SalesAssistantPipelineRunDoc } from '../collections/observability.collections.js';
import {
  BusinessCodeBaseFileVersionDoc,
  BusinessCodeBaseGenerationDoc,
  BusinessCodeBaseStagingAreaDoc,
  BusinessCodeBaseEnvironmentEventDoc,
} from '../collections/business-code-base.collections.js';
import { injectable } from 'tsyringe';

@injectable()
export class QuotyAIMongoDb extends Db {
  public get businessEntitiesCollection() {
    return this.collection<BusinessEntityDoc>('business-entities');
  }

  public get voiceInboxCollection() {
    return this.collection<VoiceInboxDoc>('voice-inboxes');
  }

  public get voiceInboxSessionCollection() {
    return this.collection<VoiceInboxSessionDoc>('voice-inbox-sessions');
  }

  public get businessEntityAttachmentsCollection() {
    return this.collection<BusinessEntityAttachmentFileDoc>('business-entity-attachments');
  }

  public get businessEntitySocialMediaDataCollection() {
    return this.collection<BusinessEntitySocialMediaDataDoc>('business-entity-social-media-data');
  }

  public get businessEntityReceiptsCollection() {
    return this.collection<BusinessEntityReceiptDoc>('business-entities-receipts');
  }

  public get businessEntityIntegrationsCollection() {
    return this.collection<BusinessEntityIntegrationDoc>('business-entities-integrations');
  }


  public get apiKeyCollection() {
    return this.collection<ApiKeyDoc>('api-keys');
  }

  public get nativeInboxCollection() {
    return this.collection<NativeInboxDoc>('native-inboxes');
  }

  public get nativeInboxContactsCollection() {
    return this.collection<NativeInboxContactDoc>('native-inbox-contacts');
  }

  public get nativeInboxConversationsCollection() {
    return this.collection<NativeInboxConversationDoc>('native-inbox-conversations');
  }

  public get telegramRawMessagesCollection() {
    return this.collection<NativeInboxTelegramMessageDoc>('native-inbox-telegram-messages');
  }

  public get facebookRawMessagesCollection() {
    return this.collection<NativeInboxFacebookMessageDoc>('native-inbox-facebook-messages');
  }

  public get curatedDialogExamplesCollection() {
    return this.collection<CuratedDialogExampleDoc>('curated-dialog-examples');
  }

  public get playgroundTestDialogsCollection() {
    return this.collection<SalesAssistantPlaygroundTestDialogDoc>('playground-test-dialogs');
  }

  public get tenantsCollection() {
    return this.collection<TenantDoc>('tenants');
  }

  public get usersCollection() {
    return this.collection<UserDoc>('users');
  }

  public get userTenantsCollection() {
    return this.collection<UserTenantDoc>('user-tenants');
  }

  public get salesAssistantsCollection() {
    return this.collection<SalesAssistantDoc>('sales-assistants');
  }

  public get salesAssistantConversationStatesCollection() {
    return this.collection<SalesAssistantConversationStateDoc>('sales-assistant-conversation-states');
  }

  public get managementAssistantsCollection() {
    return this.collection<ManagementAssistantDoc>('management-assistants');
  }

  public get chatwootInboxBridgesCollection() {
    return this.collection<ChatwootInboxBridgeDoc>('chatwoot-inbox-bridges');
  }

  public get externalChatwootAccountsCollection() {
    return this.collection<ExternalChatwootAccountDoc>('external-chatwoot-accounts');
  }

  public get externalChatwootReviewedConversationsCollection() {
    return this.collection<ExternalChatwootReviewedConversationDoc>('external-chatwoot-reviewed-conversations');
  }

  public get salesAssistantRunsCollection() {
    return this.collection<SalesAssistantPipelineRunDoc>('sales-assistant-pipeline-runs');
  }

  public get langchainObservabilityRunsCollection() {
    return this.collection<LangchainObservabilityRunDoc>('langchain-observability-runs');
  }

  public get langChainRunsCollection() {
    return this.collection<import('../collections/langchain-runs.collection.js').LangChainRunDoc>('langchain-runs');
  }

  public get traceSessionsCollection() {
    return this.collection<import('../collections/trace-sessions.collection.js').TraceSessionDoc>('trace-sessions');
  }

  public get llmProviderCredentialsCollection() {
    return this.collection<LlmProviderCredentialDoc>('llm-provider-credentials');
  }

  public get llmModelConfigsCollection() {
    return this.collection<LlmModelConfigDoc>('llm-model-configs');
  }

  public get llmConfigOverridesCollection() {
    return this.collection<LlmConfigOverrideDoc>('llm-config-overrides');
  }

  public get crossTenantAnalyticalEventsCollection() {
    return this.collection<CrossTenantAnalyticalEventDoc>('cross-tenant-analytical-events');
  }

  public get crossTenantAnalyticalEventSubscriptionsCollection() {
    return this.collection<CrossTenantAnalyticalEventSubscriptionDoc>('cross-tenant-analytical-event-subscriptions');
  }

  public get crossTenantAnalyticalEventNotificationsCollection() {
    return this.collection<CrossTenantAnalyticalEventNotificationDoc>('cross-tenant-analytical-event-notifications');
  }

  public get businessCodeBaseFileVersionsCollection() {
    return this.collection<BusinessCodeBaseFileVersionDoc>('business-code-base-file-versions');
  }

  public get businessCodeBaseGenerationsCollection() {
    return this.collection<BusinessCodeBaseGenerationDoc>('business-code-base-generations');
  }

  public get businessCodeBaseStagingAreasCollection() {
    return this.collection<BusinessCodeBaseStagingAreaDoc>('business-code-base-staging-areas');
  }

  public get businessCodeBaseEnvironmentEventsCollection() {
    return this.collection<BusinessCodeBaseEnvironmentEventDoc>('business-code-base-environment-events');
  }
}

let cachedClient: MongoClient | null = null;
let cachedDb: QuotyAIMongoDb | null = null;

export const closeDatabase = async (): Promise<void> => {
  if (cachedClient) {
    const logger = getLogger('database');
    await cachedClient.close();
    cachedClient = null;
    cachedDb = null;
    logger.info('MongoDB connection closed');
  }
};

export const connectToDatabase = async () => {
  if (cachedClient && cachedDb) {
    return cachedDb;
  }

  const logger = getLogger('database');
  try {
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) {
      throw new Error('MONGODB_URI environment variable is not defined');
    }

    logger.debug(`MongoDB URI: ${mongoUri}`);

    const maxPoolSize = parseInt(process.env.MONGODB_MAX_POOL_SIZE || '10', 10);
    const mongoClient = new MongoClient(mongoUri, {
      ignoreUndefined: true,
      maxPoolSize,
      minPoolSize: 1,
      maxIdleTimeMS: 30000,
      serverSelectionTimeoutMS: 5000,
    });

    await mongoClient.connect();
    logger.info('Connected to MongoDB');
    const db = mongoClient.db('quotyai');

    // Create unique sparse index on externalId + inboxId for Telegram messages
    await db.collection('native-inbox-telegram-messages').createIndex(
      { externalId: 1, inboxId: 1 },
      { unique: true, sparse: true, name: 'externalId_inboxId_unique' }
    );
    logger.info('Created unique index on native-inbox-telegram-messages');

    // Create unique sparse index on externalId + inboxId for Facebook messages
    await db.collection('native-inbox-facebook-messages').createIndex(
      { externalId: 1, inboxId: 1 },
      { unique: true, sparse: true, name: 'externalId_inboxId_unique' }
    );
    logger.info('Created unique index on native-inbox-facebook-messages');

    // Create cross-tenant analytical events collection and indexes
    await db.collection('cross-tenant-analytical-events').createIndex(
      { tenantId: 1, createdAt: -1 },
      { name: 'tenantId_createdAt_idx' }
    );
    await db.collection('cross-tenant-analytical-events').createIndex(
      { type: 1, createdAt: -1 },
      { name: 'type_createdAt_idx' }
    );
    await db.collection('cross-tenant-analytical-events').createIndex(
      { actorId: 1 },
      { name: 'actorId_idx' }
    );
    logger.info('Created indexes on cross-tenant-analytical-events');

    // Create cross-tenant analytical event subscriptions collection and indexes
    await db.collection('cross-tenant-analytical-event-subscriptions').createIndex(
      { tenantId: 1 },
      { name: 'tenantId_idx' }
    );
    await db.collection('cross-tenant-analytical-event-subscriptions').createIndex(
      { isActive: 1 },
      { name: 'isActive_idx' }
    );
    logger.info('Created indexes on cross-tenant-analytical-event-subscriptions');

    // Create cross-tenant analytical event notifications collection and indexes
    await db.collection('cross-tenant-analytical-event-notifications').createIndex(
      { subscriptionId: 1, createdAt: -1 },
      { name: 'subscriptionId_createdAt_idx' }
    );
    await db.collection('cross-tenant-analytical-event-notifications').createIndex(
      { deliveryStatus: 1 },
      { name: 'deliveryStatus_idx' }
    );
    await db.collection('cross-tenant-analytical-event-notifications').createIndex(
      { eventId: 1, subscriptionId: 1 },
      { unique: true, name: 'eventId_subscriptionId_unique' }
    );
    logger.info('Created indexes on cross-tenant-analytical-event-notifications');

    // Create llm-observability-runs collection and indexes
    await db.collection('llm-observability-runs').createIndex(
      { traceId: 1 },
      { name: 'traceId_idx' }
    );
    await db.collection('llm-observability-runs').createIndex(
      { tenantId: 1, createdAt: -1 },
      { name: 'tenantId_createdAt_idx' }
    );
    await db.collection('llm-observability-runs').createIndex(
      { spanId: 1 },
      { unique: true, name: 'spanId_unique' }
    );
    await db.collection('llm-observability-runs').createIndex(
      { correlationConversationId: 1, createdAt: -1 },
      { name: 'conversationId_createdAt_idx' }
    );
    logger.info('Created indexes on llm-observability-runs');

    // Create langchain-runs collection and indexes (decoupled tracing)
    await db.collection('langchain-runs').createIndex(
      { runId: 1 },
      { unique: true, name: 'runId_unique' }
    );
    await db.collection('langchain-runs').createIndex(
      { traceId: 1, dottedOrder: 1 },
      { name: 'traceId_dottedOrder_idx' }
    );
    await db.collection('langchain-runs').createIndex(
      { parentRunId: 1 },
      { name: 'parentRunId_idx' }
    );
    await db.collection('langchain-runs').createIndex(
      { 'extra.metadata.message_id': 1 },
      { name: 'messageId_idx', sparse: true }
    );
    logger.info('Created indexes on langchain-runs');

    // Create trace-sessions collection and indexes (business correlation)
    await db.collection('trace-sessions').createIndex(
      { tenantId: 1, businessEntityId: 1, createdAt: -1 },
      { name: 'tenant_be_createdAt_idx' }
    );
    await db.collection('trace-sessions').createIndex(
      { traceId: 1 },
      { unique: true, name: 'traceId_unique' }
    );
    await db.collection('trace-sessions').createIndex(
      { rootRunId: 1 },
      { name: 'rootRunId_idx' }
    );
    await db.collection('trace-sessions').createIndex(
      { correlationConversationId: 1, createdAt: -1 },
      { name: 'conversationId_createdAt_idx' }
    );
    await db.collection('trace-sessions').createIndex(
      { assistantPipelineRunId: 1 },
      { name: 'pipelineRunId_idx' }
    );
    await db.collection('trace-sessions').createIndex(
      { assistantBuildId: 1 },
      { name: 'buildId_idx' }
    );
    logger.info('Created indexes on trace-sessions');

    // Create business-code-base indexes
    await db.collection('business-code-base-file-versions').createIndex(
      { tenantId: 1, businessEntityId: 1, createdAt: -1 },
      { name: 'tenant_be_createdAt_idx' },
    );
    await db.collection('business-code-base-generations').createIndex(
      { tenantId: 1, businessEntityId: 1, environment: 1, createdAt: -1 },
      { name: 'tenant_be_env_createdAt_idx' },
    );
    await db.collection('business-code-base-generations').createIndex(
      { tenantId: 1, businessEntityId: 1, environment: 1, state: 1 },
      { name: 'tenant_be_env_state_idx' },
    );
    await db.collection('business-code-base-staging-areas').createIndex(
      { tenantId: 1, businessEntityId: 1, threadId: 1, state: 1 },
      { name: 'tenant_be_thread_state_idx' },
    );
    await db.collection('business-code-base-environment-events').createIndex(
      { tenantId: 1, businessEntityId: 1, environment: 1, performedAt: -1 },
      { name: 'tenant_be_env_performedAt_idx' },
    );
    logger.info('Created indexes on business-code-base-*');

    await db.collection('thread_metadata').createIndex(
      { tenantId: 1, businessEntityId: 1, lastMessageAt: -1 },
      { name: 'tenant_be_lastMessageAt_idx' },
    );
    logger.info('Created index on thread_metadata');

    // Create a proper instance of QuotyAIMongoDb by extending the Db instance
    Object.setPrototypeOf(db, QuotyAIMongoDb.prototype);
    cachedClient = mongoClient;
    cachedDb = db as QuotyAIMongoDb;
    return cachedDb;
  } catch (error) {
    logger.error(`Error connecting to MongoDB {*}`, { error });
    throw error;
  }
};

