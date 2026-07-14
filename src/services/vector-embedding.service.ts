import { getLogger } from '@logtape/logtape';
import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";

export interface LLMConfig {
    apiKey?: string;
}

export class VectorEmbeddingService {
    private readonly logger = getLogger(VectorEmbeddingService.name);

    constructor() { }

    /**
     * Generates embeddings for dialog content using Gemini
     * @param content The dialog content to embed
     * @param llmConfig LLM configuration for the tenant
     * @returns Vector embedding array
     */
    async generateEmbedding(
        content: string,
        llmConfig: LLMConfig,
        signal?: AbortSignal
    ): Promise<number[]> {
        this.logger.debug(`Generating embedding for content (${content.length} chars)`);

        try {
            const embeddings = new GoogleGenerativeAIEmbeddings({
                model: "gemini-embedding-001",
                apiKey: llmConfig.apiKey || process.env.GOOGLE_API_KEY,
            });

            const embedding = await embeddings.embedQuery(content);
            // this.logger.debug(`Successfully generated embedding with ${embedding.length} dimensions`);
            return embedding;

        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;
      
            this.logger.error(`Failed to generate embedding: ${message} ${stack}`, error as Error);
            throw error;
        }
    }

    /**
     * Generates embeddings for multiple dialog contents in batch
     * @param contents Array of dialog contents to embed
     * @param llmConfig LLM configuration for the tenant
     * @returns Array of vector embeddings
     */
    async generateEmbeddingsBatch(
        contents: string[],
        llmConfig: LLMConfig,
        signal?: AbortSignal
    ): Promise<number[][]> {
        this.logger.debug(`Generating embeddings for ${contents.length} contents`);

        try {
            const embeddings = new GoogleGenerativeAIEmbeddings({
                model: "gemini-embedding-001",
                apiKey: llmConfig.apiKey || process.env.GOOGLE_API_KEY,
            });

            const docEmbeddings = await embeddings.embedDocuments(contents);
            this.logger.debug(`Successfully generated ${docEmbeddings.length} embeddings`);
            return docEmbeddings;

        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            const stack = error as Error;

            this.logger.error(`Failed to generate batch embeddings: ${message} ${stack}`, error as Error);
            throw error;
        }
    }
}
