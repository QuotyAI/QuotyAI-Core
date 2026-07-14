import { ChatwootAttachment } from "../../../chatwoot/chatwoot-webhook.dto.js";
import { OcrImageRequestDto } from "../../../schemas/businesses/ocr.schema.js";
import { getLogger } from "@logtape/logtape";

export class ChatwootAttachmentsService {
    private readonly logger = getLogger(ChatwootAttachmentsService.name);

    public async toOcrImageRequest(attachment: ChatwootAttachment): Promise<OcrImageRequestDto> {
        const result: OcrImageRequestDto = {};

        try {
            if (!attachment || !attachment.data_url) {
                this.logger.warn(`Invalid attachment or missing data_url for attachment ${attachment?.id}`);
                return result;
            }

            if (attachment.data_url.startsWith('data:')) {
                const [mimePart, base64Part] = attachment.data_url.split(',');
                if (!mimePart || !base64Part) {
                    this.logger.warn(`Invalid data URL format for attachment ${attachment.id}`);
                    return result;
                }
                
                const mimeType = mimePart.split(':')[1]?.split(';')[0];
                if (!mimeType) {
                    this.logger.warn(`Could not extract MIME type from data URL for attachment ${attachment.id}`);
                    return result;
                }
                
                result.imageDataBase64 = base64Part;
                result.imageMimeType = mimeType;
                
            } else if (attachment.data_url.startsWith('http')) {
                let imageUrl: string;
                try {
                    imageUrl = await this.resolveImageUrl(attachment.data_url);
                } catch (resolveError) {
                    const message = resolveError instanceof Error ? resolveError.message : String(resolveError);
                    this.logger.error('Failed to resolve image URL for attachment {*}', { attachmentId: attachment.id, error: message });
                    return result;
                }

                this.logger.info(`Fetching image from URL: ${imageUrl}`);
                
                let response: Response;
                try {
                    response = await fetch(imageUrl);
                } catch (fetchError) {
                    const message = fetchError instanceof Error ? fetchError.message : String(fetchError);
                    this.logger.error('Network error while fetching image for attachment {*}', { attachmentId: attachment.id, error: message });
                    return result;
                }

                if (!response.ok) {
                    this.logger.error('HTTP error while fetching image for attachment {*}', { attachmentId: attachment.id, status: response.status, statusText: response.statusText });
                    return result;
                }

                let arrayBuffer: ArrayBuffer;
                try {
                    arrayBuffer = await response.arrayBuffer();
                } catch (readError) {
                    const message = readError instanceof Error ? readError.message : String(readError);
                    this.logger.error('Failed to read image response for attachment {*}', { attachmentId: attachment.id, error: message });
                    return result;
                }

                result.imageDataBase64 = Buffer.from(arrayBuffer).toString('base64');
                result.imageMimeType = response.headers.get('content-type') || 'image/jpeg';
                
            } else {
                this.logger.warn(`Unsupported data_url format for attachment ${attachment.id}: ${attachment.data_url.substring(0, 50)}...`);
                return result;
            }

            return result;
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            const stack = error as Error;
            this.logger.error('Unexpected error processing attachment {*}', { attachmentId: attachment?.id, error: message, stack });
            return result;
        }
    }

    public async resolveImageUrl(url: string): Promise<string> {
        this.logger.debug(`Resolving image URL: ${url}`);

        try {
            if (!url) {
                throw new Error('URL is required for image resolution');
            }

            if (url.includes('/redirect/')) {
                this.logger.debug(`Detected Rails Active Storage URL, following redirect`);
                
                let redirectResponse: Response;
                try {
                    redirectResponse = await fetch(url, {
                        method: 'GET',
                        redirect: 'follow'
                    });
                } catch (redirectError) {
                    const message = redirectError instanceof Error ? redirectError.message : String(redirectError);
                    throw new Error(`Failed to follow redirect for URL ${url}: ${message}`);
                }

                if (!redirectResponse.ok) {
                    throw new Error(`Redirect request failed with status ${redirectResponse.status} ${redirectResponse.statusText}`);
                }

                let redirectedMediaUrl = redirectResponse.url;

                // if (redirectedMediaUrl.includes('https://storage.googleapis.com/quotyai-chatwoot/')) {
                //   const match = redirectedMediaUrl.match(/\/([^/]+)\?/);
                //   if (match && match[1]) {
                //     const extractedSubstring = match[1];
                //     this.logger.info(`[OCR_DEBUG] Extracted GCS filename: ${extractedSubstring}`);
                //     redirectedMediaUrl = `gs://quotyai-chatwoot/${extractedSubstring}`;
                //     this.logger.info(`[OCR_DEBUG] GCS URL converted to: ${redirectedMediaUrl}`);
                //   }

                //   return redirectedMediaUrl;
                // }

                return redirectedMediaUrl;
            }

            return url;
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            const stack = error as Error;
            this.logger.error('Failed to resolve image URL {*}', { url, error: message, stack });
            throw error; // Re-throw to let caller handle it
        }
    }
}
