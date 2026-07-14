import { getLogger } from '@logtape/logtape';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as vm from 'vm';
import { SchedulingTransformationResult } from '../collections/common.collections.js';
import { OrderValidationResult } from '../collections/common.collections.js';
import { QuoteResult } from '../collections/common.collections.js';
import { RouterAction, CallbackAction, RouterContext, CallbackContext, ConditionContext } from '../schemas/assistants/sales-assistant-pipeline-steps.schema.js';

const SANDBOX_TIMEOUT_MS = 5000;

export class DynamicRunnerService {
  private readonly logger = getLogger(DynamicRunnerService.name);

  constructor() {
    this.logger.info('DynamicRunnerService initialized');
  }

  /**
   * Executes JavaScript code in a sandboxed VM context with a strict allowlist of globals.
   */
  private executeCode<T>(code: string, input: unknown | unknown[], functionName: string = 'quoteOrder'): T {
    this.logger.debug(`Executing function ${functionName}`);

    const sandboxConsole = {
      log: (...args: any[]) => this.logger.debug('Sandbox log:', ...args),
      error: (...args: any[]) => this.logger.error('Sandbox error:', ...args),
      warn: (...args: any[]) => this.logger.warn('Sandbox warn:', ...args),
    };

    const sandbox = {
      console: sandboxConsole,
      Date, Math, Array, Object, String, Number, Boolean, RegExp, JSON,
      Error, TypeError, ReferenceError, RangeError, SyntaxError, URIError, EvalError,
      parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
      encodeURI, decodeURI, escape, unescape, NaN, Infinity, undefined,
    };

    const context = vm.createContext(sandbox, {
      name: 'DynamicRunnerSandbox',
      codeGeneration: { strings: false, wasm: false },
    });

    const script = new vm.Script(`
      ${code}
      __result__ = ${functionName};
    `, { filename: `dynamic-runner-${functionName}.js` });

    script.runInContext(context, { timeout: SANDBOX_TIMEOUT_MS });

    const runner = (sandbox as any).__result__;
    if (typeof runner !== 'function') {
      throw new Error(`Function ${functionName} not found in executed code`);
    }

    const result = Array.isArray(input) ? runner(...input) : runner(input);

    this.logger.debug('Function executed successfully');
    return result;
  }

  /**
   * Saves generated script to file for troubleshooting
   */
  private async saveScriptForTroubleshooting(code: string, testId: string, error: Error): Promise<void> {
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `troubleshooting-script-${testId}-${timestamp}.js`;
      const filepath = path.join(process.cwd(), 'troubleshooting-scripts', filename);

      // Ensure directory exists
      await fs.mkdir(path.dirname(filepath), { recursive: true });

      const content = `// Error: ${error.message}\n// Test ID: ${testId}\n// Timestamp: ${new Date().toISOString()}\n\n${code}`;
      await fs.writeFile(filepath, content, 'utf8');

      this.logger.warn(`Saved troubleshooting script to: ${filepath}`);
    } catch (saveError) {
      this.logger.error('Failed to save troubleshooting script:', saveError as Error);
    }
  }

  /**
   * Executes a pricing function without testing (for playground use)
   */
  public async executePricingFunction(
    functionCode: string,
    functionSchema: string | undefined,
    inputParams: any
  ): Promise<QuoteResult> {
    try {
      this.logger.debug('Executing pricing function for playground');

      // Combine schema and function code
      const fullCode = functionSchema ? `${functionSchema}\n\n${functionCode}` : functionCode;

      // Execute the function
      const result: QuoteResult = this.executeCode(fullCode, inputParams, 'quoteOrder');

      this.logger.debug('Pricing function executed successfully');
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;

      this.logger.error('Failed to execute pricing function:', {
        error: message,
        stack: stack,
        inputParams: JSON.stringify(inputParams, null, 2),
      });

      throw error;
    }
  }

  /**
   * Executes a scheduling transformation function that converts customer parameters
   * to checkAvailability compatible format (timeMin and timeMax)
   */
  public async executeSchedulingTransformationFunction(
    functionCode: string,
    functionSchema: string | undefined,
    orderInput?: unknown
  ): Promise<SchedulingTransformationResult> {
    try {
      this.logger.debug('Executing scheduling transformation function');

      // Combine schema and function code
      const fullCode = functionSchema ? `${functionSchema}\n\n${functionCode}` : functionCode;

      // Execute the function with scheduling input and optional order
      const result = this.executeCode<SchedulingTransformationResult>(
        fullCode,
        orderInput,
        'transformToCheckAvailability'
      );

      this.logger.debug('Scheduling transformation function executed successfully');
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;

      this.logger.error('Failed to execute scheduling transformation function:', {
        error: message,
        stack: stack,
      });

      throw error;
    }
  }

  /**
   * Executes an order validation function
   */
  public async executeOrderValidationFunction(
    functionCode: string,
    functionSchema: string | undefined,
    orderParams: Record<string, unknown>,
    pricingParams?: Record<string, unknown>,
    schedulingParams?: Record<string, unknown>
  ): Promise<OrderValidationResult> {
    try {
      this.logger.debug('Executing order validation function');

      // Combine schema and function code
      const fullCode = functionSchema ? `${functionSchema}\n\n${functionCode}` : functionCode;

      // Execute the function with order parameters and optional pricing/scheduling parameters
      const result = this.executeCode<OrderValidationResult>(fullCode, [orderParams, pricingParams, schedulingParams], 'validateOrder');

      this.logger.debug('Order validation function executed successfully');
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error as Error;

      this.logger.error('Failed to execute order validation function:', {
        error: message,
        stack: stack,
      });

      throw error;
    }
  }

  /**
   * Executes a per-instruction deterministic router function with rich RouterContext
   */
  public async executeRouterContextFunction(
    code: string,
    context: RouterContext,
    functionName: string,
  ): Promise<RouterAction[]> {
    return this.executeCode<RouterAction[]>(code, context, functionName);
  }

  /**
   * Executes a deterministic callback function with CallbackContext
   */
  public async executeCallbackFunction(
    code: string,
    context: CallbackContext,
    functionName: string = 'callback',
  ): Promise<CallbackAction[]> {
    return this.executeCode<CallbackAction[]>(code, context, functionName);
  }

  /**
   * Executes a condition function for conditional prompts with ConditionContext
   */
  public async executeConditionFunction(
    code: string,
    context: ConditionContext,
    functionName: string = 'shouldInclude',
  ): Promise<boolean> {
    return this.executeCode<boolean>(code, context, functionName);
  }

  /**
   * Executes an instruction tool function
   */
  public async executeInstructionToolFunction<T>(
    code: string,
    input: unknown,
    functionName: string = 'execute',
  ): Promise<T> {
    return this.executeCode<T>(code, input, functionName);
  }
}
