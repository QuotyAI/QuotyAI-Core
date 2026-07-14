import { z } from 'zod';
import { UnauthorizedErrorCodeSchema } from './enums.schema.js';

/**
 * Generic error response schema
 */
export const ErrorResponseSchema = z.object({
    message: z.string().meta({
        description: 'Error message',
        example: 'An error occurred',
    }),
    code: z.string().optional().meta({
        description: 'Error code',
        example: 'INTERNAL_ERROR',
    }),
    details: z.record(z.string(), z.unknown()).optional().meta({
        description: 'Additional error details',
    }),
}).meta({ ref: 'ErrorResponse' });

/**
 * Validation error response schema
 */
export const ValidationErrorSchema = z.object({
    message: z.string().meta({
        description: 'Validation error message',
        example: 'Validation failed',
    }),
    errors: z.array(z.object({
        field: z.string().meta({
            description: 'Field that failed validation',
            example: 'name',
        }),
        message: z.string().meta({
            description: 'Validation error message for this field',
            example: 'Name is required',
        }),
    })).meta({
        description: 'Array of validation errors',
    }),
}).meta({ ref: 'ValidationErrorResponse' });

/**
 * Not found error response schema
 */
export const NotFoundErrorSchema = z.object({
    message: z.string().meta({
        description: 'Not found error message',
        example: 'Resource not found',
    }),
    resourceType: z.string().optional().meta({
        description: 'Type of resource that was not found',
        example: 'BusinessEntity',
    }),
    resourceId: z.string().meta({
        description: 'ID of the resource that was not found',
        example: '507f1f77bcf86cd799439011',
    }),
}).meta({ ref: 'NotFoundErrorResponse' });

/**
 * Unauthorized error response schema
 */
export const UnauthorizedErrorSchema = z.object({
    message: z.string().meta({
        description: 'Unauthorized error message',
        example: 'Authentication required',
    }),
    code: UnauthorizedErrorCodeSchema.optional().meta({
        description: 'Specific unauthorized error code',
    }),
}).meta({ ref: 'UnauthorizedErrorResponse' });

/**
 * Forbidden error response schema
 */
export const ForbiddenErrorSchema = z.object({
    message: z.string().meta({
        description: 'Forbidden error message',
        example: 'Access denied',
    }),
    reason: z.string().optional().meta({
        description: 'Reason for access denial',
        example: 'Insufficient permissions',
    }),
}).meta({ ref: 'ForbiddenErrorResponse' });

/**
 * Bad request error response schema
 */
export const BadRequestErrorSchema = z.object({
    message: z.string().meta({
        description: 'Bad request error message',
        example: 'Invalid request parameters',
    }),
    field: z.string().optional().meta({
        description: 'Field that caused the error',
    }),
}).meta({ ref: 'BadRequestErrorResponse' });

/**
 * Conflict error response schema
 */
export const ConflictErrorSchema = z.object({
    message: z.string().meta({
        description: 'Conflict error message',
        example: 'Resource already exists',
    }),
    existingResourceId: z.string().meta({
        description: 'ID of the existing resource',
    }),
}).meta({ ref: 'ConflictErrorResponse' });

// Type exports
export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;
export type ValidationError = z.infer<typeof ValidationErrorSchema>;
export type NotFoundError = z.infer<typeof NotFoundErrorSchema>;
export type UnauthorizedError = z.infer<typeof UnauthorizedErrorSchema>;
export type ForbiddenError = z.infer<typeof ForbiddenErrorSchema>;
export type BadRequestError = z.infer<typeof BadRequestErrorSchema>;
export type ConflictError = z.infer<typeof ConflictErrorSchema>;
