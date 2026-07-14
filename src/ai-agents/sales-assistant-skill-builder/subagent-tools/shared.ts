import { z } from 'zod';
import type { ObjectId } from 'mongodb';
import * as vm from 'vm';
import { SalesAssistantLockedSkillResource } from '../../../schemas/enums.schema.js';
import type { BusinessEntityDoc } from '../../../collections/businesses.collections.js';

const SALES_ASSISTANT_SKILL_BUILDER_VALIDATION_TIMEOUT_MS = 5000;

export function salesAssistantSkillResourcePath(skillName: string, resource: SalesAssistantLockedSkillResource): string {
  return `/${skillName}${resource}`;
}

export interface SalesAssistantSkillBuilderSubagentContext {
  tenantId: ObjectId;
  businessEntityId: ObjectId;
  businessEntity: BusinessEntityDoc;
}

export function validateSalesAssistantGeneratedCode(
  code: string,
  functionName: string,
  testInput: unknown,
): { valid: true } | { valid: false; error: string } {
  try {
    const sandbox = {
      console: { log: () => {}, error: () => {}, warn: () => {} },
      Date, Math, Array, Object, String, Number, Boolean, RegExp, JSON,
      Error, TypeError, ReferenceError, RangeError, SyntaxError,
      parseInt, parseFloat, isNaN, isFinite,
      encodeURIComponent, decodeURIComponent, encodeURI, decodeURI,
      NaN, Infinity, undefined,
    };

    const context = vm.createContext(sandbox, {
      name: 'SalesAssistantSkillBuilderValidation',
      codeGeneration: { strings: false, wasm: false },
    });

    const script = new vm.Script(`
      ${code}
      __result__ = ${functionName};
    `, { filename: `validate-sales-assistant-${functionName}.js` });

    script.runInContext(context, { timeout: SALES_ASSISTANT_SKILL_BUILDER_VALIDATION_TIMEOUT_MS });

    const fn = (sandbox as Record<string, unknown>).__result__;
    if (typeof fn !== 'function') {
      return { valid: false, error: `Function "${functionName}" not found in generated code` };
    }

    const result = Array.isArray(testInput) ? fn(...testInput) : fn(testInput);
    void result;

    return { valid: true };
  } catch (error) {
    return {
      valid: false,
      error: `Validation failed: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}
