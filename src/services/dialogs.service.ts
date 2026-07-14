import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { CuratedDialogExampleDoc } from '../collections/businesses.collections.js';
import { SalesAssistantPlaygroundTestDialogDoc } from '../collections/assistants.collections.js';
import { DialogQuality, LLMProcessType } from '../schemas/enums.schema.js';
import { VectorEmbeddingService } from './vector-embedding.service.js';
import { DialogsStorage, PlaygroundDialogFilter } from '../storage/dialogs-storage.js';
import { LlmConfigService } from './llm-config.service.js';
import { CreateCuratedDialog, CreateManualCuratedDialog, CreatePlaygroundDialog, GetCuratedDialogsQuery, GetPlaygroundDialogsQuery, UpdatePlaygroundDialog } from '../schemas/businesses/dialogs.schema.js';

@injectable()
export class DialogsService {
  private readonly logger = getLogger(DialogsService.name);

  constructor(
    private readonly dialogsStorage: DialogsStorage,
    private readonly vectorEmbeddingService: VectorEmbeddingService,
    private readonly llmConfigService: LlmConfigService
  ) {}

  // ============================================================================
  // CURATED DIALOG METHODS
  // ============================================================================

  /**
   * Gets a single curated dialog example by ID
   */
  async getCuratedDialogExampleById(id: string, tenantId: ObjectId): Promise<CuratedDialogExampleDoc | null> {
    try {
      const result = await this.dialogsStorage.getCuratedDialogById(new ObjectId(id), tenantId);

      this.logger.debug(`Found curated dialog example ${id} for tenant ${tenantId}`);
      return result;
    } catch (error) {
      this.logger.error(`Failed to get curated dialog example ${id} for tenant ${tenantId}`, error as Error);
      throw error;
    }
  }

  /**
   * Gets curated dialog examples by business entity
   */
  async getCuratedDialogExamplesByBusinessEntity(businessEntityId: string, tenantId: ObjectId): Promise<CuratedDialogExampleDoc[]> {
    try {
      const results = await this.dialogsStorage.getCuratedDialogsByBusinessEntity(new ObjectId(businessEntityId), tenantId);

      this.logger.debug(`Found ${results.length} curated dialog examples for business entity ${businessEntityId}`);
      return results;
    } catch (error) {
      this.logger.error(`Failed to get curated dialog examples for business entity ${businessEntityId}`, error as Error);
      throw error;
    }
  }

  /**
   * Counts the number of curated dialog examples for a business entity
   */
  async countCuratedDialogExamplesByBusinessEntity(businessEntityId: string, tenantId: ObjectId): Promise<number> {
    try {
      const count = await this.dialogsStorage.countCuratedDialogsByBusinessEntity(new ObjectId(businessEntityId), tenantId);

      this.logger.debug(`Counted ${count} curated dialog examples for business entity ${businessEntityId}`);
      return count;
    } catch (error) {
      this.logger.error(`Failed to count curated dialog examples for business entity ${businessEntityId}`, error as Error);
      throw error;
    }
  }

  /**
   * Creates a new curated dialog example with manual input and embedding generation
   */
  async createManualCuratedDialogExample(dto: CreateManualCuratedDialog, tenantId: ObjectId): Promise<CuratedDialogExampleDoc | null> {
    try {
       // Get LLM configuration for the tenant
       const llmConfig = await this.llmConfigService.resolve({
         processType: LLMProcessType.SALES_ASSISTANT,
         tenantId,
         context: {}
       });
 
       const controller = new AbortController();
 
       // Generate embeddings for the main user message
      const embedding = await this.vectorEmbeddingService.generateEmbedding(dto.userMessage, llmConfig, controller.signal);

      // Generate embeddings for alternative messages (if provided)
      const alternativeEmbeddings = await Promise.all(
        [dto.alternativeUserMessage1, dto.alternativeUserMessage2, dto.alternativeUserMessage3]
          .filter((alt): alt is string => alt !== undefined)
          .map(async (alt: string) => {
            return this.vectorEmbeddingService.generateEmbedding(alt, llmConfig, controller.signal);
          })
      );

      // Parse entities if provided as JSON string
      let parsedEntities: any = undefined;
      if (dto.entities) {
        try {
          parsedEntities = JSON.parse(dto.entities);
        } catch (error) {
          this.logger.warn(`Failed to parse entities JSON, storing as string: ${error instanceof Error ? error.message : String(error)}`);
          parsedEntities = dto.entities;
        }
      }

      const dialogExample: CuratedDialogExampleDoc = {
        _id: new ObjectId(),
        tenantId,
        businessEntityId: new ObjectId(dto.businessEntityId),
        chatwootConversationId: dto.chatwootConversationId,
        chatwootMessageIds: dto.chatwootMessageIds,
        sourceBotId: new ObjectId(dto.sourceBotId),
        content: dto.userMessage, // Use userMessage as content for backward compatibility
        userMessage: dto.userMessage,
        agentResponse: dto.agentResponse,
        alternativeUserMessage1: dto.alternativeUserMessage1,
        alternativeUserMessageVectorEmbedding1: alternativeEmbeddings[0] || undefined,
        alternativeUserMessage2: dto.alternativeUserMessage2,
        alternativeUserMessageVectorEmbedding2: alternativeEmbeddings[1] || undefined,
        alternativeUserMessage3: dto.alternativeUserMessage3,
        alternativeUserMessageVectorEmbedding3: alternativeEmbeddings[2] || undefined,
        language: dto.language,
        intent: dto.intent,
        entities: parsedEntities,
        tags: dto.tags,
        quality: dto.quality,
        curatorNotes: dto.curatorNotes,
        userMessageVectorEmbedding: embedding,
        createdAt: new Date()
      };

      const createdExample = await this.dialogsStorage.createCuratedDialog(dialogExample);
      const dialogExampleId = createdExample._id.toString();

      this.logger.info(`Created manual curated dialog example ${dialogExampleId} for tenant ${tenantId}`);

      return createdExample;
    } catch (error) {
      this.logger.error(`Failed to create manual curated dialog example for tenant ${tenantId}`, error as Error);
      throw error;
    }
  }

  /**
   * Soft deletes a curated dialog example
   */
  async deleteCuratedDialogExample(id: string, tenantId: ObjectId): Promise<boolean> {
    try {
      const deleted = await this.dialogsStorage.deleteCuratedDialog(new ObjectId(id), tenantId);

      if (!deleted) {
        throw new Error(`Curated dialog example ${id} not found`);
      }

      this.logger.info(`Soft deleted curated dialog example ${id} for tenant ${tenantId}`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to delete curated dialog example ${id}`, error as Error);
      throw error;
    }
  }

  /**
   * Gets curated dialog examples by specific filters
   */
  async getCuratedDialogExamplesByFilters(tenantId: ObjectId, filters: GetCuratedDialogsQuery): Promise<CuratedDialogExampleDoc[]> {
    try {
      const pipeline: Record<string, unknown>[] = [
        { $match: { tenantId, deletedAt: { $exists: false } } }
      ];

      // Apply exact filters
      if (filters.language) {
        pipeline.push({ $match: { language: filters.language } });
      }

      if (filters.tags && filters.tags.length > 0) {
        pipeline.push({ $match: { tags: { $in: filters.tags } } });
      }

      if (filters.businessEntityId) {
        pipeline.push({ $match: { businessEntityId: new ObjectId(filters.businessEntityId) } });
      }

      if (filters.sourceBotId) {
        pipeline.push({ $match: { sourceBotId: new ObjectId(filters.sourceBotId) } });
      }

      // Sort by creation date (most recent first) for consistent RAG results
      pipeline.push({ $sort: { createdAt: -1 } });

      // Apply pagination
      if (filters.skip && filters.skip > 0) {
        pipeline.push({ $skip: filters.skip });
      }

      if (filters.limit && filters.limit > 0) {
        pipeline.push({ $limit: filters.limit });
      }

      const results = await this.dialogsStorage.getCuratedDialogCollection().aggregate(pipeline).toArray();

      this.logger.debug(`Found ${results.length} filtered curated dialog examples for tenant ${tenantId}`);
      return results as CuratedDialogExampleDoc[];
    } catch (error) {
      this.logger.error(`Failed to get filtered curated dialog examples for tenant ${tenantId}`, error as Error);
      throw error;
    }
  }

  /**
   * Alternative semantic search using $scoreFusion for score-based combination
   * Useful when you want different ranking behavior than reciprocal rank fusion
   */
  async searchCuratedDialogExamplesSemanticallyWithScoreFusion(tenantId: ObjectId, query: string, filters: GetCuratedDialogsQuery): Promise<CuratedDialogExampleDoc[]> {
     try {
       const llmConfig = await this.llmConfigService.resolve({
         processType: LLMProcessType.SALES_ASSISTANT,
         tenantId,
         context: {}
       });
 
       // Generate embedding for the search query
      const controller = new AbortController();
      const queryEmbedding = await this.vectorEmbeddingService.generateEmbedding(query, llmConfig, controller.signal);

      // Build base match conditions for filters
      const baseMatchConditions: Record<string, unknown> = {
        tenantId,
        deletedAt: { $exists: false }
      };

      if (filters.language) {
        baseMatchConditions.language = filters.language;
      }

      if (filters.tags && filters.tags.length > 0) {
        baseMatchConditions.tags = { $in: filters.tags };
      }

      if (filters.businessEntityId) {
        baseMatchConditions.businessEntityId = new ObjectId(filters.businessEntityId);
      }

      if (filters.sourceBotId) {
        baseMatchConditions.sourceBotId = new ObjectId(filters.sourceBotId);
      }

      // Create pipelines for score fusion (score-based combination)
      const pipelines: Record<string, unknown> = {};

      pipelines.scorePipeline1 = [
        {
          $vectorSearch: {
            index: 'curated-dialog-examples_vector_index',
            path: 'userMessageVectorEmbedding',
            queryVector: queryEmbedding,
            numCandidates: 1500,
            limit: 150
          }
        },
        { $match: { ...baseMatchConditions, userMessageVectorEmbedding: { $exists: true } } }
      ];

      pipelines.scorePipeline2 = [
        {
          $vectorSearch: {
            index: 'curated-dialog-examples_alternative_vector_index_1',
            path: 'alternativeUserMessageVectorEmbedding1',
            queryVector: queryEmbedding,
            numCandidates: 1000,
            limit: 100
          }
        },
        { $match: { ...baseMatchConditions, alternativeUserMessageVectorEmbedding1: { $exists: true } } }
      ];

      pipelines.scorePipeline3 = [
        {
          $vectorSearch: {
            index: 'curated-dialog-examples_alternative_vector_index_2',
            path: 'alternativeUserMessageVectorEmbedding2',
            queryVector: queryEmbedding,
            numCandidates: 1000,
            limit: 100
          }
        },
        { $match: { ...baseMatchConditions, alternativeUserMessageVectorEmbedding2: { $exists: true } } }
      ];

      // Use $scoreFusion for score-based combination (alternative to $rankFusion)
      const pipeline: Record<string, unknown>[] = [
        {
          $scoreFusion: {
            input: { pipelines },
            combination: {
              weights: {
                scorePipeline1: 0.5, // Higher weight for main embedding (50%)
                scorePipeline2: 0.25, // Equal weight for alternatives (25% each)
                scorePipeline3: 0.25
              }
            },
            scoreDetails: true
          }
        },
        {
          $project: {
            _id: 1,
            tenantId: 1,
            businessEntityId: 1,
            chatwootConversationId: 1,
            chatwootMessageIds: 1,
            sourceBotId: 1,
            content: 1,
            userMessage: 1,
            agentResponse: 1,
            alternativeUserMessage1: 1,
            alternativeUserMessage2: 1,
            alternativeUserMessage3: 1,
            language: 1,
            intent: 1,
            entities: 1,
            tags: 1,
            quality: 1,
            createdAt: 1,
            scoreDetails: { $meta: 'scoreDetails' },
            finalScore: { $meta: 'score' }
          }
        },
        { $sort: { finalScore: -1 } },
        { $skip: filters.skip || 0 },
        { $limit: filters.limit || 10 }
      ];

      const results = await this.dialogsStorage.getCuratedDialogCollection().aggregate(pipeline).toArray();

      this.logger.debug(`Found ${results.length} semantically similar curated dialog examples for tenant ${tenantId} with query: "${query}" using $scoreFusion`);
      return results as CuratedDialogExampleDoc[];
    } catch (error) {
      this.logger.error(`Failed to perform score fusion semantic search on curated dialog examples for tenant ${tenantId}: ${error instanceof Error ? error.message : String(error)}`, error as Error);
      throw error;
    }
  }

  // ============================================================================
  // PLAYGROUND TEST DIALOG METHODS
  // ============================================================================

  /**
   * Gets a single playground test dialog by ID
   */
  async getPlaygroundTestDialogById(id: string, tenantId: ObjectId): Promise<SalesAssistantPlaygroundTestDialogDoc | null> {
    try {
      const result = await this.dialogsStorage.getPlaygroundDialogById(new ObjectId(id), tenantId);

      this.logger.debug(`Found playground test dialog ${id} for tenant ${tenantId}`);
      return result;
    } catch (error) {
      this.logger.error(`Failed to get playground test dialog ${id} for tenant ${tenantId}`, error as Error);
      throw error;
    }
  }

  /**
   * Creates a new playground test dialog
   */
  async createPlaygroundTestDialog(dto: CreatePlaygroundDialog, tenantId: ObjectId): Promise<SalesAssistantPlaygroundTestDialogDoc | null> {
    try {
      const testDialog: SalesAssistantPlaygroundTestDialogDoc = {
        _id: new ObjectId(),
        tenantId,
        businessEntityId: new ObjectId(dto.businessEntityId),
        assistantId: dto.assistantId ? new ObjectId(dto.assistantId) : undefined,
        name: dto.name,
        description: dto.description,
        messages: dto.messages,
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const createdDialog = await this.dialogsStorage.createPlaygroundDialog(testDialog);
      const testDialogId = createdDialog._id.toString();

      this.logger.info(`Created playground test dialog ${testDialogId} for tenant ${tenantId}`);

      return createdDialog;
    } catch (error) {
      this.logger.error(`Failed to create playground test dialog for tenant ${tenantId}`, error as Error);
      throw error;
    }
  }

  /**
   * Updates an existing playground test dialog
   */
  async updatePlaygroundTestDialog(id: string, dto: UpdatePlaygroundDialog, tenantId: ObjectId): Promise<SalesAssistantPlaygroundTestDialogDoc | null> {
    try {
      const updateData: Partial<SalesAssistantPlaygroundTestDialogDoc> = {};

      if (dto.name !== undefined) {
        updateData.name = dto.name;
      }

      if (dto.description !== undefined) {
        updateData.description = dto.description;
      }

      if (dto.messages !== undefined) {
        updateData.messages = dto.messages;
      }

      const success = await this.dialogsStorage.updatePlaygroundDialog(new ObjectId(id), tenantId, updateData);

      if (!success) {
        throw new Error(`Playground test dialog ${id} not found`);
      }

      this.logger.info(`Updated playground test dialog ${id} for tenant ${tenantId}`);

      const updatedDialog = await this.dialogsStorage.getPlaygroundDialogById(new ObjectId(id), tenantId);
      return updatedDialog;
    } catch (error) {
      this.logger.error(`Failed to update playground test dialog ${id}`, error as Error);
      throw error;
    }
  }

  /**
   * Soft deletes a playground test dialog
   */
  async deletePlaygroundTestDialog(id: string, tenantId: ObjectId): Promise<boolean> {
    try {
      const deleted = await this.dialogsStorage.deletePlaygroundDialog(new ObjectId(id), tenantId);

      if (!deleted) {
        throw new Error(`Playground test dialog ${id} not found`);
      }

      this.logger.info(`Soft deleted playground test dialog ${id} for tenant ${tenantId}`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to delete playground test dialog ${id}`, error as Error);
      throw error;
    }
  }

  /**
   * Gets playground test dialogs by specific filters
   */
  async getPlaygroundTestDialogsByFilters(tenantId: ObjectId, filters: GetPlaygroundDialogsQuery): Promise<SalesAssistantPlaygroundTestDialogDoc[]> {
    try {
      const filter: PlaygroundDialogFilter = {
        tenantId,
        businessEntityId: filters.businessEntityId,
        assistantId: filters.assistantId,
        name: filters.name,
        sortBy: filters.sortBy,
        sortOrder: filters.sortOrder as 'asc' | 'desc' | undefined,
        skip: filters.skip,
        limit: filters.limit,
      };

      const results = await this.dialogsStorage.getPlaygroundDialogsByFilter(filter);

      this.logger.debug(`Found ${results.length} filtered playground test dialogs for tenant ${tenantId}`);
      return results;
    } catch (error) {
      this.logger.error(`Failed to get filtered playground test dialogs for tenant ${tenantId}`, error as Error);
      throw error;
    }
  }
}
