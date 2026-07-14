export interface QuoteResult {
    total?: number;
    pricingCalculationBacktrace?: BacktraceCalculationStep;
    errors?: QuoteError[];
}

export interface QuoteError {
    code: string;
    message: string;
}

export interface BacktraceCalculationStep {
    operation: string;
    description: string;
    subTasks?: BacktraceCalculationStep[];
}

export interface OrderValidationResult {
    isValid: boolean;
    errors: OrderValidationError[];
    validationBacktrace?: ValidationBacktraceStep;
}

export interface OrderValidationError {
    code: string;
    message: string;
    path?: string;
}

export interface ValidationBacktraceStep {
    operation: string;
    description: string;
    subTasks?: ValidationBacktraceStep[];
}

export interface CheckAvailabilityParams {
    timeMin: string;
    timeMax: string;
}

export interface SchedulingTransformationError {
    code: string;
    message: string;
    path?: string;
}

export interface SchedulingTransformationResult {
    params?: CheckAvailabilityParams;
    errors?: SchedulingTransformationError[];
    validationBacktrace?: ValidationBacktraceStep;
}

export interface Money {
  currency?: string;
  amount?: number;
}

export interface ReceiptMenuItemDoc {
  name: string;
  price?: Money;
  quantity?: number;
  categories?: string[];
}

