import { Storage } from '@google-cloud/storage';
import { env } from '../config/env.config.js';
import { ObjectId } from 'mongodb';

export class GcpStorageService {
  private storage: Storage;
  private bucketName: string;

  constructor() {
    const projectId = env('GCP_PROJECT_ID');
    const bucketName = env('GCP_BUCKET_NAME');

    if (!projectId || !bucketName) {
      throw new Error('GCP_PROJECT_ID and GCP_BUCKET_NAME environment variables are required');
    }

    this.bucketName = bucketName;

    // Initialize Google Cloud Storage client using @google-cloud/storage
    this.storage = new Storage({
      projectId,
    });
  }
  
  async uploadFile(
    buffer: Buffer,
    filename: string,
    mimeType: string,
    tenantId: ObjectId
  ): Promise<string> {

    const sanitizedFilename = filename
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/\.{2,}/g, '.')
      .substring(0, 255);
    const uniqueFilename = `${tenantId}/${Date.now()}-${sanitizedFilename}`;
    const bucket = this.storage.bucket(this.bucketName);
    const file = bucket.file(uniqueFilename);

    try {
      await file.save(buffer, {
        metadata: {
          contentType: mimeType,
        }
      });

      // Return public URL for public access
      return `https://storage.googleapis.com/${this.bucketName}/${uniqueFilename}`;
    } catch (error) {
      throw new Error(`Failed to upload file to GCP Storage: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async deleteFile(fileUrl: string): Promise<void> {
    try {
      // Extract filename from URL
      const urlParts = fileUrl.split('/');
      const filename = urlParts.slice(-2).join('/'); // Get tenantId/filename part
      const bucket = this.storage.bucket(this.bucketName);
      const file = bucket.file(filename);

      await file.delete();
    } catch (error) {
      throw new Error(`Failed to delete file from GCP Storage: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async downloadFile(fileUrl: string): Promise<Buffer> {
    try {
      // Extract filename from URL
      const urlParts = fileUrl.split('/');
      const filename = urlParts.slice(-2).join('/'); // Get tenantId/filename part
      const bucket = this.storage.bucket(this.bucketName);
      const file = bucket.file(filename);

      // Download file as buffer
      const [buffer] = await file.download();
      return buffer;
    } catch (error) {
      throw new Error(`Failed to download file from GCP Storage: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async generateSignedUrl(fileUrl: string, expiresInMinutes: number = 60): Promise<string> {
    try {
      // Extract filename from URL
      const urlParts = fileUrl.split('/');
      const filename = urlParts.slice(-2).join('/'); // Get tenantId/filename part
      const bucket = this.storage.bucket(this.bucketName);
      const file = bucket.file(filename);

      // Generate signed URL
      const [signedUrl] = await file.getSignedUrl({
        version: 'v4',
        action: 'read',
        expires: Date.now() + expiresInMinutes * 60 * 1000, // Convert minutes to milliseconds
      });

      return signedUrl;
    } catch (error) {
      throw new Error(`Failed to generate signed URL: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
